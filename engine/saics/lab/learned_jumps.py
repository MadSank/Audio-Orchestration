"""Experiment: a learned jump-point model, trained on the songs themselves (2026-12-09, "A").

It never touches the analysis bundle, the app or the website: everything it writes goes to
`eval/results/learned_jumps/` (git-ignored), and nothing outside `saics.lab` imports it.

The idea: every real step from one bar to the next in a song is an example of seamless music.
A small network learns each bar's sound (an embedding, from beat-synchronous chroma, timbre,
onset and loudness, resampled to STEPS frames per bar so any meter works, rule 7) and learns to
predict the next bar from the K bars before it, and the previous bar from the K bars after it
(contrastive, InfoNCE). A jump from bar f (the music so far ends with bar f-1) to bar t then
scores how well bar t continues the music before f, and how well bar f-1 leads into the music
from t: the mean of the two cosine similarities.

It is judged against the owner's ratings of jumps (jump_feedback.csv) and Gemini's, by how
well it separates 5s from 2s and below, next to the rule-based score the bundles hold now.

    python -m saics.lab.learned_jumps features "<MusicFolder>"   # bar features, cached
    python -m saics.lab.learned_jumps train "<MusicFolder>"      # the model
    python -m saics.lab.learned_jumps evaluate "<MusicFolder>"   # report.md
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np

SR = 22050
HOP = 512
STEPS = 16
K = 4


def work_dir(eval_dir: Path) -> Path:
    return Path(eval_dir) / "results" / "learned_jumps"


# ── data ─────────────────────────────────────────────────────────────────────────────────────


def bar_slices(
    feats: np.ndarray, frames_t: np.ndarray, downbeats, steps: int = STEPS
) -> np.ndarray:
    """(frames, D) features -> (bars, steps, D): each bar between two downbeats, resampled."""
    db = np.asarray(downbeats, float)
    out = []
    for a, b in zip(db[:-1], db[1:], strict=True):
        ts = a + (b - a) * (np.arange(steps) + 0.5) / steps
        out.append(
            np.stack([np.interp(ts, frames_t, feats[:, d]) for d in range(feats.shape[1])], 1)
        )
    return np.asarray(out, np.float32).reshape(len(out), steps, feats.shape[1])


def bar_at(downbeats, t: float) -> int:
    """The bar whose downbeat is nearest `t`."""
    return int(np.argmin(np.abs(np.asarray(downbeats, float) - t)))


def song_features(path: Path) -> np.ndarray:
    """Frame features: chroma (12), MFCC 1-13, onset strength and loudness, z-scored per song."""
    import librosa

    from saics.io import decode

    y = decode(path, sr=SR, mono=True)
    chroma = librosa.feature.chroma_stft(y=y, sr=SR, hop_length=HOP)
    mfcc = librosa.feature.mfcc(y=y, sr=SR, hop_length=HOP, n_mfcc=14)[1:]
    onset = librosa.onset.onset_strength(y=y, sr=SR, hop_length=HOP)[None, :]
    rms = librosa.amplitude_to_db(librosa.feature.rms(y=y, hop_length=HOP), ref=np.max)
    n = min(chroma.shape[1], mfcc.shape[1], onset.shape[1], rms.shape[1])
    f = np.concatenate([chroma[:, :n], mfcc[:, :n], onset[:, :n], rms[:, :n]]).T
    f[:, 12:] = (f[:, 12:] - f[:, 12:].mean(0)) / (f[:, 12:].std(0) + 1e-6)
    return f.astype(np.float32)


def _one(args) -> str:
    folder, bundle_p, out = args
    b = json.loads(Path(bundle_p).read_text("utf-8"))
    dest = Path(out) / f"{Path(bundle_p).stem}.npz"
    if dest.exists():
        return "have"
    db = b.get("downbeats") or []
    if len(db) < 8:
        return "few bars"
    try:
        f = song_features(Path(folder) / b["track"]["file"])
    except Exception as e:  # noqa: BLE001 - one bad file must not stop the rest
        return f"skip: {str(e)[:60]}"
    t = np.arange(len(f)) * HOP / SR
    np.savez_compressed(dest, bars=bar_slices(f, t, db), downbeats=np.asarray(db, float))
    return "ok"


def features(folder: Path, eval_dir: Path, workers: int = 4, log=print) -> Path:
    out = work_dir(eval_dir) / "feats"
    out.mkdir(parents=True, exist_ok=True)
    bundles = sorted((Path(folder) / ".saics" / "tracks").glob("*.json"))
    done = {}
    with ProcessPoolExecutor(max_workers=workers) as pool:
        for i, r in enumerate(
            pool.map(_one, [(str(folder), str(p), str(out)) for p in bundles]), 1
        ):
            done[r.split(":")[0]] = done.get(r.split(":")[0], 0) + 1
            if i % 50 == 0:
                log(f"  {i}/{len(bundles)} {done}")
    log(f"features: {done}")
    return out


def load_songs(eval_dir: Path) -> dict[str, tuple[np.ndarray, np.ndarray]]:
    out = {}
    for p in sorted((work_dir(eval_dir) / "feats").glob("*.npz")):
        z = np.load(p)
        out[p.stem] = (z["bars"], z["downbeats"])
    return out


# ── model ────────────────────────────────────────────────────────────────────────────────────


def _nets(dim: int, emb: int = 128):
    import torch
    from torch import nn

    class Bar(nn.Module):
        """One bar (steps, D) -> a unit-length embedding."""

        def __init__(self):
            super().__init__()
            self.conv = nn.Sequential(
                nn.Conv1d(dim, 128, 3, padding=1), nn.GELU(),
                nn.Conv1d(128, 128, 3, padding=1), nn.GELU(),
            )  # fmt: skip
            self.out = nn.Linear(256, emb)

        def forward(self, x):  # (B, steps, D)
            h = self.conv(x.transpose(1, 2))
            h = torch.cat([h.mean(2), h.amax(2)], 1)
            return nn.functional.normalize(self.out(h), dim=-1)

    class Ctx(nn.Module):
        """K bar embeddings in order -> the predicted embedding of the bar that follows."""

        def __init__(self):
            super().__init__()
            self.gru = nn.GRU(emb, 256, batch_first=True)
            self.out = nn.Linear(256, emb)

        def forward(self, e):  # (B, K, emb)
            _, h = self.gru(e)
            return nn.functional.normalize(self.out(h[-1]), dim=-1)

    class Model(nn.Module):
        def __init__(self):
            super().__init__()
            self.bar, self.fwd, self.bwd = Bar(), Ctx(), Ctx()

    return Model()


def train(songs: list[np.ndarray], epochs: int = 30, batch: int = 512, k: int = K, seed: int = 0,
          device: str | None = None, temp: float = 0.1, log=print):  # fmt: skip
    """Contrastive next-bar and previous-bar prediction over every song's real bar steps."""
    import torch

    torch.manual_seed(seed)
    rng = np.random.default_rng(seed)
    device = device or ("cuda" if torch.cuda.is_available() else "cpu")
    dim = songs[0].shape[2]
    model = _nets(dim).to(device)
    opt = torch.optim.AdamW(model.parameters(), lr=1e-3, weight_decay=1e-4)
    data = [torch.from_numpy(s).to(device) for s in songs]
    # every (song, i) where bars i-k .. i+k exist: context before i, the bar i, context after
    idx = [(s, i) for s, x in enumerate(songs) for i in range(k, len(x) - k)]
    for ep in range(epochs):
        order = rng.permutation(len(idx))
        total = 0.0
        for b0 in range(0, len(order), batch):
            pick = [idx[j] for j in order[b0 : b0 + batch]]
            if len(pick) < 4:
                continue
            before = torch.stack([data[s][i - k : i] for s, i in pick])  # (B, k, steps, D)
            here = torch.stack([data[s][i] for s, i in pick])
            after = torch.stack([data[s][i + 1 : i + 1 + k] for s, i in pick])
            prev = torch.stack([data[s][i - 1] for s, i in pick])
            B = len(pick)
            emb = model.bar(torch.cat([before.flatten(0, 1), here, after.flatten(0, 1), prev]))
            e_before = emb[: B * k].view(B, k, -1)
            e_here = emb[B * k : B * k + B]
            e_after = emb[B * k + B : B * k + B + B * k].view(B, k, -1)
            e_prev = emb[-B:]
            # forward: bars i-k..i-1 predict bar i; backward: bars i+1..i+k (reversed) predict i
            p_f = model.fwd(e_before)
            p_b = model.bwd(torch.flip(e_after, [1]))
            labels = torch.arange(B, device=device)
            ce = torch.nn.functional.cross_entropy
            loss = ce(p_f @ e_here.T / temp, labels) + ce(p_b @ e_here.T / temp, labels)
            # keep a bar's own neighbours apart from random bars too (a mild extra signal)
            loss = loss + 0.5 * ce(e_prev @ e_here.T / temp, labels)
            opt.zero_grad()
            loss.backward()
            opt.step()
            total += float(loss.detach()) * B
        if ep % 5 == 0 or ep == epochs - 1:
            log(f"  epoch {ep + 1}/{epochs}: loss {total / max(1, len(idx)):.3f}")
    model.eval()
    model.k = k
    return model


