import hashlib
import json

import pytest

from saics import lyrics_by_ear as E
from saics import lyrics_heard as H
from saics.lyrics import LyricsUnavailable, load_index, parse_lrc

TEXT = [f"line {a} goes {b} and {c}" for a, b, c in zip(
    "one two three four five six seven eight nine ten".split(),
    "red blue green pink black white gold grey plum teal".split(),
    "cat dog fox hen owl pig cow ant bee elk".split(), strict=True)]  # fmt: skip


def segs(lines, start=10.0, step=4.0, p=0.95):
    out = []
    for k, s in enumerate(lines):
        t = start + k * step
        words = [{"word": " " + w, "start": t + 0.4 * i, "end": t + 0.4 * i + 0.35,
                  "probability": p} for i, w in enumerate(s.split())]  # fmt: skip
        out.append({"text": s, "words": words})
    return out


def heard(lines=TEXT, conf=0.95, lang="en", **k):
    return {"lang": lang, "conf": conf, "segs": segs(lines, **k)}


def record(lines=TEXT, start=10.0, step=4.0, rid=7, synced=True, **k):
    r = {"id": rid, "trackName": "Song", "artistName": "Band", "duration": 100.0, **k}
    if synced:
        r["syncedLyrics"] = "\n".join(
            f"[{int(start + i * step) // 60:02d}:{(start + i * step) % 60:05.2f}]{s}"
            for i, s in enumerate(lines)
        )
    else:
        r["plainLyrics"] = "\n".join(lines)
    return r


def test_align_keeps_order():
    assert E.align(list("abcd"), list("xbyd")) == [(1, 1), (3, 3)]
    assert E.align([], ["a"]) == []


def test_another_songs_words_do_not_fit():
    other = [f"nothing here is the same as {w}" for w in "abcdefghij"]
    assert not E.fits(E.fit([(None, s) for s in other], segs(TEXT)))
    assert E.fits(E.fit([(None, s) for s in TEXT], segs(TEXT)))


def test_a_steady_record_keeps_its_timing_and_moves_as_one():
    rows = [(10.0 + 4 * k, s) for k, s in enumerate(TEXT)]
    same = E.fit(rows, segs(TEXT))["lines"]
    assert same == rows  # already in time: untouched
    later = E.fit(rows, segs(TEXT, start=70.0))["lines"]
    assert [t for t, _ in later] == pytest.approx([t + 60 for t, _ in rows], abs=0.5)


def test_plain_words_get_their_times_from_the_singing():
    got = E.fit([(None, s) for s in TEXT], segs(TEXT, step=6.0))["lines"]
    assert [s for _, s in got] == TEXT
    assert [t for t, _ in got] == pytest.approx([10 + 6 * k for k in range(10)], abs=0.5)


def test_a_verse_the_song_leaves_out_is_left_out():
    got = E.fit([(None, s) for s in TEXT], segs(TEXT[:3] + TEXT[6:]))["lines"]
    assert [s for _, s in got] == TEXT[:3] + TEXT[6:]


# ── the library ──


class Client:
    def __init__(self, recs=(), down=False):
        self.recs, self.down, self.asked = list(recs), down, 0

    def search(self, q):
        self.asked += 1
        if self.down:
            raise LyricsUnavailable("no network")
        return self.recs


def library(tmp_path, groups=None, index=None):
    s = tmp_path / ".saics"
    (s / "lyrics").mkdir(parents=True)
    tracks = [{"id": i, "file": f, "version": "original", "class": "music"}
              for i, f in (("aa", "Band - Song.mp3"), ("bb", "Band - Song (Live).mp3"))]  # fmt: skip
    (s / "library.json").write_text(json.dumps({"tracks": tracks, "groups": groups or {}}), "utf-8")
    ix = {"aa": {"file": "Band - Song.mp3", "source": "none", "status": "skipped"}}
    (s / "lyrics" / "index.json").write_text(json.dumps(index or ix), "utf-8")
    return s / "lyrics"


def run(tmp_path, client, **k):
    return E.apply(tmp_path, client, log=lambda *_: None, **k)


