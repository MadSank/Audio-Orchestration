"""Audio I/O via ffmpeg/ffprobe: real-codec probing, fixed-rate decoding, Chromaprint.

Files are only ever read. Every decode resamples to a caller-chosen rate, so mixed
44.1/48 kHz libraries come out on one grid (cf. defect D15).
"""

import json
import os
import subprocess
import time
from dataclasses import dataclass, field
from pathlib import Path

import numpy as np

AUDIO_EXTS = {".mp3", ".mpeg", ".m4a", ".aac", ".mp4", ".ogg", ".oga", ".opus", ".flac", ".wav",
              ".aif", ".aiff", ".wma", ".webm"}  # fmt: skip

# Which codecs we expect for an extension; anything else is reported as a mismatch.
EXPECTED_CODECS = {
    ".mp3": {"mp3"},
    ".mpeg": {"mp3", "mp2"},
    ".m4a": {"aac", "alac"},
    ".aac": {"aac"},
    ".ogg": {"vorbis", "opus", "flac"},
    ".oga": {"vorbis", "opus", "flac"},
    ".opus": {"opus"},
    ".flac": {"flac"},
}


def hidden(name: str) -> bool:
    """A file or folder that isn't music: ".trashed-…" (a song deleted on Android), a Mac's "._"
    twins, .saics. A title may itself begin with dots ("...Baby One More Time")."""
    return name.startswith(".") and not name.startswith("..")

_NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)


def write_atomic(path: Path, text: str) -> None:
    """Saves in one step: stopped at any moment, even by a blue screen, the old file is whole."""
    path = Path(path)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(text, encoding="utf-8")
    _put_in_place(tmp, path)


def savez_atomic(path: Path, **arrays) -> None:
    """np.savez_compressed, saved in one step as `write_atomic` does."""
    path = Path(path)
    tmp = path.with_name(path.name + ".tmp")
    with tmp.open("wb") as f:  # an open file: given a name, numpy would add .npz to it
        np.savez_compressed(f, **arrays)
    _put_in_place(tmp, path)


def _put_in_place(tmp: Path, path: Path) -> None:
    with tmp.open("rb+") as f:
        os.fsync(f.fileno())  # on the disk before it takes the old one's place
    for attempt in range(8):  # Windows: antivirus/indexer can hold the target for a moment
        try:
            os.replace(tmp, path)
            return
        except PermissionError:
            if attempt == 7:
                raise
            time.sleep(0.05 * (attempt + 1))


@dataclass
class Probe:
    ok: bool
    error: str = ""
    container: str = ""
    codec: str = ""
    sample_rate: int = 0
    channels: int = 0
    bitrate_kbps: float = 0.0
    duration_s: float = 0.0
    start_time_s: float = 0.0  # stream start (encoder delay / AAC priming as ffmpeg sees it)
    tags: dict = field(default_factory=dict)

    def ext_mismatch(self, path: Path) -> bool:
        want = EXPECTED_CODECS.get(path.suffix.lower())
        return bool(self.ok and want and self.codec not in want)


def probe(path: Path) -> Probe:
    """Ask ffprobe what the file really is (never trust the extension)."""
    cmd = ["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams",
           "-select_streams", "a", str(path)]  # fmt: skip
    try:
        r = subprocess.run(cmd, capture_output=True, timeout=60, creationflags=_NO_WINDOW)
    except (OSError, subprocess.TimeoutExpired) as exc:
        return Probe(ok=False, error=f"ffprobe failed: {exc}")
    if r.returncode != 0:
        msg = r.stderr.decode("utf-8", "replace").strip().splitlines()
        return Probe(ok=False, error=(msg[-1] if msg else f"ffprobe exit {r.returncode}")[:200])
    info = json.loads(r.stdout or b"{}")
    streams = info.get("streams") or []
    if not streams:
        return Probe(ok=False, error="no audio stream")
    s, fmt = streams[0], info.get("format", {})
    br = s.get("bit_rate") or fmt.get("bit_rate") or 0
    dur = s.get("duration") or fmt.get("duration") or 0
    tags = {k.lower(): v for k, v in (fmt.get("tags") or {}).items()}
    return Probe(
        ok=True,
        container=fmt.get("format_name", ""),
        codec=s.get("codec_name", ""),
        sample_rate=int(s.get("sample_rate") or 0),
        channels=int(s.get("channels") or 0),
        bitrate_kbps=round(float(br) / 1000.0, 1),
        duration_s=float(dur),
        start_time_s=float(s.get("start_time") or 0.0),
        tags={k: tags[k] for k in ("title", "artist") if k in tags},
    )


def decode(path: Path, sr: int = 22050, mono: bool = True, max_seconds: float = 0) -> np.ndarray:
    """Decode to float32 at `sr` (resampled by ffmpeg). Raises RuntimeError on failure."""
    cmd = ["ffmpeg", "-v", "error", "-nostdin", "-i", str(path)]
    if max_seconds:
        cmd += ["-t", str(max_seconds)]
    cmd += ["-vn", "-ac", "1" if mono else "2", "-ar", str(sr), "-f", "f32le", "-"]
    r = subprocess.run(cmd, capture_output=True, timeout=600, creationflags=_NO_WINDOW)
    y = np.frombuffer(r.stdout, dtype="<f4")
    if r.returncode != 0 and y.size == 0:
        msg = r.stderr.decode("utf-8", "replace").strip().splitlines()
        raise RuntimeError((msg[-1] if msg else f"ffmpeg exit {r.returncode}")[:200])
    return y if mono else y.reshape(-1, 2).T


def chromaprint(path: Path, seconds: float = 120) -> np.ndarray:
    """Raw Chromaprint fingerprint (uint32 per ~0.124 s) via ffmpeg's chromaprint muxer."""
    cmd = ["ffmpeg", "-v", "error", "-nostdin", "-i", str(path), "-t", str(seconds), "-vn",
           "-ac", "1", "-f", "chromaprint", "-fp_format", "raw", "-"]  # fmt: skip
    r = subprocess.run(cmd, capture_output=True, timeout=300, creationflags=_NO_WINDOW)
    if r.returncode != 0:
        return np.zeros(0, dtype=np.uint32)
    return np.frombuffer(r.stdout[: len(r.stdout) // 4 * 4], dtype="<u4").copy()
