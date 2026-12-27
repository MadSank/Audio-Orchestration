"""Copy the `.saics` files the phone reads to the phone's copy of the music folder, over adb.

Only an allow-list is pushed (library, bundles, portals, lyrics); files the phone writes itself
(the override CSVs) and PC-only caches are never touched. Deletes happen only for pushed files
that are gone on the PC, and only inside `<device folder>/.saics/`. Audio is never touched.

    saics sync-phone "<MusicFolder>" [--device-path /sdcard/Music/songs] [--dry-run]
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
from pathlib import Path

STATE = "phone_sync.json"
FILES = {"library.json", "portals.json", "jukebox.json"}
DIRS = ("tracks/", "lyrics/", "covers/")


def adb_path() -> str:
    """adb on PATH, else the Android SDK's platform-tools (Android Studio's default place)."""
    found = shutil.which("adb")
    if found:
        return found
    roots = [os.environ.get("ANDROID_HOME"), os.environ.get("ANDROID_SDK_ROOT")]
    if os.environ.get("LOCALAPPDATA"):
        roots.append(str(Path(os.environ["LOCALAPPDATA"]) / "Android" / "Sdk"))
    for r in filter(None, roots):
        for name in ("adb.exe", "adb"):
            cand = Path(r) / "platform-tools" / name
            if cand.exists():
                return str(cand)
    return "adb"


def _wanted(rel: str) -> bool:
    if rel.endswith(".tmp") or ".." in rel.split("/"):
        return False
    return rel in FILES or rel.startswith(DIRS)


def plan_sync(local_saics: Path, state: dict) -> tuple[list[str], list[str]]:
    """(to_push, to_delete), paths relative to `.saics/`: pushed when new or its (size,
    mtime_ns) differs from `state`; deleted when in `state` but gone locally."""
    local_saics = Path(local_saics)
    now = {}
    for p in local_saics.rglob("*"):
        if p.is_file():
            rel = p.relative_to(local_saics).as_posix()
            if _wanted(rel):
                st = p.stat()
                now[rel] = [st.st_size, st.st_mtime_ns]
    push = sorted(r for r, v in now.items() if list(state.get(r) or []) != v)
    delete = sorted(r for r in state if r not in now and _wanted(r))
    return push, delete


def sync(folder: Path, device_path: str = "/sdcard/Music/songs", run=subprocess.run,
         dry_run: bool = False, log=print) -> dict:  # fmt: skip
    folder = Path(folder)
    s = folder / ".saics"
    dev = device_path.rstrip("/") + "/.saics"
    res = {"pushed": 0, "deleted": 0, "unchanged": 0, "failed": 0}

    exe = adb_path() if run is subprocess.run else "adb"

    def adb(*args):
        return run([exe, *args], capture_output=True, text=True, encoding="utf-8", errors="replace")

    try:
        st = adb("get-state")
    except FileNotFoundError:
        res["stopped"] = "adb not found: install Android platform-tools and put adb on PATH"
        log(res["stopped"])
        return res
    if st.returncode != 0 or st.stdout.strip() != "device":
        res["stopped"] = ("no phone ready over USB (adb get-state: "
                          f"{st.stdout.strip() or st.stderr.strip() or 'none'}); "
                          "connect it and allow USB debugging")  # fmt: skip
        log(res["stopped"])
        return res
    if adb("shell", "ls", f'"{device_path}"').returncode != 0:
        res["stopped"] = f"{device_path} not found on the phone: pass --device-path"
        log(res["stopped"])
        return res
    state_p = s / STATE
    state = json.loads(state_p.read_text("utf-8")) if state_p.exists() else {}
    if state and adb("shell", "ls", f'"{dev}/library.json"').returncode != 0:
        log("this phone has no analysis yet: sending all of it")  # a new phone, or an emptied one
        state = {}
    push, delete = plan_sync(s, state)
    total = len([p for p in s.rglob("*") if p.is_file() and _wanted(p.relative_to(s).as_posix())])
    res["unchanged"] = total - len(push)
    if dry_run:
        res["pushed"], res["deleted"] = len(push), len(delete)
        log(f"dry run: would push {len(push)}, delete {len(delete)}, {res['unchanged']} unchanged")
        return res
    for rel in push:
        src = s / rel
        if adb("push", str(src), f"{dev}/{rel}").returncode == 0:
            stt = src.stat()
            state[rel] = [stt.st_size, stt.st_mtime_ns]
            res["pushed"] += 1
        else:
            res["failed"] += 1
            log(f"  push failed: {rel}")
    for rel in delete:
        if adb("shell", "rm", "-f", f'"{dev}/{rel}"').returncode == 0:
            state.pop(rel, None)
            res["deleted"] += 1
    tmp = state_p.with_name(STATE + ".tmp")
    tmp.write_text(json.dumps(state, indent=0), "utf-8")
    os.replace(tmp, state_p)
    log(f"phone: pushed {res['pushed']}, deleted {res['deleted']}, {res['unchanged']} unchanged"
        + (f", {res['failed']} failed" if res["failed"] else ""))  # fmt: skip
    return res
