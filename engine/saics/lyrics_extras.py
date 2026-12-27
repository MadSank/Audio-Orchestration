"""Lyrics three ways: original, romanised and English, for Hindi, Japanese and Telugu songs.

`.saics/lyrics/<id>.lrc` is the original (from `lyrics.fetch`); this module adds
`<id>.roman.lrc` (the same words in English letters, as sung) and `<id>.en.lrc` (what they mean),
with exactly the original's timestamps.
Design: docs/superpowers/specs/2026-12-04-lyrics-three-ways-design.md.
"""

from __future__ import annotations

import hashlib
import json
import re
from collections.abc import Callable
from pathlib import Path

from saics.lyrics import parse_lrc

# ── which songs ──

_RANGES = {
    "deva": [(0x0900, 0x097F)],
    "telu": [(0x0C00, 0x0C7F)],
    "ja": [(0x3040, 0x30FF), (0x4E00, 0x9FFF)],
}
LANG_OF_SCRIPT = {"deva": "hi", "telu": "te", "ja": "ja"}

# Very common Hindi words as written in English letters. Everyday English words ("the", "to") are
# left out; the few kept ("main", "ho", "hum") don't pass the threshold on their own.
HINDI_WORDS = frozenset(
    """hai hain ho main mein mai mera meri mere tera teri tere tum tu tumhe tumhari hum humko
    hamara nahi nahin na kya kyun kyon kaise kab jab tab yeh ye woh wo voh dil pyaar pyar ishq
    jaan zindagi aankhen aankhon sapne saath bin bina ab abhi phir fir kabhi sab kuch koi kahin
    yahan wahan ke ki ka ko se pe par bhi hi toh aur re ve vi chal chale chalna hoon hu
    raha rahi rahe tha thi gaya gayi diya liya karo karna kar sakte sakta sakti dekho
    dekha baat baatein raat din rab khuda mujhe mujhko tujhe tujhko apna apni apne""".split()
)
LATIN_HINDI_SHARE = 0.25
# Words that are also English chants or words ("hi ho", "na na", "main", "bin"): they count towards
# the share but not towards the different Hindi words a song needs (a chant can't pass alone).
SHARED_WORDS = frozenset("na hi ho re ve vi ye main par bin din".split())
LATIN_HINDI_MIN_WORDS = 5
MIN_NATIVE_LINES = 3  # different lines in another script: a verse, not a word or two
NATIVE_SHARE = 0.2  # a kanji or a Devanagari syllable carries several Latin letters' worth

_WORD = re.compile(r"[a-z]+")


def script_of(text: str) -> str:
    """The song's script: "deva", "telu" or "ja" when that script has at least `NATIVE_SHARE` of
    the letters (English lines inside a J-pop song don't make it English), else "latin", or "none"
    when there are no letters."""
    counts = dict.fromkeys(["deva", "telu", "ja", "latin"], 0)
    for ch in text:
        o = ord(ch)
        if ("a" <= ch <= "z") or ("A" <= ch <= "Z"):
            counts["latin"] += 1
            continue
        for name, ranges in _RANGES.items():
            if any(lo <= o <= hi for lo, hi in ranges):
                counts[name] += 1
                break
    total = sum(counts.values())
    if not total:
        return "none"
    native = max(LANG_OF_SCRIPT, key=counts.get)
    return native if counts[native] >= NATIVE_SHARE * total else "latin"


def stays(line: str) -> bool:
    """A line that is the same in every form: English, or only marks and numbers. Letters of a
    script `script_of` doesn't know, such as Korean, are not."""
    foreign = any(c.isalpha() and ord(c) > 0x24F for c in line)
    return bool(line.strip()) and not foreign and script_of(line) in ("latin", "none")


