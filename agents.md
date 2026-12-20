# Agent Instructions

- The baseline branch is called `master` (not `main`, not `trunk` etc)
- This project uses React Compiler and thus callbacks and values don't need to be manually memoized

## Commands

### Type checking

When asked to verify types or check for type errors, run:

```bash
pnpm type-check
```

### Linting and formatting

Use the package.json scripts, not the underlying tools directly:

```bash
pnpm lint          # lint
pnpm format        # format
pnpm format-check  # check formatting
```

### Unused files

When asked to find or remove unused files, run:

```bash
pnpm knip
```

### Tests

- `pnpm test` - unit tests (`*.test.ts(x)`, happy-dom)
- `pnpm test:browser` - tests that need a real browser (`*.browser.test.ts(x)`: canvas drawing, visual regression via `toMatchScreenshot`, mic input), run in Vitest browser mode with Playwright's Chromium. Its screenshot references in `__snapshots__/` are not committed (see below)
- `pnpm storybook:screenshots` - screenshots every Storybook story (`tests/storybook/stories.spec.ts`). Its references are not committed (see below). Tag a story `no-screenshot` to leave it out
- Screenshot references (Vitest browser, `tests/visual-regression`, Storybook) are not committed: master's live in an R2 bucket, and `pnpm snapshots:pull` downloads them. The `-linux` and `-ci` copies still tracked in git are stale leftovers, due to be removed - never commit changes to them. CI (`.github/workflows/visual-snapshots.yml`) renders them on every PR and links an old / new / diff gallery from the PR description. Merging the PR makes them master's new baseline. On PRs from forks the gallery is only a `visual-diff-report` artifact of the workflow run. Locally rendered (`-darwin`) references stay on your machine

## Browser preview

- When opening the game in the integrated browser, mute it first: run `localStorage.setItem('settings-master-muted', 'true'); location.reload();` via the browser JS tool. Skip this when the task involves audio or volume.

## Styling

- Do not use Material UI or Emotion for new styles or new UI components. Use Tailwind utility classes and existing AKUI primitives instead.

## Comments

Unless explaining a workflow or a process, keep the comments to at most 2 lines
