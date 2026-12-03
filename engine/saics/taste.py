"""A model of the owner's taste in portals, learned from every portal clip the owner rated.

Human rating is the bottleneck, so the owner's ratings train a small model that scores any portal
from what can be measured at its seam (beat phase, level step, onset spike, section kinds, tempo
and key distance, the graph's own score). It is checked honestly: whole song pairs are held out,
so a portal never helps predict a re-render of itself. It only ranks; the owner's ratings still
decide what ships (hard rule 6). Later rounds can pick the clips it is least sure of, so each
rating teaches it the most.

    python -m saics.taste cv "<MusicFolder>"     # cross-validated agreement vs the metrics alone
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np

ROUNDS = ("round3", "round3b", "round3c", "round5", "round6")
SKIP = {"ba7a2e5b9407"}  # round 3c: the owner's first rating was a slip
KINDS = ("intro", "verse", "chorus", "break", "inst", "outro")
# Measurable for every library portal too (`saics.portal_check` + the graph):
LIBRARY_FEATURES = (
    "beat_phase", "level_step", "flux", "tempo_diff", "key_dist", "same_kind", "graph_score",
    *(f"from_{k}" for k in KINDS), *(f"to_{k}" for k in KINDS),
)  # fmt: skip
ALL_FEATURES = (*LIBRARY_FEATURES, "chroma_jump", "first_beat", "trim")


def camelot_distance(a: str, b: str) -> float:
    """Steps around the Camelot wheel (0-6), +1 when the letters (major/minor) differ."""
    try:
        na, nb = int(a[:-1]), int(b[:-1])
    except (TypeError, ValueError):
        return float("nan")
    d = abs(na - nb) % 12
    return float(min(d, 12 - d) + (a[-1] != b[-1]))


def latest_ratings(results_dir: Path, rater: str = "owner") -> dict[str, int]:
    out: dict = {}
    for f in sorted(Path(results_dir).glob("2*.json")):
        for r in json.loads(f.read_text(encoding="utf-8")).get("ratings", []):
            if r.get("rater", "owner") != rater or "clip_id" not in r:
                continue
            at = str(r.get("at", ""))
            if r["clip_id"] not in out or at >= out[r["clip_id"]][0]:
                out[r["clip_id"]] = (at, int(r["rating"]))
    return {k: v[1] for k, v in out.items()}


def features(metrics: dict, label: str, a, b, graph_score: float | None, trim_db: float) -> dict:
    """One seam's features. `a`, `b`: graph tracks (or None) of the songs before / after."""
    kinds = str(label).split(" → ")
    k_from, k_to = (kinds + ["", ""])[:2]
    fb = metrics.get("first_beat_ms")
    f = {
        "beat_phase": abs(float(metrics.get("beat_phase_ms", np.nan))),
        "level_step": abs(float(metrics.get("loudness_step_db", np.nan))),
        "flux": math.log(max(float(metrics.get("flux_spike", 1.0)), 1e-3)),
        "chroma_jump": float(metrics.get("chroma_jump", np.nan)),
        "first_beat": abs(float(fb)) if fb is not None else np.nan,
        "trim": abs(float(trim_db or 0.0)),
        "tempo_diff": abs(a.bpm - b.bpm) / b.bpm * 100 if a and b else np.nan,
        "key_dist": camelot_distance(a.camelot, b.camelot) if a and b else np.nan,
        "same_kind": float(k_from == k_to),
        "graph_score": float(graph_score) if graph_score is not None else np.nan,
    }
    for k in KINDS:
        f[f"from_{k}"] = float(k_from == k)
        f[f"to_{k}"] = float(k_to == k)
    return f


def dataset(eval_dir: Path, folder: Path | None) -> list[dict]:
    """Every rated portal clip: features, rating, and a group (the song pair) for honest CV."""
    eval_dir = Path(eval_dir)
    by_file = {}
    if folder is not None:
        from saics.portals import read_graph

        by_file = {t.file: t for t in read_graph(Path(folder)).tracks.values()}
    got = latest_ratings(eval_dir / "results")
    rows = []
    mans = [(rd, eval_dir / rd / "manifest.json") for rd in ROUNDS]
    sess = sorted((eval_dir / "sessions").glob("*/manifest.json"), key=lambda p: p.parent.name)
    mans += [(f"s{p.parent.name}", p) for p in sess]  # short sessions (`saics.sessions`)
    for rd, man in mans:
        if not man.exists():
            continue
        for c in json.loads(man.read_text(encoding="utf-8"))["clips"]:
            if c.get("kind") != "portal" or c["id"] not in got or c["id"] in SKIP:
                continue
            if c.get("role") == "repeat":  # hidden repeats measure consistency only
                continue
            rv = c.get("reveal") or {}
            if "from_file" not in rv:
                continue
            a, b = by_file.get(rv["from_file"]), by_file.get(rv["to_file"])
            rows.append({
                "id": c["id"], "round": rd, "rating": got[c["id"]],
                "group": f"{rv['from_file']}|{rv['to_file']}",
                "x": features(c.get("metrics", {}), rv.get("label", ""), a, b, c.get("score"),
                              c.get("trim_db", 0.0)),
            })  # fmt: skip
    return rows


