"""Gemini screens the library's within-song jumps (the loop jumps the player uses).

Gemini matched the owner best on in-song jumps (round 4: 87% of 5s ranked above the <=2s,
`eval/gemini_judge_report.md`), so it rates them with the prompt and examples that scored that.
Per song, the jump the player would use first (the top-scored one the owner hasn't marked) is
rendered as round 4 did (15 s each side of the seam, the jump's own crossfade) at 16 kHz mono for
Gemini. Its verdicts go to `<MusicFolder>/.saics/gemini_jump_flags.csv`, with a source column; the
owner's `jump_feedback.csv` is never touched, so nothing changes in the player yet.

    python -m saics.gemini_jumps render "<MusicFolder>" --n 300   # eval/results/gemini_jumps/
    python -m saics.gemini_jumps run "<MusicFolder>"              # resumable, uses agy
    python -m saics.gemini_jumps flags "<MusicFolder>"            # writes the flags CSV
    python -m saics.gemini_jumps check "<MusicFolder>"            # owner check round (eval/round7)
    python -m saics.gemini_jumps agreement "<MusicFolder>"        # Gemini vs the owner's verdicts
"""

from __future__ import annotations

import argparse
import csv
import json
import random
import sys
import threading
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import numpy as np
import soundfile as sf

from saics import gemini_judge as gj

SR = 16000
CTX_S = 15.0
SAME_S = 0.3  # a feedback row this close to a jump's times is the same jump
BATCH = 6
OUT_FILE = "gemini_jump_flags.csv"
CHECK_ROUND_DIR = "round7"  # the owner's check round: Gemini-bad and -good jumps, blind
COLUMNS = ("source", "verdict", "gemini_rating", "file", "from_s", "to_s", "label", "score", "fix",
           "issues")  # fmt: skip


def work_dir(eval_dir: Path, batch: int = 1) -> Path:
    """Each batch of songs has its own folder: a batch is planned once, over all its clips."""
    return Path(eval_dir) / "results" / ("gemini_jumps" if batch == 1 else f"gemini_jumps_{batch}")


def _clips(out: Path) -> list[dict]:
    p = out / "manifest.json"
    return json.loads(p.read_text("utf-8"))["clips"] if p.exists() else []


def _feedback(folder: Path) -> dict[str, list[tuple[float, float]]]:
    p = Path(folder) / ".saics" / "jump_feedback.csv"
    out: dict = {}
    if p.exists():
        with p.open(encoding="utf-8-sig") as f:
            for r in csv.reader(line for line in f if not line.startswith("#")):
                if len(r) >= 4:
                    try:
                        out.setdefault(r[1], []).append((float(r[2]), float(r[3])))
                    except ValueError:
                        continue
    return out


def pick_jumps(bundles: list[dict], marked: dict, n: int, seed: int = 7) -> list[dict]:
    """One jump per song from `n` songs chosen at random: its top-scored jump nobody marked."""
    rows = []
    for b in bundles:
        beats = np.asarray(b.get("beats") or [], float)
        f = b["track"]["file"]
        best = None
        for j in sorted(b.get("jumps") or [], key=lambda j: -j["score"]):
            if max(j["from_beat"], j["to_beat"]) >= len(beats):
                continue
            t0, t1 = float(beats[j["from_beat"]]), float(beats[j["to_beat"]])
            if any(abs(t0 - a) < SAME_S and abs(t1 - c) < SAME_S for a, c in marked.get(f, [])):
                continue
            best = {"file": f, "from_s": round(t0, 3), "to_s": round(t1, 3), "label": j["label"],
                    "score": j["score"], "xfade_ms": j.get("xfade_ms", 30.0)}  # fmt: skip
            break
        if best:
            rows.append(best)
    rows.sort(key=lambda r: r["file"])
    random.Random(seed).shuffle(rows)
    return rows[:n]


