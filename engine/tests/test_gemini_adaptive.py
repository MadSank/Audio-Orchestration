from saics import gemini_adaptive as A


def _t(off, rating):
    return {"off_ms": off, "rating": rating}


def test_a_new_jump_is_tried_where_it_lands():
    assert A.next_offsets([]) == [0]


def test_a_five_is_done():
    assert A.next_offsets([_t(0, 5)]) == []
    assert A.next_offsets([_t(0, 3), _t(-40, 5), _t(40, 2)]) == []


def test_below_five_tries_a_little_earlier_and_later():
    assert A.next_offsets([_t(0, 4)]) == [-40, 40]
    assert A.next_offsets([_t(0, 2)]) == [-40, 40]


def test_a_better_side_goes_one_step_further_that_way():
    assert A.next_offsets([_t(0, 3), _t(-40, 4), _t(40, 3)]) == [-80]
    assert A.next_offsets([_t(0, 3), _t(-40, 2), _t(40, 4)]) == [80]


def test_no_better_side_stops():
    assert A.next_offsets([_t(0, 4), _t(-40, 4), _t(40, 3)]) == []
    assert A.next_offsets([_t(0, 4), _t(-40, 3), _t(40, 3)]) == []


def test_never_past_the_last_ring():
    assert A.next_offsets([_t(0, 3), _t(-40, 4), _t(40, 3), _t(-80, 4)]) == []


def test_waits_while_a_ring_is_half_rated():
    assert A.next_offsets([_t(0, 3), _t(-40, 4), {"off_ms": 40, "rating": None}]) == []


def test_round_one_ratings_seed_the_jumps():
    flags = [{"file": "a.mp3", "from_s": 10.0, "to_s": 30.0, "gemini_rating": 4.0, "label": "A → B",
              "score": 0.9}]  # fmt: skip
    picks = [{"file": "a.mp3", "from_s": 10.0, "to_s": 30.0, "label": "A → B", "score": 0.9,
              "xfade_ms": 25.0},
             {"file": "b.mp3", "from_s": 1.0, "to_s": 9.0, "label": "C → D", "score": 0.5,
              "xfade_ms": 30.0}]  # fmt: skip
    jumps = A.seed(picks, flags)
    a = next(j for j in jumps if j["file"] == "a.mp3")
    b = next(j for j in jumps if j["file"] == "b.mp3")
    assert a["tries"] == [{"off_ms": 0, "rating": 4.0, "clip": None}] and a["xfade_ms"] == 25.0
    assert b["tries"] == []


def test_fives_lists_every_five_with_its_landing():
    jumps = [{"file": "a.mp3", "from_s": 10.0, "to_s": 30.0, "label": "A", "score": 0.9,
              "tries": [_t(0, 4), _t(-40, 5), _t(40, 5)]},
             {"file": "b.mp3", "from_s": 1.0, "to_s": 9.0, "label": "B", "score": 0.5,
              "tries": [_t(0, 3)]}]  # fmt: skip
    got = A.fives(jumps)
    assert [(r["file"], r["off_ms"], r["to_s"]) for r in got] == [
        ("a.mp3", -40, 29.96),
        ("a.mp3", 40, 30.04),
    ]


def test_running_out_of_quota_stops_cleanly_and_keeps_what_was_rated():
    import time

    def one(b):
        if b == "first":
            return {"clips": {"x": {"rating": 5}}}
        time.sleep(0.05)
        return {"error": "RESOURCE_EXHAUSTED: out of quota"}

    got = []
    failed, stopped = A._rate_batches(
        ["first"] + ["b"] * 12, one, 1, got.append, log=lambda *_, **__: None
    )
    assert stopped
    assert got == [{"clips": {"x": {"rating": 5}}}]
    assert failed >= 1


def test_rewriting_round_8_keeps_the_clips_already_there():
    old = [
        {"id": "aaaaaaaaaaaa", "song": "s.mp3", "reveal": {"from_s": 10.0, "to_s": 50.04}},
        {"id": "bbbbbbbbbbbb", "song": "gone.mp3", "reveal": {"from_s": 1.0, "to_s": 2.0}},
    ]
    rows = [
        {"file": "s.mp3", "from_s": 10.0, "to_s": 50.04},
        {"file": "new.mp3", "from_s": 3.0, "to_s": 9.0},
    ]
    kept, new = A._split_existing(old, rows)
    assert [c["id"] for c in kept] == ["aaaaaaaaaaaa", "bbbbbbbbbbbb"]  # never drops a clip
    assert new == [rows[1]]
