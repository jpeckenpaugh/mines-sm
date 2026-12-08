#!/usr/bin/env bash
#
# Regenerate the README gameplay GIF from the recorded harness demo.
#
# Source: docs/assets/demos/latest/demo.webm (npm run showcase)
# Output: docs/assets/demos/latest/demo.gif (~6s highlight, <2 MB)
#
# Requires ffmpeg. The segment covers the winning line, observation/mask,
# losing line, and conformance checks; the first ~3s of the recording are the
# harness settling and are skipped.
#
set -euo pipefail
cd "$(dirname "$0")/.."

IN="docs/assets/demos/latest/demo.webm"
OUT="docs/assets/demos/latest/demo.gif"

ffmpeg -hide_banner -loglevel error \
    -ss 3.2 -t 6.2 -i "$IN" \
    -vf "fps=10,scale=900:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=128:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4" \
    -loop 0 "$OUT" -y

ls -lh "$OUT"
