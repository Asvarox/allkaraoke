#!/usr/bin/env bash
# Builds the crate to WASM and copies the binary next to its TS wrapper (yin-fft.ts)
set -euo pipefail
cd "$(dirname "$0")"
cargo build --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/yinfft.wasm ../../src/modules/game-engine/input/mic-strategies/yinfft.wasm
