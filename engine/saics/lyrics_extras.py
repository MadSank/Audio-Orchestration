"""Lyrics three ways: original, romanised and English, for Hindi, Japanese and Telugu songs.

`.saics/lyrics/<id>.lrc` is the original (from `lyrics.fetch`); this module adds
`<id>.roman.lrc` (the same words in English letters, as sung) and `<id>.en.lrc` (what they mean),
with exactly the original's timestamps.
Design: docs/superpowers/specs/2026-12-04-lyrics-three-ways-design.md.
"""

from __future__ import annotations

import re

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


def detect_lang(lrc_text: str) -> tuple[str | None, bool]:
    """(`hi` | `ja` | `te` | None, written in Latin letters?) for a song's lyrics."""
    text = "\n".join(s for _, s in parse_lrc(lrc_text))
    script = script_of(text)
    if script in LANG_OF_SCRIPT:
        return LANG_OF_SCRIPT[script], False
    if script == "latin":
        words = _WORD.findall(text.lower())
        if words and sum(w in HINDI_WORDS for w in words) / len(words) >= LATIN_HINDI_SHARE:
            return "hi", True
    return None, False
