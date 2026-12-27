"""P2 evaluation harness: blind listening tests + automatic seam metrics.

`saics eval build <folder> --set eval/set.txt` renders jump clips (5 s either side of the
seam) for every song in the set, in several variants of the same jumps:

* `legacy`   - legacy jump graph + legacy renderer (documents D8),
* `baseline` - legacy jump graph + the clean renderer (`saics.render`): the bar P3 must beat,
* `current`  - added by P3 (new jump finder).

Clip files get random ids; the variant is stored only in the manifest, so ratings on the
eval page are blind. `saics eval report` joins ratings (eval/results/*.json) with metrics.
"""

import csv
import io
import json
import secrets
import sys
import time
from pathlib import Path

import numpy as np
import soundfile as sf

from saics import seams
from saics.io import decode, write_atomic
from saics.render import portal_join, render_segments

OUT_SR = 44100
CTX_S = 5.0
CLIP_LUFS = -16.0


# ── seam metrics ──────────────────────────────────────────────────────────────


def seam_metrics(y: np.ndarray, sr: int, seam_s: float, beats: np.ndarray | None = None) -> dict:
    """Automatic seam quality metrics for a mono clip with a seam at `seam_s` seconds."""
    import librosa

    hop = 256
    onset = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop)
    tf = librosa.frames_to_time(np.arange(len(onset)), sr=sr, hop_length=hop)
    near = np.abs(tf - seam_s) <= 0.05
    away = np.abs(tf - seam_s) > 0.5
    flux = float(onset[near].max() / (np.median(onset[away]) + 1e-9)) if near.any() else 0.0

    chroma = librosa.feature.chroma_stft(y=y, sr=sr, hop_length=hop)
    tc = librosa.frames_to_time(np.arange(chroma.shape[1]), sr=sr, hop_length=hop)

    def cdist(t):
        a = chroma[:, (tc >= t - 1) & (tc < t)].mean(1)
        b = chroma[:, (tc >= t) & (tc < t + 1)].mean(1)
        return 1 - float(a @ b / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))

    others = [cdist(t) for t in np.arange(1.0, len(y) / sr - 1.0, 0.5) if abs(t - seam_s) > 1.0]
    chroma_jump = cdist(seam_s) - (float(np.median(others)) if others else 0.0)

    def db(a, b):
        seg = y[int(a * sr) : int(b * sr)]
        return 10 * np.log10(np.mean(seg**2) + 1e-12)

    loud_step = abs(db(seam_s - 1.0, seam_s) - db(seam_s, seam_s + 1.0))

    phase_ms = first_ms = float("nan")
    if beats is not None and len(beats) >= 6:
        beats = refine_beats(y, sr, np.asarray(beats, dtype=float))
        pre = beats[beats < seam_s - 0.1]
        post = beats[beats > seam_s + 0.1][:8]
        if len(pre) >= 4 and len(post) >= 2:
            ibi = float(np.median(np.diff(pre)))
            k = np.round((post - pre[-1]) / ibi)
            phase_ms = float(np.median(np.abs(post - (pre[-1] + k * ibi))) * 1000)
            # The beats right after the seam: a tempo difference can't drift this far yet, and
            # later beats of another song are not expected to stay on A's grid anyway.
            first_ms = float(np.median(np.abs((post - (pre[-1] + k * ibi))[:2])) * 1000)
    return {
        "flux_spike": round(flux, 3),
        "chroma_jump": round(chroma_jump, 4),
        "loudness_step_db": round(float(loud_step), 2),
        "beat_phase_ms": round(phase_ms, 1),
        "first_beat_ms": round(first_ms, 1),
    }


def refine_beats(y: np.ndarray, sr: int, beats: np.ndarray, win_s: float = 0.03) -> np.ndarray:
    """Snap each beat to the strongest onset within +-30 ms at ~1.5 ms resolution.

    Beat This! reports beats on a 20 ms frame grid, too coarse for the 10 ms phase criterion.
    """
    import librosa

    hop = max(1, sr // 700)
    env = librosa.onset.onset_strength(y=y, sr=sr, hop_length=hop, n_fft=1024)
    out = []
    for b in beats:
        lo, hi = int((b - win_s) * sr / hop), int((b + win_s) * sr / hop) + 1
        lo, hi = max(lo, 0), min(hi, len(env))
        if hi - lo < 3 or env[lo:hi].max() <= 0:
            out.append(b)
            continue
        out.append((lo + int(np.argmax(env[lo:hi]))) * hop / sr)
    return np.asarray(out)


def _beats(y: np.ndarray, sr: int) -> np.ndarray:
    from saics.analysis import _beat_model

    b, _ = _beat_model()(y, sr)
    return np.asarray(b, dtype=float)


def _normalise(y: np.ndarray, sr: int) -> np.ndarray:
    import pyloudnorm as pyln

    lufs = pyln.Meter(sr).integrated_loudness(y)
    if not np.isfinite(lufs):
        return y
    out = y * 10 ** ((CLIP_LUFS - lufs) / 20)
    pk = np.abs(out).max()
    return out / pk * 0.98 if pk > 0.98 else out


# ── clip building ─────────────────────────────────────────────────────────────


def pick_jumps(edges: list, beats: list, n: int) -> list:
    """Best-scoring legacy edges, at most one per source beat, spread through the song."""
    chosen, used = [], set()
    for e in sorted(edges, key=lambda e: -e.score):
        if e.source in used or any(abs(e.source - s) < 16 for s in used):
            continue
        chosen.append(e)
        used.add(e.source)
        if len(chosen) == n:
            break
    return chosen


def legacy_jump_clips(path: Path, n: int) -> list:
    """For one song: [(edge, {variant: (mono clip at OUT_SR, seam_s)})] for up to n jumps."""
    import librosa

    from saics.legacy.audio_processor import AudioContinuityProcessor

    proc = AudioContinuityProcessor(str(path))
    proc.load_and_extract()
    proc.build_similarity_graph()
    sr, bts = proc.sr, proc.beats
    ibi = 60.0 / max(proc.tempo, 1.0)
    k = max(2, int(round(CTX_S / ibi)))  # beats of context either side
    out = []
    for e in pick_jumps(proc.edges, bts, n):
        if e.source - k < 0 or e.target + k + 1 >= len(bts):
            continue
        pre = bts[e.source - k : e.source + 1]  # play up to and including the source beat
        post = bts[e.target : e.target + k + 1]
        variants = {}
        # legacy renderer: seam = output length of the prefix (its write pointer)
        y_leg = proc.synthesise(pre + post)
        seam_leg = len(proc.synthesise(pre)) / sr
        variants["legacy"] = (y_leg, seam_leg)
        segs = [
            (pre[0].sample, bts[e.source + 1].sample),
            (post[0].sample, bts[e.target + k + 1].sample),
        ]
        y_base, (seam,) = render_segments(proc.y.astype(np.float32), segs, sr, xfade_ms=30)
        variants["baseline"] = (y_base, seam / sr)
        clips = {}
        for v, (yy, s) in variants.items():
            if sr != OUT_SR:
                yy = librosa.resample(yy, orig_sr=sr, target_sr=OUT_SR)
            clips[v] = (yy.astype(np.float32), s)
        out.append((e, clips))
    return out


def build(folder: Path, set_file: Path, out_dir: Path, per_song: int = 10, log=print) -> dict:
    folder, out_dir = Path(folder), Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    songs = [ln.strip() for ln in Path(set_file).read_text(encoding="utf-8-sig").splitlines()
             if ln.strip() and not ln.startswith("#")]  # fmt: skip
    manifest_path = out_dir / "manifest.json"
    manifest = (
        json.loads(manifest_path.read_text("utf-8")) if manifest_path.exists() else {"clips": []}
    )
    done = {(c["song"], c["variant"]) for c in manifest["clips"]}
    t0 = time.time()
    for i, song in enumerate(songs, 1):
        if (song, "baseline") in done:
            log(f"[{i}/{len(songs)}] {song}: cached")
            continue
        try:
            jumps = legacy_jump_clips(folder / song, per_song)
        except Exception as exc:
            log(f"[{i}/{len(songs)}] {song}: FAILED {type(exc).__name__}: {exc}")
            continue
        for e, clips in jumps:
            for variant, (y, seam_s) in clips.items():
                y = _normalise(y, OUT_SR)
                cid = secrets.token_hex(6)
                sf.write(out_dir / f"{cid}.wav", y, OUT_SR, subtype="PCM_16")
                manifest["clips"].append({
                    "id": cid, "kind": "jump", "song": song, "variant": variant,
                    "src_beat": e.source, "tgt_beat": e.target, "legacy_score": round(e.score, 4),
                    "seam_s": round(seam_s, 4), "duration_s": round(len(y) / OUT_SR, 3),
                    "metrics": seam_metrics(y, OUT_SR, seam_s, _beats(y, OUT_SR)),
                })  # fmt: skip
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), "utf-8")
        log(f"[{i}/{len(songs)}] {song}: {len(jumps)} jumps ({time.time() - t0:.0f} s)")
    return manifest


