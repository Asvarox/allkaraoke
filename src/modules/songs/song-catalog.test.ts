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

describe('fetchSongFile', () => {
  it.each([
    [CATALOG, `${CATALOG}/songs/song-a.txt?from=game`],
    ['', '/songs/song-a.txt'],
  ])('tells the catalog at "%s" which part of the game asks', async (url, expected) => {
    const { fetchSongFile } = await loadCatalog(url);

    await fetchSongFile('song-a', 'game');
    await fetchSongFile('song-a', 'edit-song');

    expect(vi.mocked(fetch).mock.calls).toEqual([[expected]]);
  });

  it('fetches a song file once while it is cached', async () => {
    const { fetchSongFile } = await loadCatalog(CATALOG);
    vi.mocked(fetch).mockImplementation(async () => new Response('#TITLE:Song'));

    await fetchSongFile('song-a');
    await fetchSongFile('song-b');

    expect(await fetchSongFile('song-a')).toBe('#TITLE:Song');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('keeps the preview part apart from the whole song', async () => {
    const { fetchSongFile, fetchSongPreviewPart } = await loadCatalog(CATALOG);
    const part = { gap: 0, bpm: 100, tracks: [{ sections: [] }] };
    vi.mocked(fetch).mockImplementation(async (url) =>
      String(url).endsWith('/song-a/preview.json') ? Response.json(part) : new Response('#TITLE:Song'),
    );

    expect(await fetchSongPreviewPart('song-a')).toEqual(part);
    expect(await fetchSongPreviewPart('song-a')).toEqual(part);
    expect(await fetchSongFile('song-a')).toBe('#TITLE:Song');
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('fetches again after a failed load', async () => {
    const { fetchSongFile } = await loadCatalog(CATALOG);
    vi.mocked(fetch).mockImplementationOnce(async () => new Response('', { status: 503 }));
    vi.mocked(fetch).mockImplementationOnce(async () => Promise.reject(new Error('offline')));
    vi.mocked(fetch).mockImplementation(async () => new Response('#TITLE:Song'));

    await fetchSongFile('song-a');
    await expect(fetchSongFile('song-a')).rejects.toThrow('offline');

    expect(await fetchSongFile('song-a')).toBe('#TITLE:Song');
    expect(fetch).toHaveBeenCalledTimes(3);
  });

  it('drops the least recently used song once full', async () => {
    const { fetchSongFile } = await loadCatalog(CATALOG);
    vi.mocked(fetch).mockImplementation(async () => new Response('#TITLE:Song'));

    await fetchSongFile('song-0');
    for (let i = 1; i <= 50; i++) {
      await fetchSongFile(`song-${i}`);
      // Kept recently used, so song-1 is the one pushed out instead
      if (i === 25) await fetchSongFile('song-0');
    }
    vi.mocked(fetch).mockClear();

    await fetchSongFile('song-0');
    expect(fetch).not.toHaveBeenCalled();
    await fetchSongFile('song-1');
    expect(fetch).toHaveBeenCalledWith(`${CATALOG}/songs/song-1.txt`);
  });
});
