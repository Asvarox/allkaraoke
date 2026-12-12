import { FrequencyDetectionStrategy } from '~/modules/game-engine/input/mic-strategies/interfaces';
// Built from wasm/yinfft (GPL-3.0-or-later) with `pnpm build:wasm`, see wasm/yinfft/README.md
import wasmUrl from '~/modules/game-engine/input/mic-strategies/yinfft.wasm?url';

interface YinFftExports {
  memory: WebAssembly.Memory;
  pitch_detector_new(bufferSize: number, sampleRate: number): number;
  pitch_detector_input(detector: number): number;
  pitch_detector_set_tolerance(detector: number, tolerance: number): void;
  pitch_detector_detect(detector: number): number;
}

let wasmModule: Promise<WebAssembly.Module> | null = null;

// Not compileStreaming, which fails when the server doesn't send the application/wasm content type
const compileModule = () =>
  (wasmModule ??= fetch(wasmUrl)
    .then((response) => {
      if (!response.ok) throw new Error(`Failed to load ${wasmUrl}: ${response.status}`);
      return response.arrayBuffer();
    })
    .then((bytes) => WebAssembly.compile(bytes))
    .catch((e) => {
      wasmModule = null;
      throw e;
    }));

// aubio's yinfft (the "default" pitch method aubiojs uses) ported to Rust
export default class YinFftStrategy implements FrequencyDetectionStrategy {
  private exports: YinFftExports | null = null;
  private detector = 0;
  private bufferSize = 0;

  public init = async (context: AudioContext, buffer: number): Promise<void> => {
    // An instance per strategy, so its memory is garbage collected together with it
    const instance = await WebAssembly.instantiate(await compileModule());
    this.exports = instance.exports as unknown as YinFftExports;
    this.bufferSize = buffer;
    this.detector = this.exports.pitch_detector_new(buffer, context.sampleRate);
    this.exports.pitch_detector_set_tolerance(this.detector, 0.5);
  };

  public getSampleSize(): number {
    return 1 << 11;
  }

  public getFrequency = async (data: Float32Array) => {
    if (!this.exports) return 0;
    const { memory, pitch_detector_input, pitch_detector_detect } = this.exports;
    // Memory can grow, so the view is created each time
    new Float32Array(memory.buffer, pitch_detector_input(this.detector), this.bufferSize).set(
      data.subarray(0, this.bufferSize),
    );
    return pitch_detector_detect(this.detector);
  };
}
