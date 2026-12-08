#!/usr/bin/env node
//
// Headless smoke test for the browser harness + ONNX playback.
//
// Serves the repository, drives Chromium, and checks that:
//   * all 9 checkpoints appear in the model picker
//   * Step runs real ONNX inference (requires network for the pinned ORT CDN)
//   * Play/Pause advances the board and the heatmap renders
//   * no page or console errors occur
//
// Usage: npm ci && npx playwright install chromium && npm run smoke

import { chromium } from "playwright";
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PORT = Number(process.env.SMOKE_PORT || 8123);
const URL = `http://127.0.0.1:${PORT}/`;

function startServer() {
  const server = spawn("python3", ["-m", "http.server", String(PORT), "--bind", "127.0.0.1"], {
    cwd: path.join(ROOT, "web"),
    stdio: "ignore",
  });
  return server;
}

async function waitForServer() {
  for (let i = 0; i < 50; i++) {
    try {
      const res = await fetch(URL);
      if (res.ok) return;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error("local server did not start");
}

async function main() {
  const server = startServer();
  const errors = [];
  let browser;
  try {
    await waitForServer();
    browser = await chromium.launch();
    const page = await browser.newPage();
    page.on("pageerror", (err) => errors.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error" && !msg.text().includes("favicon")) {
        errors.push(`console: ${msg.text()}`);
      }
    });

    await page.goto(URL, { waitUntil: "load" });

    await page.waitForFunction(
      () => document.querySelectorAll("#ai-model option").length === 9,
      null,
      { timeout: 10_000 },
    );
    console.log("ok   manifest loaded, 9 checkpoints");

    const families = await page.$$eval("#ai-model optgroup", (nodes) =>
      nodes.map((n) => n.label),
    );
    if (families.length !== 4) throw new Error(`expected 4 families, got ${families.join(", ")}`);
    console.log(`ok   families: ${families.join(" | ")}`);

    // M8 is the smallest checkpoint, so this is the quickest real inference.
    await page.selectOption("#ai-model", "m8");
    await page.click("#ai-step");
    await page.waitForFunction(
      () => /m8 reveal /.test(document.querySelector("#log").textContent),
      null,
      { timeout: 120_000 },
    );
    console.log("ok   m8 produced a move via ONNX Runtime");

    const picked = await page.$$eval(".cell.ai-pick", (n) => n.length);
    if (picked !== 1) throw new Error(`expected 1 highlighted cell, got ${picked}`);
    console.log("ok   chosen cell highlighted");

    await page.selectOption("#ai-model", "m2");
    await page.click("#ai-play");
    await page.waitForFunction(
      () => Number(document.querySelector("#moves").textContent) >= 2,
      null,
      { timeout: 120_000 },
    );
    await page.click("#ai-play");
    const moves = Number(await page.textContent("#moves"));
    await page.waitForTimeout(600);
    const movesAfter = Number(await page.textContent("#moves"));
    if (movesAfter !== moves) throw new Error("pause did not stop playback");
    console.log(`ok   m2 played ${moves} moves, paused cleanly`);

    const heat = await page.$$eval(".cell", (cells) =>
      cells.filter((c) => c.style.boxShadow).length,
    );
    if (heat === 0) throw new Error("confidence heatmap did not render");
    console.log(`ok   heatmap on ${heat} hidden cells`);

    const details = await page.textContent("#ai-details");
    for (const needle of ["m2", "Solver imitation", "Training", "Reported eval"]) {
      if (!details.includes(needle)) throw new Error(`details missing "${needle}"`);
    }
    console.log("ok   model details show family/training/eval");

    if (errors.length) throw new Error(`page errors:\n${errors.join("\n")}`);
    console.log("\nUI smoke test passed");
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error(`\nUI smoke test failed: ${err.message}`);
  process.exit(1);
});
