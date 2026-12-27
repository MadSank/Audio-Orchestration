"""Train and export the network of saics.singing (is somebody singing?), made on 2026-12-28.

The teacher is the PC's own analysis: `vocal_activity` per beat, from the voice Demucs separates.
The input is the picture the beat model uses (lite.log_mel), so a phone gets it for nothing.
Run from `engine/` in the venv; about 25 minutes, 7 of them on the graphics card:

    python tools/train_singing.py pictures <MusicFolder> <work>
        one file per song, about 1.5 GB in all
    python tools/train_singing.py train <work>
        voice.pt, and voice_oof.npz: each song judged by a network that never heard it, or
        another version of it (that is what the evaluation uses)
    python tools/train_singing.py export <work> <out.onnx>
"""

import json
import os
import subprocess
import sys
from pathlib import Path

import numpy as np
import torch
from torch import nn

from saics import lite
from saics.singing import HOP, SPREAD, per_beat, singing

SUNG = 0.3  # portals.VOCAL_EDGE_MAX: above this the PC calls a beat sung
CROP = 1500


class Net(nn.Module):
    """(1, T, 128), already centred and scaled (saics.singing) -> (1, T // HOP) logits."""

    def __init__(self, c: int = 24):
        super().__init__()

        def look(i, o, pool):
            return nn.Sequential(
                nn.Conv2d(i, o, 3, padding=1, bias=False), nn.BatchNorm2d(o), nn.ReLU(),
                nn.MaxPool2d(pool),
            )  # fmt: skip

        def listen(i, o, d):
            return nn.Sequential(
                nn.Conv1d(i, o, 3, padding=d, dilation=d, bias=False), nn.BatchNorm1d(o), nn.ReLU()
            )

        self.f = nn.Sequential(
            look(1, c, (5, 2)), look(c, c, (2, 2)), look(c, 2 * c, (1, 2)),
            look(2 * c, 2 * c, (1, 2)),
        )  # fmt: skip
        self.t = nn.Sequential(
            listen(16 * c, 64, 1), nn.Dropout(0.3), listen(64, 64, 2), listen(64, 64, 4),
            nn.Dropout(0.3), nn.Conv1d(64, 1, 1),
        )  # fmt: skip

    def forward(self, x):
        y = self.f(x.unsqueeze(1))
        return self.t(y.permute(0, 1, 3, 2).flatten(1, 2)).squeeze(1)


def pictures(music: Path, work: Path) -> None:
    out = work / "mel"
    out.mkdir(parents=True, exist_ok=True)
    lib = json.loads((music / ".saics" / "library.json").read_text(encoding="utf-8"))
    for t in lib["tracks"]:
        to, bundle = out / f"{t['id']}.npz", music / ".saics" / "tracks" / f"{t['id']}.json"
        if to.exists() or not bundle.exists():
            continue
        d = json.loads(bundle.read_text(encoding="utf-8"))
        v, b = np.asarray(d["vocal_activity"], np.float32), np.asarray(d["beats"], np.float32)
        if len(v) != len(b) or len(v) < 32:
            continue
        cmd = ["ffmpeg", "-v", "error", "-threads", "1", "-i", str(music / t["file"])]
        cmd += ["-ac", "2", "-ar", "44100", "-f", "f32le", "-"]
        r = subprocess.run(cmd, capture_output=True, check=True)
        y = np.frombuffer(r.stdout, np.float32).reshape(-1, 2).mean(1)
        mel = lite.log_mel(lite.halve(y)).astype(np.float16)
        tmp = out / f"{t['id']}.tmp.npz"
        np.savez(tmp, mel=mel, v=v, b=b, g=t.get("group") or t["id"])
        os.replace(tmp, to)


