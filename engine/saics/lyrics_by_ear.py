"""Lyrics for songs LRCLIB's strict match left blank, from what was heard in them
(`lyrics_heard`).

In order: words people wrote (an LRCLIB record, or another version in the song's group) when the
transcript shows they are this song's, timed by the transcript; else the transcript itself, marked
"heard by SAICS", when Whisper was sure of it; else nothing.
"""

from __future__ import annotations

import hashlib
import json
import shutil
from pathlib import Path, PurePath

import numpy as np

from saics.lyrics import (
    INDEX,
    LyricsUnavailable,
    _write_atomic,
    fallback_queries,
    load_index,
    parse_lrc,
    query_for,
    to_lrc,
)
from saics.lyrics_heard import lines as heard_lines
from saics.lyrics_heard import load_heard, tokens

BY_EAR = "[by:heard by SAICS]"  # first line of the .lrc: the app shows it
MIN_CONF = 0.86  # below this, some transcripts were mostly wrong (32 songs with known lyrics)
MIN_WORDS = 30  # words (or characters) heard: fewer prove nothing
# On 32 songs with known lyrics against all 142: another song's words reached at most 0.27 heard and
# 0.20 found; the right ones were at 0.53 and 0.24 or more but for two failed transcripts.
MIN_HEARD = 0.45  # share of the heard words that a record must have, in order ...
MIN_FOUND = 0.3  # ... and share of the record's words that must have been heard
EARLY_S = 0.35  # Whisper starts a line about this much before the records do
IN_TIME_S = 0.75  # a record this close to the song already is left as it is
SAME_CLOCK_S = 0.7  # a synced record this steady against the song keeps its own timing, shifted
LINE_HEARD = 0.34  # a record's line is in this song when this share of it was heard ...
OFF_S = 1.2  # lyrics this far from the singing are out of time ...
AGREE = 0.6  # ... if at least this share of the lines heard agree on where they belong
MIN_PLACED = 0.6  # share of the lines that must sit where their words were heard
NEAR_S = 2.0
LINE_ROOM_S = 1.5  # ... or when there is this much time for it between lines that were


def align(a: list[str], b: list[str]) -> list[tuple[int, int]]:
    """The longest run of equal tokens in order, as index pairs."""
    if not a or not b:
        return []
    ids = {t: i for i, t in enumerate(dict.fromkeys(a + b))}
    x, y = np.array([ids[t] for t in a]), np.array([ids[t] for t in b])
    best = np.zeros((len(x) + 1, len(y) + 1), dtype=np.int32)
    for i in range(len(x)):
        best[i + 1, 1:] = np.maximum.accumulate(np.maximum(best[i, 1:], best[i, :-1] + (y == x[i])))
    i, j, out = len(x), len(y), []
    while i and j:
        if best[i, j] == best[i - 1, j]:
            i -= 1
        elif best[i, j] == best[i, j - 1]:
            j -= 1
        else:
            i, j = i - 1, j - 1
            out.append((i, j))
    return out[::-1]


def _heard_words(segs: list[dict]) -> tuple[list[str], list[float]]:
    words, times = [], []
    for s in segs:
        for w in s["words"]:
            for t in tokens(w["word"]):
                words.append(t)
                times.append(float(w["start"]))
    return words, times


def placed(lines: list[tuple[float, str]], heard: list[str], at: list[float]) -> float:
    """Share of the lines whose words were heard while the line is the one shown."""
    at = np.asarray(at, float)
    n = ok = 0
    for k, (t, text) in enumerate(lines):
        want = set(tokens(text))
        if not want:
            continue
        end = max(lines[k + 1][0] if k + 1 < len(lines) else t + 6.0, t + 3.0)
        a, b = np.searchsorted(at, (t - NEAR_S, end + NEAR_S))
        n += 1
        ok += len(want & set(heard[a:b])) >= LINE_HEARD * len(want)
    return ok / max(1, n)


def _clock(rows, start: dict[int, float], sure: list[int]) -> tuple[float, float] | None:
    """`(speed, shift)` taking the record's times to this song's, from the lines that agree; lines
    matched to the wrong repeat of a chorus are outvoted."""
    own = [k for k in sure if rows[k][0] is not None]
    if len(own) < 5:
        return None
    x, y = np.array([rows[k][0] for k in own]), np.array([start[k] for k in own])
    best, votes = None, 0
    for i in range(len(own)):
        for j in range(i + 1, len(own)):
            if x[j] - x[i] < 20:
                continue
            speed = (y[j] - y[i]) / (x[j] - x[i])
            if not 0.6 <= speed <= 1.7:
                continue
            near = np.abs(y - speed * x - (y[i] - speed * x[i])) <= SAME_CLOCK_S
            if near.sum() > votes:
                best, votes = near, int(near.sum())
    if best is None or votes < max(5, 0.25 * len(own)):
        return None
    speed, shift = np.polyfit(x[best], y[best], 1)
    return float(speed), float(shift)


