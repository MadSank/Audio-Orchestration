"""Round 9 (owner, 2026-12-22): looser jumps for songs with too few, scored 0-100 by Gemini; the
highest scores go to the owner's rating page.

Songs with fewer than WANT - 1 good jump places get candidates from the finder's looser pass at
LOOSE_MEAN. Gemini scores 10 s of each blind, mixed with round 4's clips, which the owner has
rated: the report says whether its scores tell those apart, as on round 8 they did not.

    python -m saics.round9 build "<MusicFolder>"   # short clips for Gemini, eval/results/round9/
    python -m saics.round9 score                   # resumable, uses agy
    python -m saics.round9 top "<MusicFolder>"     # eval/round9: the best, for the rating page
    python -m saics.round9 more "<MusicFolder>"    # eval/round10: the next best, songs still short

Nothing here changes the library, the bundles or the player.
"""

from __future__ import annotations

import argparse
import json
import secrets
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

from saics import gemini_score as gs
from saics.jumps import TAKE_MIN

WANT = 5  # jump places a song should have (owner: at least 4 or 5)
NEAR_BARS = 4  # closer than this is the same place
LOOSE_MEAN = 0.35  # the library's own fallback uses 0.45
MAX_PER_SONG = 4
TOP = 60  # clips on the owner's page
MORE_MIN = (
    80  # Gemini's score a clip needs for the round after; 57 of round 9's 60 (91-95) got 4 or 5
)
SR = 16000
KNOWN_ROUND = "round4"


def wanted(have: list, loose: list) -> list:
    """The looser jumps to try: as many as the song is short of WANT, best first, each from a new
    place. Nothing for a song that already has WANT - 1 good places."""
    places = {j.from_bar for j in have if j.score >= TAKE_MIN and j.kind in ("repeat", "break")}
    if len(places) >= WANT - 1:
        return []
    room = min(MAX_PER_SONG, WANT - len(places))
    out: list = []
    for j in sorted(loose, key=lambda j: -j.score):
        if len(out) >= room:
            break
        if all(abs(j.from_bar - p) >= NEAR_BARS for p in places):
            places = places | {j.from_bar}
            out.append(j)
    return out


def best(scores: dict[str, dict], new: set, n: int) -> list[str]:
    """The `n` new clips Gemini scored highest; ties go to those without a doubled beat."""
    mine = [c for c in scores if c in new]
    return sorted(mine, key=lambda c: (-scores[c]["score"], scores[c]["doubled_beat"], c))[:n]


def still_short(cands: list, scores: dict, rated: set, places: dict, n: int) -> list[str]:
    """The next clips to rate, highest first: from songs with fewer than WANT - 1 jump places
    (`places`, song -> how many), at most as many a song as it is short of WANT."""
    room = {s: WANT - p for s, p in places.items() if p < WANT - 1}
    song = {c["id"]: c["song"] for c in cands if c["id"] not in rated}
    out: list[str] = []
    for c in best(scores, set(song), len(song)):
        if scores[c]["score"] >= MORE_MIN and room.get(song[c], 0) > 0 and len(out) < n:
            room[song[c]] -= 1
            out.append(c)
    return out


def _places(folder: Path) -> dict:
    """How many places each song can jump from now."""
    base, out = Path(folder) / ".saics", {}
    for t in json.loads((base / "library.json").read_text("utf-8"))["tracks"]:
        b = base / "tracks" / f"{t['id']}.json"
        if b.exists():
            jumps = json.loads(b.read_text("utf-8"))["jumps"]
            out[t["file"]] = len({j["from_bar"] for j in jumps if j["score"] >= TAKE_MIN
                                  and j["kind"] in ("repeat", "break")})  # fmt: skip
    return out


def _work(eval_dir: Path) -> Path:
    return Path(eval_dir) / "results" / "round9"


def _stereo(path: Path) -> np.ndarray:
    from saics.evaluation import OUT_SR
    from saics.io import decode

    y = decode(path, sr=OUT_SR, mono=False)
    return np.stack([y, y]) if y.ndim == 1 else y


