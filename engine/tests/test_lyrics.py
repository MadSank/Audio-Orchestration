from saics.lyrics import classify, parse_lrc, pick_match, query_for, to_lrc


def test_parse_lrc_offset_multi_stamps_and_tags():
    t = "[ar:X]\n[offset:+500]\n[00:10.00][00:20.50]Hello\n[00:15.00]\n"
    assert parse_lrc(t) == [(9.5, "Hello"), (14.5, ""), (20.0, "Hello")]


def test_parse_lrc_formats_and_junk():
    t = "plain line\n[01:02.345] a \n[00:03]b\n[00:04:50]c\n[length: 3:00]\n"
    assert parse_lrc(t) == [(3.0, "b"), (4.5, "c"), (62.345, "a")]
    assert parse_lrc("[offset:-1000]\n[00:01.00]x") == [(2.0, "x")]
    assert parse_lrc("[offset:+3000]\n[00:01.00]x") == [(0.0, "x")]  # never before the start


def test_round_trip():
    lines = [(1.25, "a"), (62.0, "b")]
    assert parse_lrc(to_lrc(lines)) == lines


def test_query_for_strips_junk_and_versions():
    assert query_for("KAZENE - KAMIKO (Official Music Video) [slowed + reverb].mp3") == (
        "KAMIKO",
        "KAZENE",
    )
    assert query_for("Sad Parade Lyrics.mp3") == ("Sad Parade", None)
    assert query_for("sub/folder/Song Name (Nightcore).mp3") == ("Song Name", None)


REC = dict(id=1, trackName="KAMIKO", artistName="KAZENE", duration=184.0, instrumental=False,
           syncedLyrics="[00:01.00]x", plainLyrics="x")  # fmt: skip


def test_pick_match_accepts_close_duration_and_title():
    assert pick_match([REC], "KAMIKO", "KAZENE", 185.5)["id"] == 1


def test_pick_match_rejects_wrong_artist_same_length():
    assert pick_match([dict(REC, artistName="Someone Else")], "KAMIKO", "KAZENE", 184.0) is None


def test_pick_match_rejects_far_duration_unsynced_and_instrumental():
    assert pick_match([dict(REC, duration=190.0)], "KAMIKO", None, 184.0) is None
    assert pick_match([dict(REC, syncedLyrics=None)], "KAMIKO", None, 184.0) is None
    assert pick_match([dict(REC, instrumental=True)], "KAMIKO", None, 184.0) is None


def test_pick_match_rejects_other_title():
    assert pick_match([dict(REC, trackName="KAMIKO KAMIKO REMIX PARTY")], "KAMIKO", None, 184.0)
    assert pick_match([dict(REC, trackName="Idol")], "KAMIKO", None, 184.0) is None


def test_pick_match_tie_is_doubtful():
    assert (
        pick_match([REC, dict(REC, id=2, syncedLyrics="[00:02.00]y")], "KAMIKO", None, 184) is None
    )


def test_pick_match_identical_tie_takes_lower_id_and_closest_wins():
    assert pick_match([dict(REC, id=7), dict(REC, id=3)], "KAMIKO", None, 184.0)["id"] == 3
    far = dict(REC, id=9, duration=185.5, syncedLyrics="[00:02.00]y")
    assert pick_match([far, REC], "KAMIKO", None, 184.2)["id"] == 1


def test_query_keeps_title_words_groups_would_drop():
    assert query_for("From the Start (Official Video).mp3") == ("From the Start", None)
    assert query_for("Laufey - Song For You ft. Someone.mp3") == ("Song For You", "Laufey")


# ── fetch (Task 2) ──
import io  # noqa: E402
import json  # noqa: E402
import urllib.error  # noqa: E402

import pytest  # noqa: E402

from saics import lyrics as L  # noqa: E402


