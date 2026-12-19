import { getClientId } from '~/modules/leaderboard/identity';

import { sendSongShare, sendSongUnshare } from './client';
import { SONG_SHARING_PATHS } from './types';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset().mockResolvedValue(new Response('{}'));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const sentRequests = () =>
  fetchMock.mock.calls.map(([path, init]) => ({ path, init: init!, body: JSON.parse(init!.body as string) }));

describe('song sharing client', () => {
  it('sends the device client id with keepalive for small bodies', async () => {
    await sendSongUnshare({ songId: 'song-1' });

    const [{ path, init, body }] = sentRequests();
    expect(path).toBe(SONG_SHARING_PATHS.unshare);
    expect(init.keepalive).toBe(true);
    expect(body).toEqual({ songId: 'song-1', clientId: getClientId() });
  });

  it('drops keepalive for song TXTs over the browser limit', async () => {
    await sendSongShare({ songId: 'song-1', songTxt: 'a'.repeat(100 * 1024), isBuiltIn: false });

    expect(sentRequests()[0].init.keepalive).toBe(false);
  });

  it('measures the keepalive limit in bytes', async () => {
    await sendSongShare({ songId: 'song-1', songTxt: '歌'.repeat(25 * 1024), isBuiltIn: false });

    expect(sentRequests()[0].init.keepalive).toBe(false);
  });

  it('logs failures instead of throwing', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 429 }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});

    await expect(sendSongShare({ songId: 'song-1', songTxt: 'txt', isBuiltIn: false })).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });

  it('sends an unshare only after the pending share of the same song', async () => {
    let finishShare!: (response: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise((resolve) => (finishShare = resolve)));

    sendSongShare({ songId: 'song-1', songTxt: 'txt', isBuiltIn: false });
    const unshare = sendSongUnshare({ songId: 'song-1' });
    await Promise.resolve();
    expect(fetchMock).toHaveBeenCalledTimes(1);

    finishShare(new Response('{}'));
    await unshare;
    expect(sentRequests().map(({ path }) => path)).toEqual([SONG_SHARING_PATHS.share, SONG_SHARING_PATHS.unshare]);
  });
});
