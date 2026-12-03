"""Round 6: can Gemini fix near-miss portals? (plan: `eval/round6_plan.md`)

1. `candidates`: 24 portals the owner rated (4s and 3s as near misses, 5s as controls), each
   rendered 7 ways: the original as the player joins it today, landing 1 bar earlier or later,
   leaving and landing 1 bar earlier or later (hard rule 7: shifts are whole bars), and the
   landing nudge +-30 ms.
2. `gemini`: one `agy` call per portal ranks its 7 candidates (random names, shuffled) against
   the v2 example clips; 8 portals get a second call in another order. Resumable.
3. `build`: the owner's blind round, per portal the original, Gemini's pick and the beat-phase
   metric's pick (duplicates merged), into `eval/round6/`.

    python -m saics.round6 candidates "<MusicFolder>"
    python -m saics.round6 gemini
    python -m saics.round6 build
"""

from __future__ import annotations

import argparse
import json
import random
import secrets
import shutil
import subprocess
import sys
from collections import Counter
from pathlib import Path

import numpy as np
import soundfile as sf

from saics import seams

N_PICK = {4: 12, 3: 8, 5: 4}
CANDIDATES = {  # name -> (bars the exit moves, bars the landing moves, landing nudge ms)
    "original": (0, 0, 0.0),
    "land_-1": (0, -1, 0.0),
    "land_+1": (0, 1, 0.0),
    "both_-1": (-1, -1, 0.0),
    "both_+1": (1, 1, 0.0),
    "nudge_-30": (0, 0, -30.0),
    "nudge_+30": (0, 0, 30.0),
}
BEFORE_S, AFTER_S = 10.0, 15.0
REPEAT_PORTALS = 8
SOURCE_PREF = {("round3c", "early"): 0, ("round3c", "current"): 1, ("round3c", "early_grid"): 2,
               ("round3", "current"): 3, ("round3", "baseline"): 4}  # fmt: skip


def work_dir(eval_dir: Path) -> Path:
    return Path(eval_dir) / "results" / "round6"


def pick_portals(eval_dir: Path, exclude: set, seed: int = 6) -> list[dict]:
    """Unique portals (by spot) with the owner's rating of the render closest to today's player."""
    from saics.gemini_judge import load_rated

    eval_dir = Path(eval_dir)
    mans = {}
    for rd in ("round3", "round3c"):
        for c in json.loads((eval_dir / rd / "manifest.json").read_text("utf-8"))["clips"]:
            mans[c["id"]] = c
    best: dict = {}
    for c in load_rated(eval_dir):
        m = mans.get(c.id)
        if not m or c.id in exclude or (c.round, c.variant) not in SOURCE_PREF:
            continue
        rv = m["reveal"]
        key = (rv["from_file"], round(rv["from_s"], 1), rv["to_file"], round(rv["to_s"], 1))
        pref = SOURCE_PREF[(c.round, c.variant)]
        if key not in best or pref < best[key]["pref"]:
            best[key] = {"pref": pref, "rating": c.rating, "clip": c.id, "reveal": rv,
                         "round": c.round, "variant": c.variant}  # fmt: skip
    rng = random.Random(seed)
    out, songs = [], Counter()
    for rating, n in N_PICK.items():
        pool = sorted((p for p in best.values() if p["rating"] == rating), key=lambda p: p["clip"])
        rng.shuffle(pool)
        k = 0
        for p in pool:
            rv = p["reveal"]
            if k >= n or songs[rv["from_file"]] >= 2 or songs[rv["to_file"]] >= 2:
                continue
            out.append(p)
            songs[rv["from_file"]] += 1
            songs[rv["to_file"]] += 1
            k += 1
    return out


def metric_pick(cands: dict) -> str:
    """The candidate with the smallest beat-phase error, ties broken by the smaller level step."""
    return min(cands, key=lambda k: (abs(cands[k]["metrics"]["beat_phase_ms"]),
                                     abs(cands[k]["metrics"]["loudness_step_db"]), k))  # fmt: skip


