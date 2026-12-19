"""Lyrics by listening: the voice (Demucs) transcribed by Whisper large-v3, on this PC.

For songs LRCLIB has nothing for. Whisper makes words up over music and silence, so `keep` is
strict: better a missing line than an invented one.
"""

from __future__ import annotations

import re
from pathlib import Path

import numpy as np

SR = 16000  # Whisper's rate
MODEL = "large-v3"
MIN_WORD_P = 0.3  # a segment's mean word probability
MIN_VOICE = 0.1  # a segment's voice level, as a share of the song's loud singing
MAX_REPEATS = 8  # the same line straight after itself
MAX_LINE_S = 7.0
MAX_LINE_CHARS = 60
REST_S = 8.0  # a rest this long clears the line from the screen

# What Whisper writes over music: the sign-offs of the videos it learned from.
INVENTED = re.compile(
    r"thank(s| you)( so much)? for (watching|listening)|subtitles? by|amara\.org|subscribe|"
    r"ご視聴|ご清聴|チャンネル登録|字幕|시청해|구독|MBC 뉴스|^\W*(music|applause|♪)*\W*$",
    re.I,
)
_CJK = re.compile(r"[\u3040-\u30ff\u3400-\u9fff]")
_TOKEN = re.compile(r"[\u3040-\u30ff\u3400-\u9fff]|[^\W_]+(?:['’][^\W_]+)*(?:[\u0900-\u0dff]+)*")


# ── without a model ──


def _rms(y: np.ndarray) -> float:
    return float(np.sqrt(np.mean(y**2))) if len(y) else 0.0


def _loud(voice: np.ndarray) -> float:
    """The level of the song's loud singing: the 90th percentile of its one-second levels."""
    n = len(voice) // SR
    return (
        float(np.percentile([_rms(voice[i * SR : (i + 1) * SR]) for i in range(n)], 90)) if n else 0
    )


def loudest_window(voice: np.ndarray, seconds: float = 30.0) -> float:
    """Where (s) the `seconds` with the most singing start."""
    e = np.add.reduceat(voice**2, np.arange(0, len(voice), SR)) if len(voice) else np.zeros(1)
    k = min(len(e), max(1, int(seconds)))
    return float(np.argmax(np.convolve(e, np.ones(k), "valid")))


def confidence(segments: list[dict]) -> float:
    """Whisper's word probability, averaged over the time the words take."""
    w = [(x["probability"], max(0.02, x["end"] - x["start"])) for s in segments for x in s["words"]]
    return sum(p * d for p, d in w) / sum(d for _, d in w) if w else 0.0


def keep(segments: list[dict], voice: np.ndarray) -> list[dict]:
    """The segments that were really sung."""
    floor = _loud(voice) * MIN_VOICE
    out: list[dict] = []
    last, run = "", 0
    for s in segments:
        text = s["text"].strip()
        if not s.get("words") or INVENTED.search(text) or s["compression_ratio"] > 2.4:
            continue
        if confidence([s]) < MIN_WORD_P:
            continue
        a, b = s["words"][0]["start"], s["words"][-1]["end"]
        if _rms(voice[int(a * SR) : int(b * SR)]) <= floor:
            continue
        run = run + 1 if text == last else 1
        last = text
        if run <= MAX_REPEATS:
            out.append(s)
    return out


def _text(words: list[dict]) -> str:
    return re.sub(r"\s+", " ", "".join(w["word"] for w in words)).strip()


def _split(words: list[dict]) -> list[list[dict]]:
    """Lines short enough to read, cut at the longest pause (the middle when none stands out)."""
    if len(words) < 2 or (
        words[-1]["end"] - words[0]["start"] <= MAX_LINE_S and len(_text(words)) <= MAX_LINE_CHARS
    ):
        return [words]
    mid = len(words) / 2
    at = max(
        range(1, len(words)),
        key=lambda i: (round(words[i]["start"] - words[i - 1]["end"], 1), -abs(i - mid)),
    )
    return _split(words[:at]) + _split(words[at:])


