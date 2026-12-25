import { useAsync, useAsyncRetry } from 'react-use';

import SongsService from '~/modules/songs/songs-service';
import { getAllStats, getSongKey } from '~/modules/songs/stats/common';
import { fixStoredMergedTrackScores } from '~/modules/songs/stats/merged-track-score-fix';

import { computeWrapped } from './stats/compute-wrapped';
import useWrappedEnabled from './use-wrapped-enabled';
import { countRunsInYear, isWrappedSeason, MIN_RUNS } from './wrapped-season';

/** `stats` is `null` when too little was sung in the year */
export function useWrapped() {
  const { value, loading, error, retry } = useAsyncRetry(async () => {
    // Scores of old duets might still be getting corrected
    await fixStoredMergedTrackScores();
    // Without the library there are no names to show, but the counts still work
    const [allStats, index] = await Promise.all([getAllStats(), SongsService.getIndex().catch(() => [])]);
    const songsByKey = new Map(index.map((song) => [getSongKey(song), song]));

    return { stats: computeWrapped(allStats, songsByKey), runs: countRunsInYear(allStats) };
  }, []);

  return { loading, error, retry, stats: value?.stats ?? null, runs: value?.runs ?? 0 };
}

/** Whether to point the player to their Wrapped: with the feature on, in season, and with enough sung */
export function useWrappedOffer() {
  const isOn = !!useWrappedEnabled() && isWrappedSeason();
  const { value: songsSung = 0 } = useAsync(async () => (isOn ? countRunsInYear(await getAllStats()) : 0), [isOn]);

  return { isAvailable: isOn && songsSung >= MIN_RUNS, songsSung };
}
