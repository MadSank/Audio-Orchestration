"""Short-session endpoints: plan, A/B choice and rating, on a fake session in a temp eval dir."""

import json
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))  # repo root, for `server`
pytest.importorskip("fastapi")
import server.eval_routes as er  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from server.main import app  # noqa: E402


@pytest.fixture
def fake(tmp_path, monkeypatch):
    d = tmp_path / "sessions" / "1"
    d.mkdir(parents=True)
    rv = {"text": "verse → verse: A @ 1:00 → B @ 0:30"}
    clips = [{"id": f"{i:012x}", "kind": "portal", "role": r, "reveal": rv}
             for i, r in enumerate(["rate", "ab", "ab"])]  # fmt: skip
    for c in clips:
        (d / f"{c['id']}.wav").write_bytes(b"RIFF")
    pair = {"id": "abcdefabcdef", "a": clips[1]["id"], "b": clips[2]["id"]}
    order = [{"type": "clip", "id": clips[0]["id"]}, {"type": "pair", "id": pair["id"]}]
    man = {"round": "s1", "session": 1, "context_s": 10, "clips": clips, "pairs": [pair],
           "order": order}  # fmt: skip
    (d / "manifest.json").write_text(json.dumps(man), "utf-8")
    monkeypatch.setattr(er, "EVAL_DIR", tmp_path)
    monkeypatch.setattr(er, "SESSIONS_DIR", tmp_path / "sessions")
    monkeypatch.setattr(er, "ROUNDS", {})
    return clips, pair


def test_session_flow(fake):
    clips, pair = fake
    c = TestClient(app)
    plan = c.get("/eval/session/plan").json()
    assert plan["session"] == "1" and [i["done"] for i in plan["items"]] == [False, False]
    assert plan["items"][1]["a"] == pair["a"]
    assert c.get(f"/eval/clip/{clips[1]['id']}.wav").status_code == 200
    r = c.post("/eval/rate", json={"clip_id": clips[0]["id"], "rating": 4})
    assert r.status_code == 200 and r.json()["reveal"]["text"].startswith("verse")
    r = c.post("/eval/ab", json={"pair_id": pair["id"], "choice": "b"})
    assert r.status_code == 200 and set(r.json()["reveal"]) == {"a", "b"}
    assert c.post("/eval/ab", json={"pair_id": "000000000000", "choice": "a"}).status_code == 404
    assert c.post("/eval/ab", json={"pair_id": pair["id"], "choice": "maybe"}).status_code == 422
    bad_how = {"pair_id": pair["id"], "choice": "a", "how": "guess"}
    assert c.post("/eval/ab", json=bad_how).status_code == 422
    tie = {"pair_id": pair["id"], "choice": "same", "how": "tiebreak"}
    assert c.post("/eval/ab", json=tie).status_code == 200
    plan = c.get("/eval/session/plan").json()
    assert [i["done"] for i in plan["items"]] == [True, True]


def test_a_stop_in_the_middle_of_a_save_keeps_the_ratings(fake, tmp_path, monkeypatch):
    er._append("2026-01-01.json", {"clip_id": "a", "rating": 4})
    real = Path.write_text

    def dies(self, text, *a, **kw):  # half the file reaches the disk
        real(self, text[: len(text) // 2], *a, **kw)
        raise KeyboardInterrupt

    with monkeypatch.context() as m, pytest.raises(KeyboardInterrupt):
        m.setattr(Path, "write_text", dies)
        er._append("2026-01-01.json", {"clip_id": "b", "rating": 5})
    er._append("2026-01-01.json", {"clip_id": "c", "rating": 3})
    got = json.loads((tmp_path / "results" / "2026-01-01.json").read_text("utf-8"))["ratings"]
    assert [r["clip_id"] for r in got] == ["a", "c"]


def test_ratings_sent_together_are_all_kept(fake, tmp_path):
    from concurrent.futures import ThreadPoolExecutor

    with ThreadPoolExecutor(8) as ex:
        list(ex.map(lambda i: er._append("2026-01-02.json", {"clip_id": str(i)}), range(40)))
    got = json.loads((tmp_path / "results" / "2026-01-02.json").read_text("utf-8"))["ratings"]
    assert len(got) == 40