# ── ratings + report ──────────────────────────────────────────────────────────


def load_ratings(results_dir: Path) -> list:
    """Seam-clip ratings only (full-song ratings live in full-*.json)."""
    out = []
    for p in sorted(Path(results_dir).glob("*.json")):
        if p.name.startswith("full-"):
            continue
        out.extend(r for r in json.loads(p.read_text("utf-8")).get("ratings", []) if "clip_id" in r)
    return out


def report(clips_dir: Path, results_dir: Path) -> str:
    manifest = json.loads((Path(clips_dir) / "manifest.json").read_text("utf-8"))
    by_id = {c["id"]: c for c in manifest["clips"]}
    ratings: dict = {}
    jitter: dict = {}
    for r in load_ratings(results_dir):
        if r["clip_id"] in by_id:
            ratings.setdefault(r["clip_id"], []).append(r["rating"])
            jit = bool(r.get("jittery")) or r["rating"] == 1
            jitter.setdefault(r["clip_id"], []).append(jit)
    rows = []
    variants = sorted({c["variant"] for c in manifest["clips"]})
    for v in variants:
        cs = [c for c in manifest["clips"] if c["variant"] == v]
        rated = [np.mean(ratings[c["id"]]) for c in cs if c["id"] in ratings]
        jittery = [any(jitter[c["id"]]) for c in cs if c["id"] in jitter]
        m = {k: np.nanmedian([c["metrics"][k] for c in cs]) for k in cs[0]["metrics"]}
        phase = [c["metrics"]["beat_phase_ms"] for c in cs]
        over10 = sum(1 for p in phase if np.isfinite(p) and p > 10)
        if rated:
            row = (f"| {v} | {len(cs)} | {len(rated)} | {np.mean(rated):.2f} | "
                   f"{np.mean([x >= 4 for x in rated]) * 100:.0f}% | "
                   f"{np.mean(jittery) * 100:.0f}% | ")  # fmt: skip
        else:
            row = f"| {v} | {len(cs)} | 0 | – | – | – | "
        row += (
            f"{m['flux_spike']:.2f} | {m['chroma_jump']:.3f} | {m['loudness_step_db']:.2f} | "
            f"{m['beat_phase_ms']:.1f} | {over10} |"
        )
        rows.append(row)
    head = (
        "| variant | clips | rated | mean rating | rated ≥4 | jittery | median flux spike | "
        "median chroma jump | median loudness step (dB) | median beat-phase err (ms) | "
        "clips >10 ms |\n|---|---|---|---|---|---|---|---|---|---|---|"
    )
    return head + "\n" + "\n".join(rows)


def run_eval(args) -> int:
    root = Path(args.eval_dir)
    if args.action == "build":
        build(Path(args.folder), Path(args.set), root / "clips", per_song=args.per_song)
        return 0
    if args.action == "build2":
        build_round2(Path(args.folder), Path(args.set), root / "round2", per_song=args.per_song)
        build_full(Path(args.folder), root / "full")
        return 0
    if args.action == "build2b":
        build_round2b(Path(args.folder), root)
        build_full(Path(args.folder), root / "full")
        return 0
    if args.action == "build3":
        build_round3(Path(args.folder), root / "round3")
        build_walks(Path(args.folder), root / "walks")
        return 0
    if args.action == "build3c":
        build_round3c(Path(args.folder), root)
        return 0
    if args.action == "build4":
        build_round4(Path(args.folder), root)
        return 0
    if args.action == "build5":
        from saics.round5 import build_round5

        build_round5(Path(args.folder), root)
        return 0
    if args.action == "feedback":
        write_jump_feedback(Path(args.folder), root)
        write_portal_feedback(Path(args.folder), root)
        return 0
    if args.action == "report":
        md = report(root / "clips", root / "results")
        if (root / "round2" / "manifest.json").exists():
            r2 = report(root / "round2", root / "results")
            md += "\n\n## Round 2 (15 s context)\n\n" + r2
        if (root / "full" / "manifest.json").exists():
            full = report_full(root / "full", root / "results")
            md += "\n\n## Full-song Forever test (P3 acceptance)\n\n" + full
        if (root / "round3" / "manifest.json").exists():
            md += "\n\n## Round 3: portal clips (15 s each side)\n\n" + report(
                root / "round3", root / "results"
            )
        if (root / "walks" / "manifest.json").exists():
            md += "\n\n## Infinite Ride walks (P4a acceptance)\n\n" + report_full(
                root / "walks", root / "results"
            )
        if (root / "round3b" / "manifest.json").exists():
            md += "\n\n## Round 3b: seam handover styles\n\n" + report_round3b(root)
        if (root / "round3c" / "manifest.json").exists():
            md += "\n\n## Round 3c: seam timing\n\n" + report_round3c(root)
        if (root / "round4" / "manifest.json").exists():
            md += "\n\n## Round 4: loop points for songs that had none\n\n" + report_round4(root)
        if (root / "round5" / "manifest.json").exists():
            from saics.round5 import report_round5

            md += "\n\n## Round 5: level matching at portals\n\n" + report_round5(root)
        if (root / "round6" / "manifest.json").exists():
            from saics.round6 import report_round6

            md += "\n\n## Round 6: can Gemini fix near-miss portals?\n\n" + report_round6(root)
        (root / "report.md").write_text(md + "\n", encoding="utf-8")
        print(md)
        return 0
    print("unknown action", file=sys.stderr)
    return 2