def detect_lang(lrc_text: str) -> tuple[str | None, bool]:
    """(`hi` | `ja` | `te` | None, written in Latin letters?) for a song's lyrics."""
    text = "\n".join(s for _, s in parse_lrc(lrc_text))
    script = script_of(text)
    if script == "latin":  # an English song with a verse in another language
        found = [script_of(s) for s in {s.strip() for _, s in parse_lrc(lrc_text)}]
        most = max(LANG_OF_SCRIPT, key=found.count)
        if found.count(most) >= MIN_NATIVE_LINES:
            script = most
    if script in LANG_OF_SCRIPT:
        return LANG_OF_SCRIPT[script], False
    if script == "latin":
        words = _WORD.findall(text.lower())
        share = sum(w in HINDI_WORDS for w in words) / len(words) if words else 0.0
        distinct = {w for w in words if w in HINDI_WORDS and w not in SHARED_WORDS}
        if share >= LATIN_HINDI_SHARE and len(distinct) >= LATIN_HINDI_MIN_WORDS:
            return "hi", True
    return None, False


# ── making the extras ──

LANG_NAME = {"hi": "Hindi", "ja": "Japanese", "te": "Telugu"}
KINDS = ("roman", "en")  # extra files: <id>.roman.lrc, <id>.en.lrc
STYLE = {
    "ja": "Hepburn without macrons, particles as sung (wa, o, e), words separated by spaces",
    "hi": "the casual way fans type it, no accent marks (dil se kaho, dil se)",
    "te": "the casual way fans type it, no accent marks (gaali vaaluga)",
}


class ExtrasUnavailable(RuntimeError):
    """Gemini can't be reached (quota, not signed in, error): stop asking it for this run."""


class BadReply(ExtrasUnavailable):
    """Gemini answered, twice, with something that doesn't fit the lines: this song only."""


Backup = Callable[[list[str], str], tuple["list[str] | None", "list[str] | None"]]


def _prompt(texts: list[str], lang: str, latin: bool) -> str:
    name = LANG_NAME[lang]
    fields = '"i", "roman", "en"' + (', "orig"' if latin else "")
    rows = "\n".join(f"{i}\t{t}" for i, t in enumerate(texts) if t.strip())
    orig = (
        f' The lines are {name} written in English letters; "orig" is the same line in Devanagari.'
        if latin
        else ""
    )
    return (
        f"These are the lines of a {name} song's lyrics, numbered. For every line give "
        f'"roman": the same words in English letters as sung ({STYLE[lang]}), and "en": what the '
        f"line means in natural English.{orig} Lines already in English stay exactly as they "
        f"are in every field; lines in any other language get the same treatment as the "
        f"{name} ones. Answer with only a JSON array of objects with the keys {fields}, "
        f"one per numbered line, in the same order, nothing else.\n\nLINES:\n{rows}\n"
    )


def _parse_reply(reply: str, texts: list[str], latin: bool) -> list[dict]:
    """One dict per line of `texts` (blank lines -> empty strings); ValueError if it doesn't fit."""
    m = re.search(r"\[.*\]", reply, re.S)
    rows = json.loads(m.group(0)) if m else None
    want = [i for i, t in enumerate(texts) if t.strip()]
    keys = KINDS + (("orig",) if latin else ())
    if not isinstance(rows, list) or [r.get("i") if isinstance(r, dict) else None
                                      for r in rows] != want:  # fmt: skip
        raise ValueError("lines missing, extra or out of order")
    out = [dict.fromkeys(keys, "") for _ in texts]
    for r in rows:
        for k in keys:
            v = r.get(k)
            if not isinstance(v, str) or not v.strip():
                raise ValueError(f"line {r['i']}: empty {k}")
            out[r["i"]][k] = v.strip()
    return out


def gemini_lines(texts: list[str], lang: str, latin: bool, ask) -> list[dict]:
    """Romanised and English (and, for Hindi in Latin letters, Devanagari) for every line."""
    from saics.gemini_judge import GeminiError

    prompt = _prompt(texts, lang, latin)
    for _ in range(2):
        try:
            reply = ask(prompt, [], timeout_s=600)
        except GeminiError as e:
            raise ExtrasUnavailable(str(e)) from e
        try:
            return _parse_reply(reply, texts, latin)
        except (ValueError, json.JSONDecodeError):
            continue
    raise BadReply("Gemini's reply didn't fit the lines, twice")


def _sha1(text: str) -> str:
    return hashlib.sha1(text.encode("utf-8")).hexdigest()


