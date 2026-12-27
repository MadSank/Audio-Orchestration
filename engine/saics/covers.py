"""Album covers for the PC listening room: one per song group, saved once in `.saics/covers/`.

iTunes Search gives the album artwork; when it has nothing that surely matches, Deezer gives the
artist's picture; otherwise the song gets no cover (the app draws a sleeve). Only a song's title
and artist leave the PC. A missing cover beats a wrong one: a search without an artist only counts
when the title matches and the length is within 10%.
"""

from __future__ import annotations

import hashlib
import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

from saics.lyrics import _cover, _overlap, _strip_versions, _tokens, _write_atomic, query_for

USER_AGENT = "SAICS cover fetcher (personal music player)"
INDEX = "index.json"
LENGTH_TOLERANCE = 0.10


class CoverUnavailable(RuntimeError):
    """A cover service could not be reached (network error, timeout, server error)."""


class CoverMissing(CoverUnavailable):
    """The service answered, but it doesn't have this picture (any more)."""


class CoverClient:
    """iTunes Search and Deezer, one request at a time, at least `pause_s` apart."""

    def __init__(self, opener=urllib.request.urlopen, timeout_s: float = 10, pause_s: float = 0.5):
        self.opener, self.timeout_s, self.pause_s = opener, timeout_s, pause_s
        self._last = 0.0

    def _fetch(self, url: str) -> bytes:
        wait = self._last + self.pause_s - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with self.opener(req, timeout=self.timeout_s) as r:
                return r.read()
        except urllib.error.HTTPError as e:
            kind = CoverMissing if e.code in (404, 410) else CoverUnavailable
            raise kind(f"{urllib.parse.urlsplit(url).netloc} answered {e.code}") from e
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as e:
            raise CoverUnavailable(f"{urllib.parse.urlsplit(url).netloc} unreachable: {e}") from e
        finally:
            self._last = time.monotonic()

    def _json(self, url: str):
        try:
            return json.loads(self._fetch(url).decode("utf-8"))
        except ValueError as e:  # an error page in place of an answer
            host = urllib.parse.urlsplit(url).netloc
            raise CoverUnavailable(f"{host} sent something unreadable") from e

    def itunes(self, term: str) -> list[dict]:
        q = urllib.parse.urlencode({"term": term, "entity": "song", "limit": 5})
        out = self._json("https://itunes.apple.com/search?" + q)
        return out.get("results", []) if isinstance(out, dict) else []

    def deezer_artist(self, name: str) -> str | None:
        q = urllib.parse.urlencode({"q": name, "limit": 1})
        out = self._json("https://api.deezer.com/search/artist?" + q)
        data = out.get("data") if isinstance(out, dict) else None
        if not data:
            return None
        top = data[0]
        if _overlap(_tokens(name), _tokens(top.get("name"))) < 0.5:
            return None
        return top.get("picture_xl") or top.get("picture_big")

    def download(self, url: str) -> bytes:
        return self._fetch(url)


def pick_itunes(
    results: list[dict], title: str, artist: str | None, duration_s: float
) -> dict | None:
    """The result that is surely this song, closest in length; None when none is."""
    want = _tokens(title)
    ok = []
    for r in results:
        have = _tokens(_strip_versions(r.get("trackName") or ""))
        secs = (r.get("trackTimeMillis") or 0) / 1000
        if artist:
            if (
                _overlap(_tokens(artist), _tokens(r.get("artistName"))) < 0.5
                or _cover(want, have) < 0.6
            ):
                continue
        else:
            if (
                not want
                or have != want
                or not duration_s
                or abs(secs - duration_s) > LENGTH_TOLERANCE * duration_s
            ):
                continue
        ok.append((abs(secs - duration_s) if duration_s else 0.0, r))
    return min(ok, key=lambda x: x[0])[1] if ok else None


def _art_600(url: str) -> str:
    return re.sub(r"/\d+x\d+(bb)?\.(jpg|png)$", r"/600x600\1.\2", url)


def _key(group: str) -> str:
    """A file name for the group. Titles in other scripts would all come out as underscores, so a
    name that had to change gets a few letters of its own."""
    safe = re.sub(r"[^A-Za-z0-9_-]", "_", group)
    return safe if safe == group else f"{safe}-{hashlib.sha1(group.encode()).hexdigest()[:8]}"


def _groups(folder: Path) -> list[tuple[str, list[str], str, float]]:
    """(group key, its track ids, the file to name it by, that file's length) per song group."""
    s = Path(folder) / ".saics"
    lib = json.loads((s / "library.json").read_text("utf-8"))
    groups: dict[str, list[dict]] = {}
    for t in lib.get("tracks", []):
        if t.get("class", "music") == "music":
            groups.setdefault(t.get("group") or t["id"], []).append(t)
    out = []
    for g, ts in groups.items():
        main = next((t for t in ts if t.get("version") == "original"), ts[0])
        p = s / "tracks" / f"{main['id']}.json"
        dur = (
            json.loads(p.read_text("utf-8")).get("track", {}).get("duration_s")
            if p.exists()
            else None
        )
        out.append(
            (_key(g), [t["id"] for t in ts], main["file"].replace("\\", "/"), float(dur or 0))
        )
    return out


def fetch_covers(folder: Path, client, force: bool = False, log=print) -> dict:
    """Fill `.saics/covers/` (resumable: the index is saved after every song group)."""
    out = Path(folder) / ".saics" / "covers"
    out.mkdir(parents=True, exist_ok=True)
    ip = out / INDEX
    index = json.loads(ip.read_text("utf-8")) if ip.exists() else {}
    counts = {"itunes": 0, "deezer": 0, "none": 0, "skipped": 0}
    for key, ids, file, dur in _groups(folder):
        if not force and all(i in index for i in ids):
            counts["skipped"] += 1
            continue
        title, artist = query_for(file)
        term = f"{artist} {title}" if artist else title
        entry = {"file": None, "source": "none", "query": term}
        hit = pick_itunes(client.itunes(term), title, artist, dur) if title else None
        url = _art_600(hit["artworkUrl100"]) if hit and hit.get("artworkUrl100") else None
        source = "itunes" if url else None
        if not url and artist:
            url, source = client.deezer_artist(artist), "deezer"
        try:
            picture = client.download(url) if url else None
        except CoverMissing:
            picture = None
        if picture:
            (out / f"{key}.jpg").write_bytes(picture)
            entry = {"file": f"{key}.jpg", "source": source, "query": term}
        counts[entry["source"]] += 1
        for i in ids:
            index[i] = dict(entry)
        _write_atomic(ip, json.dumps(index, ensure_ascii=False, indent=1))
        log(f"{entry['source']:>6}  {term}")
    return counts
