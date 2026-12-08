#!/usr/bin/env bash
#
# Build the engine for the browser.
#
# Requires the wasm32-unknown-unknown target and a wasm-bindgen CLI matching the
# wasm/Cargo.toml pin (0.2.129). Both are installed in docker/Dockerfile.build.
#
# Output: dist/wasm/mine_sm_wasm.js + mine_sm_wasm_bg.wasm (ES module, `web`).
#
set -euo pipefail
cd "$(dirname "$0")/.."

WASM_CRATE_DIR="wasm"
TARGET_DIR="target"
OUT_DIR="dist/wasm"
OUT_NAME="mine_sm_wasm"

if ! command -v wasm-bindgen >/dev/null 2>&1; then
    echo "error: wasm-bindgen not found. Install with:" >&2
    echo "  cargo install wasm-bindgen-cli --version 0.2.129 --locked" >&2
    exit 1
fi

cargo build --release --target wasm32-unknown-unknown \
    --manifest-path "$WASM_CRATE_DIR/Cargo.toml" \
    --target-dir "$TARGET_DIR"

rm -rf "$OUT_DIR"
mkdir -p "$OUT_DIR"
wasm-bindgen \
    --target web \
    --out-dir "$OUT_DIR" \
    --out-name "$OUT_NAME" \
    "$TARGET_DIR/wasm32-unknown-unknown/release/mine_sm_wasm.wasm"

if command -v wasm-opt >/dev/null 2>&1; then
    wasm-opt -Oz "$OUT_DIR/${OUT_NAME}_bg.wasm" -o "$OUT_DIR/${OUT_NAME}_bg.wasm"
fi

ls -lh "$OUT_DIR"
