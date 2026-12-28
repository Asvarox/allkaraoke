import { reset, SELF } from 'cloudflare:test';
import { env as workerEnv } from 'cloudflare:workers';
import { afterEach, describe, expect, it } from 'vitest';

import { SONG_SHARING_PATHS, SongSubmission } from '../src/modules/song-sharing/types';

afterEach(async () => {
  await reset();
});

const post = (path: string, body: unknown) =>
  SELF.fetch(`https://example.com${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

const share = (songId: string, clientId = 'client-1', songTxt = `#TITLE:${songId}`) =>
  post(SONG_SHARING_PATHS.share, { clientId, songId, songTxt, isBuiltIn: false });

const getSubmission = (songId: string) =>
  workerEnv.SHARED_SONGS_KV.get<SongSubmission>(`song-submission:${songId}`, 'json');

describe('song submissions', () => {
  it('keeps the latest share of a song, whoever shared it', async () => {
    expect((await share('song-1', 'client-1', 'first')).status).toBe(200);
    await share('song-1', 'client-2', 'second');
    await share('song-2');

    expect(await getSubmission('song-1')).toMatchObject({ songId: 'song-1', songTxt: 'second', clientId: 'client-2' });
    expect(await getSubmission('song-2')).toMatchObject({ songId: 'song-2', clientId: 'client-1' });
  });

  it('lets only the sharing player withdraw a submission', async () => {
    await share('song-1', 'client-1');

    await post(SONG_SHARING_PATHS.unshare, { clientId: 'client-2', songId: 'song-1' });
    expect(await getSubmission('song-1')).not.toBeNull();

    await post(SONG_SHARING_PATHS.unshare, { clientId: 'client-1', songId: 'song-1' });
    expect(await getSubmission('song-1')).toBeNull();
  });

  it('rejects invalid shares', async () => {
    expect((await post(SONG_SHARING_PATHS.share, { clientId: 'client-1', songId: 'song-1' })).status).toBe(400);
    expect((await post(SONG_SHARING_PATHS.share, { songId: 'song-1', songTxt: 'txt' })).status).toBe(400);
    expect((await SELF.fetch(`https://example.com${SONG_SHARING_PATHS.share}`)).status).toBe(405);
  });

  it('accepts long generated song ids and bounds TXTs in bytes', async () => {
    expect((await share('a'.repeat(110) + '-' + 'b'.repeat(110))).status).toBe(200);
    expect((await share('song-1', 'client-1', '歌'.repeat(50 * 1024))).status).toBe(400);
  });

  it('rejects oversized bodies before parsing them', async () => {
    expect((await share('song-1', 'client-1', 'a'.repeat(1024 * 1024))).status).toBe(413);
  });
});

it('has no admin endpoints', async () => {
  for (const path of [
    '/admin/unverified-songs',
    '/admin/catalog-changes',
    '/unverified-songs-admin',
    '/song-quality-flags-admin',
    '/song-sharing-admin/submissions',
    '/leaderboard-admin',
  ]) {
    expect((await SELF.fetch(`https://example.com${path}`)).status, path).toBe(404);
  }
});
