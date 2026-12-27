"""Time-synced lyrics for the library, from LRCLIB (lrclib.net), kept in `.saics/lyrics/`.

Matching is strict: better no lyrics than wrong ones. A record is used only when it has synced
lyrics, is not marked instrumental, its length is within a couple of seconds of the track, and
its title (and artist, when the file name has one) match the file name.
"""

from __future__ import annotations

import csv
import json
import os
import re
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path, PurePath

import numpy as np

from saics.groups import MASHUP, TOKEN, VERSION_MARKERS, clean_stem, parse_name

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
# Enhanced LRC: a stamp before each word, "<00:01.50>". The line shows without them.
WORD_STAMP = re.compile(r"<\d+:\d{1,2}(?:[.:]\d{1,3})?>")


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
        words = " ".join(WORD_STAMP.sub("", line).split())
        for sec in stamps:
            out.append((round(max(0.0, sec - shift), 3), words))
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


# Japanese version words left in names ("jazz arrangement", "cover", "sung it", "full ver", "bass").
JA_VERSION_WORDS = re.compile(r"ジャズアレンジ|アレンジ|カバー|歌ってみた|フルver\.?|ベース")
# Everything after these is film, cast and label credits (Indian uploads): cut there.
TITLE_CUT = re.compile(
    r"\s(?:full\s+video\s+song|video\s+song|full\s+song|lyric(?:al)?\s+video|lyrical|full\s+video)\b",
    re.I,
)
_JA = "\u3040-\u30ff\u4e00-\u9fff"  # kana, kanji
BRACKETED = re.compile(r"[「『]([^」』]+)[」』]")
GLUED_ARTIST = re.compile(rf"^([A-Za-z][A-Za-z0-9.&' ]*?)\s*(?=[{_JA}])")


def query_for(file: str) -> tuple[str, str | None]:
    """`(title, artist or None)` from a file name: junk, filler and version labels removed; an
    artist only when the name has an `Artist - Title` shape, a title in 「」 after it, or a Latin
    name glued to a Japanese title (`KAZENEソラネ`)."""
    s = clean_stem(PurePath(file.replace("\\", "/")).stem)
    s = JA_VERSION_WORDS.sub(" ", s)
    cut = TITLE_CUT.search(s)
    if cut and len(s[: cut.start()].split()) >= 2:
        s = s[: cut.start()]
    br = BRACKETED.search(s)
    if br and " - " not in s:
        artist = _strip_versions(s[: br.start()]) or None
        return _strip_versions(br.group(1)), artist
    glued = GLUED_ARTIST.match(s) if " - " not in s else None
    if glued and _strip_versions(s[glued.end() :]):
        return _strip_versions(s[glued.end() :]), _strip_versions(glued.group(1)) or None
    if " - " in s:
        artist, title = (_strip_versions(x) for x in s.split(" - ", 1))
        if artist and title:
            return title, artist
    return _strip_versions(s.replace(" - ", " ")), None


# groups.TOKEN plus Devanagari and Telugu (song grouping keeps its own; lyrics need these scripts).
LTOKEN = re.compile(TOKEN.pattern.replace("]+|", "\u0900-\u097f\u0c00-\u0c7f]+|", 1))


def _tokens(s: str | None) -> set[str]:
    return set(LTOKEN.findall(unicodedata.normalize("NFKC", s or "").lower()))


def _overlap(a: set, b: set) -> float:
    return len(a & b) / min(len(a), len(b)) if a and b else 0.0


def _cover(want: set, have: set) -> float:
    return len(want & have) / len(want) if want else 0.0


def fallback_queries(title: str, artist: str | None) -> list[str]:
    """Shorter searches for when the full one finds nothing: the title alone, or the name with
    its last words dropped (down to two words, at most three tries)."""
    if artist:
        return [title] if title else []
    words = title.split()
    return [" ".join(words[:n]) for n in range(len(words) - 1, 1, -1)][:3]


def _norm_lines(text: str) -> list[tuple[float, str]]:
    out = []
    for t, line in parse_lrc(text):
        words = " ".join(LTOKEN.findall(unicodedata.normalize("NFKC", line).lower()))
        if words:
            out.append((t, words))
    return out


