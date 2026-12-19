"""Lyrics from listening (saics.lyrics_heard): the parts that need no model."""

import numpy as np
import pytest

from saics import lyrics_heard as H


def seg(start, end, text, p=0.9, **kw):
    toks = text.split()
    step = (end - start) / max(1, len(toks))
    words = [
        {
            "word": " " + t,
            "start": start + i * step,
            "end": start + (i + 1) * step,
            "probability": p,
        }
        for i, t in enumerate(toks)
    ]
    return {"start": start, "end": end, "text": " " + text, "words": words, "avg_logprob": -0.3,
            "no_speech_prob": 0.1, "compression_ratio": 1.2, **kw}  # fmt: skip


def loud(*spans, dur=60.0):
    """A voice stem that sounds only inside `spans` (seconds)."""
    y = np.zeros(int(dur * H.SR), np.float32)
    for a, b in spans:
        y[int(a * H.SR) : int(b * H.SR)] = 0.2
    return y


def test_keeps_sung_lines_and_drops_words_over_silence():
    voice = loud((0, 5))
    got = H.keep([seg(1, 4, "one two three"), seg(20, 24, "four five six")], voice)
    assert [s["text"].strip() for s in got] == ["one two three"]


@pytest.mark.parametrize(
    "text",
    [
        "Thanks for watching!",
        "ご視聴ありがとうございました",
        "Subtitles by the Amara.org community",
    ],
)
def test_drops_the_phrases_whisper_invents(text):
    assert H.keep([seg(1, 4, text)], loud((0, 5))) == []


def test_drops_low_confidence_and_stuck_segments():
    voice = loud((0, 60))
    assert H.keep([seg(1, 4, "a b c", p=0.1)], voice) == []
    assert H.keep([seg(1, 4, "a b c", compression_ratio=3.5)], voice) == []


def test_a_line_repeated_without_end_is_cut_down():
    voice = loud((0, 60))
    segs = [seg(i, i + 1, "oh no") for i in range(30)]
    assert len(H.keep(segs, voice)) == H.MAX_REPEATS


def test_long_segments_split_at_the_longest_pause():
    s = seg(0, 8, "a b c d e f g h i j k l m n o p")
    for w in s["words"][8:]:
        w["start"] += 2
        w["end"] += 2
    lines = H.lines([s])
    assert [t for _, t in lines] == ["a b c d e f g h", "i j k l m n o p"]
    assert lines[1][0] == pytest.approx(s["words"][8]["start"])


def test_japanese_lines_join_without_spaces():
    s = seg(0, 2, "x y")
    s["words"][0]["word"], s["words"][1]["word"] = "夜", "空"
    assert H.lines([s]) == [(0.0, "夜空")]


def test_a_long_rest_gets_a_blank_line():
    got = H.lines([seg(0, 2, "a b"), seg(20, 22, "c d")])
    assert got[1] == (pytest.approx(2.0), "")


def test_error_rate():
    assert H.error_rate("Hello, world", "hello world") == 0
    assert H.error_rate("one two three four", "one too three four") == 0.25
    assert H.error_rate("夜に駆ける", "夜に書ける") == pytest.approx(0.2)
    assert H.error_rate("a b", "") == 1


def test_confidence_weighs_words_by_length():
    assert H.confidence([seg(0, 2, "a b", p=0.8)]) == pytest.approx(0.8)
    assert H.confidence([]) == 0


def test_loudest_window_finds_the_singing():
    assert H.loudest_window(loud((35, 55), dur=90.0), 20.0) == pytest.approx(35, abs=1.5)


def test_hindi_mistaken_for_its_neighbours_is_still_hindi():
    assert H.pick_language({"ur": 0.42, "pa": 0.43, "hi": 0.07, "en": 0.05}) == "hi"
    assert H.pick_language({"ur": 0.3, "en": 0.6}) == "en"
    assert H.pick_language({"ja": 0.9, "en": 0.1}) == "ja"


def test_half_size_weights_except_the_norms():
    torch = pytest.importorskip("torch")
    m = torch.nn.Sequential(torch.nn.Linear(4, 4), torch.nn.LayerNorm(4), torch.nn.Embedding(3, 4))
    H.halve(m)
    assert [p.dtype for p in (m[0].weight, m[1].weight, m[2].weight)] == [
        torch.float16,
        torch.float32,
        torch.float16,
    ]
