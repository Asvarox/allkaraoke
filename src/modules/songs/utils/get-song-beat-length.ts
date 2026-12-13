import { memoize } from 'es-toolkit';

import { milliseconds } from '~/interfaces';

/** What a song's beat length follows: a chart, or the timing a recording kept of one */
export type BeatTiming = { bpm: number; bar?: number };

export default memoize(function getSongBeatLength(song: BeatTiming): milliseconds {
  return (60 / song.bpm / (song.bar ?? 4)) * 1000;
});
