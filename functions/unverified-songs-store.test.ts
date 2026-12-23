import { reset } from 'cloudflare:test';
import { env as workerEnv } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { generateAutoAlignment, generateUnverifiedSongRecord } from './test-utils';
import {
  alignUnverifiedSong,
  getUnverifiedSong,
  listUnverifiedSongs,
  listUnverifiedSongsWithAlignments,
  regenerateIndex,
  removeUnverifiedSong,
  updateUnverifiedSong,
  upsertUnverifiedSong,
} from './unverified-songs-store';

afterEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  await reset();
});

const alignment = { songTxt: '#GAP:1200\nE', autoAlign: generateAutoAlignment() };
const { songId, artist, title, language, videoId } = generateUnverifiedSongRecord();
const songEdit = { songId, artist, title, language, videoId };

describe('unverifiedSongsStore KV behavior', () => {
  it('stores and lists records', async () => {
    const kv = workerEnv.SHARED_SONGS_KV;
    const record = generateUnverifiedSongRecord();

    await upsertUnverifiedSong(kv, record);

    const list = await listUnverifiedSongs(kv);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      songId: 'song-1',
      firstSeenAt: 1,
      updated: 1,
    });
  });

  it('updates an unverified song in place while preserving sharedSongId', async () => {
    const kv = workerEnv.SHARED_SONGS_KV;
    await upsertUnverifiedSong(kv, generateUnverifiedSongRecord({ sharedSongId: 'external-1', songId: 'old-song' }));
    vi.useFakeTimers();
    vi.setSystemTime(777);

    const updated = await updateUnverifiedSong(kv, 'external-1', {
      songId: 'new-song',
      songTxt: '#TITLE:New Song\nE',
      artist: 'New Artist',
      title: 'New Song',
      language: ['Polish'],
      videoId: 'newVideoId',
    });

    expect(updated).toMatchObject({ sharedSongId: 'external-1', songId: 'old-song' });
    expect(await getUnverifiedSong(kv, 'external-1')).toMatchObject({
      sharedSongId: 'external-1',
      songId: 'new-song',
      title: 'New Song',
      updated: 777,
      lastSeenAt: 777,
    });
    expect(await getUnverifiedSong(kv, 'new-song')).toBeNull();
    expect(await listUnverifiedSongs(kv)).toEqual([
      expect.objectContaining({
        sharedSongId: 'external-1',
        songId: 'new-song',
        title: 'New Song',
        firstSeenAt: 1,
        updated: 777,
      }),
    ]);
  });

  it('stores an alignment with the new txt, until an admin saves the song', async () => {
    const kv = workerEnv.SHARED_SONGS_KV;
    const autoAlign = generateAutoAlignment();
    await upsertUnverifiedSong(kv, generateUnverifiedSongRecord({ updated: 3 }));

    const result = await alignUnverifiedSong(kv, {
      sharedSongId: 'song-1',
      updated: 3,
      songTxt: '#GAP:1200\nE',
      autoAlign,
    });

    expect(result).toBe('aligned');
    expect(await getUnverifiedSong(kv, 'song-1')).toMatchObject({ songTxt: '#GAP:1200\nE', autoAlign });
    expect(await listUnverifiedSongsWithAlignments(kv)).toEqual([expect.objectContaining({ autoAlign })]);
    await regenerateIndex(kv);
    expect(await listUnverifiedSongsWithAlignments(kv)).toEqual([expect.objectContaining({ autoAlign })]);

    const previous = await updateUnverifiedSong(kv, 'song-1', { ...songEdit, songTxt: '#TITLE:Song\nE' });

    expect(previous).toMatchObject({ autoAlign });
    expect(await getUnverifiedSong(kv, 'song-1')).not.toHaveProperty('autoAlign');
    expect((await listUnverifiedSongsWithAlignments(kv))[0]).not.toHaveProperty('autoAlign');
  });

  it('never aligns a song an admin saved, although its new version is offered', async () => {
    const kv = workerEnv.SHARED_SONGS_KV;
    await upsertUnverifiedSong(kv, generateUnverifiedSongRecord());
    await updateUnverifiedSong(kv, 'song-1', { ...songEdit, songTxt: '#GAP:900\nE' });
    const [{ updated, reviewedAt }] = await listUnverifiedSongsWithAlignments(kv);

    expect(reviewedAt).toBe(updated);
    expect(await alignUnverifiedSong(kv, { sharedSongId: 'song-1', updated, ...alignment })).toBe('changed');
    expect(await getUnverifiedSong(kv, 'song-1')).toMatchObject({ songTxt: '#GAP:900\nE' });
  });

  it("keeps an admin's save when an alignment of the older version is written after it", async () => {
    const kv = workerEnv.SHARED_SONGS_KV;
    const submitted = generateUnverifiedSongRecord();
    await upsertUnverifiedSong(kv, submitted);
    await updateUnverifiedSong(kv, 'song-1', { ...songEdit, songTxt: '#GAP:900\nE' });

    // The job's location still serves the record as it was before the save
    const staleKv = new Proxy(kv, {
      get: (target, property) =>
        property === 'get'
          ? async (key: string) => (key === 'shared-song:song-1' ? submitted : null)
          : Reflect.get(target, property).bind(target),
    });
    expect(await alignUnverifiedSong(staleKv, { sharedSongId: 'song-1', updated: 1, ...alignment })).toBe('aligned');

    const song = await getUnverifiedSong(kv, 'song-1');
    expect(song).toMatchObject({ songTxt: '#GAP:900\nE' });
    expect(song).not.toHaveProperty('autoAlign');
    expect((await listUnverifiedSongsWithAlignments(kv))[0]).not.toHaveProperty('autoAlign');
  });

  it("doesn't touch the index when aligning", async () => {
    const kv = workerEnv.SHARED_SONGS_KV;
    await upsertUnverifiedSong(kv, generateUnverifiedSongRecord());
    const index = await kv.get('shared-songs-index');

    await alignUnverifiedSong(kv, { sharedSongId: 'song-1', updated: 1, ...alignment });

    expect(await kv.get('shared-songs-index')).toBe(index);
  });

  it('repairs an index entry that missed the last save, so the job stops being offered the song', async () => {
    const kv = workerEnv.SHARED_SONGS_KV;
    await upsertUnverifiedSong(kv, generateUnverifiedSongRecord());
    await kv.put('shared-song:song-1', JSON.stringify(generateUnverifiedSongRecord({ updated: 5, reviewedAt: 5 })));

    expect(await alignUnverifiedSong(kv, { sharedSongId: 'song-1', updated: 1, ...alignment })).toBe('changed');
    expect(await listUnverifiedSongs(kv)).toEqual([expect.objectContaining({ updated: 5, reviewedAt: 5 })]);
  });

  it('refuses to align an aligned song again, but takes a new check of one left alone', async () => {
    const kv = workerEnv.SHARED_SONGS_KV;
    const unaligned = generateAutoAlignment({ verdict: 'unclear', aligned: undefined });
    await upsertUnverifiedSong(kv, generateUnverifiedSongRecord());

    expect(await alignUnverifiedSong(kv, { sharedSongId: 'song-1', updated: 1, autoAlign: unaligned })).toBe('aligned');
    expect(await alignUnverifiedSong(kv, { sharedSongId: 'song-1', updated: 1, ...alignment })).toBe('aligned');
    expect(await alignUnverifiedSong(kv, { sharedSongId: 'song-1', updated: 1, ...alignment })).toBe('changed');
  });

  it('drops the alignment with a new submission of the song, and when it is removed', async () => {
    const kv = workerEnv.SHARED_SONGS_KV;
    const align = () => alignUnverifiedSong(kv, { sharedSongId: 'song-1', updated: 1, ...alignment });
    await upsertUnverifiedSong(kv, generateUnverifiedSongRecord());
    await align();
    await upsertUnverifiedSong(kv, generateUnverifiedSongRecord({ songTxt: 'resubmitted' }));
    expect(await getUnverifiedSong(kv, 'song-1')).toMatchObject({ songTxt: 'resubmitted' });

    await align();
    await removeUnverifiedSong(kv, 'song-1');
    expect((await kv.list()).keys).toEqual([{ name: 'shared-songs-index' }]);
  });

  it('keeps the alignment of a song that failed to be removed', async () => {
    const kv = workerEnv.SHARED_SONGS_KV;
    await upsertUnverifiedSong(kv, generateUnverifiedSongRecord());
    await alignUnverifiedSong(kv, { sharedSongId: 'song-1', updated: 1, ...alignment });

    const failingKv = new Proxy(kv, {
      get: (target, property) =>
        property === 'delete'
          ? async (key: string) => {
              if (key === 'shared-song:song-1') throw new Error('KV delete failed');
              await target.delete(key);
            }
          : Reflect.get(target, property).bind(target),
    });
    await expect(removeUnverifiedSong(failingKv, 'song-1')).rejects.toThrow('KV delete failed');

    expect(await getUnverifiedSong(kv, 'song-1')).toMatchObject(alignment);
    expect(await removeUnverifiedSong(kv, 'song-1')).toMatchObject(alignment);
  });

  it("doesn't align a song that changed since it was read, or is gone", async () => {
    const kv = workerEnv.SHARED_SONGS_KV;
    const autoAlign = generateAutoAlignment();
    await upsertUnverifiedSong(kv, generateUnverifiedSongRecord({ updated: 3 }));

    expect(
      await alignUnverifiedSong(kv, { sharedSongId: 'song-1', updated: 2, songTxt: '#GAP:1200\nE', autoAlign }),
    ).toBe('changed');
    expect(
      await alignUnverifiedSong(kv, { sharedSongId: 'missing', updated: 3, songTxt: '#GAP:1200\nE', autoAlign }),
    ).toBe('not-found');
    expect(await getUnverifiedSong(kv, 'song-1')).toMatchObject({ songTxt: '#TITLE:Song\nE' });
  });

  it('regenerates the index from stored records', async () => {
    const kv = workerEnv.SHARED_SONGS_KV;
    await kv.put(
      'shared-song:external-1',
      JSON.stringify(generateUnverifiedSongRecord({ sharedSongId: 'external-1', firstSeenAt: 123, updated: 456 })),
    );

    await regenerateIndex(kv);

    expect(await listUnverifiedSongs(kv)).toEqual([
      expect.objectContaining({
        sharedSongId: 'external-1',
        firstSeenAt: 123,
        updated: 456,
      }),
    ]);
  });

  it('falls back to firstSeenAt when regenerated index record has no updated timestamp', async () => {
    const kv = workerEnv.SHARED_SONGS_KV;
    const legacyRecord = generateUnverifiedSongRecord({ sharedSongId: 'external-1', firstSeenAt: 123 });
    delete (legacyRecord as Partial<typeof legacyRecord>).updated;
    await kv.put('shared-song:external-1', JSON.stringify(legacyRecord));

    await regenerateIndex(kv);

    expect(await listUnverifiedSongs(kv)).toEqual([
      expect.objectContaining({
        sharedSongId: 'external-1',
        firstSeenAt: 123,
        updated: 123,
      }),
    ]);
  });

  it('replaces record on upsert even when hash matches', async () => {
    const kv = workerEnv.SHARED_SONGS_KV;

    await upsertUnverifiedSong(kv, generateUnverifiedSongRecord({ songTxt: 'first', lastSeenAt: 100 }));
    await upsertUnverifiedSong(
      kv,
      generateUnverifiedSongRecord({
        songTxt: 'second',
        lastSeenAt: 200,
        sourceEventAt: 300,
        sourceUserId: 'user-2',
      }),
    );

    const storedRecord = await getUnverifiedSong(kv, 'song-1');
    expect(storedRecord?.songTxt).toBe('second');
    expect(storedRecord?.lastSeenAt).toBe(200);
    expect(storedRecord?.sourceEventAt).toBe(300);
    expect(storedRecord?.sourceUserId).toBe('user-2');
  });

  it('removes record from storage and index', async () => {
    const kv = workerEnv.SHARED_SONGS_KV;
    await upsertUnverifiedSong(kv, generateUnverifiedSongRecord());

    const removed = await removeUnverifiedSong(kv, 'song-1');
    const storedRecord = await getUnverifiedSong(kv, 'song-1');
    const list = await listUnverifiedSongs(kv);

    expect(removed).toMatchObject({ sharedSongId: 'song-1' });
    expect(storedRecord).toBeNull();
    expect(list).toHaveLength(0);
  });
});
