"""Short rating sessions picked by the taste model, so each minute of listening teaches it the most.

A session is about 6 minutes: 6 portals rated on the owner's 1-5 scale, 3 A/B pairs ("which jump is
better?") and 2 hidden repeats (one clip from an earlier round under a new id, and one clip of this
session played twice). The portals are the library portals the taste model (`saics.taste`) is least
sure of: a bootstrap ensemble scores every portal in `.saics/suspect_portals.csv`, and its spread is
the uncertainty. The repeats measure how steady the ratings were that day; a session whose repeats
drift by 2 or more points counts for less when the model is retrained.

    python -m saics.sessions build "<MusicFolder>"   # eval/sessions/<n>/, rated at /eval/session
    python -m saics.sessions report "<MusicFolder>"  # retrain, weights, A/B agreement
"""

from __future__ import annotations

import argparse
import json
import secrets
import shutil
import sys
from pathlib import Path

import numpy as np
import soundfile as sf

from saics import seams, taste

N_RATE = 6
N_AB = 3
PER_SONG = 2
PER_KIND = 3  # portals per section-pair kind (verse → chorus, ...) in one session
BEFORE_S = 10.0
AFTER_S = 15.0
ENSEMBLE = 20
SAME_SPOT_S = 0.5  # a library portal within this of a rated clip's spot counts as already heard
# Listening order: R rated, A an A/B pair, P the earlier-round repeat, D the in-session repeat
# (always a few items after the clip it repeats).
ORDER = ("R", "R", "A", "R", "P", "A", "R", "R", "A", "R", "D")


def sessions_dir(eval_dir: Path) -> Path:
    return Path(eval_dir) / "sessions"


def session_manifests(eval_dir: Path) -> list[tuple[str, dict]]:
    out = []
    for p in sorted(
        sessions_dir(eval_dir).glob("*/manifest.json"), key=lambda p: int(p.parent.name)
    ):
        out.append((p.parent.name, json.loads(p.read_text("utf-8"))))
    return out


def ab_choices(results_dir: Path, rater: str = "owner") -> dict[str, str]:
    """Latest A/B choice per pair id: "a", "b" or "same"."""
    out: dict = {}
    for f in sorted(Path(results_dir).glob("ab-*.json")):
        for r in json.loads(f.read_text("utf-8")).get("ratings", []):
            if r.get("rater", "owner") == rater:
                out[r["pair_id"]] = r["choice"]
    return out


# ── scoring the library ──────────────────────────────────────────────────────


def library_rows(folder: Path) -> list[dict]:
    """Every measured library portal, with the same features the taste model trains on."""
    from saics.portals import read_graph
    from saics.round5 import read_suspects

    by_file = {t.file: t for t in read_graph(Path(folder)).tracks.values()}
    rows = []
    for r in read_suspects(folder):
        try:
            m = {"beat_phase_ms": float(r["beat_phase_ms"]),
                 "loudness_step_db": float(r["loudness_step_db"]),
                 "flux_spike": float(r["flux_spike"])}  # fmt: skip
            score = float(r["score"])
        except (TypeError, ValueError):
            continue
        a, b = by_file.get(r["from file"]), by_file.get(r["to file"])
        rows.append({"from_file": r["from file"], "from_s": float(r["from_s"]),
                     "to_file": r["to file"], "to_s": float(r["to_s"]), "pair": r["pair"],
                     "owner": r.get("owner", ""), "metrics": m,
                     "x": taste.features(m, r["pair"], a, b, score, 0.0)})  # fmt: skip
    return rows


