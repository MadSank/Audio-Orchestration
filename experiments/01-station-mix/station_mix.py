"""Experiment 01: save a station mix as one file.

Renders N minutes of the Infinite Ride (the whole-library station) with the PC engine's own walk
(saics.mixwalk.walk_path) and renderer (saics.render.render_walk), the way the eval harness does,
then measures every seam between two songs: the loudness of the second before against the second
after. For a baseline it measures the same thing at ordinary downbeats inside songs, so a seam can
be judged against how much music changes at a bar line anyway.

Writes only into experiments/01-station-mix/out/ (git-ignored). Never touches the music folder.

Usage (engine venv):
  engine\\.venv\\Scripts\\python experiments\\01-station-mix\\station_mix.py "<MusicFolder>" --minutes 15 --seeds 11 22 33
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "engine"))

from saics.evaluation import OUT_SR, _bundle_for  # noqa: E402
from saics.mixwalk import load_walk_graph, walk_path  # noqa: E402
from saics.portals import read_graph  # noqa: E402
from saics.render import _bar_times, render_walk, write_audio  # noqa: E402

LEVEL_S = 1.0  # the window either side of a seam, as saics.seams
FLOOR_DB = -70.0


def levels(y: np.ndarray, sr: int, at_s: np.ndarray) -> np.ndarray:
    """(before, after) dB of the mono mix in LEVEL_S windows around each time."""
    m = y.mean(axis=0).astype(np.float64)
    cum = np.r_[0.0, np.cumsum(m**2)]
    n, w = len(m), int(LEVEL_S * sr)
    at = np.clip((at_s * sr).astype(int), 0, n)

    def lv(a, b):
        p = (cum[b] - cum[a]) / np.maximum(b - a, 1)
        return np.maximum(10 * np.log10(p + 1e-12), FLOOR_DB)

    return np.stack([lv(np.maximum(at - w, 0), at), lv(at, np.minimum(at + w, n))], axis=1)


def times(segs: list, bar_times: dict, n_samples: dict) -> tuple[list[float], list[float]]:
    """Seam times (a new song starts) and ordinary downbeat times inside songs, in the output."""
    t, seams, bars, prev = 0.0, [], [], None
    for s in segs:
        if s[0] == "gap":
            t += s[1]
            prev = None
            continue
        tid, a, b = s[0], s[1], s[2]
        bt = bar_times[tid](n_samples[tid])
        if prev is not None and tid != prev:
            seams.append(t)
        for k in range(a + 2, b - 1):  # leave the bars next to a seam out of the baseline
            bars.append(t + bt[k] - bt[a])
        t += bt[b] - bt[a]
        prev = tid
    return seams, bars


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("folder", type=Path)
    ap.add_argument("--minutes", type=float, default=15.0)
    ap.add_argument("--seeds", type=int, nargs="+", default=[11, 22, 33])
    ap.add_argument("--no-audio", action="store_true", help="measure only, don't write the mix")
    args = ap.parse_args()
    out = HERE / "out"
    out.mkdir(exist_ok=True)

    folder = args.folder
    graph = load_walk_graph(folder)
    pg = read_graph(folder)
    starts = sorted(tid for tid, t in pg.tracks.items() if len(t.portals) >= 3)
    report = {"minutes": args.minutes, "walks": []}
    all_seams, all_bars = [], []
    for seed in args.seeds:
        rng = np.random.default_rng(seed)
        start = starts[int(rng.integers(len(starts)))]
        segs, wlog = walk_path(graph, start, args.minutes, seed=seed)
        bundles = {s[0]: _bundle_for(folder, pg.tracks[s[0]].file) for s in segs if s[0] != "gap"}
        tracks = {tid: (folder / pg.tracks[tid].file, b.loudness.gain_db, lambda n, b=b: _bar_times(b, n, OUT_SR)) for tid, b in bundles.items()}
        y = render_walk(segs, tracks, OUT_SR)
        # Sample counts per song for its bar times: decoded length = duration in the bundle.
        n_samples = {tid: int(round(b.track.duration_s * OUT_SR)) for tid, b in bundles.items()}
        seam_t, bar_t = times(segs, {tid: tr[2] for tid, tr in tracks.items()}, n_samples)
        sl, bl = levels(y, OUT_SR, np.array(seam_t)), levels(y, OUT_SR, np.array(bar_t))
        step_s, step_b = sl[:, 1] - sl[:, 0], bl[:, 1] - bl[:, 0]
        all_seams += step_s.tolist()
        all_bars += step_b.tolist()
        kinds = [e["kind"] for e in wlog]
        report["walks"].append({
            "seed": seed,
            "seconds": round(y.shape[1] / OUT_SR, 1),
            "songs": len(bundles),
            "moves": {k: kinds.count(k) for k in sorted(set(kinds))},
            "seam_steps_db": [round(x, 2) for x in step_s],
            "peak": round(float(np.abs(y).max()), 3),
        })
        if not args.no_audio:
            write_audio(out / f"walk-{seed}.mp3", y, OUT_SR)

    def summary(x):
        a = np.abs(np.array(x))
        return {"n": len(a), "median": round(float(np.median(a)), 2), "p90": round(float(np.percentile(a, 90)), 2),
                "over_2db": int((a > 2).sum()), "over_4db": int((a > 4).sum())}

    report["seams"] = summary(all_seams)
    report["bar_lines_inside_songs"] = summary(all_bars)
    (out / "report.json").write_text(json.dumps(report, indent=1), "utf-8")
    print(json.dumps({k: report[k] for k in ("seams", "bar_lines_inside_songs")}, indent=1))
    for w in report["walks"]:
        print(w["seed"], w["seconds"], "s,", w["songs"], "songs,", w["moves"], "peak", w["peak"])


if __name__ == "__main__":
    main()
