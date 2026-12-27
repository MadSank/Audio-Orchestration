"""Gemini as an automatic listening judge for seam clips (portals and in-song jumps).

Gemini is reached through the owner's signed-in Antigravity CLI (`agy -p`), so it costs nothing
and needs no API key. It is a *second opinion*, never a replacement for the owner's ratings
(hard rule 6).

Gemini drifts as an absolute scorer, so every batch is built to resist that:
- clips are shuffled into small batches, and every clip is judged ``repeats`` times in
  different batches;
- every batch carries the same anchor clips with the owner's ratings, as a fixed reference;
- Gemini both rates each clip (1-5, the owner's scale) and ranks the batch; ``report``
  compares the median absolute rating with the mean within-batch rank.

Audio goes to Gemini as 16 kHz mono copies (Gemini downsamples to that anyway) under
``eval/results/gemini/audio``; the clip ids are random, so Gemini never sees a song name.

    python -m saics.gemini_judge run    --eval-dir eval   # resumable; writes runs.jsonl
    python -m saics.gemini_judge report --eval-dir eval   # writes eval/gemini_judge_report.md
"""

from __future__ import annotations

import argparse
import json
import os
import random
import re
import shutil
import subprocess
import sys
import threading
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor, as_completed
from dataclasses import dataclass
from pathlib import Path
from statistics import mean, median, pstdev

ROUNDS = ("round3", "round3b", "round3c", "round4")
CATEGORIES = (
    "beat_clash",  # beat clash or phase drift across the seam
    "key_clash",  # key or chord clash
    "loudness_step",
    "vocal_cut",  # a vocal line cut mid-phrase
    "energy_drop",
    "timbre_jump",
    "stutter",  # jittery playback, flutter, double hits
    "other",
)
SCALE = (
    "1 = jittery playback: stutter or flutter anywhere in the clip, regardless of the seam; "
    "2 = not jittery, but the transition is bad; "
    "3 = right idea, wrong spot: another part of the song would work; "
    "4 = almost perfect, off by a beat or two; "
    "5 = perfect, the seam is musical and you would not notice it"
)


class GeminiError(RuntimeError):
    pass


@dataclass(frozen=True)
class Clip:
    id: str
    round: str
    kind: str  # "portal" (song to song) or "jump" (inside one song)
    variant: str
    seam_s: float
    duration_s: float
    rating: int | None  # the owner's latest rating
    path: Path


# --------------------------------------------------------------------------- data


def load_rated(eval_dir: Path) -> list[Clip]:
    """Every clip in the rated rounds that the owner rated, with its latest owner rating."""
    ratings: dict[str, tuple[str, int]] = {}
    for f in sorted((eval_dir / "results").glob("2*.json")):
        for r in json.loads(f.read_text(encoding="utf-8")).get("ratings", []):
            if r.get("rater", "owner") != "owner" or "clip_id" not in r:
                continue
            at = str(r.get("at", ""))
            if r["clip_id"] not in ratings or at >= ratings[r["clip_id"]][0]:
                ratings[r["clip_id"]] = (at, int(r["rating"]))
    clips = []
    for rd in ROUNDS:
        man = eval_dir / rd / "manifest.json"
        if not man.exists():
            continue
        for c in json.loads(man.read_text(encoding="utf-8"))["clips"]:
            wav = eval_dir / rd / f"{c['id']}.wav"
            if c["id"] not in ratings or not wav.exists():
                continue
            clips.append(
                Clip(
                    c["id"],
                    rd,
                    c.get("kind", "portal"),
                    c.get("variant", ""),
                    float(c["seam_s"]),
                    float(c.get("duration_s", 0.0)),
                    ratings[c["id"]][1],
                    wav,
                )
            )
    return clips


