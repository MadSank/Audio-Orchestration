"""Lyrics for songs LRCLIB's strict match left blank, from what was heard in them
(`lyrics_heard`).

In order: words people wrote (an LRCLIB record, or another version in the song's group) when the
transcript shows they are this song's, timed by the transcript; else the transcript itself, marked
"heard by SAICS", when Whisper was sure of it; else nothing.
"""

from __future__ import annotations

import hashlib
import json
import re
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
from saics.lyrics_heard import NEIGHBOURS, confidence, load_heard
from saics.lyrics_heard import lines as heard_lines
from saics.lyrics_heard import tokens as words_of

BY_EAR = "[by:heard by SAICS]"  # first line of the .lrc: the app shows it
PARTLY = "[by:partly heard by SAICS]"  # people's words, with a verse of its own added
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
ALONE_S = 10.0  # a line further than this from its neighbours stands alone
OWN_BONUS = 0.05  # the words a song already has win near ties
STEADY_LINES = 20  # when much of a song wasn't heard, this many lines ...
STEADY_AGREE = 0.8  # ... this much in agreement still say where the rest belongs
AFTER_LINE_S = 5.0  # a line's own singing is over by then
VERSE_CONF = (
    0.78  # a verse in a language that is clear there; `MIN_CONF` is for a song with no words
)
VERSE_WORDS = 8  # different ones: a name sung over and over is no verse
VERSE_GAP_S = 8.0  # a rest this long ends a verse
MIN_ADDED = 2  # lines of the other language: one alone is more likely a mistake
LINE_ROOM_S = 1.5  # ... or when there is this much time for it between lines that were


TELUGU = re.compile(r"[\u0c15-\u0c39]")
# Whisper spells Telugu by guess: vowels, breath and length go wrong, the consonants stay.
_SAME = str.maketrans("ఖఘఛఝఠఢథధఫభణళఱశషటడ", "కగచజటడతదపబనలరససతద")
# Telugu records against 9 songs: another song's reached 0.09 heard, the right ones 0.26 or more.
TE_HEARD, TE_FOUND, TE_LINES = 0.2, 0.09, 5
CUT_S = 3.0  # lines this much further off than the ones before: a cut in the song
RUN = 3  # consonants in a row that must agree: fewer match by chance


def tokens(text: str) -> list[str]:
    """Words, but single consonants in Telugu."""
    out: list[str] = []
    for t in words_of(text):
        out += TELUGU.findall(t.translate(_SAME)) or [t]
    return out


def _runs(pairs: list[tuple[int, int]], a: list[str]) -> list[tuple[int, int]]:
    """Without Telugu consonants that agree alone."""
    out, run = [], []
    for p in [*pairs, (-9, -9)]:
        if run and p != (run[-1][0] + 1, run[-1][1] + 1):
            out += [q for q in run if len(run) >= RUN or not TELUGU.match(a[q[0]])]
            run = []
        run.append(p)
    return out


def _bits(toks: list[str]) -> set:
    """What to look for in a stretch of song: words, or three Telugu consonants in a row."""
    three = {tuple(toks[i : i + RUN]) for i in range(len(toks) - RUN + 1)}
    return {t for t in toks if not TELUGU.match(t)} | {
        b for b in three if all(TELUGU.match(t) for t in b)
    }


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
    return _runs(out[::-1], a)


def _heard_words(segs: list[dict]) -> tuple[list[str], list[float]]:
    words, times = [], []
    for s in segs:
        for w in s["words"]:
            toks = tokens(w["word"])
            a, b = float(w["start"]), float(w.get("end", w["start"]))
            for i, t in enumerate(toks):
                words.append(t)
                times.append(a + (b - a) * i / len(toks))
    return words, times


def placed(lines: list[tuple[float, str]], heard: list[str], at: list[float]) -> float:
    """Share of the lines whose words were heard while the line is the one shown."""
    at = np.asarray(at, float)
    n = ok = 0
    for k, (t, text) in enumerate(lines):
        want = _bits(tokens(text))
        if not want:
            continue
        end = max(lines[k + 1][0] if k + 1 < len(lines) else t + 6.0, t + 3.0)
        a, b = np.searchsorted(at, (t - NEAR_S, end + NEAR_S))
        n += 1
        ok += len(want & _bits(heard[a:b])) >= LINE_HEARD * len(want)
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


