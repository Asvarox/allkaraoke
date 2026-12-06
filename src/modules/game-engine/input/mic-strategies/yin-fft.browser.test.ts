import AubioStrategy from '~/modules/game-engine/input/mic-strategies/aubio';
import YinFftStrategy from '~/modules/game-engine/input/mic-strategies/yin-fft';

const SAMPLE_RATE = 44100;
const BUFFER_SIZE = 2048;
const context = { sampleRate: SAMPLE_RATE } as AudioContext;

const tone = (frequency: number, harmonics: number[], offset: number) =>
  Float32Array.from({ length: BUFFER_SIZE }, (_, i) =>
    harmonics.reduce(
      (sum, amplitude, h) =>
        sum + amplitude * Math.sin((2 * Math.PI * frequency * (h + 1) * (i + offset)) / SAMPLE_RATE),
      0,
    ),
  );

// Deterministic noise, so a failure can be reproduced
const noise = (seed: number, amplitude: number) => {
  let state = seed;
  return Float32Array.from({ length: BUFFER_SIZE }, () => {
    state = (state * 1103515245 + 12345) % 2 ** 31;
    return amplitude * (state / 2 ** 30 - 1);
  });
};

test('the Rust yinfft port detects the same pitch as aubiojs', async () => {
  const aubio = new AubioStrategy();
  const yinFft = new YinFftStrategy();
  await aubio.init(context, BUFFER_SIZE);
  await yinFft.init(context, BUFFER_SIZE);

  const buffers = [
    new Float32Array(BUFFER_SIZE),
    noise(1, 0.3),
    noise(2, 0.001),
    ...[82.4, 110, 196, 261.6, 440, 659.3, 880, 1046.5].flatMap((frequency) => [
      tone(frequency, [0.5], 0),
      tone(frequency, [0.3, 0.5, 0.2, 0.1], 333),
      tone(frequency, [0.05], 777),
    ]),
  ];

  for (const buffer of buffers) {
    const expected = await aubio.getFrequency(buffer);
    const actual = await yinFft.getFrequency(buffer);
    // f32 rounding in a different order than aubio's C
    expect(actual).toBeCloseTo(expected, 1);
  }
});