def render_candidates(folder: Path, eval_dir: Path, seed: int = 6, log=print) -> Path:
    from saics.evaluation import OUT_SR, _beats, _load_gained, _normalise, seam_metrics
    from saics.gemini_judge import load_rated, pick_anchors
    from saics.portals import read_graph
    from saics.render import portal_join

    folder, eval_dir = Path(folder), Path(eval_dir)
    wd = work_dir(eval_dir)
    (wd / "full").mkdir(parents=True, exist_ok=True)
    (wd / "gemini").mkdir(parents=True, exist_ok=True)
    anchors = pick_anchors(
        [c for c in load_rated(eval_dir) if c.kind == "portal"], "portal", 6, "v2"
    )
    graph = read_graph(folder)
    by_file = {t.file: tid for tid, t in graph.tracks.items()}
    picks = [
        p
        for p in pick_portals(eval_dir, {a.id for a in anchors}, seed)
        if p["reveal"]["from_file"] in by_file and p["reveal"]["to_file"] in by_file
    ]
    cache: dict = {}

    def load(tid):
        if tid not in cache:
            if len(cache) >= 6:
                cache.pop(next(iter(cache)))
            cache[tid] = _load_gained(folder, graph, tid)
        return cache[tid]

    after, before = int(AFTER_S * OUT_SR), int(BEFORE_S * OUT_SR)
    portals = []
    for p in picks:
        rv = p["reveal"]
        ta, tb = by_file[rv["from_file"]], by_file[rv["to_file"]]
        ya, bta = load(ta)
        yb, btb = load(tb)
        i = int(np.argmin(np.abs(bta - rv["from_s"])))
        j = int(np.argmin(np.abs(btb - rv["to_s"])))
        edge = next((e for e in graph.tracks[ta].portals
                     if e.to == tb and e.from_bar == i and e.to_bar == j), None)  # fmt: skip
        offset = edge.offset_ms if edge else 0.0
        pid = secrets.token_hex(4)
        cands = {}
        for name, (da, db, nudge) in CANDIDATES.items():
            ii, jj = i + da, j + db
            if not (1 <= ii < len(bta) - 1 and 1 <= jj < len(btb) - 1):
                continue
            early = seams.EARLY_MS
            pb = int(round((bta[ii] + early / 1000) * OUT_SR))
            a = int(round((btb[jj] + (early + offset + nudge) / 1000) * OUT_SR))
            clip, s = portal_join(ya, pb, yb, max(0, a), after, 0.0, 0, OUT_SR)
            cut = max(0, s - before)
            clip, s = clip[:, cut:], s - cut
            mono = clip.mean(0)
            cid = secrets.token_hex(6)
            full = wd / "full" / f"{cid}.wav"
            sf.write(full, _normalise(clip.T, OUT_SR), OUT_SR, subtype="PCM_16")
            subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", str(full), "-ac", "1", "-ar",
                            "16000", str(wd / "gemini" / f"{cid}.wav")], check=True)  # fmt: skip
            cands[name] = {
                "id": cid,
                "seam_s": round(s / OUT_SR, 3),
                "exit_bar": ii,
                "land_bar": jj,
                "nudge_ms": nudge,
                "metrics": seam_metrics(mono, OUT_SR, s / OUT_SR, _beats(mono, OUT_SR)),
            }
        portals.append(
            {
                "portal": pid,
                "owner_before": p["rating"],
                "source_clip": p["clip"],
                "source": f"{p['round']}/{p['variant']}",
                "offset_ms": offset,
                "reveal": rv,
                "candidates": cands,
                "metric_pick": metric_pick(cands),
            }
        )
        log(f"  rated {p['rating']}  {len(cands)} candidates  metric picks {metric_pick(cands)}")
    out = wd / "portals.json"
    out.write_text(json.dumps({"anchors": [a.id for a in anchors], "portals": portals},
                              ensure_ascii=False, indent=1), "utf-8")  # fmt: skip
    return out


PROMPT_R6 = """\
You are an experienced DJ helping the owner of a music player fix cross-song transitions
("portals"): the player jumps from one song into a different song. Below, the same portal is
rendered several ways: the seam moved by whole bars, or the landing nudged by a few milliseconds.
Each file is a short clip with one seam at the stated time. Open every file and listen to all of it,
most closely to the 5 seconds either side of the seam.

The owner's scale (it rates the pair at this spot, including what a small change would achieve):
{scale}

Example clips of OTHER portals that the owner rated, to show the scale:
{anchors}

Versions of ONE portal ({context}), in random order:
{cands}

Pick the version that makes the best transition, the one closest to a 5 as it sounds. Rank ALL the
versions from best to worst (no ties; the order above is random) and rate each one on the scale.
Reply with only JSON, no prose (keys are file names):
{{"best": "<file name>", "ranking": ["<best>", ..., "<worst>"], "ratings": {{"<file name>": 1-5}}}}
"""


def build_prompt(anchor_lines: list[str], context: str, cand_lines: list[str]) -> str:
    from saics.gemini_judge import SCALE_V2

    return PROMPT_R6.format(scale=SCALE_V2, anchors="\n".join(anchor_lines), context=context,
                            cands="\n".join(cand_lines))  # fmt: skip