def render(folder: Path, eval_dir: Path, n: int = 300, seed: int = 7, log=print,
           batch: int = 1) -> Path:  # fmt: skip
    """Render the picked jumps; resumable (clips already in the manifest are kept). A later
    `batch` takes only songs no earlier one had."""
    from saics.evaluation import _seam_clip
    from saics.io import decode

    folder = Path(folder)
    out, seed = work_dir(eval_dir, batch), seed + batch - 1
    rated = {c["file"] for b in range(1, batch) for c in _clips(work_dir(eval_dir, b))}
    (out / "audio").mkdir(parents=True, exist_ok=True)
    man_p = out / "manifest.json"
    man = json.loads(man_p.read_text("utf-8")) if man_p.exists() else {"clips": []}
    have = {(c["file"], c["from_s"], c["to_s"]) for c in man["clips"]}
    bundles = [json.loads(p.read_text("utf-8"))
               for p in sorted((folder / ".saics" / "tracks").glob("*.json"))]  # fmt: skip
    bundles = [b for b in bundles if b["track"]["file"] not in rated]
    picks = pick_jumps(bundles, _feedback(folder), n, seed)
    for i, r in enumerate(picks, 1):
        if (r["file"], r["from_s"], r["to_s"]) in have:
            continue
        try:
            y = decode(folder / r["file"], sr=SR, mono=True)[None, :]
        except RuntimeError as e:
            log(f"  skip {r['file'][:40]}: {e}")
            continue
        clip, seam_s = _seam_clip(y, SR, r["from_s"], r["to_s"], r["xfade_ms"])
        cid = f"j{i:03d}" + "".join(random.Random(f"{seed}-{i}").choices("0123456789abcdef", k=8))
        peak = float(np.max(np.abs(clip))) or 1.0
        sf.write(out / "audio" / f"{cid}.wav", (clip[0] / max(peak, 1.0)), SR, subtype="PCM_16")
        man["clips"].append({**r, "id": cid, "seam_s": round(float(seam_s), 3),
                             "duration_s": round(clip.shape[1] / SR, 3)})  # fmt: skip
        if i % 25 == 0:
            log(f"  {i}/{len(picks)} rendered")
            man_p.write_text(json.dumps(man, ensure_ascii=False, indent=1), "utf-8")
    man_p.write_text(json.dumps(man, ensure_ascii=False, indent=1), "utf-8")
    log(f"{len(man['clips'])} jump clips in {out}")
    return man_p


def anchors(eval_dir: Path, seed: int = 7) -> list[gj.Clip]:
    """Owner-rated in-song jump clips: one rated 5, one 3 or 4 (if any), one 2 or less."""
    pool = [c for c in gj.load_rated(Path(eval_dir)) if c.kind == "jump"]
    rng = random.Random(seed)
    out = []
    for want in ((5,), (4, 3), (2, 1)):
        cands = sorted((c for c in pool if c.rating in want), key=lambda c: c.id)
        if cands:
            out.append(rng.choice(cands))
    return out


def plan(clip_ids: list[str], seed: int = 7, size: int = BATCH) -> list[dict]:
    ids = sorted(clip_ids)
    random.Random(seed).shuffle(ids)
    k = max(1, round(len(ids) / size))
    return [{"batch_id": f"jump-b{b:03d}", "clips": ids[b::k]} for b in range(k)]


