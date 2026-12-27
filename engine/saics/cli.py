"""`saics` command line: triage | analyze | render | eval."""

import argparse
import sys


def _not_yet(phase: str):
    def run(_args) -> int:
        print(f"not implemented yet (planned in {phase}; see PLAN.md)", file=sys.stderr)
        return 2

    return run


def _triage(args) -> int:
    from saics.triage import run_triage

    return run_triage(args)


def _jumps(args) -> int:
    from pathlib import Path

    from saics.analysis import recompute_jumps

    only = None
    if args.only:
        lines = Path(args.only).read_text(encoding="utf-8-sig").splitlines()
        only = {
            ln.strip().replace("\\", "/") for ln in lines if ln.strip() and not ln.startswith("#")
        }
    recompute_jumps(Path(args.folder), only)
    return 0


def _portals(args) -> int:
    from pathlib import Path

    from saics.portals import write_graph
    from saics.seams import measure_folder

    measure_folder(args.folder)
    write_graph(Path(args.folder))
    return 0


def _jukebox_index(args) -> int:
    from saics.jukebox import write_index
    from saics.mixwalk import load_walk_graph

    idx = write_index(args.folder, load_walk_graph(args.folder))
    print(f"wrote .saics/jukebox.json ({len(idx.tracks)} songs)")
    return 0


def _plan(args) -> int:
    from saics import jukebox
    from saics.mixwalk import load_walk_graph
    from saics.portals import read_graph

    graph = load_walk_graph(args.folder)
    files = {tid: t.file for tid, t in read_graph(args.folder).tracks.items()}
    try:
        pins = {}
        for p in args.pin:
            name, _, slot = p.rpartition("=")
            pins[int(slot)] = jukebox.resolve_pin(name, files)
        plan = jukebox.plan_queue(graph, pins, args.completions)
    except ValueError as e:
        print(f"error: {e}")
        return 2
    for line in jukebox.format_plan(plan, graph, files):
        print(line)
    if args.simulate:
        for e in jukebox.jukebox_path(graph, plan, args.simulate, args.completions):
            print(
                f"slot {e['slot']}: {e['kind']} @bar {e['at']} -> "
                f"{files.get(e['to'], e['to'])} bar {e['to_bar']}"
            )
    return 0


def _analyze(args) -> int:
    from saics.analysis import run_analyze

    rc = run_analyze(args)
    if rc == 0 and not args.no_lyrics:
        rc = _lyrics(argparse.Namespace(folder=args.folder, force=False))
    if rc == 0 and not args.no_covers:
        rc = _covers(argparse.Namespace(folder=args.folder, force=False))
    return rc


def _covers(args) -> int:
    from pathlib import Path

    from saics.covers import CoverClient, CoverUnavailable, fetch_covers

    try:
        counts = fetch_covers(Path(args.folder), CoverClient(), force=args.force)
    except CoverUnavailable as e:
        print(f"covers stopped (run again to carry on): {e}", file=sys.stderr)
        return 1
    print(", ".join(f"{k} {v}" for k, v in counts.items()))
    return 0


def _lyrics(args) -> int:
    from pathlib import Path

    import saics.lyrics_extras as lx
    from saics.lyrics import Lrclib, fetch

    counts = fetch(Path(args.folder), Lrclib(), force=args.force)
    if getattr(args, "listen", False):
        from saics.lyrics_heard import listen

        listen(Path(args.folder))
        listen(Path(args.folder), have=True)  # to check the timing of the lyrics there are
    if getattr(args, "languages", False):
        from saics.lyrics_heard import listen

        listen(Path(args.folder), mixed=True)
    if (Path(args.folder) / ".saics" / "heard").is_dir():
        from saics.lyrics_by_ear import add_languages, apply, fix_edits, fix_timing

        fix_timing(Path(args.folder))
        fix_edits(Path(args.folder), Lrclib())
        heard = apply(Path(args.folder), Lrclib(), force=args.force)
        add_languages(Path(args.folder))
        counts.update({k: v for k, v in heard.items() if k == "stopped"})
    if not getattr(args, "no_extras", False):
        ask = None  # Gemini through the owner's agy
        if getattr(args, "no_gemini", False):

            def ask(*_a, **_k):
                raise lx.ExtrasUnavailable("--no-gemini")

        lx.make_extras(Path(args.folder), ask=ask, backup=lx.rules_backup,
                       force=getattr(args, "force_extras", False))  # fmt: skip
    return 1 if "stopped" in counts else 0


def _sync_phone(args) -> int:
    from pathlib import Path

    from saics.phone_sync import sync

    r = sync(Path(args.folder), args.device_path, dry_run=args.dry_run)
    return 1 if "stopped" in r or r["failed"] else 0


