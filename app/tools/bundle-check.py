"""What is really inside a built app, before it goes to the Play Store.

    python app/tools/bundle-check.py [file.aab or .apk ...] [--private WORD ...]

Fails on: a damaged file, music or lyrics inside, 64-bit libraries not ready for 16 KB pages, this
PC's home folder, iTunes addresses (Apple's terms), or any --private word (say, your email;
it is only searched for, never printed). A store bundle (.aab) also fails when it is unsigned or
signed with the debug key: Play refuses both. Default: the last release bundle.
"""

import re
import struct
import sys
import zipfile
from pathlib import Path

DEFAULT = Path(__file__).parents[1] / "android/app/build/outputs/bundle/release/app-release.aab"
PAGE = 16384


def page_size(elf: bytes) -> int:
    """The smallest alignment of a 64-bit library's loadable parts."""
    (table,) = struct.unpack("<Q", elf[32:40])
    size, count = struct.unpack("<HH", elf[54:58])
    parts = [elf[table + i * size : table + (i + 1) * size] for i in range(count)]
    return min(
        struct.unpack("<Q", p[48:56])[0] for p in parts if struct.unpack("<I", p[:4])[0] == 1
    )


def signing(z: zipfile.ZipFile) -> list:
    """What Play would refuse about a bundle's signature."""
    certs = [n for n in z.namelist() if re.match(r"META-INF/[^/]+\.(RSA|DSA|EC)$", n, re.I)]
    if not certs:
        return ["not signed: Play needs it signed with the upload key"]
    if any(b"Android Debug" in z.read(n) for n in certs):
        return [
            "signed with the debug key: the SAICS_UPLOAD_* lines weren't found when it was built"
            " (see plugins/withReleaseSigning.js)"
        ]
    return []


def check(path: Path, private: list) -> list:
    home = Path.home().as_posix()
    words = {
        "the home folder": [home, home.replace("/", "\\")],
        "iTunes": ["itunes.apple.com", "mzstatic.com"],
    }
    words |= {f"private word {i + 1}": [w] for i, w in enumerate(private)}
    spelled = {k: [w.encode(e) for w in v for e in ("utf-8", "utf-16le")] for k, v in words.items()}
    bad = []
    with zipfile.ZipFile(path) as z:
        if z.testzip():
            bad.append(f"damaged: {z.testzip()}")
        if path.suffix.lower() == ".aab":
            bad += signing(z)
        for name in z.namelist():
            if re.search(r"\.(mp3|flac|m4a|ogg|opus|wav|lrc)$", name, re.I):
                bad.append(f"music or lyrics: {name}")
            data = z.read(name)
            if name.endswith(".so") and data[:5] == b"\x7fELF\x02" and page_size(data) < PAGE:
                bad.append(f"not ready for 16 KB pages: {name}")
            bad += [
                f"{what} is in {name}" for what, w in spelled.items() if any(x in data for x in w)
            ]
    return bad


def main(args: list) -> int:
    cut = args.index("--private") if "--private" in args else len(args)
    failed = 0
    for path in [Path(a) for a in args[:cut]] or [DEFAULT]:
        bad = check(path, args[cut + 1 :])
        failed += len(bad)
        print(
            f"{path.name}, {path.stat().st_size / 1e6:.0f} MB: {len(bad)} problems",
            *bad,
            sep="\n  ",
        )
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