def test_words_people_wrote_come_first(tmp_path):
    out = library(tmp_path)
    H.save_heard(tmp_path, "aa", heard(conf=0.5))  # matching is proof enough, however unsure
    wrong = record(["something else entirely " + w for w in "abcdefghij"], rid=1)
    assert run(tmp_path, Client([wrong, record(start=40.0)]))["people"] == 1
    text = (out / "aa.lrc").read_text("utf-8")
    assert E.BY_EAR not in text
    assert parse_lrc(text)[0] == (pytest.approx(10.0, abs=0.5), TEXT[0])
    e = load_index(tmp_path)["aa"]
    assert (e["source"], e["record_id"], e["status"]) == ("by_ear", 7, "matched")


def test_its_own_words_when_sure_are_marked(tmp_path):
    out = library(tmp_path)
    H.save_heard(tmp_path, "aa", heard())
    assert run(tmp_path, Client())["heard"] == 1
    text = (out / "aa.lrc").read_text("utf-8")
    assert text.startswith(E.BY_EAR + "\n")
    assert parse_lrc(text)[0][1] == TEXT[0]
    assert load_index(tmp_path)["aa"]["source"] == "heard"


def test_unsure_failed_or_short_stays_blank_and_is_not_asked_again(tmp_path):
    for h in (heard(conf=0.8), {"failed": "took too long"}, heard(TEXT[:2])):
        sub = tmp_path / str(len(list(tmp_path.iterdir())))
        out = library(sub)
        H.save_heard(sub, "aa", h)
        c = Client()
        assert run(sub, c)["blank"] == 1
        assert not (out / "aa.lrc").exists()
        asked = c.asked
        run(sub, c)
        assert c.asked == asked


def test_existing_lyrics_and_the_owners_choice_are_never_touched(tmp_path):
    out = library(tmp_path, index={
        "aa": {"file": "x", "source": "lrclib", "status": "matched"},
        "bb": {"file": "y", "source": "none", "status": "override"},
    })  # fmt: skip
    (out / "aa.lrc").write_text("[00:01.00]mine\n", "utf-8")
    for i in ("aa", "bb"):
        H.save_heard(tmp_path, i, heard())
    run(tmp_path, Client([record()]))
    assert (out / "aa.lrc").read_text("utf-8") == "[00:01.00]mine\n"
    assert not (out / "bb.lrc").exists()


def test_another_version_in_the_group_lends_its_words(tmp_path):
    out = library(tmp_path, groups={"g": {"tracks": [{"id": "aa"}, {"id": "bb"}]}})
    (out / "bb.lrc").write_text(record(start=30.0)["syncedLyrics"], "utf-8")
    H.save_heard(tmp_path, "aa", heard())
    c = Client()
    assert run(tmp_path, c)["people"] == 1
    assert c.asked == 0 and load_index(tmp_path)["aa"]["anchor"] == "bb"


def test_no_network_leaves_the_song_for_next_time(tmp_path):
    out = library(tmp_path)
    H.save_heard(tmp_path, "aa", heard())
    assert "stopped" in run(tmp_path, Client(down=True))
    assert not (out / "aa.lrc").exists()
    assert run(tmp_path, Client())["heard"] == 1


def test_junk_languages_are_not_believed():
    assert H.pick_language({"la": 0.5, "en": 0.3, "te": 0.2}) == "en"


CHORUS = ["come on and dance with me tonight", "all around the burning floor"]
SONG = TEXT[:3] + CHORUS + TEXT[3:6] + CHORUS + TEXT[6:] + CHORUS


def test_a_slowed_version_with_a_missed_chorus_uses_the_records_clock():
    rows = [(10.0 + 4 * k, s) for k, s in enumerate(SONG)]
    true = [5.0 + 1.25 * t for t, _ in rows]
    every = segs(SONG, start=true[0], step=5.0)
    got = E.fit(rows, every[:3] + every[5:8] + every[10:])  # two choruses weren't heard
    assert [t for t, _ in got["lines"]] == pytest.approx(true, abs=0.8)
    assert got["placed"] >= 0.7


def test_lines_far_from_where_they_were_heard_do_not_fit():
    f = {"heard": 0.9, "found": 0.9, "n": 100, "lines": [(1.0, "a")], "placed": 0.3}
    assert not E.fits(f)
    assert E.fits({**f, "placed": 0.9})


def sha1(text):
    return hashlib.sha1(text.encode("utf-8")).hexdigest()


