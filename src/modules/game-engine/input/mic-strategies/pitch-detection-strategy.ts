import posthog from 'posthog-js';

import AubioStrategy from '~/modules/game-engine/input/mic-strategies/aubio';
import { FrequencyDetectionStrategy } from '~/modules/game-engine/input/mic-strategies/interfaces';
import YinFftStrategy from '~/modules/game-engine/input/mic-strategies/yin-fft';

/** The Rust port of yinfft (wasm/yinfft), or aubiojs, which runs the same algorithm, when the WASM fails to load */
export const createPitchDetectionStrategy = async (
  context: AudioContext,
  bufferSize: number,
): Promise<FrequencyDetectionStrategy> => {
  try {
    const strategy = new YinFftStrategy();
    await strategy.init(context, bufferSize);
    return strategy;
  } catch (e) {
    posthog.captureException(e, { message: 'YinFftStrategy.init' });
  }

  const strategy = new AubioStrategy();
  await strategy.init(context, bufferSize);
  return strategy;
};
