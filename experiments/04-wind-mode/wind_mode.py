"""Wind mode: music that can still be followed on a motorbike at speed.

Three steps, each simple enough for the phone's render loop (no look-ahead, no allocation):
  1. tone: a high-pass at 90 Hz (wind hides it, helmet speakers waste power on it) and a broad +4 dB
     around 2.5 kHz, where words are told apart;
  2. level: 3:1 towards -18 dB, quick to turn down (10 ms) and slow to turn up (400 ms), at most
     +12 dB; near-silence is left alone;
  3. the phone's own limiter (Renderer.kt `limit`).
`wind` is a stand-in for helmet noise, not a recording: falling 9 dB an octave above 80 Hz, with
gusts.
"""

from __future__ import annotations

import numpy as np
import pyloudnorm
from scipy.signal import butter, lfilter, sosfilt

SR = 44100
BLOCK = 64
TARGET_DB, RATIO = -18.0, 3.0
MAX_UP, MAX_DOWN = 12.0, -9.0
GATE_DB = (-60.0, -50.0)  # below: untouched; above: full effect
ATTACK_S, RELEASE_S = 0.010, 0.400
KNEE = 0.9


def _peak(hz: float, gain_db: float, q: float) -> tuple:
    """RBJ peaking filter."""
    a, w = 10 ** (gain_db / 40), 2 * np.pi * hz / SR
    alpha, cos = np.sin(w) / (2 * q), np.cos(w)
    b = np.array([1 + alpha * a, -2 * cos, 1 - alpha * a])
    c = np.array([1 + alpha / a, -2 * cos, 1 - alpha / a])
    return b / c[0], c / c[0]


def limit(y: np.ndarray) -> np.ndarray:
    """Renderer.kt `limit`: untouched below 0.9, then a tanh knee that never passes 1."""
    a = np.abs(y)
    over = KNEE + (1 - KNEE) * np.tanh((a - KNEE) / (1 - KNEE))
    return np.where(a <= KNEE, y, np.sign(y) * over).astype(np.float32)


def _gain(y: np.ndarray) -> np.ndarray:
    """The gain for every sample, from the blocks already heard."""
    n = y.shape[1]
    blocks = -(-n // BLOCK)
    padded = np.pad(np.mean(y.astype(np.float64) ** 2, axis=0), (0, blocks * BLOCK - n))
    power = padded.reshape(blocks, BLOCK).mean(axis=1)
    up, down = (np.exp(-BLOCK / SR / s) for s in (ATTACK_S, RELEASE_S))
    knots = np.zeros(blocks + 1)
    level = 0.0
    for i, p in enumerate(power):
        level = p + (up if p > level else down) * (level - p)
        db = 10 * np.log10(level + 1e-12)
        g = np.clip((TARGET_DB - db) * (1 - 1 / RATIO), MAX_DOWN, MAX_UP)
        knots[i + 1] = g * np.clip((db - GATE_DB[0]) / (GATE_DB[1] - GATE_DB[0]), 0, 1)
    # block i plays while the gain moves from the one before it to the one block i - 1 asked for
    late = np.concatenate([[0.0], knots[:-1]])
    return 10 ** (np.interp(np.arange(n) / BLOCK, np.arange(blocks + 1), late) / 20)


def wind_mode(y: np.ndarray) -> np.ndarray:
    """Tone and level for stereo audio (2, n); `match` then sets the loudness and limits it."""
    toned = sosfilt(butter(2, 90, "high", fs=SR, output="sos"), y, axis=1)
    toned = lfilter(*_peak(2500, 4, 0.7), toned, axis=1)
    return (toned * _gain(toned)).astype(np.float32)


def lufs(y: np.ndarray) -> float:
    return pyloudnorm.Meter(SR).integrated_loudness(y.T.astype(np.float64))


def match(y: np.ndarray, want: float) -> np.ndarray:
    """`y` at `want` LUFS after the limiter."""
    gain = want - lufs(y)
    for _ in range(6):
        out = limit(y * 10 ** (gain / 20))
        gain += want - lufs(out)
    return limit(y * 10 ** (gain / 20))


def wind(seconds: float, seed: int = 0) -> np.ndarray:
    """Made-up helmet noise at -20 LUFS: a loop, so its two ends join."""
    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    hz = np.fft.rfftfreq(n, 1 / SR)
    shape = np.where(hz < 80, (hz / 80) ** 0.5, (80 / np.maximum(hz, 80)) ** 1.5)
    slow = np.fft.irfft(
        np.where((hz > 0) & (hz < 0.6), 1, 0) * np.exp(2j * np.pi * rng.random(hz.size)), n
    )
    gust = 10 ** (4 * slow / (np.abs(slow).max() + 1e-12) / 20)
    sides = rng.standard_normal((2, n))
    shared = rng.standard_normal(n)
    y = np.stack(
        [np.fft.irfft(np.fft.rfft(0.6 * s + 0.8 * shared) * shape, n) * gust for s in sides]
    )
    return (y * 10 ** ((-20 - lufs(y)) / 20)).astype(np.float32)
