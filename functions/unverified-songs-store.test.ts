import { reset } from 'cloudflare:test';
import { env as workerEnv } from 'cloudflare:workers';
import { afterEach, describe, expect, it } from 'vitest';

import { generateUnverifiedSongRecord } from './test-utils';
import { getUnverifiedSong, listUnverifiedSongs } from './unverified-songs-store';

afterEach(async () => {
  await reset();
});

const kv = workerEnv.SHARED_SONGS_KV;

const store = (key: string, value: unknown) => kv.put(key, JSON.stringify(value));

describe('unverified songs store', () => {
  it('lists the index, including entries from before songs had a shared id', async () => {
    const { sharedSongId: _sharedSongId, ...legacyEntry } = generateUnverifiedSongRecord({ songId: 'song-2' });
    await store('shared-songs-index', [
      generateUnverifiedSongRecord(),
      { ...legacyEntry, externalSongId: 'external-2' },
      legacyEntry,
    ]);

    expect(await listUnverifiedSongs(kv)).toEqual([
      expect.objectContaining({ sharedSongId: 'song-1', songId: 'song-1' }),
      expect.objectContaining({ sharedSongId: 'external-2', songId: 'song-2' }),
    ]);
  });

  it('returns null for a missing song', async () => {
    expect(await getUnverifiedSong(kv, 'song-1')).toBeNull();
  });

  it('serves the auto-aligned txt', async () => {
    await store('shared-song:song-1', generateUnverifiedSongRecord({ updated: 3 }));
    await store('unverified-song-alignment:song-1', { updated: 3, songTxt: 'aligned' });

    expect(await getUnverifiedSong(kv, 'song-1')).toMatchObject({ songTxt: 'aligned' });
  });

  it('ignores an alignment of an older version, or of a song an admin saved', async () => {
    await store('unverified-song-alignment:song-1', { updated: 3, songTxt: 'aligned' });

    await store('shared-song:song-1', generateUnverifiedSongRecord({ updated: 4, songTxt: 'newer' }));
    expect(await getUnverifiedSong(kv, 'song-1')).toMatchObject({ songTxt: 'newer' });

    await store('shared-song:song-1', generateUnverifiedSongRecord({ updated: 3, reviewedAt: 3, songTxt: 'saved' }));
    expect(await getUnverifiedSong(kv, 'song-1')).toMatchObject({ songTxt: 'saved' });
  });
});