def ensemble_scores(
    train: list[dict],
    rows: list[dict],
    n: int = ENSEMBLE,
    seed: int = 0,
    weights: np.ndarray | None = None,
) -> tuple[np.ndarray, np.ndarray]:
    """Mean and spread of `n` boosted models, each fit on a bootstrap of the song pairs."""
    names = taste.LIBRARY_FEATURES
    x, y = taste.matrix(train, names), np.array([r["rating"] for r in train], float)
    w = np.ones(len(train)) if weights is None else np.asarray(weights, float)
    groups = np.array([r["group"] for r in train])
    uniq = np.unique(groups)
    xs = taste.matrix(rows, names)
    rng = np.random.default_rng(seed)
    preds = np.zeros((n, len(rows)))
    for k in range(n):
        pick = rng.choice(uniq, size=len(uniq), replace=True)
        idx = np.concatenate([np.flatnonzero(groups == g) for g in pick])
        m = taste.make_model("boost").set_params(random_state=k)
        preds[k] = m.fit(x[idx], y[idx], sample_weight=w[idx]).predict(xs)
    return preds.mean(0), preds.std(0)


def heard_spots(eval_dir: Path) -> list[tuple]:
    """(from file, from s, to file, to s) of every portal clip in a round or session manifest."""
    spots = []
    mans = [Path(eval_dir) / rd / "manifest.json" for rd in taste.ROUNDS]
    mans += sorted(sessions_dir(eval_dir).glob("*/manifest.json"))
    for man in mans:
        if not man.exists():
            continue
        for c in json.loads(man.read_text("utf-8"))["clips"]:
            rv = c.get("reveal") or {}
            if "from_file" in rv:
                spots.append(
                    (rv["from_file"], float(rv["from_s"]), rv["to_file"], float(rv["to_s"]))
                )
    return spots


def _is_heard(r: dict, spots: list[tuple]) -> bool:
    return any(r["from_file"] == fa and r["to_file"] == fb and abs(r["from_s"] - ta) < SAME_SPOT_S
               and abs(r["to_s"] - tb) < SAME_SPOT_S for fa, ta, fb, tb in spots)  # fmt: skip


def pick_session(
    rows: list[dict],
    mean: np.ndarray,
    spread: np.ndarray,
    spots: list[tuple],
    n_rate: int = N_RATE,
    n_ab: int = N_AB,
    per_song: int = PER_SONG,
    per_kind: int = PER_KIND,
) -> dict:
    """Most uncertain unheard portals (at most `per_song` per song and `per_kind` per pair kind):
    `n_rate` to rate, then A/B pairs of the next most uncertain whose predicted scores are closest
    (the ones the model can't split)."""
    order = np.argsort(-spread)
    uses: dict = {}
    kinds: dict = {}
    chosen = []
    for i in order:
        r = rows[i]
        if r["owner"] or _is_heard(r, spots):
            continue
        songs = (r["from_file"], r["to_file"])
        if any(uses.get(s, 0) >= per_song for s in songs) or kinds.get(r["pair"], 0) >= per_kind:
            continue
        kinds[r["pair"]] = kinds.get(r["pair"], 0) + 1
        for s in songs:
            uses[s] = uses.get(s, 0) + 1
        chosen.append(int(i))
        if len(chosen) >= n_rate + 2 * n_ab:
            break
    rate, pool = chosen[:n_rate], chosen[n_rate:]
    pairs = []
    while len(pool) >= 2 and len(pairs) < n_ab:
        best = min(((a, b) for a in pool for b in pool if a < b),
                   key=lambda p: abs(mean[p[0]] - mean[p[1]]))  # fmt: skip
        pairs.append(best)
        pool = [p for p in pool if p not in best]
    return {"rate": rate, "pairs": pairs}


# ── consistency ──────────────────────────────────────────────────────────────


def repeat_drift(man: dict, got: dict[str, int]) -> float | None:
    """Largest rating change across this session's hidden repeats (None until one is rated)."""
    diffs = []
    for c in man["clips"]:
        if c.get("repeat_of") and c["id"] in got:
            before = got.get(c["repeat_of"], c.get("owner_before"))
            if before is not None:
                diffs.append(abs(got[c["id"]] - int(before)))
    return float(max(diffs)) if diffs else None


def session_weight(drift: float | None) -> float:
    """1 when repeats agree within a point, 0.5 at 2 points, 0.25 beyond."""
    if drift is None or drift <= 1:
        return 1.0
    return 0.5 if drift <= 2 else 0.25


# ── building ─────────────────────────────────────────────────────────────────