def matrix(rows: list[dict], names: tuple) -> np.ndarray:
    return np.array([[r["x"].get(n, np.nan) for n in names] for r in rows], dtype=float)


def make_model(kind: str):
    from sklearn.ensemble import HistGradientBoostingRegressor
    from sklearn.impute import SimpleImputer
    from sklearn.linear_model import RidgeCV
    from sklearn.pipeline import make_pipeline
    from sklearn.preprocessing import StandardScaler

    if kind == "ridge":
        return make_pipeline(SimpleImputer(strategy="median"), StandardScaler(),
                             RidgeCV(alphas=np.logspace(-2, 3, 20)))  # fmt: skip
    return HistGradientBoostingRegressor(max_depth=2, learning_rate=0.05, max_iter=150,
                                         min_samples_leaf=12, l2_regularization=1.0,
                                         random_state=0)  # fmt: skip


def cv_scores(rows: list[dict], names: tuple, kind: str, seeds: int = 5) -> np.ndarray:
    """Out-of-fold predictions, averaged over `seeds` random 5-fold splits by song pair."""
    from sklearn.model_selection import GroupKFold

    x = matrix(rows, names)
    y = np.array([r["rating"] for r in rows], dtype=float)
    groups = np.array([r["group"] for r in rows])
    uniq = np.unique(groups)
    pred = np.zeros(len(rows))
    for s in range(seeds):
        perm = {g: i for i, g in enumerate(np.random.default_rng(s).permutation(uniq))}
        gid = np.array([perm[g] for g in groups])
        for tr, te in GroupKFold(n_splits=5).split(x, y, gid):
            m = make_model(kind).fit(x[tr], y[tr])
            pred[te] += m.predict(x[te]) / seeds
    return pred


def agreement(y, s) -> tuple[float, float]:
    from scipy.stats import spearmanr

    from saics.gemini_judge import auc

    y, s = np.asarray(y), np.asarray(s)
    return (float(spearmanr(y, s).statistic),
            auc(list(s[y == 5]), list(s[y <= 2])))  # fmt: skip


def cv_report(eval_dir: Path, folder: Path | None) -> str:
    from scipy.stats import rankdata

    rows = dataset(eval_dir, folder)
    y = np.array([r["rating"] for r in rows])
    bp = -matrix(rows, ("beat_phase",))[:, 0]
    ls = -matrix(rows, ("level_step",))[:, 0]
    bp = np.nan_to_num(bp, nan=np.nanmedian(bp))
    ls = np.nan_to_num(ls, nan=np.nanmedian(ls))
    counts = {int(k): int(v) for k, v in zip(*np.unique(y, return_counts=True), strict=True)}
    lines = [
        f"{len(rows)} rated portal clips from {len({r['group'] for r in rows})} song pairs "
        f"(ratings: {counts}).",
        "Held out by song pair, 5 folds x 5 shuffles.", "",
        "| scorer | Spearman vs owner | AUC: 5 vs <=2 |", "|---|---|---|",
    ]  # fmt: skip
    for name, s in (("beat phase alone", bp), ("beat phase + level step (ranks)",
                                                rankdata(bp) + rankdata(ls))):  # fmt: skip
        r, a = agreement(y, s)
        lines.append(f"| {name} | {r:.2f} | {a:.2f} |")
    for feats, label in ((LIBRARY_FEATURES, "library features"), (ALL_FEATURES, "all features")):
        for kind in ("ridge", "boost"):
            r, a = agreement(y, cv_scores(rows, feats, kind))
            lines.append(f"| model: {kind}, {label} | {r:.2f} | {a:.2f} |")
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m saics.taste")
    ap.add_argument("step", choices=["cv"])
    ap.add_argument("folder", type=Path)
    ap.add_argument("--eval-dir", type=Path, default=Path("eval"))
    a = ap.parse_args(argv)
    print(cv_report(a.eval_dir, a.folder))
    return 0


if __name__ == "__main__":
    sys.exit(main())