def save_model(model, path: Path) -> None:
    import torch

    dim = model.bar.conv[0].in_channels
    torch.save({"state": model.state_dict(), "dim": dim, "k": model.k}, path)


def load_model(path: Path, device: str | None = None):
    import torch

    device = device or ("cuda" if torch.cuda.is_available() else "cpu")
    z = torch.load(path, map_location=device, weights_only=True)
    model = _nets(z["dim"]).to(device)
    model.load_state_dict(z["state"])
    model.eval()
    model.k = z["k"]
    return model


def embed(model, bars: np.ndarray):
    import torch

    dev = next(model.parameters()).device
    with torch.no_grad():
        return model.bar(torch.from_numpy(bars).to(dev))


def jump_score(model, bars: np.ndarray, from_bar: int, to_bar: int, k: int = K, emb=None) -> float:
    """How well a jump continues the music: bar `to_bar` after the bars before `from_bar`, and
    bar `from_bar - 1` before the bars from `to_bar` (mean cosine similarity, -1 to 1)."""
    import torch

    n = len(bars)
    if not (k <= from_bar <= n and 1 <= to_bar <= n - k):
        return float("nan")
    e = emb if emb is not None else embed(model, bars)
    with torch.no_grad():
        f = model.fwd(e[from_bar - k : from_bar][None])[0]
        b = model.bwd(torch.flip(e[to_bar : to_bar + k], [0])[None])[0]
        return float(0.5 * (f @ e[to_bar] + b @ e[from_bar - 1]))