def parse_pick(reply: str, ids: list[str]) -> dict:
    import re

    from saics.gemini_judge import GeminiError

    m = re.search(r"\{.*\}", reply, re.S)
    if not m:
        raise GeminiError("no JSON object in the reply")
    raw = json.loads(m.group(0))
    ranking = []
    for n in raw.get("ranking") or []:
        cid = Path(str(n)).stem
        if cid in ids and cid not in ranking:
            ranking.append(cid)
    best = Path(str(raw.get("best", ""))).stem
    if best not in ids:
        best = ranking[0] if ranking else ""
    if not best:
        raise GeminiError("no pick in the reply")
    ratings = {}
    for n, v in (raw.get("ratings") or {}).items():
        try:
            if Path(str(n)).stem in ids:
                ratings[Path(str(n)).stem] = float(v)
        except (TypeError, ValueError):
            pass
    return {"best": best, "ranking": ranking, "ratings": ratings}


def run_gemini(eval_dir: Path, folder: Path | None = None, workers: int = 3, seed: int = 6,
               timeout_s: int = 900) -> Path:  # fmt: skip
    from concurrent.futures import ThreadPoolExecutor, as_completed

    from saics.gemini_judge import GeminiError, ask, clip_context, load_rated

    eval_dir = Path(eval_dir)
    wd = work_dir(eval_dir)
    data = json.loads((wd / "portals.json").read_text("utf-8"))
    rated = {c.id: c for c in load_rated(eval_dir)}
    ctx = clip_context(eval_dir, folder)
    audio = eval_dir / "results" / "gemini" / "audio"
    anchor_lines = [
        f"- {(audio / f'{a}.wav').resolve()} (seam at {rated[a].seam_s:.1f} s; "
        f"{ctx.get(a, '')}) -> owner rated {rated[a].rating}"
        for a in data["anchors"]
    ]
    jobs = [(p, 0) for p in data["portals"]]
    jobs += [(p, 1) for p in data["portals"][:: max(1, len(data["portals"]) // REPEAT_PORTALS)]
             [:REPEAT_PORTALS]]  # fmt: skip
    out = wd / "gemini.jsonl"
    done = set()
    if out.exists():
        for line in out.read_text("utf-8").splitlines():
            r = json.loads(line)
            if r.get("ok"):
                done.add((r["portal"], r["try"]))
    todo = [(p, t) for p, t in jobs if (p["portal"], t) not in done]
    print(f"{len(jobs)} calls, {len(done)} done, {len(todo)} to run", flush=True)

    def one(p, t):
        ids = [c["id"] for c in p["candidates"].values()]
        random.Random(f"{seed}-{p['portal']}-{t}").shuffle(ids)
        seam = {c["id"]: c["seam_s"] for c in p["candidates"].values()}
        lines = [
            f"- {(wd / 'gemini' / f'{i}.wav').resolve()} (seam at {seam[i]:.1f} s)" for i in ids
        ]
        prompt = build_prompt(anchor_lines, ctx.get(p["source_clip"], "two songs"), lines)
        err = ""
        for _ in range(2):
            try:
                r = parse_pick(ask(prompt, [wd / "gemini", audio], timeout_s=timeout_s), ids)
                return {"portal": p["portal"], "try": t, "ok": True, **r}
            except (GeminiError, json.JSONDecodeError) as e:
                err = str(e)
        return {"portal": p["portal"], "try": t, "ok": False, "error": err}

    with ThreadPoolExecutor(max_workers=workers) as pool:
        futs = [pool.submit(one, p, t) for p, t in todo]
        for k, f in enumerate(as_completed(futs), 1):
            r = f.result()
            with out.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(r) + "\n")
            print(f"[{k}/{len(todo)}] {r['portal']} try {r['try']} "
                  f"{'ok' if r['ok'] else 'FAILED: ' + r['error'][:100]}", flush=True)  # fmt: skip
    return out


def gemini_picks(eval_dir: Path) -> dict:
    """portal -> {"pick": candidate from the first try, "again": from the second, if any}."""
    wd = work_dir(eval_dir)
    data = json.loads((wd / "portals.json").read_text("utf-8"))
    name_of = {c["id"]: n for p in data["portals"] for n, c in p["candidates"].items()}
    out: dict = {}
    for line in (wd / "gemini.jsonl").read_text("utf-8").splitlines():
        r = json.loads(line)
        if r.get("ok"):
            key = "pick" if r["try"] == 0 else "again"
            out.setdefault(r["portal"], {})[key] = name_of[r["best"]]
    return out


def build_round6(eval_dir: Path, seed: int = 6, log=print) -> dict:
    eval_dir = Path(eval_dir)
    wd = work_dir(eval_dir)
    out_dir = eval_dir / "round6"
    if (out_dir / "manifest.json").exists():
        raise FileExistsError(f"{out_dir} already built; move it aside to rebuild")
    out_dir.mkdir(parents=True, exist_ok=True)
    data = json.loads((wd / "portals.json").read_text("utf-8"))
    picks = gemini_picks(eval_dir)
    manifest = {"round": "6", "context_s": BEFORE_S, "clips": []}
    for p in data["portals"]:
        g = picks.get(p["portal"], {}).get("pick")
        roles: dict = {}
        for role, name in (("original", "original"), ("gemini", g), ("metric", p["metric_pick"])):
            if name:
                roles.setdefault(name, []).append(role)
        for name, rs in roles.items():
            c = p["candidates"][name]
            cid = secrets.token_hex(6)
            shutil.copyfile(wd / "full" / f"{c['id']}.wav", out_dir / f"{cid}.wav")
            manifest["clips"].append({
                "id": cid, "kind": "portal", "round": "6", "variant": "+".join(rs), "roles": rs,
                "candidate": name, "portal": p["portal"], "owner_before": p["owner_before"],
                "gemini_again": picks.get(p["portal"], {}).get("again"),
                "seam_s": c["seam_s"], "duration_s": BEFORE_S + AFTER_S, "metrics": c["metrics"],
                "reveal": {**p["reveal"], "text": p["reveal"].get("text", "")},
            })  # fmt: skip
    np.random.default_rng(seed).shuffle(manifest["clips"])
    (out_dir / "manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=1),
                                           "utf-8")  # fmt: skip
    log(f"{len(manifest['clips'])} clips for {len(data['portals'])} portals -> {out_dir}")
    return manifest


def report_round6(eval_dir: Path, rater: str = "owner") -> str:
    from statistics import mean

    from saics.evaluation import load_ratings

    eval_dir = Path(eval_dir)
    clips = json.loads((eval_dir / "round6" / "manifest.json").read_text("utf-8"))["clips"]
    man = {c["id"]: c for c in clips}
    got = {r["clip_id"]: r["rating"] for r in load_ratings(eval_dir / "results")
           if r["clip_id"] in man and r.get("rater", "owner") == rater}  # fmt: skip
    per: dict = {}
    for c in clips:
        if c["id"] in got:
            for role in c["roles"]:
                per.setdefault(c["portal"], {"before": c["owner_before"]})[role] = got[c["id"]]
    lines = [f"{sum(c in got for c in man)} of {len(man)} rated.", ""]
    for title, test in (("Near misses (rated 4 or 3 before)", lambda b: b in (3, 4)),
                        ("Controls (rated 5 before)", lambda b: b == 5)):  # fmt: skip
        ps = [v for v in per.values() if test(v["before"]) and "original" in v]
        lines += [
            f"### {title}: {len(ps)} portals",
            "",
            "| pick | mean | better / worse than the original |",
            "|---|---|---|",
        ]
        for role in ("original", "gemini", "metric"):
            vals = [v[role] for v in ps if role in v]
            if not vals:
                continue
            d = [v[role] - v["original"] for v in ps if role in v]
            bw = "" if role == "original" else f"{sum(x > 0 for x in d)} / {sum(x < 0 for x in d)}"
            lines.append(f"| {role} | {mean(vals):.2f} | {bw} |")
        both = [v for v in ps if "gemini" in v and "metric" in v]
        if both:
            gm = [v["gemini"] - v["metric"] for v in both]
            lines.append(f"\nGemini's pick vs the metric's: better on {sum(x > 0 for x in gm)}, "
                         f"worse on {sum(x < 0 for x in gm)} of {len(both)}.")  # fmt: skip
        lines.append("")
    same = [c for c in clips if c.get("gemini_again") and "gemini" in c["roles"]]
    if same:
        agree = sum(c["gemini_again"] == c["candidate"] for c in same)
        lines.append(f"Gemini picked the same version twice on {agree} of {len(same)} portals.")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m saics.round6")
    ap.add_argument("step", choices=["candidates", "gemini", "build"])
    ap.add_argument("folder", nargs="?", type=Path, default=None, help="music folder")
    ap.add_argument("--eval-dir", type=Path, default=Path("eval"))
    ap.add_argument("--workers", type=int, default=3)
    a = ap.parse_args(argv)
    if a.step in ("candidates", "gemini") and a.folder is None:
        ap.error(f"{a.step} needs the music folder")
    if a.step == "candidates":
        print(render_candidates(a.folder, a.eval_dir))
    elif a.step == "gemini":
        print(run_gemini(a.eval_dir, a.folder, a.workers))
    else:
        build_round6(a.eval_dir)
    return 0


if __name__ == "__main__":
    sys.exit(main())
