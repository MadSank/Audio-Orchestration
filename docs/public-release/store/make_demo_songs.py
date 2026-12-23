"""Songs for the Play Store screenshots: made from nothing, with invented names and artists.

    python docs/public-release/store/make_demo_songs.py <empty folder outside the repo>

Every sound is computed here, so no recording and nobody's library appears in the store. Sections repeat to
the sample, so the phone's own analysis finds jumps in them. Needs numpy and ffmpeg.
"""

import subprocess
import sys
from pathlib import Path

import numpy as np

SR = 32000
# artist, title, BPM, root (MIDI), chords (semitones above the root, minor?), all invented
SONGS = [
    ("Paper Lanterns", "Night Bus Home", 92, 45, [(0, 1), (8, 0), (3, 0), (10, 0)]),
    ("Kite Weather", "Salt on the Window", 104, 43, [(0, 0), (7, 0), (9, 1), (5, 0)]),
    ("The Slow Ferry", "Harbour Lights Out", 84, 41, [(0, 0), (9, 1), (5, 0), (7, 0)]),
    ("Oru", "Glass Orchard", 118, 45, [(0, 1), (5, 1), (8, 0), (7, 0)]),
    ("Marigold Static", "Second Hand Summer", 126, 48, [(0, 0), (4, 1), (5, 0), (7, 0)]),
    ("Low Tide Radio", "Ten Miles of Rain", 96, 40, [(0, 1), (3, 0), (10, 0), (5, 1)]),
    ("Paper Lanterns", "Copper Moon", 100, 47, [(0, 1), (10, 0), (8, 0), (10, 0)]),
    ("Kite Weather", "Everything But the Map", 112, 44, [(0, 0), (5, 0), (9, 1), (7, 0)]),
    ("Juniper Lane", "Letters from the Attic", 88, 42, [(0, 0), (5, 0), (0, 0), (7, 0)]),
    ("Oru", "Velvet Engine", 108, 43, [(0, 1), (8, 0), (5, 1), (7, 0)]),
]
FORM = "IVCVCBCO"  # intro, verse, chorus, bridge, outro
BARS = {"I": 4, "V": 8, "C": 8, "B": 8, "O": 4}


def tone(f: float, n: int, partials: list[float], decay: float) -> np.ndarray:
    t = np.arange(n) / SR
    wave = sum(a * np.sin(2 * np.pi * f * (k + 1) * t) for k, a in enumerate(partials))
    edge = np.minimum(1, np.minimum(t / 0.008, (n / SR - t) / 0.02))
    return wave * np.exp(-t * decay) * np.maximum(edge, 0)


def add(out: np.ndarray, at: float, sound: np.ndarray, gain: float) -> None:
    i = round(at * SR)
    end = min(len(out), i + len(sound))
    out[i:end] += gain * sound[: end - i]


def section(kind: str, bpm: float, root: int, chords: list[tuple[int, int]], rng: np.random.Generator) -> np.ndarray:
    beat = 60 / bpm
    out = np.zeros(round(BARS[kind] * 4 * beat * SR))
    hz = lambda note: 440 * 2 ** ((note - 69) / 12)
    n = lambda beats: round(beats * beat * SR)
    t = np.arange(round(0.18 * SR)) / SR
    kick = np.sin(2 * np.pi * (45 * t + 6 * (1 - np.exp(-t * 28)))) * np.exp(-t * 18)
    noise = rng.standard_normal(len(t))
    snare = (noise * 0.7 + np.sin(2 * np.pi * 190 * t)) * np.exp(-t * 24)
    hat = np.diff(noise, prepend=0) * np.exp(-t * 75)
    scale = [0, 2, 3, 5, 7, 8, 10] if chords[0][1] else [0, 2, 4, 5, 7, 9, 11]
    phrase = rng.integers(0, 7, 16)  # the section's own tune, the same every four bars
    for bar in range(BARS[kind]):
        up, minor = chords[bar % 4] if kind != "B" else chords[(bar + 2) % 4]
        b0 = bar * 4 * beat
        for third in (0, 3 if minor else 4, 7):
            add(out, b0, tone(hz(root + 12 + up + third), n(4), [1, 0.4, 0.15], 0.5), 0.10)
        for q in range(4):
            if kind != "I":
                add(out, b0 + q * beat, tone(hz(root - 12 + up), n(0.9), [1, 0.5, 0.2], 3), 0.26)
            if kind in "VCO" and q % 2 == 0:
                add(out, b0 + q * beat, kick, 0.7)
            if kind in "VC" and q % 2:
                add(out, b0 + q * beat, snare, 0.22 if kind == "V" else 0.32)
            for half in (0, 0.5):
                add(out, b0 + (q + half) * beat, hat, 0.10 if kind == "C" else 0.05)
            if kind in "CB" or (kind == "V" and q % 2 == 0):
                note = root + 24 + scale[phrase[(bar % 4) * 4 + q]]
                add(out, b0 + q * beat, tone(hz(note), n(0.95), [1, 0.3, 0.3, 0.1], 2.5), 0.15 if kind == "C" else 0.09)
    return out


def song(index: int) -> np.ndarray:
    _, _, bpm, root, chords = SONGS[index]
    rng = np.random.default_rng(index)
    parts = {kind: section(kind, bpm, root, chords, rng) for kind in "IVCBO"}
    out = np.concatenate([parts[k] for k in FORM])
    return (out / np.abs(out).max() * 0.8).astype(np.float32)


def main(folder: Path) -> None:
    folder.mkdir(parents=True, exist_ok=True)
    if any(folder.iterdir()):
        sys.exit("That folder isn't empty.")
    for i, (artist, title, *_) in enumerate(SONGS):
        subprocess.run(
            ["ffmpeg", "-v", "error", "-threads", "1", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-",
             "-metadata", f"artist={artist}", "-metadata", f"title={title}", "-b:a", "128k",
             str(folder / f"{artist} - {title}.mp3")],
            input=song(i).tobytes(), check=True)
    print(len(SONGS), "songs")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
