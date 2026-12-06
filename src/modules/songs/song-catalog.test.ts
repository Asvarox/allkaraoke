const CATALOG = 'https://songs.example.com';

const loadCatalog = async (url: string | undefined) => {
  vi.resetModules();
  vi.stubEnv('VITE_APP_SONGS_URL', url);

  return import('./song-catalog');
};

beforeEach(() => {
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('song catalog', () => {
  it.each([
    [CATALOG, CATALOG],
    [undefined, ''],
  ])('with catalog URL "%s", loads songs from "%s"', async (url, expected) => {
    const { fetchFromSongCatalog, songCatalogUrl } = await loadCatalog(url);

    await fetchFromSongCatalog('/songs/index.json');

    expect(songCatalogUrl).toBe(expected);
    expect(fetch).toHaveBeenCalledWith(`${expected}/songs/index.json`);
  });
});