# ── round 2: 15 s seam clips with a reveal, full-song Forever renders ───────────

ROUND2_CTX_S = 15.0
# Songs picked by name for rounds 2 and 4 live in eval/local_songs.json, on the owner's PC only
# (they name the owner's library, so they stay out of git). Without it these rounds have no picks.
LOCAL_SONGS = Path(__file__).resolve().parents[2] / "eval" / "local_songs.json"


def _local_songs() -> dict:
    try:
        return json.loads(LOCAL_SONGS.read_text("utf-8"))
    except (OSError, ValueError):
        return {}


def full_songs() -> list:
    """P3 acceptance: (file pattern, channel or None) per song; the owner's picks."""
    return [(p, c) for p, c in _local_songs().get("full_songs", [])]


def round4_must() -> tuple:
    """Round 4's song that must be in the draw (the owner's favourite that started it)."""
    return tuple(_local_songs().get("round4_must", []))


def _bundle_for(folder: Path, rel: str):
    from saics.schema import TrackBundle

    lib = json.loads((folder / ".saics" / "library.json").read_text("utf-8"))
    tid = next(t["id"] for t in lib["tracks"] if t["file"] == rel.replace("\\", "/"))
    return TrackBundle.model_validate_json(
        (folder / ".saics" / "tracks" / f"{tid}.json").read_text("utf-8")
    )


def _place(b, t: float) -> str:
    """Section label ("B2:5") for a time in the song, from the bundle's bar grid."""
    from saics.structure import section_labels

    beats = np.asarray(b.beats)
    bar_t = beats[b.downbeats]
    bar = int(np.searchsorted(bar_t, t + 1e-3, side="right") - 1)
    labels = section_labels(b.sections)
    for k, s in enumerate(b.sections):
        if s.start_bar <= bar < s.end_bar:
            return f"{labels[k]}:{bar - s.start_bar + 1}"
    return "intro" if bar < 0 else "end"


def _seam_clip(y: np.ndarray, sr: int, t_from: float, t_to: float, xfade_ms: float) -> tuple:
    """15 s before the seam (up to t_from) + 15 s after (from t_to), stereo."""
    a0 = max(0, int((t_from - ROUND2_CTX_S) * sr))
    b1 = min(y.shape[1], int((t_to + ROUND2_CTX_S) * sr))
    out, seams = render_segments(y, [(a0, int(t_from * sr)), (int(t_to * sr), b1)], sr, xfade_ms)
    return out, (seams[0] / sr if seams else (t_from - a0 / sr))


def _mmss(t: float) -> str:
    return f"{int(t // 60)}:{int(t % 60):02d}"


def build_round2(folder: Path, set_file: Path, out_dir: Path, per_song: int = 5, log=print) -> dict:
    """Seam clips with 15 s context: P3 jumps (`current`) + one legacy anchor per song."""
    import librosa

    folder, out_dir = Path(folder), Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    lines = Path(set_file).read_text("utf-8-sig").splitlines()
    songs = [ln.strip().replace("\\", "/") for ln in lines
             if ln.strip() and not ln.startswith("#")]  # fmt: skip
    r1 = json.loads((out_dir.parent / "clips" / "manifest.json").read_text("utf-8"))["clips"]
    manifest = {"round": 2, "context_s": ROUND2_CTX_S, "clips": []}
    for i, song in enumerate(songs, 1):
        b = _bundle_for(folder, song)
        y = decode(folder / song, sr=OUT_SR, mono=False)
        y = np.stack([y, y]) if y.ndim == 1 else y
        beats = np.asarray(b.beats)
        cur = sorted([j for j in b.jumps if j.kind != "end"], key=lambda j: -j.score)
        picked: list = []
        for j in cur:
            if all(abs(j.from_bar - p.from_bar) >= 8 for p in picked):
                picked.append(j)
            if len(picked) == per_song:
                break
        items = []
        for j in picked:
            t_from, t_to = float(beats[j.from_beat]), float(beats[j.to_beat])
            items.append(("current", t_from, t_to, j.xfade_ms, j.label, j.score))
        # Legacy anchor: the best-scored round-1 jump of this song, re-rendered with context.
        leg = [c for c in r1 if c["variant"] == "baseline" and c["song"].replace("\\", "/") == song]
        leg.sort(key=lambda c: -c["legacy_score"])
        if leg:
            ly, lsr = librosa.load(str(folder / song), mono=True, sr=None)
            _, fr = librosa.beat.beat_track(y=ly, sr=lsr, units="frames")
            lb = librosa.frames_to_time(fr, sr=lsr)
            c = leg[0]
            t_from = float(lb[min(c["src_beat"] + 1, len(lb) - 1)])
            t_to = float(lb[c["tgt_beat"]])
            label = f"{_place(b, t_from)} → {_place(b, t_to)}"
            items.append(("baseline", t_from, t_to, 30.0, label, c["legacy_score"]))
        for variant, t_from, t_to, xf, label, score in items:
            clip, seam_s = _seam_clip(y, OUT_SR, t_from, t_to, xf)
            mono = clip.mean(0)
            cid = secrets.token_hex(6)
            sf.write(out_dir / f"{cid}.wav", _normalise(clip.T, OUT_SR), OUT_SR, subtype="PCM_16")
            manifest["clips"].append({
                "id": cid, "kind": "jump", "round": 2, "song": song, "variant": variant,
                "seam_s": round(seam_s, 3), "duration_s": round(clip.shape[1] / OUT_SR, 3),
                "score": round(float(score), 4),
                "reveal": {"label": label, "from_s": round(t_from, 2), "to_s": round(t_to, 2),
                           "text": f"{label}  ({_mmss(t_from)} → {_mmss(t_to)} in the song, "
                                   f"{t_to - t_from:+.0f} s)"},
                "metrics": seam_metrics(mono, OUT_SR, seam_s, _beats(mono, OUT_SR)),
            })  # fmt: skip
        (out_dir / "manifest.json").write_text(
            json.dumps(manifest, ensure_ascii=False, indent=1), "utf-8"
        )
        log(f"[{i}/{len(songs)}] {song}: {len(items)} clips")
    return manifest


def _alternates(folder: Path, rel: str, limit: int = 3) -> list:
    """Other versions of the song's group with current-schema bundles: [(path, bundle, None)]."""
    from saics.schema import SCHEMA

    lib = json.loads((folder / ".saics" / "library.json").read_text("utf-8"))
    by_file = {t["file"]: t for t in lib["tracks"]}
    group = by_file[rel]["group"]
    out = []
    for t in lib["tracks"]:
        if t["group"] != group or t["file"] == rel:
            continue
        p = folder / ".saics" / "tracks" / f"{t['id']}.json"
        if json.loads(p.read_text("utf-8")).get("schema") == SCHEMA:
            out.append((folder / t["file"], _bundle_for(folder, t["file"]), None))
        if len(out) >= limit:
            break
    return out


