import { useAsync } from 'react-use';

import SongsService from '~/modules/songs/songs-service';
import { getAllStats, getSongKey } from '~/modules/songs/stats/common';

import { computeWrapped } from './stats/compute-wrapped';
import { countRunsInYear, isWrappedSeason, MIN_RUNS } from './wrapped-season';

/** `stats` is `null` when too little was sung in the year */
export function useWrapped() {
  const { value, loading } = useAsync(async () => {
    // Without the library there are no names to show, but the counts still work
    const [allStats, index] = await Promise.all([getAllStats(), SongsService.getIndex().catch(() => [])]);
    const songsByKey = new Map(index.map((song) => [getSongKey(song), song]));

    return { stats: computeWrapped(allStats, songsByKey), runs: countRunsInYear(allStats) };
  }, []);

  return { loading, stats: value?.stats ?? null, runs: value?.runs ?? 0 };
}

/** Whether to point the player to their Wrapped: in season, and with enough sung */
export function useWrappedAvailable() {
  const { value } = useAsync(async () => isWrappedSeason() && countRunsInYear(await getAllStats()) >= MIN_RUNS, []);
  return value ?? false;
}
