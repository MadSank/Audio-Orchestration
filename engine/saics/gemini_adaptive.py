"""Gemini round 2 for within-song jumps: nudge the landing until Gemini rates it 5.

Round 1 (`saics.gemini_jumps`) rated one jump per song once. Here every jump Gemini doesn't
rate 5 is tried again with its landing moved a little earlier and later (STEP ms; it stays on
its downbeat, rule 7). If one side rates better than where it was, that side goes one step
further (up to RINGS steps). Round 1's ratings are the starting points, so they cost no turns.

Gemini's 5s are the output: a list for the owner to cross-check by ear (`eval/round8`, the
rating page's format), not validated here and not wired into the player.

    python -m saics.gemini_adaptive start "<MusicFolder>"   # picks the jumps, seeds round 1
    python -m saics.gemini_adaptive run "<MusicFolder>"     # resumable, uses agy
    python -m saics.gemini_adaptive fives "<MusicFolder>"   # eval/round8 + fives.csv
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

from saics import gemini_jumps as G

STEP_MS = 40
RINGS = 2
ROUND_DIR = "round8"


def work_dir(eval_dir: Path) -> Path:
    return Path(eval_dir) / "results" / "gemini_adaptive"


def next_offsets(tries: list[dict]) -> list[int]:
    """The landing offsets (ms) to try next for one jump, given its tries so far."""
    if any(t.get("rating") is None for t in tries):
        return []  # wait until every try is rated
    got = {int(t["off_ms"]): float(t["rating"]) for t in tries}
    if not got:
        return [0]
    if max(got.values()) >= 5 or 0 not in got:
        return []
    ring1 = [-STEP_MS, STEP_MS]
    missing = [o for o in ring1 if o not in got]
    if missing:
        return missing
    out = []
    best_side = max(got[-STEP_MS], got[STEP_MS])
    for sign in (-1, 1):
        prev, k = got[0], 1
        while k <= RINGS and sign * k * STEP_MS in got:
            r = got[sign * k * STEP_MS]
            if r <= prev or (k == 1 and r < best_side):
                break  # this side got no better (or the other side did better)
            prev, k = r, k + 1
        else:
            if k <= RINGS and k > 1:
                out.append(sign * k * STEP_MS)
    return out


def seed(picks: list[dict], flags: list[dict]) -> list[dict]:
    """One entry per picked jump; round 1's rating of the same jump becomes its first try."""
    out = []
    for p in picks:
        f = G._norm(p["file"])
        r1 = next((g for g in flags if G._norm(g["file"]) == f
                   and abs(g["from_s"] - p["from_s"]) < G.SAME_S
                   and abs(g["to_s"] - p["to_s"]) < G.SAME_S), None)  # fmt: skip
        tries = [{"off_ms": 0, "rating": float(r1["gemini_rating"]), "clip": None}] if r1 else []
        out.append({**p, "tries": tries})
    return out


def fives(jumps: list[dict]) -> list[dict]:
    """Every (jump, landing) Gemini rated 5, the landing moved by its offset."""
    rows = []
    for j in jumps:
        for t in j["tries"]:
            if t.get("rating") is not None and float(t["rating"]) >= 5:
                rows.append({"file": j["file"], "from_s": j["from_s"],
                             "to_s": round(j["to_s"] + t["off_ms"] / 1000, 3),
                             "off_ms": t["off_ms"], "label": j.get("label", ""),
                             "score": j.get("score", 0),
                             "xfade_ms": j.get("xfade_ms", 30.0)})  # fmt: skip
    return rows


def _state_path(eval_dir: Path) -> Path:
    return work_dir(eval_dir) / "state.json"


def _load(eval_dir: Path) -> dict:
    return json.loads(_state_path(eval_dir).read_text("utf-8"))


def _save(eval_dir: Path, st: dict) -> None:
    p = _state_path(eval_dir)
    tmp = p.with_suffix(".tmp")
    tmp.write_text(json.dumps(st, ensure_ascii=False, indent=1), "utf-8")
    tmp.replace(p)


def start(folder: Path, eval_dir: Path, n: int = 1000, log=print) -> Path:
    """Pick each song's top unmarked jump (round 1's pick) and seed round 1's ratings."""
    folder = Path(folder)
    work_dir(eval_dir).mkdir(parents=True, exist_ok=True)
    if _state_path(eval_dir).exists():
        log(f"already started: {_state_path(eval_dir)}")
        return _state_path(eval_dir)
    bundles = [json.loads(p.read_text("utf-8"))
               for p in sorted((folder / ".saics" / "tracks").glob("*.json"))]  # fmt: skip
    picks = G.pick_jumps(bundles, G._feedback(folder), n)
    jumps = seed(picks, G._read_flags(folder / ".saics" / G.OUT_FILE))
    _save(eval_dir, {"step_ms": STEP_MS, "rings": RINGS, "jumps": jumps})
    log(f"{len(jumps)} jumps, {sum(1 for j in jumps if j['tries'])} seeded from round 1")
    return _state_path(eval_dir)


