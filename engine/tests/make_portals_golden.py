"""Writes tests/golden/portals_web.json: saics.portals and the key/tempo helpers on synthetic
songs, for the website's TS port (desktop/src/analysis/portals.test.ts). Run from `engine/`."""

import json
from pathlib import Path

import numpy as np

from saics import portals as P
from saics.structure import key_from_chroma, standardize, tempo_from_beats


def song(rng, sid, n, base=None, copy=None):
    feats = rng.normal(size=(n, 24))
    chroma = np.abs(rng.normal(size=(n, 12))) + 0.2
    if base is not None:
        for a, b, k in copy:  # bars a..a+k of the base song reappear at b..b+k
            feats[b : b + k] = base["feats"][a : a + k] + 0.05 * rng.normal(size=(k, 24))
            chroma[b : b + k] = base["chroma"][a : a + k]
    chroma = chroma / np.linalg.norm(chroma, axis=1, keepdims=True)
    energy = np.clip(0.6 + 0.3 * np.sin(np.arange(n) / 5.0) + 0.05 * rng.normal(size=n), 0, 1)
    bar_t = np.arange(n + 1) * 2.0
    sections = [{"start_bar": s, "end_bar": min(s + 16, n), "group": (s // 16) % 3} for s in range(0, n, 16)]
    return {"id": sid, "feats": feats, "chroma": chroma, "energy": energy, "bar_t": bar_t, "sections": sections}


def to_song(d):
    n = len(d["feats"])
    kinds = P.section_kinds(d["sections"], d["energy"], np.zeros(n), [], d["bar_t"])
    bar_kind = ["inst"] * n
    phrase = set()
    for s, k in zip(d["sections"], kinds, strict=True):
        for b in range(s["start_bar"], min(s["end_bar"], n)):
            bar_kind[b] = k
            if (b - s["start_bar"]) % 4 == 0:
                phrase.add(b)
    ph = np.array(sorted(phrase))
    bar_t = d["bar_t"]
    exits = ph[(ph >= P.CTX) & (ph < n - P.CTX) & (bar_t[ph] >= P.MIN_EXIT_S)]
    lands = ph[(ph >= P.CTX) & (ph < n - P.CTX) & (bar_t[-1] - bar_t[ph] >= P.MIN_LAND_LEFT_S)]
    s = P.Song(id=d["id"], file=d["id"] + ".mp3", group="", bpm=120.0, camelot="8B", meter=4,
               stable=True, bar_t=bar_t, x=standardize(d["feats"]), chroma=d["chroma"],
               vocal_edge=np.zeros(n), energy=d["energy"], kinds=kinds, bar_kind=bar_kind,
               phrase=ph, exits=exits, lands=lands, entries=[0], break_exits=[])  # fmt: skip
    return s, kinds


def main() -> None:
    rng = np.random.default_rng(7)
    a = song(rng, "a", 96)
    b = song(rng, "b", 80, base=a, copy=[(28, 36, 12), (60, 20, 12)])
    sa, ka = to_song(a)
    sb, kb = to_song(b)
    m = P.match_pair(sa, sb)
    cands = [{"from_bar": fa, "to": "b", "to_bar": tb, "score": round(sc, 4)} for sc, fa, tb, _c, _h in m]
    cands += [{"from_bar": fa + 1, "to": "c", "to_bar": tb, "score": round(sc - 0.01, 4)} for sc, fa, tb, _c, _h in m]
    beats = np.cumsum(np.r_[0.0, 0.5 + 0.004 * rng.normal(size=300)])
    chroma_beats = np.abs(rng.normal(size=(12, 200))) + np.array([3, 0, 1, 0, 2, 1.5, 0, 2.5, 0, 1, 0, 1.2])[:, None]
    out = {
        "a": {k: (v.tolist() if isinstance(v, np.ndarray) else v) for k, v in a.items()},
        "b": {k: (v.tolist() if isinstance(v, np.ndarray) else v) for k, v in b.items()},
        "kinds_a": ka, "kinds_b": kb,
        "match": [[round(sc, 6), fa, tb, round(c, 6), round(h, 6)] for sc, fa, tb, c, h in m],
        "cands": cands,
        "pruned": P.prune(cands),
        "camelot": [[x, y, P.camelot_compatible(x, y)] for x, y in
                    [("8B", "8B"), ("8B", "9B"), ("8B", "7B"), ("8B", "8A"), ("12A", "1A"), ("8B", "10B"), ("3A", "3B"), ("", "8B")]],
        "tempo_close": [[x, y, P.tempo_close(x, y)] for x, y in [(120, 125), (120, 127), (0, 120), (100, 104.9)]],
        "beats": beats.tolist(), "tempo": list(tempo_from_beats(beats)),
        "chroma_beats": chroma_beats.tolist(), "key": list(key_from_chroma(chroma_beats)),
    }
    Path("tests/golden/portals_web.json").write_text(json.dumps(out), encoding="utf-8")
    print(len(m), "portals,", len(out["pruned"]), "kept; key", out["key"], "tempo", out["tempo"])


if __name__ == "__main__":
    main()
