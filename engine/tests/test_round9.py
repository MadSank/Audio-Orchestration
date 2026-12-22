"""Round 9: looser jumps for songs with too few, scored by Gemini, the best to the owner."""

from types import SimpleNamespace as NS

from saics import gemini_score as S
from saics import round9 as R


def jump(a, b, score, kind="repeat"):
    return NS(from_bar=a, to_bar=b, score=score, kind=kind)


def test_only_as_many_as_the_song_is_short_of_best_first():
    have = [jump(20, 4, 0.9), jump(60, 40, 0.5)]  # the second is too poor for the walk to take
    loose = [jump(22, 50, 0.99), jump(30, 10, 0.6), jump(44, 8, 0.8), jump(70, 30, 0.7),
             jump(80, 30, 0.5), jump(90, 30, 0.4)]  # fmt: skip
    got = R.wanted(have, loose)
    # one good place, five wanted: four more; 22 is too near the place it already has
    assert [j.from_bar for j in got] == [44, 70, 30, 80]


def test_a_song_with_enough_places_is_left_alone():
    have = [jump(10 * k, 100, 0.9) for k in range(1, 5)]
    assert R.wanted(have, [jump(90, 10, 0.9)]) == []


def test_highest_scores_first_and_no_known_clips():
    new = {"a", "b", "c", "d"}
    got = {"a": {"score": 70, "doubled_beat": False}, "b": {"score": 95, "doubled_beat": True},
           "c": {"score": 95, "doubled_beat": False}, "known": {"score": 99, "doubled_beat": False}}  # fmt: skip
    assert R.best(got, new, 2) == ["c", "b"]  # a tie goes to the one without a doubled beat
    assert R.best(got, new, 10) == ["c", "b", "a"]  # d was never scored


def test_scoring_stops_at_the_quota_and_carries_on_later(tmp_path, monkeypatch):
    ids = [f"{i:012x}" for i in range(12)]
    audio = {c: tmp_path / f"{c}.wav" for c in ids}
    seam = dict.fromkeys(ids, 5.0)
    monkeypatch.setattr(S.gj, "ask", lambda *a, **k: (_ for _ in ()).throw(
        S.gj.GeminiError("quota exhausted")))  # fmt: skip
    S.score_clips(tmp_path, ids, audio, seam, [], workers=1, log=lambda *_: None)
    assert S.read_scores(tmp_path / "runs.jsonl") == {}

    def reply(prompt, dirs, timeout_s):
        rows = ", ".join(f'"{c}.wav": {{"score": 80}}' for c in ids if c in prompt)
        return f'{{"clips": {{{rows}}}}}'

    monkeypatch.setattr(S.gj, "ask", reply)
    S.score_clips(tmp_path, ids, audio, seam, [], workers=1, log=lambda *_: None)
    assert set(S.read_scores(tmp_path / "runs.jsonl")) == set(ids)