def prepare_audio(clips: list[Clip], audio_dir: Path) -> dict[str, Path]:
    """16 kHz mono copies, named by clip id only."""
    audio_dir.mkdir(parents=True, exist_ok=True)
    out = {}
    ffmpeg = shutil.which("ffmpeg") or "ffmpeg"
    for c in clips:
        dst = audio_dir / f"{c.id}.wav"
        if not dst.exists():
            part = audio_dir / f"{c.id}.part.wav"  # whole before it gets its name
            subprocess.run(
                [
                    ffmpeg,
                    "-v",
                    "error",
                    "-y",
                    "-i",
                    str(c.path),
                    "-ac",
                    "1",
                    "-ar",
                    "16000",
                    str(part),
                ],
                check=True,
            )
            os.replace(part, dst)
        out[c.id] = dst
    return out


# --------------------------------------------------------------------------- batching


def pick_anchors(clips: list[Clip], kind: str, seed: int, version: str = "v1") -> list[Clip]:
    """v1: one clip rated 5, one rated 3 or 4 (portals only) and one rated 2, all of this kind.
    v2 (portals): one clip for each of 5, 4, 3 and 2, since each means something different."""
    rng = random.Random(f"{seed}-{kind}")
    pool = [c for c in clips if c.kind == kind]
    if version == "v2" and kind == "portal":
        wanted = [(5,), (4,), (3,), (2,)]
    else:
        wanted = [(5,), (4, 3), (2,)] if kind == "portal" else [(5,), (2,)]
    out = []
    for ratings in wanted:
        cands = sorted((c for c in pool if c.rating in ratings), key=lambda c: c.id)
        if cands:
            out.append(rng.choice(cands))
    return out


def plan_batches(
    clips: list[Clip], repeats: int, batch_size: int, seed: int, version: str = "v1"
) -> list[dict]:
    """Shuffled, kind-homogeneous batches; each non-anchor clip lands in ``repeats`` batches."""
    batches = []
    for kind in sorted({c.kind for c in clips}):
        anchors = pick_anchors(clips, kind, seed, version)
        aid = {a.id for a in anchors}
        judged = sorted(
            (c for c in clips if c.kind == kind and c.id not in aid), key=lambda c: c.id
        )
        for rep in range(repeats):
            rng = random.Random(f"{seed}-{kind}-{rep}")
            order = judged[:]
            rng.shuffle(order)
            n = max(1, round(len(order) / batch_size))
            for b in range(n):
                part = order[b::n]
                batches.append(
                    {
                        "batch_id": f"{kind}-r{rep}-b{b:02d}",
                        "kind": kind,
                        "repeat": rep,
                        "anchors": [a.id for a in anchors],
                        "clips": [c.id for c in part],
                    }
                )
    return batches


# --------------------------------------------------------------------------- Gemini


def ask(prompt: str, dirs: list[Path], timeout_s: int = 900) -> str:
    """One non-interactive `agy` turn; each folder is added to the workspace for Gemini."""
    exe = shutil.which("agy") or "agy"
    cmd = [exe, "-p", prompt, "--output-format", "json", "--disable-slash-commands"]
    for d in dict.fromkeys(str(Path(d).resolve()) for d in dirs):
        cmd += ["--add-dir", d]
    try:
        done = subprocess.run(
            cmd, capture_output=True, text=True, encoding="utf-8", timeout=timeout_s
        )
    except subprocess.TimeoutExpired as e:
        raise GeminiError(f"agy timed out after {timeout_s} s") from e
    if done.returncode != 0:
        raise GeminiError(
            f"agy exited {done.returncode}: {(done.stderr or done.stdout or '')[-400:]}"
        )
    try:
        reply = json.loads(done.stdout)
    except json.JSONDecodeError as e:
        raise GeminiError(f"agy printed no JSON: {done.stdout[-400:]}") from e
    if reply.get("status") != "SUCCESS":
        raise GeminiError(f"agy status {reply.get('status')}: {str(reply)[:300]}")
    return str(reply.get("response", "")).strip()


