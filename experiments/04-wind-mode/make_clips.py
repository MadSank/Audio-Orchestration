"""Ten 20 s excerpts, each as the app plays it now and in Wind mode, plus a loop of wind.

    python make_clips.py "<MusicFolder>"      (engine venv; about a minute, one song at a time)

Picks passages that go from quiet to loud with singing in them, from ten different songs. Five pairs
are equally loud (does the sound itself help?), five have Wind mode 3 LU louder (does the extra
level it makes room for help?). Writes only out/, which git ignores.
"""

from __future__ import annotations

import json
import random
import sys
import wave
from pathlib import Path

import numpy as np
from scipy.signal import butter, sosfilt

from wind_mode import SR, lufs, match, wind, wind_mode

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parents[1] / "engine"))
from saics.io import decode  # noqa: E402

OUT = HERE / "out"
SECONDS, PAIRS, NORMAL, LOUDER = 20, 10, -14.0, 3.0
SEED = 4


def passages(root: Path) -> list:
    """(spread, file, start) of the best passage of each song, widest quiet-to-loud range first."""
    lib = json.loads((root / ".saics/library.json").read_text("utf-8"))
    best = {}
    for t in lib["tracks"]:
        bundle = root / ".saics/tracks" / f"{t['id']}.json"
        if t["version"] != "original" or not bundle.exists():
            continue
        b = json.loads(bundle.read_text("utf-8"))
        beats, bars = np.array(b["beats"]), np.array(b["downbeats"])
        voice, energy = np.array(b["vocal_activity"]), np.array(b["bar_energy"], float)
        n = min(len(bars), len(energy))
        for i in range(4, n - 8):  # not the intro
            inside = [j for j in range(i, n) if bars[j] < bars[i] + SECONDS - 2]
            sung = voice[(beats >= bars[i]) & (beats < bars[i] + SECONDS)]
            if bars[i] + SECONDS > beats[-1] or len(inside) < 6 or sung.mean() < 0.5:
                continue
            e = energy[inside]
            spread = float(np.percentile(e, 85) - np.percentile(e, 15))
            if spread > best.get(t["group"], (0,))[0]:
                best[t["group"]] = (spread, t["file"], float(bars[i]))
    return sorted(best.values(), reverse=True)


def save(name: str, y: np.ndarray) -> None:
    with wave.open(str(OUT / name), "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(y.T, -1, 1) * 32767).astype("<i2").tobytes())


def fades(y: np.ndarray) -> np.ndarray:
    ramp = np.minimum(1, np.arange(y.shape[1]) / (0.05 * SR))
    return y * ramp * ramp[::-1]


def heard(y: np.ndarray, noise: np.ndarray) -> float:
    """Share of the time (in 0.2 s steps) that 1-4 kHz, where words are, is above the wind's."""
    band = butter(4, (1000, 4000), "band", fs=SR, output="sos")
    step = SR // 5
    n = min(y.shape[1], noise.shape[1]) // step * step
    p, q = (
        np.mean(sosfilt(band, x[:, :n]) ** 2, axis=0).reshape(-1, step).mean(axis=1)
        for x in (y, noise)
    )
    return float(np.mean(p > q))


def main(folder: str) -> None:
    OUT.mkdir(exist_ok=True)
    rng = random.Random(SEED)
    noise = wind(24, seed=SEED)
    save("wind.wav", noise)
    pool = passages(Path(folder))[:40]
    rng.shuffle(pool)
    pairs = []
    for _, file, start in pool[:PAIRS]:
        i = len(pairs)
        extra = LOUDER if i % 2 else 0.0
        y = decode(Path(folder) / file, sr=SR, mono=False)
        # Wind mode runs from two seconds earlier, as it would mid-song
        a, lead = int(start * SR), 2 * SR
        cut = y[:, a - lead : a + SECONDS * SR]
        now = fades(match(cut[:, lead:], NORMAL))
        new = fades(
            match(wind_mode(cut * 10 ** ((NORMAL - lufs(cut)) / 20))[:, lead:], NORMAL + extra)
        )
        wind_is = rng.choice("ab")
        save(f"{i}-{wind_is}.wav", new)
        save(f"{i}-{'b' if wind_is == 'a' else 'a'}.wav", now)
        level = [round(float(lufs(x)), 1) for x in (now, new)]
        loud = [10 ** (db / 20) * noise for db in (0, 6, 12)]
        pairs.append(
            {"wind_is": wind_is, "extra_lu": extra, "lufs": level,
             "peak": round(float(np.abs(new).max()), 3), "file": file, "start": start,
             "heard": [[round(heard(x, w), 2) for w in loud] for x in (now, new)]}
        )  # fmt: skip
        print(
            i,
            {k: v for k, v in pairs[-1].items() if k not in ("file", "start", "wind_is")},
            flush=True,
        )
    (OUT / "pairs.json").write_text(json.dumps(pairs, indent=1), "utf-8")


if __name__ == "__main__":
    main(sys.argv[1])