def _forms_on_disk(out: Path, tid: str, text: str, kinds: list[str]) -> dict[str, dict]:
    """A finished song's lines, original text -> its forms, read back from its files."""
    cols = {"orig": [s for _, s in parse_lrc(text)]}
    for k in kinds:
        cols[k] = [s for _, s in parse_lrc((out / f"{tid}.{k}.lrc").read_text("utf-8"))]
    if any(len(c) != len(cols["orig"]) for c in cols.values()):
        return {}  # out of step (edited by hand): versions ask for their own
    rows = {}
    for i, t in enumerate(cols["orig"]):
        if t.strip():
            row = {k: c[i] for k, c in cols.items()}
            row.setdefault("roman", t)
            row.setdefault("en", "")
            rows[t] = rows[row["roman"]] = row
    return rows


def make_extras(folder: Path, ask=None, backup: Backup | None = None, force: bool = False,
                log=print) -> dict:  # fmt: skip
    """`<id>.roman.lrc` and `<id>.en.lrc` for every Hindi, Japanese or Telugu song with lyrics,
    with the original's timestamps; made once per original (`extras_of`)."""
    from saics.lyrics import INDEX, _write_atomic, load_index, to_lrc

    if ask is None:
        from saics.gemini_judge import ask
    folder = Path(folder)
    out = folder / ".saics" / "lyrics"
    index = load_index(folder)
    counts = {"gemini": 0, "rules": 0, "skipped": 0, "none": 0}
    gemini_on = True
    by_text: dict[str, dict[str, dict]] = {}  # anchor id -> original line -> its forms

    def clear(tid, e) -> bool:
        """Drops a song's extras, on disk and in the index, whatever the entry still says (a
        re-fetch or a withdrawn retime has already rewritten it). True when the index changed."""
        for k in KINDS:
            (out / f"{tid}.{k}.lrc").unlink(missing_ok=True)
        return any(
            [e.pop(f, None) is not None for f in ("lang", "extras", "extras_source", "extras_of")]
        )

    if out.is_dir():  # extras whose song has left the index entirely
        for f in out.glob("*.lrc"):
            parts = f.name.split(".")
            if len(parts) == 3 and parts[1] in KINDS and parts[0] not in index:
                f.unlink()

    def save_index():
        _write_atomic(out / INDEX, json.dumps(index, ensure_ascii=False, indent=1))

    order = sorted(index, key=lambda t: index[t].get("source") == "retimed")  # versions last
    for tid in order:
        e = index[tid]
        lrc = out / f"{tid}.lrc"
        if not lrc.exists():
            if clear(tid, e):
                save_index()
            continue
        text = lrc.read_text("utf-8")
        lang, latin = detect_lang(text)
        if not lang:
            if clear(tid, e):
                save_index()
            continue
        sources = set((e.get("extras_source") or {}).values())
        done = (
            e.get("extras_of") == _sha1(text)
            and sources
            and (sources == {"gemini"} or not gemini_on)
            and all((out / f"{tid}.{k}.lrc").exists() for k in e.get("extras", []))
        )  # a file deleted by hand is made again
        if done and not force:
            counts["skipped"] += 1
            by_text[tid] = _forms_on_disk(out, tid, text, e.get("extras", []))
            continue
        lines = parse_lrc(text)
        times, texts = [t for t, _ in lines], [s for _, s in lines]
        keep = [not latin and stays(t) for t in texts]
        forms: list[dict] | None = None
        src: dict[str, str] = {}
        anchor = e.get("anchor") if e.get("source") == "retimed" else None
        if anchor and anchor in by_text:
            amap = by_text[anchor]
            miss = [t for t in texts if t.strip() and t not in amap]
            roman, en = backup(miss, lang) if backup and miss else (None, None)
            fill = {t: {"orig": t, "roman": (roman or miss)[i], "en": (en or [""] * len(miss))[i]}
                    for i, t in enumerate(miss)}  # fmt: skip
            forms = [dict(amap.get(t) or fill[t]) if t.strip() else
                     dict.fromkeys(("orig",) + KINDS, "") for t in texts]  # fmt: skip
            src = dict(index[anchor].get("extras_source") or {})
        elif gemini_on:
            try:
                forms = gemini_lines(texts, lang, latin, ask)
                src = {"roman": "gemini", "en": "gemini"}
            except BadReply as err:
                log(f"  {tid}: {err}; using the backup")
            except ExtrasUnavailable as err:
                gemini_on = False
                log(f"  Gemini unavailable ({err}); the backup does the rest of this run")
        if forms is None:
            roman, en = backup(texts, lang) if backup else (None, None)
            if latin:
                roman = None  # the Latin text is already the romanised form; no Devanagari
            forms = [{"roman": (roman or [""] * len(texts))[i], "en": (en or [""] * len(texts))[i]}
                     for i in range(len(texts))]  # fmt: skip
            src = {k: v for k, v in (("roman", "rules" if roman else None),
                                     ("en", "madlad" if en else None)) if v}  # fmt: skip
        if (
            latin
            and forms
            and all(f.get("orig") for f, t in zip(forms, texts, strict=True) if t.strip())
        ):
            for f, t in zip(forms, texts, strict=True):
                f["roman"] = t  # lrclib's Latin text is the romanised form
            by = "".join(s + "\n" for s in text.splitlines()[:1] if s.startswith("[by:"))
            rows = zip(times, [f.get("orig", "") for f in forms], strict=True)
            text = by + to_lrc(list(rows))  # the app shows who heard the words
            _write_atomic(lrc, text)
        for f, t, k in zip(forms, texts, keep, strict=True):
            if k:  # an English line inside the song stays as it is
                f["roman"] = f["en"] = t
        clear(tid, e)
        for kind in src:
            _write_atomic(
                out / f"{tid}.{kind}.lrc",
                to_lrc(list(zip(times, [f[kind] for f in forms], strict=True))),
            )
        by_text[tid] = {}
        for f, t in zip(forms, texts, strict=True):
            if t.strip():
                row = {**f, "orig": f.get("orig") or t}
                by_text[tid][row["orig"]] = by_text[tid][t] = row  # Latin Hindi: by either text
        if src:
            have = [k for k in KINDS if k in src]
            e.update(lang=lang, extras=have, extras_source={k: src[k] for k in have},
                     extras_of=_sha1(text))  # fmt: skip
            counts["gemini" if "gemini" in src.values() else "rules"] += 1
        else:
            e["lang"] = lang
            counts["none"] += 1
        save_index()
    log(f"lyrics extras: {counts}")
    return counts