def _starts(rows, segs: list[dict]) -> tuple[dict, dict[int, float], list[int]]:
    """How well the words agree, where each line starts by ear, and which lines were heard."""
    heard, at = _heard_words(segs)
    owner, words = [], []
    for k, (_, text) in enumerate(rows):
        for t in tokens(text):
            owner.append(k)
            words.append(t)
    pairs = align(words, heard)
    out = {"heard": len(pairs) / max(1, len(heard)), "found": len(pairs) / max(1, len(words)),
           "n": len(heard), "lines": []}  # fmt: skip
    if len(pairs) < 2:
        return out, {}, []
    first = {}
    size = [0] * len(rows)
    for n, k in enumerate(owner):
        first.setdefault(k, n)
        size[k] += 1
    hits = [0] * len(rows)
    for i, _ in pairs:
        hits[owner[i]] += 1
    xs, ts = np.array([i for i, _ in pairs], float), np.array([at[j] for _, j in pairs])
    start = {k: float(np.interp(n, xs, ts)) + EARLY_S for k, n in first.items()}
    sure = [k for k in first if hits[k] >= LINE_HEARD * size[k]]
    return out, start, sure


def fit(rows: list[tuple[float | None, str]], segs: list[dict]) -> dict:
    """How well a record's lines fit what was heard, and the lines timed to this song. `rows` are
    `(seconds or None, line)`."""
    heard, at = _heard_words(segs)
    out, start, sure = _starts(rows, segs)
    if not sure:
        return out
    own = [k for k in sure if rows[k][0] is not None]
    if len(own) >= 5 and len(own) == len(sure):
        d = np.array([start[k] - rows[k][0] for k in own])
        mid = float(np.median(d))
        if float(np.median(np.abs(d - mid))) <= SAME_CLOCK_S:
            mid = mid if abs(mid) > IN_TIME_S else 0.0
            out["lines"] = [(round(max(0.0, t + mid), 2), s) for t, s in rows]
            out["shift"] = round(mid, 2)
            out["placed"] = placed(out["lines"], heard, at)
            return out
    lines, sure_set = [], set(sure)
    for k in sorted(start):
        if k not in sure_set:
            before = max((s for s in sure if s < k), default=None)
            after = min((s for s in sure if s > k), default=None)
            if before is None or after is None:
                continue
            room = (start[after] - start[before]) / (after - before)
            if room < LINE_ROOM_S:
                continue
            start[k] = start[before] + room * (k - before)
        lines.append((round(start[k], 2), rows[k][1]))
    out["lines"], out["placed"] = lines, placed(lines, heard, at)
    clock = _clock(rows, start, sure)
    if clock:
        speed, shift = clock
        timed = [(round(speed * t + shift, 2), s) for t, s in rows if speed * t + shift >= 0]
        good = placed(timed, heard, at)
        if good >= out["placed"] - 0.05:  # the record's own timing is smoother: it wins ties
            out["lines"], out["placed"] = timed, good
    return out


def fits(f: dict) -> bool:
    return (
        f["n"] >= MIN_WORDS
        and f["heard"] >= MIN_HEARD
        and f["found"] >= MIN_FOUND
        and f.get("placed", 0) >= MIN_PLACED
    )


def _rows(record: dict) -> list[tuple[float | None, str]]:
    if record.get("syncedLyrics"):
        return list(parse_lrc(record["syncedLyrics"]))
    return [(None, s.strip()) for s in (record.get("plainLyrics") or "").splitlines() if s.strip()]


def _best(candidates, segs: list[dict]) -> tuple[dict, dict] | None:
    """The `(candidate, fit)` whose words are this song's, if any; on a tie, the better timed."""
    got = []
    for c in candidates:
        rows = _rows(c)
        if not rows:
            continue
        f = fit(rows, segs)
        if fits(f) and f["lines"]:
            got.append((round(f["heard"] + f["found"], 1), f["placed"], c, f))
    if not got:
        return None
    _, _, c, f = max(got, key=lambda g: g[:2])
    return c, f


def _search(client, file: str):
    """LRCLIB's records for this name, title and artist either way round."""
    title, artist = query_for(file)
    asks = [f"{artist} {title}" if artist else title, title, *fallback_queries(title, artist)]
    seen: set = set()
    for q in dict.fromkeys(a for a in asks if a):
        fresh = [r for r in client.search(q) if r.get("id") not in seen]
        seen.update(r.get("id") for r in fresh)
        yield [r for r in fresh if not r.get("instrumental")]


