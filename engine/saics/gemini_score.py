"""Gemini scores in-song jumps 0-100 on the jump alone (owner, 2026-12-15).

The 1-5 scale gave Gemini no room: it rated all 272 round 8 clips 5, and the owner heard 59 of
them as 4s. Almost all of those 4s were landings Gemini round 2 had nudged by 40-80 ms: the beat
the jump leaves and the beat it lands on are both heard, a doubled beat. Here Gemini scores how
seamless the jump is, 0-100, and nothing else, and names doubled or skipped beats outright.

First test: round 8 itself. A few of the owner's round 8 ratings are the examples; Gemini scores
the rest blind, and the report says whether its scores put the owner's 5s above the 4s.

    python -m saics.gemini_score run      # resumable, uses agy; eval/results/gemini_score/
    python -m saics.gemini_score report   # eval/results/gemini_score/report.md

Nothing here changes the player, the bundles or `.saics/gemini_jump_flags.csv`.
"""

from __future__ import annotations

import argparse
import json
import random
import re
import sys
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import numpy as np

from saics import gemini_judge as gj

ROUND_DIR = "round8"
BATCH = 6
SIDE_S = 5.0  # seconds kept each side of the jump (keeps a request under agy's media limit)

SCALE_100 = (
    "100 = you cannot tell where the jump happened, even listening for it.\n"
    "90-99 = seamless on a normal listen; a trained ear might just catch it.\n"
    "70-89 = it flows, but something small gives it away: a beat doubled or skipped (the beat it "
    "leaves and the beat it lands on are both heard, or one is missing), a slight timing hitch, a "
    "small level or tone step.\n"
    "40-69 = clearly audible: the groove stumbles, a phrase is cut, or the harmony shifts.\n"
    "0-39 = a broken jump: beats clash, it lands off the beat, or the music jumps somewhere that "
    "makes no sense."
)

PROMPT_100 = """\
You are a strict mix engineer checking the loop jumps of a music player. The player makes a song
last longer by jumping from one bar to another bar of the same song; a good jump is one nobody
can hear.{goal} The owner listens on a motorbike helmet intercom. Each audio file is a short clip
with exactly one jump at the stated time; each clip is 10 s with the jump in the middle. Open every
file, listen to all of it, and listen closely to the 2 seconds either side of the jump: first for
the beat (does any beat sound twice, early, late or missing right at the jump?), then for
everything else.

Score ONLY how seamless the jump is, 0 to 100. Do not score the song, the mix or the recording.
Use the whole range; the owner is picky, and a doubled beat at the jump is a clear fault even
when everything else is perfect.
{scale}

Example clips the owner rated (5 = could not tell where the jump was; 4 = would have been 5 but
the beat it leaves and the beat it lands on are both heard, a doubled beat; 2 = bad). Listen to
them first:
{anchors}

Clips to score:
{judged}

For each clip give: "score" 0-100; "doubled_beat" true if a beat is heard twice (or skipped) at
the jump; and the audible problems as issues (category from [{cats}], t in seconds from the clip
start, severity 1-3, a few words). The file order is random.

Reply with only JSON, no prose (keys are the file names, e.g. abc123.wav):
{{"clips": {{"<file name>": {{"score": 0-100, "doubled_beat": false, "issues": [{{"category":
"...", "t": 15.1, "severity": 2, "detail": "..."}}]}}}}}}
"""


def work_dir(eval_dir: Path) -> Path:
    return Path(eval_dir) / "results" / "gemini_score"


def trim(src: Path, dst: Path, seam_s: float, side_s: float = SIDE_S) -> float:
    """`side_s` seconds each side of the seam into `dst`; returns the seam's time in `dst`."""
    import soundfile as sf

    x, sr = sf.read(src)
    a = max(0, int(round((seam_s - side_s) * sr)))
    b = min(len(x), int(round((seam_s + side_s) * sr)))
    if not dst.exists():
        dst.parent.mkdir(parents=True, exist_ok=True)
        sf.write(dst, x[a:b], sr, subtype="PCM_16")
    return seam_s - a / sr


def build_prompt(anchors: list[tuple], judged: list[tuple], goal: str = "") -> str:
    """anchors: (wav, seam_s, owner rating); judged: (wav, seam_s). `goal`: what this round is
    looking for."""
    return PROMPT_100.format(
        goal=f"\n\n{goal}\n\n" if goal else "",
        scale=SCALE_100,
        anchors="\n".join(
            f"- {Path(p).resolve()} (jump at {s:.1f} s) -> owner rated {r}" for p, s, r in anchors
        ),
        judged="\n".join(f"- {Path(p).resolve()} (jump at {s:.1f} s)" for p, s in judged),
        cats=", ".join(gj.CATEGORIES),
    )