class FakeNet:
    """Canned LRCLIB: search by query string, get by id; counts requests; can fail on cue."""

    def __init__(self, search=None, records=None, fail_on=None):
        self.search, self.records, self.fail_on, self.urls = (
            search or {},
            records or {},
            fail_on,
            [],
        )

    def __call__(self, req, timeout=None):
        url = req.full_url
        self.urls.append(url)
        assert "SAICS" in req.get_header("User-agent")
        if self.fail_on and len(self.urls) == self.fail_on:
            raise urllib.error.URLError("no network")
        if "/api/search" in url:
            from urllib.parse import parse_qs, urlparse

            q = parse_qs(urlparse(url).query)["q"][0]
            body = self.search.get(q, [])
        else:
            rid = int(url.rsplit("/", 1)[1])
            if rid not in self.records:
                raise urllib.error.HTTPError(url, 404, "nf", {}, io.BytesIO(b""))
            body = self.records[rid]
        return io.BytesIO(json.dumps(body).encode())


def _client(net):
    return L.Lrclib(delay_s=0, opener=net)


def _lib(tmp_path, tracks):
    """tracks: (id, file, duration_s)"""
    s = tmp_path / ".saics"
    (s / "tracks").mkdir(parents=True)
    lib = {"tracks": [{"id": i, "file": f, "class": "music", "group": i, "version": "original"}
                      for i, f, _ in tracks], "groups": {}}  # fmt: skip
    (s / "library.json").write_text(json.dumps(lib), "utf-8")
    for i, f, d in tracks:
        (s / "tracks" / f"{i}.json").write_text(json.dumps({"track": {"id": i, "file": f,
                                                "duration_s": d}}), "utf-8")  # fmt: skip
    return tmp_path


K = dict(REC, syncedLyrics="[00:01.00]one\n[00:02.00]two")


def test_fetch_writes_lrc_and_index(tmp_path):
    folder = _lib(tmp_path, [("t1", "KAZENE - KAMIKO.mp3", 184.5), ("t2", "Nothing Here.mp3", 99)])
    net = FakeNet(search={"KAZENE KAMIKO": [K]})
    counts = L.fetch(folder, _client(net), log=lambda *a: None)
    assert counts["matched"] == 1 and counts["skipped"] == 1
    d = folder / ".saics" / "lyrics"
    assert L.parse_lrc((d / "t1.lrc").read_text("utf-8")) == [(1.0, "one"), (2.0, "two")]
    assert not (d / "t2.lrc").exists()
    idx = json.loads((d / "index.json").read_text("utf-8"))
    assert idx["t1"] == {"file": "KAZENE - KAMIKO.mp3", "source": "lrclib", "record_id": 1,
                         "query": "KAZENE KAMIKO", "anchor": None, "status": "matched"}  # fmt: skip
    assert idx["t2"]["source"] == "none" and idx["t2"]["record_id"] is None


def test_fetch_skips_known_unless_force(tmp_path):
    folder = _lib(tmp_path, [("t1", "KAZENE - KAMIKO.mp3", 184.5)])
    net = FakeNet(search={"KAZENE KAMIKO": [K]})
    L.fetch(folder, _client(net), log=lambda *a: None)
    n = len(net.urls)
    L.fetch(folder, _client(net), log=lambda *a: None)
    assert len(net.urls) == n
    L.fetch(folder, _client(net), force=True, log=lambda *a: None)
    assert len(net.urls) == n + 1


def test_fetch_tries_title_artist_swapped(tmp_path):
    folder = _lib(tmp_path, [("t1", "KAMIKO - KAZENE.mp3", 184.0)])
    net = FakeNet(search={"KAMIKO KAZENE": [K]})
    assert L.fetch(folder, _client(net), log=lambda *a: None)["matched"] == 1


def test_fetch_counts_doubtful_and_instrumental(tmp_path):
    folder = _lib(tmp_path, [("t1", "KAMIKO.mp3", 184.0), ("t2", "Idol.mp3", 200.0)])
    inst = dict(K, id=5, trackName="Idol", duration=200.0, instrumental=True, syncedLyrics=None)
    net = FakeNet(search={"KAMIKO": [K, dict(K, id=2, syncedLyrics="[00:05.00]other")],
                          "Idol": [inst]})  # fmt: skip
    c = L.fetch(folder, _client(net), log=lambda *a: None)
    assert c["doubtful"] == 1 and c["instrumental"] == 1 and c["matched"] == 0