def existing(tmp_path, lines=SONG, start=10.0, **index):
    """A library whose song "aa" already has lyrics, with both other forms."""
    text = E.to_lrc([(start + 4 * k, s) for k, s in enumerate(lines)])
    e = {"file": "x", "source": "lrclib", "status": "matched", "extras_of": sha1(text), **index}
    out = library(tmp_path, index={"aa": e})
    for form, mark in (("", ""), (".roman", "r "), (".en", "e ")):
        rows = [(start + 4 * k, mark + s) for k, s in enumerate(lines)]
        (out / f"aa{form}.lrc").write_text(E.to_lrc(rows), "utf-8")
    return out


def times(p):
    return [t for t, _ in parse_lrc(p.read_text("utf-8"))]


def test_lyrics_out_of_time_are_moved_with_their_other_forms(tmp_path):
    out = existing(tmp_path)
    before = (out / "aa.lrc").read_text("utf-8")
    H.save_heard(tmp_path, "aa", heard(SONG, start=71.8))  # an intro the record doesn't have
    moved = E.fix_timing(tmp_path, log=lambda *_: None)
    assert list(moved) == ["aa"]
    for form in ("", ".roman", ".en"):
        assert times(out / f"aa{form}.lrc")[0] == pytest.approx(71.8, abs=0.6)
    words = [s for _, s in parse_lrc((out / "aa.lrc").read_text("utf-8"))]
    assert words == SONG
    assert (tmp_path / ".saics" / "lyrics-before-timing" / "aa.lrc").read_text("utf-8") == before
    e = load_index(tmp_path)["aa"]
    assert e["source"] == "lrclib" and e["timed_by_ear"]
    # the translations still belong to these words
    assert e["extras_of"] == sha1((out / "aa.lrc").read_text("utf-8")) != sha1(before)
    assert E.fix_timing(tmp_path, log=lambda *_: None) == {}  # once is enough


def test_translations_that_were_out_of_date_are_still_made_again(tmp_path):
    """A run cut off after the words changed: moving them must not call the old forms done."""
    out = existing(tmp_path, extras_of="of other words")
    H.save_heard(tmp_path, "aa", heard(SONG, start=71.8))
    assert list(E.fix_timing(tmp_path, log=lambda *_: None)) == ["aa"]
    now = sha1((out / "aa.lrc").read_text("utf-8"))
    assert load_index(tmp_path)["aa"]["extras_of"] != now


def test_out_of_date_translations_of_another_edit_are_made_again_too(tmp_path):
    out, _ = another_edit(tmp_path, extras_of="of other words")
    assert E.fix_edits(tmp_path, Client([]), log=lambda *_: None) == {"aa": "own"}
    now = sha1((out / "aa.lrc").read_text("utf-8"))
    assert load_index(tmp_path)["aa"]["extras_of"] != now


def test_lyrics_in_time_or_for_another_song_or_chosen_by_the_owner_stay(tmp_path):
    other = ["nothing here is the same as " + w for w in "abcdefghijklmn"]
    for k, (lines, start, index) in enumerate([
        (SONG, 10.6, {}),
        (other, 71.8, {}),
        (SONG, 71.8, {"status": "override"}),
    ]):  # fmt: skip
        sub = tmp_path / str(k)
        out = existing(sub, **index)
        before = (out / "aa.lrc").read_text("utf-8")
        H.save_heard(sub, "aa", heard(lines, start=start))
        assert E.fix_timing(sub, log=lambda *_: None) == {}
        assert (out / "aa.lrc").read_text("utf-8") == before


