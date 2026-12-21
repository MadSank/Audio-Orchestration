"""Lyrics by listening: the voice (Demucs) transcribed by Whisper large-v3, on this PC.

For songs LRCLIB has nothing for. Whisper makes words up over music and silence, so `keep` is
strict: better a missing line than an invented one.
"""

from __future__ import annotations

import json
import os
import queue
import re
import subprocess
import sys
import threading
from pathlib import Path, PurePath

import numpy as np

SR = 16000  # Whisper's rate
MODEL = "large-v3"
MIN_WORD_P = 0.3  # a segment's mean word probability
MIN_VOICE = 0.1  # a segment's voice level, as a share of the song's loud singing
MAX_REPEATS = 8  # the same line straight after itself
MAX_LINE_S = 7.0
MAX_LINE_CHARS = 60
MIN_SUNG = 0.1  # songs with singing on fewer beats than this are left alone
SURE_LANG = 0.7  # below this, the runner-up language is tried too
MAX_FAILS = 3  # in a row: something is wrong with the PC, not with the songs
REST_S = 8.0  # a rest this long clears the line from the screen

# What Whisper writes over music: the sign-offs of the videos it learned from.
INVENTED = re.compile(
    r"thank(s| you)( so much)? for (watching|listening)|subtitles? by|amara\.org|subscribe|"
    r"ご視聴|ご清聴|チャンネル登録|字幕|시청해|구독|MBC 뉴스|^\W*(music|applause|♪)*\W*$",
    re.I,
)
_KANA = re.compile(r"[\u3040-\u30ff]")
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


def merge(a: list[dict], b: list[dict], overlap_s: float = 0.3) -> list[dict]:
    """Two transcripts of one song in two languages, as one: where lines overlap, the surer."""
    kept: list[dict] = []
    for s in sorted(a + b, key=lambda s: -confidence([s])):
        x, y = s["words"][0]["start"], s["words"][-1]["end"]
        if all(min(y, k["words"][-1]["end"]) - max(x, k["words"][0]["start"]) <= overlap_s
               for k in kept):  # fmt: skip
            kept.append(s)
    return sorted(kept, key=lambda s: s["words"][0]["start"])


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


# What Whisper calls singing it can't place; no pop song is in these.
UNLIKELY = {"la", "jw", "nn", "cy", "haw", "mi", "sa", "ln", "yo", "sn", "br", "oc", "bo"}
NEIGHBOURS = {"ur": "hi", "pa": "hi"}  # sung Hindi heard as these, in another script


def _by_language(probs: dict[str, float]) -> list[tuple[str, float]]:
    """Languages, likeliest first; Urdu and Punjabi count as Hindi."""
    total: dict[str, float] = {}
    for lang, p in probs.items():
        if lang in UNLIKELY and len(probs) > 1:
            continue
        lang = NEIGHBOURS.get(lang, lang)
        total[lang] = total.get(lang, 0.0) + p
    return sorted(total.items(), key=lambda x: -x[1])


def pick_language(probs: dict[str, float]) -> str:
    return _by_language(probs)[0][0]


def best_language(probs: dict[str, float], hear) -> tuple[str, float]:
    """`(language, confidence)`. `hear(language)` transcribes and returns its confidence; when the
    language is unclear the runner-up is heard too and the surer transcript wins."""
    ranked = _by_language(probs)
    tries = [ranked[0][0]]
    if ranked[0][1] < SURE_LANG and len(ranked) > 1:
        tries.append(ranked[1][0])
    return max(((lang, hear(lang)) for lang in tries), key=lambda x: x[1])


def language_hint(file: str, version: str) -> str | None:
    """The language the file's name gives away: its version label, else its script."""
    from saics.lyrics_extras import LANG_OF_SCRIPT, script_of

    labels = (version or "").split("+")
    if "english" in labels:
        return "en"
    if "japanese" in labels:
        return "ja"
    if _KANA.search(file):
        return "ja"
    return LANG_OF_SCRIPT.get(script_of(PurePath(file).stem))