def _undo_moves(args) -> int:
    from saics.consolidate import undo

    for rec in undo(args.manifest):
        print(f"restored {rec['source']}")
    return 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="saics", description="SAICS v6 analysis engine")
    sub = p.add_subparsers(dest="command", required=True)

    t = sub.add_parser("triage", help="classify files (report-only unless --apply)")
    t.add_argument("folder")
    t.add_argument("--out", default="triage_report.csv", help="CSV path (default: ./)")
    t.add_argument("--workers", type=int, default=4)
    t.add_argument("--limit", type=int, default=0, help="only the first N files (debugging)")
    t.add_argument(
        "--groups-file",
        default=None,
        help="group overrides CSV (default: <folder>/.saics/groups_overrides.csv)",
    )
    t.add_argument(
        "--apply",
        action="store_true",
        help="move files of --classes (read from --out report) into _set_aside/",
    )
    t.add_argument("--classes", default="", help="comma list for --apply, e.g. long,duplicate")
    t.add_argument("--undo", action="store_true", help="restore everything --apply moved")
    t.set_defaults(func=_triage)

    u = sub.add_parser("undo-moves", help="put files recorded in a move manifest back")
    u.add_argument("manifest")
    u.set_defaults(func=_undo_moves)

    jp = sub.add_parser("jumps", help="re-run jump finding from cached features (fast)")
    jp.add_argument("folder")
    jp.add_argument("--only", default="", help="file listing songs to update")
    jp.set_defaults(func=_jumps)

    pg = sub.add_parser("portals", help="find cross-song portals: writes .saics/portals.json")
    pg.add_argument("folder")
    pg.set_defaults(func=_portals)

    jx = sub.add_parser("jukebox-index", help="write .saics/jukebox.json (Jukebox per-song facts)")
    jx.add_argument("folder")
    jx.set_defaults(func=_jukebox_index)

    pl = sub.add_parser("plan", help="plan a Jukebox queue with pinned songs and print it")
    pl.add_argument("folder")
    pl.add_argument("--pin", action="append", default=[], help='"<part of file name>=<slot>"')
    pl.add_argument("--completions", type=int, default=2)
    pl.add_argument("--simulate", type=int, default=0, help="also simulate this many songs")
    pl.set_defaults(func=_plan)

    a = sub.add_parser("analyze", help="write <folder>/.saics/ analysis bundles")
    a.add_argument("folder")
    a.add_argument(
        "--triage",
        default="triage_report.csv",
        help="triage report: classes + song groups (default: ./triage_report.csv)",
    )
    a.add_argument("--workers", type=int, default=3, help="processes (each loads the models)")
    a.add_argument("--limit", type=int, default=0)
    a.add_argument("--only", default="", help="file listing songs to (re)analyse first")
    a.add_argument("--no-lyrics", action="store_true", help="skip the LRCLIB lyrics step")
    a.add_argument("--no-covers", action="store_true", help="skip the cover download step")
    a.set_defaults(func=_analyze)

    ly = sub.add_parser("lyrics", help="fetch synced lyrics from LRCLIB into .saics/lyrics/")
    ly.add_argument("folder")
    ly.add_argument("--force", action="store_true", help="look up songs already in the index")
    ly.add_argument("--force-extras", action="store_true",
                    help="remake romanised and English lyrics even if up to date")  # fmt: skip
    ly.add_argument("--no-gemini", action="store_true",
                    help="romanise by rules only (no English); Gemini isn't asked")  # fmt: skip
    ly.add_argument("--no-extras", action="store_true",
                    help="only fetch; no romanised or English lyrics")  # fmt: skip
    ly.add_argument("--listen", action="store_true",
                    help="songs without lyrics: write them down; time the rest by ear")  # fmt: skip
    ly.add_argument("--languages", action="store_true",
                    help="listen again to songs that may have a second language")  # fmt: skip
    ly.set_defaults(func=_lyrics)

    cv = sub.add_parser("covers", help="download album covers into .saics/covers/ (iTunes, Deezer)")
    cv.add_argument("folder")
    cv.add_argument("--force", action="store_true", help="look up songs already in the index")
    cv.set_defaults(func=_covers)

    sp = sub.add_parser("sync-phone", help="copy .saics (library, bundles, lyrics) to the phone")
    sp.add_argument("folder")
    sp.add_argument("--device-path", default="/sdcard/Music/songs")
    sp.add_argument("--dry-run", action="store_true")
    sp.set_defaults(func=_sync_phone)

    r = sub.add_parser("render", help="offline Forever render of one song (+ jump log)")
    r.add_argument("folder", help="music folder (with .saics/)")
    r.add_argument("file", help="song, relative to the music folder")
    r.add_argument("--minutes", type=float, default=7.0)
    r.add_argument("--seed", type=int, default=0)
    r.add_argument("--out", default="forever.mp3")
    r.set_defaults(func=_render)

    e = sub.add_parser("eval", help="listening-test harness")
    e.add_argument(
        "action",
        choices=[
            "build",
            "build2",
            "build2b",
            "build3",
            "build3c",
            "build4",
            "build5",
            "report",
            "feedback",
        ],  # fmt: skip
    )
    e.add_argument("folder", nargs="?", default="", help="music folder (build)")
    e.add_argument("--set", default="eval/set.txt", help="songs to evaluate, one per line")
    e.add_argument("--eval-dir", default="eval", help="clips/, results/, report.md live here")
    e.add_argument("--per-song", type=int, default=10)
    e.set_defaults(func=_eval)
    return p


def _render(args) -> int:
    import json
    from pathlib import Path

    from saics.render import render_forever, write_audio
    from saics.schema import TrackBundle

    folder = Path(args.folder)
    lib = json.loads((folder / ".saics" / "library.json").read_text("utf-8"))
    rel = args.file.replace("\\", "/")
    tid = next((t["id"] for t in lib["tracks"] if t["file"] == rel), None)
    if tid is None:
        print(f"no analysis bundle for {rel}", file=sys.stderr)
        return 2
    b = TrackBundle.model_validate_json(
        (folder / ".saics" / "tracks" / f"{tid}.json").read_text("utf-8")
    )
    y, sr, log = render_forever(folder / rel, b, args.minutes, args.seed)
    write_audio(args.out, y, sr)
    for e in log:
        print(f"{e['at_s']:7.1f}s  {e['from']} -> {e['to']}  ({e['kind']})")
    return 0


def _eval(args) -> int:
    from saics.evaluation import run_eval

    return run_eval(args)


def main(argv=None) -> int:
    # Windows consoles default to a legacy code page; song titles (Japanese, emoji, ...) must
    # never crash a long batch just by being logged.
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except (AttributeError, ValueError):
            pass
    args = build_parser().parse_args(argv)
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
