"""Cuts the phone's title fonts from the variable Archivo (OFL, experiments/11-unwound): one weight,
six widths, plus the text cut, and writes the letter widths src/fit.ts sets titles by. Needs fonttools
and brotli (engine/.venv has both): engine/.venv/Scripts/python app/tools/make-fonts.py"""
import json
from pathlib import Path

from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

ROOT = Path(__file__).resolve().parents[2]
SRC = ROOT / "experiments/11-unwound/archivo.woff2"
OUT = ROOT / "app/assets/fonts"
CUTS = {f"Archivo-W{w}": (w, 760) for w in (62, 75, 88, 100, 112, 125)} | {"Archivo-Text": (100, 560)}

widths = {}
for name, (wdth, wght) in CUTS.items():
    f = instantiateVariableFont(TTFont(SRC), {"wdth": wdth, "wght": wght})
    f.flavor = None
    for r in f["name"].names:
        if r.nameID in (1, 4, 6, 16):
            r.string = name
    f.save(OUT / f"{name}.ttf")
    if name != "Archivo-Text":
        cmap, hmtx, em = f.getBestCmap(), f["hmtx"], f["head"].unitsPerEm
        widths[name] = [round(hmtx[cmap[c]][0] / em * 1000) for c in range(32, 127)]
body = json.dumps(widths, separators=(",", ":")).replace("],", "],\n")
note = "/** Letter widths (thousandths of the size, characters 32 to 126). Made by tools/make-fonts.py. */\n"
(ROOT / "app/src/fontWidths.ts").write_text(f"{note}export const widths = {body} as const;\n", newline="\n")
print({k: (OUT / f"{k}.ttf").stat().st_size for k in CUTS})