PORTAL = (
    "a cross-song transition: the music player jumps from one song into a different song "
    "(often another version or a cover) and should sound like a DJ mix"
)
JUMP = "a jump inside one song: the player skips to another bar of the same song to loop it"

PROMPT = """\
You are a strict, experienced DJ and mix engineer judging automatic transitions in a music
player that its owner listens to on a motorbike helmet intercom. Each audio file is a short clip
with exactly one seam at the stated time: {where}. Open every file and listen to all of it,
paying most attention to the 5 seconds either side of the seam.

The owner's rating scale: {scale}.

Calibration clips, already rated by the owner. Listen to them first and use them as your
reference for what each rating sounds like:
{anchors}

Clips to judge:
{judged}

For each clip to judge: give a rating on the owner's scale, consistent with the calibration
clips; list every audible problem as an issue with a category from [{cats}], the time t in
seconds from the start of the clip, a severity 1 (minor) to 3 (ruins it), and a few words of
detail; and say which seam setting would most likely fix it, one of [landing_nudge (shift where
the new music lands by a beat or a few ms), trims (gain or EQ match across the seam),
handover_style (cut vs crossfade vs dip), different_spot (choose another bar), none]. Then rank
ALL the clips to judge from best transition to worst; ties are not allowed. Do not use the file
order as a hint; it is random.

Reply with only JSON, no prose, in this shape (keys are the file names, e.g. abc123.wav):
{{"clips": {{"<file name>": {{"rating": 1-5, "fix": "<setting>", "issues": [{{"category": "...",
"t": 12.3, "severity": 2, "detail": "..."}}]}}}}, "ranking": ["<best file name>", ..., "<worst>"]}}
"""


def build_prompt(
    kind: str, anchors: list[tuple[Path, float, int]], judged: list[tuple[Path, float]]
) -> str:
    return PROMPT.format(
        where=PORTAL if kind == "portal" else JUMP,
        scale=SCALE,
        anchors="\n".join(
            f"- {p.resolve()} (seam at {s:.1f} s) -> owner rated {r}" for p, s, r in anchors
        ),
        judged="\n".join(f"- {p.resolve()} (seam at {s:.1f} s)" for p, s in judged),
        cats=", ".join(CATEGORIES),
    )


PROMPT_V2 = """\
You are an experienced DJ helping the owner of a music player find cross-song transitions
("portals") worth keeping. The player jumps from one song into a different song (often another
version or a cover); the owner listens on a motorbike helmet intercom. Each audio file is a short
clip with exactly one seam at the stated time. Open every file and listen to all of it, paying
most attention to the 5 seconds either side of the seam. You hear only this clip, so each one
comes with what the player knows about the two songs at the seam: section kinds, tempo, key.

The owner's scale does NOT rate the seam on its own. It rates this pair of songs at this spot,
including what a small change would achieve:
{scale}

Example clips the owner rated. Listen to them first; they show what each number means:
{anchors}

Clips to judge:
{judged}

For each clip, answer in this order, then give the rating that follows from the answers:
1. Is the seam as heard already perfect: beats line up, no clash, it flows? If yes: 5.
2. If not: would starting the incoming song a few beats earlier or later, or landing a little
   earlier or later inside the incoming song (same section), most likely make it perfect? If yes:
   4, even if the seam as heard sounds bad.
3. If not: do these two songs fit each other around here (compatible groove, harmony, energy),
   so that a portal between them is promising but this one is far off the mark? If yes: 3.
4. Otherwise: 2. Use 1 only for stutter or flutter in the playback itself.
Also list audible problems as issues (category from [{cats}], t in seconds from the clip start,
severity 1-3, a few words), and give "nearby" as the small change for a 4 ("2 beats later",
"land 1 bar earlier", ...) or "" otherwise. Then rank ALL the clips to judge from most to least
promising; ties are not allowed. The file order is random.

Reply with only JSON, no prose (keys are the file names, e.g. abc123.wav):
{{"clips": {{"<file name>": {{"perfect_now": true, "nearby_fix": false, "pair_fits": true,
"rating": 2-5, "fix": "landing_nudge|different_spot|handover_style|trims|none",
"nearby": "...", "issues": [{{"category": "...", "t": 12.3, "severity": 2,
"detail": "..."}}]}}}}, "ranking": ["<most promising file name>", ..., "<least>"]}}
"""