def build_full(folder: Path, out_dir: Path, minutes: float = 7.0, seed: int = 0, log=print) -> dict:
    """P3 acceptance renders: one ~7-minute Forever version per full_songs() entry."""
    from saics.render import render_forever, write_audio

    folder, out_dir = Path(folder), Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest = {"minutes": minutes, "renders": []}
    titles = _local_songs().get("full_titles", {})
    for pat, channel in full_songs():
        f = next(folder.glob(pat))
        rel = f.relative_to(folder).as_posix()
        b = _bundle_for(folder, rel)
        alts = _alternates(folder, rel)
        y, sr, jlog = render_forever(
            f, b, minutes, seed=seed, channel=channel, alternates=tuple(alts)
        )
        rid = secrets.token_hex(6)
        write_audio(out_dir / f"{rid}.mp3", y, sr)
        manifest["renders"].append({
            "id": rid, "song": rel, "channel": channel, "duration_s": round(y.shape[1] / sr, 2),
            "title": titles.get(pat, Path(rel).stem[:80]), "jumps": jlog,
            "loopable": b.loopable, "alternates": [str(p.relative_to(folder)) for p, _, _ in alts],
        })  # fmt: skip
        log(
            f"  {rel}: {y.shape[1] / sr / 60:.1f} min, "
            + "; ".join(
                f"{e['at_s']:.0f}s {e['from']}→{e['to']} [{e['kind']}/{e['why']}]" for e in jlog
            )
        )
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=1), "utf-8"
    )
    return manifest


def build_round2b(folder: Path, eval_dir: Path, log=print) -> dict:
    """Only the affected seam clips: current jumps of the round-2 songs that are new or moved
    since round 2 (same 15 s context and reveal as round 2)."""
    folder, eval_dir = Path(folder), Path(eval_dir)
    r2 = json.loads((eval_dir / "round2" / "manifest.json").read_text("utf-8"))["clips"]
    out_dir = eval_dir / "round2b"
    out_dir.mkdir(parents=True, exist_ok=True)
    manifest = {"round": "2b", "context_s": ROUND2_CTX_S, "clips": []}
    songs = sorted({c["song"] for c in r2})
    for song in songs:
        b = _bundle_for(folder, song)
        beats = np.asarray(b.beats)
        old = [(c["reveal"]["from_s"], c["reveal"]["to_s"]) for c in r2
               if c["song"] == song and c["variant"] == "current"]  # fmt: skip
        new = []
        for j in b.jumps:
            tf, tt = float(beats[j.from_beat]), float(beats[j.to_beat])
            if not any(abs(tf - a) < 0.3 and abs(tt - c) < 0.3 for a, c in old):
                new.append((j, tf, tt))
        if not new:
            continue
        y = decode(folder / song, sr=OUT_SR, mono=False)
        y = np.stack([y, y]) if y.ndim == 1 else y
        for j, t_from, t_to in new:
            clip, seam_s = _seam_clip(y, OUT_SR, t_from, t_to, j.xfade_ms)
            mono = clip.mean(0)
            cid = secrets.token_hex(6)
            sf.write(out_dir / f"{cid}.wav", _normalise(clip.T, OUT_SR), OUT_SR, subtype="PCM_16")
            manifest["clips"].append({
                "id": cid, "kind": "jump", "round": "2b", "song": song, "variant": "current",
                "seam_s": round(seam_s, 3), "duration_s": round(clip.shape[1] / OUT_SR, 3),
                "score": j.score,
                "reveal": {"label": j.label, "from_s": round(t_from, 2), "to_s": round(t_to, 2),
                           "text": f"{j.label}  ({_mmss(t_from)} → {_mmss(t_to)} in the song, "
                                   f"{t_to - t_from:+.0f} s)"},
                "metrics": seam_metrics(mono, OUT_SR, seam_s, _beats(mono, OUT_SR)),
            })  # fmt: skip
        log(f"  {song}: {len(new)} new/moved jumps")
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=1), "utf-8"
    )
    return manifest


def report_full(full_dir: Path, results_dir: Path) -> str:
    """Per render: overall rating, 'felt wrong' marks, and how many marks fall near a jump."""
    renders = json.loads((Path(full_dir) / "manifest.json").read_text("utf-8"))["renders"]
    ratings = {}
    for p in sorted(Path(results_dir).glob("full-*.json")):
        for r in json.loads(p.read_text("utf-8"))["ratings"]:
            ratings[r["render_id"]] = r  # latest rating wins
    rows = [
        "| song | jumps | overall | marks | marks within 5 s of a jump |",
        "|---|---|---|---|---|",
    ]
    overall = []
    for r in renders:
        q = ratings.get(r["id"])
        jt = [j["at_s"] for j in r["jumps"]]
        name = Path(r["song"]).stem[:50]
        if q:
            near = sum(1 for m in q["marks"] if any(abs(m - t) <= 5 for t in jt))
            overall.append(q["overall"])
            rows.append(f"| {name} | {len(jt)} | {q['overall']} | {len(q['marks'])} | {near} |")
        else:
            rows.append(f"| {name} | {len(jt)} | – | – | – |")
    if overall:
        rows.append(
            f"\nMean overall: **{np.mean(overall):.2f}** over {len(overall)} of {len(renders)} "
            "renders (target >= 4.0, none below 3)."
        )
    return "\n".join(rows)


def write_jump_feedback(folder: Path, eval_dir: Path, rater: str = "owner", log=print) -> int:
    """Seam ratings from round 2 onward (15 s context, real jumps) ->
    `<folder>/.saics/jump_feedback.csv` (5 -> keep, <= 2 -> ban)."""
    man = {}
    for sub in ("round2", "round2b", "round4", "round7", "round9", "round10", "round11"):
        p = Path(eval_dir) / sub / "manifest.json"
        if p.exists():
            man.update({c["id"]: c for c in json.loads(p.read_text("utf-8"))["clips"]})
    rows = []
    for r in load_ratings(Path(eval_dir) / "results"):
        c = man.get(r["clip_id"])
        if not c or c["variant"] not in ("current", "loose", *ROUND4_VARIANTS):
            continue
        if r.get("rater", "owner") != rater:
            continue
        action = "keep" if r["rating"] == 5 else "ban" if r["rating"] <= 2 else None
        if action:
            rv = c["reveal"]
            rows.append([action, c["song"], rv["from_s"], rv["to_s"], rv["label"], r["rating"]])
    head = "# action,file,from_s,to_s,label,rating (saics eval feedback; keep=always, ban=never)"
    return _write_verdicts(Path(folder) / ".saics" / "jump_feedback.csv", head, rows, log)


