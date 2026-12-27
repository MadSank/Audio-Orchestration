"""The owner's keep/ban lists, written from the ratings (`saics eval feedback`)."""

import json

import pytest

from saics.evaluation import write_jump_feedback, write_portal_feedback

JUMP = {"id": "c1", "song": "Déjà.mp3", "variant": "current",
        "reveal": {"from_s": 10.0, "to_s": 20.0, "label": "A1"}}  # fmt: skip
PORTAL = {"id": "p1", "variant": "current",
          "reveal": {"from_file": "a.mp3", "from_s": 1.0, "to_file": "b.mp3", "to_s": 2.0}}  # fmt: skip


@pytest.mark.parametrize(
    "write,name,sub,clip",
    [
        (write_jump_feedback, "jump_feedback.csv", "round2", JUMP),
        (write_portal_feedback, "portal_feedback.csv", "round3", PORTAL),
    ],
)
def test_the_list_survives_a_run_that_finds_no_ratings(tmp_path, write, name, sub, clip):
    folder, ev = tmp_path / "music", tmp_path / "eval"
    (folder / ".saics").mkdir(parents=True)
    (ev / sub).mkdir(parents=True)
    (ev / "results").mkdir()
    (ev / sub / "manifest.json").write_text(json.dumps({"clips": [clip]}), "utf-8")
    (ev / "results" / "s.json").write_text(
        json.dumps({"ratings": [{"clip_id": clip["id"], "rating": 1}]}), "utf-8"
    )
    quiet = {"log": lambda *a: None}
    assert write(folder, ev, **quiet) == 1
    out = folder / ".saics" / name
    before = out.read_bytes()
    assert before.count(b"\n") == 2 and b"\r\r" not in before
    assert write(folder, tmp_path / "not the eval folder", **quiet) == 0  # run from elsewhere
    (ev / "results" / "s.json").unlink()
    assert write(folder, ev, **quiet) == 0  # the ratings are gone, the verdicts aren't
    assert out.read_bytes() == before
    assert [p.name for p in out.parent.iterdir()] == [name]