SCALE_V2 = (
    "5 = perfect, a portal to keep as it is.\n"
    "4 = this transition is not quite good as heard, but a perfect one is right next to it: a few "
    "beats earlier or later, or landing a little earlier or later in the incoming song.\n"
    "3 = the songs have real potential for a nice portal around here, but this transition is "
    "wildly off the mark.\n"
    "2 = just bad: these songs at this spot do not work.\n"
    "1 = jittery playback (stutter or flutter), whatever the seam."
)


def build_prompt_v2(
    anchors: list[tuple[Path, float, int, str]], judged: list[tuple[Path, float, str]]
) -> str:
    return PROMPT_V2.format(
        scale=SCALE_V2,
        anchors="\n".join(
            f"- {p.resolve()} (seam at {s:.1f} s; {ctx}) -> owner rated {r}"
            for p, s, r, ctx in anchors
        ),
        judged="\n".join(f"- {p.resolve()} (seam at {s:.1f} s; {ctx})" for p, s, ctx in judged),
        cats=", ".join(CATEGORIES),
    )


def clip_context(eval_dir: Path, folder: Path | None) -> dict[str, str]:
    """clip id -> "verse at 128 BPM, key 8A -> chorus at 124 BPM, key 9A" (no song names)."""
    by_file = {}
    if folder is not None:
        from saics.portals import read_graph

        by_file = {t.file: t for t in read_graph(Path(folder)).tracks.values()}
    out = {}
    for rd in ROUNDS:
        man = eval_dir / rd / "manifest.json"
        if not man.exists():
            continue
        for c in json.loads(man.read_text(encoding="utf-8"))["clips"]:
            rv = c.get("reveal") or {}
            kinds = str(rv.get("label", "")).split(" → ")
            if len(kinds) != 2 or "from_file" not in rv:
                out[c["id"]] = "no song details"
                continue

            def side(kind, file):
                t = by_file.get(file)
                return f"{kind} at {t.bpm:.0f} BPM, key {t.camelot}" if t else kind

            out[c["id"]] = (
                f"outgoing {side(kinds[0], rv['from_file'])} -> "
                f"incoming {side(kinds[1], rv['to_file'])}"
            )
    return out


def reply_clips(reply: str) -> tuple[dict, dict]:
    """(the whole JSON object in Gemini's reply, its clips by clip id)."""
    m = re.search(r"\{.*\}", reply, re.S)
    if not m:
        raise GeminiError("no JSON object in the reply")
    raw = json.loads(m.group(0))
    clips = raw.get("clips") or {}
    if not isinstance(clips, dict):
        raise GeminiError(f"clips is a {type(clips).__name__}, not an object, in the reply")
    return raw, {Path(str(k)).stem: v for k, v in clips.items()}


def _list(x) -> list:
    return x if isinstance(x, list) else []


def read_rows(path: Path) -> list[dict]:
    """The rows of a runs.jsonl. A line cut off by a crash is left out: its batch runs again."""
    if not Path(path).exists():
        return []
    rows = []
    for line in Path(path).read_bytes().split(b"\n"):
        try:
            row = json.loads(line)
        except ValueError:
            continue
        if isinstance(row, dict):
            rows.append(row)
    return rows


