import { execFileSync } from 'node:child_process';
import { appendFileSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { parseArgs } from 'node:util';

import {
  BASELINE_POINTER_KEY,
  type BaselineManifest,
  baselineKey,
  fetchBaseline,
  fetchBaselineCommit,
  fetchObject,
  getSet,
  hashFile,
  listSetFiles,
  mapLimit,
  type PrManifest,
  prKey,
  SNAPSHOT_SETS,
  type SnapshotHashes,
  type SnapshotSet,
  setOf,
} from './snapshotManifest';

/**
 * Moves screenshot references between the working tree and the R2 snapshot bucket, see
 * snapshotManifest.ts for its layout.
 *
 *   resolve                       Prints the current master baseline commit (and sets the `commit` output)
 *   pull [--set s] [--commit c]   Writes the references of baseline `c` (default: current) to disk
 *   collect --set s --commit c --out dir
 *                                 Copies the references on disk that differ from baseline `c` into `dir`
 *   publish --changed dir --commit c (--master sha | --pr n --head-sha sha --merge-sha sha)
 *                                 Uploads changed references: as master's new baseline, or as a PR's manifest
 *   publish --all --master sha    Bootstraps the bucket with every reference currently on disk
 *
 * `publish` needs R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and CLOUDFLARE_ACCOUNT_ID, and the AWS CLI.
 */

const BUCKET = process.env.SNAPSHOTS_BUCKET ?? 'allkaraoke-snapshots';

function setOutput(name: string, value: string): void {
  const file = process.env.GITHUB_OUTPUT;
  if (file) appendFileSync(file, `${name}=${value}\n`);
}

function setsFromArg(arg: string | undefined): SnapshotSet[] {
  return arg ? arg.split(',').map(getSet) : [...SNAPSHOT_SETS];
}

async function resolve(): Promise<void> {
  const commit = (await fetchBaselineCommit()) ?? '';
  console.log(commit ? `Current baseline: ${commit}` : 'No baseline published yet');
  setOutput('commit', commit);
}

async function pull(sets: SnapshotSet[], commitArg: string | undefined): Promise<void> {
  const commit = commitArg === undefined ? await fetchBaselineCommit() : commitArg || null;
  const baseline = await fetchBaseline(commit);
  const wanted = Object.entries(baseline.snapshots).filter(([path]) => {
    const set = setOf(path);
    return set && sets.includes(set);
  });

  const stale = wanted.filter(([path, hash]) => !existsSync(path) || hashFile(path) !== hash);
  await mapLimit(stale, 16, async ([path, hash]) => {
    const buffer = await fetchObject(hash);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, buffer);
  });

  console.log(
    commit
      ? `Pulled baseline ${commit}: ${stale.length} of ${wanted.length} reference(s) downloaded, the rest were up to date`
      : 'No baseline published yet, nothing to pull',
  );
}

async function collect(set: SnapshotSet, commit: string, outDir: string): Promise<void> {
  const baseline = await fetchBaseline(commit || null);
  let count = 0;
  for (const path of listSetFiles(set)) {
    if (baseline.snapshots[path] === hashFile(path)) continue;

    mkdirSync(dirname(join(outDir, path)), { recursive: true });
    copyFileSync(path, join(outDir, path));
    console.log(`Changed: ${path}`);
    count++;
  }

  console.log(`${count} changed snapshot(s)`);
  setOutput('count', String(count));
}

function s3(args: string[]): void {
  const { R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, CLOUDFLARE_ACCOUNT_ID } = process.env;
  if (!R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !CLOUDFLARE_ACCOUNT_ID) {
    throw new Error('R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and CLOUDFLARE_ACCOUNT_ID are required to publish');
  }

  execFileSync('aws', ['s3', ...args, '--endpoint-url', `https://${CLOUDFLARE_ACCOUNT_ID}.r2.cloudflarestorage.com`], {
    stdio: 'inherit',
    env: {
      ...process.env,
      AWS_ACCESS_KEY_ID: R2_ACCESS_KEY_ID,
      AWS_SECRET_ACCESS_KEY: R2_SECRET_ACCESS_KEY,
      AWS_DEFAULT_REGION: 'auto',
      // Newer AWS CLIs send checksum headers R2 does not support
      AWS_REQUEST_CHECKSUM_CALCULATION: 'when_required',
      AWS_RESPONSE_CHECKSUM_VALIDATION: 'when_required',
    },
  });
}

