#!/usr/bin/env node
//
// Validate the imported ONNX model library and the browser feature encoder.
//
//   * manifest parses and has the expected checkpoint ids/files
//   * every file exists, matches size_bytes, and matches its sha256
//   * input [1,8,8,8] / output [1,64] contract is intact
//   * featurize.js reproduces the Rust encoder goldens within 1e-6
//
// Usage: node scripts/check-models.js
//
// Both engine.js and featurize.js populate globals when imported for effect.

"use strict";

import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import "../web/engine.js";
import "../web/featurize.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const WEB = path.join(ROOT, "web");
const manifest = JSON.parse(
  fs.readFileSync(path.join(WEB, "models/manifest.json"), "utf8"),
);
const goldens = JSON.parse(
  fs.readFileSync(path.join(WEB, "models/feature-goldens.json"), "utf8"),
);

let failed = 0;

function check(name, fn) {
  try {
    const detail = fn();
    console.log(`ok   ${name}${detail ? ` (${detail})` : ""}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL ${name} — ${err.message}`);
  }
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

check("manifest schema and board contract", () => {
  assert(manifest.schema >= 2, "missing schema >= 2");
  assert(manifest.input.shape.join(",") === "1,8,8,8", "input shape");
  assert(manifest.output.shape.join(",") === "1,64", "output shape");
  assert(Array.isArray(manifest.checkpoints), "checkpoints array");
  assert(manifest.checkpoints.length === 9, `expected 9 checkpoints, got ${manifest.checkpoints.length}`);
  return "9 checkpoints";
});

const expectedIds = manifest.checkpoints.map((c) => c.id).sort();
check("checkpoint ids are m0..m8", () => {
  const wanted = ["m0", "m1", "m2", "m3", "m4", "m5", "m6", "m7", "m8"];
  assert(expectedIds.join(",") === wanted.join(","), `got ${expectedIds.join(",")}`);
  return wanted.join(" ");
});

for (const ckpt of manifest.checkpoints) {
  check(`file ${ckpt.file}`, () => {
    const file = path.join(WEB, ckpt.file);
    assert(fs.existsSync(file), "missing");
    const bytes = fs.readFileSync(file);
    assert(bytes.length === ckpt.size_bytes, `size ${bytes.length} != ${ckpt.size_bytes}`);
    const sha = crypto.createHash("sha256").update(bytes).digest("hex");
    assert(sha === ckpt.sha256, `sha256 ${sha} != ${ckpt.sha256}`);
    for (const key of ["family", "method", "architecture", "training", "eval"]) {
      assert(ckpt[key], `missing ${key}`);
    }
    return `${ckpt.size_bytes} bytes, ${ckpt.family}`;
  });
}

check("encoder reproduces Rust goldens", () => {
  const M = globalThis.Minesweeper;
  const F = globalThis.MinesFeatures;
  assert(M && F, "engine or featurize globals missing");
  assert(goldens.boards.length > 0, "no golden boards");

  let compared = 0;
  for (const golden of goldens.boards) {
    const board = M.fromSeed(golden.seed, goldens.bombs, goldens.max_strikes);
    for (const [action, cell] of goldens.line) handle(M, board, action, cell);
    const features = F.encode(board);
    assert(features.length === 512, `length ${features.length}`);
    assert(golden.features.length === 512, "golden length");
    for (let i = 0; i < 512; i++) {
      const delta = Math.abs(features[i] - golden.features[i]);
      assert(delta <= 1e-6, `seed ${golden.seed} index ${i}: ${features[i]} vs ${golden.features[i]}`);
      compared += 1;
    }
  }
  return `${goldens.boards.length} boards, ${compared} values`;
});

// `goldens.line` arrives as arrays once JSON-parsed; interpret the two actions.
function handle(M, board, action, cell) {
  const type = Array.isArray(action) ? action[0] : action;
  const index = Array.isArray(action) ? action[1] : cell;
  if (type === "reveal" || type === "flag") M.step(board, type, index);
}

if (failed > 0) {
  console.error(`\n${failed} model check(s) failed`);
  process.exit(1);
}
console.log("\nall model checks passed");