def test_override_id_and_none(tmp_path):
    folder = _lib(tmp_path, [("t1", "Weird Name.mp3", 184.0), ("t2", "KAZENE - KAMIKO.mp3", 184)])
    (folder / ".saics" / "lyrics_overrides.csv").write_text(
        "# file,record id or none\nWeird Name.mp3,42\nKAZENE - KAMIKO.mp3,none\n", "utf-8"
    )
    net = FakeNet(search={"KAZENE KAMIKO": [K]}, records={42: dict(K, id=42)})
    c = L.fetch(folder, _client(net), log=lambda *a: None)
    assert c["override"] == 2
    d = folder / ".saics" / "lyrics"
    idx = json.loads((d / "index.json").read_text("utf-8"))
    assert idx["t1"]["source"] == "override" and idx["t1"]["record_id"] == 42
    assert (d / "t1.lrc").exists()
    assert idx["t2"]["source"] == "none" and not (d / "t2.lrc").exists()
    assert not any("search" in u for u in net.urls)


def test_overrides_saved_by_excel_or_powershell_keep_their_first_line(tmp_path):
    p = tmp_path / "lyrics_overrides.csv"
    p.write_text("One.mp3,42\nTwo.mp3,none\n", "utf-8-sig")
    assert L.read_overrides(p) == {"One.mp3": 42, "Two.mp3": "none"}


def test_override_none_removes_earlier_lyrics(tmp_path):
    folder = _lib(tmp_path, [("t1", "KAZENE - KAMIKO.mp3", 184.5)])
    net = FakeNet(search={"KAZENE KAMIKO": [K]})
    L.fetch(folder, _client(net), log=lambda *a: None)
    (folder / ".saics" / "lyrics_overrides.csv").write_text("KAZENE - KAMIKO.mp3,none\n", "utf-8")
    L.fetch(folder, _client(net), log=lambda *a: None)
    assert not (folder / ".saics" / "lyrics" / "t1.lrc").exists()


def test_network_error_keeps_progress(tmp_path):
    folder = _lib(tmp_path, [("t1", "KAZENE - KAMIKO.mp3", 184.5), ("t2", "Other.mp3", 100)])
    net = FakeNet(search={"KAZENE KAMIKO": [K]}, fail_on=2)
    msgs = []
    c = L.fetch(folder, _client(net), log=msgs.append)
    assert c["matched"] == 1 and "stopped" in c
    assert any("re-run" in m for m in msgs)
    idx = json.loads((folder / ".saics" / "lyrics" / "index.json").read_text("utf-8"))
    assert set(idx) == {"t1"}
    net.fail_on = None
    L.fetch(folder, _client(net), log=lambda *a: None)
    assert set(json.loads((folder / ".saics" / "lyrics" / "index.json").read_text())) == {
        "t1",
        "t2",
    }


def test_server_error_raises_unavailable():
    def boom(req, timeout=None):
        raise urllib.error.HTTPError(req.full_url, 503, "busy", {}, io.BytesIO(b""))

    with pytest.raises(L.LyricsUnavailable):
        L.Lrclib(delay_s=0, opener=boom).search("x")
    nf = FakeNet()
    assert L.Lrclib(delay_s=0, opener=nf).get(9) is None


