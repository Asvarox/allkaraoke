# yinfft (Rust → WebAssembly)

A Rust port of [aubio](https://aubio.org)'s `yinfft` pitch detection, the `default` method of `aubio_pitch` that
[aubiojs](https://github.com/qiuxiang/aubiojs) runs. AllKaraoke uses it to detect the pitch of the microphone input.

The port follows aubio's `src/pitch/pitchyinfft.c` and `src/pitch/pitch.c`: a Hann window, a spectrum weighted by
the outer/middle ear transfer function, the YIN difference function computed through the FFT autocorrelation, an
octave check for short periods and aubio's -50 dB silence gate. On the same buffers it gives the same pitch as
aubiojs.

## License

**This crate is licensed under the GNU General Public License v3.0 or later (GPL-3.0-or-later)**, see
[LICENSE](./LICENSE). It is a derivative work of aubio, Copyright (C) 2003-2009 Paul Brossier, which is
GPL-3.0-or-later. aubiojs, which the app used before, is also a GPL build of aubio.

## Building

Requirements: [Rust](https://rustup.rs) (stable) with the WebAssembly target:

```bash
rustup target add wasm32-unknown-unknown
```

From the repository root:

```bash
pnpm build:wasm
```

This runs [`build.sh`](./build.sh), which builds the crate in release mode
and copies `yinfft.wasm` to `src/modules/game-engine/input/mic-strategies/yinfft.wasm`. **The built binary is
committed**, so deployments and CI don't need Rust. Rebuild and commit it whenever the Rust code changes.

Run the Rust tests with:

```bash
pnpm test:wasm
```

## Using it from JS

The module has no imports and exposes a C ABI (see `src/lib.rs`):

| Export                                                | Description                                                      |
| ----------------------------------------------------- | ---------------------------------------------------------------- |
| `pitch_detector_new(buffer_size, sample_rate) -> ptr` | Creates a detector for buffers of `buffer_size` (a power of two) |
| `pitch_detector_set_tolerance(ptr, tolerance)`        | YIN tolerance, AllKaraoke uses 0.5 (aubio's default is 0.85)     |
| `pitch_detector_input(ptr) -> f32*`                   | Where to write the `buffer_size` samples of the next buffer      |
| `pitch_detector_detect(ptr) -> f32`                   | Pitch of the written buffer in Hz, 0 when none or silent         |
| `pitch_detector_free(ptr)`                            | Frees the detector                                               |

[`yin-fft.ts`](../../src/modules/game-engine/input/mic-strategies/yin-fft.ts) wraps it as a
`FrequencyDetectionStrategy`.
