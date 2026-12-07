"""Experiment 02, step 2: how rough are Fit to length seams?

Reads out/plans.json (from plans.ts), renders each plan exactly as the website's Save as WAV does
(desktop/src/web/export.ts renderPlan: a linear crossfade of 30 ms centred on each seam), and at
every seam measures:
  level step  - dB of the second after minus the second before (as experiment 01);
  timbre step - distance between the mean log-mel spectrum (dB) of the half second before and after.
The baseline is the same two measures at ordinary bar lines inside the same rendered file, away from
seams. Then: does a jump's score predict a rough seam?

Usage (engine venv): python measure.py "<MusicFolder>" [--max-plans 150]
Writes only out/seams.json.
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

SR = 22050
FADE_S = 0.03
LEVEL_S = 1.0
TIMBRE_S = 0.5


def render_plan(y: np.ndarray, segments: list, sr: int, fade_s: float = FADE_S) -> np.ndarray:
    """desktop/src/web/export.ts renderPlan, for one channel (gain 1; the fade-in left out)."""
    lens = [max(0, round((b - a) * sr)) for a, b in segments]
    total = sum(lens)
    H = max(1, round(fade_s * sr / 2))
    out = np.zeros(total, np.float32)
    P = 0
    for k, ((a, _), n) in enumerate(zip(segments, lens)):
        frm = round(a * sr)
        lo = max(0, P - H if k > 0 else P)
        hi = min(total, P + n + H if k < len(segments) - 1 else P + n)
        i = np.arange(lo, hi)
        s = frm + (i - P)
        ok = (s >= 0) & (s < len(y))
        i, s = i[ok], s[ok]
        w = np.ones(len(i), np.float32)
        if k > 0:
            m = i < P + H
            w[m] *= (i[m] - (P - H)) / (2 * H)
        if k < len(segments) - 1:
            m = i >= P + n - H
            w[m] *= (P + n + H - i[m]) / (2 * H)
        out[i] += y[s] * w
        P += n
    return out


def level_steps(y: np.ndarray, at_s: np.ndarray, sr: int) -> np.ndarray:
    cum = np.r_[0.0, np.cumsum(y.astype(np.float64) ** 2)]
    n, w = len(y), int(LEVEL_S * sr)
    at = np.clip((at_s * sr).astype(int), 0, n)

    def lv(a, b):
        return np.maximum(10 * np.log10((cum[b] - cum[a]) / np.maximum(b - a, 1) + 1e-12), -70.0)

    return lv(at, np.minimum(at + w, n)) - lv(np.maximum(at - w, 0), at)


def timbre_steps(y: np.ndarray, at_s: np.ndarray, sr: int) -> np.ndarray:
    import librosa

    hop = 256
    S = librosa.power_to_db(librosa.feature.melspectrogram(y=y, sr=sr, n_fft=2048, hop_length=hop, n_mels=64) + 1e-10)
    f = np.clip((at_s * sr / hop).astype(int), 1, S.shape[1] - 1)
    k = max(1, int(TIMBRE_S * sr / hop))
    out = []
    for c in f:
        a, b = S[:, max(0, c - k) : c], S[:, c : c + k]
        out.append(float(np.sqrt(np.mean((a.mean(axis=1) - b.mean(axis=1)) ** 2))) if a.size and b.size else np.nan)
    return np.array(out)


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("folder", type=Path)
    ap.add_argument("--max-plans", type=int, default=150)
    args = ap.parse_args()
    plans = json.loads((HERE / "out" / "plans.json").read_text("utf-8"))
    rng = np.random.default_rng(0)
    rng.shuffle(plans)
    # One plan per song first, so the sample spreads over the library.
    seen, pick = set(), []
    for p in plans:
        if p["id"] not in seen:
            seen.add(p["id"])
            pick.append(p)
    pick = pick[: args.max_plans]

    seams, bars = [], []
    for n, p in enumerate(pick):
        try:
            y = decode(args.folder / p["file"], sr=SR, mono=True)
        except RuntimeError:
            continue
        r = render_plan(y, p["segments"], SR)
        segs, barT = p["segments"], np.array(p["barT"])
        cut, t = [], 0.0
        for a, b in segs[:-1]:
            t += b - a
            cut.append(t)
        cut = np.array(cut)
        # Ordinary bar lines in the rendered file, at least 2 s from any seam.
        bl, t = [], 0.0
        for a, b in segs:
            for x in barT[(barT > a + 2) & (barT < b - 2)]:
                bl.append(t + x - a)
            t += b - a
        bl = np.array(bl)
        if len(cut):
            ls, ts = level_steps(r, cut, SR), timbre_steps(r, cut, SR)
            for j, (l, tt) in enumerate(zip(ls, ts)):
                jp = p["jumps"][j] if j < len(p["jumps"]) else {"score": None, "kind": "later start"}
                seams.append({"level": float(l), "timbre": float(tt), "score": jp["score"], "kind": jp["kind"]})
        if len(bl):
            for l, tt in zip(level_steps(r, bl, SR), timbre_steps(r, bl, SR)):
                bars.append({"level": float(l), "timbre": float(tt)})
        if n % 25 == 0:
            print(n, "plans", flush=True)

    def summ(rows, key):
        a = np.abs(np.array([r[key] for r in rows if r[key] == r[key]]))
        return {"n": len(a), "median": round(float(np.median(a)), 2), "p90": round(float(np.percentile(a, 90)), 2)}

    def corr(rows, key):
        x = [(r["score"], abs(r[key])) for r in rows if r["score"] is not None and r[key] == r[key]]
        if len(x) < 5:
            return None
        s, v = np.array(x).T
        return round(float(np.corrcoef(s, v)[0, 1]), 3)

    tim_bar = np.percentile(np.abs([b["timbre"] for b in bars if b["timbre"] == b["timbre"]]), 90)
    rough = [s for s in seams if abs(s["level"]) > 2 or s["timbre"] > tim_bar]
    report = {
        "plans": len(pick),
        "seams": {"level": summ(seams, "level"), "timbre": summ(seams, "timbre")},
        "bar_lines": {"level": summ(bars, "level"), "timbre": summ(bars, "timbre")},
        "score_vs_roughness": {"level": corr(seams, "level"), "timbre": corr(seams, "timbre")},
        "rough_seams": {"definition": "level step over 2 dB, or timbre step above the bar lines' 90th percentile",
                        "count": len(rough), "of": len(seams)},
        "by_score": {
            band: {"n": len(rows), "rough": sum(1 for s in rows if s in rough)}
            for band, rows in {
                "0.60-0.75": [s for s in seams if s["score"] is not None and s["score"] < 0.75],
                "0.75-0.90": [s for s in seams if s["score"] is not None and 0.75 <= s["score"] < 0.9],
                "0.90+": [s for s in seams if s["score"] is not None and s["score"] >= 0.9],
            }.items()
        },
    }
    (HERE / "out" / "seams.json").write_text(json.dumps(report, indent=1), "utf-8")
    print(json.dumps(report, indent=1))


if __name__ == "__main__":
    main()