# ── the songs, and their transcripts on disk (.saics/heard/<id>.json) ──


def _heard_path(folder: Path, tid: str) -> Path:
    return Path(folder) / ".saics" / "heard" / f"{tid}.json"


def save_heard(folder: Path, tid: str, heard: dict) -> None:
    from saics.lyrics import _write_atomic

    p = _heard_path(folder, tid)
    p.parent.mkdir(parents=True, exist_ok=True)
    _write_atomic(p, json.dumps(heard, ensure_ascii=False))


def load_heard(folder: Path, tid: str) -> dict | None:
    p = _heard_path(folder, tid)
    return json.loads(p.read_text("utf-8")) if p.exists() else None


def wanted(folder: Path, have: bool = False) -> list[tuple[str, str, str, float]]:
    """`(id, file, version, seconds)` of sung songs with no lyrics and not listened to yet;
    originals first. `have`: those with lyrics instead, to check their timing."""
    from saics.lyrics import load_index

    s = Path(folder) / ".saics"
    lib = json.loads((s / "library.json").read_text("utf-8"))
    index = load_index(folder)
    out = []
    for t in lib.get("tracks", []):
        tid, version = t["id"], t.get("version") or "original"
        bundle = s / "tracks" / f"{tid}.json"
        if t.get("class", "music") != "music" or "instrumental" in version or not bundle.exists():
            continue
        if (s / "lyrics" / f"{tid}.lrc").exists() != have or _heard_path(folder, tid).exists():
            continue
        if index.get(tid, {}).get("status") == "override":  # the owner chose
            continue
        b = json.loads(bundle.read_text("utf-8"))
        sung = b.get("vocal_activity") or []
        if not sung or sum(v > 0.5 for v in sung) / len(sung) < MIN_SUNG:
            continue
        out.append((tid, t["file"], version, float(b["track"]["duration_s"])))
    return sorted(out, key=lambda w: w[2] != "original")


def _stop(p: subprocess.Popen) -> None:
    if p.poll() is None:
        if os.name == "nt":  # a venv's python.exe is a launcher: end the real one under it too
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(p.pid)], capture_output=True)
        else:
            p.kill()
    p.wait()


def listen(folder: Path, log=print, limit_s=lambda dur: max(420.0, 3 * dur), worker=None,
           have: bool = False) -> dict:  # fmt: skip
    """Transcribe every `wanted` song in a worker process. Every song is saved as it is done, so
    a run can be stopped and started again. A song that takes too long or crashes the worker is
    marked failed and the rest go on."""
    counts = {"heard": 0, "failed": 0}
    in_a_row = 0
    while (todo := {w[0]: w for w in wanted(folder, have)}) and in_a_row < MAX_FAILS:
        cmd = worker or [sys.executable, "-W", "ignore", "-m", "saics.lyrics_heard"]
        cmd = [*cmd, str(folder), *(["have"] if have else [])]
        p = subprocess.Popen(cmd, stdout=subprocess.PIPE, text=True,
                             encoding="utf-8", env={**os.environ, "PYTHONUTF8": "1"})  # fmt: skip
        said: queue.Queue = queue.Queue()

        def read(out=p.stdout, said=said):
            for line in out:
                said.put(line.split())
            said.put(None)

        threading.Thread(target=read, daemon=True).start()
        now, why = None, None
        try:
            while True:
                try:
                    word = said.get(timeout=limit_s(todo[now][3]) if now in todo else 420)
                except queue.Empty:
                    why = "took too long"
                    break
                if word is None:
                    why = f"the worker stopped ({p.wait()})" if now else None
                    break
                if word[:1] == ["start"]:
                    now = word[1]
                elif word[:1] == ["done"]:
                    counts["heard"] += 1
                    log(f"  {counts['heard']}/{len(todo)} {' '.join(word[2:])}")
                    now, in_a_row = None, 0
        finally:
            _stop(p)
        if now is None:
            if why or p.returncode:  # it never got going
                log(f"listening stopped: {why or f'the worker stopped ({p.returncode})'}")
            break
        save_heard(folder, now, {"failed": why})
        counts["failed"] += 1
        in_a_row += 1
        log(f"  failed, going on: {now} {why}")
    log(f"listened: {counts}")
    return counts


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


