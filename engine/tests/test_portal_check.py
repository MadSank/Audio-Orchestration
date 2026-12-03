from saics.portal_check import _owner_says, is_suspect, tier


def test_tiers():
    assert tier({"beat_phase_ms": 20.0, "loudness_step_db": 0.3}) == "ok"
    assert tier({"beat_phase_ms": 120.0, "loudness_step_db": 0.3}) == "suspect"
    assert tier({"beat_phase_ms": 20.0, "loudness_step_db": -1.5}) == "suspect"
    assert tier({"beat_phase_ms": 160.0, "loudness_step_db": 0.0}) == "strong"
    assert tier({"beat_phase_ms": 0.0, "loudness_step_db": -2.5}) == "strong"
    assert is_suspect({"beat_phase_ms": 101.0, "loudness_step_db": 1.2}) == [
        "beat_drift",
        "level_step",
    ]


def test_owner_verdict_matches_within_a_second():
    marks = {("a.mp3", "b.mp3"): [(34.96, 35.0, "ban")]}
    assert _owner_says(marks, "a.mp3", 35.3, "b.mp3", 34.8) == "ban"
    assert _owner_says(marks, "a.mp3", 40.0, "b.mp3", 35.0) == ""
    assert _owner_says(marks, "b.mp3", 35.0, "a.mp3", 35.0) == ""