def load(work: Path) -> list[dict]:
    songs = []
    for p in sorted((work / "mel").glob("*.npz")):
        z = np.load(p)
        m, b, v = z["mel"], z["b"], z["v"]
        n = len(m) // HOP * HOP
        if n < 2000:
            continue
        i = np.searchsorted(b, (np.arange(n // HOP) + 0.5) * HOP / 50) - 1
        ok = (i >= 0) & (i < len(v) - 1)
        y = np.where(ok, v[np.clip(i, 0, None)] > SUNG, 0)
        x = m[:n].astype(np.float32)
        x = ((x - x.mean(0, keepdims=True)) / SPREAD).astype(np.float16)
        songs.append(dict(
            id=p.stem, group=str(z["g"]), mel=m, x=torch.from_numpy(x), b=b, v=v,
            y=torch.from_numpy(y.astype(np.float32)), w=torch.from_numpy(ok.astype(np.float32)),
        ))  # fmt: skip
    return songs


def fit(songs: list[dict], rng, epochs: int = 14) -> Net:
    net = Net().cuda()
    opt = torch.optim.AdamW(net.parameters(), 2e-3, weight_decay=1e-2)
    per = max(1, len(songs) * 6 // 32)
    rate = torch.optim.lr_scheduler.OneCycleLR(opt, 4e-3, total_steps=epochs * per)
    for _ in range(epochs * per):
        xs, ys, ws = [], [], []
        for j in rng.integers(0, len(songs), 32):
            s = songs[j]
            a = int(rng.integers(0, (len(s["x"]) - CROP) // HOP + 1))
            xs.append(s["x"][a * HOP : a * HOP + CROP])
            ys.append(s["y"][a : a + CROP // HOP])
            ws.append(s["w"][a : a + CROP // HOP])
        x, y, w = (torch.stack(q).cuda().float() for q in (xs, ys, ws))
        k = int(rng.integers(0, 100))
        x[:, :, k : k + int(rng.integers(0, 16))] = 0  # a band unheard, so no single one is trusted
        with torch.autocast("cuda", dtype=torch.bfloat16):
            o = net(x)
        loss = nn.functional.binary_cross_entropy_with_logits(o.float(), y, reduction="none")
        loss = (loss * w).sum() / w.sum()
        opt.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(net.parameters(), 1)
        opt.step()
        rate.step()
    return net.eval()


def judge(net: Net, s: dict) -> np.ndarray:
    def run(x):
        with torch.no_grad():
            return net(torch.from_numpy(x)[None].cuda())[0].float().cpu().numpy()

    return per_beat(singing(s["mel"].astype(np.float32), run), s["b"])


def train(work: Path) -> None:
    from sklearn.metrics import roc_auc_score

    torch.manual_seed(0)
    rng = np.random.default_rng(0)
    songs = load(work)
    groups = sorted({s["group"] for s in songs})
    rng.shuffle(groups)
    fold = {g: k % 5 for k, g in enumerate(groups)}
    out = {}
    for k in range(5):
        net = fit([s for s in songs if fold[s["group"]] != k], rng)
        test = [s for s in songs if fold[s["group"]] == k]
        out |= {s["id"]: judge(net, s) for s in test}
        score = roc_auc_score(
            np.concatenate([s["v"] > SUNG for s in test]),
            np.concatenate([out[s["id"]] for s in test]),
        )
        print(f"fold {k}: AUC {score:.3f}", flush=True)
        np.savez(work / "voice_oof.npz", **out)
    torch.save(fit(songs, rng).cpu().state_dict(), work / "voice.pt")


def export(work: Path, path: str) -> None:
    net = Net()
    net.load_state_dict(torch.load(work / "voice.pt", weights_only=True))
    torch.onnx.export(
        net.eval(), (torch.zeros(1, 1200, 128),), path, opset_version=17, dynamo=False,
        input_names=["spect"], output_names=["voice"],
        dynamic_axes={"spect": {1: "frames"}, "voice": {1: "steps"}},
    )  # fmt: skip


if __name__ == "__main__":
    {"pictures": lambda a: pictures(Path(a[0]), Path(a[1])), "train": lambda a: train(Path(a[0])),
     "export": lambda a: export(Path(a[0]), a[1])}[sys.argv[1]](sys.argv[2:])  # fmt: skip
