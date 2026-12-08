import json
from pathlib import Path

import pytest

from saics.covers import CoverUnavailable, fetch_covers, pick_itunes


def hit(title, artist, secs, art="https://x/100x100bb.jpg"):
    return {
        "trackName": title,
        "artistName": artist,
        "trackTimeMillis": int(secs * 1000),
        "artworkUrl100": art,
    }


class FakeClient:
    def __init__(self, itunes=None, deezer=None, fail_on=None):
        self.itunes_hits = itunes or {}
        self.deezer_hits = deezer or {}
        self.fail_on = fail_on
        self.terms: list[str] = []
        self.downloads: list[str] = []

    def itunes(self, term):
        self.terms.append(term)
        if self.fail_on and self.fail_on in term:
            raise CoverUnavailable("down")
        return self.itunes_hits.get(term, [])

    def deezer_artist(self, name):
        return self.deezer_hits.get(name)

    def download(self, url):
        self.downloads.append(url)
        return b"JPEG" + url.encode()


def library(tmp_path, tracks):
    """tracks: (id, file, group, duration_s)"""
    s = tmp_path / ".saics"
    (s / "tracks").mkdir(parents=True)
    lib = {
        "tracks": [
            {"id": i, "file": f, "group": g, "class": "music", "version": "original"}
            for i, f, g, _ in tracks
        ]
    }
    (s / "library.json").write_text(json.dumps(lib), "utf-8")
    for i, _, _, d in tracks:
        (s / "tracks" / f"{i}.json").write_text(json.dumps({"track": {"duration_s": d}}), "utf-8")
    return s


def index(s: Path) -> dict:
    return json.loads((s / "covers" / "index.json").read_text("utf-8"))


def test_picks_the_matching_song():
    rs = [hit("Breeze", "Someone Else", 140), hit("Breeze (feat. jun vale)", "Silvr Kidd", 140)]
    assert pick_itunes(rs, "Breeze", "Silvr Kidd", 141)["artistName"] == "Silvr Kidd"


def test_title_only_needs_matching_length():
    assert (
        pick_itunes([hit("Breeze", "A", 200), hit("Breeze", "B", 145)], "Breeze", None, 140)[
            "artistName"
        ]
        == "B"
    )
    assert pick_itunes([hit("Breeze", "A", 200)], "Breeze", None, 140) is None


def test_artwork_url_is_600(tmp_path):
    s = library(tmp_path, [("t1", "Silvr Kidd - Breeze.mp3", "g1", 140)])
    c = FakeClient(itunes={"Silvr Kidd Breeze": [hit("Breeze", "Silvr Kidd", 140)]})
    fetch_covers(tmp_path, c, log=lambda *_: None)
    assert c.downloads == ["https://x/600x600bb.jpg"]
    assert index(s)["t1"]["source"] == "itunes"


def test_falls_back_to_deezer_artist_picture(tmp_path):
    s = library(tmp_path, [("t1", "Silvr Kidd - Breeze.mp3", "g1", 140)])
    c = FakeClient(deezer={"Silvr Kidd": "https://dz/artist.jpg"})
    fetch_covers(tmp_path, c, log=lambda *_: None)
    e = index(s)["t1"]
    assert e["source"] == "deezer" and (s / "covers" / e["file"]).exists()


def test_no_artist_no_match_is_none(tmp_path):
    s = library(tmp_path, [("t1", "Breeze.mp3", "g1", 140)])
    fetch_covers(tmp_path, FakeClient(), log=lambda *_: None)
    assert index(s)["t1"] == {"file": None, "source": "none", "query": "Breeze"}
    assert [p.name for p in (s / "covers").iterdir()] == ["index.json"]


def test_versions_share_one_cover(tmp_path):
    s = library(
        tmp_path,
        [
            ("t1", "Silvr Kidd - Breeze.mp3", "g1", 140),
            ("t2", "Silvr Kidd - Breeze (slowed).mp3", "g1", 170),
        ],
    )
    c = FakeClient(itunes={"Silvr Kidd Breeze": [hit("Breeze", "Silvr Kidd", 140)]})
    fetch_covers(tmp_path, c, log=lambda *_: None)
    ix = index(s)
    assert len(c.downloads) == 1 and ix["t1"]["file"] == ix["t2"]["file"] == "g1.jpg"


def test_resumes_after_a_network_failure(tmp_path):
    s = library(
        tmp_path,
        [
            ("t1", "Silvr Kidd - Breeze.mp3", "g1", 140),
            ("t2", "Harry Styles - Golden.mp3", "g2", 200),
        ],
    )
    hits = {
        "Silvr Kidd Breeze": [hit("Breeze", "Silvr Kidd", 140)],
        "Harry Styles Golden": [hit("Golden", "Harry Styles", 200)],
    }
    with pytest.raises(CoverUnavailable):
        fetch_covers(tmp_path, FakeClient(itunes=hits, fail_on="Golden"), log=lambda *_: None)
    assert "t1" in index(s) and "t2" not in index(s)
    again = FakeClient(itunes=hits)
    fetch_covers(tmp_path, again, log=lambda *_: None)
    assert again.terms == ["Harry Styles Golden"] and index(s)["t2"]["source"] == "itunes"


def test_writes_only_under_covers(tmp_path):
    library(tmp_path, [("t1", "Silvr Kidd - Breeze.mp3", "g:1/x", 140)])
    before = {p for p in tmp_path.rglob("*")}
    fetch_covers(
        tmp_path,
        FakeClient(itunes={"Silvr Kidd Breeze": [hit("Breeze", "Silvr Kidd", 140)]}),
        log=lambda *_: None,
    )
    new = {p for p in tmp_path.rglob("*")} - before
    cov = tmp_path / ".saics" / "covers"
    assert new and all(p == cov or cov in p.parents for p in new)
    assert (cov / "g_1_x.jpg").exists()
