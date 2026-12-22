"""The Play Store's icon and feature graphic, drawn from the app's own icon, colours and font.

    python docs/public-release/store/make_art.py

Google's sizes (support.google.com/googleplay/android-developer/answer/9866151, read 2026-12-23):
icon 512 x 512, 32-bit PNG, up to 1024 KB; feature graphic 1024 x 500, 24-bit PNG without alpha.
"""

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

HERE = Path(__file__).parent
ASSETS = HERE.parents[2] / "app" / "assets"
NIGHT, GROOVE, PAPER, VERMILION = "#0E0C0A", "#3A332A", "#EEE5D3", "#E8452A"  # app/src/theme/tokens.ts
UP = 4  # drawn this much larger, then reduced: smooth edges


def icon() -> Image.Image:
    return Image.open(ASSETS / "icon.png").convert("RGBA").resize((512, 512), Image.LANCZOS)


def record(d: ImageDraw.ImageDraw, x: float, y: float, r: float) -> None:
    def disc(radius: float, **kw) -> None:
        d.ellipse([(x - radius) * UP, (y - radius) * UP, (x + radius) * UP, (y + radius) * UP], **kw)

    disc(r, fill=NIGHT)
    for g in (0.92, 0.79, 0.66, 0.53):
        disc(r * g, outline=GROOVE, width=round(r * 0.014 * UP))
    disc(r * 0.35, fill=PAPER)
    disc(r * 0.06, fill=NIGHT)


def feature() -> Image.Image:
    """Two records leaving at opposite corners, the words in the middle where Play never crops."""
    im = Image.new("RGB", (1024 * UP, 500 * UP), VERMILION)
    d = ImageDraw.Draw(im)
    record(d, 30, 480, 212)
    record(d, 994, 20, 212)
    font = ImageFont.truetype(str(ASSETS / "fonts" / "ShipporiMincho-ExtraBold.ttf"), 78 * UP)
    for line, y in (("Your songs,", 203), ("without an end", 297)):
        d.text((512 * UP, y * UP), line, font=font, fill=PAPER, anchor="mm")
    return im.resize((1024, 500), Image.LANCZOS)


if __name__ == "__main__":
    icon().save(HERE / "icon-512.png", optimize=True)
    feature().save(HERE / "feature-1024x500.png", optimize=True)
