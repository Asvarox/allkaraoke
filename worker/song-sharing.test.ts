import { reset, SELF } from 'cloudflare:test';
import { afterEach, describe, expect, it } from 'vitest';

import { CatalogChange, SONG_SHARING_PATHS, SongSharingList, SongSubmission } from '../src/modules/song-sharing/types';

const ADMIN_TOKEN = 'ci-token';
const ADMIN_PASSWORD = 'admin-password';

afterEach(async () => {
  await reset();
});

const post = (path: string, body: unknown, headers: Record<string, string> = {}) =>
  SELF.fetch(`https://example.com${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });

const jobRequest = async <T>(path: string, init: RequestInit = {}) => {
  const response = await SELF.fetch(`https://example.com/song-sharing-admin/${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', 'x-unverified-songs-admin-token': ADMIN_TOKEN },
  });
  expect(response.status).toBe(200);
  return (await response.json()) as T;
};

const share = (songId: string, clientId = 'client-1', songTxt = `#TITLE:${songId}`) =>
  post(SONG_SHARING_PATHS.share, { clientId, songId, songTxt, isBuiltIn: false });

const putCatalogChange = (body: unknown, password = ADMIN_PASSWORD) =>
  SELF.fetch('https://example.com/admin/catalog-changes', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', 'x-admin-panel-password': password },
    body: JSON.stringify(body),
  });

describe('song submissions', () => {
  it('keeps the latest share of a song, whoever shared it', async () => {
    expect((await share('song-1', 'client-1', 'first')).status).toBe(200);
    await share('song-1', 'client-2', 'second');
    await share('song-2');

    const { items, cursor } = await jobRequest<SongSharingList<SongSubmission>>('submissions');

    expect(cursor).toBeNull();
    expect(items).toMatchObject([
      { songId: 'song-1', songTxt: 'second', clientId: 'client-2' },
      { songId: 'song-2', clientId: 'client-1' },
    ]);
  });

  it('lets only the sharing player withdraw a submission', async () => {
    await share('song-1', 'client-1');

    await post(SONG_SHARING_PATHS.unshare, { clientId: 'client-2', songId: 'song-1' });
    expect((await jobRequest<SongSharingList<SongSubmission>>('submissions')).items).toHaveLength(1);

    await post(SONG_SHARING_PATHS.unshare, { clientId: 'client-1', songId: 'song-1' });
    expect((await jobRequest<SongSharingList<SongSubmission>>('submissions')).items).toHaveLength(0);
  });

  it('deletes a processed submission only when it was not shared again', async () => {
    await share('song-1');
    const [submission] = (await jobRequest<SongSharingList<SongSubmission>>('submissions')).items;

    const stale = await jobRequest<{ deleted: boolean }>(
      `submissions?id=song-1&submittedAt=${submission.submittedAt - 1}`,
      { method: 'DELETE' },
    );
    expect(stale.deleted).toBe(false);

    const current = await jobRequest<{ deleted: boolean }>(
      `submissions?id=song-1&submittedAt=${submission.submittedAt}`,
      { method: 'DELETE' },
    );
    expect(current.deleted).toBe(true);
    expect((await jobRequest<SongSharingList<SongSubmission>>('submissions')).items).toHaveLength(0);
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

describe('catalog changes', () => {
  it('keeps the latest admin decision per song', async () => {
    expect((await putCatalogChange({ songId: 'song-1', action: 'upsert', songTxt: 'txt' })).status).toBe(200);
    await putCatalogChange({ songId: 'song-1', action: 'remove' });
    await putCatalogChange({ songId: 'song-2', action: 'upsert', songTxt: 'txt-2' });

    const { items } = await jobRequest<SongSharingList<CatalogChange>>('catalog-changes');

    expect(items).toMatchObject([
      { songId: 'song-1', action: 'remove' },
      { songId: 'song-2', action: 'upsert', songTxt: 'txt-2' },
    ]);
  });

  it('replaces the song text as sent, so an update without the instrumental drops it', async () => {
    await putCatalogChange({
      songId: 'song-1',
      action: 'upsert',
      songTxt: '#TITLE:song-1\n#ALLKARAOKE_INSTRUMENTALVIDEO:abc',
    });
    await putCatalogChange({ songId: 'song-1', action: 'upsert', songTxt: '#TITLE:song-1' });

    const { items } = await jobRequest<SongSharingList<CatalogChange>>('catalog-changes');

    expect(items).toMatchObject([{ songId: 'song-1', action: 'upsert', songTxt: '#TITLE:song-1' }]);
  });

  it('needs the admin password and a valid change', async () => {
    expect((await putCatalogChange({ songId: 'song-1', action: 'remove' }, 'wrong')).status).toBe(401);
    expect((await putCatalogChange({ songId: 'song-1', action: 'upsert' })).status).toBe(400);
  });
});

it('keeps the job reads behind the token', async () => {
  const response = await SELF.fetch('https://example.com/song-sharing-admin/submissions', {
    headers: { 'x-unverified-songs-admin-token': 'wrong' },
  });
  expect(response.status).toBe(401);
});