def _candidates(args: tuple) -> list[dict]:
    """One song's candidates, each as a 10 s, 16 kHz mono clip for Gemini."""
    import soundfile as sf
    from scipy.signal import resample_poly

    from saics.analysis import compute_jumps
    from saics.evaluation import OUT_SR, _seam_clip
    from saics.schema import Break, Jump, Section

    folder, short, track, feedback = args
    base = folder / ".saics"
    b = json.loads((base / "tracks" / f"{track['id']}.json").read_text("utf-8"))
    with np.load(base / "features" / f"{track['id']}.npz") as z:
        feats = dict(z)
    loose = compute_jumps(
        b["beats"], b["downbeats"], [Section(**s) for s in b["sections"]],
        [Break(**x) for x in b.get("breaks", [])], b["bar_energy"], b["vocal_activity"],
        b["track"]["duration_s"], feats, feedback, loose_mean=LOOSE_MEAN,
    )  # fmt: skip
    picked = wanted([Jump(**j) for j in b["jumps"]], loose)
    if not picked:
        return []
    y = _stereo(folder / track["file"])
    out = []
    for j in picked:
        t_from, t_to = float(b["beats"][j.from_beat]), float(b["beats"][j.to_beat])
        clip, seam = _seam_clip(y, OUT_SR, t_from, t_to, j.xfade_ms)
        a = max(0, int((seam - gs.SIDE_S) * OUT_SR))
        cut = clip[:, a : int((seam + gs.SIDE_S) * OUT_SR)].mean(0)
        cid = secrets.token_hex(6)
        sf.write(short / f"{cid}.wav", resample_poly(cut, 160, 441), SR, subtype="PCM_16")
        out.append({"id": cid, "song": track["file"], "seam_s": round(seam - a / OUT_SR, 3),
                    "score": round(float(j.score), 4), "context": j.context, "label": j.label,
                    "from_s": t_from, "to_s": t_to, "xfade_ms": j.xfade_ms})  # fmt: skip
    return out


def build(folder: Path, eval_dir: Path, workers: int = 4, log=print) -> list[dict]:
    from saics.analysis import read_jump_feedback

    folder, out = Path(folder), _work(eval_dir)
    if (out / "candidates.json").exists():
        raise SystemExit("round 9 is already built (eval/results/round9/candidates.json)")
    short = out / "short"
    short.mkdir(parents=True, exist_ok=True)
    fb = read_jump_feedback(folder / ".saics")
    todo = []
    for t in json.loads((folder / ".saics" / "library.json").read_text("utf-8"))["tracks"]:
        b = folder / ".saics" / "tracks" / f"{t['id']}.json"
        f = folder / ".saics" / "features" / f"{t['id']}.npz"
        if t["class"] != "music" or not b.exists() or not f.exists():
            continue
        good = {j["from_bar"] for j in json.loads(b.read_text("utf-8"))["jumps"]
                if j["score"] >= TAKE_MIN and j["kind"] in ("repeat", "break")}  # fmt: skip
        if len(good) < WANT - 1:
            todo.append((folder, short, t, fb.get(t["file"])))
    with ProcessPoolExecutor(workers) as ex:
        clips = [c for song in ex.map(_candidates, todo) for c in song]
    (out / "candidates.json").write_text(json.dumps(clips, ensure_ascii=False, indent=1), "utf-8")
    log(f"{len(todo)} songs short of jumps; {len(clips)} candidates in "
        f"{len({c['song'] for c in clips})} of them")  # fmt: skip
    return clips


def _owner(eval_dir: Path, clips: set) -> dict[str, int]:
    """The owner's latest rating of each of `clips`."""
    got: dict[str, tuple[str, int]] = {}
    for f in sorted((Path(eval_dir) / "results").glob("2*.json")):
        for r in json.loads(f.read_text("utf-8")).get("ratings", []):
            at = str(r.get("at", ""))
            if r.get("rater", "owner") == "owner" and r["clip_id"] in clips:
                if r["clip_id"] not in got or at >= got[r["clip_id"]][0]:
                    got[r["clip_id"]] = (at, int(r["rating"]))
    return {c: v[1] for c, v in got.items()}


