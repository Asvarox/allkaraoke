import { reset, runInDurableObject } from 'cloudflare:test';
import { env as workerEnv } from 'cloudflare:workers';
import christmasSongIds from 'virtual:christmas-song-ids';
import { afterEach, describe, expect, it } from 'vitest';

import { LEADERBOARD_EVENTS } from '../src/modules/leaderboard/consts';
import { BOARD_KV_KEY, BoardResponse, eventBoardKvKey, LeaderboardSubmission } from '../src/modules/leaderboard/types';
import type { LeaderboardBoard } from './leaderboard-do';
import { BOARD_SIZE, GLOBAL_BOARD_WINDOW_MS, NOTES_RETENTION_MS } from './leaderboard-do';

const notesBlob = new Uint8Array([1, 2, 3, 4]);

const getBoard = () => {
  const namespace = workerEnv.LEADERBOARD_BOARD as DurableObjectNamespace<LeaderboardBoard>;

  return namespace.get(namespace.idFromName('board'));
};

const generateSubmission = (overrides: Partial<LeaderboardSubmission> = {}): LeaderboardSubmission => ({
  clientId: 'client-1',
  songId: 'song-1',
  artist: 'Artist',
  title: 'Title',
  songLastUpdate: '2026-01-01',
  score: 1_500_000,
  tolerance: 2,
  mode: 'PASS_THE_MIC',
  trackIndex: 0,
  inputLag: 100,
  name: 'Player',
  country: 'pl',
  notesHash: 'hash',
  notes: notesBlob,
  ...overrides,
});

afterEach(async () => {
  await reset();
});

