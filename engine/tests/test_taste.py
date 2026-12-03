import math
from types import SimpleNamespace

import numpy as np

from saics.taste import LIBRARY_FEATURES, camelot_distance, cv_scores, features


def test_camelot_distance():
    assert camelot_distance("8A", "8A") == 0
    assert camelot_distance("8A", "9A") == 1
    assert camelot_distance("12A", "1A") == 1
    assert camelot_distance("8A", "8B") == 1
    assert math.isnan(camelot_distance("?", "8A"))


def test_features():
    a, b = SimpleNamespace(bpm=120.0, camelot="8A"), SimpleNamespace(bpm=100.0, camelot="9B")
    f = features({"beat_phase_ms": -40, "loudness_step_db": 2.0, "flux_spike": 1.0},
                 "verse → chorus", a, b, 0.8, -1.5)  # fmt: skip
    assert f["beat_phase"] == 40 and f["level_step"] == 2.0 and f["flux"] == 0.0
    assert f["tempo_diff"] == 20.0 and f["key_dist"] == 2.0 and f["trim"] == 1.5
    assert f["from_verse"] == 1 and f["to_chorus"] == 1 and f["same_kind"] == 0
    assert math.isnan(features({}, "x", None, None, None, 0)["tempo_diff"])


def test_cv_learns_a_planted_rule():
    rng = np.random.default_rng(0)
    rows = []
    for i in range(120):
        bp = float(rng.uniform(0, 150))
        x = {n: float(rng.normal()) for n in LIBRARY_FEATURES}
        x["beat_phase"] = bp
        rows.append({"rating": 5 if bp < 50 else 2, "group": f"g{i // 2}", "x": x})
    pred = cv_scores(rows, LIBRARY_FEATURES, "boost", seeds=1)
    y = np.array([r["rating"] for r in rows])
    assert pred[y == 5].mean() > pred[y == 2].mean() + 1.5
