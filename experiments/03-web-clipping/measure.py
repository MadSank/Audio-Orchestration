"""Experiment 03: does the website clip?

The website turns each song to -14 LUFS with its bundle's gain_db, capped at -30..+10 dB
(desktop/src/audio/player.ts dbToGain), and sends it straight to the output: there is no limiter.
The phone has one (Renderer.kt limit: a tanh knee from 0.9). This measures, per song, the peak
after the website's gain and how much of the song is over full scale, then what the phone's limiter
would do to those samples.

Usage (engine venv): python measure.py "<MusicFolder>" [--max-songs 150]
Reads the folder; writes only out/clipping.json (no song names).
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "engine"))
from saics.io import decode  # noqa: E402

SR = 44100
MAX_BOOST_DB = 10.0  # desktop/src/audio/player.ts and Engine.kt
KNEE = 0.9  # Renderer.kt


def phone_limit(x: np.ndarray) -> np.ndarray:
    a = np.abs(x)
    y = np.where(a <= KNEE, a, KNEE + (1 - KNEE) * np.tanh((a - KNEE) / (1 - KNEE)))
    return np.sign(x) * y


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("folder", type=Path)
    ap.add_argument("--max-songs", type=int, default=150)
    args = ap.parse_args()
    out = HERE / "out"
    out.mkdir(exist_ok=True)
    lib = json.loads((args.folder / ".saics" / "library.json").read_text("utf-8"))
    tracks = [t for t in lib["tracks"] if (args.folder / ".saics" / "tracks" / f"{t['id']}.json").exists()]
    rng = np.random.default_rng(0)
    rng.shuffle(tracks)
    rows = []
    for t in tracks[: args.max_songs]:
        b = json.loads((args.folder / ".saics" / "tracks" / f"{t['id']}.json").read_text("utf-8"))
        db = (b.get("loudness") or {}).get("gain_db", 0.0)
        g = 10 ** (max(-30.0, min(MAX_BOOST_DB, db)) / 20)
        try:
            y = decode(args.folder / t["file"], sr=SR, mono=False)
        except RuntimeError:
            continue
        y = np.atleast_2d(y) * g
        a = np.abs(y).max(axis=0)
        over = a > 1.0
        rows.append({
            "gain_db": round(db, 2),
            "peak": round(float(a.max()), 3),
            "over_full_scale_pct": round(100 * float(over.mean()), 4),
            "clip_runs": int(np.count_nonzero(np.diff(over.astype(np.int8)) == 1)),
            "after_phone_limiter_peak": round(float(np.abs(phone_limit(y)).max()), 3),
        })
        print(len(rows), flush=True)

    peaks = np.array([r["peak"] for r in rows])
    pct = np.array([r["over_full_scale_pct"] for r in rows])
    boosted = np.array([r["gain_db"] > 0 for r in rows])
    report = {
        "songs": len(rows),
        "peak_over_1": int((peaks > 1).sum()),
        "peak_over_1dB": int((peaks > 10 ** (1 / 20)).sum()),
        "peak_over_3dB": int((peaks > 10 ** (3 / 20)).sum()),
        "boosted_songs": int(boosted.sum()),
        "boosted_and_clipping": int((boosted & (peaks > 1)).sum()),
        "cut_songs_clipping": int((~boosted & (peaks > 1)).sum()),
        "median_peak": round(float(np.median(peaks)), 3),
        "max_peak": round(float(peaks.max()), 3),
        "songs_over_0_1pct_of_samples": int((pct > 0.1).sum()),
        "max_pct_over": round(float(pct.max()), 3),
        "rows": sorted(rows, key=lambda r: -r["peak"]),
    }
    (out / "clipping.json").write_text(json.dumps(report, indent=1), "utf-8")
    print(json.dumps({k: v for k, v in report.items() if k != "rows"}, indent=1))
    print("worst 8:", json.dumps(report["rows"][:8]))


if __name__ == "__main__":
    main()
