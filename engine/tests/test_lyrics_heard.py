"""Lyrics from listening (saics.lyrics_heard): the parts that need no model."""

import json
import sys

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


def test_the_name_can_tell_the_language():
    assert H.language_hint("夜に駆ける.mp3", "original") == "ja"
    assert H.language_hint("夜に駆ける (English Cover).mp3", "english+cover") == "en"
    assert H.language_hint("तुम ही हो.mp3", "original") == "hi"
    assert H.language_hint("Song.mp3", "japanese") == "ja"
    assert H.language_hint("Song.mp3", "slowed+reverb") is None


def library(tmp_path, rows):
    """rows: (id, file, version, share of beats with singing)."""
    s = tmp_path / ".saics"
    (s / "tracks").mkdir(parents=True)
    (s / "lyrics").mkdir()
    (s / "library.json").write_text(json.dumps({"tracks": [
        {"id": i, "file": f, "version": v, "class": "music"} for i, f, v, _ in rows
    ]}), "utf-8")  # fmt: skip
    for i, _, _, share in rows:
        n = int(share * 100)
        (s / "tracks" / f"{i}.json").write_text(json.dumps(
            {"track": {"duration_s": 100.0}, "vocal_activity": [1.0] * n + [0.0] * (100 - n)}
        ), "utf-8")  # fmt: skip
    return s


def test_wanted_is_sung_songs_without_lyrics(tmp_path):
    s = library(tmp_path, [
        ("a1", "Sung.mp3", "original", 0.6), ("b2", "Has.mp3", "original", 0.6),
        ("c3", "Quiet.mp3", "original", 0.04), ("d4", "Inst.mp3", "instrumental", 0.6),
        ("e5", "Refused.mp3", "original", 0.6), ("f6", "Heard.mp3", "original", 0.6),
        ("g7", "Cover.mp3", "cover", 0.6),
    ])  # fmt: skip
    (s / "lyrics" / "b2.lrc").write_text("[00:01.00]x\n", "utf-8")
    (s / "lyrics" / "index.json").write_text(
        json.dumps({"e5": {"status": "override", "source": "none"}}), "utf-8"
    )
    H.save_heard(tmp_path, "f6", {"lang": "en"})
    assert [w[0] for w in H.wanted(tmp_path)] == ["a1", "g7"]


CHILD = """
import sys, time, json, pathlib
from saics import lyrics_heard as H
folder = pathlib.Path(sys.argv[1])
for tid, *_ in H.wanted(folder):
    print("start", tid, flush=True)
    if tid == "stuck": time.sleep(60)
    if tid == "crash": sys.exit(3)
    H.save_heard(folder, tid, {"lang": "en", "conf": 0.9})
    print("done", tid, flush=True)
"""


def test_one_stuck_or_crashing_song_does_not_stop_the_rest(tmp_path):
    library(tmp_path, [(i, f"{i}.mp3", "original", 0.6) for i in ("a", "stuck", "b", "crash", "z")])
    got = H.listen(tmp_path, log=lambda *_: None, limit_s=lambda _: 4,
                   worker=[sys.executable, "-c", CHILD])  # fmt: skip
    assert got == {"heard": 3, "failed": 2}
    assert H.wanted(tmp_path) == []
    assert H.load_heard(tmp_path, "stuck")["failed"]
    assert H.load_heard(tmp_path, "z")["conf"] == 0.9


def test_wanted_can_ask_for_the_songs_that_have_lyrics(tmp_path):
    s = tmp_path / ".saics"
    (s / "lyrics").mkdir(parents=True)
    (s / "tracks").mkdir()
    ids = ("aa", "bb", "cc")
    (s / "library.json").write_text(
        json.dumps({"tracks": [{"id": i, "file": i + ".mp3", "class": "music"} for i in ids]}),
        "utf-8",
    )
    for i in ids:
        (s / "tracks" / f"{i}.json").write_text(
            json.dumps({"vocal_activity": [1.0], "track": {"duration_s": 9}}), "utf-8"
        )
    (s / "lyrics" / "aa.lrc").write_text("[00:01.00]a\n", "utf-8")
    (s / "lyrics" / "cc.lrc").write_text("[00:01.00]c\n", "utf-8")
    H.save_heard(tmp_path, "cc", {"failed": "x"})
    assert [w[0] for w in H.wanted(tmp_path)] == ["bb"]
    assert [w[0] for w in H.wanted(tmp_path, have=True)] == ["aa"]


