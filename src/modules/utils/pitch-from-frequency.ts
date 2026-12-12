import { MIDDLEA, SEMITONE } from '~/consts';

/** Semitones from A4 to a frequency, fractional */
const semitonesFromA = (frequency: number) => 12 * (Math.log(frequency / MIDDLEA) / Math.log(2));

/** The pitch (MIDI number) of a frequency, between semitones too */
export const frequencyToPitch = (frequency: number) => semitonesFromA(frequency) + SEMITONE;

/** The semitone (MIDI number) a frequency is nearest to, which is what a reading is scored by */
export default function pitchFromFrequency(frequency: number) {
  return Math.round(semitonesFromA(frequency)) + SEMITONE;
}
