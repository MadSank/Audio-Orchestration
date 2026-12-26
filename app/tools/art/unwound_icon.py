"""The app's icon (picked by the owner 2026-12-26): the red label is wound from thread, and the song, a point of
light, pulls it loose. Draws it and puts it everywhere: the phone app, the website's files, the store's icon.

    engine/.venv/Scripts/python app/tools/art/unwound_icon.py

Units: a launcher's circle has radius 1, its centre is 0,0, and y goes down. The picture is 3 wide: Android's
adaptive icons are 108 wide, of which the middle 72 show.
"""

from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import gaussian_filter

ROOT = Path(__file__).resolve().parents[3]
ASSETS, WEB = ROOT / "app" / "assets", ROOT / "desktop" / "public" / "icons"
STORE = ROOT / "docs" / "public-release" / "store"
RES = ROOT / "app" / "android" / "app" / "src" / "main" / "res"  # git ignores it, builds read it

N, SS = 1024, 3  # the picture's size, and how much larger it is drawn
M, K = N * SS, N * SS / 3.0  # pixels, and pixels per unit
NIGHT, HOLE = (6, 5, 4), (6, 5, 4)
RED, PAPER, GOLD = (np.array(c) / 255 for c in [(240, 72, 42), (238, 229, 211), (255, 150, 60)])
HOT = np.array([1.0, 0.27, 0.12])  # a strand the light has just passed
LABEL, STRANDS, END = 0.43, 11, np.radians(655)  # the label's radius; where the light is


def px(p):
    return np.asarray(p) * K + M / 2


def mix(a, b, t):
    t = np.clip(t, 0, 1)[:, None]
    return a * (1 - t) + b * t


def disc(d: ImageDraw.ImageDraw, c, r: float, fill) -> None:
    (x, y), r = px(c), r * K
    d.ellipse((x - r, y - r, x + r, y + r), fill=fill)


def thread(u: np.ndarray, k: float) -> np.ndarray:
    """Strand k's path: from the label's edge, round it, and out to the light."""
    ease = u**1.25
    a = np.radians(140 + 515 * u)
    r = LABEL + 0.002 + (0.012 + 0.020 * k) * np.minimum(1, u * 3.2) ** 1.5 * (1 - 0.75 * ease)
    r = r + 0.345 * ease**1.1 + 0.010 * np.sin(11 * u + k * 1.7) * u
    return np.stack([np.cos(a), np.sin(a)], 1) * r[:, None]


def label(d: ImageDraw.ImageDraw, at, unit: float) -> None:
    """The red label, wound from thread. `at` in pixels, `unit` pixels per unit."""

    def ring(r: float, **kw) -> None:
        d.ellipse((at[0] - r * unit, at[1] - r * unit, at[0] + r * unit, at[1] + r * unit), **kw)

    ring(LABEL, fill=tuple(int(v * 255) for v in RED))
    for r in np.linspace(0.12, 0.40, 9):
        ring(r, outline=tuple(int(v * 183) for v in RED), width=int(0.007 * unit))
    ring(0.055, fill=HOLE)


def strand(light: np.ndarray, q: np.ndarray, col: np.ndarray, w: int) -> None:
    """Adds a line of light through the pixels `q`; `col` is its colour at each, 0..1."""
    im = Image.new("RGB", light.shape[1::-1])
    d, r = ImageDraw.Draw(im), (w - 1) / 2
    for i in range(len(q) - 1):
        c, (x, y) = tuple(int(255 * min(1, v)) for v in col[i]), q[i]
        d.line([tuple(q[i]), tuple(q[i + 1])], fill=c, width=w)
        d.ellipse((x - r, y - r, x + r, y + r), fill=c)
    light += np.asarray(im, np.float32) / 255


def point(light: np.ndarray, at, unit: float, on, rng) -> None:
    """The light, and the sparks it throws towards `on`."""
    yy, xx = np.mgrid[0 : light.shape[0], 0 : light.shape[1]].astype(np.float32)
    away = np.hypot(xx - at[0], yy - at[1]) / unit
    light += (np.exp(-((away / 0.06) ** 2))[..., None] * [2.2, 2.09, 1.87]).astype(np.float32)
    light += (np.exp(-away / 0.144)[..., None] * [1, 0.42, 0.16]).astype(np.float32)
    im = Image.new("RGB", light.shape[1::-1])
    d = ImageDraw.Draw(im)
    for _ in range(34):
        t = rng.exponential(0.28)
        x, y = at + unit * (np.asarray(on) * t + rng.normal(0, 0.2 * (0.25 + t), 2))
        r, b = rng.uniform(0.006, 0.017) * unit, rng.uniform(0.4, 1)
        d.ellipse((x - r, y - r, x + r, y + r), fill=tuple(int(255 * v * b) for v in GOLD))
    light += np.asarray(im, np.float32) / 255


