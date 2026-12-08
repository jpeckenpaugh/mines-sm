# Development

## Reproducible runs

Example runs take their parameters from [`examples/config/default.toml`](../examples/config/default.toml)
— seed, bomb count, strike rule, policy checkpoint, and step cap. Override the
file instead of editing source:

```sh
cargo run --example quickstart -- --config examples/config/default.toml
cargo run --example onnx_policy --features onnx-example -- --config my.toml
```

## Python tooling (3.12)

Python is only used to inspect and verify the ONNX fixture; the crate, examples,
and CI do not require it. The interpreter is pinned in
[`.python-version`](../tools/python/.python-version) (`3.12`) and dependencies are pinned in
[`pyproject.toml`](../tools/python/pyproject.toml) + [`uv.lock`](../tools/python/uv.lock):

```sh
uv sync                 # creates .venv from the lockfile
uv --project tools/python run tools/python/fixture_report.py
```

## Docker

Two images, defined in [`docker/`](../docker) and wired through
[`docker/compose.yaml`](../docker/compose.yaml):

| Service | Purpose | Command |
| --- | --- | --- |
| `build` | Rust + wasm32 + Node 20 + Python 3.12 + uv | `docker compose -f docker/compose.yaml run --rm build` |
| `play` | Serves the harness at <http://localhost:8080> | `make play` (opens browser; `make stop` to shut down) |

```sh
make build-env   # fast gate: fmt, clippy, tests, JS conformance, wasm, fixture
make ci-full     # + exhaustive suites and the ONNX example
```

## WebAssembly

`wasm/` is a thin `wasm-bindgen` adapter around the engine; the core crate stays
dependency-free. Build with:

```sh
make wasm        # dist/wasm/mine_sm_wasm.js + mine_sm_wasm_bg.wasm
```

Requires the `wasm32-unknown-unknown` target and `wasm-bindgen-cli` 0.2.129
(both are installed in the build image).

## Local browser harness

```sh
make serve       # serve locally and open a browser (host, no Docker)
```

`make serve` runs [`tools/serve.py`](../tools/serve.py). Inside the
container, open <http://localhost:8080> after `docker compose -f docker/compose.yaml up play`.

## Node tooling

```sh
npm ci                 # Playwright + showcase dependencies
npm --prefix tools run check:models   # manifest, hashes, encoder parity
npm --prefix tools run smoke          # headless Chromium + real ONNX inference
npm --prefix tools run showcase       # record the 30s demo bundle
npm --prefix tools run banner         # regenerate the Livive README banner
make demo-gif          # rebuild the README gameplay GIF from the webm
```

The showcase recorder writes to `docs/assets/demos/latest/`; the README hero
image is taken from there.