def test_index_keyed_by_track_id_not_path(tmp_path):
    folder = _lib(tmp_path, [("t1", "KAZENE - KAMIKO.mp3", 184.5)])
    net = FakeNet(search={"KAZENE KAMIKO": [K]})
    L.fetch(folder, _client(net), log=lambda *a: None)
    folder2 = tmp_path / "again"
    _lib(folder2, [("t1", "renamed/KAMIKO new name.mp3", 184.5), ("t9", "KAZENE - KAMIKO.mp3", 1)])
    import shutil

    shutil.copytree(folder / ".saics" / "lyrics", folder2 / ".saics" / "lyrics")
    n = len(net.urls)
    L.fetch(folder2, _client(net), log=lambda *a: None)
    idx = json.loads((folder2 / ".saics" / "lyrics" / "index.json").read_text("utf-8"))
    assert idx["t1"]["file"] == "renamed/KAMIKO new name.mp3" and idx["t1"]["source"] == "lrclib"
    assert (folder2 / ".saics" / "lyrics" / "t1.lrc").exists()
    assert len(net.urls) == n + 1  # only the new id t9 was looked up
    assert idx["t9"]["source"] == "none"  # its duration doesn't match: not t1's lyrics


# ── retime (Task 3) ──
import numpy as np  # noqa: E402


def _seq(n=200, seed=1):
    return np.random.default_rng(seed).random((12, n))


def test_time_map_recovers_stretch_and_transposition():
    ca = _seq()
    beats_a = np.arange(200) * 0.5
    cb = np.roll(ca, 3, axis=0)  # +3 semitones
    beats_b = np.arange(200) * 0.625  # x1.25 slower
    fmap, conf = L.time_map(ca, beats_a, cb, beats_b)
    assert abs(fmap(40.0) - 50.0) < 0.5 and conf > 0.8


def test_time_map_follows_a_trimmed_intro():
    ca = _seq()
    beats_a = np.arange(200) * 0.5
    cb = ca[:, 8:]  # the version starts 8 beats later in the song
    beats_b = np.arange(192) * 0.5
    fmap, conf = L.time_map(ca, beats_a, cb, beats_b)
    assert abs(fmap(40.0) - 36.0) < 0.6 and conf > 0.7


def test_unrelated_audio_has_low_confidence():
    _, conf = L.time_map(_seq(seed=1), np.arange(200) * 0.5, _seq(seed=2), np.arange(200) * 0.5)
    assert conf < 0.5


def test_retime_drops_lines_outside_version():
    lines = [(-1.0, "neg"), (10.0, "a"), (20.0, "b"), (95.0, "end")]
    fmap = lambda t: t * 2 if t * 2 <= 100 else float("nan")  # noqa: E731
    assert L.retime(lines, fmap) == [(20.0, "a"), (40.0, "b")]


def test_label_rules():
    for ok in ("original", "slowed+reverb", "sped up+nightcore", "lyrics", "8d", "vinyl"):
        assert L.can_retime(ok), ok
    for no in ("english", "cover", "slowed+remix", "instrumental", "cover+ai cover", "extended"):
        assert not L.can_retime(no), no


def _song(v):
    return "Same Song" + ("" if v == "original" else " (" + v.replace("+", " ") + ")") + ".mp3"


def _group_lib(tmp_path, members, chroma, beats):
    """members: (id, version); chroma/beats: dict id -> array. First member is the anchor."""
    s = tmp_path / ".saics"
    (s / "tracks").mkdir(parents=True)
    (s / "features").mkdir()
    (s / "lyrics").mkdir()
    lib = {"tracks": [{"id": i, "file": _song(v), "class": "music", "group": "g", "version": v}
                      for i, v in members],
           "groups": {"g": {"name": "g", "tracks": [{"id": i, "version": v} for i, v in members]}}}  # fmt: skip
    (s / "library.json").write_text(json.dumps(lib), "utf-8")
    for i, v in members:
        (s / "tracks" / f"{i}.json").write_text(json.dumps({"track": {"id": i, "file": _song(v),
            "duration_s": float(beats[i][-1] + 1)}, "beats": list(beats[i])}), "utf-8")  # fmt: skip
        np.savez(s / "features" / f"{i}.npz", chroma=chroma[i])
    a, va = members[0]
    (s / "lyrics" / f"{a}.lrc").write_text("[00:10.00]ten\n[00:40.00]forty\n", "utf-8")
    (s / "lyrics" / "index.json").write_text(json.dumps({a: {"file": _song(va), "source": "lrclib",
        "record_id": 1, "query": "q", "anchor": None, "status": "matched"}}), "utf-8")  # fmt: skip
    return tmp_path


