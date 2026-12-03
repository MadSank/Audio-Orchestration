"""Round 5: level matching at portals, plus a blind spot check of the Gemini judge.

Portals whose level steps at the seam (from `.saics/suspect_portals.csv`, `saics.portal_check`)
are heard three ways: no trim (the player today), half the step with a slow glide back, and the
full step with a slow glide back (round 3c's amount; it glided over 4 bars). Clips are rendered as
the player joins a portal (seam `seams.EARLY_MS` early, landing nudge applied), 10 s before the
seam and 25 s after so the glide is audible. The decision rule is in `eval/round5_plan.md`.

Mixed in, blind: copies of clips the owner rated before, picked where Gemini agreed or disagreed
with the owner (`eval/results/gemini/runs.jsonl`), under new ids. After rating one, the reveal
shows Gemini's rating and the owner's earlier one.
"""

from __future__ import annotations

import csv
import html
import json
import secrets
import shutil
from collections import Counter
from pathlib import Path
from statistics import mean, median

import numpy as np
import soundfile as sf

from saics import seams

ROUND5_VARIANTS = ("none", "half_slow", "full_slow")
ROUND5_PORTALS = 20
ROUND5_BEFORE_S = 10.0
ROUND5_AFTER_S = 25.0
ROUND5_GLIDE_BARS = 8
ROUND5_STEP_DB = (1.5, 6.0)  # portals whose seam steps this much (|dB|) ...
ROUND5_PHASE_MAX_MS = 100.0  # ... and whose beats stay in line, so level is the only suspect
ROUND5_PER_SONG = 2
ROUND5_PER_PAIR = 6
GEMINI_CHECK = {"gemini_higher": 4, "gemini_lower": 4, "agree": 4}


def variant_trim(variant: str, level_out: float, level_in: float) -> float:
    """dB on the incoming song at the landing for this variant (0 inside the 0.5 dB deadband)."""
    d = float(level_out) - float(level_in)
    if variant == "none" or abs(d) < seams.TRIM_DEADBAND_DB:
        return 0.0
    if variant == "half_slow":
        return float(np.clip(d / 2, -3.0, 3.0))
    if variant == "full_slow":
        return float(np.clip(d, -seams.TRIM_MAX_DB, seams.TRIM_MAX_DB))
    raise ValueError(variant)


