import dayjs, { Dayjs } from 'dayjs';

import { SingSetup, SongPreview } from '~/interfaces';
import { SongStats } from '~/modules/songs/stats/common';
import { isWrappedYear } from '~/routes/wrapped/wrapped-season';

/** For songs that have no length stored, or are gone from the library */
const TYPICAL_SONG_SECONDS = 210;

/** One song sung */
export interface Run {
  songKey: string;
  /** Missing when the song has been removed from the library */
  song: SongPreview | undefined;
  startedAt: Dayjs;
  endedAt: Dayjs;
  sungSeconds: number;
  /** 0-1, how much of the song was sung */
  progress: number;
  mode: SingSetup['mode'];
  tolerance: number;
  scores: Array<{ name: string; score: number }>;
}

/** The year's runs, oldest first */
export function collectRuns(allStats: Record<string, SongStats>, songsByKey: Map<string, SongPreview>): Run[] {
  return Object.entries(allStats)
    .flatMap(([songKey, songStats]) => {
      const song = songsByKey.get(songKey);

      return (songStats?.scores ?? [])
        .filter((run) => isWrappedYear(run.date))
        .map((run): Run => {
          const progress = run.progress ?? 1;
          const sungSeconds = (song?.duration ?? TYPICAL_SONG_SECONDS) * progress;
          // A run is stored as the song ends
          const endedAt = dayjs(run.date);

          return {
            songKey,
            song,
            startedAt: endedAt.subtract(sungSeconds, 'seconds'),
            endedAt,
            sungSeconds,
            progress,
            mode: run.setup.mode,
            tolerance: run.setup.tolerance,
            scores: run.scores,
          };
        });
    })
    .sort((a, b) => a.endedAt.valueOf() - b.endedAt.valueOf());
}