describe('LeaderboardBoard', () => {
  it('stores a submission and projects it onto the board', async () => {
    const board = getBoard();

    const result = await board.submit(generateSubmission(), notesBlob);

    expect(result).toEqual({ accepted: true });
    expect((await board.projection()).entries).toEqual([
      expect.objectContaining({ name: 'Player', country: 'pl', score: 1_500_000, songId: 'song-1' }),
    ]);
  });

  it('never exposes the client id or the row id on the public board', async () => {
    const board = getBoard();
    await board.submit(generateSubmission(), notesBlob);

    const [entry] = (await board.projection()).entries;

    expect(entry).not.toHaveProperty('clientId');
    expect(entry).not.toHaveProperty('id');
  });

  it('keeps a row sung on Easy off the global board but on the song board for Easy', async () => {
    const board = getBoard();

    await board.submit(generateSubmission({ clientId: 'client-easy', tolerance: 3, score: 3_000_000 }), notesBlob);
    await board.submit(generateSubmission({ clientId: 'client-medium' }), notesBlob);

    expect((await board.projection()).entries).toEqual([expect.objectContaining({ score: 1_500_000, tolerance: 2 })]);
    expect(await board.listForAdmin()).toHaveLength(2);

    // The whole reason Easy is stored: its own per-song board, where it is ranked against Easy only
    expect((await board.songBoard('song-1', 3, null)).entries).toEqual([
      expect.objectContaining({ score: 3_000_000, tolerance: 3 }),
    ]);
    expect((await board.songBoard('song-1', 2, null)).entries).toEqual([
      expect.objectContaining({ score: 1_500_000, tolerance: 2 }),
    ]);
  });

  it('rebuilds the projection over the stored rows on demand', async () => {
    const board = getBoard();
    await board.submit(generateSubmission(), notesBlob);

    // The write path already rebuilt it; the point is that asking again is safe and reports the board
    expect(await board.rebuild()).toEqual({ entries: 1 });
    expect(JSON.parse((await workerEnv.LEADERBOARD_KV!.get(BOARD_KV_KEY))!).entries).toHaveLength(1);
  });

  it('keeps the higher score for a repeated client, song and name', async () => {
    const board = getBoard();

    await board.submit(generateSubmission({ score: 2_000_000 }), notesBlob);
    const lower = await board.submit(generateSubmission({ score: 1_200_000 }), notesBlob);
    const higher = await board.submit(generateSubmission({ score: 3_000_000 }), notesBlob);

    expect(lower).toEqual({ accepted: false, reason: 'lower-score' });
    expect(higher).toEqual({ accepted: true });
    expect((await board.projection()).entries).toEqual([expect.objectContaining({ score: 3_000_000 })]);
  });

  it('keeps a row per difficulty, so a higher Easy run leaves the Medium row on the global board', async () => {
    const board = getBoard();

    await board.submit(generateSubmission({ tolerance: 2, score: 2_000_000 }), notesBlob);
    const easy = await board.submit(generateSubmission({ tolerance: 3, score: 3_000_000 }), notesBlob);

    expect(easy).toEqual({ accepted: true });
    expect(await board.listForAdmin()).toHaveLength(2);
    expect((await board.projection()).entries).toEqual([expect.objectContaining({ score: 2_000_000, tolerance: 2 })]);
    expect((await board.songBoard('song-1', 2, null)).entries).toEqual([expect.objectContaining({ score: 2_000_000 })]);
  });

  it('ranks a player once per song on the global board, with their best Hard or Medium row', async () => {
    const board = getBoard();

    await board.submit(generateSubmission({ tolerance: 1, score: 1_800_000 }), notesBlob);
    await board.submit(generateSubmission({ tolerance: 2, score: 2_200_000 }), notesBlob);
    await board.submit(generateSubmission({ songId: 'song-2', tolerance: 1, score: 1_100_000 }), notesBlob);

    expect((await board.projection()).entries).toEqual([
      expect.objectContaining({ songId: 'song-1', score: 2_200_000, tolerance: 2 }),
      expect.objectContaining({ songId: 'song-2', score: 1_100_000 }),
    ]);
    expect((await board.songBoard('song-1', 1, null)).entries).toEqual([expect.objectContaining({ score: 1_800_000 })]);
  });

  it('replaces the per-song unique index of an older board on start', async () => {
    const board = getBoard();

    await runInDurableObject(board, (instance: LeaderboardBoard, state) => {
      state.storage.sql.exec(`DROP INDEX records_dedupe_by_version`);
      state.storage.sql.exec(`CREATE UNIQUE INDEX records_dedupe ON records (client_id, song_id, name_normalized)`);
      (instance as unknown as { createSchema: () => void }).createSchema();
    });

    await board.submit(generateSubmission({ tolerance: 2 }), notesBlob);
    expect(await board.submit(generateSubmission({ tolerance: 3 }), notesBlob)).toEqual({ accepted: true });
  });

  it('ranks the instrumental as a song of its own', async () => {
    const board = getBoard();

    await board.submit(generateSubmission({ score: 2_000_000 }), notesBlob);
    // Lower than the original, but on another board, so it doesn't lose to it
    expect(await board.submit(generateSubmission({ score: 1_500_000, instrumental: true }), notesBlob)).toEqual({
      accepted: true,
    });

    expect((await board.projection()).entries).toEqual([
      expect.not.objectContaining({ instrumental: expect.anything() }),
      expect.objectContaining({ score: 1_500_000, instrumental: true }),
    ]);
    expect((await board.songBoard('song-1', 2, null)).entries).toEqual([expect.objectContaining({ score: 2_000_000 })]);
    expect(await board.songBoard('song-1', 2, 1_000_000, true)).toEqual(
      expect.objectContaining({ total: 1, position: 2, entries: [expect.objectContaining({ score: 1_500_000 })] }),
    );
  });

  it('keeps the higher instrumental score per player', async () => {
    const board = getBoard();

    await board.submit(generateSubmission({ score: 1_500_000, instrumental: true }), notesBlob);
    expect(await board.submit(generateSubmission({ score: 1_400_000, instrumental: true }), notesBlob)).toEqual({
      accepted: false,
      reason: 'lower-score',
    });
  });

  it('adds the instrumental column to a board created before it', async () => {
    const board = getBoard();

    await runInDurableObject(board, (instance: LeaderboardBoard, state) => {
      state.storage.sql.exec(`DROP INDEX records_dedupe_by_version`);
      state.storage.sql.exec(`DROP INDEX records_song_version_board`);
      state.storage.sql.exec(`ALTER TABLE records DROP COLUMN instrumental`);
      state.storage.sql.exec(
        `CREATE UNIQUE INDEX records_dedupe_by_tolerance ON records (client_id, song_id, name_normalized, tolerance)`,
      );
      (instance as unknown as { createSchema: () => void }).createSchema();
    });

    await board.submit(generateSubmission(), notesBlob);
    expect(await board.submit(generateSubmission({ instrumental: true }), notesBlob)).toEqual({ accepted: true });
  });

  it('merges duplicate songs without mixing the original and instrumental rows', async () => {
    const board = getBoard();

    await board.submit(generateSubmission({ songId: 'old', score: 1_800_000 }), notesBlob);
    await board.submit(generateSubmission({ songId: 'new', score: 1_200_000, instrumental: true }), notesBlob);

    expect(await board.mergeSongs([{ from: 'old', to: 'new', artist: 'Artist', title: 'Title' }])).toEqual({
      moved: 1,
      dropped: 0,
    });
    expect((await board.songBoard('new', 2, null)).total).toBe(1);
    expect((await board.songBoard('new', 2, null, true)).total).toBe(1);
  });

  it('treats names differing only by case or whitespace as the same row', async () => {
    const board = getBoard();

    await board.submit(generateSubmission({ name: 'Player One', score: 1_100_000 }), notesBlob);
    await board.submit(generateSubmission({ name: '  player   one ', score: 2_100_000 }), notesBlob);

    const { entries } = await board.projection();
    expect(entries).toHaveLength(1);
    // Only the dedupe key is collapsed — the displayed name keeps the player's own spacing
    expect(entries[0]).toMatchObject({ name: 'player   one', score: 2_100_000 });
  });

  it('gives distinct names their own rows', async () => {
    const board = getBoard();

    await board.submit(generateSubmission({ name: 'Ann', score: 2_000_000 }), notesBlob);
    await board.submit(generateSubmission({ name: 'Bob', score: 1_000_000 }), notesBlob);

    expect((await board.projection()).entries.map((entry) => entry.name)).toEqual(['Ann', 'Bob']);
  });

  it('writes the projection to KV on every accepted write', async () => {
    const board = getBoard();
    await board.submit(generateSubmission({ score: 2_500_000 }), notesBlob);

    const stored = await workerEnv.LEADERBOARD_KV.get<BoardResponse>(BOARD_KV_KEY, 'json');

    expect(stored?.entries).toEqual([expect.objectContaining({ score: 2_500_000 })]);
  });

  it('moves rows of a merged song onto its parent, keeping the better score of a player on both', async () => {
    const board = getBoard();
    await board.submit(generateSubmission({ songId: 'dupe', name: 'Ann', score: 2_000_000 }), notesBlob);
    await board.submit(generateSubmission({ songId: 'dupe', name: 'Bob', score: 1_500_000 }), notesBlob);
    await board.submit(generateSubmission({ songId: 'dupe', name: 'Cid', score: 1_200_000 }), notesBlob);
    await board.submit(generateSubmission({ songId: 'parent', name: 'Bob', score: 1_800_000 }), notesBlob);
    await board.submit(generateSubmission({ songId: 'parent', name: 'Cid', score: 1_000_000 }), notesBlob);

    const merge = { from: 'dupe', to: 'parent', artist: 'Parent Artist', title: 'Parent Title' };
    expect(await board.mergeSongs([merge])).toEqual({ moved: 2, dropped: 2 });

    const rows = await board.listForAdmin();
    expect(rows.every((row) => row.songId === 'parent')).toBe(true);
    expect(Object.fromEntries(rows.map((row) => [row.name, row.score]))).toEqual({
      Ann: 2_000_000,
      Bob: 1_800_000,
      Cid: 1_200_000,
    });
    expect(rows.find((row) => row.name === 'Ann')).toMatchObject({ artist: 'Parent Artist', title: 'Parent Title' });
    // Running the same merge again is a no-op
    expect(await board.mergeSongs([merge])).toEqual({ moved: 0, dropped: 0 });
  });

  it('moves rows of merge chains to the final song whatever the order, and skips loops', async () => {
    const board = getBoard();
    await board.submit(generateSubmission({ songId: 'a', name: 'Ann' }), notesBlob);
    await board.submit(generateSubmission({ songId: 'b', name: 'Bob' }), notesBlob);
    await board.submit(generateSubmission({ songId: 'x', name: 'Xen' }), notesBlob);

    const merges = [
      { from: 'b', to: 'c', artist: 'C Artist', title: 'C Title' },
      { from: 'a', to: 'b', artist: 'B Artist', title: 'B Title' },
      { from: 'x', to: 'y', artist: 'Y', title: 'Y' },
      { from: 'y', to: 'x', artist: 'X', title: 'X' },
    ];
    expect(await board.mergeSongs(merges)).toEqual({ moved: 2, dropped: 0 });

    const rows = await board.listForAdmin();
    expect(Object.fromEntries(rows.map((row) => [row.name, row.songId]))).toEqual({ Ann: 'c', Bob: 'c', Xen: 'x' });
    expect(rows.find((row) => row.name === 'Ann')).toMatchObject({ artist: 'C Artist', title: 'C Title' });
  });

  it('lists rows with ids for admin and rebuilds the board on delete', async () => {
    const board = getBoard();
    await board.submit(generateSubmission({ name: 'Ann', score: 2_000_000 }), notesBlob);
    await board.submit(generateSubmission({ name: 'Bob', score: 1_000_000 }), notesBlob);

    const rows = await board.listForAdmin();
    const ann = rows.find((row) => row.name === 'Ann')!;

    expect(ann.id).toEqual(expect.any(String));
    expect(await board.deleteRow(ann.id)).toBe(true);
    expect(await board.deleteRow('missing-id')).toBe(false);
    expect((await board.projection()).entries.map((entry) => entry.name)).toEqual(['Bob']);
  });

  it('drops aged-out rows off the global board and backfills it from previously unranked records', async () => {
    const board = getBoard();

    // Fill the board, then add one more record that is too low to be ranked
    for (let index = 0; index < BOARD_SIZE; index++) {
      await board.submit(generateSubmission({ clientId: `client-${index}`, score: 2_000_000 + index }), notesBlob);
    }
    await board.submit(generateSubmission({ clientId: 'newcomer', name: 'Newcomer', score: 1_000_001 }), notesBlob);

    expect((await board.projection()).entries).toHaveLength(BOARD_SIZE);
    expect((await board.projection()).entries.map((entry) => entry.name)).not.toContain('Newcomer');

    // Age everything except the newcomer past the retention window
    await runInDurableObject(board, (_instance, state) => {
      state.storage.sql.exec(
        `UPDATE records SET created_at = ? WHERE name != ?`,
        Date.now() - GLOBAL_BOARD_WINDOW_MS - 1000,
        'Newcomer',
      );
    });

    await runInDurableObject(board, (instance) => instance.alarm());

    const { entries } = await board.projection();
    expect(entries.map((entry) => entry.name)).toEqual(['Newcomer']);
  });

  it('deletes the notes blobs of expired records', async () => {
    const board = getBoard();
    await board.submit(generateSubmission(), notesBlob);

    await runInDurableObject(board, (_instance, state) => {
      state.storage.sql.exec(`UPDATE records SET created_at = ?`, Date.now() - NOTES_RETENTION_MS - 1000);
    });
    await runInDurableObject(board, (instance) => instance.alarm());

    const remainingNotes = await runInDurableObject(
      board,
      (_instance, state) =>
        state.storage.sql.exec<{ count: number }>(`SELECT COUNT(*) AS count FROM notes`).one().count,
    );

    expect(remainingNotes).toBe(0);
    // The row itself stays — only the blob expires
    expect(await board.listForAdmin()).toHaveLength(1);
  });

  it('splits the per-song board by difficulty and ignores the vocal track', async () => {
    const board = getBoard();

    await board.submit(generateSubmission({ clientId: 'a', name: 'Hard singer', tolerance: 1 }), notesBlob);
    await board.submit(
      generateSubmission({ clientId: 'b', name: 'Medium singer', tolerance: 2, trackIndex: 1 }),
      notesBlob,
    );
    await board.submit(generateSubmission({ clientId: 'c', name: 'Other song', songId: 'song-2' }), notesBlob);

    const medium = await board.songBoard('song-1', 2, null);

    expect(medium.total).toBe(1);
    // The track index differs from every other row and is deliberately not part of the split
    expect(medium.entries).toEqual([expect.objectContaining({ name: 'Medium singer' })]);

    const hard = await board.songBoard('song-1', 1, null);
    expect(hard.entries).toEqual([expect.objectContaining({ name: 'Hard singer' })]);
  });

  it('ranks a score that is not on the board against the rows that are', async () => {
    const board = getBoard();

    await board.submit(generateSubmission({ clientId: 'a', name: 'First', score: 2_000_000 }), notesBlob);
    await board.submit(generateSubmission({ clientId: 'b', name: 'Second', score: 1_500_000 }), notesBlob);

    expect(await board.songBoard('song-1', 2, 1_800_000)).toEqual(expect.objectContaining({ total: 2, position: 2 }));
    expect((await board.songBoard('song-1', 2, 2_500_000)).position).toBe(1);
    expect((await board.songBoard('song-1', 2, 1_000_000)).position).toBe(3);
  });

  it('ranks a tie behind the row that got there first', async () => {
    const board = getBoard();
    await board.submit(generateSubmission({ score: 1_500_000 }), notesBlob);

    expect((await board.songBoard('song-1', 2, 1_500_000)).position).toBe(2);
  });

  it('leaves a score out of the per-song ranking when none was asked for', async () => {
    const board = getBoard();
    await board.submit(generateSubmission(), notesBlob);

    expect((await board.songBoard('song-1', 2, null)).position).toBeNull();
  });

  it('keeps rows the global board has aged out on the per-song board, which is all time', async () => {
    const board = getBoard();
    await board.submit(generateSubmission({ clientId: 'old', name: 'Old timer' }), notesBlob);

    await runInDurableObject(board, (_instance, state) => {
      state.storage.sql.exec(
        `UPDATE records SET created_at = ? WHERE name = ?`,
        Date.now() - GLOBAL_BOARD_WINDOW_MS - 1000,
        'Old timer',
      );
    });
    // The alarm no longer deletes rows, so an all-time board still has this one after a sweep
    await runInDurableObject(board, (instance) => instance.alarm());

    expect((await board.projection()).entries).toEqual([]);
    expect(await board.songBoard('song-1', 2, 1_000_000)).toEqual({
      entries: [expect.objectContaining({ name: 'Old timer' })],
      total: 1,
      startPosition: 1,
      position: 2,
    });
  });

  it('returns the rows either side of the score rather than the top of the board', async () => {
    const board = getBoard();

    // 60 rows, best first — the score below lands in the middle of them
    for (let index = 0; index < 60; index++) {
      await board.submit(
        generateSubmission({ clientId: `client-${index}`, name: `Player ${index}`, score: 3_000_000 - index * 10_000 }),
        notesBlob,
      );
    }

    const { entries, startPosition, position, total } = await board.songBoard('song-1', 2, 2_705_000);

    // 30 rows score higher, so the player would be 31st and the window starts 25 above that
    expect(position).toBe(31);
    expect(total).toBe(60);
    expect(startPosition).toBe(6);
    expect(entries).toHaveLength(50);
    expect(entries[0].name).toBe('Player 5');
    expect(entries.at(-1)!.name).toBe('Player 54');
  });

  it('starts the window at the top when the score is near it', async () => {
    const board = getBoard();

    for (let index = 0; index < 5; index++) {
      await board.submit(
        generateSubmission({ clientId: `client-${index}`, name: `Player ${index}`, score: 3_000_000 - index * 10_000 }),
        notesBlob,
      );
    }

    const { entries, startPosition, position } = await board.songBoard('song-1', 2, 2_995_000);

    expect(position).toBe(2);
    expect(startPosition).toBe(1);
    expect(entries).toHaveLength(5);
  });

  it('rejects submissions with an empty name', async () => {
    const board = getBoard();

    expect(await board.submit(generateSubmission({ name: '   ' }), notesBlob)).toEqual({
      accepted: false,
      reason: 'invalid',
    });
  });
});