def same_lyrics(a: str, b: str, min_ratio: float = 0.9, max_shift_s: float = 1.0) -> bool:
    """Two uploads of the same lyrics: nearly the same words line by line (case, punctuation
    and small edits ignored) and lines starting within about a second of each other."""
    import difflib

    la, lb = _norm_lines(a), _norm_lines(b)
    if not la or not lb:
        return la == lb
    sm = difflib.SequenceMatcher(None, [x for _, x in la], [x for _, x in lb], autojunk=False)
    if sm.ratio() < min_ratio:
        return False
    dts = [
        abs(la[m.a + k][0] - lb[m.b + k][0])
        for m in sm.get_matching_blocks()
        for k in range(m.size)
    ]
    return bool(dts) and float(np.median(dts)) <= max_shift_s


def classify(records: list[dict], title: str, artist: str | None, duration_s: float,
             tol_s: float = 2.0) -> tuple[str, dict | None]:  # fmt: skip
    """("matched", record) for the one record that surely is this track; otherwise
    ("instrumental" | "doubtful" | "skipped", None)."""
    want_t, want_a = _tokens(title), _tokens(artist)
    fits = []
    for r in records:
        try:
            d = abs(float(r.get("duration") or 0) - float(duration_s))
        except (TypeError, ValueError):
            continue
        if d > tol_s or _overlap(want_t, _tokens(r.get("trackName"))) < 0.8:
            continue
        if artist and _overlap(want_a, _tokens(r.get("artistName"))) < 0.5:
            continue
        if (
            not artist
            and _cover(want_t, _tokens(r.get("trackName")) | _tokens(r.get("artistName"))) < 0.6
        ):
            continue  # no artist in the name: the record must account for most of its words
        fits.append((d, r))
    ok = [(d, r) for d, r in fits if r.get("syncedLyrics") and not r.get("instrumental")]
    if not ok:
        inst = fits and all(r.get("instrumental") for _, r in fits)
        return ("instrumental" if inst else "skipped"), None
    best = min(d for d, _ in ok)
    top = [r for d, r in ok if d - best < 1e-6]
    from saics.lyrics_extras import script_of  # (lyrics_extras imports this module)

    scripts = {script_of(r["syncedLyrics"]) for r in top}
    native = scripts - {"latin", "none"}
    if len(scripts) > 1 and len(native) == 1:  # the same song in its own script and in Latin
        top = [r for r in top if script_of(r["syncedLyrics"]) in native]
    if any(not same_lyrics(top[0]["syncedLyrics"], r["syncedLyrics"]) for r in top[1:]):
        return "doubtful", None  # two different lyrics fit equally well
    return "matched", min(top, key=lambda r: r.get("id") or 0)


def pick_match(records: list[dict], title: str, artist: str | None, duration_s: float,
               tol_s: float = 2.0) -> dict | None:  # fmt: skip
    """The one record that surely is this track, or None when none or several qualify."""
    return classify(records, title, artist, duration_s, tol_s)[1]


# ── LRCLIB client and the fetch step ──

USER_AGENT = "SAICS lyrics fetcher (personal music player)"
INDEX = "index.json"
# Versions whose words or timing may differ from the record that names them.
WEAK_VERSIONS = {"cover", "ai cover", "remix", "english", "japanese", "acoustic", "instrumental"}
OVERRIDES = "lyrics_overrides.csv"


class LyricsUnavailable(RuntimeError):
    """LRCLIB could not be reached (network error, timeout, server error)."""