def test_retime_versions_writes_slowed_version(tmp_path):
    ca = _seq()
    folder = _group_lib(tmp_path, [("a", "original"), ("b", "slowed+reverb")],
                        {"a": ca, "b": np.roll(ca, 2, axis=0)},
                        {"a": np.arange(200) * 0.5, "b": np.arange(200) * 0.625})  # fmt: skip
    assert L.retime_versions(folder, min_conf=0.7, log=lambda *a: None) == 1
    got = L.parse_lrc((folder / ".saics" / "lyrics" / "b.lrc").read_text("utf-8"))
    assert [s for _, s in got] == ["ten", "forty"] and abs(got[1][0] - 50.0) < 0.5
    idx = L.load_index(folder)
    assert idx["b"]["source"] == "retimed" and idx["b"]["anchor"] == "a"


def test_retime_versions_never_crosses_language(tmp_path):
    ca = _seq()
    folder = _group_lib(tmp_path, [("a", "original"), ("b", "english")], {"a": ca, "b": ca},
                        {"a": np.arange(200) * 0.5, "b": np.arange(200) * 0.5})  # fmt: skip
    assert L.retime_versions(folder, min_conf=0.7, log=lambda *a: None) == 0
    assert not (folder / ".saics" / "lyrics" / "b.lrc").exists()


def test_retime_versions_skips_poor_alignment(tmp_path):
    folder = _group_lib(tmp_path, [("a", "original"), ("b", "nightcore")],
                        {"a": _seq(seed=1), "b": _seq(seed=5)},
                        {"a": np.arange(200) * 0.5, "b": np.arange(200) * 0.4})  # fmt: skip
    assert L.retime_versions(folder, min_conf=0.7, log=lambda *a: None) == 0
    assert "b" not in L.load_index(folder)


def test_write_atomic_retries_a_briefly_locked_file(tmp_path, monkeypatch):
    import os

    real, calls = os.replace, []

    def flaky(a, b):
        calls.append(1)
        if len(calls) < 3:
            raise PermissionError(5, "Access is denied")
        real(a, b)

    monkeypatch.setattr(os, "replace", flaky)
    monkeypatch.setattr(L.time, "sleep", lambda s: None)
    L._write_atomic(tmp_path / "x.json", "{}")
    assert (tmp_path / "x.json").read_text() == "{}" and len(calls) == 3


def test_retime_versions_needs_the_same_title(tmp_path):
    """A parody re-records the same music (alignment passes) but has other words."""
    ca = _seq()
    folder = _group_lib(tmp_path, [("a", "lyrics"), ("b", "original"), ("c", "slowed+reverb")],
                        {"a": ca, "b": ca, "c": ca},
                        {"a": np.arange(200) * 0.5, "b": np.arange(200) * 0.5,
                         "c": np.arange(200) * 0.6})  # fmt: skip
    lib_p = folder / ".saics" / "library.json"
    lib = json.loads(lib_p.read_text("utf-8"))
    names = {"a": "Harbor Lights - Call Me Back Tonight (Lyrics).mp3",
             "b": "Checkout (Parody of Call Me Back Tonight by the Harbor Lights).mp3",
             "c": "call me back tonight slowed + reverb.mp3"}  # fmt: skip
    for t in lib["tracks"]:
        t["file"] = names[t["id"]]
    lib_p.write_text(json.dumps(lib), "utf-8")
    assert L.retime_versions(folder, min_conf=0.7, log=lambda *a: None) == 1
    assert (folder / ".saics" / "lyrics" / "c.lrc").exists()
    assert not (folder / ".saics" / "lyrics" / "b.lrc").exists()