def run(eval_dir: Path, workers: int = 3, limit: int | None = None, seed: int = 7,
        timeout_s: int = 900, batch: int = 1) -> Path:  # fmt: skip
    eval_dir = Path(eval_dir)
    out = work_dir(eval_dir, batch)
    man = json.loads((out / "manifest.json").read_text("utf-8"))
    by_id = {c["id"]: c for c in man["clips"]}
    anc = anchors(eval_dir, seed)
    anc_audio = gj.prepare_audio(anc, eval_dir / "results" / "gemini" / "audio")
    batches = plan(list(by_id), seed + batch - 1)
    runs = out / "runs.jsonl"
    done = set()
    if runs.exists():
        done = {json.loads(x)["batch_id"] for x in runs.read_text("utf-8").splitlines()
                if json.loads(x).get("ok")}  # fmt: skip
    todo = [b for b in batches if b["batch_id"] not in done][:limit]
    print(f"{len(by_id)} jumps, {len(batches)} batches, {len(done)} done, {len(todo)} to run",
          f"(examples rated {[a.rating for a in anc]})", flush=True)  # fmt: skip
    dirs = [out / "audio", eval_dir / "results" / "gemini" / "audio"]
    lock = threading.Lock()

    def one(b: dict) -> dict:
        prompt = gj.build_prompt(
            "jump",
            [(anc_audio[a.id], a.seam_s, a.rating) for a in anc],
            [(out / "audio" / f"{c}.wav", by_id[c]["seam_s"]) for c in b["clips"]],
        )
        last = ""
        for attempt in range(2):
            try:
                parsed = gj.parse_reply(gj.ask(prompt, dirs, timeout_s=timeout_s), b["clips"])
                if len(parsed["clips"]) < len(b["clips"]) // 2 + 1:
                    raise gj.GeminiError(f"only {len(parsed['clips'])} of {len(b['clips'])}")
                return {**b, "ok": True, "attempt": attempt, **parsed}
            except (gj.GeminiError, json.JSONDecodeError) as e:
                last = str(e)
                if "credits" in last.lower() or "exhausted" in last.lower():
                    break
        return {**b, "ok": False, "error": last}

    with ThreadPoolExecutor(max_workers=workers) as pool:
        futs = [pool.submit(one, b) for b in todo]
        for i, f in enumerate(as_completed(futs), 1):
            row = f.result()
            with lock, runs.open("a", encoding="utf-8") as fh:
                fh.write(json.dumps(row, ensure_ascii=False) + "\n")
            status = "ok" if row["ok"] else "FAILED: " + row["error"][:120]
            print(f"[{i}/{len(todo)}] {row['batch_id']} {status}", flush=True)
    return runs


def verdict(rating: float) -> str:
    return "bad" if rating <= 2 else ("near" if rating < 4.5 else "good")


def flags(folder: Path, eval_dir: Path) -> Path:
    """Latest Gemini rating per jump, every batch -> `.saics/gemini_jump_flags.csv`, worst first."""
    outs = [work_dir(eval_dir)]
    while (more := work_dir(eval_dir, len(outs) + 1)).exists():
        outs.append(more)
    man = {c["id"]: c for out in outs for c in _clips(out)}
    got: dict = {}
    logs = [out / "runs.jsonl" for out in outs if (out / "runs.jsonl").exists()]
    for line in (x for p in logs for x in p.read_text("utf-8").splitlines()):
        row = json.loads(line)
        for cid, v in (row.get("clips") or {}).items() if row.get("ok") else ():
            got[cid] = v
    rows = []
    for cid, v in got.items():
        c = man.get(cid)
        if not c:
            continue
        iss = "; ".join(f"{i['category']}@{i['t']}s sev{i['severity']}" for i in v["issues"]
                        if (i.get("severity") or 0) >= 2)  # fmt: skip
        rows.append({"source": "gemini", "verdict": verdict(v["rating"]),
                     "gemini_rating": v["rating"], "file": c["file"], "from_s": c["from_s"],
                     "to_s": c["to_s"], "label": c["label"], "score": c["score"],
                     "fix": v.get("fix", ""), "issues": iss})  # fmt: skip
    rows.sort(key=lambda r: (r["gemini_rating"], r["file"]))
    p = Path(folder) / ".saics" / OUT_FILE
    with p.open("w", encoding="utf-8", newline="") as f:
        f.write("# Gemini's ratings of within-song jumps (saics.gemini_jumps). A listening list; "
                "the owner's verdicts stay in jump_feedback.csv\n")  # fmt: skip
        w = csv.DictWriter(f, fieldnames=COLUMNS)
        w.writeheader()
        w.writerows(rows)
    return p


