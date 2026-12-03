import json

import numpy as np

from saics import sessions as S


def _row(fa, fb, pair="verse → verse", ta=10.0, tb=20.0, owner=""):
    return {"from_file": fa, "from_s": ta, "to_file": fb, "to_s": tb, "pair": pair, "owner": owner}


def test_pick_session_most_uncertain_with_caps():
    rows = [_row(f"a{i}", f"b{i}", pair=("x" if i < 5 else f"k{i}")) for i in range(20)]
    rows[19]["owner"] = "bad"  # owner already judged it
    spread = np.linspace(0, 1, 20)  # row 19 most uncertain
    mean = np.arange(20) / 10
    heard = [("a18", 10.2, "b18", 19.9)]  # row 18 heard already (within 0.5 s)
    p = S.pick_session(rows, mean, spread, heard, n_rate=3, n_ab=2, per_kind=3)
    assert p["rate"] == [17, 16, 15]
    picked = p["rate"] + [i for pr in p["pairs"] for i in pr]
    assert 18 not in picked and 19 not in picked
    assert sum(rows[i]["pair"] == "x" for i in picked) <= 3
    assert len(p["pairs"]) == 2 and all(abs(mean[a] - mean[b]) < 0.2 for a, b in p["pairs"])


def test_pick_session_per_song_cap():
    rows = [_row("same", f"b{i}") for i in range(5)] + [_row(f"c{i}", f"d{i}") for i in range(5)]
    spread = np.array([1.0] * 5 + [0.5] * 5)
    p = S.pick_session(rows, np.zeros(10), spread, [], n_rate=4, n_ab=0, per_kind=99)
    assert sum(rows[i]["from_file"] == "same" for i in p["rate"]) == 2


def test_repeat_drift_and_weight():
    man = {"clips": [{"id": "r1"}, {"id": "d1", "repeat_of": "r1"},
                     {"id": "p1", "repeat_of": "old", "owner_before": 5}]}  # fmt: skip
    assert S.repeat_drift(man, {}) is None
    assert S.repeat_drift(man, {"r1": 4, "d1": 3}) == 1
    assert S.repeat_drift(man, {"r1": 4, "d1": 3, "p1": 2}) == 3
    assert [S.session_weight(d) for d in (None, 0, 1, 2, 3)] == [1.0, 1.0, 1.0, 0.5, 0.25]


def test_session_order_puts_duplicate_after_original():
    clips = [{"id": f"r{i}", "role": "rate"} for i in range(6)]
    clips += [{"id": "p", "role": "repeat", "source_round": "round3", "repeat_of": "x"},
              {"id": "d", "role": "repeat", "repeat_of": "r2"}]  # fmt: skip
    pairs = [{"id": f"ab{i}"} for i in range(3)]
    order = S.session_order(clips, pairs, np.random.default_rng(0))
    ids = [o["id"] for o in order]
    assert sorted(ids) == sorted([c["id"] for c in clips] + [p["id"] for p in pairs])
    assert ids.index("d") > ids.index("r2")
    assert {o["type"] for o in order if o["id"].startswith("ab")} == {"pair"}


def test_ab_choices_latest_wins(tmp_path):
    (tmp_path / "ab-2026-12-01.json").write_text(json.dumps({"ratings": [
        {"pair_id": "p1", "choice": "a", "rater": "owner"},
        {"pair_id": "p1", "choice": "b", "rater": "owner"},
        {"pair_id": "p2", "choice": "same", "rater": "guest"}]}))  # fmt: skip
    assert S.ab_choices(tmp_path) == {"p1": "b"}