/** Uploads the PNGs (by content hash, so existing ones are skipped) and returns their hashes. */
function uploadObjects(files: { path: string; source: string }[]): SnapshotHashes {
  const staging = mkdtempSync(join(tmpdir(), 'snapshot-objects-'));
  const hashes: SnapshotHashes = {};
  for (const { path, source } of files) {
    const hash = hashFile(source);
    hashes[path] = hash;
    copyFileSync(source, join(staging, `${hash}.png`));
  }

  if (files.length) {
    s3([
      'sync',
      staging,
      `s3://${BUCKET}/objects`,
      '--size-only',
      '--content-type',
      'image/png',
      '--cache-control',
      'public, max-age=31536000, immutable',
    ]);
  }
  return hashes;
}

function uploadJson(key: string, value: unknown): void {
  const file = join(mkdtempSync(join(tmpdir(), 'snapshot-manifest-')), 'manifest.json');
  writeFileSync(file, JSON.stringify(value, null, 2));
  s3(['cp', file, `s3://${BUCKET}/${key}`, '--content-type', 'application/json', '--cache-control', 'no-store']);
}

interface PublishOptions {
  changedDir?: string;
  all: boolean;
  commit: string;
  master?: string;
  pr?: number;
  headSha?: string;
  mergeSha?: string;
}

async function publish(options: PublishOptions): Promise<void> {
  const files = options.all
    ? SNAPSHOT_SETS.flatMap((set) => listSetFiles(set)).map((path) => ({ path, source: path }))
    : SNAPSHOT_SETS.flatMap((set) => (options.changedDir ? listSetFiles(set, options.changedDir) : [])).map((path) => ({
        path,
        source: join(options.changedDir!, path),
      }));
  const baseline = await fetchBaseline(options.all ? null : options.commit || null);
  const changed = uploadObjects(files);
  const changedPaths = Object.keys(changed);
  setOutput('count', String(changedPaths.length));

  if (options.master) {
    if (!changedPaths.length) {
      console.log(`Nothing changed, baseline ${baseline.commit || '(none)'} stays current`);
      return;
    }
    const manifest: BaselineManifest = {
      commit: options.master,
      publishedAt: new Date().toISOString(),
      snapshots: { ...baseline.snapshots, ...changed },
    };
    uploadJson(baselineKey(options.master), manifest);
    // Switched last, so readers never see a pointer to a manifest that isn't there yet
    uploadJson(BASELINE_POINTER_KEY, { commit: options.master });
    console.log(`Published baseline ${options.master}: ${changedPaths.length} reference(s) changed`);
    return;
  }

  if (options.pr === undefined || !options.headSha || !options.mergeSha) {
    throw new Error('publish needs either --master <sha>, or --pr <n> --head-sha <sha> --merge-sha <sha>');
  }
  const manifest: PrManifest = {
    pr: options.pr,
    headSha: options.headSha,
    mergeSha: options.mergeSha,
    baselineCommit: baseline.commit || null,
    changed,
    updatedAt: new Date().toISOString(),
  };
  uploadJson(prKey(options.pr), manifest);
  console.log(`Published PR #${options.pr} manifest: ${changedPaths.length} reference(s) changed`);
}

async function main(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      set: { type: 'string' },
      commit: { type: 'string' },
      out: { type: 'string' },
      changed: { type: 'string' },
      all: { type: 'boolean', default: false },
      master: { type: 'string' },
      pr: { type: 'string' },
      'head-sha': { type: 'string' },
      'merge-sha': { type: 'string' },
    },
  });

  switch (positionals[0]) {
    case 'resolve':
      return resolve();
    case 'pull':
      return pull(setsFromArg(values.set), values.commit);
    case 'collect':
      if (!values.set || values.commit === undefined || !values.out) {
        throw new Error('Usage: collect --set <name> --commit <baseline commit> --out <dir>');
      }
      return collect(getSet(values.set), values.commit, values.out);
    case 'publish':
      return publish({
        changedDir: values.changed,
        all: values.all,
        commit: values.commit ?? '',
        master: values.master,
        pr: values.pr === undefined ? undefined : Number(values.pr),
        headSha: values['head-sha'],
        mergeSha: values['merge-sha'],
      });
    default:
      throw new Error('Usage: snapshotStore.ts <resolve|pull|collect|publish> [options], see the file header');
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