def _write_verdicts(out: Path, head: str, rows: list, log) -> int:
    """The verdicts in one step. None found (another folder, ratings moved): the list stays."""
    if not rows and out.exists():
        log(f"no ratings found (run it from the project's folder?): {out.name} left as it was")
        return 0
    f = io.StringIO()
    csv.writer(f, lineterminator="\n").writerows(rows)
    write_atomic(out, f"{head}\n{f.getvalue()}")
    log(f"{len(rows)} {out.stem.replace('_', ' ')} rows -> {out}")
    return len(rows)


# ── round 3 (P4a): portal clips with 15 s each side, 15-minute Infinite Ride walks ──

ROUND3_CURRENT = 36
ROUND3_BASELINE = 8


def _song_title(graph, tid: str) -> str:
    return Path(graph.tracks[tid].file).stem


def _load_gained(folder: Path, graph, tid: str) -> tuple:
    b = _bundle_for(folder, graph.tracks[tid].file)
    y = decode(folder / graph.tracks[tid].file, sr=OUT_SR, mono=False)
    y = np.stack([y, y]) if y.ndim == 1 else y
    return y.astype(np.float32) * float(10 ** (b.loudness.gain_db / 20)), np.asarray(b.beats)[
        b.downbeats
    ]


def _portal_clip(ya, t_from: float, yb, t_to: float, xfade_ms: float = 30.0) -> tuple:
    """15 s of A up to the seam + 15 s of B from the landing (owner's clip format)."""
    from saics.render import join_seam

    half = int(round(xfade_ms / 1000 * OUT_SR / 2))
    pb, a = int(t_from * OUT_SR), int(t_to * OUT_SR)
    a0 = max(0, pb - int(ROUND2_CTX_S * OUT_SR))
    b1 = min(yb.shape[1], a + int(ROUND2_CTX_S * OUT_SR))
    pieces = [ya[:, a0 : pb - half]]
    join_seam(pieces, (ya, pb), (yb, a), half)
    pieces.append(yb[:, a + half : b1])
    return np.concatenate(pieces, axis=1), (pb - a0) / OUT_SR


def pick_round3(graph, seed: int = 3) -> tuple:
    """Current: the best portals, spread over songs and pair kinds. Baseline: same songs'
    tempo/key compatibility and phrase bars, but no matching (does matching earn its keep?)."""
    rng = np.random.default_rng(seed)
    edges = [(tid, e) for tid, t in graph.tracks.items() for e in t.portals if not e.same_group]
    edges.sort(key=lambda x: -x[1].score)
    per_from: dict = {}
    per_to: dict = {}
    per_pair: dict = {}
    current = []
    pair_cap = {
        "chorus → chorus": 14,
        "break → intro": 6,
        "break → chorus": 5,
        "break → break": 4,
        "verse → verse": 8,
        "inst → inst": 6,
    }
    for tid, e in edges:
        if per_from.get(tid, 0) >= 2 or per_to.get(e.to, 0) >= 2:
            continue
        if per_pair.get(e.pair, 0) >= pair_cap.get(e.pair, 3):
            continue
        current.append((tid, e))
        per_from[tid] = per_from.get(tid, 0) + 1
        per_to[e.to] = per_to.get(e.to, 0) + 1
        per_pair[e.pair] = per_pair.get(e.pair, 0) + 1
        if len(current) >= ROUND3_CURRENT:
            break
    baseline = []
    pool = [x for x in edges if x not in current]
    for k in rng.permutation(len(pool)):
        tid, e = pool[int(k)]
        a, b = graph.tracks[tid], graph.tracks[e.to]
        if a.group == b.group or not a.bars or not b.bars:
            continue
        baseline.append(
            (
                tid,
                e.to,
                int(rng.integers(8, max(9, a.bars - 8)) // 4 * 4),
                int(rng.integers(8, max(9, b.bars - 8)) // 4 * 4),
            )
        )
        if len(baseline) >= ROUND3_BASELINE:
            break
    return current, baseline


def build_round3(folder: Path, out_dir: Path, log=print) -> dict:
    from saics.portals import read_graph

    folder, out_dir = Path(folder), Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    graph = read_graph(folder)
    current, baseline = pick_round3(graph)
    manifest = {"round": "3", "context_s": ROUND2_CTX_S, "clips": []}
    cache: dict = {}

    def load(tid):
        if tid not in cache:
            if len(cache) >= 6:
                cache.pop(next(iter(cache)))
            cache[tid] = _load_gained(folder, graph, tid)
        return cache[tid]

    jobs = [("current", tid, e.to, e.from_bar, e.to_bar, e.score, e.pair) for tid, e in current]
    jobs += [("baseline", a, b, fa, tb, 0.0, "unmatched") for a, b, fa, tb in baseline]
    for variant, ta, tb, fa, to_bar, score, pair in jobs:
        ya, bta = load(ta)
        yb, btb = load(tb)
        fa2, to2 = min(fa, len(bta) - 1), min(to_bar, len(btb) - 1)
        t_from, t_to = float(bta[fa2]), float(btb[to2])
        clip, seam_s = _portal_clip(ya, t_from, yb, t_to)
        mono = clip.mean(0)
        cid = secrets.token_hex(6)
        sf.write(out_dir / f"{cid}.wav", _normalise(clip.T, OUT_SR), OUT_SR, subtype="PCM_16")
        na, nb = _song_title(graph, ta), _song_title(graph, tb)
        manifest["clips"].append(
            {
                "id": cid,
                "kind": "portal",
                "round": "3",
                "song": f"{na} → {nb}",
                "variant": variant,
                "seam_s": round(seam_s, 3),
                "duration_s": round(clip.shape[1] / OUT_SR, 3),
                "score": score,
                "tempo_diff_pct": round(
                    100 * abs(graph.tracks[ta].bpm - graph.tracks[tb].bpm) / graph.tracks[tb].bpm, 2
                ),
                "reveal": {
                    "label": pair,
                    "from_s": round(t_from, 2),
                    "to_s": round(t_to, 2),
                    "from_file": graph.tracks[ta].file,
                    "to_file": graph.tracks[tb].file,
                    "text": f"{pair}: {na[:40]} @ {_mmss(t_from)} → {nb[:40]} @ {_mmss(t_to)}",
                },
                "metrics": seam_metrics(mono, OUT_SR, seam_s, _beats(mono, OUT_SR)),
            }
        )
        log(f"  {variant:8} {score:.2f} {pair:18} {na[:30]} → {nb[:30]}")
    rnd = np.random.default_rng(1)
    rnd.shuffle(manifest["clips"])
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=1), "utf-8"
    )
    return manifest


