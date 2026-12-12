import { NotesSection, Section } from '~/interfaces';
import { generateNote } from '~/modules/utils/test-utils';

import { capturePerformance, PerformanceRecording } from './performance-recording';
import { decodePerformanceRecording, encodePerformanceRecording } from './performance-recording-codec';

const line = (start: number): NotesSection => ({
  type: 'notes',
  start,
  notes: [0, 1, 2, 3].map((offset) => generateNote(start + offset, 1, { pitch: 69, lyrics: `${offset}` })),
});
const sections: Section[] = [line(0), { type: 'pause', start: 4, end: 10 }, line(10)];

const fakeGameState = (players: Array<Array<{ timestamp: number; frequency: number }>>) => {
  const track = { sections, changes: [] };
  return {
    getSong: () => ({
      id: 'a-t',
      lastUpdate: '2026-01-01',
      artist: 'A',
      title: 'T',
      video: 'v',
      gap: 500,
      bpm: 120,
      bar: 4,
    }),
    getSingSetup: () => ({ id: 'setup', mode: 'duel', tolerance: 2, instrumental: true, players: [] }),
    getPlayers: () =>
      players.map((records, number) => ({
        getNumber: () => number,
        getTrack: () => track,
        getPlayerFrequencies: () => records,
      })),
    getTolerance: () => 2,
  } as unknown as Parameters<typeof capturePerformance>[0];
};

describe('capturePerformance', () => {
  it('keeps the voiced readings in video time and shares one chart between singers on the same track', () => {
    const gameState = fakeGameState([
      [
        { timestamp: 10.4, frequency: 440.04 },
        { timestamp: 26, frequency: 0 },
      ],
      [{ timestamp: 42, frequency: 220 }],
    ]);

    const recording = capturePerformance(gameState, (number) => ({
      name: number === 0 ? 'Alex' : 'Sam',
      inputLag: 30 + number,
    }));

    expect(recording?.tracks).toEqual([{ sections }]);
    expect(recording?.singers).toEqual([
      { name: 'Alex', playerNumber: 0, trackIndex: 0, inputLag: 30, timestamps: [510.4], frequencies: [440.04] },
      { name: 'Sam', playerNumber: 1, trackIndex: 0, inputLag: 31, timestamps: [542], frequencies: [220] },
    ]);
  });

  it('keeps the timing and setup the run was scored with', () => {
    const recording = capturePerformance(fakeGameState([]), () => ({ name: '', inputLag: 0 }));

    expect(recording).toEqual(
      expect.objectContaining({
        song: { id: 'a-t', lastUpdate: '2026-01-01', artist: 'A', title: 'T', video: 'v', gap: 500, bpm: 120, bar: 4 },
        setup: { id: 'setup', mode: 'duel', tolerance: 2, instrumental: true },
        scoringVersion: expect.any(Number),
        recordedAt: expect.any(String),
      }),
    );
  });
});

const recordingOf = (timestamps: number[], frequencies: number[]): PerformanceRecording => ({
  version: 1,
  recordedAt: '2026-01-01T00:00:00.000Z',
  scoringVersion: 2,
  song: { id: 'a-t', lastUpdate: undefined, artist: 'A', title: 'T', video: 'v', gap: 500, bpm: 120, bar: 4 },
  setup: { id: 'setup', mode: undefined, tolerance: 2, instrumental: false },
  tracks: [{ sections }],
  singers: [{ name: 'Alex', playerNumber: 0, trackIndex: 0, inputLag: 30, timestamps, frequencies }],
});

describe('encodePerformanceRecording', () => {
  it('stores the readings compactly and gives them back at ms and cent precision', async () => {
    const timestamps = Array.from({ length: 2000 }, (_, i) => 500 + i * 16.6);
    const frequencies = timestamps.map((_, i) => 440 * 2 ** (Math.sin(i / 10) / 6));
    const recording = recordingOf(timestamps, frequencies);

    const bytes = await encodePerformanceRecording(recording);
    const decoded = await decodePerformanceRecording(bytes);

    expect(bytes.byteLength).toBeLessThan(JSON.stringify(recording).length / 5);
    expect({ ...decoded, singers: [] }).toEqual({ ...recording, singers: [] });
    expect(decoded.singers[0]).toEqual(expect.objectContaining({ name: 'Alex', inputLag: 30 }));
    expect(decoded.singers[0].timestamps).toEqual(timestamps.map(Math.round));
    decoded.singers[0].frequencies.forEach((frequency, i) => expect(frequency / frequencies[i]).toBeCloseTo(1, 3));
  });
});

describe('storePerformanceRecording', () => {
  const localStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage')!;

  beforeEach(() => {
    vi.resetModules();
    vi.useFakeTimers();
    // Without localStorage the recordings are kept in memory
    Reflect.deleteProperty(globalThis, 'localStorage');
  });
  afterEach(() => {
    Object.defineProperty(globalThis, 'localStorage', localStorage);
    vi.useRealTimers();
  });

  it('reads back what was stored and keeps only the most recent recordings', async () => {
    const module = await import('./performance-recording');
    const ids: string[] = [];
    for (let i = 0; i <= module.MAX_STORED_RECORDINGS; i++) {
      vi.advanceTimersByTime(1);
      const id = module.createRecordingId(`setup-${i}`);
      await module.storePerformanceRecording(id, recordingOf([500 + i], [440]));
      ids.push(id);
    }

    expect(await module.fetchPerformanceRecording(ids[0])).toBeNull();
    expect((await module.fetchPerformanceRecording(ids[1]))?.singers[0].timestamps).toEqual([501]);
    expect((await module.fetchPerformanceRecording(ids.at(-1)!))?.singers[0].timestamps).toEqual([
      500 + module.MAX_STORED_RECORDINGS,
    ]);
  });
});
