#!/bin/sh
# Experiment 02 from the repo root (Git Bash): sh experiments/02-fit-seams/run.sh "<MusicFolder>"
set -e
HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$HERE/../.."
mkdir -p "$HERE/out"
"$ROOT/desktop/node_modules/.bin/esbuild" "$HERE/plans.ts" --bundle --platform=node --format=esm --outfile="$HERE/out/plans.mjs" --log-level=warning
node "$HERE/out/plans.mjs" "$1"
"$ROOT/engine/.venv/Scripts/python.exe" "$HERE/measure.py" "$1" --max-plans "${2:-150}"