def _follow(rows, start: dict[int, float], sure: list[int]):
    """`(lines, share of the heard lines that agree with their neighbours, how many do)`: the
    record's own timing, moved as the heard lines around each line say. Where the song was cut,
    the lines that weren't heard go."""
    own = [k for k in sure if rows[k][0] is not None]
    off = {k: start[k] - rows[k][0] for k in own}
    good = []
    for k in own:
        near = sorted(own, key=lambda o: abs(rows[o][0] - rows[k][0]))[:5]
        if abs(off[k] - float(np.median([off[o] for o in near]))) <= 2 * SAME_CLOCK_S:
            good.append(k)
    if not good:
        return [], 0.0, 0
    lines = []
    for k, (t, text) in enumerate(rows):
        if t is None:
            continue
        a = max((g for g in good if g <= k), default=good[0])
        b = min((g for g in good if g >= k), default=good[-1])
        if a != b and abs(off[a] - off[b]) > CUT_S:
            continue
        # the middle of what the nearest agreeing lines say: one line's start is not exact
        near = sorted(good, key=lambda o: abs(rows[o][0] - t))[:5]
        say = [off[o] for o in near if abs(off[o] - off[a]) <= CUT_S]
        new = round(t + float(np.median(say)), 2)
        if new >= 0 and (not lines or new >= lines[-1][0]):
            lines.append((new, text))
    return lines, len(good) / len(own), len(good)


def fit(rows: list[tuple[float | None, str]], segs: list[dict]) -> dict:
    """How well a record's lines fit what was heard, and the lines timed to this song. `rows` are
    `(seconds or None, line)`."""
    heard, at = _heard_words(segs)
    out, start, sure = _starts(rows, segs)
    if not sure:
        return out
    if sum(bool(TELUGU.search(s)) for _, s in rows) > len(rows) / 2:
        out["lines"], out["placed"], out["telugu"] = _follow(rows, start, sure)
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
    if "telugu" in f:
        return (
            f["heard"] >= TE_HEARD
            and f["found"] >= TE_FOUND
            and f["telugu"] >= TE_LINES
            and f["placed"] >= MIN_PLACED
        )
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
                text = to_lrc([x for x in f["lines"] if x[0] < h.get("sec", 1e9)])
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


def _sha1(p: Path) -> str:
    return hashlib.sha1(p.read_text("utf-8").encode("utf-8")).hexdigest()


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


def _moved(rows, speed: float, shift: float) -> list[tuple[float, str]]:
    """The lines on this song's clock, without those that were over before it starts."""
    new = [(round(speed * t + shift, 2), s) for t, s in rows]
    ends = [t for t, _ in new[1:]] + [float("inf")]
    return [(max(0.0, t), s) for (t, s), end in zip(new, ends, strict=True) if end > 0]


def _no_strays(lines: list[tuple[float, str]], at: list[float]) -> list[tuple[float, str]]:
    """Without the lone lines in stretches where nothing was heard."""
    ts = [-1e9, *(t for t, _ in lines), 1e9]
    return [
        (t, s)
        for k, (t, s) in enumerate(lines)
        if t - ts[k] <= ALONE_S
        or ts[k + 2] - t <= ALONE_S
        or any(t - NEAR_S <= a <= t + ALONE_S / 2 for a in at)
    ]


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
        fresh = e.get("extras_of") == _sha1(lrc)
        keep.mkdir(exist_ok=True)
        for form in ("", ".roman", ".en"):
            p = out / f"{tid}{form}.lrc"
            if not p.exists():
                continue
            if not (keep / p.name).exists():
                shutil.copy2(p, keep / p.name)
            rows = parse_lrc(p.read_text("utf-8"))
            _write_atomic(p, to_lrc(_moved(rows, speed, shift)))
        e["timed_by_ear"] = [round(speed, 4), round(shift, 2)]
        if fresh:  # the other forms moved too: they needn't be made again
            e["extras_of"] = _sha1(lrc)
        _write_atomic(out / INDEX, json.dumps(index, ensure_ascii=False, indent=1))
        moved[tid] = m
        log(f"  {shift:+7.1f} s x{speed:.2f} {PurePath(e['file']).stem}")
    log(f"lyrics put in time: {len(moved)}")
    return moved


def _pick(records, segs: list[dict], floor: float) -> tuple[float, dict, list] | None:
    """The `(score, record, lines)` that fits this song best, each record tried with its own clock
    and line by line; nothing that sits worse than `floor`."""
    best = None
    at = _heard_words(segs)[1]
    for c in records:
        rows = _rows(c)
        for r in (rows, [(None, s) for _, s in rows]) if rows else ():
            f = fit(r, segs)
            if not fits(f) or not f["lines"] or f["placed"] < floor:
                continue
            lines = _no_strays(f["lines"], at)
            score = f["heard"] + f["found"] + f["placed"]
            if best is None or score > best[0] + 1e-9:
                best = (score, c, lines)
    return best


