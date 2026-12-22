"""Ten jumps, each four ways: the ordinary jump and three detours.

    python make_clips.py "<MusicFolder>"      (engine venv; one song at a time, about a minute)

Jumps Gemini rated 3 or lower mostly because the music behind them changes suddenly (the owner:
"use the ones that gemini reasoned as bad due to sudden bg change"). The one nearest the owner's own
example (0:55 to 1:43) comes first, then the four that measure most different from what the song
would have played, mixed with five that same_chords found: Gemini's words often weren't in the
audio. Reads Gemini's answers, the bundles and the features; writes only out/.
"""

from __future__ import annotations

import json
import random
import sys
import wave
from itertools import zip_longest
from pathlib import Path

import librosa
import numpy as np
import pyloudnorm as pyln
from saics.io import decode

from detour import SR, WAYS, background, level, plan, render, same_chords

HERE = Path(__file__).resolve().parent
GEMINI = HERE.parents[1] / "eval/results/gemini_jumps"
OUT = HERE / "out"
SONGS, LEAD, TAIL, SEED = 10, 8.0, 8.0, 5
EXAMPLE = (55.0, 103.0)
ON_BAR_S = 0.12
FROM_GEMINI = 4
MAX_OWN_DB = 6.0  # the song itself leaps more than this just there


def faulted() -> list:
    """The jumps Gemini faulted for the background, worst first, with its words."""
    clips = json.loads((GEMINI / "manifest.json").read_text("utf-8"))["clips"]
    said: dict = {}
    for line in (GEMINI / "runs.jsonl").read_text("utf-8").splitlines():
        run = json.loads(line)
        if run.get("ok"):
            said |= run["clips"]
    out = []
    for c in clips:
        v = said.get(c["id"])
        much = background(v) if v else None
        if much is not None:
            sort = ("timbre_jump", "energy_drop")
            words = [i["detail"] for i in v["issues"] if i["category"] in sort]
            pick = {"song": c["file"], "from": c["from_s"], "to": c["to_s"], "source": "gemini"}
            out.append((-much, v["rating"], c["file"], pick | {"gemini": words}))
    return [r[3] for r in sorted(out, key=lambda r: r[:3])]


def bars_of(root: Path, lib: dict, song: str) -> list | None:
    f = root / ".saics/tracks" / f"{lib[song]['id']}.json" if song in lib else None
    if f is None or not f.exists():
        return None
    b = json.loads(f.read_text("utf-8"))
    return [b["beats"][i] for i in b["downbeats"]]


def loud(y: np.ndarray) -> float:
    return float(pyln.Meter(SR).integrated_loudness(y.T))


def save(name: str, y: np.ndarray) -> None:
    ramp = np.minimum(1, np.arange(y.shape[1]) / (0.05 * SR))
    with wave.open(str(OUT / name), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip((y * ramp * ramp[::-1]).T, -1, 1) * 32767).astype("<i2").tobytes())


def tone(y: np.ndarray) -> np.ndarray:
    """The level of 40 bands in dB, overall loudness taken out."""
    m = librosa.feature.melspectrogram(y=y.mean(0), sr=SR, n_fft=4096, hop_length=2048, n_mels=40)
    db = librosa.power_to_db(m.mean(1) + 1e-8)
    return db - db.mean()


def try_song(root: Path, lib: dict, pick: dict) -> dict | None:
    """The pick with its plans, its audio, and how far the visit is from what the song would have
    played instead (dB a band). None: no room for it, or no longer on a bar line."""
    song, a, b = pick["song"], pick["from"], pick["to"]
    bars = bars_of(root, lib, song)
    if bars is None or max(min(abs(np.array(bars) - x)) for x in (a, b)) > ON_BAR_S:
        return None
    plans = {w: plan(bars, a, b, w) for w in WAYS}
    if None in plans.values() or plans["plain"]["leave"] < LEAD:
        return None
    if max(plans["plain"]["visit"][1], plans["onward"]["back"]) + TAIL > bars[-1]:
        return None
    y = decode(root / song, sr=SR, mono=False)
    y = np.stack([y, y]) if y.ndim == 1 else y
    p = plans["onward"]
    leave, back, (v0, v1) = p["leave"], p["back"], p["visit"]
    if abs(loud(cut(y, leave - LEAD, leave)) - loud(cut(y, back, back + TAIL))) > MAX_OWN_DB:
        return None
    change = float(np.abs(tone(cut(y, v0, v1)) - tone(cut(y, leave, back))).mean())
    return pick | {"plans": plans, "change_db": round(change, 1), "y": y}