def _render_wave(folder: Path, eval_dir: Path, st: dict, log=print) -> list[str]:
    """Render every new try (16 kHz mono, as round 1); returns the clip ids waiting for a rating."""
    from saics.evaluation import _seam_clip
    from saics.io import decode

    audio = work_dir(eval_dir) / "audio"
    audio.mkdir(parents=True, exist_ok=True)
    by_file: dict[str, list[tuple[dict, int]]] = {}
    waiting = []
    for j in st["jumps"]:
        for t in j["tries"]:
            if t.get("rating") is None and t.get("clip"):
                waiting.append(t["clip"])
        for off in next_offsets(j["tries"]):
            by_file.setdefault(j["file"], []).append((j, off))
    for f, todo in by_file.items():
        try:
            y = decode(Path(folder) / f, sr=G.SR, mono=True)[None, :]
        except RuntimeError as e:
            log(f"  skip {f[:40]}: {e}")
            continue
        for j, off in todo:
            clip, seam_s = _seam_clip(y, G.SR, j["from_s"], j["to_s"] + off / 1000, j["xfade_ms"])
            cid = "a" + "".join(random.choices("0123456789abcdef", k=11))
            peak = float(np.max(np.abs(clip))) or 1.0
            sf.write(audio / f"{cid}.wav", clip[0] / max(peak, 1.0), G.SR, subtype="PCM_16")
            j["tries"].append({"off_ms": off, "rating": None, "clip": cid,
                               "seam_s": round(float(seam_s), 3)})  # fmt: skip
            waiting.append(cid)
    _save(eval_dir, st)
    return waiting


def _rate_batches(batches: list, one, workers: int, keep, log=print) -> tuple[int, bool]:
    """Send every batch through `one`; `keep` each good result as it lands. Out of quota or
    credits, cancel what hasn't started and stop. Returns (failed batches, stopped early)."""
    lock = threading.Lock()
    failed, stopped = 0, False
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futs = [pool.submit(one, b) for b in batches]
        for i, fut in enumerate(as_completed(futs), 1):
            if fut.cancelled():
                continue
            res = fut.result()
            with lock:
                if "error" in res:
                    failed += 1
                    log(f"  [{i}/{len(batches)}] FAILED: {res['error'][:120]}", flush=True)
                    low = res["error"].lower()
                    if "credits" in low or "exhausted" in low:
                        stopped = True
                        for f2 in futs:
                            f2.cancel()
                    continue
                keep(res)
                log(f"  [{i}/{len(batches)}] ok", flush=True)
    return failed, stopped


def run(folder: Path, eval_dir: Path, workers: int = 3, max_waves: int = 4,
        timeout_s: int = 900) -> dict:  # fmt: skip
    """Rate, nudge and rate again, wave by wave, until nothing is left to try. Resumable."""
    from saics import gemini_judge as gj

    eval_dir = Path(eval_dir)
    out = work_dir(eval_dir)
    anc = G.anchors(eval_dir)
    anc_audio = gj.prepare_audio(anc, eval_dir / "results" / "gemini" / "audio")
    dirs = [out / "audio", eval_dir / "results" / "gemini" / "audio"]
    st = _load(eval_dir)
    for wave in range(max_waves):
        waiting = _render_wave(folder, eval_dir, st)
        if not waiting:
            break
        seam = {t["clip"]: t["seam_s"] for j in st["jumps"] for t in j["tries"] if t.get("clip")}
        batches = G.plan(waiting, seed=wave)
        print(f"wave {wave + 1}: {len(waiting)} clips in {len(batches)} batches", flush=True)

        def one(b: dict, seam: dict = seam) -> dict:
            prompt = gj.build_prompt(
                "jump",
                [(anc_audio[a.id], a.seam_s, a.rating) for a in anc],
                [(out / "audio" / f"{c}.wav", seam[c]) for c in b["clips"]],
            )
            try:
                return gj.parse_reply(gj.ask(prompt, dirs, timeout_s=timeout_s), b["clips"])
            except (gj.GeminiError, json.JSONDecodeError) as e:
                return {"error": str(e)}

        def keep(res: dict) -> None:
            for j in st["jumps"]:
                for t in j["tries"]:
                    v = res["clips"].get(t.get("clip"))
                    if v and v.get("rating") is not None:
                        t["rating"] = float(v["rating"])
                        t["fix"] = v.get("fix", "")
            _save(eval_dir, st)

        failed, stopped = _rate_batches(batches, one, workers, keep)
        if stopped:
            print("out of Gemini quota; stopping (run again later to resume)", flush=True)
            break
        if failed == len(batches):
            print("every batch failed; stopping (run again later to resume)", flush=True)
            break
    n5 = len(fives(st["jumps"]))
    print(f"{n5} fives so far", flush=True)
    return {"fives": n5}