def language_probs(voice: np.ndarray) -> dict[str, float]:
    """From the three 30-second windows with the most singing (Whisper alone would look only at
    the first 30 seconds, often an intro)."""
    import whisper

    m = _whisper()
    left, probs = voice.copy(), []
    for _ in range(3):
        a = int(loudest_window(left) * SR)
        piece = left[a : a + 30 * SR]
        if not len(piece) or (probs and _rms(piece) < 0.5 * _rms(voice)):
            break
        mel = whisper.log_mel_spectrogram(
            whisper.pad_or_trim(piece), m.dims.n_mels, device=m.device
        )
        probs.append(m.detect_language(mel.half() if m.device.type == "cuda" else mel)[1])
        left[a : a + 30 * SR] = 0
    return {k: sum(p[k] for p in probs) / len(probs) for k in probs[0]}


def hear(voice: np.ndarray, language: str) -> dict:
    """Whisper's transcript."""
    import whisper

    m = _whisper()
    return whisper.transcribe(
        m, voice, language=language, word_timestamps=True, condition_on_previous_text=False,
        hallucination_silence_threshold=2.0, temperature=(0.0, 0.2, 0.4),
        fp16=m.device.type == "cuda",
    )  # fmt: skip


def transcript(path: Path, hint: str | None = None) -> dict:
    """The lines that were really sung (`keep`), with every word's time and probability."""
    voice = voice_of(path)
    probs = {hint: 1.0} if hint else language_probs(voice)
    got: dict[str, dict] = {}

    def one(lang: str) -> float:
        got[lang] = hear(voice, lang)
        return confidence(keep(got[lang]["segments"], voice))

    lang, conf = best_language(probs, one)
    kept = keep(got[lang]["segments"], voice)
    both = sorted(got)
    if len(got) == 2 and "en" in got:  # English and another language: songs sung in both
        kept = merge(*(keep(got[k]["segments"], voice) for k in both))
        conf = confidence(kept)
    segs = []
    for s in kept:
        words = [
            {"word": w["word"], "start": round(float(w["start"]), 2),
             "end": round(float(w["end"]), 2), "probability": round(float(w["probability"]), 3)}
            for w in s["words"]
        ]  # fmt: skip
        segs.append({"text": s["text"], "words": words})
    top = {k: round(float(p), 3) for k, p in _by_language(probs)[:4]}
    return {"model": MODEL, "lang": lang, "hinted": bool(hint), "langs": top,
            **({"heard_in": both} if len(got) == 2 and "en" in got else {}),
            "conf": round(conf, 3), "sec": round(len(voice) / SR, 1), "segs": segs}  # fmt: skip


def _work(folder: Path, have: bool = False) -> None:
    import time

    from saics.lyrics_extras import LANG_OF_SCRIPT, script_of

    for tid, file, version, _ in wanted(folder, have):
        print("start", tid, flush=True)
        t = time.time()
        hint = language_hint(file, version)
        if have and not hint:
            text = (folder / ".saics" / "lyrics" / f"{tid}.lrc").read_text("utf-8")
            hint = LANG_OF_SCRIPT.get(script_of(text))
        h = transcript(folder / file, hint)
        save_heard(folder, tid, h)
        print("done", tid, h["lang"], h["conf"], f"{h['sec']:.0f}s song in {time.time() - t:.0f}s",
              flush=True)  # fmt: skip


if __name__ == "__main__":
    _work(Path(sys.argv[1]), "have" in sys.argv[2:])