def build_walks(
    folder: Path, out_dir: Path, minutes: float = 15.0, seeds=(11, 22), log=print
) -> dict:
    """Two blind "Infinite Ride" renders: rated overall, with timestamp marks (eval/full.html)."""
    from saics.mixwalk import load_walk_graph, walk_path
    from saics.render import _bar_times, render_walk, write_audio

    folder, out_dir = Path(folder), Path(out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    graph = load_walk_graph(folder)
    bundles: dict = {}
    files = {}
    from saics.portals import read_graph

    pg = read_graph(folder)
    for tid, t in pg.tracks.items():
        files[tid] = folder / t.file

    def info(tid):
        b = bundles.setdefault(tid, _bundle_for(folder, pg.tracks[tid].file))
        return (files[tid], b.loudness.gain_db, lambda n, b=b: _bar_times(b, n, OUT_SR))

    manifest = {"minutes": minutes, "renders": []}
    for k, seed in enumerate(seeds):
        rng = np.random.default_rng(seed)
        starts = sorted(tid for tid, t in pg.tracks.items() if len(t.portals) >= 3)
        start = starts[int(rng.integers(len(starts)))]
        segs, wlog = walk_path(graph, start, minutes, seed=seed)
        tracks = {s[0]: info(s[0]) for s in segs if s[0] != "gap"}
        y = render_walk(segs, tracks, OUT_SR)
        rid = secrets.token_hex(6)
        write_audio(out_dir / f"{rid}.mp3", y, OUT_SR)
        name = lambda t: Path(pg.tracks[t].file).stem[:40]  # noqa: E731
        moves = [
            {
                "at_s": e["at_s"],
                "kind": e["kind"],
                "from": name(e["from"]) + f" bar {e['from_bar'] + 1}",
                "to": name(e["to"]) + f" bar {e['to_bar'] + 1}",
                "pair": e["pair"],
            }
            for e in wlog
        ]
        manifest["renders"].append(
            {
                "id": rid,
                "song": f"walk {k + 1} from {name(start)}",
                "title": f"Infinite Ride walk {k + 1}",
                "duration_s": round(y.shape[1] / OUT_SR, 2),
                "seed": seed,
                "jumps": moves,
            }
        )
        kinds: dict = {}
        for e in wlog:
            kinds[e["kind"]] = kinds.get(e["kind"], 0) + 1
        log(
            f"  walk {k + 1}: {y.shape[1] / OUT_SR / 60:.1f} min, "
            f"{len({s[0] for s in segs})} songs, {kinds}"
        )
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=1), "utf-8"
    )
    return manifest


ROUND3B_STYLES = (
    "cut",
    "dip",
    "swap",
)  # rejected by ear (2026-11-06); manifest kept for the report
ROUND3C_VARIANTS = ("current", "early", "early_grid")
ROUND3C_CTX_S = 10.0
ROUND3C_PORTALS = 20
ROUND3C_MISTAKES = {"ba7a2e5b9407"}  # the owner's first rating was a slip; the file stays as is


def round3c_shifts(off_ms: float, err_out, err_in) -> dict:
    """variant -> (ms both songs move, ms the landing moves on top of that).

    current: the app today. early: the seam before the attacks. early_grid: the same, and the
    landing always on the grid when both sides have one, without needing the onset correlation."""
    grid = 0.0
    if err_out is not None and err_in is not None:
        grid = float(np.clip((err_in - err_out) * 1000, -80.0, 80.0))
    return {"current": (0.0, off_ms), "early": (seams.EARLY_MS, off_ms),
            "early_grid": (seams.EARLY_MS, grid)}  # fmt: skip


def build_round3c(folder: Path, eval_dir: Path, rater: str = "owner", log=print) -> dict:
    """Portals rated 3 to 5 in round 3 (the 2s are banned), the same seam three ways. Blind."""
    from saics.portals import read_graph

    folder, eval_dir = Path(folder), Path(eval_dir)
    out_dir = eval_dir / "round3c"
    out_dir.mkdir(parents=True, exist_ok=True)
    graph = read_graph(folder)
    by_file = {t.file: tid for tid, t in graph.tracks.items()}
    man = {
        c["id"]: c
        for c in json.loads((eval_dir / "round3" / "manifest.json").read_text("utf-8"))["clips"]
    }
    rated = [(r["rating"], man[r["clip_id"]]) for r in load_ratings(eval_dir / "results")
             if r["clip_id"] in man and r.get("rater", "owner") == rater]  # fmt: skip
    picks = [
        (v, c)
        for v, c in rated
        if c["variant"] == "current"
        and v >= 3
        and c["reveal"]["from_file"] in by_file
        and c["reveal"]["to_file"] in by_file
    ]
    picks.sort(key=lambda p: p[1]["id"])
    step = max(1, len(picks) // ROUND3C_PORTALS)
    picks = picks[::step][:ROUND3C_PORTALS]
    manifest = {"round": "3c", "context_s": ROUND3C_CTX_S, "clips": []}
    cache: dict = {}

    def load(tid):
        if tid not in cache:
            if len(cache) >= 6:
                cache.pop(next(iter(cache)))
            y, bt = _load_gained(folder, graph, tid)
            b = _bundle_for(folder, graph.tracks[tid].file)
            sd = np.load(folder / ".saics" / "seams" / f"{tid}.npz")
            cache[tid] = (
                y, bt, np.asarray(b.beats, float), np.asarray(b.downbeats, int),
                np.asarray(sd["beats_fine"]), np.asarray(sd["level_out"], float),
                np.asarray(sd["level_in"], float), np.asarray(sd["env"]),
            )  # fmt: skip
        return cache[tid]

    ctx = int(ROUND3C_CTX_S * OUT_SR)
    for old, c in picks:
        rv = c["reveal"]
        ya, bta, ba, da, fa, loa, _, ea = load(by_file[rv["from_file"]])
        yb, btb, bb, db, fb, _, lib, eb = load(by_file[rv["to_file"]])
        i = int(np.argmin(np.abs(bta - rv["from_s"])))
        j = int(np.argmin(np.abs(btb - rv["to_s"])))
        ibi = float(np.median(np.diff(ba)))
        lag, peak = seams.onset_lag_ms(ea, float(ba[da[i]]), eb, float(bb[db[j]]), 2 * ibi)
        err_out = seams.grid_error_out(ba, fa, int(da[i]))
        err_in = seams.grid_error_in(bb, fb, int(db[j]))
        off = seams.landing_offset_ms(err_out, err_in, lag, peak)
        trim = seams.seam_trim_db(loa, i, lib, j)
        glide = int((btb[min(j + seams.GLIDE_BARS, len(btb) - 1)] - btb[j]) * OUT_SR)
        shifts = round3c_shifts(off, err_out, err_in)
        for variant in ROUND3C_VARIANTS:
            both, land = shifts[variant]
            pb = int((bta[i] + both / 1000) * OUT_SR)
            a = int((btb[j] + (both + land) / 1000) * OUT_SR)
            clip, s = portal_join(ya, pb, yb, a, ctx, trim, glide, OUT_SR)
            mono = clip.mean(0)
            cid = secrets.token_hex(6)
            sf.write(out_dir / f"{cid}.wav", _normalise(clip.T, OUT_SR), OUT_SR, subtype="PCM_16")
            manifest["clips"].append({
                "id": cid, "kind": "portal", "round": "3c", "song": c["song"], "variant": variant,
                "seam_s": round(s / OUT_SR, 3), "duration_s": round(clip.shape[1] / OUT_SR, 3),
                "score": c["score"], "tempo_diff_pct": c["tempo_diff_pct"],
                "portal": c["id"], "round3_rating": old, "both_ms": both, "land_ms": round(land, 1),
                "trim_db": round(trim, 2), "reveal": rv,
                "metrics": seam_metrics(mono, OUT_SR, s / OUT_SR, _beats(mono, OUT_SR)),
            })  # fmt: skip
        log(
            f"  was {old}  land {off:+5.0f} / {shifts['early_grid'][1]:+5.0f} ms  {rv['text'][:70]}"
        )
    np.random.default_rng(3).shuffle(manifest["clips"])
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=1), "utf-8"
    )
    return manifest


