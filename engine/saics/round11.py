"""Round 11 (owner, 2026-12-26): "find the transitions that I can't tell happened".

Songs that no rating round has had. Each gives its best jump, exactly as the player would make it,
and Gemini is told the goal: listen as someone who doesn't know there is a jump, say whether it was
noticed, then score it. Mixed in, blind, are round 9 clips the owner has rated: the report says
whether Gemini's answer tells the owner's 5s from the rest.

    python -m saics.round11 build "<MusicFolder>"   # short clips, eval/results/round11/
    python -m saics.round11 score                   # resumable, uses agy
    python -m saics.round11 report
    python -m saics.round11 top "<MusicFolder>"     # eval/round11: the unnoticed ones, for the owner

Nothing here changes the library, the bundles or the player.
"""

from __future__ import annotations

import argparse
import json
import random
import secrets
import sys
from pathlib import Path

import numpy as np

from saics import gemini_score as gs
from saics import round9 as r9
from saics.jumps import TAKE_MIN

ROUND = "11"
SURE = 90  # "seamless on a normal listen"; round 9's clips from 91 up were 95% 4s and 5s
GOAL = (
    "The goal of this round: find the jumps this listener CANNOT TELL HAPPENED. The song should "
    "seem to simply play on. So before you score a clip, listen to it once as someone who does not "
    "know there is a jump in it, and ask: would anything make me look up? Then say so in one more "
    'field for each clip: "noticed", true if anything at the jump gives it away (a stumble, a '
    "doubled or missing beat, a word cut off, an instrument that appears or vanishes, a change of "
    "level or tone), false only if the music truly flows straight through. When in doubt, answer "
    "true: a jump that is wrongly called smooth is worse here than a smooth one left out."
)


def pick(jumps: list[dict]) -> dict | None:
    """The jump a song is best at, of those the player would take."""
    good = [j for j in jumps if j["score"] >= TAKE_MIN and j["kind"] in ("repeat", "break")]
    return max(good, key=lambda j: j["score"], default=None)


def fresh(tracks: list[dict], seen: set) -> list[dict]:
    return [t for t in tracks if t["class"] == "music" and t["file"] not in seen]


def unnoticed(scores: dict[str, dict], new: set, n: int) -> list[str]:
    """New clips Gemini did not notice, heard no doubled beat in and scored SURE or more."""
    ok = [c for c in new if c in scores and scores[c].get("noticed") is False
          and not scores[c]["doubled_beat"] and scores[c]["score"] >= SURE]  # fmt: skip
    return sorted(ok, key=lambda c: (-scores[c]["score"], c))[:n]


def check_clips(rated: dict[str, int], seed: int = 11) -> list[str]:
    """Every clip the owner did not give a 5, and as many that got one."""
    less = sorted(c for c, r in rated.items() if r < 5)
    fives = sorted(c for c, r in rated.items() if r == 5)
    return less + random.Random(seed).sample(fives, min(len(less), len(fives)))


def _seen(eval_dir: Path) -> set:
    out = set()
    for man in Path(eval_dir).glob("round*/manifest.json"):
        for c in json.loads(man.read_text("utf-8")).get("clips", []):
            if isinstance(c.get("song"), str):
                out.add(c["song"])
    return out


def _out(eval_dir: Path) -> Path:
    return Path(eval_dir) / "results" / "round11"


def build(folder: Path, eval_dir: Path, log=print) -> list[dict]:
    """One song at a time: this may run beside other work."""
    import soundfile as sf
    from scipy.signal import resample_poly

    from saics.evaluation import OUT_SR, _seam_clip

    folder, out = Path(folder), _out(eval_dir)
    if (out / "candidates.json").exists():
        raise SystemExit("round 11 is already built (eval/results/round11/candidates.json)")
    short = out / "short"
    short.mkdir(parents=True, exist_ok=True)
    base, clips = folder / ".saics", []
    tracks = json.loads((base / "library.json").read_text("utf-8"))["tracks"]
    for t in fresh(tracks, _seen(eval_dir)):
        p = base / "tracks" / f"{t['id']}.json"
        if not p.exists():
            continue
        b = json.loads(p.read_text("utf-8"))
        j = pick(b["jumps"])
        if not j:
            continue
        t_from, t_to = float(b["beats"][j["from_beat"]]), float(b["beats"][j["to_beat"]])
        y = r9._stereo(folder / t["file"])
        clip, seam = _seam_clip(y, OUT_SR, t_from, t_to, j["xfade_ms"])
        a = max(0, int((seam - gs.SIDE_S) * OUT_SR))
        cut = clip[:, a : int((seam + gs.SIDE_S) * OUT_SR)].mean(0)
        cid = secrets.token_hex(6)
        sf.write(short / f"{cid}.wav", resample_poly(cut, 160, 441), r9.SR, subtype="PCM_16")
        clips.append({"id": cid, "song": t["file"], "seam_s": round(seam - a / OUT_SR, 3),
                      "score": round(float(j["score"]), 4), "label": j["label"],
                      "from_s": t_from, "to_s": t_to, "xfade_ms": j["xfade_ms"]})  # fmt: skip
        if len(clips) % 25 == 0:
            log(f"{len(clips)} clips")
    (out / "candidates.json").write_text(json.dumps(clips, ensure_ascii=False, indent=1), "utf-8")
    log(f"{len(clips)} songs, one jump each")
    return clips