def test_retime_versions_withdraws_retimes_that_no_longer_qualify(tmp_path):
    ca = _seq()
    folder = _group_lib(tmp_path, [("a", "original"), ("b", "slowed")], {"a": ca, "b": ca},
                        {"a": np.arange(200) * 0.5, "b": np.arange(200) * 0.6})  # fmt: skip
    d = folder / ".saics" / "lyrics"
    (d / "b.lrc").write_text("[00:01.00]wrong\n", "utf-8")
    idx = L.load_index(folder)
    idx["b"] = {"file": "x", "source": "retimed", "record_id": 1, "query": "", "anchor": "gone",
                "status": "retimed"}  # fmt: skip
    (d / "index.json").write_text(json.dumps(idx), "utf-8")
    lib_p = folder / ".saics" / "library.json"
    lib = json.loads(lib_p.read_text("utf-8"))
    lib["tracks"][1]["file"] = "A Different Song (slowed).mp3"
    lib_p.write_text(json.dumps(lib), "utf-8")
    assert L.retime_versions(folder, min_conf=0.7, log=lambda *a: None) == 0
    assert not (d / "b.lrc").exists() and "b" not in L.load_index(folder)


def test_tie_with_the_same_words_is_not_doubtful():
    a = dict(REC, id=4, syncedLyrics="[00:01.00]Hello, world!\n[00:03.00]Again")
    b = dict(REC, id=2, syncedLyrics="[00:01.10]hello world\n[00:03.05]again\n")
    assert pick_match([a, b], "KAMIKO", None, 184.0)["id"] == 2
    c = dict(REC, id=1, syncedLyrics="[00:01.00]Totally different words\n[00:03.00]here")
    assert pick_match([a, c], "KAMIKO", None, 184.0) is None


def test_tie_whose_timings_disagree_stays_doubtful():
    a = dict(REC, id=4, syncedLyrics="[00:01.00]hello\n[00:03.00]again")
    b = dict(REC, id=2, syncedLyrics="[00:06.00]hello\n[00:08.00]again")
    assert pick_match([a, b], "KAMIKO", None, 184.0) is None


def test_no_artist_name_needs_the_record_to_explain_the_file_name():
    rec = dict(REC, trackName="Starglow", artistName="Mara Solis", duration=190.0)
    other = dict(REC, trackName="Starglow", artistName="Someone Else", duration=190.0)
    assert pick_match([rec], "Mara solis Starglow Perfectly", None, 190.0)["id"] == 1
    assert pick_match([other], "Mara solis Starglow Perfectly", None, 190.0) is None
    assert pick_match(
        [dict(REC, trackName="Natsuzora", artistName="Mori Hikaru")], "Natsuzora", None, 184
    )


def test_fetch_retries_with_shorter_queries_when_nothing_found(tmp_path):
    folder = _lib(tmp_path, [("t1", "Mara solis Starglow Perfectly.mp3", 190.0)])
    rec = dict(K, trackName="Starglow", artistName="Mara Solis", duration=190.0)
    net = FakeNet(search={"Mara solis Starglow": [rec]})
    c = L.fetch(folder, _client(net), log=lambda *a: None)
    assert c["matched"] == 1
    assert L.load_index(folder)["t1"]["query"] == "Mara solis Starglow"


def test_shorter_queries():
    assert L.fallback_queries("Mara solis Starglow Perfectly", None) == [
        "Mara solis Starglow", "Mara solis"]  # fmt: skip
    assert L.fallback_queries("Desert Motel", "Kestrels") == ["Desert Motel"]
    assert L.fallback_queries("Sad", None) == []


def test_mashups_get_no_lyrics(tmp_path):
    folder = _lib(tmp_path, [("t1", "Paper Wings x Restless.mp3", 200.0)])
    net = FakeNet(
        search={"Paper Wings x Restless": [dict(K, trackName="Paper Wings", duration=200)]}
    )
    c = L.fetch(folder, _client(net), log=lambda *a: None)
    assert c["matched"] == 0 and net.urls == []


