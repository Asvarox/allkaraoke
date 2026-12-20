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
 * Only a successful run is re-run: a failed one (re-run or not) waits for a push, so a persistent
 * failure can't keep re-running itself.
 *
 * Usage: `rerunStalePrs.ts [--dry-run]`, needs GITHUB_TOKEN (actions: write) and GITHUB_REPOSITORY.
 */

const WORKFLOW_FILE = 'visual-snapshots.yml';
// GitHub only re-runs workflow runs up to 30 days old
const RERUN_WINDOW_MS = 29 * 24 * 60 * 60 * 1000;

const { GITHUB_TOKEN, GITHUB_REPOSITORY, GITHUB_API_URL = 'https://api.github.com' } = process.env;

interface PullRequest {
  number: number;
  mergeable: boolean | null;
  head: { sha: string };
}

interface WorkflowRun {
  id: number;
  status: string;
  conclusion: string | null;
  created_at: string;
  html_url: string;
  pull_requests: { number: number }[];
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
async function refreshMergeability(pr: number): Promise<PullRequest> {
  let current = await github<PullRequest>('GET', `/pulls/${pr}`);
  for (let attempt = 1; attempt < 10 && current.mergeable === null; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, 3000));
    current = await github<PullRequest>('GET', `/pulls/${pr}`);
  }
  return current;
}

/** The PR's latest snapshot run - matched by number too, as another open PR can share its head commit. */
async function findPrRun(pr: PullRequest): Promise<WorkflowRun | undefined> {
  for (let page = 1; ; page++) {
    const { workflow_runs: runs } = await github<{ workflow_runs: WorkflowRun[] }>(
      'GET',
      `/actions/workflows/${WORKFLOW_FILE}/runs?event=pull_request&head_sha=${pr.head.sha}&per_page=100&page=${page}`,
    );
    const run = runs.find((candidate) => candidate.pull_requests.some(({ number }) => number === pr.number));
    if (run || runs.length < 100) return run;
  }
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

  let failed = 0;
  for (const pr of await listOpenPrs()) {
    try {
      await checkPr(pr, commit, current, baselines, values['dry-run']);
    } catch (error) {
      // Reported, and the scan carries on with the other PRs
      console.error(`#${pr.number}: check failed:`, error);
      failed++;
    }
  }
  if (failed) process.exitCode = 1;
}

async function checkPr(
  pr: PullRequest,
  commit: string,
  current: BaselineManifest,
  baselines: Map<string, BaselineManifest>,
  dryRun: boolean,
): Promise<void> {
  const manifest = await fetchPrManifest(pr.number);
  const label = `#${pr.number}`;
  if (!manifest || manifest.baselineCommit === commit) return;
  if (manifest.headSha !== pr.head.sha) {
    console.log(`${label}: pushed to since its last snapshot run, that push's own run covers it`);
    return;
  }

  const previousCommit = manifest.baselineCommit ?? '';
  if (!baselines.has(previousCommit)) {
    // An unreadable old baseline means every reference counts as changed
    baselines.set(previousCommit, await fetchBaseline(previousCommit || null).catch(() => EMPTY_BASELINE));
  }
  const masterChanged = new Set(diffHashes(baselines.get(previousCommit)!.snapshots, current.snapshots));
  const overlap = Object.keys(manifest.changed).filter((path) => masterChanged.has(path));
  if (!overlap.length) return;

  const run = await findPrRun(pr);
  if (!run) return;
  if (run.status !== 'completed') {
    // When it completes, this check runs again (see visual-snapshots-rerun.yml)
    console.log(`${label}: snapshot run still in progress, checked again once it completes`);
    return;
  }
  if (run.conclusion !== 'success') {
    console.log(`${label}: last snapshot run ended in ${run.conclusion}, waiting for a push instead`);
    return;
  }
  if (Date.now() - Date.parse(run.created_at) > RERUN_WINDOW_MS) {
    console.log(`${label}: snapshot run is too old to re-run, waiting for a push instead`);
    return;
  }

  console.log(`${label}: master changed ${overlap.length} reference(s) this PR changes too:`);
  overlap.forEach((path) => console.log(`  ${path}`));
  if (dryRun) return;

  const { mergeable, head } = await refreshMergeability(pr.number);
  if (head.sha !== pr.head.sha) {
    // Re-running the old head's run could cancel the new one's (same concurrency group). Narrows,
    // not closes, the window: a push landing between this check and the re-run request still races.
    console.log(`${label}: pushed to meanwhile, that push's own run covers it`);
    return;
  }
  if (mergeable !== true) {
    console.log(`${label}: ${mergeable === false ? 'conflicts with master' : 'mergeability unknown'}, not re-run`);
    return;
  }
  await github('POST', `/actions/runs/${run.id}/rerun`);
  console.log(`${label}: re-running ${run.html_url}`);
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