def report_round3c(eval_dir: Path, rater: str = "owner") -> str:
    """Each variant against the others, on the same portals, and against round 3."""
    eval_dir = Path(eval_dir)
    clips = json.loads((eval_dir / "round3c" / "manifest.json").read_text("utf-8"))["clips"]
    man = {c["id"]: c for c in clips}
    got = {r["clip_id"]: r["rating"] for r in load_ratings(eval_dir / "results")
           if r["clip_id"] in man and r["clip_id"] not in ROUND3C_MISTAKES
           and r.get("rater", "owner") == rater}  # fmt: skip
    clips = [c for c in clips if c["id"] not in ROUND3C_MISTAKES]
    lines = [
        f"{len(got)} of {len(clips)} rated.", "",
        "| Variant | Rated | Mean | >=4 | Change from round 3 | First-beat median ms |",
        "|---|---|---|---|---|---|",
    ]  # fmt: skip
    for v in ROUND3C_VARIANTS:
        cs = [c for c in clips if c["variant"] == v]
        rs = [(got[c["id"]], c) for c in cs if c["id"] in got]
        ms = _median([c["metrics"]["first_beat_ms"] for c in cs])
        if not rs:
            lines.append(f"| {v} | 0 | | | | {ms:.1f} |")
            continue
        vals = [x for x, _ in rs]
        lines.append(
            f"| {v} | {len(vals)} | {np.mean(vals):.2f} | "
            f"{100 * sum(x >= 4 for x in vals) / len(vals):.0f}% | "
            f"{np.mean([x - c['round3_rating'] for x, c in rs]):+.2f} | {ms:.1f} |"
        )
    return "\n".join(lines)


def _median(xs: list) -> float:
    xs = [x for x in xs if x == x]
    return float(np.median(xs)) if xs else float("nan")


def report_round3b(eval_dir: Path, rater: str = "owner") -> str:
    """Each style against the others and against the same portal's round 3 rating."""
    eval_dir = Path(eval_dir)
    clips = json.loads((eval_dir / "round3b" / "manifest.json").read_text("utf-8"))["clips"]
    man = {c["id"]: c for c in clips}
    got = {r["clip_id"]: r["rating"] for r in load_ratings(eval_dir / "results")
           if r["clip_id"] in man and r.get("rater", "owner") == rater}  # fmt: skip
    one = {c["portal"]: c for c in clips}.values()
    lines = [
        f"{len(got)} of {len(clips)} rated, {len(one)} portals.",
        "",
        "Measured on the plain cut, before -> after the volume and timing fixes (median): "
        f"level step {_median([c['metrics_before']['loudness_step_db'] for c in one]):.1f}"
        f" -> {_median([c['metrics']['loudness_step_db'] for c in clips if c['variant'] == 'cut']):.1f} dB, "  # noqa: E501
        f"first beats {_median([c['metrics_before']['first_beat_ms'] for c in one]):.0f}"
        f" -> {_median([c['metrics']['first_beat_ms'] for c in clips if c['variant'] == 'cut']):.0f} ms.",  # noqa: E501
        "",
        "| Style | Clips rated | Mean | >=4 | Change from round 3 (same portals) | Flux spike |",
        "|---|---|---|---|---|---|",
    ]
    for style in ROUND3B_STYLES:
        cs = [c for c in clips if c["variant"] == style]
        rs = [(got[c["id"]], c) for c in cs if c["id"] in got]
        if not rs:
            lines.append(
                f"| {style} | 0 | | | | {_median([c['metrics']['flux_spike'] for c in cs]):.2f} |"
            )  # noqa: E501
            continue
        vals = [v for v, _ in rs]
        lines.append(
            f"| {style} | {len(vals)} | {np.mean(vals):.2f} | "
            f"{100 * sum(v >= 4 for v in vals) / len(vals):.0f}% | "
            f"{np.mean([v - c['round3_rating'] for v, c in rs]):+.2f} | "
            f"{_median([c['metrics']['flux_spike'] for c in cs]):.2f} |"
        )
    return "\n".join(lines)


def write_portal_feedback(folder: Path, eval_dir: Path, rater: str = "owner", log=print) -> int:
    """Round 3 ratings -> `.saics/portal_feedback.csv` (5 -> keep, <= 2 -> ban)."""
    p = Path(eval_dir) / "round3" / "manifest.json"
    if not p.exists():
        return 0
    man = {c["id"]: c for c in json.loads(p.read_text("utf-8"))["clips"]}
    rows = []
    for r in load_ratings(Path(eval_dir) / "results"):
        c = man.get(r["clip_id"])
        if not c or c["variant"] != "current" or r.get("rater", "owner") != rater:
            continue
        action = "keep" if r["rating"] == 5 else "ban" if r["rating"] <= 2 else None
        if action:
            rv = c["reveal"]
            rows.append(
                [action, rv["from_file"], rv["from_s"], rv["to_file"], rv["to_s"], r["rating"]]
            )
    head = "# action,from file,from_s,to file,to_s,rating (saics eval feedback)"
    return _write_verdicts(Path(folder) / ".saics" / "portal_feedback.csv", head, rows, log)


# ── round 4: loop points for songs that had none (owner, 2026-11-17) ────────────

ROUND4_FALLBACK_MARK = 0.45  # jumps.FALLBACK_CTX_MEAN as rated (now the default)
ROUND4_N = {"fallback": 20, "cleaned": 10, "control": 10}
ROUND4_VARIANTS = tuple(ROUND4_N)


def _split_ids(folder: Path) -> list:
    """Songs whose beats split-beat cleaning would change (from their bundles, no audio)."""
    from saics.structure import clean_split_beats

    saics_dir = folder / ".saics"
    out = []
    for t in json.loads((saics_dir / "library.json").read_text("utf-8"))["tracks"]:
        b = json.loads((saics_dir / "tracks" / f"{t['id']}.json").read_text("utf-8"))
        beats = np.asarray(b["beats"], dtype=float)
        if len(clean_split_beats(beats)) != len(beats):
            out.append(t["id"])
    return out


def _jumps_for(b: dict, feats, feedback, mark: float | None) -> list:
    """Jumps for a bundle's fields and features, with the fallback pass at `mark` (None: off)."""
    from saics import jumps as J
    from saics.analysis import compute_jumps
    from saics.schema import Break, Section

    was = J.FALLBACK_CTX_MEAN
    J.FALLBACK_CTX_MEAN = mark
    try:
        return compute_jumps(
            b["beats"], b["downbeats"], [Section(**s) for s in b["sections"]],
            [Break(**x) for x in b.get("breaks", [])], b["bar_energy"], b["vocal_activity"],
            b["track"]["duration_s"], feats, feedback,
        )  # fmt: skip
    finally:
        J.FALLBACK_CTX_MEAN = was


