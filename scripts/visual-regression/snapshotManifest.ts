import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Screenshot references are not committed: they live in an R2 bucket, content-addressed.
 *
 * - `objects/<sha256>.png` - every image ever published, immutable (cached forever by the CDN)
 * - `baseline/master.json` - pointer to the current master baseline, `{ commit }`
 * - `baseline/commits/<sha>.json` - the baseline manifest published by that master commit
 * - `prs/<number>.json` - what a PR's last run changed against the baseline it ran against
 *
 * Reads go through the bucket's public domain, so CI jobs without secrets (and local machines)
 * can pull baselines. Writes need the R2 S3 credentials, see snapshotStore.ts.
 */

export const SNAPSHOTS_URL = (process.env.SNAPSHOTS_URL ?? 'https://snapshots.allkaraoke.party').replace(/\/+$/, '');

/** One group of screenshot references, rendered by one CI job. */
export interface SnapshotSet {
  name: 'browser' | 'visual' | 'storybook';
  /** Repo-relative directory the references live under */
  dir: string;
  /** Suffix of the references the CI container renders */
  suffix: string;
}

export const SNAPSHOT_SETS: readonly SnapshotSet[] = [
  // Vitest browser mode, per the browser project's resolveScreenshotPath in vite.config.mts
  { name: 'browser', dir: '__snapshots__', suffix: '-ci.png' },
  // Playwright's default snapshotPathTemplate
  { name: 'visual', dir: 'tests/visual-regression', suffix: '-linux.png' },
  // playwright.storybook.config.ts's snapshotPathTemplate
  { name: 'storybook', dir: 'tests/storybook/__snapshots__', suffix: '-linux.png' },
];

/** Repo-relative path -> sha256 of the PNG */
export type SnapshotHashes = Record<string, string>;

export interface BaselineManifest {
  /** Master commit whose CI run published this baseline */
  commit: string;
  publishedAt: string;
  snapshots: SnapshotHashes;
}

export interface PrManifest {
  pr: number;
  headSha: string;
  /** The `refs/pull/<n>/merge` commit the snapshots were rendered from */
  mergeSha: string;
  /** Master commit of the baseline the run compared against, null when there was none yet */
  baselineCommit: string | null;
  /** Only the references that differ from that baseline */
  changed: SnapshotHashes;
  updatedAt: string;
}

export const EMPTY_BASELINE: BaselineManifest = { commit: '', publishedAt: '', snapshots: {} };

export const objectKey = (hash: string) => `objects/${hash}.png`;
export const baselineKey = (commit: string) => `baseline/commits/${commit}.json`;
export const BASELINE_POINTER_KEY = 'baseline/master.json';
export const prKey = (pr: number) => `prs/${pr}.json`;

export function getSet(name: string): SnapshotSet {
  const set = SNAPSHOT_SETS.find((candidate) => candidate.name === name);
  if (!set) throw new Error(`Unknown snapshot set "${name}", expected one of: ${SNAPSHOT_SETS.map((s) => s.name)}`);
  return set;
}

export function setOf(path: string): SnapshotSet | undefined {
  return SNAPSHOT_SETS.find((set) => path.startsWith(`${set.dir}/`) && path.endsWith(set.suffix));
}

export function hashFile(path: string): string {
  return createHash('sha256').update(readFileSync(path)).digest('hex');
}

/** Repo-relative paths of the references of `set` currently on disk under `root`. */
export function listSetFiles(set: SnapshotSet, root = '.'): string[] {
  const dir = join(root, set.dir);
  if (!existsSync(dir)) return [];

  return readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .map((relative) => `${set.dir}/${relative.split('\\').join('/')}`)
    .filter((path) => setOf(path) === set)
    .sort((a, b) => a.localeCompare(b));
}

async function fetchJson<T>(key: string): Promise<T | null> {
  // Cache-busted on top of the no-store header the manifests are uploaded with
  const response = await fetch(`${SNAPSHOTS_URL}/${key}?t=${Date.now()}`);
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`GET ${key} failed: ${response.status} ${response.statusText}`);
  return (await response.json()) as T;
}

/** Commit of the current master baseline, or null if none was published yet. */
export async function fetchBaselineCommit(): Promise<string | null> {
  const pointer = await fetchJson<{ commit: string }>(BASELINE_POINTER_KEY);
  return pointer?.commit || null;
}

export async function fetchBaseline(commit: string | null): Promise<BaselineManifest> {
  if (!commit) return EMPTY_BASELINE;
  const manifest = await fetchJson<BaselineManifest>(baselineKey(commit));
  if (!manifest) throw new Error(`Baseline manifest of ${commit} is missing from the bucket`);
  return manifest;
}

export const fetchPrManifest = (pr: number) => fetchJson<PrManifest>(prKey(pr));

export async function fetchObject(hash: string): Promise<Buffer> {
  const response = await fetch(`${SNAPSHOTS_URL}/${objectKey(hash)}`);
  if (!response.ok) throw new Error(`GET ${objectKey(hash)} failed: ${response.status} ${response.statusText}`);
  return Buffer.from(await response.arrayBuffer());
}

/** Paths whose hash differs between two sets of hashes (including added and removed ones). */
export function diffHashes(a: SnapshotHashes, b: SnapshotHashes): string[] {
  const paths = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...paths].filter((path) => a[path] !== b[path]).sort((x, y) => x.localeCompare(y));
}

/** Runs `task` over `items`, at most `limit` at a time. */
export async function mapLimit<T, R>(items: readonly T[], limit: number, task: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const index = next++;
      results[index] = await task(items[index]);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return results;
}