describe('LeaderboardBoard Christmas board', () => {
  const christmasSongId = christmasSongIds[0];
  const christmasStart = LEADERBOARD_EVENTS.christmas.start;
  const duringChristmas = christmasStart + 60_000;

  const christmasSubmission = (overrides: Partial<LeaderboardSubmission> = {}) =>
    generateSubmission({ songId: christmasSongId, playedAt: duringChristmas, ...overrides });

  it('ranks a Christmas song sung since the start on both boards', async () => {
    const board = getBoard();

    expect(await board.submit(christmasSubmission(), notesBlob)).toEqual({ accepted: true });

    expect((await board.eventProjection('christmas')).entries).toEqual([
      expect.objectContaining({ songId: christmasSongId, score: 1_500_000 }),
    ]);
    expect(JSON.parse((await workerEnv.LEADERBOARD_KV!.get(eventBoardKvKey('christmas')))!).entries).toHaveLength(1);
  });

  it('leaves out other songs and Christmas runs from before the start', async () => {
    const board = getBoard();

    await board.submit(generateSubmission({ playedAt: duringChristmas }), notesBlob);
    await board.submit(christmasSubmission({ clientId: 'early', playedAt: christmasStart - 1 }), notesBlob);

    expect((await board.eventProjection('christmas')).entries).toEqual([]);
  });

  it('counts a Christmas run even when the player has a better one from before the start', async () => {
    const board = getBoard();

    await board.submit(christmasSubmission({ score: 2_000_000, playedAt: christmasStart - 1 }), notesBlob);
    const later = await board.submit(christmasSubmission({ score: 1_600_000 }), notesBlob);
    const lower = await board.submit(christmasSubmission({ score: 1_550_000 }), notesBlob);

    expect(later).toEqual({ accepted: true });
    expect(lower).toEqual({ accepted: false, reason: 'lower-score' });
    expect((await board.eventProjection('christmas')).entries).toEqual([expect.objectContaining({ score: 1_600_000 })]);
    expect((await board.listForAdmin()).map(({ score }) => score)).toEqual([2_000_000]);
  });

  it('keeps Easy runs off the Christmas board', async () => {
    const board = getBoard();

    await board.submit(christmasSubmission({ tolerance: 3 }), notesBlob);

    expect((await board.eventProjection('christmas')).entries).toEqual([]);
  });

  it('drops the Christmas row along with the deleted record', async () => {
    const board = getBoard();
    await board.submit(christmasSubmission(), notesBlob);
    const [{ id }] = await board.listForAdmin();

    await board.deleteRow(id);

    expect((await board.eventProjection('christmas')).entries).toEqual([]);
  });

  it('corrects the matching Christmas run along with the record', async () => {
    const board = getBoard();
    await board.submit(christmasSubmission(), notesBlob);
    const [{ id }] = await board.listForAdmin();

    await board.updateScores([{ id, score: 1_700_000 }]);

    expect((await board.eventProjection('christmas')).entries).toEqual([expect.objectContaining({ score: 1_700_000 })]);
  });

  it('leaves a tied Christmas run alone when the earlier record is corrected', async () => {
    const board = getBoard();
    await board.submit(christmasSubmission({ score: 2_000_000, playedAt: christmasStart - 1 }), notesBlob);
    await board.submit(christmasSubmission({ score: 2_000_000 }), notesBlob);
    const [{ id }] = await board.listForAdmin();

    await board.updateScores([{ id, score: 1_000_000 }]);

    expect((await board.eventProjection('christmas')).entries).toEqual([expect.objectContaining({ score: 2_000_000 })]);
  });

  it('adds a run merged onto a Christmas song to the Christmas board', async () => {
    const board = getBoard();
    await board.submit(generateSubmission({ songId: 'duplicate', playedAt: duringChristmas }), notesBlob);

    await board.mergeSongs([{ from: 'duplicate', to: christmasSongId, artist: 'New', title: 'Merged' }]);

    expect((await board.eventProjection('christmas')).entries).toEqual([
      expect.objectContaining({ songId: christmasSongId, score: 1_500_000 }),
    ]);
  });

  it('moves Christmas rows onto the song a duplicate was merged into', async () => {
    const board = getBoard();
    await board.submit(christmasSubmission(), notesBlob);

    await board.mergeSongs([{ from: christmasSongId, to: 'merged-song', artist: 'New', title: 'Merged' }]);

    expect((await board.eventProjection('christmas')).entries).toEqual([
      expect.objectContaining({ songId: 'merged-song', title: 'Merged' }),
    ]);
  });

  it('backfills the Christmas board from stored records on rebuild', async () => {
    const board = getBoard();
    await board.submit(christmasSubmission(), notesBlob);
    await runInDurableObject(board, (_instance, state) => {
      state.storage.sql.exec('DELETE FROM event_records');
    });

    await board.rebuild();

    expect((await board.eventProjection('christmas')).entries).toEqual([expect.objectContaining({ score: 1_500_000 })]);
  });
});
