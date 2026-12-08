// On-device ONNX policy wrapper for the 8x8 checkpoints in models/.
//
// Adapted from the mines-livive.net player. The runtime is pinned and forced to
// a single thread so it works on static hosts (GitHub Pages) without
// SharedArrayBuffer or COOP/COEP headers.
//
// Contract:
//   const policy = await MinesPolicy.loadPolicy("m2");
//   const { cell, confidence, distribution } = await policy.act(features, mask);
//
// `features` is the 512-float output of MinesFeatures.encode(board); `mask` is
// the 64-float action mask from Minesweeper.actionMask(board). Ties are broken
// by the lowest cell index, so (seed, checkpoint) is deterministic.

(function (global) {
  "use strict";

  const ORT_VERSION = "1.19.2";
  const ORT_BASE_URL = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ORT_VERSION}/dist/`;
  const ORT_MODULE_URL = `${ORT_BASE_URL}ort.wasm.min.mjs`;

  let ortPromise = null;

  async function getOrt() {
    if (!ortPromise) {
      ortPromise = import(/* @vite-ignore */ ORT_MODULE_URL).then((ort) => {
        ort.env.wasm.numThreads = 1;
        ort.env.wasm.proxy = false;
        ort.env.wasm.wasmPaths = ORT_BASE_URL;
        return ort;
      });
    }
    return ortPromise;
  }

  const sessions = new Map();

  function modelUrl(id) {
    if (typeof id === "string" && /\.onnx$/i.test(id)) return id;
    return `models/policy-${id}.onnx`;
  }

  async function getSession(ort, id) {
    const url = modelUrl(id);
    if (sessions.has(url)) return sessions.get(url);
    const pending = (async () => {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`failed to fetch ${url}: ${res.status}`);
      const buffer = await res.arrayBuffer();
      return ort.InferenceSession.create(buffer, {
        executionProviders: ["wasm"],
        graphOptimizationLevel: "all",
        intraOpNumThreads: 1,
        interOpNumThreads: 1,
      });
    })();
    sessions.set(url, pending);
    return pending;
  }

  /** Softmax over legal cells only; zero probability on illegal cells. */
  function maskedSoftmax(logits, mask) {
    const n = logits.length;
    const dist = new Float32Array(n);
    let maxLogit = -Infinity;
    let anyLegal = false;

    for (let i = 0; i < n; i++) {
      if (mask && !mask[i]) continue;
      anyLegal = true;
      if (logits[i] > maxLogit) maxLogit = logits[i];
    }

    if (!anyLegal) {
      for (let i = 0; i < n; i++) {
        if (logits[i] > maxLogit) maxLogit = logits[i];
      }
      let sum = 0;
      for (let i = 0; i < n; i++) {
        const e = Math.exp(logits[i] - maxLogit);
        dist[i] = e;
        sum += e;
      }
      for (let i = 0; i < n; i++) dist[i] /= sum;
      return dist;
    }

    let sum = 0;
    for (let i = 0; i < n; i++) {
      if (mask && !mask[i]) continue;
      const e = Math.exp(logits[i] - maxLogit);
      dist[i] = e;
      sum += e;
    }
    for (let i = 0; i < n; i++) dist[i] /= sum;
    return dist;
  }

  /** Deterministic argmax with a lowest-index tie break. */
  function argmax(dist, mask) {
    let best = -1;
    let bestP = -Infinity;
    for (let i = 0; i < dist.length; i++) {
      if (mask && !mask[i]) continue;
      if (dist[i] > bestP) {
        bestP = dist[i];
        best = i;
      }
    }
    if (best < 0) {
      for (let i = 0; i < dist.length; i++) {
        if (dist[i] > bestP) {
          bestP = dist[i];
          best = i;
        }
      }
    }
    return best < 0 ? 0 : best;
  }

  async function loadPolicy(id) {
    const ort = await getOrt();
    const session = await getSession(ort, id);
    return {
      id,
      async act(features, mask) {
        const tensor = new ort.Tensor("float32", features, [1, 8, 8, 8]);
        const out = await session.run({ input: tensor });
        const first = Object.keys(out)[0];
        const logits = out.logits ? out.logits.data : out[first].data;
        const distribution = maskedSoftmax(logits, mask);
        const cell = argmax(distribution, mask);
        return { cell, confidence: distribution[cell], distribution };
      },
    };
  }

  const api = { ORT_VERSION, loadPolicy, maskedSoftmax, argmax };
  global.MinesPolicy = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