def add_row(path: Path, row: dict) -> None:
    """Adds one row, on a line of its own even after a cut-off one."""
    path = Path(path)
    if path.exists() and path.stat().st_size:
        with path.open("rb") as f:
            f.seek(-1, os.SEEK_END)
            whole = f.read(1) == b"\n"
    else:
        whole = True
    with path.open("a", encoding="utf-8", newline="\n") as f:
        f.write(("" if whole else "\n") + json.dumps(row, ensure_ascii=False) + "\n")
        f.flush()
        os.fsync(f.fileno())


def parse_reply(reply: str, judged_ids: list[str]) -> dict:
    """Pull the JSON out of Gemini's reply; tolerate fences, missing clips and odd values."""
    raw, by_name = reply_clips(reply)
    clips = {}
    for cid in judged_ids:
        r = by_name.get(cid)
        if not isinstance(r, dict):
            continue
        try:
            rating = float(r.get("rating"))
        except (TypeError, ValueError):
            continue
        if not 1 <= rating <= 5:
            continue
        issues = []
        for i in _list(r.get("issues")):
            if not isinstance(i, dict):
                continue
            cat = str(i.get("category", "other")).strip().lower()
            issues.append(
                {
                    "category": cat if cat in CATEGORIES else "other",
                    "t": _float(i.get("t")),
                    "severity": _float(i.get("severity")),
                    "detail": str(i.get("detail", ""))[:200],
                }
            )
        clips[cid] = {
            "rating": rating,
            "fix": str(r.get("fix", "")).strip().lower(),
            "issues": issues,
        }
    ranking = []
    for name in _list(raw.get("ranking")):
        cid = Path(str(name)).stem
        if cid in judged_ids and cid not in ranking:
            ranking.append(cid)
    return {"clips": clips, "ranking": ranking}


def _float(x) -> float | None:
    try:
        return float(x)
    except (TypeError, ValueError):
        return None


# --------------------------------------------------------------------------- run


def results_dir(eval_dir: Path, version: str = "v1") -> Path:
    return eval_dir / "results" / ("gemini" if version == "v1" else f"gemini_{version}")


def run(
    eval_dir: Path,
    repeats: int = 3,
    batch_size: int = 6,
    seed: int = 6,
    workers: int = 2,
    limit: int | None = None,
    timeout_s: int = 900,
    retries: int = 1,
    version: str = "v1",
    folder: Path | None = None,
) -> Path:
    out_dir = results_dir(eval_dir, version)
    out_dir.mkdir(parents=True, exist_ok=True)
    clips = load_rated(eval_dir)
    if version == "v2":  # portals only: the owner's scale is about portals
        clips = [c for c in clips if c.kind == "portal"]
    by_id = {c.id: c for c in clips}
    audio = prepare_audio(clips, eval_dir / "results" / "gemini" / "audio")
    audio_dir = eval_dir / "results" / "gemini" / "audio"
    ctx = clip_context(eval_dir, folder) if version == "v2" else {}
    batches = plan_batches(clips, repeats, batch_size, seed, version)
    (out_dir / "plan.json").write_text(json.dumps(batches, indent=1), encoding="utf-8")
    runs = out_dir / "runs.jsonl"
    done = {row["batch_id"] for row in read_rows(runs) if row.get("ok")}
    todo = [b for b in batches if b["batch_id"] not in done]
    if limit is not None:
        todo = todo[:limit]
    print(
        f"{len(clips)} rated clips, {len(batches)} batches, {len(done)} done, {len(todo)} to run",
        flush=True,
    )
    lock = threading.Lock()

    def one(b: dict) -> dict:
        if version == "v2":
            prompt = build_prompt_v2(
                [
                    (audio[a], by_id[a].seam_s, by_id[a].rating, ctx.get(a, ""))
                    for a in b["anchors"]
                ],
                [(audio[c], by_id[c].seam_s, ctx.get(c, "")) for c in b["clips"]],
            )
        else:
            anchors = [(audio[a], by_id[a].seam_s, by_id[a].rating) for a in b["anchors"]]
            judged = [(audio[c], by_id[c].seam_s) for c in b["clips"]]
            prompt = build_prompt(b["kind"], anchors, judged)
        last = ""
        for attempt in range(retries + 1):
            try:
                reply = ask(prompt, [audio_dir], timeout_s=timeout_s)
                parsed = parse_reply(reply, b["clips"])
                if len(parsed["clips"]) < len(b["clips"]) // 2 + 1:
                    raise GeminiError(
                        f"only {len(parsed['clips'])} of {len(b['clips'])} clips in reply"
                    )
                return {**b, "ok": True, "attempt": attempt, **parsed, "raw": reply[-6000:]}
            except (GeminiError, json.JSONDecodeError) as e:
                last = str(e)
        return {**b, "ok": False, "error": last}

    with ThreadPoolExecutor(max_workers=workers) as pool:
        futs = {pool.submit(one, b): b for b in todo}
        for i, f in enumerate(as_completed(futs), 1):
            row = f.result()
            with lock:
                add_row(runs, row)
            status = "ok" if row["ok"] else f"FAILED: {row['error'][:120]}"
            print(f"[{i}/{len(todo)}] {row['batch_id']} {status}", flush=True)
    return runs


