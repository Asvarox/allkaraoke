import { getMelody, getMelodyLength, singMelody } from './melody';

describe('getMelody', () => {
  it('shows as many bars as fit the width', () => {
    expect(getMelodyLength(getMelody(0, 1200))).toBe(16);
    expect(getMelodyLength(getMelody(0, 500))).toBe(9);
    expect(getMelodyLength(getMelody(0, 100))).toBe(5);
  });

  it('ends with a gold note', () => {
    expect(getMelody(1, 1200).at(-1)?.type).toBe('star');
    expect(getMelody(1, 100).at(-1)?.type).toBe('star');
  });

  it('starts over after the last line', () => {
    expect(getMelody(4, 1200)).toEqual(getMelody(0, 1200));
  });
});

describe('singMelody', () => {
  it('covers every note from start to end', () => {
    const notes = getMelody(0, 1200);

    [0, 1].forEach((player) => {
      const parts = singMelody(notes, 0, player);
      notes.forEach((note) => {
        const sung = parts.filter((part) => part.note === note).reduce((sum, { length }) => sum + length, 0);
        expect(sung).toBeCloseTo(note.length);
      });
    });
  });
});