# ── the backup: rule-based romanisation (no network) ──


# Devanagari and Telugu, letter by letter, in the casual spelling fans use (no accent marks).
def _table(letters: str, spellings: str) -> dict[str, str]:
    return dict(zip(letters, spellings.split(), strict=True))


_CONS = {
    **_table("कखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसह",
             "k kh g gh n ch chh j jh n t th d dh n t th d dh n p ph b bh m y r l v sh sh s h"),
    **_table("కఖగఘఙచఛజఝఞటఠడఢణతథదధనపఫబభమయరఱలళవశషసహ",
             "k kh g gh n ch chh j jh n t th d dh n t th d dh n p ph b bh m y r r l l v sh sh s h"),
}  # fmt: skip
_NUKTA = {"क": "q", "ख": "kh", "ग": "gh", "ज": "z", "ड": "d", "ढ": "rh", "फ": "f", "य": "y"}
_VOWELS = {
    **_table("अआइईउऊऋएऐओऔ", "a aa i ee u oo ri e ai o au"),
    **_table("అఆఇఈఉఊఋఎఏఐఒఓఔ", "a aa i ee u oo ru e e ai o o au"),
}  # fmt: skip
_SIGNS = {
    **_table("ािीुूृेैोौ", "aa i ee u oo ri e ai o au"),
    **_table("ాిీుూృెేైొోౌ", "aa i ee u oo ru e e ai o o au"),
}  # fmt: skip
_NASAL = set("ंँం")  # anusvara, chandrabindu
_VIRAMA = set("्్")
_NUKTA_SIGN = "़"
_VISARGA = set("ःః")
_DANDA = {"।": ".", "॥": "."}


# Letters with the nukta built in (one character each), as most Hindi lyrics type them.
_CONS.update(_table("".join(map(chr, range(0x958, 0x960))), "q kh gh z d rh f y"))  # U+0958..F


