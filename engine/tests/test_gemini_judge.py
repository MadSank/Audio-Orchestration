from pathlib import Path

import pytest

from saics import gemini_judge as gj
from saics.gemini_judge import Clip, auc, collect, parse_reply, plan_batches


def _clip(i, rating, kind="portal"):
    return Clip(f"c{i:03d}", "round3", kind, "current", 15.0, 30.0, rating, Path(f"c{i:03d}.wav"))


def test_parse_reply_tolerates_fences_and_junk():
    reply = """Here you go:
```json
{"clips": {"c001.wav": {"rating": 4, "fix": "landing_nudge",
  "issues": [{"category": "beat_clash", "t": "15.2", "severity": 2, "detail": "flam"},
             {"category": "weird", "t": null}]},
  "c002.wav": {"rating": 9},
  "c003": {"rating": "2"}},
 "ranking": ["c003.wav", "c001.wav", "c001.wav", "nope.wav"]}
```"""
    p = parse_reply(reply, ["c001", "c002", "c003"])
    assert p["clips"]["c001"]["rating"] == 4
    assert p["clips"]["c001"]["issues"][0] == {
        "category": "beat_clash",
        "t": 15.2,
        "severity": 2.0,
        "detail": "flam",
    }
    assert p["clips"]["c001"]["issues"][1]["category"] == "other"
    assert "c002" not in p["clips"]  # out of scale
    assert p["clips"]["c003"]["rating"] == 2
    assert p["ranking"] == ["c003", "c001"]


def test_plan_batches_repeats_each_clip_and_keeps_anchors_out():
    clips = [_clip(i, r) for i, r in enumerate([5, 5, 4, 3, 2, 2] * 5)]
    plan = plan_batches(clips, repeats=3, batch_size=6, seed=1)
    anchors = set(plan[0]["anchors"])
    assert len(anchors) == 3
    seen = {}
    for b in plan:
        assert set(b["anchors"]) == anchors
        assert not anchors & set(b["clips"])
        for c in b["clips"]:
            seen.setdefault(c, set()).add(b["repeat"])
    assert len(seen) == len(clips) - 3
    assert all(v == {0, 1, 2} for v in seen.values())


def test_auc():
    assert auc([3, 4], [1, 2]) == 1.0
    assert auc([1], [2]) == 0.0
    assert auc([2], [2]) == 0.5


def test_collect_normalises_rank(tmp_path):
    import json

    row = {
        "batch_id": "portal-r0-b00",
        "kind": "portal",
        "repeat": 0,
        "ok": True,
        "clips": {
            "a": {"rating": 5, "fix": "none", "issues": []},
            "b": {"rating": 3, "fix": "trims", "issues": []},
            "c": {"rating": 1, "fix": "", "issues": []},
        },
        "ranking": ["a", "b", "c"],
    }
    f = tmp_path / "runs.jsonl"
    f.write_text(json.dumps(row) + "\n", encoding="utf-8")
    per = collect(f)
    assert per["a"]["rel"] == [1.0] and per["c"]["rel"] == [0.0]
    assert per["b"]["z"] == [pytest.approx(0.0)]
    assert per["b"]["fix"] == ["trims"]


def test_a_line_cut_off_by_a_crash_costs_only_that_batch(tmp_path):
    p = tmp_path / "runs.jsonl"
    assert gj.read_rows(p) == []
    gj.add_row(p, {"batch_id": "a", "ok": True, "name": "é"})
    gj.add_row(p, {"batch_id": "b", "ok": True})
    whole = p.read_bytes()
    p.write_bytes(whole[:-8])  # the laptop stopped in the middle of b
    assert [r["batch_id"] for r in gj.read_rows(p)] == ["a"]
    gj.add_row(p, {"batch_id": "c", "ok": True})  # not glued to the broken line
    assert [r["batch_id"] for r in gj.read_rows(p)] == ["a", "c"]
    p.write_bytes(p.read_bytes() + b"\x00" * 40 + b"\n")  # what a blue screen can leave
    assert [r["batch_id"] for r in gj.read_rows(p)] == ["a", "c"]


@pytest.mark.parametrize(
    "reply", ['{"clips": ["x.wav"]}', '{"clips": "none"}', '{"clips": {}, "ranking": 5}', "{}"]
)
def test_a_reply_of_the_wrong_shape_is_asked_again_not_a_crash(reply):
    try:
        assert gj.parse_reply(reply, ["x"])["clips"] == {}
    except gj.GeminiError:
        pass  # also fine: the batch is tried again


def test_a_half_made_audio_copy_is_never_used(tmp_path, monkeypatch):
    clip = gj.Clip("x", "round4", "jump", "", 1.0, 2.0, 5, tmp_path / "in.wav")

    def stopped(cmd, check):
        Path(cmd[-1]).write_bytes(b"half")
        raise KeyboardInterrupt

    monkeypatch.setattr(gj.subprocess, "run", stopped)
    with pytest.raises(KeyboardInterrupt):
        gj.prepare_audio([clip], tmp_path / "audio")
    assert not (tmp_path / "audio" / "x.wav").exists()

    monkeypatch.setattr(gj.subprocess, "run", lambda cmd, check: Path(cmd[-1]).write_bytes(b"ok"))
    assert gj.prepare_audio([clip], tmp_path / "audio")["x"].read_bytes() == b"ok"
