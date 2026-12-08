# Model provenance

These nine ONNX checkpoints were trained for the
[mines-livive-net](https://github.com/jpeckenpaugh/mines-livive-net) arcade
player and imported here so the `mine-sm` harness can play any one of them on a
single board.

- **Source:** `mines-livive-net` @ `c1fbeac3d65f4b8aaff4a1dddeacb36f08151397`
  (2026-10-18), `models/`
- **Input:** `input`, float32 `[1, 8, 8, 8]` (NCHW, 8 feature channels)
- **Output:** `logits`, float32 `[1, 64]` (one score per cell)
- **Opset:** 17
- **Integrity:** every checkpoint has a `sha256` in `manifest.json`; CI verifies
  file names, sizes, and hashes.
- **Reported eval:** the `eval` block in `manifest.json` is the score reported
  for the *mines-livive.net* engine (mulberry32, forbidden first-click zone).
  `mine-sm` uses a different seeded-board engine, so local win rates will not
  match; no re-benchmark is implied here.

## Training pipeline

The checkpoints came from the Python pipeline in the source repository:
`tools/train.py`, `tools/export_onnx.py`, and `tools/eval.py`. See its
`tools/requirements.txt` and `manifest.json` for the exact recipes. They were
not copied into this repository.

## Feature contract

The browser encoder is [`featurize.js`](../featurize.js); the Rust example
encoder is [`examples/common/mod.rs`](../../examples/common/mod.rs). Both implement the same frozen channels:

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

`feature-goldens.json` pins the encoder output for a few seeds; CI
compares the JS encoder against those vectors.

## Licensing

These are first-party model weights for this project. `onnxruntime-web` is MIT
licensed and is loaded from a version-pinned CDN at runtime.