def _norm(f: str) -> str:
    return f.replace("\\", "/")


def _read_flags(flags_csv: Path) -> list[dict]:
    p = Path(flags_csv)
    if not p.exists():
        return []
    with p.open(encoding="utf-8-sig") as f:
        rows = list(csv.DictReader(line for line in f if not line.startswith("#")))
    out = []
    for r in rows:
        try:
            times = float(r["from_s"]), float(r["to_s"]), float(r["gemini_rating"])
            out.append({**r, "file": _norm(r["file"]), "from_s": times[0], "to_s": times[1],
                        "gemini_rating": times[2]})  # fmt: skip
        except (KeyError, TypeError, ValueError):
            continue
    return out


def _read_owner(feedback_csv: Path) -> list[tuple[str, str, float, float]]:
    p = Path(feedback_csv)
    out = []
    if p.exists():
        with p.open(encoding="utf-8-sig") as f:
            for r in csv.reader(line for line in f if not line.startswith("#")):
                if len(r) >= 4 and r[0] in ("keep", "ban"):
                    try:
                        out.append((r[0], _norm(r[1]), float(r[2]), float(r[3])))
                    except ValueError:
                        continue
    return out


def agreement(flags_csv: Path, feedback_csv: Path, tol_s: float = SAME_S) -> dict:
    """Gemini's bad/good verdicts against the owner's keep/ban on the same jumps (file equal,
    both times within `tol_s`). `near` verdicts are not counted."""
    owner = _read_owner(feedback_csv)
    res = {"n_overlap": 0, "bad_and_ban": 0, "bad_and_keep": 0, "good_and_keep": 0,
           "good_and_ban": 0}  # fmt: skip
    for g in _read_flags(flags_csv):
        if g.get("verdict") not in ("bad", "good"):
            continue
        f0, t0, t1 = g["file"], g["from_s"], g["to_s"]
        same = [a for a, f, a0, a1 in owner
                if f == f0 and abs(a0 - t0) <= tol_s and abs(a1 - t1) <= tol_s]  # fmt: skip
        hit = same[0] if same else None
        if hit:
            res["n_overlap"] += 1
            res[f"{g['verdict']}_and_{hit}"] += 1
    return res


def gate(r: dict, min_overlap: int = 10) -> bool:
    """Wire Gemini in only if its "bad" lines up with owner bans at least twice as often as with
    owner keeps, over enough overlapping jumps."""
    return r["n_overlap"] >= min_overlap and r["bad_and_ban"] >= 2 * r["bad_and_keep"]


def _render_seam(folder: Path, file: str, from_s: float, to_s: float, xfade_ms: float):
    from saics.evaluation import OUT_SR, _seam_clip
    from saics.io import decode

    y = decode(Path(folder) / file, sr=OUT_SR, mono=False)
    y = np.stack([y, y]) if y.ndim == 1 else y
    return _seam_clip(y, OUT_SR, from_s, to_s, xfade_ms)


