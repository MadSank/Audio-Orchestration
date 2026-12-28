"""Is somebody singing? A small network over the picture the beat model already uses (lite.log_mel).

For songs read on the phone or in the browser, which can't separate the voice as the PC does
(vocals.py): portals must not leave or land in the middle of a sung line. Same rules in the phone's
Singing.kt and the website's singing.ts; keep the three in step. Made by tools/train_singing.py.
"""

from __future__ import annotations

from collections.abc import Callable

import numpy as np

HOP = 10  # mel frames (50 a second) per answer: one each 0.2 s
CHUNK = 1000  # mel frames answered for at a time
BORDER = 100  # frames heard on either side of those: more than the network can look, so no seams
SPREAD = 1.5
SING_MAX = 0.1  # a portal's beat before the seam may not be likelier than this to be sung


def singing(spect: np.ndarray, run: Callable[[np.ndarray], np.ndarray]) -> np.ndarray:
    """(T, 128) log mel -> how likely singing is, 0 to 1, for each HOP frames.

    `run` is the network: (t, 128) frames -> t // HOP logits.
    """
    n = len(spect) // HOP * HOP
    if n == 0:
        return np.zeros(0)
    x = ((spect[:n] - spect[:n].mean(0, keepdims=True)) / SPREAD).astype(np.float32)
    out = np.zeros(n // HOP)
    for start in range(0, n, CHUNK):
        a, b = max(0, start - BORDER), min(n, start + CHUNK + BORDER)
        end = min(n, start + CHUNK)
        out[start // HOP : end // HOP] = run(x[a:b])[(start - a) // HOP : (end - a) // HOP]
    return 1 / (1 + np.exp(-out))


def per_beat(p: np.ndarray, beats: np.ndarray) -> np.ndarray:
    """The mean of `p` over each beat (the last one: half a second)."""
    if len(p) == 0 or len(beats) == 0:
        return np.zeros(len(beats))
    step = HOP / 50
    ends = np.r_[beats[1:], beats[-1] + 0.5]
    lo = np.clip(np.floor(beats / step + 0.5).astype(int), 0, len(p) - 1)
    hi = np.maximum(lo + 1, np.minimum(len(p), np.floor(ends / step + 0.5).astype(int)))
    total = np.r_[0, np.cumsum(p)]
    return (total[hi] - total[lo]) / (hi - lo)
