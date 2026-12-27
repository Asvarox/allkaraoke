import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createPitchDetectionStrategy } from './pitch-detection-strategy';

const posthogMock = vi.hoisted(() => ({ captureException: vi.fn() }));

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

const context = { sampleRate: 44100 } as AudioContext;

beforeEach(() => {
  posthogMock.captureException.mockReset();
  strategies.aubioInit.mockClear();
  strategies.yinFftInit.mockReset().mockResolvedValue(undefined);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('createPitchDetectionStrategy', () => {
  it('uses the Rust port', async () => {
    const strategy = await createPitchDetectionStrategy(context, 2048);

    expect(strategy.constructor.name).toBe('YinFftStrategy');
    expect(strategy.init).toHaveBeenCalledWith(context, 2048);
    expect(strategies.aubioInit).not.toHaveBeenCalled();
  });

  it('falls back to aubiojs and reports the error when the WASM fails to load', async () => {
    strategies.yinFftInit.mockRejectedValue(new Error('Failed to load'));

    const strategy = await createPitchDetectionStrategy(context, 2048);

    expect(strategy.constructor.name).toBe('AubioStrategy');
    expect(strategy.init).toHaveBeenCalledWith(context, 2048);
    expect(posthogMock.captureException).toHaveBeenCalled();
  });

  it('falls back to aubiojs and reports the error when the WASM download stalls', async () => {
    vi.useFakeTimers();
    strategies.yinFftInit.mockReturnValue(new Promise(() => undefined));

    const pending = createPitchDetectionStrategy(context, 2048);
    await vi.advanceTimersByTimeAsync(3000);
    const strategy = await pending;

    expect(strategy.constructor.name).toBe('AubioStrategy');
    expect(strategy.init).toHaveBeenCalledWith(context, 2048);
    expect(posthogMock.captureException).toHaveBeenCalled();
  });
});