def apply(folder: Path, client, force: bool = False, log=print) -> dict:
    """Lyrics for every song that was listened to and still has none. Songs left blank are not
    tried again unless `force`. Never touches lyrics that exist or the owner's overrides."""
    folder = Path(folder)
    out = folder / ".saics" / "lyrics"
    lib = json.loads((folder / ".saics" / "library.json").read_text("utf-8"))
    index = load_index(folder)
    family: dict[str, list[str]] = {}
    for g in lib.get("groups", {}).values():
        ids = [m["id"] for m in g.get("tracks", [])]
        family.update({i: [k for k in ids if k != i] for i in ids})
    counts = {"people": 0, "heard": 0, "blank": 0}
    for t in lib.get("tracks", []):
        tid, file = t["id"], t["file"].replace("\\", "/")
        h, e = load_heard(folder, tid), index.get(tid, {})
        if h is None or (out / f"{tid}.lrc").exists() or e.get("status") == "override":
            continue
        if e.get("by_ear") == "blank" and not force:
            continue
        segs = h.get("segs") or []
        enough = len(_heard_words(segs)[0]) >= MIN_WORDS
        entry = {"file": file, "source": "none", "record_id": None, "query": e.get("query", ""),
                 "anchor": None, "status": e.get("status", "skipped"),
                 "by_ear": "blank"}  # fmt: skip
        text = None
        if enough:
            kin = [{"tid": k, "syncedLyrics": (out / f"{k}.lrc").read_text("utf-8")}
                   for k in family.get(tid, []) if (out / f"{k}.lrc").exists()
                   and index.get(k, {}).get("source") != "heard"]  # fmt: skip
            best = _best(kin, segs)
            try:
                for records in () if best else _search(client, file):
                    best = _best(records, segs)
                    if best:
                        break
            except LyricsUnavailable as err:
                counts["stopped"] = str(err)
                log(f"stopped: {err}; run again for the rest")
                break
            if best:
                c, f = best
                text = to_lrc(f["lines"])
                entry.update(source="by_ear", record_id=c.get("id"), anchor=c.get("tid"),
                             status="matched", by_ear="people",
                             conf=round(f["heard"], 3))  # fmt: skip
            elif h.get("conf", 0) >= MIN_CONF:
                text = BY_EAR + "\n" + to_lrc(heard_lines(segs))
                entry.update(source="heard", status="heard", by_ear="heard", conf=h["conf"])
        counts[entry["by_ear"]] += 1
        if text is not None:
            _write_atomic(out / f"{tid}.lrc", text)
        index[tid] = entry
        _write_atomic(out / INDEX, json.dumps(index, ensure_ascii=False, indent=1))
        log(f"  {entry['by_ear']:6} {PurePath(file).stem}")
    log(f"lyrics by ear: {counts}")
    return counts


def timing(rows: list[tuple[float, str]], segs: list[dict]) -> tuple[float, float] | None:
    """`(speed, shift)` that puts out-of-time lyrics right, or None: in time already, other words,
    or lines that don't agree on one answer (a different edit of the song)."""
    f, start, sure = _starts(rows, segs)
    if f["n"] < MIN_WORDS or f["heard"] < MIN_HEARD or f["found"] < MIN_FOUND:
        return None
    clock = _clock(rows, start, sure)
    if clock is None:
        return None
    x, y = np.array([rows[k][0] for k in sure]), np.array([start[k] for k in sure])
    speed, shift = clock
    if abs(speed - 1) < 0.01:  # the same recording: only moved
        near = np.abs(y - speed * x - shift) <= SAME_CLOCK_S
        speed, shift = 1.0, float(np.median((y - x)[near]))
    off = float(np.median(np.abs(y - x)))
    agree = float(np.mean(np.abs(y - speed * x - shift) <= 2 * SAME_CLOCK_S))
    return (speed, shift) if off >= OFF_S and agree >= AGREE else None


def fix_timing(folder: Path, log=print) -> dict[str, tuple[float, float]]:
    """Puts lyrics from LRCLIB in time with the songs that were listened to: only the times change,
    in all the song's forms, and the files as they were go to `.saics/lyrics-before-timing/`.
    Never touches the owner's overrides. Returns `{id: (speed, shift)}`."""
    folder = Path(folder)
    out, keep = folder / ".saics" / "lyrics", folder / ".saics" / "lyrics-before-timing"
    index = load_index(folder)
    moved = {}
    for tid, e in index.items():
        lrc = out / f"{tid}.lrc"
        if e.get("source") not in ("lrclib", "retimed") or e.get("status") == "override":
            continue
        h = load_heard(folder, tid)
        if e.get("timed_by_ear") or not h or not h.get("segs") or not lrc.exists():
            continue
        sung = [(t, s) for t, s in parse_lrc(lrc.read_text("utf-8")) if s]
        m = timing(sung, h["segs"])
        if m is None:
            continue
        speed, shift = m
        keep.mkdir(exist_ok=True)
        for form in ("", ".roman", ".en"):
            p = out / f"{tid}{form}.lrc"
            if not p.exists():
                continue
            if not (keep / p.name).exists():
                shutil.copy2(p, keep / p.name)
            rows = parse_lrc(p.read_text("utf-8"))
            _write_atomic(p, to_lrc([(max(0.0, round(speed * t + shift, 2)), s) for t, s in rows]))
        e["timed_by_ear"] = [round(speed, 4), round(shift, 2)]
        if "extras_of" in e:  # the other forms moved too: they needn't be made again
            e["extras_of"] = hashlib.sha1(lrc.read_text("utf-8").encode("utf-8")).hexdigest()
        _write_atomic(out / INDEX, json.dumps(index, ensure_ascii=False, indent=1))
        moved[tid] = m
        log(f"  {shift:+7.1f} s x{speed:.2f} {PurePath(e['file']).stem}")
    log(f"lyrics put in time: {len(moved)}")
    return moved