def parse_scores(reply: str, judged_ids: list[str]) -> dict[str, dict]:
    """clip id -> {score, doubled_beat, issues}; clips with no usable score are left out."""
    m = re.search(r"\{.*\}", reply, re.S)
    if not m:
        raise gj.GeminiError("no JSON object in the reply")
    raw = json.loads(m.group(0))
    by_name = {Path(str(k)).stem: v for k, v in (raw.get("clips") or {}).items()}
    out = {}
    for cid in judged_ids:
        r = by_name.get(cid)
        if not isinstance(r, dict):
            continue
        try:
            score = float(r.get("score"))
        except (TypeError, ValueError):
            continue
        if not 0 <= score <= 100:
            continue
        issues = []
        for i in r.get("issues") or []:
            if isinstance(i, dict):
                cat = str(i.get("category", "other")).strip().lower()
                issues.append({"category": cat if cat in gj.CATEGORIES else "other",
                               "t": gj._float(i.get("t")), "severity": gj._float(i.get("severity")),
                               "detail": str(i.get("detail", ""))[:200]})  # fmt: skip
        out[cid] = {"score": score, "doubled_beat": bool(r.get("doubled_beat")), "issues": issues}
        if isinstance(r.get("noticed"), bool):
            out[cid]["noticed"] = r["noticed"]
    return out


def split(rated: dict[str, int], seed: int = 7) -> tuple[list[tuple[str, int]], list[str]]:
    """Examples (two 5s, two 4s, one 2-or-3, as rated) and the clips left to score blind."""
    rng = random.Random(seed)
    anchors = []
    for want, k in (((5,), 2), ((4,), 2), ((3, 2, 1), 1)):
        pool = sorted(c for c, r in rated.items() if r in want)
        for c in rng.sample(pool, min(k, len(pool))):
            anchors.append((c, rated[c]))
    used = {c for c, _ in anchors}
    return anchors, sorted(c for c in rated if c not in used)


def summary(owner: dict[str, int], scores: dict[str, float]) -> dict:
    """AUC of Gemini's score for the owner's 5s over their 4s, and mean score per owner rating."""
    from saics.lab.learned_jumps import auc

    both = [c for c in owner if c in scores]
    five = [scores[c] for c in both if owner[c] == 5]
    four = [scores[c] for c in both if owner[c] == 4]
    mean = {}
    for r in sorted({owner[c] for c in both}, reverse=True):
        v = [scores[c] for c in both if owner[c] == r]
        mean[r] = float(np.mean(v))
    return {"n": len(both), "auc_5_vs_4": auc(five, four), "mean": mean}


def _owner_round(eval_dir: Path) -> dict[str, int]:
    """The owner's latest rating of each round 8 clip."""
    got: dict[str, tuple[str, int]] = {}
    for f in sorted((Path(eval_dir) / "results").glob("2*.json")):
        for r in json.loads(f.read_text("utf-8")).get("ratings", []):
            if r.get("rater", "owner") != "owner" or str(r.get("round")) != ROUND_DIR[5:]:
                continue
            at = str(r.get("at", ""))
            if r["clip_id"] not in got or at >= got[r["clip_id"]][0]:
                got[r["clip_id"]] = (at, int(r["rating"]))
    return {c: v[1] for c, v in got.items()}


def _clips(eval_dir: Path) -> dict[str, dict]:
    man = Path(eval_dir) / ROUND_DIR / "manifest.json"
    return {c["id"]: c for c in json.loads(man.read_text("utf-8"))["clips"]}


def run(eval_dir: Path, workers: int = 3, limit: int | None = None, seed: int = 7,
        timeout_s: int = 900, log=print) -> Path:  # fmt: skip
    eval_dir = Path(eval_dir)
    out = work_dir(eval_dir)
    out.mkdir(parents=True, exist_ok=True)
    clips = _clips(eval_dir)
    owner = {c: r for c, r in _owner_round(eval_dir).items() if c in clips}
    anchors, test = split(owner, seed)
    as_clip = [gj.Clip(c, ROUND_DIR, "jump", "current", clips[c]["seam_s"], clips[c]["duration_s"],
                       None, eval_dir / ROUND_DIR / f"{c}.wav") for c in clips]  # fmt: skip
    full = gj.prepare_audio(as_clip, out / "audio")  # 16 kHz mono, named by clip id only
    audio, seam = {}, {}
    for c in clips:
        audio[c] = out / "short" / f"{c}.wav"
        seam[c] = trim(full[c], audio[c], clips[c]["seam_s"])
    (out / "anchors.json").write_text(json.dumps(anchors), "utf-8")
    ex = [(audio[c], seam[c], r) for c, r in anchors]
    return score_clips(out, test, audio, seam, ex, workers, limit, seed, timeout_s, log)


def read_scores(runs: Path) -> dict[str, dict]:
    """clip id -> its latest {score, doubled_beat, issues}."""
    out: dict[str, dict] = {}
    for line in Path(runs).read_text("utf-8").splitlines():
        out.update(json.loads(line).get("clips_scored") or {})
    return out