def develop(base: Image.Image, light: np.ndarray, ss: int) -> Image.Image:
    """The light and its glow over the picture under it, `ss` times smaller."""
    h, w = light.shape[0] // ss, light.shape[1] // ss
    small = light.reshape(h, ss, w, ss, 3).mean((1, 3))
    glow = sum(gaussian_filter(small, (g, g, 0)) * a for g, a in [(5, 0.45), (18, 0.32), (60, 0.2)])
    under = np.asarray(base.resize((w, h), Image.LANCZOS), np.float32) / 255
    out = under + (1 - np.exp(-(small * 1.35 + glow * 0.8))) * (1 - under)
    return Image.fromarray((np.clip(out, 0, 1) * 255).astype(np.uint8))


def full() -> Image.Image:
    base, light = Image.new("RGB", (M, M), NIGHT), np.zeros((M, M, 3), np.float32)
    label(ImageDraw.Draw(base), px((0, 0)), K)
    u = np.linspace(0, 1, 700)
    for k in range(STRANDS):
        warm = mix(RED * 0.95, PAPER * 0.8, (u - 0.30) * 1.7 + (0.2 if k % 3 == 1 else 0))
        near = np.exp(-(1 - u) / 0.16)[:, None]
        b = (0.62 + 0.45 * near) * (0.18 + 0.82 * np.clip(u / 0.2, 0, 1))[:, None]
        strand(light, px(thread(u, k)), (warm * (1 - near) + HOT * near) * b, round(0.014 * K))
    h = np.array([np.cos(END), np.sin(END)]) * (LABEL + 0.377)
    on = np.array([-np.sin(END), np.cos(END)]) * 0.42
    point(light, px(h), K, on, np.random.default_rng(7))
    return develop(base, light, SS)


def mono() -> Image.Image:
    """One colour, for Android's themed icons: the label, one thick thread, the light."""
    a = Image.new("L", (M, M))
    d = ImageDraw.Draw(a)
    disc(d, (0, 0), 0.34, 255)
    disc(d, (0, 0), 0.075, 0)
    u = np.linspace(0.16, 1, 900)
    for p, t in zip(thread(u, 5), (u - 0.16) / 0.84, strict=True):
        disc(d, p, 0.012 + 0.030 * t, 255)
    disc(d, thread(u, 5)[-1], 0.105, 255)
    out = Image.new("RGBA", (N, N), (255, 255, 255, 0))
    out.putalpha(a.resize((N, N), Image.LANCZOS))
    return out


def crop(im: Image.Image, half: float, size: int) -> Image.Image:
    """The middle of the picture, `half` units each way."""
    a, b = N / 2 - half * N / 3, N / 2 + half * N / 3
    return im.resize((size, size), Image.LANCZOS, box=(a, a, b, b))


def main() -> None:
    im, one = full(), mono()
    back = Image.new("RGB", (N, N), NIGHT)
    im.save(ASSETS / "android-icon-foreground.png")
    back.save(ASSETS / "android-icon-background.png")
    one.save(ASSETS / "android-icon-monochrome.png")
    crop(im, 1.0, 1024).save(ASSETS / "icon.png")
    crop(im, 0.95, 48).save(ASSETS / "favicon.png")
    crop(im, 0.95, 48).save(WEB / "favicon.png")
    for s in (192, 512):  # may be cut to a circle 80% as wide
        crop(im, 1.08, s).save(WEB / f"icon-{s}.png")
    crop(im, 1.0, 512).convert("RGBA").save(STORE / "icon-512.png", optimize=True)
    if not RES.is_dir():
        return
    for dpi, s in (("mdpi", 1), ("hdpi", 1.5), ("xhdpi", 2), ("xxhdpi", 3), ("xxxhdpi", 4)):
        d, old, new = RES / f"mipmap-{dpi}", int(48 * s), int(108 * s)
        flat = crop(im, 1.0, old)
        flat.save(d / "ic_launcher.webp", quality=95)
        m = Image.new("L", (old * 4, old * 4))
        ImageDraw.Draw(m).ellipse((0, 0, old * 4, old * 4), fill=255)
        flat.putalpha(m.resize((old, old), Image.LANCZOS))
        flat.save(d / "ic_launcher_round.webp", quality=95)
        for name, pic in (("foreground", im), ("background", back), ("monochrome", one)):
            pic.resize((new, new), Image.LANCZOS).save(d / f"ic_launcher_{name}.webp", quality=95)


if __name__ == "__main__":
    main()