def _known(eval_dir: Path) -> dict[str, int]:
    """Round 4's clips with the owner's ratings."""
    man = json.loads((Path(eval_dir) / KNOWN_ROUND / "manifest.json").read_text("utf-8"))
    return _owner(eval_dir, {c["id"] for c in man["clips"]})


def score(eval_dir: Path, workers: int = 3, limit: int | None = None, log=print) -> Path:
    from saics import gemini_judge as gj

    eval_dir, out = Path(eval_dir), _work(eval_dir)
    short = out / "short"
    cands = json.loads((out / "candidates.json").read_text("utf-8"))
    audio = {c["id"]: short / f"{c['id']}.wav" for c in cands}
    seam = {c["id"]: c["seam_s"] for c in cands}
    known = _known(eval_dir)
    r8 = gs._clips(eval_dir)
    anchors = gs.split({c: r for c, r in gs._owner_round(eval_dir).items() if c in r8})[0]
    r4 = json.loads((eval_dir / KNOWN_ROUND / "manifest.json").read_text("utf-8"))["clips"]
    extra = [(KNOWN_ROUND, c) for c in r4 if c["id"] in known]
    extra += [(gs.ROUND_DIR, r8[c]) for c, _ in anchors]
    as_clip = [gj.Clip(c["id"], rnd, "jump", "current", c["seam_s"], c["duration_s"], None,
                       eval_dir / rnd / f"{c['id']}.wav") for rnd, c in extra]  # fmt: skip
    full = gj.prepare_audio(as_clip, out / "audio")
    for _, c in extra:
        audio[c["id"]] = short / f"{c['id']}.wav"
        seam[c["id"]] = gs.trim(full[c["id"]], audio[c["id"]], c["seam_s"])
    ex = [(audio[c], seam[c], r) for c, r in anchors]
    test = sorted([c["id"] for c in cands] + list(known))
    return gs.score_clips(out, test, audio, seam, ex, workers, limit, log=log)


def _page_clips(args: tuple) -> list[dict]:
    """One song's chosen clips at full quality, 15 s each side, as every earlier round."""
    import soundfile as sf

    from saics.evaluation import OUT_SR, _beats, _mmss, _normalise, _seam_clip, seam_metrics

    folder, dst, song, rows, rnd = args
    y = _stereo(folder / song)
    out = []
    for c, g in rows:
        clip, seam = _seam_clip(y, OUT_SR, c["from_s"], c["to_s"], c["xfade_ms"])
        mono = clip.mean(0)
        sf.write(dst / f"{c['id']}.wav", _normalise(clip.T, OUT_SR), OUT_SR, subtype="PCM_16")
        out.append({
            "id": c["id"], "kind": "jump", "round": rnd, "song": song, "variant": "loose",
            "seam_s": round(seam, 3), "duration_s": round(clip.shape[1] / OUT_SR, 3),
            "score": c["score"], "gemini": g["score"],
            "reveal": {"label": c["label"], "from_s": round(c["from_s"], 2),
                       "to_s": round(c["to_s"], 2),
                       "text": f"{c['label']}  ({_mmss(c['from_s'])} → {_mmss(c['to_s'])} in the "
                               f"song). Gemini: {g['score']:.0f} of 100"},
            "metrics": seam_metrics(mono, OUT_SR, seam, _beats(mono, OUT_SR)),
        })  # fmt: skip
    return out