def score_clips(out: Path, test: list[str], audio: dict, seam: dict, ex: list[tuple],
                workers: int = 3, limit: int | None = None, seed: int = 7, timeout_s: int = 900,
                log=print, goal: str = "") -> Path:  # fmt: skip
    """Scores the `test` clips blind in batches into `out/runs.jsonl`; resumable. `ex` are the
    examples, (wav, seam_s, owner rating). Every wav lies in one folder and is named by its id."""
    ids = list(test)
    random.Random(seed).shuffle(ids)
    k = max(1, round(len(ids) / BATCH))
    batches = [{"batch_id": f"score-b{b:03d}", "clips": ids[b::k]} for b in range(k)]
    runs = out / "runs.jsonl"
    done = set()
    if runs.exists():
        done = {json.loads(x)["batch_id"] for x in runs.read_text("utf-8").splitlines()
                if json.loads(x).get("ok")}  # fmt: skip
    todo = [b for b in batches if b["batch_id"] not in done][:limit]
    folders = sorted({Path(p).parent for p in [*audio.values(), *(e[0] for e in ex)]})
    log(f"{len(test)} clips to score, {len(ex)} examples, {len(batches)} batches, "
        f"{len(done)} done, {len(todo)} to run")  # fmt: skip
    lock = threading.Lock()
    stop = threading.Event()

    def one(b: dict) -> dict:
        if stop.is_set():
            return {**b, "ok": False, "error": "skipped after a quota stop"}
        prompt = build_prompt(ex, [(audio[c], seam[c]) for c in b["clips"]], goal)
        last = ""
        for attempt in range(2):
            try:
                got = parse_scores(gj.ask(prompt, folders, timeout_s=timeout_s), b["clips"])
                if len(got) < len(b["clips"]) // 2 + 1:
                    raise gj.GeminiError(f"only {len(got)} of {len(b['clips'])}")
                return {**b, "ok": True, "attempt": attempt, "clips_scored": got}
            except (gj.GeminiError, json.JSONDecodeError) as e:
                last = str(e)
                if "credits" in last.lower() or "exhausted" in last.lower():
                    stop.set()
                    break
        return {**b, "ok": False, "error": last}

    with ThreadPoolExecutor(max_workers=workers) as pool:
        futs = [pool.submit(one, b) for b in todo]
        for i, f in enumerate(as_completed(futs), 1):
            row = f.result()
            if row.get("error") == "skipped after a quota stop":
                continue
            with lock, runs.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(row, ensure_ascii=False) + "\n")
            log(f"[{i}/{len(todo)}] {row['batch_id']} "
                + ("ok" if row["ok"] else "FAILED: " + row["error"][:120]))  # fmt: skip
    if stop.is_set():
        log("Gemini quota ran out: run again later to carry on")
    return runs


def report(eval_dir: Path, log=print) -> Path:
    eval_dir = Path(eval_dir)
    out = work_dir(eval_dir)
    clips = _clips(eval_dir)
    owner = _owner_round(eval_dir)
    got = read_scores(out / "runs.jsonl")
    scores = {c: v["score"] for c, v in got.items()}
    doubled = {c: v["doubled_beat"] for c, v in got.items()}
    s = summary(owner, scores)
    lines = [
        "# Gemini's 0-100 jump score on round 8",
        "",
        f"{s['n']} of the owner's round 8 clips scored blind (a few others were the examples).",
        "",
        f"- AUC, owner 5s above owner 4s: **{s['auc_5_vs_4']:.2f}** (0.5 = a coin; Gemini's "
        "1-5 rating gave every one of these clips a 5, so 0.5)",
        "",
        "| owner rating | clips | Gemini mean score | heard a doubled beat |",
        "|---|---|---|---|",
    ]
    for r, m in s["mean"].items():
        cs = [c for c in scores if owner.get(c) == r]
        lines.append(f"| {r} | {len(cs)} | {m:.0f} | {sum(doubled[c] for c in cs)} |")
    by_off: dict[int, list[float]] = {}
    for c, v in scores.items():
        by_off.setdefault(int(clips[c]["reveal"].get("off_ms", 0)), []).append(v)
    lines += ["", "| landing nudge (ms) | clips | Gemini mean score |", "|---|---|---|"]
    lines += [f"| {o:+d} | {len(v)} | {np.mean(v):.0f} |" for o, v in sorted(by_off.items())]
    lines += ["", "Nothing here changes the player, the bundles or the flags file."]
    rep = out / "report.md"
    rep.write_text("\n".join(lines) + "\n", "utf-8")
    log("\n".join(lines))
    return rep


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m saics.gemini_score")
    ap.add_argument("step", choices=["run", "report"])
    ap.add_argument("--eval-dir", type=Path, default=Path(__file__).resolve().parents[2] / "eval")
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--limit", type=int, default=None)
    a = ap.parse_args(argv)
    if a.step == "run":
        run(a.eval_dir, a.workers, a.limit)
    else:
        report(a.eval_dir)
    return 0


if __name__ == "__main__":
    sys.exit(main())