def _prior_repeat(eval_dir: Path, got: dict[str, int], seed: int) -> dict | None:
    """A rated portal clip from an earlier round to copy in blind."""
    cands = []
    for rd in taste.ROUNDS:
        man = Path(eval_dir) / rd / "manifest.json"
        if not man.exists():
            continue
        for c in json.loads(man.read_text("utf-8"))["clips"]:
            wav = Path(eval_dir) / rd / f"{c['id']}.wav"
            if c.get("kind") == "portal" and c["id"] in got and wav.exists():
                cands.append((rd, c))
    same_len = [
        x for x in cands if abs(float(x[1].get("duration_s") or 0) - BEFORE_S - AFTER_S) < 1
    ]
    cands = same_len or cands  # a shorter clip would give the repeat away
    if not cands:
        return None
    rd, c = cands[int(np.random.default_rng(seed).integers(len(cands)))]
    return {"round": rd, "clip": c, "rating": got[c["id"]]}


def build_session(folder: Path, eval_dir: Path, seed: int | None = None, log=print) -> dict:
    from saics.evaluation import (
        OUT_SR,
        _beats,
        _load_gained,
        _mmss,
        _normalise,
        _song_title,
        seam_metrics,
    )
    from saics.portals import read_graph
    from saics.render import portal_join

    folder, eval_dir = Path(folder), Path(eval_dir)
    done = [int(n) for n, _ in session_manifests(eval_dir)]
    n = max(done, default=0) + 1
    seed = n if seed is None else seed
    out_dir = sessions_dir(eval_dir) / str(n)
    out_dir.mkdir(parents=True, exist_ok=True)

    train = taste.dataset(eval_dir, folder)
    weights = training_weights(eval_dir, train)
    rows = library_rows(folder)
    mean, spread = ensemble_scores(train, rows, seed=seed, weights=weights)
    pick = pick_session(rows, mean, spread, heard_spots(eval_dir))
    log(f"  session {n}: trained on {len(train)} ratings; scored {len(rows)} library portals")

    graph = read_graph(folder)
    by_file = {t.file: tid for tid, t in graph.tracks.items()}
    cache: dict = {}

    def load(tid):
        if tid not in cache:
            if len(cache) >= 6:
                cache.pop(next(iter(cache)))
            cache[tid] = _load_gained(folder, graph, tid)
        return cache[tid]

    after, before = int(AFTER_S * OUT_SR), int(BEFORE_S * OUT_SR)

    def render(i: int, role: str) -> dict | None:
        r = rows[i]
        ta, tb = by_file.get(r["from_file"]), by_file.get(r["to_file"])
        if ta is None or tb is None:
            return None
        ya, bta = load(ta)
        yb, btb = load(tb)
        bi = int(np.argmin(np.abs(bta - r["from_s"])))
        bj = int(np.argmin(np.abs(btb - r["to_s"])))
        edge = next((e for e in graph.tracks[ta].portals
                     if e.to == tb and e.from_bar == bi and e.to_bar == bj), None)  # fmt: skip
        if edge is None:
            log(f"  no edge for {r['from_file'][:30]} -> {r['to_file'][:30]}; skipped")
            return None
        early = seams.EARLY_MS if bj > 0 else 0.0
        pb = int(round((bta[bi] + early / 1000) * OUT_SR))
        a = int(round((btb[bj] + (early + edge.offset_ms) / 1000) * OUT_SR))
        clip, s = portal_join(ya, pb, yb, max(0, a), after, 0.0, 0, OUT_SR)
        cut = max(0, s - before)
        clip, s = clip[:, cut:], s - cut
        mono = clip.mean(0)
        na, nb = _song_title(graph, ta), _song_title(graph, tb)
        t_from, t_to = round(float(bta[bi]), 2), round(float(btb[bj]), 2)
        cid = secrets.token_hex(6)
        sf.write(out_dir / f"{cid}.wav", _normalise(clip.T, OUT_SR), OUT_SR, subtype="PCM_16")
        log(
            f"  {role:4} spread {spread[i]:.2f} pred {mean[i]:.2f}  {edge.pair:18} "
            f"{na[:26]} → {nb[:26]}"
        )
        return {
            "id": cid, "kind": "portal", "role": role, "round": f"s{n}", "song": f"{na} → {nb}",
            "seam_s": round(s / OUT_SR, 3), "duration_s": round(clip.shape[1] / OUT_SR, 3),
            "score": edge.score, "offset_ms": edge.offset_ms, "early_ms": early, "trim_db": 0.0,
            "pred": round(float(mean[i]), 3), "spread": round(float(spread[i]), 3),
            "reveal": {"label": edge.pair, "from_s": t_from, "to_s": t_to,
                       "from_file": r["from_file"], "to_file": r["to_file"],
                       "text": f"{edge.pair}: {na[:40]} @ {_mmss(t_from)} → {nb[:40]} @ "
                               f"{_mmss(t_to)}"},
            "metrics": seam_metrics(mono, OUT_SR, s / OUT_SR, _beats(mono, OUT_SR)),
        }  # fmt: skip

    clips, pairs = [], []
    for i in pick["rate"]:
        c = render(i, "rate")
        if c:
            clips.append(c)
    for a, b in pick["pairs"]:
        ca, cb = render(a, "ab"), render(b, "ab")
        if ca and cb:
            pairs.append({"id": secrets.token_hex(6), "a": ca["id"], "b": cb["id"]})
            clips += [ca, cb]

    rng = np.random.default_rng(seed)
    got = taste.latest_ratings(eval_dir / "results")
    prior = _prior_repeat(eval_dir, got, seed)
    if prior:
        src = prior["clip"]
        cid = secrets.token_hex(6)
        shutil.copyfile(
            Path(eval_dir) / prior["round"] / f"{src['id']}.wav", out_dir / f"{cid}.wav"
        )
        clips.append({**src, "id": cid, "role": "repeat", "round": f"s{n}",
                      "repeat_of": src["id"], "source_round": prior["round"],
                      "owner_before": prior["rating"]})  # fmt: skip
    rated = [c for c in clips if c["role"] == "rate"]
    if rated:
        src = rated[int(rng.integers(len(rated)))]
        cid = secrets.token_hex(6)
        shutil.copyfile(out_dir / f"{src['id']}.wav", out_dir / f"{cid}.wav")
        clips.append({**src, "id": cid, "role": "repeat", "repeat_of": src["id"]})

    manifest = {"round": f"s{n}", "session": n, "context_s": BEFORE_S, "seed": seed,
                "trained_on": len(train), "clips": clips, "pairs": pairs,
                "order": session_order(clips, pairs, rng)}  # fmt: skip
    text = json.dumps(manifest, ensure_ascii=False, indent=1)
    (out_dir / "manifest.json").write_text(text, "utf-8")
    return manifest


