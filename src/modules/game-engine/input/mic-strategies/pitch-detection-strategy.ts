import posthog from 'posthog-js';

import AubioStrategy from '~/modules/game-engine/input/mic-strategies/aubio';
import { FrequencyDetectionStrategy } from '~/modules/game-engine/input/mic-strategies/interfaces';
import YinFftStrategy from '~/modules/game-engine/input/mic-strategies/yin-fft';

/** A stalled WASM download would otherwise keep the microphone, and any input change queued behind it, waiting */
const WASM_TIMEOUT_MS = 3000;

const initYinFft = async (context: AudioContext, bufferSize: number) => {
  const strategy = new YinFftStrategy();
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const timedOut = new Promise<never>((_, reject) => {
    timeout = setTimeout(() => reject(new Error('YinFftStrategy.init timed out')), WASM_TIMEOUT_MS);
  });

  try {
    await Promise.race([strategy.init(context, bufferSize), timedOut]);
    return strategy;
  } finally {
    clearTimeout(timeout);
  }
};

/** The Rust port of yinfft (wasm/yinfft), or aubiojs, which runs the same algorithm, when the WASM doesn't load */
export const createPitchDetectionStrategy = async (
  context: AudioContext,
  bufferSize: number,
): Promise<FrequencyDetectionStrategy> => {
  try {
    return await initYinFft(context, bufferSize);
  } catch (e) {
    posthog.captureException(e, { message: 'YinFftStrategy.init' });
  }

  const strategy = new AubioStrategy();
  await strategy.init(context, bufferSize);
  return strategy;
};
