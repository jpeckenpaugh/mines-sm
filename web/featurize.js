// Frozen 8-channel feature encoder for the 8x8 / 10-mine policy checkpoints.
//
// This mirrors the encoder used by the mines-livive.net player and by the Rust
// example (`examples/common/mod.rs`). It is NOT `Minesweeper.observation()`,
// which uses a different, human-readable encoding.
//
// State contract (index i = row * 8 + col):
//   hidden   unrevealed and unflagged
//   revealed
//   flagged
//   counts   adjacent-mine count (only meaningful for revealed cells)
//
// Output length is 8 * 64 = 512 in NCHW order: index = channel * 64 + cell.
//
// Both `window.MinesFeatures` and `module.exports` are populated so the same
// file works in the browser harness and in Node-based checks.

(function (global) {
  "use strict";

  const H = 8;
  const W = 8;
  const C = 8;
  const N = H * W;

  function encode(board) {
    const out = new Float32Array(N * C);
    const revealed = board.revealed;
    const flagged = board.flagged;

    let revealedCount = 0;
    let flaggedCount = 0;
    let hiddenCount = 0;
    const hidden = new Uint8Array(N);

    for (let i = 0; i < N; i++) {
      const b = 1n << BigInt(i);
      const isRevealed = (revealed & b) !== 0n;
      const isFlagged = (flagged & b) !== 0n;
      if (isRevealed) revealedCount++;
      if (isFlagged) flaggedCount++;
      if (!isRevealed && !isFlagged) {
        hidden[i] = 1;
        hiddenCount++;
      }
    }

    const minesRemaining = (board.numBombs || 0) - flaggedCount;
    const ch5 = minesRemaining / (hiddenCount > 0 ? hiddenCount : 1);
    const ch6 = revealedCount / N;

    for (let i = 0; i < N; i++) {
      const b = 1n << BigInt(i);
      const isRevealed = (revealed & b) !== 0n;
      const isFlagged = (flagged & b) !== 0n;
      const count = isRevealed ? board.adj[i] : 0;

      out[0 * N + i] = hidden[i];
      out[1 * N + i] = isRevealed ? 1 : 0;
      out[2 * N + i] = isFlagged ? 1 : 0;
      out[3 * N + i] = count / 8;
      out[4 * N + i] = isRevealed && count === 0 ? 1 : 0;
      out[5 * N + i] = ch5;
      out[6 * N + i] = ch6;
      out[7 * N + i] = 1;
    }

    return out;
  }

  const api = { H, W, C, N, encode };
  global.MinesFeatures = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