def _units(word: str) -> list[dict]:
    """A word as syllables: consonant `c`, vowel `v` (None: the inherent a), `coda` (n, h)."""
    units: list[dict] = []
    chars = list(word)
    for i, ch in enumerate(chars):
        if ch in _CONS:
            nukta = i + 1 < len(chars) and chars[i + 1] == _NUKTA_SIGN
            units.append({"c": _NUKTA.get(ch, _CONS[ch]) if nukta else _CONS[ch], "v": None,
                          "coda": ""})  # fmt: skip
        elif ch == _NUKTA_SIGN:
            continue
        elif ch in _SIGNS and units and units[-1]["c"]:
            units[-1]["v"] = _SIGNS[ch]
        elif ch in _VIRAMA and units:
            units[-1]["v"] = ""
        elif (ch in _NASAL or ch in _VISARGA) and units:
            units[-1]["coda"] += "n" if ch in _NASAL else "h"
        elif ch in _VOWELS:
            units.append({"c": "", "v": _VOWELS[ch], "coda": ""})
        else:
            units.append({"c": "", "v": _DANDA.get(ch, ch), "coda": "", "raw": True})
    return units


def _hindi_word(units: list[dict]) -> str:
    letters = [i for i, u in enumerate(units) if not u.get("raw")]
    # Which inherent a's are silent, from the end of the word back: the last one (dil), and one
    # between two sounded syllables (rakhna, tujhse) unless the next was just dropped (kaajal).
    for n in range(len(letters) - 1, -1, -1):
        u = units[letters[n]]
        if not u["c"] or u["v"] is not None:
            continue
        if n == len(letters) - 1:
            u["v"] = "" if n else None  # alone, it keeps its a (na)
            continue
        prev, nxt = units[letters[n - 1]] if n else None, units[letters[n + 1]]
        if prev and prev["v"] != "" and not prev["coda"] and nxt["c"] and nxt["v"] != "":
            u["v"] = ""
    end = letters[-1] if letters else -1
    out = []
    for n, u in enumerate(units):
        if u.get("raw"):
            out.append(u["v"])
            continue
        v = "a" if u["v"] is None else u["v"]
        coda = u["coda"]
        nxt = units[n + 1] if n + 1 < len(units) else None
        if coda == "n" and nxt and nxt["c"] in ("n", "m"):
            coda = ""  # maine, not mainne
        if n == end:
            if coda == "n" and v == "e":
                v = "ei"  # mein
            elif v == "ee":
                v = "i"  # meri, nahin
            elif v == "oo" and not coda:
                v = "u"  # tu
            elif v == "aa":
                v = "a"  # tera, hua
        if not u["c"] and v == "oo" and n and units[n - 1]["v"]:
            v = "u"  # jaaun
        out.append(u["c"] + v + coda)
    return "".join(out)


def _indic_to_latin(line: str, lang: str) -> str:
    words = []
    for w in line.split(" "):
        units = _units(w)
        if lang == "hi":
            words.append(_hindi_word(units))
        else:  # Telugu keeps every a; a long a at the end is written short (vaaluga)
            r = "".join(u["c"] + ("a" if u["v"] is None else u["v"]) + u["coda"] for u in units)
            words.append(re.sub(r"aa(?=[^a-z]*$)", "a", r))
    return " ".join(words)


_katsu = None


def _japanese_to_latin(line: str) -> str:
    global _katsu
    if _katsu is None:
        import cutlet

        _katsu = cutlet.Cutlet()
        _katsu.use_foreign_spelling = False
    return _katsu.romaji(line)


def rules_backup(texts: list[str], lang: str) -> tuple[list[str] | None, None]:
    """Romanised lines without Gemini: fixed letter tables for Hindi and Telugu, a reading
    dictionary for Japanese. Lines already in English letters stay as they are. No English."""
    roman = []
    for t in texts:
        if not t.strip() or t.isascii():
            roman.append(t)
        elif lang == "ja":
            roman.append(_japanese_to_latin(t))
        else:
            roman.append(_indic_to_latin(t, lang))
    return roman, None