def _key(song: str, from_s: float, to_s: float) -> tuple:
    return (song, round(float(from_s), 2), round(float(to_s), 2))


def _split_existing(old_clips: list[dict], rows: list[dict]) -> tuple[list[dict], list[dict]]:
    """Round 8 clips already on disk stay as they are (same id, so the owner's ratings stay
    attached), even if a jump is no longer a five; only fives without a clip are new."""
    have = {_key(c["song"], c["reveal"]["from_s"], c["reveal"]["to_s"]) for c in old_clips}
    return list(old_clips), [r for r in rows if _key(r["file"], r["from_s"], r["to_s"]) not in have]


def write_fives(folder: Path, eval_dir: Path, log=print) -> Path:
    """`fives.csv` and an owner round (`eval/round8`, rating-page format) of every Gemini 5."""
    import secrets

    from saics.evaluation import OUT_SR, ROUND2_CTX_S, _mmss, _normalise

    folder, eval_dir = Path(folder), Path(eval_dir)
    rows = fives(_load(eval_dir)["jumps"])
    csv_p = work_dir(eval_dir) / "fives.csv"
    with csv_p.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=["file", "from_s", "to_s", "off_ms", "label", "score",
                                          "xfade_ms"])  # fmt: skip
        w.writeheader()
        w.writerows(rows)
    out = eval_dir / ROUND_DIR
    out.mkdir(parents=True, exist_ok=True)
    man_p = out / "manifest.json"
    old = json.loads(man_p.read_text("utf-8"))["clips"] if man_p.exists() else []
    kept, new = _split_existing(old, rows)
    man = {"round": "8", "context_s": ROUND2_CTX_S, "clips": list(kept)}
    for r in new:
        clip, seam_s = G._render_seam(folder, r["file"], r["from_s"], r["to_s"], r["xfade_ms"])
        cid = secrets.token_hex(6)
        sf.write(out / f"{cid}.wav", _normalise(np.asarray(clip).T, OUT_SR), OUT_SR,
                 subtype="PCM_16")  # fmt: skip
        t0, t1 = r["from_s"], r["to_s"]
        nudge = f", landing {r['off_ms']:+d} ms" if r["off_ms"] else ""
        man["clips"].append({
            "id": cid, "kind": "jump", "round": "8", "song": r["file"], "variant": "current",
            "seam_s": round(float(seam_s), 3),
            "duration_s": round(np.asarray(clip).shape[1] / OUT_SR, 3),
            "score": float(r.get("score") or 0),
            "reveal": {"label": r.get("label", ""), "from_s": round(t0, 2), "to_s": round(t1, 3),
                       "off_ms": r["off_ms"],
                       "text": f"{r.get('label', '')}  ({_mmss(t0)} → {_mmss(t1)} in the song, "
                               f"{t1 - t0:+.0f} s{nudge})"},
        })  # fmt: skip
    (out / "manifest.json").write_text(json.dumps(man, ensure_ascii=False, indent=1), "utf-8")
    log(f"{len(rows)} fives: {csv_p}; {out}: {len(kept)} kept, {len(new)} new")
    return csv_p


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m saics.gemini_adaptive")
    ap.add_argument("step", choices=["start", "run", "fives"])
    ap.add_argument("folder", type=Path)
    ap.add_argument("--eval-dir", type=Path, default=Path("eval"))
    ap.add_argument("--n", type=int, default=1000)
    ap.add_argument("--workers", type=int, default=3)
    ap.add_argument("--waves", type=int, default=4)
    a = ap.parse_args(argv)
    if a.step == "start":
        start(a.folder, a.eval_dir, a.n)
    elif a.step == "run":
        run(a.folder, a.eval_dir, a.workers, a.waves)
    else:
        write_fives(a.folder, a.eval_dir)
    return 0


if __name__ == "__main__":
    sys.exit(main())