# --------------------------------------------------------------------------- analysis


def spearman(x: list[float], y: list[float]) -> float:
    from scipy.stats import spearmanr

    if len(x) < 3:
        return float("nan")
    return float(spearmanr(x, y).statistic)


def auc(pos: list[float], neg: list[float]) -> float:
    """P(score of a random positive > score of a random negative), ties count half."""
    if not pos or not neg:
        return float("nan")
    wins = sum((p > n) + 0.5 * (p == n) for p in pos for n in neg)
    return wins / (len(pos) * len(neg))


def collect(runs_path: Path) -> dict[str, dict]:
    """Per clip: absolute ratings, normalised within-batch ranks (1 = best), issues and fixes."""
    per: dict[str, dict] = defaultdict(
        lambda: {"abs": [], "rel": [], "z": [], "issues": [], "fix": []}
    )
    latest: dict[str, dict] = {}
    for row in read_rows(runs_path):
        if row.get("ok"):
            latest[row["batch_id"]] = row
    for row in latest.values():
        ratings = {cid: v["rating"] for cid, v in row["clips"].items()}
        mu = mean(ratings.values()) if ratings else 0.0
        sd = pstdev(ratings.values()) if len(ratings) > 1 else 0.0
        for cid, v in row["clips"].items():
            p = per[cid]
            p["abs"].append(v["rating"])
            p["z"].append((v["rating"] - mu) / sd if sd > 0 else 0.0)
            p["issues"].extend(v["issues"])
            if v["fix"]:
                p["fix"].append(v["fix"])
        rk = row["ranking"]
        if len(rk) >= 2:
            for pos, cid in enumerate(rk):
                per[cid]["rel"].append(1.0 - pos / (len(rk) - 1))
    return per


def _fmt(x: float) -> str:
    return "n/a" if x != x else f"{x:.2f}"


