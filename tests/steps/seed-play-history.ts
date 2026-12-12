import { Page } from '@playwright/test';

import type { SingSetup, Song } from '../../src/interfaces';
import type { SongStats } from '../../src/modules/songs/stats/common';
import type { PerformanceRecording } from '../../src/modules/songs/stats/performance-recording';
import { encodePerformanceRecording } from '../../src/modules/songs/stats/performance-recording-codec';

interface SeededRun {
  song: Song;
  /** Local time, kept to today and yesterday so the rail's day labels and times don't change run to run */
  date: Date;
  mode: SingSetup['mode'];
  scores: Array<{ name: string; score: number }>;
  progress?: number;
  /** Sings along with the chart, one entry per singer, shifted by this many semitones */
  singers?: Array<{ name: string; pitchShift: number }>;
}

/** Today or `daysAgo` days before, at the given local hour */
export const dayAt = (hour: number, daysAgo = 0) => {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  date.setHours(hour, 0, 0, 0);
  return date;
};

/**
 * What a mic heard singing along with the first track, in video time. Most lines are on pitch, every
 * fourth drifts low on alternate notes and every fifth drops its last notes, so the breakdown has
 * both good and bad lines to show.
 */
const sing = (song: Song, pitchShift: number) => {
  const beatLength = 60_000 / song.bpm / song.bar;
  const timestamps: number[] = [];
  const frequencies: number[] = [];
  const lines = song.tracks[0].sections.filter((section) => section.type === 'notes');
  lines.forEach((line, lineIndex) =>
    line.notes.forEach((note, noteIndex) => {
      if (lineIndex % 5 === 4 && noteIndex > 2) return;
      const offset = lineIndex % 4 === 2 && noteIndex % 2 ? -3 : 0;
      for (let time = note.start * beatLength + 10; time < (note.start + note.length) * beatLength; time += 16) {
        const wobble = Math.sin(time / 40) * 0.2;
        timestamps.push(Math.round(time + song.gap));
        frequencies.push(440 * 2 ** ((note.pitch + offset + wobble + pitchShift - 69) / 12));
      }
    }),
  );
  return { timestamps, frequencies };
};

const recordRun = (run: SeededRun, singers: NonNullable<SeededRun['singers']>): PerformanceRecording => ({
  version: 1,
  recordedAt: run.date.toISOString(),
  scoringVersion: 1,
  song: {
    id: run.song.id,
    lastUpdate: run.song.lastUpdate,
    artist: run.song.artist,
    title: run.song.title,
    video: run.song.video,
    gap: run.song.gap,
    bpm: run.song.bpm,
    bar: run.song.bar,
  },
  setup: { id: `seeded-${run.date.getTime()}`, mode: run.mode, tolerance: 2, instrumental: false },
  tracks: [{ sections: run.song.tracks[0].sections }],
  singers: singers.map((singer, playerNumber) => ({
    name: singer.name,
    playerNumber: playerNumber as 0 | 1,
    trackIndex: 0,
    inputLag: 0,
    ...sing(run.song, singer.pitchShift),
  })),
});

/** Writes into a localForage instance's IndexedDB store, creating it when the app hasn't yet */
const putIntoIndexedDB = (page: Page, database: string, entries: Array<[key: string, value: unknown]>) =>
  page.evaluate(
    async ({ database, entries }) => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open(database);
        request.onupgradeneeded = () => request.result.createObjectStore('keyvaluepairs');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(new Error(`Failed to open IndexedDB ${database}`));
      });
      await new Promise<void>((resolve, reject) => {
        const transaction = db.transaction('keyvaluepairs', 'readwrite');
        // Byte arrays can't cross into the page as they are, so they come over as plain arrays
        entries.forEach(([key, value]) =>
          transaction.objectStore('keyvaluepairs').put(Array.isArray(value) ? new Uint8Array(value) : value, key),
        );
        transaction.oncomplete = () => resolve();
        transaction.onerror = () => reject(new Error(`IndexedDB transaction on ${database} failed`));
      });
      db.close();
    },
    { database, entries },
  );

/**
 * Stores the runs as if they had been sung, with a recording for the ones that name singers. Needs a
 * page of the app open already, and the history read afresh afterwards.
 */
export async function seedPlayHistory(page: Page, runs: SeededRun[]) {
  const stats: Record<string, SongStats> = {};
  const recordings: Array<[string, number[]]> = [];

  for (const run of runs) {
    const recordingId = run.singers ? `${String(run.date.getTime()).padStart(15, '0')}-seeded` : undefined;
    if (run.singers) {
      recordings.push([recordingId!, [...(await encodePerformanceRecording(recordRun(run, run.singers)))]]);
    }

    const songStats = (stats[run.song.id] ??= { plays: 0, scores: [] });
    songStats.plays++;
    songStats.scores.push({
      setup: { id: `seeded-${run.date.getTime()}`, mode: run.mode, tolerance: 2, players: [] },
      scores: run.scores,
      date: run.date.toISOString(),
      progress: run.progress ?? 1,
      recordingId,
    });
  }

  await putIntoIndexedDB(page, 'localforage', Object.entries(stats));
  await putIntoIndexedDB(page, 'performance-recordings', recordings);
}