# ── evaluation ───────────────────────────────────────────────────────────────────────────────


def auc(pos, neg) -> float:
    """Chance a random positive scores above a random negative (ties count half)."""
    pos, neg = np.asarray(pos, float), np.asarray(neg, float)
    if not len(pos) or not len(neg):
        return float("nan")
    gt = (pos[:, None] > neg[None, :]).mean()
    eq = (pos[:, None] == neg[None, :]).mean()
    return float(gt + 0.5 * eq)


def spearman(x, y) -> float:
    from scipy.stats import spearmanr

    r = spearmanr(x, y).statistic
    return float(r) if np.isfinite(r) else float("nan")


def _labels(folder: Path, eval_dir: Path) -> dict[str, list[dict]]:
    """Rated jumps: the owner's (jump_feedback.csv's rating) and Gemini's round 1 and round 2."""
    from saics import gemini_jumps as G

    owner = []
    p = Path(folder) / ".saics" / "jump_feedback.csv"
    if p.exists():
        with p.open(encoding="utf-8") as f:
            for r in csv.reader(line for line in f if not line.startswith("#")):
                try:
                    owner.append({"file": G._norm(r[1]), "from_s": float(r[2]), "to_s": float(r[3]),
                                  "rating": float(r[5])})  # fmt: skip
                except (IndexError, ValueError):
                    continue
    gem = [{"file": g["file"], "from_s": g["from_s"], "to_s": g["to_s"],
            "rating": g["gemini_rating"]}
           for g in G._read_flags(Path(folder) / ".saics" / G.OUT_FILE)]  # fmt: skip
    st_p = Path(eval_dir) / "results" / "gemini_adaptive" / "state.json"
    gem2 = []
    if st_p.exists():
        for j in json.loads(st_p.read_text("utf-8"))["jumps"]:
            for t in j["tries"]:
                if t.get("rating") is not None and t.get("clip"):  # round 2's own ratings
                    gem2.append({"file": G._norm(j["file"]), "from_s": j["from_s"],
                                 "to_s": j["to_s"] + t["off_ms"] / 1000,
                                 "rating": t["rating"]})  # fmt: skip
    return {"owner": owner, "gemini round 1": gem, "gemini round 2": gem2}


