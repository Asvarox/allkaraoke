const posthogMock = vi.hoisted(() => ({
  __loaded: true,
  isFeatureEnabled: vi.fn<(flag: string) => boolean | undefined>(),
  onFeatureFlags: vi.fn<(callback: () => void) => () => void>(),
}));

vi.mock('posthog-js', () => ({ default: posthogMock }));

const CATALOG = 'https://songs.example.com';

const loadCatalog = async (url: string | undefined) => {
  vi.resetModules();
  vi.stubEnv('VITE_APP_SONGS_URL', url);

  return import('./song-catalog');
};

beforeEach(() => {
  posthogMock.__loaded = true;
  posthogMock.isFeatureEnabled.mockReset();
  posthogMock.onFeatureFlags.mockReset().mockReturnValue(() => undefined);
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}'));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('song catalog', () => {
  it('uses this origin when no catalog URL is set', async () => {
    const { getSongCatalogUrl } = await loadCatalog(undefined);
    posthogMock.isFeatureEnabled.mockReturnValue(true);

    expect(await getSongCatalogUrl()).toBe('');
  });

  it.each([
    [true, CATALOG],
    [false, ''],
  ])('with the flag %s, loads songs from "%s"', async (enabled, expected) => {
    const { fetchFromSongCatalog } = await loadCatalog(CATALOG);
    posthogMock.isFeatureEnabled.mockReturnValue(enabled);

    await fetchFromSongCatalog('/songs/index.json');

    expect(fetch).toHaveBeenCalledWith(`${expected}/songs/index.json`);
  });

  it('waits for the flags when they are not loaded yet', async () => {
    const { getSongCatalogUrl } = await loadCatalog(CATALOG);
    posthogMock.isFeatureEnabled.mockReturnValueOnce(undefined).mockReturnValue(true);

    const url = getSongCatalogUrl();
    posthogMock.onFeatureFlags.mock.calls[0][0]();

    expect(await url).toBe(CATALOG);
  });

  it('resolves when PostHog runs the flags callback synchronously', async () => {
    const { getSongCatalogUrl } = await loadCatalog(CATALOG);
    const unsubscribe = vi.fn();
    posthogMock.isFeatureEnabled.mockReturnValueOnce(undefined).mockReturnValue(false);
    posthogMock.onFeatureFlags.mockImplementation((callback) => {
      callback();
      return unsubscribe;
    });

    expect(await getSongCatalogUrl()).toBe('');
    expect(unsubscribe).toHaveBeenCalled();
  });

  it('falls back to this origin when the flags never load', async () => {
    vi.useFakeTimers();
    const { getSongCatalogUrl } = await loadCatalog(CATALOG);
    posthogMock.isFeatureEnabled.mockReturnValue(undefined);

    const url = getSongCatalogUrl();
    await vi.advanceTimersByTimeAsync(2000);

    expect(await url).toBe('');
  });

  it('falls back to this origin without PostHog', async () => {
    const { getSongCatalogUrl } = await loadCatalog(CATALOG);
    posthogMock.__loaded = false;

    expect(await getSongCatalogUrl()).toBe('');
  });

  it('keeps the first decision for the whole session', async () => {
    const { getSongCatalogUrl } = await loadCatalog(CATALOG);
    posthogMock.isFeatureEnabled.mockReturnValue(true);
    await getSongCatalogUrl();
    posthogMock.isFeatureEnabled.mockReturnValue(false);

    expect(await getSongCatalogUrl()).toBe(CATALOG);
  });
});