def test_weaker_evidence_needs_a_closer_length(tmp_path):
    rec = dict(K, trackName="Rogue", artistName="Nora Vey", duration=191.0)
    folder = _lib(tmp_path, [("t1", "Nora Vey - Rogue (cover).mp3", 192.7),
                             ("t2", "Nora Vey - Rogue.mp3", 192.7),
                             ("t3", "Nora Vey - Rogue (cover) 2.mp3", 191.4)])  # fmt: skip
    net = FakeNet(search={"Nora Vey Rogue": [rec], "Nora Vey Rogue 2": [rec]})
    L.fetch(folder, _client(net), log=lambda *a: None)
    idx = L.load_index(folder)
    assert idx["t1"]["status"] == "skipped"  # a cover 1.7 s off: no
    assert idx["t2"]["status"] == "matched"  # the original 1.7 s off: yes
    assert idx["t3"]["status"] == "matched"  # a cover 0.4 s off: yes


def test_fallback_match_needs_a_closer_length(tmp_path):
    rec = dict(K, trackName="Starglow", artistName="Mara Solis", duration=190.0)
    folder = _lib(tmp_path, [("t1", "Mara solis Starglow Perfectly.mp3", 191.8)])
    net = FakeNet(search={"Mara solis Starglow": [rec]})
    assert L.fetch(folder, _client(net), log=lambda *a: None)["matched"] == 0


@pytest.mark.parametrize(
    "name,want",
    [
        (
            "x2mate.com - KAZENE「空のまにまに」Official Music Video (128 kbps).mp3",
            ("空のまにまに", "KAZENE"),
        ),
        ("KAZENEソラネOfficial Music Video.mp3", ("ソラネ", "KAZENE")),
        ("KAZENE月を追いかけるジャズアレンジcover.mp3", ("月を追いかける", "KAZENE")),
        (
            "Neeli Merupu Full Video Song Chandrakala  Ravi kiran,Srinivas Hits  Swara Tunes.mp3",
            ("Neeli Merupu", None),
        ),
        (
            "Mera Sapna Lyric Video Riya Kapoor Kabir Roy Mehta S.K. Verma Arun Sethi.mp3",
            ("Mera Sapna", None),
        ),
        ("Dil Se Kaho (Slowed  Reverb).mp3", ("Dil Se Kaho", None)),
        ("from-downloads/Leo Hart - Gold Rush (Lyrics).mp3", ("Gold Rush", "Leo Hart")),
    ],
)
def test_query_for_names_in_other_languages(name, want):
    assert query_for(name) == want


def test_own_script_wins_a_tie_across_scripts():
    deva = "[00:10.00]अच्छा चलता हूँ\n[00:14.00]दुआओं में याद रखना\n"
    latin = "[00:10.00]Accha chalta hoon\n[00:14.00]Duaon mein yaad rakhna\n"
    recs = [
        {"id": 1, "trackName": "Dil Ki Raah", "artistName": "Arun Sethi", "duration": 289,
         "syncedLyrics": latin},
        {"id": 2, "trackName": "Dil Ki Raah", "artistName": "Arun Sethi", "duration": 289,
         "syncedLyrics": deva},
    ]  # fmt: skip
    status, rec = classify(recs, "Dil Ki Raah", "Arun Sethi", 289.0)
    assert status == "matched" and rec["id"] == 2


def test_two_different_own_script_lyrics_stay_doubtful():
    a = "[00:10.00]अच्छा चलता हूँ\n"
    b = "[00:10.00]चाँद जैसे छुप गया है\n"
    recs = [
        {"id": 1, "trackName": "X", "artistName": "Y", "duration": 200, "syncedLyrics": a},
        {"id": 2, "trackName": "X", "artistName": "Y", "duration": 200, "syncedLyrics": b},
    ]
    assert classify(recs, "X", "Y", 200.0)[0] == "doubtful"


def test_a_version_label_glued_to_a_japanese_title_is_no_artist():
    assert query_for("Nightcore藍色 (Aiiro).mp3")[1] is None


def test_parse_lrc_drops_word_stamps_and_reads_lone_cr():
    from saics.lyrics import parse_lrc

    assert parse_lrc("[00:01.00]<00:01.00>he <00:01.50>llo <00:02.00>\r[00:02.00]b") == [
        (1.0, "he llo"),
        (2.0, "b"),
    ]
