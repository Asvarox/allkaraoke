import { MIDDLEA, SEMITONE } from '~/consts';

/** The semitone (MIDI number) a frequency is nearest to, which is what a reading is scored by */
export default function pitchFromFrequency(frequency: number) {
  return Math.round(12 * (Math.log(frequency / MIDDLEA) / Math.log(2))) + SEMITONE;
}
