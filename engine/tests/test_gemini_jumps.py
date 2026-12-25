from saics import gemini_jumps as G


def _bundle(f, jumps, n=200):
    return {"track": {"file": f}, "beats": [i * 0.5 for i in range(n)], "jumps": jumps}


def _j(fb, tb, score):
    return {"from_beat": fb, "to_beat": tb, "score": score, "label": "A → B", "xfade_ms": 30.0}


def test_pick_top_unmarked_one_per_song():
    b = [_bundle("a.mp3", [_j(10, 50, 0.9), _j(20, 60, 0.95), _j(10, 500, 0.99)]),
         _bundle("b.mp3", [_j(4, 8, 0.5)]), _bundle("c.mp3", [])]  # fmt: skip
    marked = {"a.mp3": [(10.0, 30.05)]}  # the 0.95 jump (beat 20 -> 60) is the owner's already
    rows = {r["file"]: r for r in G.pick_jumps(b, marked, n=10)}
    assert set(rows) == {"a.mp3", "b.mp3"}  # beat 500 is past the end; c has no jumps
    assert (rows["a.mp3"]["from_s"], rows["a.mp3"]["to_s"], rows["a.mp3"]["score"]) == (
        5.0,
        25.0,
        0.9,
    )
    assert len(G.pick_jumps(b, marked, n=1)) == 1


def test_plan_covers_every_clip_once():
    ids = [f"c{i:02d}" for i in range(20)]
    batches = G.plan(ids, size=6)
    got = [c for b in batches for c in b["clips"]]
    assert sorted(got) == ids and len(batches) == 3
    assert len({b["batch_id"] for b in batches}) == 3


def test_verdict():
    assert [G.verdict(r) for r in (1, 2, 3, 4, 4.4, 4.5, 5)] == [
        "bad", "bad", "near", "near", "near", "good", "good"]  # fmt: skip


FLAG_HEAD = "# c\nsource,verdict,gemini_rating,file,from_s,to_s,label,score,fix,issues\n"


def test_agreement_counts_matching_jumps(tmp_path):
    flags = tmp_path / "f.csv"
    fb = tmp_path / "fb.csv"
    flags.write_text(FLAG_HEAD + "gemini,bad,1,a.mp3,10.0,50.0,x,0.9,,\n"
                     "gemini,good,5,b.mp3,20.0,80.0,x,0.9,,\n"
                     "gemini,bad,1,c.mp3,5.0,9.0,x,0.9,,\n", encoding="utf-8")  # fmt: skip
    fb.write_text("# c\nban,a.mp3,10.1,49.9,x,1\nkeep,b.mp3,20.0,80.0,x,5\nkeep,c.mp3,30.0,40.0,x,5\n",
                  encoding="utf-8")  # fmt: skip
    r = G.agreement(flags, fb)
    assert r == {"n_overlap": 2, "bad_and_ban": 1, "bad_and_keep": 0, "good_and_keep": 1,
                 "good_and_ban": 0}  # fmt: skip


def test_agreement_normalises_backslashes_and_ignores_near(tmp_path):
    flags = tmp_path / "f.csv"
    fb = tmp_path / "fb.csv"
    flags.write_text(FLAG_HEAD + 'gemini,bad,2,"sub\\a, b.mp3",10.0,50.0,x,0.9,,\n'
                     "gemini,near,3,d.mp3,1.0,2.0,x,0.9,,\n", encoding="utf-8")  # fmt: skip
    fb.write_text(
        '# c\nkeep,"sub/a, b.mp3",10.0,50.2,x,5\nban,d.mp3,1.0,2.0,x,1\n', encoding="utf-8"
    )
    assert G.agreement(flags, fb) == {"n_overlap": 1, "bad_and_ban": 0, "bad_and_keep": 1,
                                      "good_and_keep": 0, "good_and_ban": 0}  # fmt: skip


def _fake_library(tmp_path, n_bad=20, n_good=10, n_near=5):
    import json

    folder, eval_dir = tmp_path / "music", tmp_path / "eval"
    (folder / ".saics").mkdir(parents=True)
    wd = G.work_dir(eval_dir)
    wd.mkdir(parents=True)
    rows, clips = [], []
    for i in range(n_bad + n_good + n_near):
        v, r = ("bad", 1 + i % 2) if i < n_bad else (("good", 5) if i < n_bad + n_good
                                                     else ("near", 3))  # fmt: skip
        f = f"s{i:02d}.mp3"
        rows.append(f"gemini,{v},{r},{f},{10.0 + i},{40.0 + i},A → B,0.8,fix it,click@15s sev3")
        clips.append({"id": f"j{i:03d}", "file": f, "from_s": 10.0 + i, "to_s": 40.0 + i,
                      "label": "A → B", "score": 0.8, "xfade_ms": 25.0})  # fmt: skip
    (folder / ".saics" / G.OUT_FILE).write_text(FLAG_HEAD + "\n".join(rows) + "\n", "utf-8")
    (wd / "manifest.json").write_text(json.dumps({"clips": clips}), "utf-8")
    return folder, eval_dir