class Lrclib:
    """lrclib.net, one request at a time, at least `delay_s` apart."""

    def __init__(self, base: str = "https://lrclib.net", delay_s: float = 0.5,
                 timeout_s: float = 15, opener=urllib.request.urlopen):  # fmt: skip
        self.base, self.delay_s, self.timeout_s, self.opener = (
            base.rstrip("/"),
            delay_s,
            timeout_s,
            opener,
        )
        self._last = 0.0

    def _get(self, path: str):
        wait = self._last + self.delay_s - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        req = urllib.request.Request(self.base + path, headers={"User-Agent": USER_AGENT})
        try:
            with self.opener(req, timeout=self.timeout_s) as r:
                return json.loads(r.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            raise LyricsUnavailable(f"LRCLIB answered {e.code}") from e
        except (urllib.error.URLError, TimeoutError, OSError, ValueError) as e:
            raise LyricsUnavailable(f"LRCLIB unreachable: {e}") from e
        finally:
            self._last = time.monotonic()

    def search(self, q: str) -> list[dict]:
        out = self._get("/api/search?" + urllib.parse.urlencode({"q": q}))
        return out if isinstance(out, list) else []

    def get(self, record_id: int) -> dict | None:
        out = self._get(f"/api/get/{int(record_id)}")
        return out if isinstance(out, dict) else None


def _write_atomic(path: Path, text: str) -> None:
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    for attempt in range(8):  # Windows: antivirus/indexer can hold the target for a moment
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            if attempt == 7:
                raise
            time.sleep(0.05 * (attempt + 1))


def read_overrides(path: Path) -> dict[str, int | str]:
    """`file,<LRCLIB id>` or `file,none` per line (# comments) -> {file: id or "none"}."""
    out: dict = {}
    if Path(path).exists():
        with Path(path).open(encoding="utf-8-sig") as f:
            for r in csv.reader(line for line in f if line.strip() and not line.startswith("#")):
                if len(r) < 2:
                    continue
                v = r[-1].strip().lower()
                key = ",".join(r[:-1]).strip().replace("\\", "/")
                if v == "none":
                    out[key] = "none"
                elif v.isdigit():
                    out[key] = int(v)
    return out


def _tracks(folder: Path) -> list[tuple[str, str, float]]:
    s = Path(folder) / ".saics"
    lib = json.loads((s / "library.json").read_text("utf-8"))
    out = []
    for t in lib.get("tracks", []):
        if t.get("class", "music") != "music":
            continue
        p = s / "tracks" / f"{t['id']}.json"
        if not p.exists():
            continue
        dur = json.loads(p.read_text("utf-8")).get("track", {}).get("duration_s")
        if dur:
            out.append((t["id"], t["file"].replace("\\", "/"), float(dur)))
    return out


def load_index(folder: Path) -> dict:
    p = Path(folder) / ".saics" / "lyrics" / INDEX
    return json.loads(p.read_text("utf-8")) if p.exists() else {}


def fetch(folder: Path, client: Lrclib, force: bool = False, log=print) -> dict:
    """Look every music track up on LRCLIB (strict match) -> `.saics/lyrics/<id>.lrc` and
    `index.json`. Known tracks are skipped unless `force`; overrides always win. Stops cleanly,
    keeping what it has, when LRCLIB can't be reached."""
    folder = Path(folder)
    out = folder / ".saics" / "lyrics"
    out.mkdir(parents=True, exist_ok=True)
    index = load_index(folder)
    overrides = read_overrides(folder / ".saics" / OVERRIDES)
    counts = {"matched": 0, "skipped": 0, "doubtful": 0, "instrumental": 0, "override": 0}

    def save(tid, file, source, rid, rec, query, status):
        """The index always matches the files: no record -> no .lrc for this track."""
        lrc = out / f"{tid}.lrc"
        if rec is not None:
            _write_atomic(lrc, rec["syncedLyrics"].rstrip() + "\n")
        else:
            lrc.unlink(missing_ok=True)
        index[tid] = {"file": file, "source": source, "record_id": rid, "query": query,
                      "anchor": None, "status": status}  # fmt: skip
        _write_atomic(out / INDEX, json.dumps(index, ensure_ascii=False, indent=1))

    try:
        for tid, file, dur in _tracks(folder):
            ov = overrides.get(file)
            have = index.get(tid)
            if ov is not None:
                want = ("none", None) if ov == "none" else ("override", ov)
                if have and (have.get("source"), have.get("record_id")) == want and not force:
                    have["file"] = file
                    continue
                rec = None if ov == "none" else client.get(ov)
                if rec is not None and not rec.get("syncedLyrics"):
                    rec = None
                if ov == "none":
                    save(tid, file, "none", None, None, "", "override")
                else:
                    save(tid, file, "override", ov, rec, "", "override")
                counts["override"] += 1
                continue
            if have and not force:
                if have.get("file") != file:
                    have["file"] = file
                    _write_atomic(out / INDEX, json.dumps(index, ensure_ascii=False, indent=1))
                continue
            stem = PurePath(file).stem
            if MASHUP.search(clean_stem(stem)):  # two songs at once: no one lyric fits
                save(tid, file, "none", None, None, "", "skipped")
                counts["skipped"] += 1
                continue
            title, artist = query_for(file)
            q = f"{artist} {title}" if artist else title
            recs = client.search(q) if q else []
            weak = any(v in WEAK_VERSIONS for v in parse_name(stem).version.split("+"))
            for fq in fallback_queries(title, artist) if q and not recs else []:
                recs = client.search(fq)
                if recs:
                    q, weak = fq, True
                    break
            tol = 1.0 if weak else 2.0  # less evidence from the name: the length must agree closer
            status, rec = classify(recs, title, artist, dur, tol)
            if status != "matched" and artist:
                status2, rec2 = classify(recs, artist, title, dur, tol)  # "Title - Artist" names
                if status2 == "matched" or status == "skipped":
                    status, rec = status2, rec2
            save(tid, file, "lrclib" if rec else "none", rec and rec.get("id"), rec, q, status)
            counts[status] += 1
    except LyricsUnavailable as e:
        counts["stopped"] = str(e)
        log(f"stopped: {e}. {counts['matched']} new lyrics saved; re-run to resume.")
    counts["retimed"] = retime_versions(folder, MIN_CONF, log=log)
    log(f"lyrics: {counts}")
    return counts


# ── retiming onto same-recording versions (slowed, nightcore, re-uploads) ──

RETIME_VERSIONS = {"original", "slowed", "reverb", "sped up", "nightcore", "8d", "bass boosted",
                   "lofi", "vinyl", "underwater", "lyrics"}  # fmt: skip
MIN_CONF = 0.7  # mean centred-chroma similarity along the alignment path; set in Task 7


def can_retime(version: str) -> bool:
    """Same recording at another speed/pitch/effect: every part of the label qualifies."""
    return all(p.strip() in RETIME_VERSIONS for p in (version or "original").split("+"))


def same_title(file_a: str, file_b: str, min_jaccard: float = 0.6) -> bool:
    """Both names, cleaned of junk and version labels, name the same song. Guards against a
    parody or an answer song grouped with the original: same music, other words."""
    a, b = _tokens(query_for(file_a)[0]), _tokens(query_for(file_b)[0])
    return bool(a and b) and len(a & b) / len(a | b) >= min_jaccard


def _unit(c: np.ndarray) -> np.ndarray:
    c = np.asarray(c, float)
    c = c - c.mean(axis=0, keepdims=True)
    return c / (np.linalg.norm(c, axis=0, keepdims=True) + 1e-9)


def time_map(chroma_a: np.ndarray, beats_a, chroma_b: np.ndarray, beats_b):
    """(anchor seconds -> version seconds, confidence 0..1) from DTW on beat chroma, best of 12
    transpositions. The map returns NaN for times that fall outside the version."""
    import librosa

    a = _unit(chroma_a)
    ta, tb = np.asarray(beats_a, float), np.asarray(beats_b, float)
    n_a, n_b = min(a.shape[1], len(ta)), min(np.asarray(chroma_b).shape[1], len(tb))
    a, ta, tb = a[:, :n_a], ta[:n_a], tb[:n_b]
    best = (-np.inf, None)
    for k in range(12):
        b = _unit(np.roll(np.asarray(chroma_b, float)[:, :n_b], k, axis=0))
        sim = a.T @ b
        _, wp = librosa.sequence.dtw(C=1.0 - sim, backtrack=True)
        score = float(sim[wp[:, 0], wp[:, 1]].mean())
        if score > best[0]:
            best = (score, wp[::-1])
    conf, wp = max(0.0, best[0]), best[1]
    ia = np.unique(wp[:, 0])
    jb = np.array([wp[wp[:, 0] == i, 1].mean() for i in ia])
    xa, yb = ta[ia], np.interp(jb, np.arange(n_b), tb)
    slope = (tb[-1] - tb[0]) / max(ta[-1] - ta[0], 1e-9)
    end = tb[-1] + (np.median(np.diff(tb)) if n_b > 1 else 0.0)

    def fmap(t: float) -> float:
        if t < xa[0]:
            v = yb[0] + (t - xa[0]) * slope
        elif t > xa[-1]:
            v = yb[-1] + (t - xa[-1]) * slope
        else:
            v = float(np.interp(t, xa, yb))
        return v if 0.0 <= v <= end else float("nan")

    return fmap, conf


def retime(lines: list[tuple[float, str]], fmap) -> list[tuple[float, str]]:
    out = []
    for t, s in lines:
        v = fmap(t) if t >= 0 else float("nan")
        if v == v and v >= 0:  # not NaN
            out.append((round(float(v), 3), s))
    return sorted(out, key=lambda x: x[0])


def retime_versions(folder: Path, min_conf: float = MIN_CONF, log=print) -> int:
    """Members of a song group with no lyrics of their own get an anchor's lyrics, retimed by
    audio alignment, when both are the same recording (labels in RETIME_VERSIONS) and the
    alignment is confident. Never across covers, languages, remixes or instrumentals."""
    folder = Path(folder)
    s = folder / ".saics"
    out = s / "lyrics"
    index = load_index(folder)
    lib = json.loads((s / "library.json").read_text("utf-8"))
    files = {t["id"]: t["file"] for t in lib.get("tracks", [])}

    def loaded(tid):
        fp, bp = s / "features" / f"{tid}.npz", s / "tracks" / f"{tid}.json"
        if not (fp.exists() and bp.exists()):
            return None
        beats = json.loads(bp.read_text("utf-8")).get("beats") or []
        return (np.load(fp)["chroma"], beats) if len(beats) > 8 else None

    own = {"lrclib", "override"}
    groups = []
    for g in lib.get("groups", {}).values():
        members = [(m["id"], m.get("version", "original")) for m in g.get("tracks", [])]
        anchors = [i for i, v in members if can_retime(v) and index.get(i, {}).get("source") in own
                   and (out / f"{i}.lrc").exists()]  # fmt: skip
        groups.append((members, anchors))

    def ok(tid, version, a, anchors):
        return (a in anchors and can_retime(version)
                and same_title(files.get(a, ""), files.get(tid, "")))  # fmt: skip

    # Withdraw earlier retimes that no longer qualify (anchor gone, renamed, regrouped).
    valid = {tid for members, anchors in groups for tid, v in members
             if ok(tid, v, index.get(tid, {}).get("anchor"), anchors)}  # fmt: skip
    stale = [tid for tid, e in index.items() if e.get("source") == "retimed" and tid not in valid]
    for tid in stale:
        (out / f"{tid}.lrc").unlink(missing_ok=True)
        del index[tid]
    if stale:
        log(f"  withdrew {len(stale)} retimed lyrics that no longer qualify")
        _write_atomic(out / INDEX, json.dumps(index, ensure_ascii=False, indent=1))

    written = 0
    for members, anchors in groups:
        if not anchors:
            continue
        for tid, version in members:
            have = index.get(tid, {})
            if tid in anchors or not can_retime(version) or have.get("source") in own:
                continue
            if have.get("status") == "override":  # the owner said: no lyrics for this one
                continue
            if have.get("source") == "by_ear":  # a person's words, timed to this very file
                continue
            if have.get("source") == "retimed":  # still valid (stale ones were withdrawn)
                continue
            vb = loaded(tid)
            if vb is None:
                continue
            best = None
            for a in anchors:
                if not same_title(files.get(a, ""), files.get(tid, "")):
                    continue
                va = loaded(a)
                if va is None:
                    continue
                fmap, conf = time_map(va[0], va[1], vb[0], vb[1])
                if best is None or conf > best[1]:
                    best = (a, conf, fmap)
            if best is None or best[1] < min_conf:
                log(f"  no retime for {files.get(tid, tid)}: alignment "
                    f"{0 if best is None else best[1]:.2f} < {min_conf}")  # fmt: skip
                continue
            a, conf, fmap = best
            lines = retime(parse_lrc((out / f"{a}.lrc").read_text("utf-8")), fmap)
            if not lines:
                continue
            _write_atomic(out / f"{tid}.lrc", to_lrc(lines))
            index[tid] = {"file": files.get(tid, ""), "source": "retimed",
                          "record_id": index[a].get("record_id"), "query": "", "anchor": a,
                          "status": "retimed", "conf": round(conf, 3)}  # fmt: skip
            _write_atomic(out / INDEX, json.dumps(index, ensure_ascii=False, indent=1))
            written += 1
    return written
