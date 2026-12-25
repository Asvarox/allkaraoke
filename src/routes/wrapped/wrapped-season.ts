import dayjs from 'dayjs';

import { SongStats } from '~/modules/songs/stats/common';

export const WRAPPED_YEAR = 2026;

/** Songs sung in the year it takes to have a Wrapped worth watching */
export const MIN_RUNS = 10;

/** Those who sang more songs than this get a prompt about it, on top of the menu's tile */
export const PROMPT_ABOVE_RUNS = 50;

/** The menu advertises Wrapped from December until the end of the following January */
export const isWrappedSeason = (now = dayjs()) =>
  (now.year() === WRAPPED_YEAR && now.month() === 11) || (now.year() === WRAPPED_YEAR + 1 && now.month() === 0);

export const isWrappedYear = (date: string) => dayjs(date).year() === WRAPPED_YEAR;

export const countRunsInYear = (allStats: Record<string, SongStats>) =>
  Object.values(allStats)
    // There might be entries with only `{ plays: number }` stored
    .flatMap((songStats) => songStats?.scores ?? [])
    .filter((run) => isWrappedYear(run.date)).length;
