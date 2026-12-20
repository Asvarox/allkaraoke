import convertSongToTxt from '~/modules/songs/utils/convert-song-to-txt';
import convertTxtToSong from '~/modules/songs/utils/convert-txt-to-song';
import { mulitrack } from '~/modules/songs/utils/song-fixture';

import { removeAdminSongInstrumental } from './background-song-save';
import { getAdminSongsVerifiedToday } from './verified-songs-counter';

const catalogSongTxt = vi.hoisted(() => ({ value: '' }));

vi.mock('~/modules/songs/song-catalog', () => ({
  fetchSongFile: () => Promise.resolve(catalogSongTxt.value),
}));
vi.mock('~/modules/songs/songs-service', () => ({ default: {} }));
vi.mock('~/routes/edit/share-songs-modal', () => ({ shareSong: vi.fn(), unshareSong: vi.fn() }));

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  localStorage.clear();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(new Response(JSON.stringify({ ok: true })));
  vi.stubGlobal('fetch', fetchMock);
  catalogSongTxt.value = convertSongToTxt({
    ...mulitrack,
    instrumental: { video: 'bGn0ELQgz3I', gap: 1250, videoGap: 3, volume: 0.55, duration: 200, bpm: 120 },
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const getRequest = (index: number) => {
  const [input, init] = fetchMock.mock.calls[index];

  return { url: new URL(String(input), window.location.origin), init };
};

describe('removeAdminSongInstrumental', () => {
  it('sends the catalogue song without its instrumental, then dismisses the instrumental reports', async () => {
    await removeAdminSongInstrumental(mulitrack.id, 'admin-password');

    expect(fetchMock).toHaveBeenCalledTimes(2);

    const catalogChange = getRequest(0);
    expect(catalogChange.url.pathname).toBe('/admin/catalog-changes');
    expect(catalogChange.init?.method).toBe('PUT');
    expect(catalogChange.init?.headers).toMatchObject({ 'x-admin-panel-password': 'admin-password' });
    const body = JSON.parse(String(catalogChange.init?.body));
    expect(body).toMatchObject({ songId: mulitrack.id, action: 'upsert' });
    expect(body.songTxt).not.toContain('INSTRUMENTAL');
    expect(convertTxtToSong(body.songTxt)).toEqual(convertTxtToSong(convertSongToTxt(mulitrack)));

    const flagDismissal = getRequest(1);
    expect(flagDismissal.url.pathname).toBe('/admin/song-quality-flags');
    expect(flagDismissal.init?.method).toBe('DELETE');
    expect(flagDismissal.url.searchParams.get('id')).toBe(mulitrack.id);
    expect(flagDismissal.url.searchParams.get('version')).toBe('instrumental');

    expect(getAdminSongsVerifiedToday()).toEqual([`${mulitrack.id}:instrumental`]);
  });

  it('keeps the reports when the catalogue change fails, so the removal can be retried', async () => {
    fetchMock.mockResolvedValueOnce(new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 }));

    await expect(removeAdminSongInstrumental(mulitrack.id, 'wrong-password')).rejects.toThrow('Unauthorized');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getAdminSongsVerifiedToday()).toEqual([]);
  });
});