def _round9(eval_dir: Path) -> tuple[dict, dict]:
    """Round 9's short clips and the owner's ratings of them."""
    c = json.loads((r9._work(eval_dir) / "candidates.json").read_text("utf-8"))
    return {x["id"]: x for x in c}, r9._owner(eval_dir, {x["id"] for x in c})


def score(eval_dir: Path, workers: int = 2, limit: int | None = None, log=print) -> Path:
    import shutil

    out = _out(eval_dir)
    short, old = out / "short", r9._work(eval_dir) / "short"
    cands = json.loads((out / "candidates.json").read_text("utf-8"))
    seam = {c["id"]: c["seam_s"] for c in cands}
    nine, rated = _round9(eval_dir)
    check = check_clips(rated)
    r8 = gs._clips(eval_dir)
    anchors = gs.split({c: r for c, r in gs._owner_round(eval_dir).items() if c in r8})[0]
    first = json.loads((r9._work(eval_dir) / "candidates.json").read_text("utf-8"))[0]
    for c in [*check, *(a for a, _ in anchors)]:  # round 9 made both kinds of short clip
        if not (short / f"{c}.wav").exists():
            shutil.copy2(old / f"{c}.wav", short / f"{c}.wav")
        seam[c] = nine[c]["seam_s"] if c in nine else first["seam_s"]
    audio = {c: short / f"{c}.wav" for c in seam}
    ex = [(audio[c], seam[c], r) for c, r in anchors]
    test = sorted([c["id"] for c in cands] + check)
    return gs.score_clips(out, test, audio, seam, ex, workers, limit, log=log, goal=GOAL)


def report(eval_dir: Path, log=print) -> Path:
    from saics.lab.learned_jumps import auc

    out = _out(eval_dir)
    scores = gs.read_scores(out / "runs.jsonl")
    new = {c["id"] for c in json.loads((out / "candidates.json").read_text("utf-8"))}
    got = [scores[c] for c in new if c in scores]
    rated = {c: r for c, r in _round9(eval_dir)[1].items() if c in scores}
    v = np.array([g["score"] for g in got])
    five = [scores[c]["score"] for c, r in rated.items() if r == 5]
    less = [scores[c]["score"] for c, r in rated.items() if r < 5]

    def passed(want) -> str:
        cs = {c for c, r in rated.items() if want(r)}
        return f"{len(unnoticed(scores, cs, 999))} of {len(cs)}"

    lines = [
        "# Round 11: jumps nobody can tell happened", "",
        f"{len(got)} of {len(new)} songs scored: median {np.median(v):.0f}; not noticed, no "
        f"doubled beat and {SURE} or more: **{len(unnoticed(scores, new, 999))}**.", "",
        f"Check, blind, on round 9 clips the owner rated: passed {passed(lambda r: r == 5)} of "
        f"their 5s and {passed(lambda r: r < 5)} of the rest. "
        f"AUC **{auc(five, less):.2f}** (0.5 = a coin).",
    ]  # fmt: skip
    rep = out / "report.md"
    rep.write_text("\n".join(lines) + "\n", "utf-8")
    log("\n".join(lines))
    return rep


def top(folder: Path, eval_dir: Path, n: int = r9.TOP, log=print) -> Path:
    out, dst = _out(eval_dir), Path(eval_dir) / f"round{ROUND}"
    if (dst / "manifest.json").exists():
        raise SystemExit("round 11 is already on the page")
    cands = {c["id"]: c for c in json.loads((out / "candidates.json").read_text("utf-8"))}
    scores = gs.read_scores(out / "runs.jsonl")
    dst.mkdir(parents=True, exist_ok=True)
    clips = []
    for c in unnoticed(scores, set(cands), n):
        rows = [(cands[c], scores[c])]
        clips += r9._page_clips((Path(folder), dst, cands[c]["song"], rows, ROUND))
    man = {"round": ROUND, "context_s": 15.0,
           "clips": [{**c, "variant": "current"} for c in clips]}  # fmt: skip
    (dst / "manifest.json").write_text(json.dumps(man, ensure_ascii=False, indent=1), "utf-8")
    log(f"{len(clips)} clips on the page")
    return dst


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m saics.round11")
    ap.add_argument("step", choices=["build", "score", "report", "top"])
    ap.add_argument("folder", nargs="?", type=Path)
    ap.add_argument("--eval-dir", type=Path, default=Path(__file__).resolve().parents[2] / "eval")
    ap.add_argument("--workers", type=int, default=2)
    ap.add_argument("--limit", type=int, default=None)
    a = ap.parse_args(argv)
    if a.step in ("build", "top") and not a.folder:
        ap.error("the music folder is needed")
    if a.step == "build":
        build(a.folder, a.eval_dir)
    elif a.step == "score":
        score(a.eval_dir, a.workers, a.limit)
    elif a.step == "report":
        report(a.eval_dir)
    else:
        top(a.folder, a.eval_dir)
    return 0


if __name__ == "__main__":
    sys.exit(main())
