import { parseArgs } from 'node:util';

import {
  type BaselineManifest,
  diffHashes,
  EMPTY_BASELINE,
  fetchBaseline,
  fetchBaselineCommit,
  fetchPrManifest,
} from './snapshotManifest';

/**
 * Re-runs the visual snapshots workflow of every open PR whose snapshots were rendered against an
 * older master baseline, when master has since changed one of the references the PR changed. The
 * re-run renders `refs/pull/<n>/merge` again, i.e. on top of the new master, and diffs it against
 * the new baseline - so a PR's gallery never shows a stale "before".
 *
 * Usage: `rerunStalePrs.ts [--dry-run]`, needs GITHUB_TOKEN (actions: write) and GITHUB_REPOSITORY.
 */

const WORKFLOW_FILE = 'visual-snapshots.yml';

const { GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_API_URL = 'https://api.github.com' } = process.env;

interface PullRequest {
  number: number;
  mergeable: boolean | null;
  head: { sha: string };
}

interface WorkflowRun {
  id: number;
  status: string;
  html_url: string;
}

async function github<T>(method: 'GET' | 'POST', path: string): Promise<T> {
  const response = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}${path}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
    },
  });
  if (!response.ok) throw new Error(`${method} ${path} failed: ${response.status} ${await response.text()}`);
  return (response.status === 204 || response.status === 201 ? undefined : await response.json()) as T;
}

async function listOpenPrs(): Promise<PullRequest[]> {
  const prs: PullRequest[] = [];
  for (let page = 1; ; page++) {
    const batch = await github<PullRequest[]>('GET', `/pulls?state=open&base=master&per_page=100&page=${page}`);
    prs.push(...batch);
    if (batch.length < 100) return prs;
  }
}

/**
 * GitHub recomputes `refs/pull/<n>/merge` lazily, when the PR's mergeability is asked for: polls
 * until it has, so the re-run checks out a merge with the new master. Null when still unknown.
 */
async function refreshMergeability(pr: number): Promise<boolean | null> {
  for (let attempt = 0; attempt < 10; attempt++) {
    const { mergeable } = await github<PullRequest>('GET', `/pulls/${pr}`);
    if (mergeable !== null) return mergeable;
    await new Promise((resolve) => setTimeout(resolve, 3000));
  }
  return null;
}

async function main(): Promise<void> {
  const { values } = parseArgs({ options: { 'dry-run': { type: 'boolean', default: false } } });
  if (!GITHUB_TOKEN || !GITHUB_REPOSITORY) throw new Error('GITHUB_TOKEN and GITHUB_REPOSITORY are required');

  const commit = await fetchBaselineCommit();
  if (!commit) {
    console.log('No baseline published yet, nothing to compare PRs against');
    return;
  }
  const current = await fetchBaseline(commit);
  const baselines = new Map<string, BaselineManifest>([[commit, current]]);

  for (const pr of await listOpenPrs()) {
    const manifest = await fetchPrManifest(pr.number);
    const label = `#${pr.number}`;
    if (!manifest || manifest.baselineCommit === commit) continue;
    if (manifest.headSha !== pr.head.sha) {
      console.log(`${label}: pushed to since its last snapshot run, that push's own run covers it`);
      continue;
    }

    const previousCommit = manifest.baselineCommit ?? '';
    if (!baselines.has(previousCommit)) {
      // An unreadable old baseline means every reference counts as changed
      baselines.set(previousCommit, await fetchBaseline(previousCommit || null).catch(() => EMPTY_BASELINE));
    }
    const masterChanged = new Set(diffHashes(baselines.get(previousCommit)!.snapshots, current.snapshots));
    const overlap = Object.keys(manifest.changed).filter((path) => masterChanged.has(path));
    if (!overlap.length) continue;

    const { workflow_runs: runs } = await github<{ workflow_runs: WorkflowRun[] }>(
      'GET',
      `/actions/workflows/${WORKFLOW_FILE}/runs?event=pull_request&head_sha=${pr.head.sha}&per_page=1`,
    );
    const run = runs[0];
    if (!run) continue;
    if (run.status !== 'completed') {
      // When it completes, this check runs again (see visual-snapshots-rerun.yml)
      console.log(`${label}: snapshot run still in progress, checked again once it completes`);
      continue;
    }

    console.log(`${label}: master changed ${overlap.length} reference(s) this PR changes too:`);
    overlap.forEach((path) => console.log(`  ${path}`));
    if (values['dry-run']) continue;

    const mergeable = await refreshMergeability(pr.number);
    if (mergeable !== true) {
      console.log(`${label}: ${mergeable === false ? 'conflicts with master' : 'mergeability unknown'}, not re-run`);
      continue;
    }
    await github('POST', `/actions/runs/${run.id}/rerun`);
    console.log(`${label}: re-running ${run.html_url}`);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
