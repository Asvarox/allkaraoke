import { NotesSection, Section } from '~/interfaces';
import { generateNote } from '~/modules/utils/test-utils';

import { analyseSinger, getReplayPoints } from './analyse-performance';
import { PerformanceRecording, RecordedSinger } from './performance-recording';

/** 150 bpm with 4 beats to the bar */
const BEAT_LENGTH = 100;
const A4 = 440;

const line = (start: number, pitch = 69): NotesSection => ({
  type: 'notes',
  start,
  notes: [0, 1, 2, 3].map((offset) => generateNote(start + offset, 1, { pitch, lyrics: `${offset}` })),
});

const sections: Section[] = [line(0), { type: 'pause', start: 4, end: 10 }, line(10)];

/** One reading every 16ms from `fromBeat` to `toBeat`, in video time for a song starting `gap` ms in */
const sing = (fromBeat: number, toBeat: number, frequency: number, gap = 0) => {
  const timestamps: number[] = [];
  for (let time = fromBeat * BEAT_LENGTH; time <= toBeat * BEAT_LENGTH; time += 16) timestamps.push(time + gap);
  return { timestamps, frequencies: timestamps.map(() => frequency) };
};

const recordingWithGap = (gap: number, ...parts: Array<ReturnType<typeof sing>>) => {
  const singer: RecordedSinger = {
    name: 'Alex',
    playerNumber: 0,
    trackIndex: 0,
    inputLag: 0,
    timestamps: parts.flatMap((part) => part.timestamps),
    frequencies: parts.flatMap((part) => part.frequencies),
  };
  const recording: PerformanceRecording = {
    version: 1,
    recordedAt: '2026-12-11T20:00:00.000Z',
    scoringVersion: 1,
    song: { id: 'song', lastUpdate: undefined, artist: 'Artist', title: 'Title', video: '', gap, bpm: 150, bar: 4 },
    setup: { id: 'setup', mode: undefined, tolerance: 1, instrumental: false },
    tracks: [{ sections }],
    singers: [singer],
  };
  return { recording, singer };
};
const recordingOf = (...parts: Array<ReturnType<typeof sing>>) => recordingWithGap(0, ...parts);

describe('analyseSinger', () => {
  it('counts every note as hit when the whole song is sung on pitch', () => {
    const { recording, singer } = recordingOf(sing(0, 4, A4), sing(10, 14, A4));

    const analysis = analyseSinger(recording, singer);

    expect(analysis.notesHit).toBe(8);
    expect(analysis.notesTotal).toBe(8);
    expect(analysis.accuracy).toBeGreaterThan(0.95);
    expect(analysis.lines.map((result) => result.missedNotes)).toEqual([0, 0]);
  });

  it('shows the line that was not sung as missed', () => {
    const { recording, singer } = recordingOf(sing(0, 4, A4));

    const analysis = analyseSinger(recording, singer);

    expect(analysis.lines[0].accuracy).toBeGreaterThan(0.95);
    expect(analysis.lines[1]).toEqual(expect.objectContaining({ accuracy: 0, missedNotes: 4, lyrics: '0123' }));
    expect(analysis.notesHit).toBe(4);
  });

  it('tells singing below the notes apart from singing above them', () => {
    const threeSemitonesDown = A4 * 2 ** (-3 / 12);
    const { recording, singer } = recordingOf(sing(0, 4, threeSemitonesDown));

    const analysis = analyseSinger(recording, singer);

    expect(analysis.flatBeats).toBeGreaterThan(3);
    expect(analysis.sharpBeats).toBe(0);
    expect(analysis.lines[0].missedNotes).toBe(4);
  });

  it('places readings on the chart by the gap the song had when it was sung', () => {
    const { recording, singer } = recordingWithGap(2000, sing(10, 14, A4, 2000));

    const analysis = analyseSinger(recording, singer);

    expect(analysis.lines.map((result) => result.missedNotes)).toEqual([4, 0]);
  });
});

describe('getReplayPoints', () => {
  it('draws readings in the octave of the note they were sung against', () => {
    const { recording, singer } = recordingOf(sing(0, 1, A4 / 2));

    const points = getReplayPoints(recording, singer, line(0).notes, 0, 4);

    expect(points.length).toBeGreaterThan(0);
    points.forEach((point) => expect(point.pitch).toBeCloseTo(69));
  });

  it('leaves out readings outside of the range', () => {
    const { recording, singer } = recordingOf(sing(0, 4, A4), sing(10, 14, A4));

    const points = getReplayPoints(recording, singer, line(10).notes, 10, 14);

    expect(points.every((point) => point.beat >= 10)).toBe(true);
  });
});
