#!/usr/bin/env python3
"""Inspect and smoke-check the checked-in ONNX policy fixture.

The fixture is `web/models/policy-m2.onnx`, a convolutional behaviour-
cloning policy from the mines-livive-net player. This script has two jobs:

1. Report the graph contract (opset, input/output names and shapes) using the
   `onnx` library.
2. Run one inference with onnxruntime on the all-zero feature tensor and print
   the masked-free argmax, proving the pinned runtime can load the file.

Run (Python pinned to 3.12 via .python-version / uv.lock):

    uv run tools/fixture_report.py
    uv run tools/fixture_report.py --model web/models/policy-m2.onnx

Exits non-zero if the input is not [1, 8, 8, 8] float32 or the output is not
[1, 64] float32.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort

ROOT = Path(__file__).resolve().parent.parent.parent
DEFAULT_MODEL = ROOT / "web" / "models" / "policy-m2.onnx"


def describe(model_path: Path) -> None:
    model = onnx.load(model_path)
    opset = {o.domain or "ai.onnx": o.version for o in model.opset_import}
    inputs = [
        (i.name, [d.dim_value or d.dim_param for d in i.type.tensor_type.shape.dim])
        for i in model.graph.input
    ]
    outputs = [
        (o.name, [d.dim_value or d.dim_param for d in o.type.tensor_type.shape.dim])
        for o in model.graph.output
    ]
    print(f"model:  {model_path}")
    print(f"bytes:  {model_path.stat().st_size:,}")
    print(f"opset:  {opset}")
    print(f"input:  {inputs}")
    print(f"output: {outputs}")
    print(f"nodes:  {len(model.graph.node)} ops -> {sorted({n.op_type for n in model.graph.node})}")


def smoke(model_path: Path) -> None:
    session = ort.InferenceSession(str(model_path), providers=["CPUExecutionProvider"])
    inp = session.get_inputs()[0]
    shape = [d if isinstance(d, int) else 1 for d in inp.shape]
    if shape != [1, 8, 8, 8]:
        raise SystemExit(f"unexpected input shape {inp.shape}, expected [1, 8, 8, 8]")
    if inp.type != "tensor(float)":
        raise SystemExit(f"unexpected input type {inp.type}, expected tensor(float)")

    features = np.zeros((1, 8, 8, 8), dtype=np.float32)
    logits = session.run(None, {inp.name: features})[0]
    if logits.shape != (1, 64):
        raise SystemExit(f"unexpected output shape {logits.shape}, expected (1, 64)")

    flat = logits.reshape(-1)
    print(f"zero-state argmax: cell {int(flat.argmax())} (logit {float(flat.max()):+.4f})")
    print(f"logit range:       [{float(flat.min()):+.4f}, {float(flat.max()):+.4f}]")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--model", type=Path, default=DEFAULT_MODEL)
    args = parser.parse_args()
    describe(args.model)
    smoke(args.model)


if __name__ == "__main__":
    main()
