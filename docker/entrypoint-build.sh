#!/usr/bin/env bash
#
# Entrypoint for the build image.
#
#   ci        fmt + clippy + default tests + browser conformance + wasm build
#             + pinned Python fixture check (the fast gate)
#   ci-full   ci, plus the #[ignore]d exhaustive suites and the ONNX example
#   wasm      build the engine for wasm32-unknown-unknown into dist/wasm/
#   onnx      run the ONNX policy example
#   shell     interactive bash
#   <cmd...>  run an arbitrary command
#
set -euo pipefail

cd /work

run_ci() {
    echo "==> cargo fmt"
    cargo fmt --all -- --check

    echo "==> cargo clippy"
    cargo clippy --workspace --all-targets -- -D warnings

    echo "==> cargo test (default tier)"
    cargo test --workspace --all-targets

    echo "==> browser conformance"
    node tools/check-js.js

    echo "==> model library"
    node tools/check-models.js

    echo "==> wasm build"
    build_wasm

    echo "==> pinned Python fixture check"
    uv --project tools/python run --frozen tools/python/fixture_report.py
}

build_wasm() {
    ./tools/build-wasm.sh
}

cmd="${1:-ci}"
case "$cmd" in
    ci) run_ci ;;
    ci-full)
        run_ci
        echo "==> cargo test (exhaustive tier)"
        cargo test --release -- --ignored
        echo "==> ONNX policy example"
        cargo run --release --example onnx_policy --features onnx-example
        ;;
    wasm) build_wasm ;;
    onnx) cargo run --release --example onnx_policy --features onnx-example -- "${@:2}" ;;
    shell | bash) exec bash ;;
    *) exec "$@" ;;
esac