def top(folder: Path, eval_dir: Path, n: int = TOP, rnd: str = "9", log=print) -> Path:
    eval_dir, out = Path(eval_dir), _work(eval_dir)
    cands = {c["id"]: c for c in json.loads((out / "candidates.json").read_text("utf-8"))}
    scores = gs.read_scores(out / "runs.jsonl")
    dst = eval_dir / f"round{rnd}"
    if (dst / "manifest.json").exists():
        raise SystemExit(f"round {rnd} is already on the page")
    if rnd == "9":
        picked = best(scores, set(cands), n)
    else:
        seen = json.loads((eval_dir / "round9" / "manifest.json").read_text("utf-8"))["clips"]
        picked = still_short(
            list(cands.values()), scores, {c["id"] for c in seen}, _places(folder), n
        )
    dst.mkdir(parents=True, exist_ok=True)
    songs: dict[str, list] = {}
    for c in picked:
        songs.setdefault(cands[c]["song"], []).append((cands[c], scores[c]))
    clips = [x for s, r in songs.items() for x in _page_clips((Path(folder), dst, s, r, rnd))]
    man = {"round": rnd, "context_s": 15.0, "clips": clips}
    (dst / "manifest.json").write_text(json.dumps(man, ensure_ascii=False, indent=1), "utf-8")
    g = [c["gemini"] for c in clips]
    log(f"{len(g)} clips from {len(songs)} songs on the page, Gemini {min(g):.0f} to {max(g):.0f}")
    return dst


def report(eval_dir: Path, log=print) -> Path:
    from saics.lab.learned_jumps import auc

    out = _work(eval_dir)
    scores = gs.read_scores(out / "runs.jsonl")
    known = {c: r for c, r in _known(eval_dir).items() if c in scores}
    cands = {c["id"] for c in json.loads((out / "candidates.json").read_text("utf-8"))}
    new = np.array([v["score"] for c, v in scores.items() if c in cands])
    good = [scores[c]["score"] for c, r in known.items() if r == 5]
    bad = [scores[c]["score"] for c, r in known.items() if r <= 3]
    lines = [
        "# Round 9: Gemini's 0-100 score on looser jumps", "",
        f"{len(new)} of {len(cands)} candidates scored: median {np.median(new):.0f}, "
        f"{(new >= 90).sum()} at 90 or more, {(new < 70).sum()} under 70.", "",
        f"Check on round 4, which the owner rated ({len(known)} clips, blind): the {len(good)} "
        f"rated 5 got {np.mean(good):.0f} on average, the {len(bad)} rated 3 or less "
        f"{np.mean(bad):.0f}. AUC **{auc(good, bad):.2f}** (0.5 = a coin).", "",
        "| owner rating | clips | Gemini mean | lowest | highest |", "|---|---|---|---|---|",
    ]  # fmt: skip
    for r in sorted(set(known.values()), reverse=True):
        v = [scores[c]["score"] for c in known if known[c] == r]
        lines.append(f"| {r} | {len(v)} | {np.mean(v):.0f} | {min(v):.0f} | {max(v):.0f} |")
    rated = _owner(eval_dir, cands)
    if rated:
        v = np.array(list(rated.values()))
        lines += ["", f"The owner has rated {len(v)}: mean {v.mean():.2f}, "
                  f"{(v >= 4).mean():.0%} at 4 or 5."]  # fmt: skip
    rep = out / "report.md"
    rep.write_text("\n".join(lines) + "\n", "utf-8")
    log("\n".join(lines))
    return rep


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m saics.round9")
    ap.add_argument("step", choices=["build", "score", "report", "top", "more"])
    ap.add_argument("folder", nargs="?", type=Path)
    ap.add_argument("--eval-dir", type=Path, default=Path(__file__).resolve().parents[2] / "eval")
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--limit", type=int, default=None)
    ap.add_argument("--top", type=int, default=TOP)
    a = ap.parse_args(argv)
    if a.step in ("build", "top", "more") and not a.folder:
        ap.error("the music folder is needed")
    if a.step == "build":
        build(a.folder, a.eval_dir, a.workers)
    elif a.step == "score":
        score(a.eval_dir, a.workers, a.limit)
    elif a.step == "report":
        report(a.eval_dir)
    else:
        top(a.folder, a.eval_dir, a.top, "10" if a.step == "more" else "9")
    return 0


if __name__ == "__main__":
    sys.exit(main())
