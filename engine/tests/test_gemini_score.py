"""Gemini's 0-100 jump score: the reply parser, the anchor/test split and the report's numbers."""

import json

import pytest

from saics import gemini_score as S


def test_parse_scores_reads_0_to_100_and_drops_the_rest():
    reply = (
        "```json\n"
        + json.dumps(
            {
                "clips": {
                    "aaa.wav": {"score": 93, "doubled_beat": False, "issues": []},
                    "bbb.wav": {
                        "score": "41.5",
                        "doubled_beat": True,
                        "issues": [
                            {
                                "category": "stutter",
                                "t": 15.1,
                                "severity": 2,
                                "detail": "double hit",
                            }
                        ],
                    },
                    "ccc.wav": {"score": 140},
                    "ddd.wav": {"score": "great"},
                }
            }
        )
        + "\n```"
    )
    got = S.parse_scores(reply, ["aaa", "bbb", "ccc", "ddd", "eee"])
    assert set(got) == {"aaa", "bbb"}
    assert got["aaa"]["score"] == 93.0 and got["aaa"]["doubled_beat"] is False
    assert got["bbb"]["score"] == 41.5 and got["bbb"]["doubled_beat"] is True
    assert got["bbb"]["issues"][0]["category"] == "stutter"


def test_parse_scores_without_json_raises():
    with pytest.raises(S.gj.GeminiError):
        S.parse_scores("no idea", ["aaa"])


def test_split_keeps_anchors_out_of_the_test_set():
    rated = {f"c{i:02d}": (5 if i < 10 else 4 if i < 16 else 2) for i in range(20)}
    anchors, test = S.split(rated, seed=3)
    assert [r for _, r in anchors] == [5, 5, 4, 4, 2]
    ids = {c for c, _ in anchors}
    assert not ids & set(test)
    assert len(test) == 20 - len(anchors)


def test_split_skips_a_rating_nobody_gave():
    anchors, _ = S.split({"a": 5, "b": 5, "c": 4}, seed=1)
    assert sorted(r for _, r in anchors) == [4, 5, 5]


def test_summary_auc_and_means():
    owner = {"a": 5, "b": 5, "c": 4, "d": 4}
    scores = {"a": 95.0, "b": 80.0, "c": 70.0, "d": 85.0}
    s = S.summary(owner, scores)
    assert s["n"] == 4
    assert s["auc_5_vs_4"] == pytest.approx(0.75)  # 3 of the 4 (5, 4) pairs ordered right
    assert s["mean"][5] == pytest.approx(87.5) and s["mean"][4] == pytest.approx(77.5)


def test_prompt_names_the_doubled_beat_and_the_scale():
    p = S.build_prompt([("x.wav", 15.0, 4)], [("y.wav", 15.0)])
    assert "0" in p and "100" in p
    assert "doubled" in p.lower()
    assert "owner rated 4" in p


def test_trim_keeps_the_seam_in_the_middle(tmp_path):
    import numpy as np
    import soundfile as sf

    src, dst = tmp_path / "a.wav", tmp_path / "s" / "a.wav"
    sf.write(src, np.zeros(16000 * 30), 16000)
    assert S.trim(src, dst, 15.0) == pytest.approx(5.0)
    assert sf.info(dst).duration == pytest.approx(10.0)
    assert S.trim(src, tmp_path / "s" / "b.wav", 2.0) == pytest.approx(2.0)  # near the start


def test_a_round_can_say_what_it_is_looking_for():
    a, j = [("a.wav", 5.0, 5)], [("b.wav", 5.0)]
    assert "find the jumps nobody notices" in S.build_prompt(a, j, "find the jumps nobody notices")
    assert "None" not in S.build_prompt(a, j)


def test_whether_it_noticed_the_jump_is_kept_when_it_says():
    reply = json.dumps(
        {"clips": {"a.wav": {"score": 97, "noticed": False}, "b.wav": {"score": 60}}}
    )
    got = S.parse_scores(reply, ["a", "b"])
    assert got["a"]["noticed"] is False and "noticed" not in got["b"]
