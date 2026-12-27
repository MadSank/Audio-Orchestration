"""Writes tests/golden/sounds_parity.json: what the phone's live sounds must match (hard rule 5).

The phone plays a song at its new speed first and applies the effect after, so librosa.resample is
an identity here: what is compared is everything versions.py does after the speed change. These
chains have no randomness, so the samples themselves are compared (every STRIDE-th one), not a
fingerprint. Input: make_vinyl_parity's signal (L = sweep, R = clicks), first SECONDS.

    python tests/make_sounds_parity.py
"""

import json
from pathlib import Path
from unittest import mock

import golden_util as g
import numpy as np
from make_vinyl_parity import signal

from saics import versions as v

SECONDS = 4
STRIDE = 97
CHAINS = {
    "slowed_reverb": v._apply_slowed_reverb,
    "bass_boost": v._apply_bass_boost,
    "8d_audio": v._apply_8d_audio,
    "lofi_vhs": v._apply_lofi_vhs,
    "underwater": v._apply_underwater,
}


def main() -> None:
    out: dict = {"seconds": SECONDS, "stride": STRIDE}
    for sr in g.RATES:
        x = signal(sr)[:, : SECONDS * sr]
        with mock.patch.object(v.librosa, "resample", lambda y, **_: y):
            out[str(sr)] = {
                name: np.round(np.asarray(chain(x, sr), np.float64)[:, ::STRIDE], 5).tolist()
                for name, chain in CHAINS.items()
            }
    path = Path(__file__).parent / "golden" / "sounds_parity.json"
    path.write_text(json.dumps(out, separators=(",", ":")))
    print("wrote", path.name, path.stat().st_size // 1024, "KB")


if __name__ == "__main__":
    main()
