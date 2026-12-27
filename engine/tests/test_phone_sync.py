import json
import os
import subprocess

from saics import phone_sync as P


def _saics(tmp_path):
    s = tmp_path / ".saics"
    for rel, text in {"library.json": "{}", "portals.json": "[]", "tracks/a.json": "{}",
                      "lyrics/a.lrc": "[00:01.00]x", "lyrics/index.json": "{}", "covers/g1.jpg": "jpg",
                      "features/a.npz": "x", "groups_overrides.csv": "phone edits this",
                      "jump_feedback.csv": "pc only", "lyrics/a.lrc.tmp": "half"}.items():  # fmt: skip
        p = s / rel
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_text(text, "utf-8")
    return tmp_path


class FakeAdb:
    def __init__(self, state="device", has_dir=True, fail_push=()):
        self.state, self.has_dir, self.fail_push, self.calls = state, has_dir, set(fail_push), []

    def __call__(self, cmd, capture_output=True, text=True, **kw):
        self.calls.append(cmd)
        out, rc = "", 0
        if cmd[1:] == ["get-state"]:
            out, rc = (self.state + "\n", 0) if self.state else ("", 1)
        elif cmd[1] == "shell" and cmd[2] == "ls":
            rc = 0 if self.has_dir else 1
        elif cmd[1] == "push" and any(
            cmd[2].replace("\\", "/").endswith(f) for f in self.fail_push
        ):
            rc = 1
        return subprocess.CompletedProcess(cmd, rc, out, "")


def test_plan_pushes_new_and_changed_deletes_gone(tmp_path):
    s = _saics(tmp_path) / ".saics"
    push, delete = P.plan_sync(s, {})
    assert sorted(push) == ["covers/g1.jpg", "library.json", "lyrics/a.lrc", "lyrics/index.json",
                            "portals.json", "tracks/a.json"]  # fmt: skip
    assert delete == []
    st = os.stat(s / "library.json")
    state = {"library.json": [st.st_size, st.st_mtime_ns], "lyrics/old.lrc": [1, 1]}
    push, delete = P.plan_sync(s, state)
    assert "library.json" not in push and delete == ["lyrics/old.lrc"]
    (s / "library.json").write_text('{"changed": 1}', "utf-8")
    assert "library.json" in P.plan_sync(s, state)[0]


def test_never_touches_paths_outside_saics(tmp_path):
    folder = _saics(tmp_path)
    (folder / ".saics" / "phone_sync.json").write_text(json.dumps({"tracks/gone.json": [1, 1]}))
    adb = FakeAdb()
    r = P.sync(folder, "/sdcard/Music/songs", run=adb, log=lambda *a: None)
    assert r["pushed"] == 6 and r["deleted"] == 1
    for c in adb.calls:
        if c[1] == "push":
            assert c[3].startswith("/sdcard/Music/songs/.saics/")
        if c[1] == "shell" and c[2] == "rm":
            assert c[-1].startswith('"/sdcard/Music/songs/.saics/') and ".." not in c[-1]
    assert not any("overrides" in " ".join(c) or "features" in " ".join(c) for c in adb.calls)


def test_dry_run_runs_no_push_or_rm(tmp_path):
    adb = FakeAdb()
    r = P.sync(_saics(tmp_path), run=adb, dry_run=True, log=lambda *a: None)
    assert r["pushed"] == 6
    assert not any(c[1] == "push" or (c[1] == "shell" and c[2] == "rm") for c in adb.calls)
    assert not (tmp_path / ".saics" / "phone_sync.json").exists()


def test_no_device_stops_cleanly(tmp_path):
    msgs = []
    for adb in (FakeAdb(state="unauthorized"), FakeAdb(state=""), FakeAdb(has_dir=False)):
        r = P.sync(_saics(tmp_path), run=adb, log=msgs.append)
        assert r["pushed"] == 0 and "stopped" in r
        assert not any(c[1] == "push" for c in adb.calls)
    assert len(msgs) >= 3


def test_adb_missing_stops_cleanly(tmp_path):
    def gone(cmd, **kw):
        raise FileNotFoundError("adb")

    r = P.sync(_saics(tmp_path), run=gone, log=lambda *a: None)
    assert "stopped" in r and r["pushed"] == 0


def test_state_updated_only_for_successful_pushes(tmp_path):
    folder = _saics(tmp_path)
    r = P.sync(folder, run=FakeAdb(fail_push={"lyrics/a.lrc"}), log=lambda *a: None)
    assert r["pushed"] == 5 and r["failed"] == 1
    state = json.loads((folder / ".saics" / "phone_sync.json").read_text("utf-8"))
    assert "lyrics/a.lrc" not in state and "library.json" in state
    adb = FakeAdb()
    r = P.sync(folder, run=adb, log=lambda *a: None)
    assert r["pushed"] == 1 and r["unchanged"] == 5


def test_cli_sync_phone_parses():
    from saics.cli import build_parser

    a = build_parser().parse_args(["sync-phone", "m", "--device-path", "/x", "--dry-run"])
    assert a.command == "sync-phone" and a.device_path == "/x" and a.dry_run


def test_finds_adb_in_the_android_sdk_when_not_on_path(tmp_path, monkeypatch):
    sdk = tmp_path / "Android" / "Sdk" / "platform-tools"
    sdk.mkdir(parents=True)
    (sdk / "adb.exe").write_text("")
    monkeypatch.setattr(P.shutil, "which", lambda name: None)
    monkeypatch.delenv("ANDROID_HOME", raising=False)
    monkeypatch.delenv("ANDROID_SDK_ROOT", raising=False)
    monkeypatch.setenv("LOCALAPPDATA", str(tmp_path))
    assert P.adb_path() == str(sdk / "adb.exe")
    monkeypatch.setattr(P.shutil, "which", lambda name: "C:/tools/adb.exe")
    assert P.adb_path() == "C:/tools/adb.exe"


def test_adb_output_read_as_utf8(tmp_path):
    seen = []

    class Rec(FakeAdb):
        def __call__(self, cmd, **kw):
            seen.append(kw)
            return super().__call__(cmd, **kw)

    P.sync(_saics(tmp_path), run=Rec(), dry_run=True, log=lambda *a: None)
    assert seen and all(k.get("encoding") == "utf-8" and k.get("errors") == "replace" for k in seen)


def test_a_new_or_emptied_phone_gets_everything(tmp_path):
    folder = _saics(tmp_path)
    assert P.sync(folder, run=FakeAdb(), log=lambda *a: None)["pushed"] == 6
    assert P.sync(folder, run=FakeAdb(), log=lambda *a: None)["pushed"] == 0

    class Empty(FakeAdb):  # the music folder is there, `.saics` isn't
        def __call__(self, cmd, **kw):
            r = super().__call__(cmd, **kw)
            if cmd[1:3] == ["shell", "ls"] and ".saics" in cmd[3]:
                r.returncode = 1
            return r

    assert P.sync(folder, run=Empty(), log=lambda *a: None)["pushed"] == 6
