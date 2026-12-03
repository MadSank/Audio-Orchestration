"""Flag suspect portals from the automatic seam metrics, as a list for the owner to listen to.

Every portal in `.saics/portals.json` is rendered the way the player joins it today (both songs'
seam `seams.EARLY_MS` early, the landing nudge from the graph, no landing trim) and measured with
`evaluation.seam_metrics`. A portal is suspect when its beats drift across the seam or its level
steps. Thresholds come from the owner's rated portals without a landing trim (rounds 3, 3c), as
the player plays them now: "suspect" (> 100 ms or > 1 dB) caught 15 of 21 rated 2 or lower and
5 of 23 rated 5; "strong" (> 150 ms or > 2 dB) caught 7 of 21 and none of the 5s. Both beat the
Gemini judge (`eval/gemini_judge_resume.md`).

Writes `.saics/suspect_portals.csv` with a `source` column. It never touches the owner's
`portal_feedback.csv`, and nothing reads the suspect list automatically: it is a listening list.

    python -m saics.portal_check "<MusicFolder>"            # all portals
    python -m saics.portal_check "<MusicFolder>" --limit 20 # a quick look
"""

from __future__ import annotations

import argparse
import csv
import sys
from pathlib import Path

PHASE_MAX_MS = 100.0  # beats after the seam this far off the grid before it
STEP_MAX_DB = 1.0  # level change from the second before the seam to the second after
STRONG_PHASE_MS = 150.0  # the "strong" tier: no portal the owner rated 5 was this far off
STRONG_STEP_DB = 2.0
CTX_S = 10.0  # clip context either side of the seam (round 3c's clip length)
OUT_FILE = "suspect_portals.csv"
COLUMNS = ("source", "tier", "flag", "from file", "from_s", "to file", "to_s", "beat_phase_ms",
           "loudness_step_db", "flux_spike", "pair", "score", "owner")  # fmt: skip


def is_suspect(metrics: dict) -> list[str]:
    """The reasons a portal's seam metrics make it suspect (empty when it looks fine)."""
    why = []
    if abs(float(metrics.get("beat_phase_ms", 0.0))) > PHASE_MAX_MS:
        why.append("beat_drift")
    if abs(float(metrics.get("loudness_step_db", 0.0))) > STEP_MAX_DB:
        why.append("level_step")
    return why


def tier(metrics: dict) -> str:
    """ "strong", "suspect" or "ok"."""
    if not is_suspect(metrics):
        return "ok"
    phase = abs(float(metrics.get("beat_phase_ms", 0.0)))
    step = abs(float(metrics.get("loudness_step_db", 0.0)))
    return "strong" if phase > STRONG_PHASE_MS or step > STRONG_STEP_DB else "suspect"


def _owner_marks(saics_dir: Path) -> dict:
    """(from file, to file) -> [(from_s, to_s, action)] from the owner's portal_feedback.csv."""
    out: dict = {}
    p = saics_dir / "portal_feedback.csv"
    if not p.exists():
        return out
    with p.open(encoding="utf-8-sig", newline="") as f:
        for row in csv.reader(f):
            if len(row) >= 5 and row[0] in ("keep", "ban"):
                out.setdefault((row[1], row[3]), []).append((float(row[2]), float(row[4]), row[0]))
    return out


def _owner_says(marks: dict, fa: str, t_from: float, fb: str, t_to: float) -> str:
    for s_from, s_to, action in marks.get((fa, fb), []):
        if abs(s_from - t_from) < 1.0 and abs(s_to - t_to) < 1.0:
            return action
    return ""


def check(folder: Path, limit: int = 0, log=print) -> Path:
    from saics import seams
    from saics.evaluation import OUT_SR, _beats, _load_gained, seam_metrics
    from saics.portals import read_graph
    from saics.render import portal_join

    folder = Path(folder)
    saics_dir = folder / ".saics"
    graph = read_graph(folder)
    marks = _owner_marks(saics_dir)
    edges = [(tid, e) for tid, t in sorted(graph.tracks.items()) for e in t.portals]
    if limit:
        edges = edges[:limit]
    log(f"{len(edges)} portals to measure")
    cache: dict = {}

    def load(tid):
        if tid not in cache:
            if len(cache) >= 8:
                cache.pop(next(iter(cache)))
            cache[tid] = _load_gained(folder, graph, tid)
        return cache[tid]

    ctx = int(CTX_S * OUT_SR)
    rows, n_flag = [], 0
    for k, (ta, e) in enumerate(edges, 1):
        try:
            ya, bta = load(ta)
            yb, btb = load(e.to)
        except Exception as exc:  # a song moved or its bundle is missing: skip, say so
            log(f"  skip {graph.tracks[ta].file} -> {e.to}: {exc}")
            continue
        i, j = min(e.from_bar, len(bta) - 1), min(e.to_bar, len(btb) - 1)
        t_from, t_to = float(bta[i]), float(btb[j])
        early = seams.EARLY_MS if e.to_bar > 0 else 0.0
        pb = int(round((t_from + early / 1000) * OUT_SR))
        a = int(round((t_to + (early + e.offset_ms) / 1000) * OUT_SR))
        clip, s = portal_join(ya, pb, yb, max(0, a), ctx, 0.0, 0, OUT_SR)
        mono = clip.mean(0)
        m = seam_metrics(mono, OUT_SR, s / OUT_SR, _beats(mono, OUT_SR))
        why = is_suspect(m)
        fa, fb = graph.tracks[ta].file, graph.tracks[e.to].file
        n_flag += bool(why)
        rows.append({
            "source": "metrics", "tier": tier(m), "flag": "+".join(why) or "ok", "from file": fa,
            "from_s": round(t_from, 2), "to file": fb, "to_s": round(t_to, 2),
            "beat_phase_ms": m["beat_phase_ms"], "loudness_step_db": m["loudness_step_db"],
            "flux_spike": m["flux_spike"], "pair": e.pair, "score": e.score,
            "owner": _owner_says(marks, fa, t_from, fb, t_to),
        })  # fmt: skip
        if k % 50 == 0:
            log(f"  {k}/{len(edges)} measured, {n_flag} suspect")
    order = {"strong": 0, "suspect": 1, "ok": 2}
    rows.sort(key=lambda r: (order[r["tier"]], -abs(r["beat_phase_ms"])))
    out = saics_dir / OUT_FILE
    with out.open("w", encoding="utf-8", newline="") as f:
        f.write(f"# suspect portals from seam metrics (saics.portal_check): beat phase > "
                f"{PHASE_MAX_MS:g} ms or level step > {STEP_MAX_DB:g} dB. A listening list; "
                "the owner's verdicts stay in portal_feedback.csv\n")  # fmt: skip
        w = csv.DictWriter(f, fieldnames=COLUMNS)
        w.writeheader()
        w.writerows(rows)
    n_strong = sum(r["tier"] == "strong" for r in rows)
    log(f"{n_flag} of {len(rows)} portals suspect ({n_strong} strong) -> {out}")
    return out


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m saics.portal_check")
    ap.add_argument("folder", type=Path)
    ap.add_argument("--limit", type=int, default=0, help="measure only the first N portals")
    a = ap.parse_args(argv)
    check(a.folder, a.limit)
    return 0


if __name__ == "__main__":
    sys.exit(main())
