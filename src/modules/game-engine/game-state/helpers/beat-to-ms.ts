import { milliseconds } from '~/interfaces';
import getSongBeatLength, { BeatTiming } from '~/modules/songs/utils/get-song-beat-length';

export default function beatToMs(beat: number, song: BeatTiming): milliseconds {
  return getSongBeatLength(song) * beat;
}
