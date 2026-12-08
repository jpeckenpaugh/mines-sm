#!/usr/bin/env node
//
// Render the Livive banner used at the top of README.md.
//
// Usage: npm run banner   (requires Playwright + Chromium, as for `npm run smoke`)
// Output: docs/assets/livive-banner.png (1600x400 @2x)

import { chromium } from "playwright";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "docs/assets/livive-banner.png");

const CATEGORIES = [
  ["Games", "#f59e0b"],
  ["AI/ML", "#06b6d4"],
  ["Vision", "#a855f7"],
  ["Dev Tools", "#10b981"],
  ["Language", "#f43f5e"],
  ["Education", "#eab308"],
  ["Web Apps", "#6366f1"],
];

const html = `<!doctype html>
<html><head><meta charset="utf-8"><style>
  * { box-sizing: border-box; margin: 0; }
  html, body { width: 1600px; height: 400px; overflow: hidden; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, Helvetica, Arial, sans-serif;
    color: #f8fafc;
    background: #08090c;
  }
  .banner { position: relative; width: 1600px; height: 400px; overflow: hidden; }
  .glow { position: absolute; inset: -40%; filter: blur(10px); opacity: 0.9; }
  .g1 {
    background: radial-gradient(38% 60% at 18% 40%, rgba(99,102,241,0.55), transparent 70%);
  }
  .g2 {
    background: radial-gradient(34% 55% at 62% 28%, rgba(6,182,212,0.38), transparent 72%);
  }
  .g3 {
    background: radial-gradient(30% 50% at 92% 78%, rgba(245,158,11,0.28), transparent 72%);
  }
  .grid {
    position: absolute; inset: 0; opacity: 0.16;
    background-image:
      linear-gradient(rgba(255,255,255,0.12) 1px, transparent 1px),
      linear-gradient(90deg, rgba(255,255,255,0.12) 1px, transparent 1px);
    background-size: 40px 40px;
    mask-image: radial-gradient(80% 90% at 30% 40%, #000 35%, transparent 100%);
  }
  .content {
    position: relative; height: 100%; padding: 54px 64px;
    display: flex; align-items: center; justify-content: space-between; gap: 40px;
  }
  .left { max-width: 900px; }
  .brand { display: flex; align-items: center; gap: 22px; }
  .mark {
    width: 92px; height: 92px; border-radius: 22px;
    display: grid; place-items: center;
    font-weight: 800; font-size: 34px; letter-spacing: -0.04em;
    color: #fff;
    background: linear-gradient(145deg, #6366f1, #06b6d4 55%, #10b981);
    box-shadow: 0 18px 50px rgba(99,102,241,0.35), inset 0 1px 0 rgba(255,255,255,0.35);
  }
  .eyebrow {
    font-size: 15px; letter-spacing: 0.32em; font-weight: 700;
    color: #8492a6; text-transform: uppercase;
  }
  .word {
    font-size: 86px; line-height: 0.95; font-weight: 800; letter-spacing: -0.035em;
    background: linear-gradient(92deg, #ffffff 5%, #c7d2fe 45%, #67e8f9 75%, #fcd34d 100%);
    -webkit-background-clip: text; background-clip: text; color: transparent;
  }
  .tag {
    margin-top: 22px; font-size: 22px; line-height: 1.45; color: #cbd5e1; max-width: 760px;
  }
  .right { display: flex; flex-direction: column; align-items: flex-end; gap: 26px; }
  .chips { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 10px; max-width: 470px; }
  .chip {
    font-size: 15px; font-weight: 600; padding: 7px 13px; border-radius: 999px;
    color: var(--c); background: color-mix(in srgb, var(--c) 14%, transparent);
    border: 1px solid color-mix(in srgb, var(--c) 38%, transparent);
  }
  .url {
    font-size: 26px; font-weight: 700; color: #e2e8f0; letter-spacing: -0.01em;
  }
  .url span { color: #67e8f9; margin-left: 6px; }
  .rule {
    position: absolute; left: 64px; right: 64px; bottom: 0; height: 3px;
    background: linear-gradient(90deg, #6366f1, #06b6d4, #10b981, #f59e0b);
    opacity: 0.85;
  }
</style></head>
<body>
  <div class="banner">
    <div class="glow g1"></div><div class="glow g2"></div><div class="glow g3"></div>
    <div class="grid"></div>
    <div class="content">
      <div class="left">
        <div class="brand">
          <div class="mark">LV</div>
          <div>
            <div class="eyebrow">Interactive portfolio</div>
            <div class="word">LIVIVE</div>
          </div>
        </div>
        <div class="tag">Projects to stream — games, AI/ML, computer vision, language tools, and dev experiments.</div>
      </div>
      <div class="right">
        <div class="chips">
          ${CATEGORIES.map(([name, color]) => `<span class="chip" style="--c:${color}">${name}</span>`).join("\n          ")}
        </div>
        <div class="url">livive.net <span>↗</span></div>
      </div>
    </div>
    <div class="rule"></div>
  </div>
</body></html>`;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1600, height: 400 }, deviceScaleFactor: 2 });
const page = await context.newPage();
await page.setContent(html, { waitUntil: "load" });
await page.screenshot({ path: OUT, type: "png" });
await browser.close();

console.log(`wrote ${path.relative(ROOT, OUT)}`);