def build_check(folder: Path, eval_dir: Path, n_bad: int = 12, n_good: int = 6, seed: int = 8,
                render=_render_seam, log=print) -> dict:  # fmt: skip
    """A blind owner round of Gemini-rated jumps the owner hasn't marked: `n_bad` "bad" ones
    (worst-rated first) and `n_good` "good" ones (seeded random), in round-4 manifest format
    with variant `current`, so the rating page shows them and `saics eval feedback` turns the
    ratings into keep/ban rows. Nothing Gemini said goes into the manifest."""
    import secrets

    from saics.evaluation import OUT_SR, ROUND2_CTX_S, _mmss, _normalise

    folder, eval_dir = Path(folder), Path(eval_dir)
    marked = {_norm(f): v for f, v in _feedback(folder).items()}
    xf = {}
    wm = work_dir(eval_dir) / "manifest.json"
    if wm.exists():
        xf = {(_norm(c["file"]), c["from_s"], c["to_s"]): c.get("xfade_ms", 30.0)
              for c in json.loads(wm.read_text("utf-8"))["clips"]}  # fmt: skip
    flags = [g for g in _read_flags(folder / ".saics" / OUT_FILE)
             if not any(abs(g["from_s"] - a) < SAME_S and abs(g["to_s"] - b) < SAME_S
                        for a, b in marked.get(g["file"], []))]  # fmt: skip
    rng = random.Random(seed)
    bad = sorted((g for g in flags if g["verdict"] == "bad"), key=lambda g: g["file"])
    rng.shuffle(bad)
    bad.sort(key=lambda g: g["gemini_rating"])  # stable: worst first, shuffled within a rating
    good = sorted((g for g in flags if g["verdict"] == "good"), key=lambda g: g["file"])
    rng.shuffle(good)
    picked = bad[:n_bad] + good[:n_good]
    rng.shuffle(picked)
    out = eval_dir / CHECK_ROUND_DIR
    out.mkdir(parents=True, exist_ok=True)
    man = {"round": "7", "context_s": ROUND2_CTX_S, "clips": []}
    for g in picked:
        clip, seam_s = render(folder, g["file"], g["from_s"], g["to_s"],
                              xf.get((g["file"], g["from_s"], g["to_s"]), 30.0))  # fmt: skip
        cid = secrets.token_hex(6)
        sf.write(out / f"{cid}.wav", _normalise(np.asarray(clip).T, OUT_SR), OUT_SR,
                 subtype="PCM_16")  # fmt: skip
        t0, t1 = g["from_s"], g["to_s"]
        man["clips"].append({
            "id": cid, "kind": "jump", "round": "7", "song": g["file"], "variant": "current",
            "seam_s": round(float(seam_s), 3),
            "duration_s": round(np.asarray(clip).shape[1] / OUT_SR, 3),
            "score": float(g.get("score") or 0),
            "reveal": {"label": g.get("label", ""), "from_s": round(t0, 2), "to_s": round(t1, 2),
                       "text": f"{g.get('label', '')}  ({_mmss(t0)} → {_mmss(t1)} in the song, "
                               f"{t1 - t0:+.0f} s)"},
        })  # fmt: skip
    (out / "manifest.json").write_text(json.dumps(man, ensure_ascii=False, indent=1), "utf-8")
    log(f"{len(man['clips'])} check clips in {out}")
    return man


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m saics.gemini_jumps")
    ap.add_argument("step", choices=["render", "run", "flags", "check", "agreement"])
    ap.add_argument("folder", type=Path)
    ap.add_argument("--eval-dir", type=Path, default=Path("eval"))
    ap.add_argument("--n", type=int, default=300)
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--limit", type=int, default=None)
    ap.add_argument("--batch", type=int, default=1, help="2, 3...: songs no earlier batch had")
    a = ap.parse_args(argv)
    if a.step == "render":
        render(a.folder, a.eval_dir, a.n, batch=a.batch)
    elif a.step == "run":
        run(a.eval_dir, a.workers, a.limit, batch=a.batch)
    elif a.step == "check":
        build_check(a.folder, a.eval_dir)
    elif a.step == "agreement":
        r = agreement(a.folder / ".saics" / OUT_FILE, a.folder / ".saics" / "jump_feedback.csv")
        print(r)
        ok = "gate passed: Gemini-bad agrees with the owner's bans"
        no = "gate failed: too little overlap, or Gemini-bad hits owner keeps too often"
        print(ok if gate(r) else no)
    else:
        print(flags(a.folder, a.eval_dir))
    return 0


if __name__ == "__main__":
    sys.exit(main())
