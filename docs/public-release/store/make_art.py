"""The Play Store's icon and feature graphic, drawn from the app's own icon, colours and font.

    engine/.venv/Scripts/python docs/public-release/store/make_art.py

Google's sizes (support.google.com/googleplay/android-developer/answer/9866151, read 2026-12-23):
icon 512 x 512, 32-bit PNG, up to 1024 KB; feature graphic 1024 x 500, 24-bit PNG without alpha.
"""

import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
ROOT = HERE.parents[2]
ASSETS = ROOT / "app" / "assets"
sys.path.insert(0, str(ROOT / "app" / "tools" / "art"))
import unwound_icon as art  # noqa: E402

W, H, UP = 1024, 500, 3  # drawn this much larger, then reduced: smooth edges


def icon() -> Image.Image:
    return Image.open(ASSETS / "icon.png").convert("RGBA").resize((512, 512), Image.LANCZOS)


def feature() -> Image.Image:
    """The icon's label on the right; its thread comes off and runs under the words to the light."""
    unit = 250 * UP  # pixels per unit of the icon
    at = np.array([812, 224]) * UP
    base = Image.new("RGB", (W * UP, H * UP), art.NIGHT)
    light = np.zeros((H * UP, W * UP, 3), np.float32)
    art.label(ImageDraw.Draw(base), at, unit)
    n = 520
    u = np.linspace(0, 1, n)
    v = np.linspace(0, 1, n)[1:]
    for k in range(art.STRANDS):
        f = k / (art.STRANDS - 1) - 0.5
        # Round the label once and a bit, ending under it on the way left.
        a = np.radians(100 - 20 + 370 * u)
        r = (
            art.LABEL
            + 0.002
            + (0.05 + 0.20 * u + 0.17 * f * np.minimum(1, u * 2)) * np.minimum(1, u * 3) ** 1.5
        )
        coil = at + unit * np.stack([np.cos(a), np.sin(a)], 1) * r[:, None]
        x0, y0 = coil[-1]
        x1 = 92 * UP
        x = x0 + (x1 - x0) * v
        spread = f * 62 * UP * (1 - v) ** 0.8 * (1 + 0.5 * np.sin(np.pi * v))
        mid = (
            (at[1] + unit * (art.LABEL + 0.25)) - 6 * UP * np.sin(2 * np.pi * v * 1.15) - 6 * UP * v
        )
        wave = 9 * UP * np.sin(7 * v + k * 1.9) * np.sin(np.pi * v)
        run = np.stack([x, y0 + (mid + spread + wave - y0) * np.minimum(1, v * 5) ** 1.2], 1)
        q, s = np.concatenate([coil, run]), np.concatenate([u * 0.42, 0.42 + 0.58 * v])
        warm = art.mix(
            art.RED * 0.95, art.PAPER * 0.8, (s - 0.18) * 1.35 + (0.2 if k % 3 == 1 else 0)
        )
        near = np.exp(-(1 - s) / 0.2)[:, None]
        b = (0.55 + 0.5 * near) * (0.18 + 0.82 * np.clip(s / 0.1, 0, 1))[:, None]
        art.strand(light, q, (warm * (1 - near) + art.HOT * near) * b, round(0.0125 * unit))
    end = np.array(
        [92 * UP, (at[1] + unit * (art.LABEL + 0.25)) - 6 * UP * np.sin(2.3 * np.pi) - 6 * UP]
    )
    art.point(light, end, unit, (-0.42, -0.08), np.random.default_rng(4))
    im = art.develop(base, light, UP).resize((W * 2, H * 2), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    font = ImageFont.truetype(str(ASSETS / "fonts" / "Archivo-W112.ttf"), 67 * 2)
    for line, y in (("Your songs,", 166), ("without an end", 244)):
        d.text((64 * 2, y * 2), line, font=font, fill="#EEE5D3", anchor="ls")
    return im.resize((W, H), Image.LANCZOS)


if __name__ == "__main__":
    icon().save(HERE / "icon-512.png", optimize=True)
    feature().save(HERE / "feature-1024x500.png", optimize=True)