def session_order(clips: list[dict], pairs: list[dict], rng) -> list[dict]:
    """The listening order, following ORDER; the in-session repeat comes after its original."""
    rate = [c["id"] for c in clips if c["role"] == "rate"]
    rng.shuffle(rate)
    prior = [c["id"] for c in clips if c["role"] == "repeat" and c.get("source_round")]
    dup = [c for c in clips if c["role"] == "repeat" and not c.get("source_round")]
    queues = {"R": rate, "A": [p["id"] for p in pairs], "P": prior}
    out = []
    for slot in ORDER:
        if slot == "D":
            continue
        if queues[slot]:
            out.append({"type": "pair" if slot == "A" else "clip", "id": queues[slot].pop(0)})
    for q in queues.values():  # anything ORDER had no slot for
        out += [{"type": "pair" if q is queues["A"] else "clip", "id": i} for i in q]
    for d in dup:
        pos = next(k for k, it in enumerate(out) if it["id"] == d["repeat_of"])
        out.insert(min(len(out), pos + 3), {"type": "clip", "id": d["id"]})
    return out


# ── retraining ───────────────────────────────────────────────────────────────


def training_weights(eval_dir: Path, rows: list[dict]) -> np.ndarray:
    """Per-rating weight: session ratings scale by their session's repeat drift; rounds weigh 1."""
    got = taste.latest_ratings(Path(eval_dir) / "results")
    w = {f"s{name}": session_weight(repeat_drift(man, got)) for name, man in
         session_manifests(eval_dir)}  # fmt: skip
    return np.array([w.get(r["round"], 1.0) for r in rows], float)


