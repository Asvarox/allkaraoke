import { reset } from 'cloudflare:test';
import { env as workerEnv } from 'cloudflare:workers';
import { afterEach, describe, expect, it } from 'vitest';

import type { SongAutoAlignment } from '../src/modules/songs/unverified-songs/types';
import { generateAutoAlignment, generateUnverifiedSongRecord } from './test-utils';
import { onRequest } from './unverified-songs-admin';
import { getUnverifiedSong, upsertUnverifiedSong } from './unverified-songs-store';

const env = { UNVERIFIED_SONGS_ADMIN_TOKEN: 'token', SHARED_SONGS_KV: workerEnv.SHARED_SONGS_KV };

const send = (method: string, body?: unknown, token = 'token') =>
  onRequest({
    request: new Request('https://example.com/unverified-songs-admin', {
      method,
      headers: { 'x-unverified-songs-admin-token': token },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
    env,
  } as EventContext<typeof env, string, unknown>);

const alignment = { sharedSongId: 'song-1', updated: 1, songTxt: '#GAP:1200\nE', autoAlign: generateAutoAlignment() };

afterEach(async () => {
  await reset();
});

describe('script admin endpoint for unverified songs', () => {
  it('lists the songs and stores their alignment', async () => {
    await upsertUnverifiedSong(env.SHARED_SONGS_KV, generateUnverifiedSongRecord());

    expect((await send('PATCH', alignment)).status).toBe(200);

    await expect((await send('GET')).json()).resolves.toEqual([
      expect.objectContaining({ sharedSongId: 'song-1', autoAlign: alignment.autoAlign }),
    ]);
  });

  it('refuses alignments of songs edited meanwhile, and of missing ones', async () => {
    await upsertUnverifiedSong(env.SHARED_SONGS_KV, generateUnverifiedSongRecord({ updated: 2 }));

    expect((await send('PATCH', alignment)).status).toBe(409);
    expect((await send('PATCH', { ...alignment, sharedSongId: 'missing' })).status).toBe(404);
  });

  it.each([0, -180])('refuses a timing with a BPM of %d', async (bpm) => {
    await upsertUnverifiedSong(env.SHARED_SONGS_KV, generateUnverifiedSongRecord());
    const { submitted, aligned } = generateAutoAlignment();
    const withTiming = (timing: Partial<SongAutoAlignment>) => ({
      ...alignment,
      autoAlign: generateAutoAlignment(timing),
    });

    expect((await send('PATCH', withTiming({ submitted: { ...submitted, bpm } }))).status).toBe(400);
    expect((await send('PATCH', withTiming({ aligned: { ...aligned!, bpm } }))).status).toBe(400);
  });

  it('refuses a new txt without its timing, a timing without the txt, and a wrong token', async () => {
    await upsertUnverifiedSong(env.SHARED_SONGS_KV, generateUnverifiedSongRecord());
    const unaligned = generateAutoAlignment({ verdict: 'in sync', aligned: undefined });

    expect((await send('PATCH', { ...alignment, autoAlign: unaligned })).status).toBe(400);
    expect((await send('PATCH', { ...alignment, songTxt: undefined })).status).toBe(400);
    expect((await send('PATCH', alignment, 'wrong')).status).toBe(401);
    expect((await send('GET', undefined, 'wrong')).status).toBe(401);
    expect(await getUnverifiedSong(env.SHARED_SONGS_KV, 'song-1')).not.toHaveProperty('autoAlign');
  });
});
