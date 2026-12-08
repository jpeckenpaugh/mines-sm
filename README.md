# mine-sm.livive.net

A deterministic, `no_std` 8×8 Minesweeper **state machine** for reinforcement
learning — and the engine behind a small family of demos:

1. **Original Rust/Wasm state machine** (RL environment) — <https://mines-sm.livive.net/>
2. **Side-by-side ONNX policy analysis** on identical boards —
   <https://mines.livive.net/> · [source](https://github.com/jpeckenpaugh/mines-livive-net)
3. **6-sided Minesweeper** Godot prototype, with its own `no_std` Rust state
   machine — <https://gm.livive.net/>
4. **3D DepthSeeker** Mines concept game, in Python/Kivy — <https://sd.livive.net/>

[![CI](https://github.com/jpeckenpaugh/mines-sm/actions/workflows/ci.yml/badge.svg)](https://github.com/jpeckenpaugh/mines-sm/actions/workflows/ci.yml)

A deterministic, `no_std` 8×8 **Minesweeper state machine** designed as an
environment for reinforcement learning and reinforcement-learning-adjacent
tooling (e.g. ONNX policy evaluation).

The crate exposes a tiny, allocation-free API: build a board from a seed, apply
`Reveal`/`Flag` actions, and read back an observation tensor and an action mask
shaped for a neural network.

**Live demo:** <https://mines-sm.livive.net/> — a browser harness
that plays the board, shows the observation / action-mask encodings, auto-plays
winning and losing lines, and runs conformance checks against the Rust engine.

- **Deterministic** — the same `(seed, actions)` always produces the same game,
  and the PRNG (SplitMix64) is byte-for-byte identical on Wasm and native
  x86/ARM.
- **`no_std`** — no heap, no OS; a flat 64-cell `u64` bitboard.
- **Agent-shaped** — `get_observation` and `get_action_mask` return `[f32; 64]`.
- **Configurable rules** — classic sudden death or multi-strike ("shielded").

## Installation

Add it as a path or git dependency in your `Cargo.toml`:

```toml
[dependencies]
mine-sm = { git = "https://github.com/jpeckenpaugh/mines-sm" }
```

The library imports as `mine_sm`.

## Quickstart

```rust
use mine_sm::{Action, ActionType, BoardState, Rules};

// Deterministic board: seed 42, 10 bombs, classic sudden-death rules.
let mut board = BoardState::new(42, 10, Rules::default());

// The very first reveal is guaranteed safe.
let result = board.step(Action {
    action_type: ActionType::Reveal,
    cell: 27,
});
assert!(result.valid_move);
assert!(!result.hit_bomb);

// Flag a cell; revealing it afterwards is rejected.
board.step(Action { action_type: ActionType::Flag, cell: 0 });
let rejected = board.step(Action { action_type: ActionType::Reveal, cell: 0 });
assert!(!rejected.valid_move);

// Read the agent-facing tensors.
let mut observation = [0f32; 64];
let mut action_mask = [0f32; 64];
board.get_observation(&mut observation);
board.get_action_mask(&mut action_mask);
```

A full, runnable demo (renders the board and plays greedily until the game
ends) lives in [`examples/quickstart.rs`](examples/quickstart.rs):

```sh
cargo run --example quickstart
```

## Reproducible runs

Example runs take their parameters from [`config/default.toml`](config/default.toml)
— seed, bomb count, strike rule, policy checkpoint, and step cap. Override the
file instead of editing source:

```sh
cargo run --example quickstart -- --config config/default.toml
cargo run --example onnx_policy --features onnx-example -- --config my.toml
```

## ONNX policy example

[`examples/onnx_policy.rs`](examples/onnx_policy.rs) loads a real trained
checkpoint shipped in [`models/`](models), encodes the
board into the frozen 8-channel tensor, runs inference, masks illegal moves,
and plays to terminal. Inference uses [tract](https://github.com/sonos/tract)
(pure Rust, no native runtime), so the crate itself stays dependency-free:

```sh
cargo run --example onnx_policy --features onnx-example
```

The default checkpoint is `policy-m2.onnx` from the
[`mines-livive-net`](https://github.com/jpeckenpaugh/mines-livive-net) player:
input `[1, 8, 8, 8]` float32, output `[1, 64]` logits. The wrapper
[`wasm/`](wasm) exposes the same engine to JavaScript via `wasm-bindgen`.

## Model library & single-solve playback

The browser harness can play **any one** of the nine imported checkpoints on a
single board — a deliberate subset of the full arcade. `models/manifest.json`
carries each checkpoint's family (baseline, solver imitation, RL fine-tune,
ablation), method, architecture, training recipe, reported evaluation, size, and
`sha256`; [`models/PROVENANCE.md`](models/PROVENANCE.md) records the source
commit and pipeline.

- **Lazy loading:** the 9 KB manifest loads with the page; a checkpoint (42 KB –
  345 KB) is fetched only when selected. `onnxruntime-web` is pinned to 1.19.2
  and forced single-threaded so it works on static hosting.
- **Deterministic:** masked softmax over legal cells, lowest-index tie break, so
  `(seed, checkpoint)` always plays the same line.
- **Controls:** Play/Pause, Step, Reset, fresh-board toggle, speed, and a
  confidence heatmap. Details for the selected checkpoint render below the
  board, including its reported win rate.
- **Honest evals:** figures come from the *mines-livive.net* engine
  (mulberry32, forbidden first-click zone). `mine-sm` uses a different
  seeded-board engine, so local outcomes are not re-benchmarks.

For the full 9-model **concurrent race**, RACE mode, and training notes, see
<https://mines.livive.net/>.

`node scripts/check-models.js` validates the manifest, file sizes/hashes, the
`[1,8,8,8] → [1,64]` contract, and compares `featurize.js` against Rust encoder
goldens (`models/feature-goldens.json`). `npm run smoke` drives the real page in
headless Chromium and runs live ONNX inference.

## Python tooling (3.12)

Python is only used to inspect and verify the ONNX fixture; the crate, examples,
and CI do not require it. The interpreter is pinned in
[`.python-version`](.python-version) (`3.12`) and dependencies are pinned in
[`pyproject.toml`](pyproject.toml) + [`uv.lock`](uv.lock):

```sh
uv sync                 # creates .venv from the lockfile
uv run tools/fixture_report.py
```

## Docker & wasm

Two images, defined in [`docker/`](docker) and wired through
[`docker-compose.yaml`](docker-compose.yaml):

| Service | Purpose | Command |
| --- | --- | --- |
| `build` | Rust + wasm32 + Node 20 + Python 3.12 + uv | `docker compose run --rm build` |
| `play` | Serves the harness at <http://localhost:8080> | `make play` (opens browser; `make stop` to shut down) |

```sh
make build-env   # fast gate: fmt, clippy, tests, JS conformance, wasm, fixture
make ci-full     # + exhaustive suites and the ONNX example
make wasm        # dist/wasm/mine_sm_wasm.js + mine_sm_wasm_bg.wasm
make serve       # serve locally and open a browser (host, no Docker)
```

`make serve` runs [`scripts/serve.py`](scripts/serve.py) on the host so it can
open your default browser; inside the container, open
<http://localhost:8080> after `docker compose up play`.

## API

| Item | Description |
| --- | --- |
| `BoardState::new(seed: u64, num_bombs: u8, rules: Rules) -> BoardState` | Build a deterministically seeded 8×8 board. `num_bombs` is clamped to 63. |
| `BoardState::from_mine_mask(mine_mask: u64, rules: Rules) -> BoardState` | Build a board with bombs at exactly the set bits of `mine_mask` (no seed; `seed` is `0`). Useful for pinned fixtures, replays, and benchmarks. A full mask has no safe cells and can never be won. |
| `BoardState::step(&mut self, action: Action) -> StepResult` | Apply an action and return its outcome. |
| `BoardState::get_observation(&self, out: &mut [f32; 64])` | Encode the *visible* board for a model. |
| `BoardState::get_action_mask(&self, out: &mut [f32; 64])` | 1.0 for legal reveal targets, 0.0 otherwise. All zeros once the game is terminal. |
| `Action { action_type: ActionType, cell: u8 }` | A move on a cell in `0..64`. |
| `ActionType::{Reveal, Flag}` | The two move kinds. |
| `Rules { max_strikes: u8 }` | `1` = classic sudden death, `3` = shielded, etc. |
| `StepResult { valid_move, newly_revealed, hit_bomb, terminal, won }` | Per-move feedback. |

Cells are indexed row-major: `cell = row * 8 + col`, with `row, col` in `0..8`.

## Observation encoding

`get_observation` fills `out[cell]` with:

| Value | Meaning |
| --- | --- |
| `-1.0` | Hidden (unrevealed) cell |
| `-0.5` | Flagged cell |
| `-2.0` | Detonated bomb |
| `0.0 ..= 0.8` | Revealed safe cell's adjacent-bomb count, `count / 10.0` |

## Rules modeled

- **Safe first click** — if the very first *reveal* would hit a bomb, that bomb
  is relocated to the lowest-index free cell before the reveal resolves. Flags
  do not count as reveals, so flagging first does not disable the guarantee.
  The exception is a full-mine `from_mine_mask` fixture: it has no free cell to
  relocate into, so the first reveal detonates and the board is unwinnable.
- **Cascade** — revealing a zero-adjacency cell flood-fills (BFS) through
  connected zero cells, revealing their numbered borders. Flagged cells are
  never opened by a cascade.
- **Strikes** — each detonated bomb increments `strikes`; the game ends when
  `strikes >= rules.max_strikes`.
- **Win** — all non-mine cells revealed.
- **Invalid moves** — revealing an opened/flagged cell, flagging an opened cell,
  acting after terminal, or using a cell `>= 64` all return `valid_move = false`
  and do not advance the board.

## Determinism

Bomb placement uses a hand-rolled SplitMix64 PRNG plus rejection sampling over
the 64-cell bitboard. There are no floating-point or platform-dependent
operations in game logic, so a seed fully determines the board across targets
(including Wasm).

## Testing

```sh
cargo test
```

For a readable pass/fail summary (fmt, clippy, and tests in one go — useful
because `cargo clippy` is silent when there are no findings):

```sh
./scripts/check.sh              # fmt + clippy + tests (debug, fast)
./scripts/check.sh --release    # same, compiled in release
./scripts/check.sh --exhaustive # release + the #[ignore]d exhaustive suites
```

Coverage is driven by **deterministic sampling**, so the default run is fast.
Full enumeration of the larger bomb families is marked `#[ignore]` so it stays
out of the local fast loop; run it with `--exhaustive` or per-suite, e.g.
`cargo test --release --test eval_multi_bomb -- --ignored`.

CI runs **both** tiers: the default suite in the `Rust` job and every
`#[ignore]`d exhaustive suite in the `Exhaustive (release)` job.

Browser-side checks:

```sh
node scripts/check-js.js       # JS engine vs Rust conformance
node scripts/check-models.js   # manifest, hashes, encoder goldens
npm run smoke                  # headless Chromium + real ONNX inference
```

The integration suite in [`tests/minesweeper.rs`](tests/minesweeper.rs) covers
determinism, bomb placement/clamping, adjacency recomputation, the safe-first-
click relocation, flag semantics, cascade behavior, strike/terminal handling
for both classic and shielded rules, the win condition, and the exact
observation/action-mask encodings.

### Eval coverage: the 64 single-bomb boards

[`tests/eval_scenarios.rs`](tests/eval_scenarios.rs) runs an exhaustive eval
grid over every single-bomb layout: for each bomb position `0..64`, one
**winning** line (reveal all 63 safe cells, classic rules) and one **losing**
line (detonate the bomb), i.e. **64 win + 64 lose = 128 deterministic
fixtures**. The position axis covers every geometry (corner, edge, interior);
the outcome axis covers both terminal states. A few representative cases also
assert exact per-step `newly_revealed` traces to lock down the cascade shape.

Note that single-bomb boards are not trivially uniform: a cascade does not
always open the whole board. When the bomb sits on an edge, cells can be walled
off behind its numbered neighbours and take extra reveals (e.g. bomb at cell 1
has trace `[1, 1, 61]`), which is exactly the partial-cascade behavior the grid
is meant to pin down.

### Eval coverage: the 2-bomb boards

[`tests/eval_two_bombs.rs`](tests/eval_two_bombs.rs) extends the grid one bomb
deep: all `C(64, 2) = 2016` two-bomb layouts, each with a winning and losing
line (**2016 + 2016 = 4032 fixtures**). Two bombs can split the board into
multiple zero-regions, producing the partial/multi-region cascades the
single-bomb set cannot (e.g. bombs at cells 0 and 9 win with trace
`[1, 1, 59, 1]`). The file also verifies, via Burnside over the square's 8
symmetries, that the 2016 layouts collapse to **278** canonical geometries.

### Eval coverage: shielded rules (sampled + full 3-bomb enumeration in CI)

Shielded-rule termination (`max_strikes = 3`) needs at least **three** distinct
bombs, so it can't reuse the 1- and 2-bomb grids.
[`tests/eval_shielded.rs`](tests/eval_shielded.rs) takes a **1% stride sample**
of the minimal 3-bomb family (every 100th of `C(64,3) = 41664` → **417**
layouts), plus 30 seeded layouts each for `k = 4..=8` where bombs remain after
the game ends. For each it verifies the strike ladder — strike 1 and 2 survive,
strike 3 terminates in a loss — that the terminal state's detonated/revealed
masks are consistent, and that shielded boards can still be won.

The whole 3-bomb family is also enumerated exhaustively in the `#[ignore]`d CI
tier (`shielded_strike_ladder_exhaustive_three_bombs`, all 41,664 layouts).
Shielded cases with `k >= 4` remain sampled, since `C(64,k)` climbs fast.

### Eval coverage: 4-bomb boards (sampled + full enumeration in CI)

`C(64, 4) = 635376` is too large for the default run, so
[`tests/eval_four_bombs.rs`](tests/eval_four_bombs.rs) takes a **1% stride
sample** (every 100th → ~6354 layouts, win + lose each) plus curated structured
cases that uniform sampling only hits by luck:

- a **2×2 bomb block** and a **diagonal line** (multi-region cascades),
- a **four-corners** and an **edge-row** layout,
- a **centre count-4** layout (a cell adjacent to all four bombs), which also
  asserts the observation encoding reaches `4 / 10 = 0.4`.

Coverage assertions check the sample is meaningful: size ≈ 1%, the full
adjacency range up to 4 appears, both single-cascade and multi-step wins occur,
and bombs land in every cell class (corner / edge / interior).

The full enumeration is available as an `#[ignore]`d release-only test
(completes in under a second):

```sh
cargo test --release --test eval_four_bombs -- --ignored
```

### Eval coverage: 5-10 bomb boards (sampled + stratified)

Exhaustive enumeration is infeasible past k≈6 (`C(64,10) = 151,473,214,816`),
so [`tests/eval_multi_bomb.rs`](tests/eval_multi_bomb.rs) is a **sampled +
stratified** grid over `k = 5..=10`. Shared test helpers live in
[`tests/common/mod.rs`](tests/common/mod.rs).

- **Sampled invariants**: a deterministic pseudo-random sample
  (`20,000`/k for win/lose, `4,000`/k for the shielded strike ladder). Each
  board's win/lose line and the shielded ladder (strikes 1-2 survive, 3
  terminates with `k-3` bombs left) are asserted.
- **Curated layouts** reach adjacency counts **5-8** (random sampling almost
  never does), covering observation values `0.5 … 0.8`.
- **Coverage assertions**: the sample reaches depth-`≥5` adjacency, contains
  multi-region partitions (`zero_regions ≥ 2`), and has walled-off cells.
- **Deductive solvability**: [solvable-vs-must-guess][solver] classification
  using single-cell + subset rules, asserting both classes appear (the
  must-guess fraction grows with bomb count). A cross-check confirms every
  board the solver calls solvable really does win.
- **Golden trajectories** for the curated ring layouts and deterministic
  sampled representatives.

Full enumeration for k=5 and k=6 (release; ~5s and ~55s, also run in CI):

```sh
cargo test --release --test eval_multi_bomb -- --ignored
```

[solver]: https://en.wikipedia.org/wiki/Minesweeper_(video_game)#Strategy

## Scope

This repository is the **engine**, not the whole product. It models one 8×8
board with `Reveal`/`Flag` actions and returns the agent-facing
`[f32; 64]` observation and action mask. It is deliberately dependency-free and
`no_std` (no heap, no I/O), so the surrounding pieces live where they belong:

| Piece | Where it lives |
| --- | --- |
| Policy training, optimisers, RL algorithms | Consumer crates / notebooks, not this engine |
| ONNX inference and side-by-side policy evaluation | [`mines-livive-net`](https://github.com/jpeckenpaugh/mines-livive-net) · <https://mines.livive.net/> |
| Rendering, input, match play | Browser harness at <https://mines-sm.livive.net/> and `engine.js` in this repo |
| WebAssembly adapter | `wasm/` (`wasm-bindgen` wrapper) built by [`scripts/build-wasm.sh`](scripts/build-wasm.sh) |
| Policy weights | `models/` (9 ONNX checkpoints + manifest + provenance) |
| 6-sided and 3D variants | <https://gm.livive.net/> · <https://sd.livive.net/> |

A minimal caller that renders the board and plays greedily lives in
[`examples/quickstart.rs`](examples/quickstart.rs).

Engine-specific properties worth knowing:

- **Single-board, deterministic.** One 8×8 board per instance; the same
  `(seed, actions)` always produce the same game.
- **Bomb count is clamped to 63** so a seeded board always has at least one safe
  cell. `from_mine_mask` accepts arbitrary masks, including the unwinnable
  full-mine fixture.
- **Observation/action-mask only.** The crate emits the tensors a policy
  consumes; it does not link an inference runtime. See the `mines-livive-net`
  player above for a reference consumer.
- **Tiered verification.** The default suite exhaustively covers all 1- and
  2-bomb boards, plus a 1% stride sample of 3- and 4-bomb boards and stratified
  + curated cases for 5–10 bombs. Full enumeration of the larger families runs
  on every push in the `Exhaustive (release)` CI job — see [Testing](#testing).

## License

Licensed under either of MIT or Apache-2.0, at your option.