def cut(y: np.ndarray, s: float, e: float) -> np.ndarray:
    return y[:, round(s * SR) : round(e * SR)]


def searched(root: Path, lib: dict) -> list:
    """Every original song's own best same_chords detour, most different first."""
    out = []
    for t in lib.values():
        feats = root / ".saics/features" / f"{t['id']}.npz"
        if t["class"] != "music" or t["version"] != "original" or not feats.exists():
            continue
        b = json.loads((root / ".saics/tracks" / f"{t['id']}.json").read_text("utf-8"))
        with np.load(feats) as z:
            found = same_chords(z["beat_feats"], b["beats"], b["downbeats"])
        if found and found[2] > 0:
            pick = {"song": t["file"], "from": found[0], "to": found[1], "source": "searched"}
            out.append((found[2], pick))
    return [p for _, p in sorted(out, key=lambda o: -o[0])]


def main(folder: str) -> None:
    root, rng = Path(folder), random.Random(SEED)
    OUT.mkdir(exist_ok=True)
    tracks = json.loads((root / ".saics/library.json").read_text("utf-8"))["tracks"]
    lib = {t["file"]: t for t in tracks}
    said = faulted()
    near = min(said, key=lambda j: abs(j["from"] - EXAMPLE[0]) + abs(j["to"] - EXAMPLE[1]))
    first = try_song(root, lib, near | {"source": "example"})
    chosen = [first]
    used = {lib[near["song"]]["group"]}
    tried = []
    for p in said:
        if p is not near and (t := try_song(root, lib, p)):
            tried.append({k: v for k, v in t.items() if k != "y"})
    for p in sorted(tried, key=lambda t: -t["change_db"]):
        if len(chosen) < 1 + FROM_GEMINI and lib[p["song"]]["group"] not in used:
            used.add(lib[p["song"]]["group"])
            chosen.append(try_song(root, lib, p))
    for p in searched(root, lib):
        if len(chosen) == SONGS:
            break
        if lib[p["song"]]["group"] not in used and (t := try_song(root, lib, p)):
            used.add(lib[p["song"]]["group"])
            chosen.append(t)
    theirs, found = chosen[1 : 1 + FROM_GEMINI], chosen[1 + FROM_GEMINI :]
    mixed = [t for pair in zip_longest(found, theirs) for t in pair if t]
    made = []
    for i, c in enumerate([first, *mixed]):
        y, plans, p = c.pop("y"), c["plans"], c["plans"]["plain"]
        home, away = loud(cut(y, p["leave"] - LEAD, p["leave"])), loud(cut(y, *p["visit"]))
        order = rng.sample(WAYS, len(WAYS))
        for k, way in enumerate(order):
            clip, _ = render(y, plans[way], LEAD, TAIL, level(home, away))
            clip *= 10 ** ((-16.0 - loud(clip)) / 20)
            clip *= min(1.0, 0.98 / float(np.abs(clip).max()))
            save(f"{i}-{k}.wav", clip)
        made.append({"order": order, "level_db": [round(home, 1), round(away, 1)]} | c)
        v = [round(x, 1) for x in (p["leave"], *p["visit"])]
        gain = round(level(home, away), 1)
        print(i, c["source"], v, "change", c["change_db"], "gain", gain, flush=True)
    (OUT / "songs.json").write_text(json.dumps(made, indent=1, ensure_ascii=False), "utf-8")


if __name__ == "__main__":
    main(sys.argv[1])