def test_two_languages_heard_keep_the_surer_lines_wherever_they_overlap():
    english = [seg(5, 9, "found a place", 0.9), seg(47, 51, "wandering dark city", 0.6),
               seg(138, 140, "going crazy", 0.4), seg(200, 205, "tore down the gates", 0.9)]  # fmt: skip
    japanese = [seg(46.5, 51, "迷う暗い街", 0.9), seg(51.5, 56, "明かりの", 0.9),
                seg(137, 140, "君一つない", 0.7), seg(199, 205, "tore down gates", 0.7)]  # fmt: skip
    got = [s["text"].strip() for s in H.merge(english, japanese)]
    assert got == ["found a place", "迷う暗い街", "明かりの", "君一つない", "tore down the gates"]


def win(start, **p):
    return start, p


def test_a_language_sung_in_only_part_of_a_song_is_found():
    w = [win(0, en=0.95, ja=0.02), win(30, en=0.9, ja=0.05), win(60, ja=0.92, en=0.05),
         win(90, en=0.97), win(120, en=0.96)]  # fmt: skip
    assert H.sung_languages(w) == ["en", "ja"]
    assert H.sung_languages([win(0, en=0.95, ja=0.2), win(30, en=0.9, ja=0.1)]) == ["en"]
    assert H.sung_languages([win(0, hi=0.5, te=0.3)]) == ["hi", "te"]  # unsure, as before
    assert H.sung_languages([win(0, ur=0.9), win(30, hi=0.9), win(60, la=0.9, hi=0.1)]) == ["hi"]


def test_the_files_name_is_only_the_first_language_tried():
    w = [win(0, ja=0.9), win(30, en=0.9), win(60, ko=0.95)]
    assert H.sung_languages(w, "ja") == ["ja", "en", "ko"]
    assert H.sung_languages([win(0, en=0.5, hi=0.4)], "hi") == ["hi"]


def test_a_line_goes_to_the_language_sung_there():
    w = [win(0, en=0.95, ja=0.03), win(30, ja=0.95, en=0.03)]
    heard = {"en": [seg(5, 9, "found a place", 0.8), seg(35, 39, "my yo cry", 0.8)],
             "ja": [seg(5, 9, "ファウンド", 0.85), seg(35, 39, "迷う暗い街", 0.75)]}  # fmt: skip
    got = H.merge_languages(heard, w)
    assert [(s["lang"], s["text"].strip()) for s in got] == [
        ("en", "found a place"),
        ("ja", "迷う暗い街"),
    ]


def test_songs_heard_in_one_language_that_may_have_two_are_wanted_again(tmp_path):
    s = library(tmp_path, [(i, f"{i}.mp3", "original", 0.9) for i in "abcde"])
    H.save_heard(tmp_path, "a", {"lang": "en", "langs": {"en": 0.8, "ja": 0.18}, "segs": []})
    H.save_heard(tmp_path, "b", {"lang": "en", "langs": {"en": 0.99, "ja": 0.0}, "segs": []})
    H.save_heard(tmp_path, "c", {"lang": "en", "langs": {"en": 0.8, "ja": 0.18}, "segs": [],
                                 "windows": []})  # fmt: skip
    H.save_heard(tmp_path, "d", {"lang": "en", "langs": {"en": 0.99}, "segs": []})
    for i in "abcde":
        p = s / "tracks" / f"{i}.json"
        b = json.loads(p.read_text("utf-8"))
        p.write_text(json.dumps({**b, "beats": [float(k) for k in range(100)]}), "utf-8")
    every = "".join(f"[00:{k:02d}.00]x\n" for k in range(0, 60, 5))
    rest = "".join(f"[01:{k:02d}.00]x\n" for k in range(0, 40, 5))
    (s / "lyrics" / "b.lrc").write_text(every + rest, "utf-8")
    (s / "lyrics" / "d.lrc").write_text(every, "utf-8")  # sung to the end, no lines after 1:00
    assert sorted(w[0] for w in H.wanted(tmp_path, mixed=True)) == ["a", "d"]
