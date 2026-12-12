---
name: writing-pr-descriptions
description: 'How to write pull request titles and descriptions for this repo — a brief, factual list of what changed, without motivation, goals or process. Use whenever creating a PR (gh pr create) or editing a PR body.'
---

# Writing PR Descriptions

A PR description states what the change does. Nothing else. A reviewer should read it in
about ten seconds.

## Format

- **Title** — what changed, in a few words, imperative or plain (“Pin score corrections to run id”).
- **Body** — a short bullet list of the changes, one line each. Usually 1–5 bullets. No headings
  needed for small PRs; use `## Changes` only when the list is long enough to need grouping.
- Add a line only for something a reviewer cannot miss: a breaking change, a migration, or a
  required manual step. Otherwise nothing.

## Leave out

- **Why** — no motivation, background, problem statement or bug story.
- **Goals and outcomes** — no “so that…”, “this will…”, “to improve…”, expected benefits.
- **Process** — what was tried, how it was found, order of work.
- **Testing** — no “ran lint/tests”. CI shows it.
- **Implementation detail** — no file lists, function names or internals unless the name *is* the
  change (a renamed API, a new setting).
- **Filler** — no summaries of the bullets, no self-assessment, no closing remarks.

Each bullet names a change. If a bullet contains “because”, “so that”, “to make”, or “in order
to”, cut that clause.

## Example

Too much:

> ## Summary
> Score corrections were sometimes applied to the wrong run, which confused players. This PR
> pins them to the run id so leaderboards stay accurate after merges.
>
> ## Changes
> - Pin corrections to run id instead of event id, so they no longer drift
> - Re-sync corrections after merges to keep leaderboards consistent

Right size:

> - Pin score corrections to run id instead of event id
> - Re-sync corrections after leaderboard merges