def pick_portals(
    rows: list[dict], seed: int = 5, n: int = ROUND5_PORTALS, louder_in=None
) -> list[dict]:
    """Suspect-list rows with a level step but beats in line: at most 2 per song and 6 per pair
    kind, half with the incoming song louder. The seam metric's step is unsigned, so
    `louder_in(row)` says whether the incoming song is louder (None: can't tell, skip it)."""
    lo, hi = ROUND5_STEP_DB
    cands = [
        r for r in rows
        if lo <= abs(float(r["loudness_step_db"])) <= hi
        and abs(float(r["beat_phase_ms"])) < ROUND5_PHASE_MAX_MS
        and r.get("owner") != "ban"
    ]  # fmt: skip
    rng = np.random.default_rng(seed)
    order = [cands[i] for i in rng.permutation(len(cands))]
    songs: Counter = Counter()
    pairs: Counter = Counter()
    louder = quieter = 0
    out = []
    for r in order:
        if len(out) >= n:
            break
        s = louder_in(r) if louder_in else None
        if s is None:
            continue
        up = bool(s)
        if (up and louder >= n // 2) or (not up and quieter >= n - n // 2):
            continue
        if songs[r["from file"]] >= ROUND5_PER_SONG or songs[r["to file"]] >= ROUND5_PER_SONG:
            continue
        if pairs[r["pair"]] >= ROUND5_PER_PAIR:
            continue
        out.append(r)
        songs[r["from file"]] += 1
        songs[r["to file"]] += 1
        pairs[r["pair"]] += 1
        louder += up
        quieter += not up
    return out


def read_suspects(folder: Path) -> list[dict]:
    p = Path(folder) / ".saics" / "suspect_portals.csv"
    if not p.exists():
        raise FileNotFoundError(f"{p}: run `python -m saics.portal_check` first")
    with p.open(encoding="utf-8") as f:
        return list(csv.DictReader(line for line in f if not line.startswith("#")))


def pick_gemini_checks(eval_dir: Path, seed: int = 5) -> list[dict]:
    """Owner-rated portal clips where Gemini's median was 2+ above, 2+ below, or equal."""
    from saics.gemini_judge import collect, load_rated

    runs = eval_dir / "results" / "gemini" / "runs.jsonl"
    plan = eval_dir / "results" / "gemini" / "plan.json"
    if not runs.exists() or not plan.exists():
        return []
    anchors = {a for b in json.loads(plan.read_text(encoding="utf-8")) for a in b["anchors"]}
    per = collect(runs)
    clips = {c.id: c for c in load_rated(eval_dir)}
    groups: dict = {k: [] for k in GEMINI_CHECK}
    for cid, p in sorted(per.items()):
        c = clips.get(cid)
        if not c or c.kind != "portal" or cid in anchors or not p["abs"]:
            continue
        g = median(p["abs"])
        d = g - c.rating
        key = (
            "gemini_higher" if d >= 2 else "gemini_lower" if d <= -2 else "agree" if d == 0 else ""
        )
        if key:
            groups[key].append((c, p, g))
    rng = np.random.default_rng(seed)
    out = []
    for key, n in GEMINI_CHECK.items():
        g = groups[key]
        if key == "agree":  # both ends of the scale, not only 5s
            low = [x for x in g if x[0].rating <= 3]
            high = [x for x in g if x[0].rating >= 4]
            chosen = [low[int(i)] for i in rng.permutation(len(low))[: n // 2]]
            chosen += [high[int(i)] for i in rng.permutation(len(high))[: n - len(chosen)]]
        else:
            chosen = [g[int(i)] for i in rng.permutation(len(g))[:n]]
        for c, p, med in chosen:
            issues = sorted(p["issues"], key=lambda x: -(x.get("severity") or 0))
            out.append({"group": key, "clip": c, "gemini": med, "tries": p["abs"],
                        "issue": issues[0] if issues else None})  # fmt: skip
    return out


def _gemini_reveal(chk: dict) -> str:
    c = chk["clip"]
    tries = ", ".join(f"{t:g}" for t in chk["tries"])
    text = (f"Gemini check: Gemini rated it {chk['gemini']:g} (its tries: {tries}); "
            f"you rated it {c.rating} in round {c.round[5:]}")  # fmt: skip
    if chk["issue"]:
        i = chk["issue"]
        t = f" at {i['t']:.1f} s" if i.get("t") is not None else ""
        text += f". Gemini heard: {i['category']}{t}, {i.get('detail', '')}"
    return html.escape(text)


def build_round5(folder: Path, eval_dir: Path, seed: int = 5, log=print) -> dict:
    from saics.evaluation import (
        OUT_SR,
        _beats,
        _bundle_for,
        _load_gained,
        _mmss,
        _normalise,
        _song_title,
        seam_metrics,
    )
    from saics.portals import read_graph
    from saics.render import portal_join

    folder, eval_dir = Path(folder), Path(eval_dir)
    out_dir = eval_dir / "round5"
    if (out_dir / "manifest.json").exists():
        raise FileExistsError(f"{out_dir} already built; move it aside to rebuild")
    out_dir.mkdir(parents=True, exist_ok=True)
    graph = read_graph(folder)
    by_file = {t.file: tid for tid, t in graph.tracks.items()}
    levels: dict = {}

    def bar_levels(tid):  # (bar times, level_out, level_in) without decoding the song
        if tid not in levels:
            b = _bundle_for(folder, graph.tracks[tid].file)
            sd = np.load(folder / ".saics" / "seams" / f"{tid}.npz")
            bt = np.asarray(b.beats, float)[np.asarray(b.downbeats, int)]
            lo, li = np.asarray(sd["level_out"], float), np.asarray(sd["level_in"], float)
            levels[tid] = (bt, lo, li)
        return levels[tid]

    def louder_in(r):
        if r["from file"] not in by_file or r["to file"] not in by_file:
            return None
        bta, loa, _ = bar_levels(by_file[r["from file"]])
        btb, _, lib = bar_levels(by_file[r["to file"]])
        i = min(int(np.argmin(np.abs(bta - float(r["from_s"])))), len(loa) - 1)
        j = min(int(np.argmin(np.abs(btb - float(r["to_s"])))), len(lib) - 1)
        return bool(lib[j] > loa[i])

    picks = pick_portals(read_suspects(folder), seed, louder_in=louder_in)
    manifest = {"round": "5", "context_s": ROUND5_BEFORE_S, "clips": []}
    cache: dict = {}

    def load(tid):
        if tid not in cache:
            if len(cache) >= 6:
                cache.pop(next(iter(cache)))
            y, bt = _load_gained(folder, graph, tid)
            sd = np.load(folder / ".saics" / "seams" / f"{tid}.npz")
            cache[tid] = (
                y,
                bt,
                np.asarray(sd["level_out"], float),
                np.asarray(sd["level_in"], float),
            )
        return cache[tid]

    after, before = int(ROUND5_AFTER_S * OUT_SR), int(ROUND5_BEFORE_S * OUT_SR)
    for r in picks:
        ta, tb = by_file[r["from file"]], by_file[r["to file"]]
        ya, bta, loa, _ = load(ta)
        yb, btb, _, lib = load(tb)
        i = int(np.argmin(np.abs(bta - float(r["from_s"]))))
        j = int(np.argmin(np.abs(btb - float(r["to_s"]))))
        edge = next((e for e in graph.tracks[ta].portals
                     if e.to == tb and e.from_bar == i and e.to_bar == j), None)  # fmt: skip
        if edge is None:
            log(f"  no edge for {r['from file'][:30]} -> {r['to file'][:30]}; skipped")
            continue
        early = seams.EARLY_MS if j > 0 else 0.0
        pb = int(round((bta[i] + early / 1000) * OUT_SR))
        a = int(round((btb[j] + (early + edge.offset_ms) / 1000) * OUT_SR))
        glide = int((btb[min(j + ROUND5_GLIDE_BARS, len(btb) - 1)] - btb[j]) * OUT_SR)
        lvl_out = float(loa[min(i, len(loa) - 1)])
        lvl_in = float(lib[min(j, len(lib) - 1)])
        na, nb = _song_title(graph, ta), _song_title(graph, tb)
        t_from, t_to = round(float(bta[i]), 2), round(float(btb[j]), 2)
        rv = {"label": edge.pair, "from_s": t_from, "to_s": t_to,
              "from_file": r["from file"], "to_file": r["to file"],
              "text": f"{edge.pair}: {na[:40]} @ {_mmss(float(bta[i]))} → "
                      f"{nb[:40]} @ {_mmss(float(btb[j]))}"}  # fmt: skip
        portal_id = secrets.token_hex(6)
        for v in ROUND5_VARIANTS:
            trim = variant_trim(v, lvl_out, lvl_in)
            clip, s = portal_join(ya, pb, yb, max(0, a), after, trim, glide, OUT_SR)
            cut = max(0, s - before)
            clip, s = clip[:, cut:], s - cut
            mono = clip.mean(0)
            cid = secrets.token_hex(6)
            sf.write(out_dir / f"{cid}.wav", _normalise(clip.T, OUT_SR), OUT_SR, subtype="PCM_16")
            manifest["clips"].append({
                "id": cid, "kind": "portal", "round": "5", "song": f"{na} → {nb}", "variant": v,
                "portal": portal_id, "seam_s": round(s / OUT_SR, 3),
                "duration_s": round(clip.shape[1] / OUT_SR, 3), "score": edge.score,
                "offset_ms": edge.offset_ms, "early_ms": early, "trim_db": round(trim, 2),
                "glide_bars": ROUND5_GLIDE_BARS, "level_step_db": round(lvl_in - lvl_out, 2),
                "reveal": rv,
                "metrics": seam_metrics(mono, OUT_SR, s / OUT_SR, _beats(mono, OUT_SR)),
            })  # fmt: skip
        log(f"  step {lvl_in - lvl_out:+5.1f} dB  {edge.pair:18} {na[:28]} → {nb[:28]}")

    checks = pick_gemini_checks(eval_dir, seed)
    for chk in checks:
        c = chk["clip"]
        src = json.loads((eval_dir / c.round / "manifest.json").read_text("utf-8"))
        sc = next(x for x in src["clips"] if x["id"] == c.id)
        cid = secrets.token_hex(6)
        shutil.copyfile(c.path, out_dir / f"{cid}.wav")
        manifest["clips"].append({
            "id": cid, "kind": "gemini_check", "round": "5", "song": sc.get("song", ""),
            "variant": "gemini_check", "group": chk["group"], "source_clip": c.id,
            "source_round": c.round, "owner_before": c.rating, "gemini": chk["gemini"],
            "gemini_tries": chk["tries"], "seam_s": sc["seam_s"],
            "duration_s": sc.get("duration_s"),
            "reveal": {**sc.get("reveal", {}), "text": _gemini_reveal(chk)},
            "metrics": sc.get("metrics", {}),
        })  # fmt: skip
    log(f"  {len(checks)} Gemini check clips")
    np.random.default_rng(seed).shuffle(manifest["clips"])
    (out_dir / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=1), "utf-8"
    )
    return manifest


def _spearman(x, y) -> float:
    from scipy.stats import spearmanr

    return float(spearmanr(x, y).statistic) if len(x) >= 3 else float("nan")


def _agree(a: list, b: list) -> str:
    exact = sum(x == y for x, y in zip(a, b, strict=True))
    near = sum(abs(x - y) <= 1 for x, y in zip(a, b, strict=True))
    return f"exact {exact}/{len(a)}, within 1: {near}, Spearman {_spearman(a, b):.2f}"


def report_round5(eval_dir: Path, rater: str = "owner") -> str:
    from saics.evaluation import load_ratings

    eval_dir = Path(eval_dir)
    clips = json.loads((eval_dir / "round5" / "manifest.json").read_text("utf-8"))["clips"]
    man = {c["id"]: c for c in clips}
    got = {
        r["clip_id"]: r["rating"]
        for r in load_ratings(eval_dir / "results")
        if r["clip_id"] in man and r.get("rater", "owner") == rater
    }
    lines = [
        f"{sum(c in got for c in man)} of {len(man)} rated.",
        "",
        "| Variant | Rated | Mean | >=4 | Better / worse than none | Median seam step dB |",
        "|---|---|---|---|---|---|",
    ]
    portals: dict = {}
    for c in clips:
        if c["kind"] == "portal":
            portals.setdefault(c["portal"], {})[c["variant"]] = c

    def rated(c):
        return c is not None and c["id"] in got

    for v in ROUND5_VARIANTS:
        cs = [c for c in clips if c.get("variant") == v]
        vals = [got[c["id"]] for c in cs if rated(c)]
        steps = [abs(c["metrics"]["loudness_step_db"]) for c in cs]
        step = median(steps) if steps else float("nan")
        diffs = [
            got[p[v]["id"]] - got[p["none"]["id"]]
            for p in portals.values()
            if rated(p.get(v)) and rated(p.get("none"))
        ]
        bw = ""
        if v != "none" and diffs:
            up, down = sum(d > 0 for d in diffs), sum(d < 0 for d in diffs)
            bw = f"{up} / {down} (worst {min(diffs):+d})"
        if vals:
            share = 100 * sum(x >= 4 for x in vals) / len(vals)
            row = f"| {v} | {len(vals)} | {mean(vals):.2f} | {share:.0f}% | {bw} | {step:.2f} |"
            lines.append(row)
        else:
            lines.append(f"| {v} | 0 | | | | {step:.2f} |")
    none = [(abs(c["level_step_db"]), got[c["id"]]) for c in clips
            if c.get("variant") == "none" and rated(c)]  # fmt: skip
    if none:
        rho = _spearman([s for s, _ in none], [r for _, r in none])
        lines += ["", f"Within `none`: Spearman of |level step| vs rating {rho:.2f} "
                  f"over {len(none)} portals."]  # fmt: skip
    chk = sorted((c for c in clips if c["kind"] == "gemini_check" and rated(c)),
                 key=lambda c: c["group"])  # fmt: skip
    if chk:
        now = [got[c["id"]] for c in chk]
        before = [c["owner_before"] for c in chk]
        gem = [c["gemini"] for c in chk]
        lines += [
            "",
            f"### Gemini spot check ({len(chk)} clips, blind re-rates)",
            "",
            f"- You now vs you before: {_agree(now, before)}",
            f"- Gemini vs you now: {_agree(now, gem)}",
            f"- Gemini vs you before: {_agree(before, gem)}",
            "",
            "| group | you before | you now | Gemini (median of 3) |",
            "|---|---|---|---|",
            *[f"| {c['group']} | {c['owner_before']} | {got[c['id']]} | {c['gemini']:g} |"
              for c in chk],
        ]  # fmt: skip
    return "\n".join(lines)