def report(eval_dir: Path, version: str = "v1") -> Path:
    clips = {c.id: c for c in load_rated(eval_dir)}
    out_dir = results_dir(eval_dir, version)
    per = collect(out_dir / "runs.jsonl")
    plan = json.loads((out_dir / "plan.json").read_text(encoding="utf-8"))
    anchors = {a for b in plan for a in b["anchors"]}
    rows = [(clips[cid], p) for cid, p in per.items() if cid in clips and p["abs"]]

    def scores(sel, key):
        own, gem = [], []
        for c, p in sel:
            vals = p[key]
            if vals:
                own.append(c.rating)
                gem.append(median(vals) if key == "abs" else mean(vals))
        return own, gem

    def block(sel, title):
        lines = [
            f"### {title} ({len(sel)} clips)",
            "",
            "| score | Spearman vs owner | AUC: rated 5 vs rated <=2 | n(5) | n(<=2) |",
            "|---|---|---|---|---|",
        ]
        for key, name in (
            ("abs", "absolute rating (median of repeats)"),
            ("z", "rating z-scored within batch (mean)"),
            ("rel", "within-batch rank (mean, 1 = best)"),
        ):
            own, gem = scores(sel, key)
            pos = [g for o, g in zip(own, gem, strict=True) if o == 5]
            neg = [g for o, g in zip(own, gem, strict=True) if o <= 2]
            lines.append(
                f"| {name} | {_fmt(spearman(own, gem))} | {_fmt(auc(pos, neg))} | {len(pos)} | "
                f"{len(neg)} |"
            )
        return lines + [""]

    portal = [r for r in rows if r[0].kind == "portal"]
    jump = [r for r in rows if r[0].kind == "jump"]

    # stability: absolute rating spread and repeat-vs-repeat rank correlation
    spreads = [max(p["abs"]) - min(p["abs"]) for _, p in rows if len(p["abs"]) >= 2]
    rep_scores: dict[int, dict[str, float]] = defaultdict(dict)
    latest = {}
    for row in read_rows(out_dir / "runs.jsonl"):
        if row.get("ok"):
            latest[row["batch_id"]] = row
    for row in latest.values():
        for cid, v in row["clips"].items():
            rep_scores[row["repeat"]][cid] = v["rating"]
    pairs = []
    reps = sorted(rep_scores)
    for i in range(len(reps)):
        for j in range(i + 1, len(reps)):
            common = sorted(set(rep_scores[reps[i]]) & set(rep_scores[reps[j]]))
            pairs.append(
                (
                    reps[i],
                    reps[j],
                    len(common),
                    spearman(
                        [rep_scores[reps[i]][c] for c in common],
                        [rep_scores[reps[j]][c] for c in common],
                    ),
                )
            )
    batch_means = defaultdict(list)
    for row in latest.values():
        if row["clips"]:
            own = mean(clips[c].rating for c in row["clips"] if c in clips)
            gem = mean(v["rating"] for v in row["clips"].values())
            batch_means[row["kind"]].append(gem - own)

    # automatic metrics as a baseline: does Gemini add anything over what we already compute?
    metric_lines = []
    mans = {}
    for rd in ROUNDS:
        m = eval_dir / rd / "manifest.json"
        if m.exists():
            for c in json.loads(m.read_text(encoding="utf-8"))["clips"]:
                mans[c["id"]] = c.get("metrics", {})
    for key, sign in (
        ("loudness_step_db", -1),
        ("beat_phase_ms", -1),
        ("flux_spike", -1),
        ("chroma_jump", -1),
    ):
        own, val = [], []
        for c, _ in portal:
            v = mans.get(c.id, {}).get(key)
            if v is not None:
                own.append(c.rating)
                val.append(sign * abs(v))
        pos = [g for o, g in zip(own, val, strict=True) if o == 5]
        neg = [g for o, g in zip(own, val, strict=True) if o <= 2]
        metric_lines.append(f"| -abs({key}) | {_fmt(spearman(own, val))} | {_fmt(auc(pos, neg))} |")

    # issue categories on the owner's bad vs perfect portals
    cat_lines = []
    for bucket, test in (
        ("owner rated <=2", lambda r: r <= 2),
        ("owner rated 5", lambda r: r == 5),
    ):
        sel = [p for c, p in portal if test(c.rating)]
        n_judgements = sum(len(p["abs"]) for p in sel) or 1
        counts = defaultdict(int)
        fixes = defaultdict(int)
        for p in sel:
            for i in p["issues"]:
                if (i.get("severity") or 0) >= 2:
                    counts[i["category"]] += 1
            for f in p["fix"]:
                fixes[f.split()[0] if f else "none"] += 1
        cats = ", ".join(
            f"{k} {v / n_judgements:.2f}" for k, v in sorted(counts.items(), key=lambda kv: -kv[1])
        )
        fx = ", ".join(f"{k} {v}" for k, v in sorted(fixes.items(), key=lambda kv: -kv[1]))
        cat_lines += [
            f"- **{bucket}** ({len(sel)} clips): severity>=2 issues per judgement: "
            f"{cats or 'none'}",
            f"  - suggested fix: {fx or 'none'}",
        ]

    n_ok = len(latest)
    n_plan = len(plan)
    nan = float("nan")
    spread_med = median(spreads) if spreads else nan
    spread_wide = sum(s >= 2 for s in spreads) / len(spreads) if spreads else nan
    text = [
        "# Gemini listening judge: agreement with the owner",
        "",
        f"Clips: {len(rows)} rated clips judged (anchors excluded: {len(anchors)}). "
        f"Batches: {n_ok} of {n_plan} returned usable JSON. Gemini via `agy -p` (free), "
        "16 kHz mono copies, random clip ids.",
        "Each batch: the same anchor clips with the owner's ratings, plus about 6 shuffled clips; "
        "every clip judged in 3 different batches. Rounds 3, 3b, 3c (portals) and 4 "
        "(in-song jumps).",
        "",
        "## Agreement",
        "",
        *block(portal, "Portals (cross-song)"),
        *block(jump, "In-song jumps (round 4; 31 of 40 rated 5, so little to separate)"),
        *block(rows, "All"),
        "## Run-to-run stability",
        "",
        f"- Absolute rating spread across a clip's repeats: median {_fmt(spread_med)}, "
        f"share of clips spread >= 2 points: {_fmt(spread_wide)}",
        *[f"- Repeat {a} vs repeat {b}: Spearman {_fmt(r)} over {n} clips" for a, b, n, r in pairs],
        *[
            f"- Batch mean drift ({k}): Gemini minus owner per batch ranges "
            f"{min(v):+.2f} to {max(v):+.2f} (sd {pstdev(v):.2f})"
            for k, v in batch_means.items()
            if v
        ],
        "",
        "## Baseline: the automatic seam metrics on the same portal clips",
        "",
        "| metric (bigger = better) | Spearman vs owner | AUC: 5 vs <=2 |",
        "|---|---|---|",
        *metric_lines,
        "",
        "## What Gemini hears on the portals",
        "",
        *cat_lines,
        "",
    ]
    name = "gemini_judge_report.md" if version == "v1" else f"gemini_judge_report_{version}.md"
    path = eval_dir / name
    path.write_text("\n".join(text), encoding="utf-8")
    return path


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m saics.gemini_judge")
    sub = ap.add_subparsers(dest="cmd", required=True)
    r = sub.add_parser("run")
    r.add_argument("--eval-dir", type=Path, default=Path("eval"))
    r.add_argument("--repeats", type=int, default=3)
    r.add_argument("--batch-size", type=int, default=6)
    r.add_argument("--seed", type=int, default=6)
    r.add_argument("--workers", type=int, default=2)
    r.add_argument("--limit", type=int, default=None, help="run only this many pending batches")
    r.add_argument("--timeout", type=int, default=900)
    r.add_argument("--version", choices=["v1", "v2"], default="v1",
                   help="v2: the owner's meaning of each rating, portals only")  # fmt: skip
    r.add_argument("--folder", type=Path, default=None,
                   help="music folder, for v2's tempo and key context")  # fmt: skip
    p = sub.add_parser("report")
    p.add_argument("--eval-dir", type=Path, default=Path("eval"))
    p.add_argument("--version", choices=["v1", "v2"], default="v1")
    a = ap.parse_args(argv)
    if a.cmd == "run":
        run(a.eval_dir, a.repeats, a.batch_size, a.seed, a.workers, a.limit, a.timeout,
            version=a.version, folder=a.folder)  # fmt: skip
    else:
        print(report(a.eval_dir, a.version))
    return 0


if __name__ == "__main__":
    sys.exit(main())