def _times(b: dict, jumps) -> set:
    beats = np.asarray(b["beats"], dtype=float)
    return {(round(float(beats[j.from_beat]), 1), round(float(beats[j.to_beat]), 1)) for j in jumps}


def round4_candidates(folder: Path, re_dir: Path) -> dict:
    """variant -> [(song, bundle dict, best new jump)]. `re_dir` holds the cleaned re-analysis.

    fallback: no jumps today, and only the fallback pass finds any (on cleaned beats where the
    song has splits). cleaned: a song with splits whose cleaned analysis finds a jump it didn't
    have. control: an ordinary song without splits, its best jump today."""
    from saics.analysis import read_jump_feedback
    from saics.schema import Jump

    folder, re_dir = Path(folder), Path(re_dir)
    saics_dir = folder / ".saics"
    fb = read_jump_feedback(saics_dir)
    out: dict = {v: [] for v in ROUND4_VARIANTS}
    for t in json.loads((saics_dir / "library.json").read_text("utf-8"))["tracks"]:
        tid, rel = t["id"], t["file"]
        fpath = saics_dir / "features" / f"{tid}.npz"
        if not fpath.exists() or t.get("class", "music") != "music":
            continue
        old = json.loads((saics_dir / "tracks" / f"{tid}.json").read_text("utf-8"))
        clean = (re_dir / "tracks" / f"{tid}.json").exists()
        if clean:
            b = json.loads((re_dir / "tracks" / f"{tid}.json").read_text("utf-8"))
            feats = dict(np.load(re_dir / "features" / f"{tid}.npz"))
        else:
            b, feats = old, dict(np.load(fpath))
        had = [Jump(**j) for j in old.get("jumps", [])]
        if not had:
            normal = _jumps_for(b, feats, fb.get(rel), None)
            if normal and clean:
                out["cleaned"].append((rel, b, max(normal, key=lambda j: j.score)))
            elif not normal:
                loose = _jumps_for(b, feats, fb.get(rel), ROUND4_FALLBACK_MARK)
                if loose:
                    out["fallback"].append((rel, b, max(loose, key=lambda j: j.score)))
        elif clean:
            normal = _jumps_for(b, feats, fb.get(rel), None)
            seen = _times(old, had)
            new = [j for j in normal if _times(b, [j]).isdisjoint(seen)]
            if new:
                out["cleaned"].append((rel, b, max(new, key=lambda j: j.score)))
        else:
            out["control"].append((rel, b, max(had, key=lambda j: j.score)))
    return out


def build_round4(folder: Path, eval_dir: Path, seed: int = 4, log=print) -> dict:
    """Blind jump clips (15 s each side): fallback jumps on songs that had none, new jumps from
    cleaned beats, and ordinary jumps to compare against. First re-analyses the songs with split
    beats into eval/round4/reanalysis (the library is untouched; finished songs are kept)."""
    from saics.reanalyse import reanalyse

    folder, out_dir = Path(folder), Path(eval_dir) / "round4"
    re_dir = out_dir / "reanalysis"
    out_dir.mkdir(parents=True, exist_ok=True)
    split = _split_ids(folder)
    log(f"{len(split)} songs have split beats: re-analysing them")
    reanalyse(folder, split, re_dir, log=log)
    cands = round4_candidates(folder, re_dir)
    rng = np.random.default_rng(seed)
    manifest = {
        "round": "4", "context_s": ROUND2_CTX_S, "fallback_mark": ROUND4_FALLBACK_MARK,
        "available": {v: len(c) for v, c in cands.items()}, "clips": [],
    }  # fmt: skip
    must_have = round4_must()
    for variant, n in ROUND4_N.items():
        pool = cands[variant]
        must = [c for c in pool if c[0] in must_have]
        rest = [c for c in pool if c[0] not in must_have]
        k = max(0, min(n - len(must), len(rest)))
        picked = must + [rest[i] for i in rng.choice(len(rest), size=k, replace=False)]
        for song, b, j in picked:
            y = decode(folder / song, sr=OUT_SR, mono=False)
            y = np.stack([y, y]) if y.ndim == 1 else y
            beats = np.asarray(b["beats"])
            t_from, t_to = float(beats[j.from_beat]), float(beats[j.to_beat])
            clip, seam_s = _seam_clip(y, OUT_SR, t_from, t_to, j.xfade_ms)
            mono = clip.mean(0)
            cid = secrets.token_hex(6)
            sf.write(out_dir / f"{cid}.wav", _normalise(clip.T, OUT_SR), OUT_SR, subtype="PCM_16")
            manifest["clips"].append({
                "id": cid, "kind": "jump", "round": "4", "song": song, "variant": variant,
                "seam_s": round(seam_s, 3), "duration_s": round(clip.shape[1] / OUT_SR, 3),
                "score": round(float(j.score), 4),
                "reveal": {"label": j.label, "from_s": round(t_from, 2), "to_s": round(t_to, 2),
                           "text": f"{j.label}  ({_mmss(t_from)} → {_mmss(t_to)} in the song, "
                                   f"{t_to - t_from:+.0f} s)"},
                "metrics": seam_metrics(mono, OUT_SR, seam_s, _beats(mono, OUT_SR)),
            })  # fmt: skip
        log(f"  {variant}: {len(picked)} clips, from {len(pool)} songs")
    rng.shuffle(manifest["clips"])
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=1), "utf-8"
    )
    return manifest


def report_round4(eval_dir: Path, rater: str = "owner") -> str:
    """Each kind of jump: how many rated, the mean, the share rated 4+ and 2-; the must-hears."""
    eval_dir = Path(eval_dir)
    man = json.loads((eval_dir / "round4" / "manifest.json").read_text("utf-8"))
    clips = man["clips"]
    ids = {c["id"] for c in clips}
    got = {r["clip_id"]: r["rating"] for r in load_ratings(eval_dir / "results")
           if r["clip_id"] in ids and r.get("rater", "owner") == rater}  # fmt: skip
    lines = [
        f"{len(got)} of {len(clips)} rated. Songs per kind: {man.get('available')}.",
        "", "| Kind | Rated | Mean | >=4 | <=2 |", "|---|---|---|---|---|",
    ]  # fmt: skip
    for v in ROUND4_VARIANTS:
        rs = [got[c["id"]] for c in clips if c["variant"] == v and c["id"] in got]
        if not rs:
            lines.append(f"| {v} | 0 | | | |")
            continue
        hi, lo = 100 * np.mean([x >= 4 for x in rs]), 100 * np.mean([x <= 2 for x in rs])
        lines.append(f"| {v} | {len(rs)} | {np.mean(rs):.2f} | {hi:.0f}% | {lo:.0f}% |")
    for c in clips:
        if c["song"] in round4_must() and c["id"] in got:
            lines.append(f"\n{c['song']}: rated {got[c['id']]} ({c['reveal']['label']})")
    return "\n".join(lines)
