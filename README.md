<p align="center">
  <a href="https://www.livive.net/">
    <img src="docs/assets/livive-banner.png" alt="Livive — interactive portfolio of games, AI/ML, vision, language, and dev tools" width="100%">
  </a>
</p>

# mine-sm

A deterministic, `no_std` 8×8 Minesweeper **state machine** for reinforcement
learning — plus a browser harness where nine ONNX policies play it.

[![CI](https://github.com/jpeckenpaugh/mines-sm/actions/workflows/ci.yml/badge.svg)](https://github.com/jpeckenpaugh/mines-sm/actions/workflows/ci.yml)
[![Pages](https://github.com/jpeckenpaugh/mines-sm/actions/workflows/pages.yml/badge.svg)](https://mines-sm.livive.net/)
[![License: MIT OR Apache-2.0](https://img.shields.io/badge/license-MIT%20OR%20Apache--2.0-blue.svg)](#license)

**▶ [Play in the browser](https://mines-sm.livive.net/)** — step a model, watch it
solve, inspect the observation and action mask, run the conformance checks.

<p align="center">
  <a href="https://mines-sm.livive.net/">
    <img src="docs/assets/demos/latest/demo.gif" alt="30-second mine-sm harness demo: winning and losing lines, observation and action mask, conformance checks" width="100%">
  </a>
</p>
<p align="center"><sub>30-second harness demo · <a href="https://mines-sm.livive.net/">Play live</a> · <a href="https://www.livive.net/p/mines-sm/">Livive project page</a></sub></p>

## What it is

- **Deterministic engine.** Same `(seed, actions)` → same game. SplitMix64 is
  byte-for-byte identical on native and Wasm.
- **`no_std`, allocation-free.** No heap, no OS; a flat 64-cell `u64` bitboard.
- **Agent-shaped.** `get_observation` and `get_action_mask` return `[f32; 64]`.
- **Nine ONNX policies.** Nine checkpoints imported from
  [mines-livive.net](https://mines.livive.net/) — baseline, solver imitation,
  RL fine-tunes, and ablations — playable one at a time in the harness.
- **Verified.** Exhaustive 1- and 2-bomb suites, sampled 3–10, full 4/5/6-bomb
  enumeration in CI, plus JS↔Rust conformance and encoder parity tests.

## Quick start

```sh
cargo test
cargo run --example quickstart
cargo run --example onnx_policy --features onnx-example
```

Browser harness locally:

```sh
make serve        # opens http://localhost:8080
```

## Documentation

| Doc | Contents |
| --- | --- |
| [Engine & rules](docs/ENGINE.md) | board model, observation encoding, determinism, scope |
| [API](docs/API.md) | installation and the public surface |
| [Models](docs/MODELS.md) | checkpoint families, reported evals, playback, feature contract |
| [Testing](docs/TESTING.md) | default/exhaustive tiers, eval coverage by bomb count |
| [Development](docs/DEVELOPMENT.md) | config-driven runs, Python 3.12, Docker, wasm |
| [Docs index](docs/README.md) | all documentation and related projects |

## Project layout

```
src/        engine (no_std, dependency-free)
examples/   quickstart, ONNX policy, encoder goldens
tests/      unit, property, and exhaustive eval suites
wasm/       wasm-bindgen adapter
web/        browser harness, ONNX checkpoints, CNAME
docs/       documentation and screenshots
tools/    build, check, smoke, and showcase tooling
docker/     build and play images
```

## License

Licensed under either of MIT or Apache-2.0, at your option.

-----

[![Mapped by AI-Atlas](https://getaiatlas.com/api/badge/jpeckenpaugh/mines-sm)](https://getaiatlas.com/projects/jpeckenpaugh/mines-sm)
