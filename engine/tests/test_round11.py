"""Round 11: jumps the owner can't tell happened, from songs never rated before."""

from saics import round11 as R


def J(bar, score, kind="repeat"):
    return {"from_bar": bar, "score": score, "kind": kind}


def test_a_songs_best_jump_that_the_player_would_take():
    assert R.pick([J(8, 0.7), J(40, 0.9), J(60, 0.95, "ending"), J(70, 0.1)])["from_bar"] == 40
    assert R.pick([J(60, 0.95, "ending")]) is None


def test_only_songs_no_round_has_had():
    tracks = [{"file": "a", "class": "music"}, {"file": "b", "class": "music"},
              {"file": "c", "class": "sfx"}]  # fmt: skip
    assert [t["file"] for t in R.fresh(tracks, {"a"})] == ["b"]


def test_unnoticed_jumps_first_then_the_score_and_never_a_noticed_one():
    scores = {
        "a": {"score": 99, "doubled_beat": False, "noticed": True},
        "b": {"score": 92, "doubled_beat": False, "noticed": False},
        "c": {"score": 96, "doubled_beat": False, "noticed": False},
        "d": {"score": 97, "doubled_beat": True, "noticed": False},
        "e": {"score": 70, "doubled_beat": False, "noticed": False},
        "old": {"score": 99, "doubled_beat": False, "noticed": False},
    }
    assert R.unnoticed(scores, {"a", "b", "c", "d", "e"}, 10) == ["c", "b"]
    assert R.unnoticed(scores, {"a", "b", "c", "d", "e"}, 1) == ["c"]


def test_the_check_clips_hold_all_the_misses_and_as_many_fives():
    rated = {f"x{i}": 5 for i in range(20)} | {"y": 4, "z": 2}
    got = R.check_clips(rated)
    assert {"y", "z"} <= set(got) and len(got) == 4
