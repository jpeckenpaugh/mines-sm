# Testing

## Rust suites

```sh
cargo test
```

For a readable pass/fail summary (fmt, clippy, and tests in one go — useful
because `cargo clippy` is silent when there are no findings):

```sh
./tools/check.sh              # fmt + clippy + tests (debug, fast)
./tools/check.sh --release    # same, compiled in release
./tools/check.sh --exhaustive # release + the #[ignore]d exhaustive suites
```

Coverage is driven by **deterministic sampling**, so the default run is fast.
Full enumeration of the larger bomb families is marked `#[ignore]` so it stays
out of the local fast loop; run it with `--exhaustive` or per-suite, e.g.
`cargo test --release --test eval_multi_bomb -- --ignored`.

CI runs **both** tiers: the default suite in the `Rust` job and every
`#[ignore]`d exhaustive suite in the `Exhaustive (release)` job.

The integration suite in [`tests/minesweeper.rs`](../tests/minesweeper.rs)
covers determinism, bomb placement/clamping, adjacency recomputation, the
safe-first-click relocation, flag semantics, cascade behavior, strike/terminal
handling for both classic and shielded rules, the win condition, and the exact
observation/action-mask encodings.

## Browser-side checks

```sh
node tools/check-js.js       # JS engine vs Rust conformance
node tools/check-models.js   # manifest, hashes, encoder goldens
npm --prefix tools run smoke                  # headless Chromium + real ONNX inference
```

## Eval coverage

### The 64 single-bomb boards

[`tests/eval_scenarios.rs`](../tests/eval_scenarios.rs) runs an exhaustive eval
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

### The 2-bomb boards

[`tests/eval_two_bombs.rs`](../tests/eval_two_bombs.rs) extends the grid one bomb
deep: all `C(64, 2) = 2016` two-bomb layouts, each with a winning and losing
line (**2016 + 2016 = 4032 fixtures**). Two bombs can split the board into
multiple zero-regions, producing the partial/multi-region cascades the
single-bomb set cannot (e.g. bombs at cells 0 and 9 win with trace
`[1, 1, 59, 1]`). The file also verifies, via Burnside over the square's 8
symmetries, that the 2016 layouts collapse to **278** canonical geometries.

### Shielded rules (sampled + full 3-bomb enumeration in CI)

Shielded-rule termination (`max_strikes = 3`) needs at least **three** distinct
bombs, so it can't reuse the 1- and 2-bomb grids.
[`tests/eval_shielded.rs`](../tests/eval_shielded.rs) takes a **1% stride sample**
of the minimal 3-bomb family (every 100th of `C(64,3) = 41664` → **417**
layouts), plus 30 seeded layouts each for `k = 4..=8` where bombs remain after
the game ends. For each it verifies the strike ladder — strike 1 and 2 survive,
strike 3 terminates in a loss — that the terminal state's detonated/revealed
masks are consistent, and that shielded boards can still be won.

The whole 3-bomb family is also enumerated exhaustively in the `#[ignore]`d CI
tier (`shielded_strike_ladder_exhaustive_three_bombs`, all 41,664 layouts).
Shielded cases with `k >= 4` remain sampled, since `C(64,k)` climbs fast.

### 4-bomb boards (sampled + full enumeration in CI)

`C(64, 4) = 635376` is too large for the default run, so
[`tests/eval_four_bombs.rs`](../tests/eval_four_bombs.rs) takes a **1% stride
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

### 5–10 bomb boards (sampled + stratified)

Exhaustive enumeration is infeasible past k≈6 (`C(64,10) = 151,473,214,816`),
so [`tests/eval_multi_bomb.rs`](../tests/eval_multi_bomb.rs) is a **sampled +
stratified** grid over `k = 5..=10`. Shared test helpers live in
[`tests/common/mod.rs`](../tests/common/mod.rs).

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
