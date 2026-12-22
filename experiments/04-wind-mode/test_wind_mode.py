"""Known signals with known answers (engine venv: pytest experiments/04-wind-mode)."""

import numpy as np

from wind_mode import SR, lufs, match, wind, wind_mode


def tone(db: float, seconds: float = 4, hz: float = 1000) -> np.ndarray:
    t = np.arange(int(seconds * SR)) / SR
    y = 10 ** (db / 20) * np.sqrt(2) * np.sin(2 * np.pi * hz * t)
    return np.stack([y, y]).astype(np.float32)


def db(y: np.ndarray) -> float:
    return 20 * np.log10(np.sqrt(np.mean(y**2)) + 1e-12)


def test_the_quiet_part_comes_up_towards_the_loud_one():
    y = np.concatenate([tone(-34), tone(-14)], axis=1)
    out = wind_mode(y)
    half = y.shape[1] // 2
    quiet, loud = out[:, SR : half - SR], out[:, half + SR :]
    assert 20 - 1 < db(y[:, half + SR :]) - db(y[:, SR : half - SR]) < 20 + 1
    assert 5 < db(loud) - db(quiet) < 11


def test_silence_and_hiss_are_not_pumped_up():
    assert np.abs(wind_mode(np.zeros((2, SR), np.float32))).max() == 0
    hiss = tone(-70)
    assert db(wind_mode(hiss)) - db(hiss) < 3


def test_the_voice_range_gains_on_the_rumble():
    voice, rumble = tone(-20, hz=2500), tone(-20, hz=50)
    assert db(wind_mode(voice)) - db(wind_mode(rumble)) > 5


def test_left_and_right_keep_their_balance():
    y = tone(-20)
    y[1] *= 0.5
    out = wind_mode(y)
    assert abs(db(out[0]) - db(out[1]) - 6.02) < 0.05


def test_it_only_uses_the_past_so_a_phone_can_do_it_live():
    y = np.concatenate([tone(-30, 2), tone(-10, 2)], axis=1)
    a, b = wind_mode(y), wind_mode(y[:, : 2 * SR])
    n = 2 * SR - 1024
    assert np.allclose(a[:, :n], b[:, :n], atol=1e-6)


def test_match_hits_the_loudness_and_never_goes_over_full_scale():
    rng = np.random.default_rng(1)
    y = (rng.standard_normal((2, 6 * SR)) * 0.05).astype(np.float32)
    for want in (-14, -11):
        out = match(y, want)
        assert abs(lufs(out) - want) < 0.3
        assert np.abs(out).max() <= 1


def test_wind_is_mostly_rumble_and_gusts():
    w = wind(12, seed=3)
    spec = np.abs(np.fft.rfft(w[0])) ** 2
    hz = np.fft.rfftfreq(w.shape[1], 1 / SR)
    assert spec[hz < 500].sum() > 0.8 * spec.sum()
    seconds = [db(w[:, i * SR : (i + 1) * SR]) for i in range(12)]
    assert 2 < max(seconds) - min(seconds) < 15