def lines(segments: list[dict]) -> list[tuple[float, str]]:
    """`(seconds, line)`, with a blank line where a long rest starts."""
    out: list[tuple[float, str]] = []
    end = None
    for s in segments:
        for words in _split(s["words"]):
            text = _text(words)
            if _CJK.search(text):
                text = re.sub(r"(?<=[^\x00-\x7f]) (?=[^\x00-\x7f])", "", text)
            if not text:
                continue
            if end is not None and words[0]["start"] - end > REST_S:
                out.append((end, ""))
            out.append((float(words[0]["start"]), text))
            end = float(words[-1]["end"])
    return out


def tokens(text: str) -> list[str]:
    """Words, or single characters in Japanese and Chinese; case and punctuation don't count."""
    return _TOKEN.findall(re.sub("[।॥]", " ", text.lower().replace("’", "'")))


def error_rate(truth: str, heard: str) -> float:
    """Word (or character) error rate: wrong, missing and extra words per word really sung."""
    a, b = tokens(truth), tokens(heard)
    if not a:
        return 0.0 if not b else 1.0
    row = np.arange(len(b) + 1)
    bb = np.array(b, dtype=object)
    for i, t in enumerate(a, 1):
        sub = row[:-1] + (bb != t)
        new = np.empty_like(row)
        new[0] = i
        new[1:] = np.minimum(sub, row[1:] + 1)
        k = np.arange(len(new))
        row = np.minimum.accumulate(new - k) + k  # extra words, left to right
    return float(row[-1]) / len(a)


def pick_language(probs: dict[str, float]) -> str:
    """The likeliest language. Sung Hindi is often taken for Urdu or Punjabi, which would put
    it in another script, so those count as Hindi."""
    total: dict[str, float] = {}
    for lang, p in probs.items():
        lang = "hi" if lang in ("ur", "pa") else lang
        total[lang] = total.get(lang, 0.0) + p
    return max(total, key=total.get)


# ── with the models ──

_MODELS: dict = {}


def voice_of(path: Path) -> np.ndarray:
    """The song's voice alone, mono at 16 kHz."""
    import torch
    import torchaudio.functional as F

    from saics.analysis import vocal_ratio_per_beat
    from saics.io import decode

    y = decode(path, sr=44100, mono=False)
    stereo = y if y.ndim == 2 else y.reshape(-1, 2).T
    _, voc = vocal_ratio_per_beat(stereo, np.array([0.0]))
    return F.resample(torch.from_numpy(voc), 44100, SR).numpy()


def halve(model) -> None:
    """16-bit weights, except the norms, which Whisper computes in 32. Full-size weights need
    11 GB: on an 8 GB card they spill into the PC's memory and a song takes ten times longer."""
    import torch

    for m in model.modules():
        if isinstance(m, (torch.nn.Linear, torch.nn.Conv1d, torch.nn.Embedding)):
            m.half()


def _whisper():
    import torch

    if "whisper" not in _MODELS:
        import whisper

        from saics.analysis import _device

        m = whisper.load_model(MODEL, device="cpu")
        if torch.device(_device()).type == "cuda":
            halve(m)
            torch.cuda.empty_cache()  # what the voice separation left
        _MODELS["whisper"] = m.to(_device())
    return _MODELS["whisper"]


def hear(voice: np.ndarray, language: str | None = None) -> dict:
    """Whisper's transcript. The language comes from the part with the most singing: the first
    30 seconds, where Whisper looks, are often an intro."""
    import whisper

    m = _whisper()
    if language is None:
        a = int(loudest_window(voice) * SR)
        mel = whisper.log_mel_spectrogram(
            whisper.pad_or_trim(voice[a : a + 30 * SR]), m.dims.n_mels, device=m.device
        )
        _, probs = m.detect_language(mel.half() if m.device.type == "cuda" else mel)
        language = pick_language(probs)
    return whisper.transcribe(
        m, voice, language=language, word_timestamps=True, condition_on_previous_text=False,
        hallucination_silence_threshold=2.0, temperature=(0.0, 0.2, 0.4),
        fp16=m.device.type == "cuda",
    )  # fmt: skip
