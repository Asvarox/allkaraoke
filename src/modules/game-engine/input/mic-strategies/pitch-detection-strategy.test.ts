import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const posthogMock = vi.hoisted(() => ({
  __loaded: true,
  getFeatureFlag: vi.fn<(flag: string) => string | boolean | undefined>(),
  onFeatureFlags: vi.fn<(callback: () => void) => () => void>(),
  captureException: vi.fn(),
}));

const strategies = vi.hoisted(() => ({
  aubioInit: vi.fn(async () => undefined),
  yinFftInit: vi.fn<() => Promise<void>>(async () => undefined),
}));

vi.mock('posthog-js', () => ({ default: posthogMock }));
vi.mock('~/modules/game-engine/input/mic-strategies/aubio', () => ({
  default: class AubioStrategy {
    init = strategies.aubioInit;
  },
}));
vi.mock('~/modules/game-engine/input/mic-strategies/yin-fft', () => ({
  default: class YinFftStrategy {
    init = strategies.yinFftInit;
  },
}));

const STORAGE_KEY = 'rust-pitch-detection-variant';
const context = { sampleRate: 44100 } as AudioContext;

// A fresh module is a new page load in the same session
const loadModule = async () => {
  vi.resetModules();
  return import('./pitch-detection-strategy');
};

const createStrategy = async () => (await loadModule()).createPitchDetectionStrategy(context, 2048);

const loadFlags = () => posthogMock.onFeatureFlags.mock.calls.forEach(([callback]) => callback());

beforeEach(() => {
  sessionStorage.clear();
  posthogMock.__loaded = true;
  posthogMock.getFeatureFlag.mockReset();
  posthogMock.onFeatureFlags.mockReset().mockReturnValue(() => undefined);
  posthogMock.captureException.mockReset();
  strategies.aubioInit.mockClear();
  strategies.yinFftInit.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('createPitchDetectionStrategy', () => {
  it.each([
    ['test', 'YinFftStrategy'],
    ['control', 'AubioStrategy'],
    [false, 'AubioStrategy'],
  ])('with the "%s" variant, uses %s', async (flag, expected) => {
    posthogMock.getFeatureFlag.mockReturnValue(flag);

    const strategy = createStrategy();
    await vi.waitFor(() => expect(posthogMock.onFeatureFlags).toHaveBeenCalled());
    loadFlags();

    expect((await strategy).constructor.name).toBe(expected);
    expect((await strategy).init).toHaveBeenCalledWith(context, 2048);
  });

  it('reads the flag up-front and keeps the variant for the rest of the session', async () => {
    const { preloadPitchDetectionVariant } = await loadModule();
    posthogMock.getFeatureFlag.mockReturnValue('test');

    preloadPitchDetectionVariant();
    loadFlags();

    expect(JSON.parse(sessionStorage.getItem(STORAGE_KEY)!)).toBe('test');

    // The flag changing later in the session doesn't switch the detection
    posthogMock.getFeatureFlag.mockReturnValue('control');
    expect((await createStrategy()).constructor.name).toBe('YinFftStrategy');
    expect(posthogMock.onFeatureFlags).toHaveBeenCalledTimes(1);
  });

  it('does not enrol phones used as remote microphones up-front', async () => {
    window.history.pushState({}, '', '/remote-mic');
    const { preloadPitchDetectionVariant } = await loadModule();

    preloadPitchDetectionVariant();

    expect(posthogMock.onFeatureFlags).not.toHaveBeenCalled();
    window.history.pushState({}, '', '/');
  });

  it('stays on aubiojs without enrolling when the flags do not load in time', async () => {
    vi.useFakeTimers();
    posthogMock.getFeatureFlag.mockReturnValue('test');
    const { preloadPitchDetectionVariant, createPitchDetectionStrategy } = await loadModule();
    preloadPitchDetectionVariant();

    const strategy = createPitchDetectionStrategy(context, 2048);
    await vi.advanceTimersByTimeAsync(2000);
    expect((await strategy).constructor.name).toBe('AubioStrategy');

    // Flags loading late leave the session on aubiojs
    loadFlags();
    expect(posthogMock.getFeatureFlag).not.toHaveBeenCalled();
    expect(JSON.parse(sessionStorage.getItem(STORAGE_KEY)!)).toBe('control');
  });

  it('starts the microphone when sessionStorage is full', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
    posthogMock.getFeatureFlag.mockReturnValue('test');

    const strategy = createStrategy();
    await vi.waitFor(() => expect(posthogMock.onFeatureFlags).toHaveBeenCalled());
    loadFlags();

    expect((await strategy).constructor.name).toBe('YinFftStrategy');
  });

  it('uses aubiojs when PostHog is not loaded', async () => {
    posthogMock.__loaded = false;
    posthogMock.getFeatureFlag.mockReturnValue('test');

    expect((await createStrategy()).constructor.name).toBe('AubioStrategy');
  });

  it('falls back to aubiojs and reports the error when the WASM fails to load', async () => {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify('test'));
    strategies.yinFftInit.mockRejectedValue(new Error('Failed to load'));

    expect((await createStrategy()).constructor.name).toBe('AubioStrategy');
    expect(posthogMock.captureException).toHaveBeenCalled();
  });
});
