# Models

The browser harness can play any one of nine imported ONNX checkpoints on a
single board — a deliberate subset of the full arcade. For RACE, 9-model
concurrent mode, and training notes, see <https://mines.livive.net/>.

## What is imported

`web/models/` contains:

- `manifest.json` — checkpoint id, label, family, method, description,
  architecture, training recipe, reported eval, size, and `sha256`
- nine `policy-m*.onnx` files (1.3 MB total)
- `PROVENANCE.md` — source repo/commit and training pipeline
- `feature-goldens.json` — Rust encoder output pinned for parity tests

Source: [`mines-livive-net`](https://github.com/jpeckenpaugh/mines-livive-net) @
`c1fbeac` (2026-10-18). See [provenance](../web/models/PROVENANCE.md).

## Families

| Family | Checkpoints | Notes |
| --- | --- | --- |
| Baseline | M0 | zero logits; masked argmax collapses to the lowest legal cell |
| Solver imitation | M1–M4 | behaviour cloning from basic/subset solvers |
| RL fine-tune | M5, M6 | REINFORCE from M2; win reward vs detonation-averse |
| Ablation | M7, M8 | wide 5×5 kernels; single-conv shallow model |

Reported evaluation (from the source player):

| id | win | mine-hit | avg safe | params |
| --- | ---: | ---: | ---: | ---: |
| M0 | 0.0% | 100.0% | 20.4 | 16,193 |
| M1 | 28.8% | 71.2% | 37.9 | 16,225 |
| M2 | 56.4% | 43.6% | 46.8 | 31,233 |
| M3 | 61.4% | 38.6% | 46.9 | 87,777 |
| M4 | 36.0% | 64.0% | 38.8 | 16,225 |
| M5 | 57.4% | 42.6% | 46.6 | 31,233 |
| M6 | 57.8% | 42.2% | 46.5 | 31,233 |
| M7 | 51.0% | 49.0% | 45.2 | 86,529 |
| M8 | 11.8% | 88.2% | 35.8 | 10,449 |

These figures are **reported for the mines-livive.net engine** (mulberry32,
forbidden first-click zone). `mine-sm` uses a different seeded-board engine, so
local outcomes are not re-benchmarks.

## Playback in the browser harness

- **Lazy loading:** the 9 KB manifest loads with the page; a checkpoint
  (42–345 KB) is fetched only when selected.
- **Runtime:** `onnxruntime-web` pinned to 1.19.2, single-threaded so it works on
  static hosting without COOP/COEP.
- **Deterministic:** masked softmax over legal cells, lowest-index tie break, so
  `(seed, checkpoint)` always plays the same line.
- **Controls:** Play/Pause, Step, Reset, fresh-board toggle, speed, confidence
  heatmap.
- **Details:** family, method, architecture, training recipe, reported eval.

## Rust example

[`examples/onnx_policy.rs`](../examples/onnx_policy.rs) loads a checkpoint with
[tract](https://github.com/sonos/tract) (pure Rust, no native runtime), encodes
the state, masks illegal moves, and plays to terminal:

```sh
cargo run --example onnx_policy --features onnx-example
cargo run --example onnx_policy --features onnx-example -- --config my.toml
```

The default checkpoint is `web/models/policy-m2.onnx`.

## Feature contract

The policies consume a frozen 8-channel tensor, **not** the human-readable
`get_observation` encoding. Both
[`web/featurize.js`](../web/featurize.js) (browser) and
[`examples/common/mod.rs`](../examples/common/mod.rs) (Rust) implement it:

| Channel | Meaning |
| --- | --- |
| 0 | hidden (unrevealed and unflagged) |
| 1 | revealed |
| 2 | flagged |
| 3 | adjacent-mine count / 8 (0 for hidden cells) |
| 4 | revealed and count == 0 |
| 5 | (mines − flags) / hidden-count (broadcast) |
| 6 | revealed-count / 64 (broadcast) |
| 7 | constant 1 |

Input `[1, 8, 8, 8]` float32, output `[1, 64]` logits, opset 17.

## Checks

```sh
node tools/check-models.js   # manifest, sizes, sha256, encoder goldens
npm --prefix tools run smoke                  # headless Chromium + real ONNX inference
```