def evaluate(folder: Path, eval_dir: Path, model=None, log=print) -> Path:
    """Learned score vs the rule score on every rated jump: AUC (5 vs <=2) and Spearman."""

    from saics import gemini_jumps as G

    folder, eval_dir = Path(folder), Path(eval_dir)
    out = work_dir(eval_dir)
    if model is None:
        model = load_model(out / "model.pt")
    songs = load_songs(eval_dir)
    by_file = {}
    for p in sorted((folder / ".saics" / "tracks").glob("*.json")):
        b = json.loads(p.read_text("utf-8"))
        if p.stem in songs:
            by_file[G._norm(b["track"]["file"])] = (p.stem, b)
    embs: dict = {}
    lines = ["# Learned jump points (experiment A): results", "",
             "Learned = the model's score; rule = the score the bundle's jump finder gave the same "
             "jump (rated jumps the finder didn't propose have no rule score). AUC: chance a 5 "
             "scores above a 2-or-below (0.5 = no better than a coin). Spearman: rank agreement "
             "with the 1-5 ratings.", "",
             "| ratings | jumps | 5s | <=2s | AUC learned | AUC rule | Spearman learned "
             "| Spearman rule |",
             "|---|---|---|---|---|---|---|---|"]  # fmt: skip
    for name, rows in _labels(folder, eval_dir).items():
        got = []
        for r in rows:
            hit = by_file.get(r["file"])
            if not hit:
                continue
            sid, b = hit
            bars, db = songs[sid]
            if sid not in embs:
                embs[sid] = embed(model, bars)
            f, t = bar_at(db, r["from_s"]), bar_at(db, r["to_s"])
            ls = jump_score(model, bars, f, t, model.k, embs[sid])
            beats = b.get("beats") or []
            rule = next((j["score"] for j in b.get("jumps") or []
                         if max(j["from_beat"], j["to_beat"]) < len(beats)
                         and abs(beats[j["from_beat"]] - r["from_s"]) < 0.3
                         and abs(beats[j["to_beat"]] - r["to_s"]) < 0.3), float("nan"))  # fmt: skip
            if np.isfinite(ls):
                got.append((r["rating"], ls, rule))
        if not got:
            continue
        g = np.asarray(got, float)
        five, low = g[g[:, 0] >= 5], g[g[:, 0] <= 2]
        has_rule = np.isfinite(g[:, 2])
        rg = g[has_rule]
        r5, rl = rg[rg[:, 0] >= 5], rg[rg[:, 0] <= 2]
        lines.append(
            f"| {name} | {len(g)} | {len(five)} | {len(low)} | {auc(five[:, 1], low[:, 1]):.2f} | "
            f"{auc(r5[:, 2], rl[:, 2]):.2f} (of {len(rg)}) | {spearman(g[:, 0], g[:, 1]):.2f} | "
            f"{spearman(rg[:, 0], rg[:, 2]):.2f} |"
        )
    lines += ["", "Nothing here changes the app, the website or the bundles."]
    rep = out / "report.md"
    rep.write_text("\n".join(lines) + "\n", "utf-8")
    log("\n".join(lines))
    return rep


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m saics.lab.learned_jumps")
    ap.add_argument("step", choices=["features", "train", "evaluate"])
    ap.add_argument("folder", type=Path)
    ap.add_argument("--eval-dir", type=Path, default=Path("eval"))
    ap.add_argument("--epochs", type=int, default=30)
    ap.add_argument("--workers", type=int, default=4)
    a = ap.parse_args(argv)
    if a.step == "features":
        features(a.folder, a.eval_dir, a.workers)
    elif a.step == "train":
        songs = load_songs(a.eval_dir)
        print(f"{len(songs)} songs, {sum(len(b) for b, _ in songs.values())} bars", flush=True)
        model = train(
            [b for b, _ in songs.values()], epochs=a.epochs, log=lambda *x: print(*x, flush=True)
        )
        save_model(model, work_dir(a.eval_dir) / "model.pt")
        evaluate(a.folder, a.eval_dir, model)
    else:
        evaluate(a.folder, a.eval_dir)
    return 0


if __name__ == "__main__":
    sys.exit(main())
