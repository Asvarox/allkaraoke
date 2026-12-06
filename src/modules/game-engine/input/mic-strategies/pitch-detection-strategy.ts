import posthog from 'posthog-js';

import AubioStrategy from '~/modules/game-engine/input/mic-strategies/aubio';
import { FrequencyDetectionStrategy } from '~/modules/game-engine/input/mic-strategies/interfaces';
import YinFftStrategy from '~/modules/game-engine/input/mic-strategies/yin-fft';
import { FeatureFlags } from '~/modules/utils/feature-flags';
import isDev from '~/modules/utils/is-dev';
import isE2E from '~/modules/utils/is-e2-e';
import storage from '~/modules/utils/storage';

/** How long a microphone waits for PostHog when the flags didn't load before it started */
const FLAGS_TIMEOUT_MS = 2000;
const STORAGE_KEY = 'rust-pitch-detection-variant';

type Variant = 'control' | 'test';

/**
 * The `rust_pitch_detection` experiment: do players sing more songs, and score higher, when the pitch is
 * detected by the Rust port of yinfft (wasm/yinfft) instead of aubiojs? Both run the same algorithm.
 *
 * - `control` - aubiojs
 * - `test` - the Rust/WASM port
 *
 * The flag is read as soon as PostHog loads, which enrols the player, and the variant is kept in
 * sessionStorage so it doesn't change for the rest of the session, reloads included. A microphone that
 * starts before the flags load waits for them, and if they don't come in time the session stays on
 * `control` without being enrolled. E2E tests and local development get `test`.
 */
const getStoredVariant = (): Variant | undefined => {
  if (isE2E() || isDev()) return 'test';
  try {
    const stored = storage.session.getItem<Variant>(STORAGE_KEY);
    return stored === 'control' || stored === 'test' ? stored : undefined;
  } catch {
    return undefined;
  }
};

let variant = getStoredVariant();

const settle = (value: Variant) => {
  variant ??= value;
  try {
    storage.session.setItem(STORAGE_KEY, variant);
  } catch {
    // Full or blocked storage only loses the variant on reload, it mustn't block the microphone
  }
  return variant;
};

// Reading the flag is what enrols the player, so it's only read while the variant isn't settled yet
const settleFromFlag = () =>
  variant ?? settle(posthog.getFeatureFlag(FeatureFlags.RustPitchDetection) === 'test' ? 'test' : 'control');

const waitForFlags = (timeoutMs?: number) =>
  new Promise<Variant>((resolve) => {
    const timeout = timeoutMs === undefined ? undefined : setTimeout(() => resolve(settle('control')), timeoutMs);
    const unsubscribe = posthog.onFeatureFlags(() => {
      clearTimeout(timeout);
      // PostHog runs this synchronously when the flags are already loaded, before `unsubscribe` is set
      queueMicrotask(() => unsubscribe());
      resolve(settleFromFlag());
    });
  });

const isRemoteMicDevice = () => !!global.location?.pathname.split('/').includes('remote-mic');

/** Settles the variant as soon as the flags load. Phones used as remote microphones aren't enrolled */
export const preloadPitchDetectionVariant = () => {
  if (variant || !posthog.__loaded || isRemoteMicDevice()) return;
  void waitForFlags();
};

const getVariant = async (): Promise<Variant> => {
  if (variant) return variant;
  if (!posthog.__loaded) return 'control';

  return waitForFlags(FLAGS_TIMEOUT_MS);
};

export const createPitchDetectionStrategy = async (
  context: AudioContext,
  bufferSize: number,
): Promise<FrequencyDetectionStrategy> => {
  if ((await getVariant()) === 'test') {
    try {
      const strategy = new YinFftStrategy();
      await strategy.init(context, bufferSize);
      return strategy;
    } catch (e) {
      posthog.captureException(e, { message: 'YinFftStrategy.init' });
    }
  }

  const strategy = new AubioStrategy();
  await strategy.init(context, bufferSize);
  return strategy;
};