def _fake_render(folder, file, from_s, to_s, xfade_ms):
    import numpy as np

    return np.zeros((2, 44100)), 0.5


def test_build_check_picks_bad_and_good_without_showing_verdicts(tmp_path):
    import json

    folder, eval_dir = _fake_library(tmp_path)
    man = G.build_check(folder, eval_dir, render=_fake_render)
    disk = json.loads((eval_dir / G.CHECK_ROUND_DIR / "manifest.json").read_text("utf-8"))
    assert disk == man and len(man["clips"]) == 18
    by_file = {f"s{i:02d}.mp3": ("bad" if i < 20 else "good" if i < 30 else "near")
               for i in range(35)}  # fmt: skip
    kinds = [by_file[c["song"]] for c in man["clips"]]
    assert kinds.count("bad") == 12 and kinds.count("good") == 6
    for c in man["clips"]:
        assert c["variant"] == "current" and c["kind"] == "jump"
        assert len(c["id"]) == 12 and int(c["id"], 16) >= 0
        assert (eval_dir / G.CHECK_ROUND_DIR / f"{c['id']}.wav").exists()
        assert {"from_s", "to_s", "label"} <= set(c["reveal"])
        text = json.dumps(c).lower()
        assert "gemini" not in text and "bad" not in text and "good" not in text
        assert "fix it" not in text and "sev3" not in text
    bad_ratings = sorted(int(by_file[c["song"]] == "bad") for c in man["clips"])
    assert sum(bad_ratings) == 12
    # worst first: every rating-1 bad jump (10 of them) is in before any rating-2 one
    ones = {f"s{i:02d}.mp3" for i in range(0, 20, 2)}
    assert ones <= {c["song"] for c in man["clips"]}


def test_build_check_skips_jumps_the_owner_already_marked(tmp_path):
    folder, eval_dir = _fake_library(tmp_path, n_bad=3, n_good=2, n_near=0)
    (folder / ".saics" / "jump_feedback.csv").write_text(
        "# c\nban,s00.mp3,10.0,40.0,x,1\n", "utf-8"
    )
    man = G.build_check(folder, eval_dir, n_bad=12, n_good=6, render=_fake_render)
    assert sorted(c["song"] for c in man["clips"]) == ["s01.mp3", "s02.mp3", "s03.mp3", "s04.mp3"]


def test_owner_feedback_reads_the_check_round(tmp_path):
    import json

    from saics.evaluation import write_jump_feedback

    folder, eval_dir = _fake_library(tmp_path, n_bad=1, n_good=1, n_near=0)
    man = G.build_check(folder, eval_dir, render=_fake_render)
    (eval_dir / "results").mkdir(exist_ok=True)
    ratings = [{"clip_id": c["id"], "rating": r, "rater": "owner"}
               for c, r in zip(man["clips"], (1, 5), strict=True)]  # fmt: skip
    (eval_dir / "results" / "ratings_check.json").write_text(json.dumps({"ratings": ratings}))
    assert write_jump_feedback(folder, eval_dir, log=lambda *a: None) == 2


def test_a_new_batch_takes_only_songs_not_rated_yet_and_the_flags_hold_both(tmp_path, monkeypatch):
    import json

    import numpy as np

    monkeypatch.setattr("saics.io.decode", lambda *a, **k: np.zeros(100 * G.SR, np.float32))
    tracks = tmp_path / "music" / ".saics" / "tracks"
    tracks.mkdir(parents=True)
    ev = tmp_path / "eval"

    def song(f):
        (tracks / f"{f}.json").write_text(json.dumps(_bundle(f, [_j(40, 100, 0.9)])), "utf-8")

    def rated(batch, rating):
        d = G.work_dir(ev, batch)
        clips = json.loads((d / "manifest.json").read_text("utf-8"))["clips"]
        row = {"batch_id": "jump-b000", "ok": True,
               "clips": {c["id"]: {"rating": rating, "issues": []} for c in clips}}  # fmt: skip
        (d / "runs.jsonl").write_text(json.dumps(row) + "\n", "utf-8")
        return clips

    song("a.mp3")
    G.render(tmp_path / "music", ev, log=lambda *_: None)
    one = rated(1, 5)
    song("b.mp3")
    G.render(tmp_path / "music", ev, batch=2, log=lambda *_: None)
    two = rated(2, 1)
    assert [c["file"] for c in one] == ["a.mp3"] and [c["file"] for c in two] == ["b.mp3"]
    assert one[0]["id"] != two[0]["id"]
    got = G._read_flags(G.flags(tmp_path / "music", ev))
    assert [(r["file"], r["verdict"]) for r in got] == [("b.mp3", "bad"), ("a.mp3", "good")]
