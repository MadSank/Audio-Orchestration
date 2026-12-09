"""The learned jump-point experiment (saics.lab.learned_jumps): data plumbing and a tiny training run."""

import numpy as np
import pytest

from saics.lab import learned_jumps as L


def test_bars_are_resampled_to_fixed_steps_whatever_the_meter():
    frames_t = np.arange(0, 20, 0.1)  # 10 frames a second
    feats = np.stack([frames_t, -frames_t], axis=1)  # (200, 2): the value is the time
    downbeats = [0.0, 2.0, 5.0, 6.0]  # bars of 2, 3 and 1 s (no 4/4 assumed)
    bars = L.bar_slices(feats, frames_t, downbeats, steps=4)
    assert bars.shape == (3, 4, 2)
    assert bars[0, 0, 0] == pytest.approx(0.25, abs=0.06)  # the middle of each step
    assert bars[1, 0, 0] == pytest.approx(2.375, abs=0.06)
    assert bars[1, -1, 0] < 5.0  # each bar stays inside itself


def test_times_map_to_the_bar_they_start():
    downbeats = [1.0, 3.0, 5.0, 7.0]
    assert L.bar_at(downbeats, 3.02) == 1
    assert L.bar_at(downbeats, 4.9) == 2  # nearest downbeat
    assert L.bar_at(downbeats, 0.0) == 0


def test_auc():
    assert L.auc([0.9, 0.8], [0.1, 0.2]) == 1.0
    assert L.auc([0.1], [0.9]) == 0.0
    assert L.auc([0.5], [0.5]) == 0.5


def _song(pattern: str, rng: np.random.Generator, steps=8, dim=6):
    """A song as bars: each letter is a section with its own sound (each song its own sounds),
    slightly noisy each time, plus where the bar sits in its section."""
    looks = {c: rng.normal(size=(steps, dim)) for c in sorted(set(pattern))}
    # bars within a section go 0,1,2,3 so "what comes next" is learnable
    out = []
    for i, c in enumerate(pattern):
        pos = np.full((steps, 1), (i % 4) / 3.0)
        out.append(np.concatenate([looks[c] + 0.05 * rng.normal(size=(steps, dim)), pos], 1))
    return np.stack(out).astype(np.float32)


def test_a_tiny_model_learns_that_a_repeat_lands_well():
    rng = np.random.default_rng(0)
    songs = [_song("AAAABBBBAAAABBBBCCCCAAAABBBB", rng) for _ in range(12)]
    model = L.train(songs, epochs=60, batch=128, k=2, seed=0, device="cpu", log=lambda *_: None)
    s = songs[0]
    # after the first A section (bars 0-3), the next bar is B (bar 4). Landing on the second
    # B section's first bar (12) continues the music; landing in C (bar 20) does not.
    good = L.jump_score(model, s, from_bar=4, to_bar=12, k=2)
    bad = L.jump_score(model, s, from_bar=4, to_bar=20, k=2)
    assert good > bad


def test_a_saved_model_scores_the_same_after_loading(tmp_path):
    rng = np.random.default_rng(1)
    songs = [_song("AAAABBBBAAAABBBB", rng) for _ in range(4)]
    model = L.train(songs, epochs=2, batch=64, k=2, seed=0, device="cpu", log=lambda *_: None)
    L.save_model(model, tmp_path / "m.pt")
    back = L.load_model(tmp_path / "m.pt", device="cpu")
    assert back.k == 2
    a = L.jump_score(model, songs[0], from_bar=4, to_bar=12, k=2)
    assert L.jump_score(back, songs[0], from_bar=4, to_bar=12, k=2) == pytest.approx(a, abs=1e-5)
