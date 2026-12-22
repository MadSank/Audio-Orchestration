"""A detour: leave the song for a few bars somewhere it doesn't fit, then come back.

A jump whose music changes behind the voice is a bad jump if you stay. The owner's idea
(2026-12-22): go there for about five seconds and jump back, so the sudden change is the point.
Everything is in whole bars, whatever the meter.
"""

from __future__ import annotations

import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "engine"))
from saics.render import render_segments  # noqa: E402

SR = 44100
VISIT_S = 5.0
SAME_CHORDS = 0.93
MAX_STEP_DB = 2.0  # hard rule 10: a helmet at speed makes level jumps painful
WAYS = ("plain", "resume", "between", "onward")


def background(verdict: dict) -> float | None:
    """How much worse Gemini found the sudden change of background than anything else wrong with a
    jump it rated 3 or lower. None: another fault was worse, or the background wasn't one."""
    worst: dict[str, float] = {}
    for i in verdict["issues"]:
        worst[i["category"]] = max(worst.get(i["category"], 0), i["severity"] or 0)
    change = max(worst.get(c, 0) for c in ("timbre_jump", "energy_drop"))
    other = max(worst.get(c, 0) for c in ("beat_clash", "vocal_cut", "key_clash", "stutter"))
    return change - other if verdict["rating"] <= 3 and change >= 2 and change > other else None


def plan(bars: list, a: float, b: float, way: str) -> dict | None:
    """Leave at the bar nearest `a` for the one nearest `b`. `way` is how the song comes back:
    resume (where it left), onward (as if it had played on underneath), between (the owner's
    0:55 out, 0:58 back) or plain (it doesn't: the ordinary jump). None: no room."""
    t = np.asarray(bars, float)
    i, j = int(np.argmin(abs(t - a))), int(np.argmin(abs(t - b)))
    fits = [n for n in range(2, 9) if j + n < len(t) and i + n < len(t)]
    if not fits:
        return None
    n = min(fits, key=lambda n: (round(abs(t[j + n] - t[j] - VISIT_S), 3), n))
    k = {"resume": 0, "between": max(1, round(0.6 * n)), "onward": n, "plain": None}[way]
    return {
        "leave": float(t[i]),
        "visit": (float(t[j]), float(t[j + n])),
        "back": None if k is None else float(t[i + k]),
        "bars": n,
    }


def level(home: float, away: float) -> float:
    """Gain in dB for the visit, so it is at most MAX_STEP_DB louder or quieter than the song."""
    return float(np.clip(away - home, -MAX_STEP_DB, MAX_STEP_DB) - (away - home))


def render(y: np.ndarray, p: dict, lead: float, tail: float, gain_db: float = 0.0) -> tuple:
    """(clip, seam times). Plain clips last as long as the detours, so length gives nothing away."""
    v0, v1 = p["visit"]
    cuts = [(p["leave"] - lead, p["leave"])]
    cuts += [(v0, v1 + tail)] if p["back"] is None else [(v0, v1), (p["back"], p["back"] + tail)]
    segs = [(round(s * SR), round(e * SR)) for s, e in cuts]
    clip, seams = render_segments(y, segs, SR)
    if gain_db:
        ends = seams + [clip.shape[1]]
        gain = np.zeros(clip.shape[1])
        gain[ends[0] : ends[1]] = gain_db
        ramp = np.ones(round(0.03 * SR)) / round(0.03 * SR)
        clip = clip * 10 ** (np.convolve(gain, ramp, "same") / 20)
    return clip.astype(np.float32), [s / SR for s in seams]


def same_chords(feats: np.ndarray, beats: np.ndarray, downbeats: list) -> tuple | None:
    """(leave, visit, how different it sounds) for the detour whose chords follow what the song
    would have played, beat for beat, while the sound behind them differs most. feats: the engine's
    beat_feats, 12 rows of chroma then 13 of tone colour."""
    t, d = np.asarray(beats, float), np.asarray(downbeats)
    n = max(2, round(VISIT_S / float(np.median(np.diff(t[d])))))
    k = int(np.median(np.diff(d))) * n  # beats in a visit
    d = d[(d + k < len(t)) & (t[d] > 15) & (t[d] < t[-1] - 25)]
    if len(d) < 2 or k > 32:
        return None
    c = feats[:12] / (np.linalg.norm(feats[:12], axis=0) + 1e-9)
    chords = np.stack([c[:, i : i + k].T.ravel() for i in d])
    tone = np.stack([feats[12:25, i : i + k].mean(1) for i in d])
    alike = chords @ chords.T / k
    apart = np.linalg.norm(tone[:, None] - tone[None], axis=2) / np.sqrt(13)
    apart[(alike < SAME_CHORDS) | (abs(t[d][:, None] - t[d][None]) < 15)] = 0
    i, j = np.unravel_index(int(apart.argmax()), apart.shape)
    return float(t[d[i]]), float(t[d[j]]), float(apart[i, j])