def test_when_the_lines_disagree_nothing_is_moved(tmp_path):
    existing(tmp_path)
    h = heard(SONG, start=10.0)
    for k, s in enumerate(h["segs"]):  # a different edit: each verse off by its own amount
        for w in s["words"]:
            w["start"] += 13.0 * (k // 3)
    H.save_heard(tmp_path, "aa", h)
    assert E.fix_timing(tmp_path, log=lambda *_: None) == {}


def another_edit(tmp_path, cut=0, **index):
    """A song whose verses come at other times than the lyrics say; the first `cut` lines are
    not in it at all."""
    out = existing(tmp_path, **index)
    h = heard(SONG, start=10.0)
    for k, s in enumerate(h["segs"]):
        for w in s["words"]:
            w["start"] += 13.0 * (k // 3)
    h["segs"] = h["segs"][cut:]
    H.save_heard(tmp_path, "aa", h)
    return out, [s["words"][0]["start"] for s in h["segs"]]


def test_a_different_edit_is_timed_line_by_line_in_every_form(tmp_path):
    out, sung = another_edit(tmp_path)
    before = (out / "aa.lrc").read_text("utf-8")
    assert E.fix_edits(tmp_path, Client([]), log=lambda *_: None) == {"aa": "own"}
    for form in ("", ".roman", ".en"):
        assert times(out / f"aa{form}.lrc") == pytest.approx(sung, abs=0.6)
    assert [s for _, s in parse_lrc((out / "aa.lrc").read_text("utf-8"))] == SONG
    assert (tmp_path / ".saics" / "lyrics-before-timing" / "aa.lrc").read_text("utf-8") == before
    e = load_index(tmp_path)["aa"]
    assert e["timed_by_ear"] == "lines"
    assert e["extras_of"] == sha1((out / "aa.lrc").read_text("utf-8")) != sha1(before)
    assert E.fix_edits(tmp_path, Client([]), log=lambda *_: None) == {}


def test_lines_that_this_edit_leaves_out_go_from_every_form(tmp_path):
    out, _ = another_edit(tmp_path, cut=3)
    E.fix_edits(tmp_path, Client([]), log=lambda *_: None)
    assert [s for _, s in parse_lrc((out / "aa.lrc").read_text("utf-8"))] == SONG[3:]
    for form in (".roman", ".en"):
        assert times(out / f"aa{form}.lrc") == times(out / "aa.lrc")


def test_a_record_of_this_very_edit_is_taken_when_it_fits_better(tmp_path):
    out, sung = another_edit(tmp_path)
    (out / "aa.lrc").write_text(E.to_lrc([(5.0 * k, s) for k, s in enumerate(SONG[:8])]), "utf-8")
    right = {"id": 7, "syncedLyrics": E.to_lrc(list(zip(sung, SONG, strict=True)))}
    assert E.fix_edits(tmp_path, Client([right]), log=lambda *_: None) == {"aa": 7}
    assert [s for _, s in parse_lrc((out / "aa.lrc").read_text("utf-8"))] == SONG
    assert load_index(tmp_path)["aa"]["record_id"] == 7


def test_edits_leave_lyrics_in_time_other_words_and_overrides_alone(tmp_path):
    other = ["nothing here is the same as " + w for w in "abcdefghijklmn"]
    for k, (lines, start, index) in enumerate([
        (SONG, 10.6, {}), (other, 71.8, {}), (SONG, 71.8, {"status": "override"}),
    ]):  # fmt: skip
        sub = tmp_path / str(k)
        out = existing(sub, **index)
        before = (out / "aa.lrc").read_text("utf-8")
        H.save_heard(sub, "aa", heard(lines, start=start))
        assert E.fix_edits(sub, Client([]), log=lambda *_: None) == {}
        assert (out / "aa.lrc").read_text("utf-8") == before


def test_a_steady_shift_is_enough_when_most_of_the_song_was_not_heard(tmp_path):
    long = [f"{a} {s}" for a in ("first", "second", "third", "fourth", "fifth") for s in TEXT]
    long += [f"never heard words number {w} at all here" for w in TEXT * 10]
    out = existing(tmp_path, lines=long)
    H.save_heard(tmp_path, "aa", heard(long[:50], start=30.0))
    assert E.fix_edits(tmp_path, Client([]), log=lambda *_: None) == {"aa": "own"}
    got = times(out / "aa.lrc")
    assert len(got) == len(long)
    assert got[0] == pytest.approx(30, abs=0.6) and got[-1] == pytest.approx(626, abs=2)


def test_a_lone_line_where_nobody_sings_goes():
    lines = [(10.0, "a"), (14.0, "b"), (40.0, "c"), (70.0, "d"), (74.0, "e"), (100.0, "f")]
    assert E._no_strays(lines, [10.1, 14.2, 70.1, 74.0, 101.0]) == [x for x in lines if x[1] != "c"]


def test_lines_before_a_cut_intro_go_instead_of_piling_up_at_the_start(tmp_path):
    out = existing(tmp_path)
    H.save_heard(tmp_path, "aa", {**heard(SONG), "segs": segs(SONG, start=-10.0)[3:]})
    assert list(E.fix_timing(tmp_path, log=lambda *_: None)) == ["aa"]
    for form in ("", ".roman", ".en"):
        got = times(out / f"aa{form}.lrc")
        assert len(got) == len(SONG) - 2 and got[1] > 2  # two lines were over before 0:00


# Telugu: Whisper misspells the vowels, so whole words don't match
TE = ["కమల వదన రమణి", "పడవ నడిపె మనిషి", "గగన వీధి మెరుపు", "చలన గమన తరుణి", "జలధి తీర నగరి",
      "దివిన వెలిగె రవి", "బడికి కదిలె సుధ", "మరల మురిసె లలిత", "సరస వచన జవరి", "హరిత వనపు పికము"]  # fmt: skip
MISHEARD = str.maketrans("ిీుెే", "ాోాిా")


def misheard(lines, **k):
    return segs([s.translate(MISHEARD) for s in lines], **k)


def test_telugu_matches_by_its_consonants():
    rows = [(14.0 + 4 * k, s) for k, s in enumerate(TE)]
    f = E.fit(rows, misheard(TE))
    assert E.fits(f)
    assert [s for _, s in f["lines"]] == TE
    assert [t for t, _ in f["lines"]] == pytest.approx([10 + 4 * k for k in range(10)], abs=0.6)


def test_another_telugu_song_does_not_fit():
    other = ["నీలి మేఘం తాకే గాలి", "ఎవరో పిలిచే రాగం ఇది", "నువ్వు నేను కలిసే చోటు"] * 3
    assert not E.fits(E.fit([(10.0 + 4 * k, s) for k, s in enumerate(other)], misheard(TE)))


def test_a_cut_in_the_middle_is_followed_and_the_cut_lines_go():
    extra = ["నీలి మేఘం తాకే గాలి", "ఎవరో పిలిచే రాగం ఇది"]
    record = [*TE[:5], *extra, *TE[5:]]
    f = E.fit([(10.0 + 4 * k, s) for k, s in enumerate(record)], misheard(TE))
    assert E.fits(f)
    assert [s for _, s in f["lines"]] == TE
    assert [t for t, _ in f["lines"]] == pytest.approx([10 + 4 * k for k in range(10)], abs=0.6)


def test_telugu_lines_that_were_not_heard_keep_the_records_place():
    chorus = ["నీలి మేఘం తాకే గాలి", "ఎవరో పిలిచే రాగం ఇది"]
    record = [*TE[:3], *chorus, *TE[3:6], *chorus, *TE[6:], *chorus, *chorus, *chorus]
    said = misheard(record, start=10.0)
    heard_only = [g for g, s in zip(said, record, strict=True) if s in TE]
    f = E.fit([(14.0 + 4 * k, s) for k, s in enumerate(record)], heard_only)
    assert E.fits(f)
    assert [s for _, s in f["lines"]] == record
    assert f["lines"][-1][0] == pytest.approx(10 + 4 * (len(record) - 1), abs=0.6)


# ── a song in two languages whose lyrics leave one out ──


def two_languages(gap=True):
    en = [{**s, "lang": "en"} for s in segs(TEXT[:3], 10.0) + segs(TEXT[3:5], 60.0)]
    ja = [
        {**s, "lang": "ja"} for s in segs(["迷う 暗い 街 の 中", "明かり を 探す 僕 ら"], 30.0, 5.0)
    ]
    return sorted(en + (ja if gap else []), key=lambda s: s["words"][0]["start"])


ROWS = [(10.0, TEXT[0]), (14.0, TEXT[1]), (18.0, TEXT[2]), (60.0, TEXT[3]), (64.0, TEXT[4])]


def test_a_verse_in_another_language_is_added_where_no_line_is():
    got = E.fill(ROWS, two_languages())
    assert [t for t, _ in got] == sorted(t for t, _ in got)
    assert [s for _, s in got if s.isascii() and s] == [s for _, s in ROWS]
    added = [(t, s) for t, s in got if s and not s.isascii()]
    assert [round(t) for t, _ in added] == [30, 35]


def test_nothing_is_added_without_a_gap_in_one_language_or_when_unsure():
    assert E.fill(ROWS, two_languages(gap=False)) is None
    close = [*ROWS[:3], (29.0, "a"), (32.0, "b"), (36.0, "c"), *ROWS[3:]]
    assert E.fill(close, two_languages()) is None
    unsure = [
        {**s, "words": [{**w, "probability": 0.5} for w in s["words"]]} if s["lang"] == "ja" else s
        for s in two_languages()
    ]
    assert E.fill(ROWS, unsure) is None
    english = [{**s, "lang": "en"} for s in two_languages()]
    assert E.fill(ROWS, english) is None


def test_the_second_language_goes_into_the_file_and_the_old_one_is_kept(tmp_path):
    from saics.lyrics import to_lrc

    s = existing(tmp_path)
    tid = "aa"
    p = s / f"{tid}.lrc"
    p.write_text(to_lrc(ROWS), "utf-8")
    before = p.read_text("utf-8")
    H.save_heard(tmp_path, tid, {"lang": "en", "heard_in": ["en", "ja"], "conf": 0.95, "sec": 90.0,
                                 "windows": [], "segs": two_languages()})  # fmt: skip
    assert E.add_languages(tmp_path, log=lambda *_: None) == {tid: "lines"}
    assert p.read_text("utf-8").startswith(E.PARTLY)
    assert (s.parent / "lyrics-before-languages" / p.name).read_text("utf-8") == before
    assert E.add_languages(tmp_path, log=lambda *_: None) == {}  # once


def test_a_verse_is_judged_as_a_whole_so_it_does_not_come_out_in_pieces():
    mixed = [
        {**s, "words": [{**w, "probability": 0.7} for w in s["words"]]}
        if s["text"].startswith("明かり")
        else s
        for s in two_languages()
    ]
    got = E.fill(ROWS, mixed)
    assert sum(not s.isascii() for _, s in got) == 2


def test_a_transcript_that_already_has_both_languages_is_left_alone(tmp_path):
    from saics.lyrics import to_lrc

    s = existing(tmp_path, source="heard", status="heard")
    p = s / "aa.lrc"
    new = {"lang": "en", "heard_in": ["en", "ja"], "conf": 0.95, "sec": 90.0, "windows": [],
           "segs": two_languages()}  # fmt: skip
    H.save_heard(tmp_path, "aa", new)
    both = E.BY_EAR + "\n" + to_lrc([*ROWS, (70.0, "迷う暗い街"), (75.0, "明かりを探す")])
    p.write_text(both, "utf-8")
    assert E.add_languages(tmp_path, log=lambda *_: None) == {}
    p.write_text(E.BY_EAR + "\n" + to_lrc(ROWS), "utf-8")
    assert E.add_languages(tmp_path, log=lambda *_: None) == {"aa": "again"}


def _own(tmp_path, segs, langs):
    from saics.lyrics import to_lrc

    s = existing(tmp_path, source="heard", status="heard")
    (s / "aa.lrc").write_text(E.BY_EAR + "\n" + to_lrc(ROWS), "utf-8")
    h = {"lang": langs[0], "heard_in": langs, "conf": 0.95, "sec": 90.0, "windows": [],
         "segs": segs}  # fmt: skip
    H.save_heard(tmp_path, "aa", h)
    return E.add_languages(tmp_path, log=lambda *_: None)


def test_a_stray_line_in_another_language_does_not_rewrite_a_transcript(tmp_path):
    segs = two_languages()
    en, ja = [s for s in segs if s["lang"] == "en"], [s for s in segs if s["lang"] == "ja"]
    assert _own(tmp_path, [*en, ja[0]], ["en", "ja"]) == {}


def test_hindi_heard_as_nepali_is_hindi(tmp_path):
    segs = [{**s, "lang": {"en": "hi", "ja": "ne"}[s["lang"]]} for s in two_languages()]
    assert _own(tmp_path, segs, ["hi", "ne"]) == {}
    assert H.sung_languages([(0.0, {"ne": 0.9, "hi": 0.1})]) == ["hi"]


def test_a_name_sung_over_and_over_is_not_a_verse(tmp_path):
    en = [s for s in two_languages() if s["lang"] == "en"]
    name = [{**s, "lang": "ja"} for s in segs(["inna sona", "inna sona"], 30.0, 5.0)]
    assert _own(tmp_path, [*en, *name], ["en", "ja"]) == {}
