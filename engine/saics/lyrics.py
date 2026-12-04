"""Time-synced lyrics for the library, from LRCLIB (lrclib.net), kept in `.saics/lyrics/`.

Matching is strict: better no lyrics than wrong ones. A record is used only when it has synced
lyrics, is not marked instrumental, its length is within a couple of seconds of the track, and
its title (and artist, when the file name has one) match the file name.
"""

from __future__ import annotations

import re
import unicodedata
from pathlib import PurePath

from saics.groups import TOKEN, VERSION_MARKERS, clean_stem

STAMP = re.compile(r"\[(\d+):(\d{1,2})(?:[.:](\d{1,3}))?\]")
# Like groups.FILLER but never eats title words ("song", "from ...", "but ..."): it builds a search
# query, not grouping tokens.
FILLER = re.compile(
    r"official\s*(?:music\s*)?(?:video|audio|mv|lyrics?\s*video|visuali[sz]er)?|music\s*video|"
    r"full\s*(?:song|ver(?:sion)?\.?)|\bmv\b|\bhq\b|\bhd\b|\b4k\b|\baudio\b|\bvideo\b|"
    r"\bfeat\b\.?.*?(?=[\(\[\-]|$)|\bft\b\.?.*?(?=[\(\[\-]|$)|"
    r"tiktok(?:\s*(?:version|original))?|\btopic\b",
    re.I,
)
OFFSET = re.compile(r"^\s*\[offset:\s*([+-]?\d+)\s*\]", re.I | re.M)


def parse_lrc(text: str) -> list[tuple[float, str]]:
    """`(seconds, line)` sorted by time. `[offset:+ms]` moves lines earlier (LRC convention);
    a line with several stamps gives one entry per stamp; a stamp with no text is a break."""
    m = OFFSET.search(text)
    shift = int(m.group(1)) / 1000.0 if m else 0.0
    out = []
    for raw in text.splitlines():
        line = raw.strip()
        stamps = []
        while (s := STAMP.match(line)) is not None:
            frac = s.group(3) or "0"
            sec = int(s.group(1)) * 60 + int(s.group(2)) + int(frac) / 10 ** len(frac)
            stamps.append(sec)
            line = line[s.end() :]
        for sec in stamps:
            out.append((round(max(0.0, sec - shift), 3), line.strip()))
    out.sort(key=lambda x: x[0])
    return out


def to_lrc(lines: list[tuple[float, str]]) -> str:
    rows = []
    for t, s in lines:
        cs = int(round(t * 100))
        rows.append(f"[{cs // 6000:02d}:{cs // 100 % 60:02d}.{cs % 100:02d}]{s}")
    return "\n".join(rows) + "\n"


def _strip_versions(s: str) -> str:
    for _label, pat in VERSION_MARKERS:
        s = re.sub(rf"(?<![a-z0-9]){pat}", " ", s, flags=re.I)
    s = FILLER.sub(" ", s)
    s = re.sub(r"[()\[\]【】「」『』+|]", " ", s)
    return re.sub(r"\s+", " ", s).strip(" -")


def query_for(file: str) -> tuple[str, str | None]:
    """`(title, artist or None)` from a file name: junk, filler and version labels removed; an
    artist only when the name has an `Artist - Title` shape."""
    s = clean_stem(PurePath(file.replace("\\", "/")).stem)
    if " - " in s:
        artist, title = (_strip_versions(x) for x in s.split(" - ", 1))
        if artist and title:
            return title, artist
    return _strip_versions(s.replace(" - ", " ")), None


def _tokens(s: str | None) -> set[str]:
    return set(TOKEN.findall(unicodedata.normalize("NFKC", s or "").lower()))


def _overlap(a: set, b: set) -> float:
    return len(a & b) / min(len(a), len(b)) if a and b else 0.0


def pick_match(records: list[dict], title: str, artist: str | None, duration_s: float,
               tol_s: float = 2.0) -> dict | None:  # fmt: skip
    """The one record that surely is this track, or None when none or several qualify."""
    want_t, want_a = _tokens(title), _tokens(artist)
    ok = []
    for r in records:
        if not r.get("syncedLyrics") or r.get("instrumental"):
            continue
        try:
            d = abs(float(r.get("duration") or 0) - float(duration_s))
        except (TypeError, ValueError):
            continue
        if d > tol_s or _overlap(want_t, _tokens(r.get("trackName"))) < 0.8:
            continue
        if artist and _overlap(want_a, _tokens(r.get("artistName"))) < 0.5:
            continue
        ok.append((d, r))
    if not ok:
        return None
    best = min(d for d, _ in ok)
    top = [r for d, r in ok if d - best < 1e-6]
    if len({r["syncedLyrics"].strip() for r in top}) > 1:
        return None  # two different lyrics fit equally well: doubtful
    return min(top, key=lambda r: r.get("id") or 0)