def pair_accuracy(eval_dir: Path, folder: Path) -> tuple[int, int, int]:
    """(agree, disagree, same): the model vs which jump of each pair the owner preferred (the
    higher of the two ratings, the tiebreak when they were equal, or session 1's forced pick). Pair
    clips are left out of training so the model never sees the answer."""
    choices = ab_choices(Path(eval_dir) / "results")
    from saics.portals import read_graph

    by_file = {t.file: t for t in read_graph(Path(folder)).tracks.values()}
    in_pairs = {c for _, m in session_manifests(eval_dir) for p in m.get("pairs", [])
                for c in (p["a"], p["b"])}  # fmt: skip
    train = [r for r in taste.dataset(eval_dir, folder) if r["id"] not in in_pairs]
    if not train or not choices:
        return 0, 0, 0
    m = taste.make_model("boost").fit(taste.matrix(train, taste.LIBRARY_FEATURES),
                                      [r["rating"] for r in train],
                                      sample_weight=training_weights(eval_dir, train))  # fmt: skip
    agree = disagree = same = 0
    for _, man in session_manifests(eval_dir):
        clips = {c["id"]: c for c in man["clips"]}
        for p in man.get("pairs", []):
            ch = choices.get(p["id"])
            if ch is None:
                continue
            if ch == "same":
                same += 1
                continue
            xs = []
            for cid in (p["a"], p["b"]):
                c, rv = clips[cid], clips[cid]["reveal"]
                xs.append(taste.features(c["metrics"], rv["label"], by_file.get(rv["from_file"]),
                                         by_file.get(rv["to_file"]), c["score"], 0.0))  # fmt: skip
            sa, sb = m.predict(taste.matrix([{"x": x} for x in xs], taste.LIBRARY_FEATURES))
            agree += int((sa > sb) == (ch == "a"))
            disagree += int((sa > sb) != (ch == "a"))
    return agree, disagree, same


def report(eval_dir: Path, folder: Path) -> str:
    got = taste.latest_ratings(Path(eval_dir) / "results")
    choices = ab_choices(Path(eval_dir) / "results")
    lines = ["| session | rated | A/B answered | repeat drift | weight |", "|---|---|---|---|---|"]
    for name, man in session_manifests(eval_dir):
        rated = sum(c["id"] in got for c in man["clips"])
        ab = sum(p["id"] in choices for p in man.get("pairs", []))
        d = repeat_drift(man, got)
        lines.append(f"| {name} | {rated}/{len(man['clips']) - 2 * len(man.get('pairs', []))} | "
                     f"{ab}/{len(man.get('pairs', []))} | {'-' if d is None else int(d)} | "
                     f"{session_weight(d)} |")  # fmt: skip
    a, d, s = pair_accuracy(eval_dir, folder)
    ab = (f"Pairs: the model prefers the same jump as the owner on {a} of {a + d} ({s} equal)."
          if a + d else "Pairs: none answered yet.")  # fmt: skip
    lines += ["", ab, "", taste.cv_report(eval_dir, folder)]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m saics.sessions")
    ap.add_argument("step", choices=["build", "report"])
    ap.add_argument("folder", type=Path)
    ap.add_argument("--eval-dir", type=Path, default=Path("eval"))
    a = ap.parse_args(argv)
    if a.step == "build":
        m = build_session(a.folder, a.eval_dir)
        where = sessions_dir(a.eval_dir) / str(m["session"])
        print(f"session {m['session']}: {len(m['order'])} items in {where}")
    else:
        print(report(a.eval_dir, a.folder))
    return 0


if __name__ == "__main__":
    sys.exit(main())
