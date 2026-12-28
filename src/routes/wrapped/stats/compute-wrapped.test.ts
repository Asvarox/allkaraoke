import dayjs from 'dayjs';
import { describe, expect, it } from 'vitest';

import { GAME_MODE, SongPreview } from '~/interfaces';
import { SongStats } from '~/modules/songs/stats/common';

import { computeWrapped } from './compute-wrapped';

type StoredRun = SongStats['scores'][number];

const SONG_SECONDS = 180;

const song = (id: string, overrides: Partial<SongPreview> = {}) =>
  ({
    id,
    artist: `Artist of ${id}`,
    title: `Title of ${id}`,
    video: `video-${id}`,
    language: ['English'],
    year: '2000',
    duration: SONG_SECONDS,
    ...overrides,
  }) as SongPreview;

const run = (date: string, overrides: Partial<StoredRun> & { mode?: string; tolerance?: number } = {}): StoredRun => {
  const { mode = GAME_MODE.DUEL, tolerance = 2, ...rest } = overrides;
  return {
    setup: { id: date, players: [{ track: 0, number: 0 }], mode, tolerance } as StoredRun['setup'],
    scores: [{ name: 'Alex', score: 1_000_000 }],
    date: dayjs(date).toISOString(),
    progress: 1,
    ...rest,
  };
};

/** Enough runs to have a Wrapped, each on a day of its own and of a song of its own */
const filler = (count = 10) =>
  Object.fromEntries(
    Array.from({ length: count }, (_, index) => [`filler-${index}`, [run(`2026-02-${10 + index}T18:00`)]]),
  );

const compute = (runsBySong: Record<string, StoredRun[]>, songs: SongPreview[] = []) => {
  const stats = Object.fromEntries(
    Object.entries(runsBySong).map(([key, scores]) => [key, { plays: scores.length, scores }]),
  );
  const known = Object.keys(runsBySong).map((id) => songs.find((entry) => entry.id === id) ?? song(id));
  return computeWrapped(stats, new Map(known.map((entry) => [entry.id, entry])));
};

const computeDefined = (...args: Parameters<typeof compute>) => {
  const result = compute(...args);
  if (!result) throw new Error('Expected enough runs for a Wrapped');
  return result;
};

