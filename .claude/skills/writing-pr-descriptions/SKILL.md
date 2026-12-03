---
name: writing-pr-descriptions
description: 'How to write pull request titles and descriptions for this repo — a short summary of what changed and why, not a log of how the change was arrived at. Use whenever creating a PR (gh pr create) or editing a PR body.'
---

# Writing PR Descriptions

A PR description tells a reviewer what the change is. It is not a record of the session that
produced it. Keep it short enough to read in under a minute.

## Include

- **Summary** — one to three sentences on what changes and why.
- **Changes** — a few bullets naming the notable changes, grouped by area when it helps. Describe
  behaviour or outcome, not every file touched.
- **Anything a reviewer must know** — breaking changes, migrations, follow-ups left out on purpose,
  or how to verify when it isn't obvious. Omit the section when there's nothing to say.

## Leave out

- The process: what was tried first, dead ends, how the bug was tracked down, the order work was done.
- Restating the diff line by line, or listing every file.
- Routine verification (“ran lint, type-check and tests”) — CI shows that. Mention testing only when
  it was manual or unusual.
- Filler: background the reviewer already has, closing summaries, self-assessment (“robust”, “clean”).

If a decision needs justifying, state the reason in one line rather than narrating how you reached it.

## Example

Too much:

> I started by looking at how leaderboard scores were synced and noticed corrections were being
> applied to the wrong run. After investigating I tried keying by event id, but that broke merges,
> so I switched to pinning by run id. I then updated the sync logic, added tests, and ran
> `pnpm test` and `pnpm type-check`, which both pass…

Right size:

> ## Summary
> Event score corrections now attach to the run they were made for, and stay in sync after merges.
>
> ## Changes
> - Pin corrections to run id instead of event id
> - Re-sync corrections after leaderboard merges
