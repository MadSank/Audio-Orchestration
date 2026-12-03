import pytest

from saics.gemini_judge import GeminiError
from saics.round6 import CANDIDATES, metric_pick, parse_pick


def test_candidates_shift_whole_bars_or_nudge():
    assert CANDIDATES["original"] == (0, 0, 0.0)
    for da, db, nudge in CANDIDATES.values():
        assert isinstance(da, int) and isinstance(db, int)  # hard rule 7: downbeats only
        assert nudge == 0.0 or (da, db) == (0, 0)


def test_metric_pick_prefers_beat_phase_then_level():
    def c(bp, ls):
        return {"metrics": {"beat_phase_ms": bp, "loudness_step_db": ls}}

    assert metric_pick({"original": c(40, 0.1), "land_+1": c(12, 3.0)}) == "land_+1"
    assert metric_pick({"original": c(12, 0.5), "land_+1": c(12, 0.2)}) == "land_+1"


def test_parse_pick():
    ids = ["aa", "bb", "cc"]
    r = parse_pick('ok ```{"best": "bb.wav", "ranking": ["bb.wav", "zz", "aa.wav"], '
                   '"ratings": {"aa.wav": 3, "bb.wav": "5", "x": 2}}```', ids)  # fmt: skip
    assert r == {"best": "bb", "ranking": ["bb", "aa"], "ratings": {"aa": 3.0, "bb": 5.0}}
    assert parse_pick('{"best": "nope", "ranking": ["cc.wav"]}', ids)["best"] == "cc"
    with pytest.raises(GeminiError):
        parse_pick('{"ranking": []}', ids)