def _places(old: list[str], new: list[str]) -> list[int] | None:
    """Which old line each new one is, in order; None when the words are others."""
    at, out = 0, []
    for s in new:
        while at < len(old) and old[at] != s:
            at += 1
        if at == len(old):
            return None
        out.append(at)
        at += 1
    return out


def fix_edits(folder: Path, client, log=print) -> dict[str, int | str]:
    """For lyrics still out of time after `fix_timing`, because the song is another edit: an LRCLIB
    record that fits this edit, or the song's own words placed line by line where they were heard
    (lines the edit leaves out go). Originals go to `.saics/lyrics-before-timing/`; never touches
    the owner's overrides. Returns `{id: record id or "own"}`."""
    folder = Path(folder)
    out, keep = folder / ".saics" / "lyrics", folder / ".saics" / "lyrics-before-timing"
    index = load_index(folder)
    done = {}
    for tid, e in index.items():
        lrc = out / f"{tid}.lrc"
        if e.get("source") not in ("lrclib", "retimed") or e.get("status") == "override":
            continue
        h = load_heard(folder, tid)
        if e.get("timed_by_ear") or not h or not h.get("segs") or not lrc.exists():
            continue
        segs = h["segs"]
        rows = parse_lrc(lrc.read_text("utf-8"))
        sung = [(t, s) for t, s in rows if s]
        f, start, sure = _starts(sung, segs)
        if f["n"] < MIN_WORDS or f["heard"] < MIN_HEARD or not sure:
            continue
        off = np.array([start[k] - sung[k][0] for k in sure])
        if float(np.median(np.abs(off))) < OFF_S:
            continue
        floor = placed(sung, *_heard_words(segs))
        own = _pick([{"syncedLyrics": to_lrc(sung)}], segs, floor)
        best = own and (own[0] + OWN_BONUS, *own[1:])
        try:
            for records in _search(client, e["file"].replace("\\", "/")):
                got = _pick(records, segs, floor)
                if got and (best is None or got[0] > best[0]):
                    best = got
        except LyricsUnavailable as err:
            log(f"stopped: {err}; run again for the rest")
            break
        if best:
            rid, lines = best[1].get("id", "own"), best[2]
        else:
            clock = _clock(sung, start, sure)
            if clock is None or len(sure) < STEADY_LINES:
                continue
            speed, shift = clock
            x = np.array([sung[k][0] for k in sure])
            miss = np.abs(x + off - speed * x - shift)
            if float(np.mean(miss <= 2 * SAME_CLOCK_S)) < STEADY_AGREE:
                continue
            rid = "own"
            lines = _moved(sung, speed, shift)
        fresh = e.get("extras_of") == _sha1(lrc)
        at = _places([s for _, s in rows], [s for _, s in lines]) if rid == "own" else None
        keep.mkdir(exist_ok=True)
        remade = {"": to_lrc(lines)}
        for form in (".roman", ".en"):
            p = out / f"{tid}{form}.lrc"
            if p.exists() and at is not None:
                other = parse_lrc(p.read_text("utf-8"))
                if len(other) == len(rows):  # else it is made again from the new lines
                    moved = [(t, other[i][1]) for (t, _), i in zip(lines, at, strict=True)]
                    remade[form] = to_lrc(moved)
        for form in ("", ".roman", ".en"):
            p = out / f"{tid}{form}.lrc"
            if p.exists() and not (keep / p.name).exists():
                shutil.copy2(p, keep / p.name)
        kept = all(x in remade or not (out / f"{tid}{x}.lrc").exists() for x in (".roman", ".en"))
        for form, text in remade.items():
            _write_atomic(out / f"{tid}{form}.lrc", text)
        e["timed_by_ear"] = "lines"
        if rid != "own":
            e["record_id"] = rid
        if "extras_of" in e:
            e["extras_of"] = _sha1(lrc) if kept and fresh else ""
        _write_atomic(out / INDEX, json.dumps(index, ensure_ascii=False, indent=1))
        done[tid] = rid
        log(f"  {'own words' if rid == 'own' else 'record'} {PurePath(e['file']).stem}")
    log(f"lyrics timed for another edit: {len(done)}")
    return done


def _verses(segs: list[dict]) -> list[list[dict]]:
    """Runs of lines in one language, with no long rest in them."""
    out: list[list[dict]] = []
    for s in segs:
        last = out[-1][-1] if out else None
        if (
            last
            and last["lang"] == s["lang"]
            and s["words"][0]["start"] - last["words"][-1]["end"] < VERSE_GAP_S
        ):
            out[-1].append(s)
        else:
            out.append([s])
    return out


