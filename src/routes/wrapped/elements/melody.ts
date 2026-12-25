import { Note } from '~/interfaces';

/** Semitones above the lowest note of the tune, and beats. Every line of Auld Lang Syne has the same rhythm */
const LENGTHS = [1, 1.5, 0.5, 1, 1, 1.5, 0.5, 1, 1, 1.5, 0.5, 1, 1, 3];
const LINES = [
  [0, 5, 5, 5, 9, 7, 5, 7, 9, 5, 5, 9, 12, 14],
  [14, 12, 9, 9, 5, 7, 5, 7, 9, 5, 2, 2, 0, 5],
  [14, 12, 9, 9, 5, 7, 5, 7, 14, 12, 9, 9, 12, 14],
  [14, 12, 9, 9, 5, 7, 5, 7, 9, 5, 2, 2, 0, 5],
];

export const LOWEST_PITCH = 0;
export const HIGHEST_PITCH = 14;

/** How many notes to show for a pickup and one, two or three bars: 5, 9 or 16 beats */
const NOTES_PER_SPAN = [5, 9, LENGTHS.length];
/** In the game's note size. The shortest notes last half a beat, which at this width is about as wide as they are tall */
const MIN_BEAT_WIDTH = 76;

/** A line of the tune, cut after as many bars as the width has room for. It ends with a gold note */
export function getMelody(line: number, width: number): Note[] {
  const pitches = LINES[line % LINES.length];
  const spans = NOTES_PER_SPAN.map((count) =>
    LENGTHS.slice(0, count).map<Note>((length, index) => ({
      start: LENGTHS.slice(0, index).reduce((sum, beats) => sum + beats, 0),
      length,
      pitch: pitches[index],
      type: index === count - 1 ? 'star' : 'normal',
      lyrics: '',
    })),
  );

  return spans.findLast((notes) => width / getMelodyLength(notes) >= MIN_BEAT_WIDTH) ?? spans[0];
}

export const getMelodyLength = (notes: Note[]) => {
  const last = notes[notes.length - 1];
  return last.start + last.length;
};

export interface SungPart {
  note: Note;
  start: number;
  length: number;
  /** Semitones off the note, 0 for a hit */
  distance: number;
  isPerfect: boolean;
}

/** How a player sings the line: mostly right, now and then finding the note only after a while */
export function singMelody(notes: Note[], line: number, player: number): SungPart[] {
  return notes.flatMap((note, index): SungPart[] => {
    const { start, length } = note;
    const roll = index + line * 3 + player * 4;

    if (roll % 7 === 3 && length >= 1) {
      const missed = length * 0.4;
      return [
        { note, start, length: missed, distance: note.pitch > 7 ? -3 : 3, isPerfect: false },
        { note, start: start + missed, length: length - missed, distance: 0, isPerfect: false },
      ];
    }
    return [{ note, start, length, distance: 0, isPerfect: roll % 5 !== 1 }];
  });
}
