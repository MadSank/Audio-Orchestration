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