def _second_language(h: dict) -> bool:
    """Whether a song's transcript has a real verse in a second language. A line or two is more
    often a word made up in a quiet place, or the song's own language put into English."""
    segs = [{**s, "lang": NEIGHBOURS.get(s["lang"], s["lang"])} for s in h["segs"]]
    count: dict[str, int] = {}
    for s in segs:
        count[s["lang"]] = count.get(s["lang"], 0) + len(s["words"])
    main = max(count, key=count.get)
    other = _verses([s for s in segs if s["lang"] != main])
    return any(
        len(v) >= MIN_ADDED
        and confidence(v) >= VERSE_CONF
        and len({w["word"].strip().lower() for s in v for w in s["words"]}) >= VERSE_WORDS
        for v in other
    )


def fill(rows: list[tuple[float, str]], segs: list[dict]) -> list[tuple[float, str]] | None:
    """The lyrics with the verses in another language that they leave out, or None: nothing to add.
    Only sure verses, only where the lyrics show none, and never more of the language they have."""
    sung = [t for t, s in rows if s.strip()]
    if not sung or len({s.get("lang") for s in segs}) < 2:
        return None

    def free(s: dict) -> bool:
        a, b = s["words"][0]["start"], s["words"][-1]["end"]
        return not any(a - AFTER_LINE_S < t < b - 0.5 for t in sung)

    has: dict[str, int] = {}
    for s in segs:
        if not free(s):
            has[s["lang"]] = has.get(s["lang"], 0) + len(s["words"])
    if not has:
        return None
    main = max(has, key=has.get)
    # A verse is judged as a whole: line by line, it would come out with holes in it.
    left_out = _verses([s for s in segs if s["lang"] != main and free(s)])
    new = [s for v in left_out if confidence(v) >= VERSE_CONF for s in v]
    added = heard_lines(new)
    if sum(bool(s) for _, s in added) < MIN_ADDED:
        return None
    return sorted([*rows, *((t, s) for t, s in added if s)], key=lambda r: r[0])


_SCRIPT = {
    "ja": re.compile(r"[\u3040-\u30ff\u4e00-\u9fff]"),
    "zh": re.compile(r"[\u4e00-\u9fff]"),
    "ko": re.compile(r"[\uac00-\ud7a3]"),
    "hi": re.compile(r"[\u0900-\u097f]"),
    "te": re.compile(r"[\u0c00-\u0c7f]"),
}


def _has(rows: list[tuple[float, str]], lang: str) -> bool:
    """Whether the lyrics have lines in `lang`, by their script (Latin for the rest)."""
    lines = [s for _, s in rows if s.strip()]
    if lang in _SCRIPT:
        n = sum(bool(_SCRIPT[lang].search(s)) for s in lines)
    else:
        n = sum(not any(p.search(s) for p in _SCRIPT.values()) for s in lines)
    return n >= MIN_ADDED


def add_languages(folder: Path, log=print) -> dict[str, str]:
    """For songs heard in more than one language: SAICS's own transcripts are written again with
    every language in them, and people's lyrics get the verses they leave out. The files as they
    were go to `.saics/lyrics-before-languages/`; never touches the owner's overrides. Returns
    `{id: "again" or "lines"}`."""
    folder = Path(folder)
    out, keep = folder / ".saics" / "lyrics", folder / ".saics" / "lyrics-before-languages"
    index = load_index(folder)
    done = {}
    for tid, e in index.items():
        lrc = out / f"{tid}.lrc"
        if e.get("status") == "override" or "languages" in e or not lrc.exists():
            continue
        h = load_heard(folder, tid)
        if not h or len(h.get("heard_in") or []) < 2 or "windows" not in h:
            continue
        old = lrc.read_text("utf-8")
        if e.get("source") == "heard":
            has = parse_lrc(old)
            sure = (
                h["conf"] >= MIN_CONF
                and _second_language(h)
                and not all(_has(has, k) for k in h["heard_in"])
            )
            text = BY_EAR + "\n" + to_lrc(heard_lines(h["segs"])) if sure else old
        else:
            rows = fill(parse_lrc(old), h["segs"])
            text = PARTLY + "\n" + to_lrc(rows) if rows else old
        if text == old:
            continue
        keep.mkdir(exist_ok=True)
        for form in ("", ".roman", ".en"):
            p = out / f"{tid}{form}.lrc"
            if p.exists() and not (keep / p.name).exists():
                shutil.copy2(p, keep / p.name)
        _write_atomic(lrc, text)
        e["languages"] = h["heard_in"]  # its other forms are made again: `extras_of` no longer fits
        _write_atomic(out / INDEX, json.dumps(index, ensure_ascii=False, indent=1))
        done[tid] = "again" if e.get("source") == "heard" else "lines"
        log(f"  {'+'.join(h['heard_in'])} {PurePath(e['file']).stem}")
    log(f"lyrics with another language added: {len(done)}")
    return done