describe('computeWrapped', () => {
  it('needs enough runs in the year', () => {
    expect(compute(filler(9))).toBeNull();
    expect(compute({ ...filler(9), old: [run('2025-12-31T20:00')], next: [run('2027-01-01T20:00')] })).toBeNull();
    expect(compute(filler(10))).not.toBeNull();
  });

  it('survives entries without any runs stored', () => {
    const stats = { broken: { plays: 3 } as SongStats, gone: null as unknown as SongStats };
    expect(computeWrapped(stats, new Map())).toBeNull();
  });

  it('counts songs, time and points', () => {
    const stats = computeDefined({
      ...filler(10),
      repeated: [run('2026-03-01T20:00', { progress: 0.5 }), run('2026-03-02T20:00')],
    });

    expect(stats.runs).toBe(12);
    expect(stats.uniqueSongs).toBe(11);
    expect(stats.minutes).toBe(35);
    expect(stats.points).toBe(12_000_000);
    expect(stats.months.slice(0, 3)).toEqual([0, 10, 2]);
  });

  it('counts runs of songs removed from the library, but does not name them', () => {
    const stats = computeWrapped(
      { removed: { plays: 10, scores: Array.from({ length: 10 }, (_, i) => run(`2026-03-${10 + i}T20:00`)) } },
      new Map(),
    );

    expect(stats?.runs).toBe(10);
    expect(stats?.uniqueSongs).toBe(1);
    expect(stats?.uniqueSongsInGame).toBe(0);
    expect(stats?.artists).toEqual([]);
    expect(stats?.topSong).toBeNull();
    expect(stats?.best).toBeNull();
    expect(stats?.latest.song).toBeUndefined();
  });

  it('keeps a party past midnight on the day it started', () => {
    const stats = computeDefined({
      ...filler(10),
      party: [run('2026-06-13T23:30'), run('2026-06-14T02:47')],
      nextDay: [run('2026-06-14T19:00')],
    });

    expect(stats.nights).toBe(12);
    expect(stats.streak).toBe(10);
    expect(stats.latest.endedAt.format('HH:mm')).toBe('02:47');
    expect(stats.latest.song?.id).toBe('party');
  });

  describe('binge', () => {
    it('is the most songs with no long break between them', () => {
      const stats = computeDefined({
        ...filler(10),
        // 25, then 40 minutes between the end of one song and the start of the next
        evening: ['20:00', '20:28', '20:56', '21:39'].map((time) => run(`2026-06-13T${time}`)),
      });

      expect(stats.binge?.runs).toBe(3);
      expect(stats.binge?.startedAt.format('HH:mm')).toBe('19:57');
      expect(stats.binge?.endedAt.format('HH:mm')).toBe('20:56');
    });

    it('ends with a break even seconds over the limit', () => {
      // `date` is when the song ended, and each takes 3 minutes
      const evening = (lastSong: string) => ({
        ...filler(10),
        evening: ['20:00:00', '20:05:00', '20:10:00', lastSong].map((time) => run(`2026-06-13T${time}`)),
      });

      expect(computeDefined(evening('20:43:00')).binge?.runs).toBe(4);
      expect(computeDefined(evening('20:43:30')).binge?.runs).toBe(3);
    });

    it('is left out when songs were only ever sung one or two at a time', () => {
      expect(computeDefined(filler(10)).binge).toBeNull();
    });
  });

  it('ranks artists by runs across their songs', () => {
    const stats = computeDefined(
      {
        ...filler(10),
        dreams: [run('2026-03-01T20:00'), run('2026-03-02T20:00')],
        chain: [run('2026-03-03T20:00')],
      },
      [song('dreams', { artist: 'Fleetwood Mac' }), song('chain', { artist: 'Fleetwood Mac' })],
    );

    expect(stats.artists[0]).toEqual({ name: 'Fleetwood Mac', runs: 3, songs: 2 });
    expect(stats.topSong).toMatchObject({ runs: 2, song: { id: 'dreams' } });
  });

  it('finds the highest score of anyone', () => {
    const stats = computeDefined({
      ...filler(10),
      duel: [
        run('2026-03-01T20:00', {
          scores: [
            { name: 'Alex', score: 900_000 },
            { name: 'Sam', score: 2_900_000 },
          ],
        }),
      ],
    });

    expect(stats.best).toMatchObject({ name: 'Sam', score: 2_900_000, song: { id: 'duel' } });
  });

  describe('comeback', () => {
    const scored = (date: string, score: number, overrides = {}) =>
      run(date, { scores: [{ name: 'Alex', score }], ...overrides });

    it('compares the first full go at a song with the best one', () => {
      const stats = computeDefined({
        ...filler(10),
        hard: [
          scored('2026-03-01T20:00', 100_000, { progress: 0.2 }),
          scored('2026-03-02T20:00', 800_000),
          scored('2026-03-03T20:00', 700_000),
          scored('2026-03-04T20:00', 1_700_000),
        ],
      });

      expect(stats.comeback).toMatchObject({ name: 'Alex', from: 800_000, to: 1_700_000, attempts: 3 });
    });

    it('does not reward switching to an easier difficulty', () => {
      const stats = computeDefined({
        ...filler(10),
        cheated: [
          scored('2026-03-01T20:00', 800_000, { tolerance: 1 }),
          scored('2026-03-02T20:00', 2_800_000, { tolerance: 3 }),
        ],
      });

      expect(stats.comeback).toBeNull();
    });
  });

  describe('rivalry', () => {
    const duel = (date: string, alex: number, sam: number, mode?: string) =>
      run(date, {
        mode,
        // In either order, as singers swap places
        scores: [
          { name: 'Sam', score: sam },
          { name: 'Alex', score: alex },
        ].sort(() => (alex > sam ? 1 : -1)),
      });

    it('puts the one who won more first', () => {
      const stats = computeDefined({
        ...filler(10),
        duels: [duel('2026-03-01T20:00', 5, 4), duel('2026-03-02T20:00', 1, 2), duel('2026-03-03T20:00', 1, 2)],
      });

      expect(stats.rivalry).toEqual({ names: ['Sam', 'Alex'], wins: [2, 1], meetings: 3 });
    });

    it('ignores co-op and pairs that barely met', () => {
      const stats = computeDefined({
        ...filler(10),
        coop: ['01', '02', '03'].map((day) => duel(`2026-03-${day}T20:00`, 5, 4, GAME_MODE.CO_OP)),
        duels: [duel('2026-04-01T20:00', 5, 4), duel('2026-04-02T20:00', 1, 2)],
      });

      expect(stats.rivalry).toBeNull();
    });
  });

  it('dates the songs, ignoring years that make no sense', () => {
    const stats = computeDefined({ ...filler(10), carol: [run('2026-12-01T20:00')], odd: [run('2026-12-02T20:00')] }, [
      song('carol', { year: '1818' }),
      song('odd', { year: '199x' }),
    ]);

    expect(stats.era).toMatchObject({ medianYear: 2000, oldest: { year: 1818, song: { id: 'carol' } } });
    expect(stats.era?.decades[0]).toEqual({ decade: 1940, runs: 1 });
    expect(stats.era?.decades.at(-1)).toEqual({ decade: 2000, runs: 10 });
    expect(stats.era?.decades).toHaveLength(7);
  });

  it('counts songs left before halfway', () => {
    const stats = computeDefined({
      ...filler(10),
      hopeless: [run('2026-03-01T20:00', { progress: 0.1 }), run('2026-03-02T20:00', { progress: 0.3 })],
      tough: [run('2026-03-03T20:00', { progress: 0.4 }), run('2026-03-04T20:00', { progress: 0.6 })],
    });

    expect(stats.walkouts).toMatchObject({ runs: 3, song: { id: 'hopeless' } });
  });

  describe('archetype', () => {
    it('is the trait that stands out the most', () => {
      const stats = computeDefined({
        party: Array.from({ length: 20 }, (_, index) =>
          run(
            dayjs('2026-06-13T18:00')
              .add(index * 4, 'minutes')
              .toISOString(),
          ),
        ),
        ...filler(80),
      });
      expect(stats.archetype.id).toBe('marathoner');
    });

    it('falls back to the all-rounder', () => {
      expect(computeDefined(filler(12)).archetype.id).toBe('all-rounder');
    });
  });
});
