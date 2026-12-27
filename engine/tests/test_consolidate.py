import pytest

from saics.consolidate import move_files, undo


def test_move_and_undo_round_trip(tmp_path):
    src_dir, lib = tmp_path / "Downloads", tmp_path / "songs" / "from-downloads"
    (src_dir / "sub").mkdir(parents=True)
    a, b = src_dir / "a song.mp3", src_dir / "sub" / "b 月を追いかける.mp3"
    a.write_bytes(b"aaa")
    b.write_bytes(b"bbbb")
    manifest = tmp_path / "songs" / ".saics" / "moves.json"

    recs = move_files([a, b], lib, manifest)
    assert len(recs) == 2 and not a.exists() and not b.exists()
    assert (lib / "a song.mp3").read_bytes() == b"aaa"

    undo(manifest)
    assert a.read_bytes() == b"aaa" and b.read_bytes() == b"bbbb"
    assert not (lib / "a song.mp3").exists()
    assert undo(manifest) == []  # already undone


def test_refuses_to_overwrite(tmp_path):
    lib = tmp_path / "lib"
    lib.mkdir()
    (lib / "x.mp3").write_bytes(b"keep me")
    src = tmp_path / "x.mp3"
    src.write_bytes(b"new")
    with pytest.raises(ValueError):
        move_files([src], lib, tmp_path / "m.json")
    assert (lib / "x.mp3").read_bytes() == b"keep me" and src.exists()


def test_undo_refuses_changed_file(tmp_path):
    src = tmp_path / "d" / "x.mp3"
    src.parent.mkdir()
    src.write_bytes(b"one")
    m = tmp_path / "m.json"
    move_files([src], tmp_path / "lib", m)
    (tmp_path / "lib" / "x.mp3").write_bytes(b"edited")
    with pytest.raises(ValueError):
        undo(m)


def test_refuses_names_that_differ_only_in_case(tmp_path):
    # Windows treats Song.mp3 and song.mp3 as one file: the second move must not replace the first.
    a, b = tmp_path / "a", tmp_path / "b"
    a.mkdir()
    b.mkdir()
    (a / "Song.mp3").write_bytes(b"first")
    (b / "song.mp3").write_bytes(b"second")
    with pytest.raises(ValueError):
        move_files([a / "Song.mp3", b / "song.mp3"], tmp_path / "lib", tmp_path / "m.json")
    assert (a / "Song.mp3").read_bytes() == b"first"
    assert (b / "song.mp3").read_bytes() == b"second"


def test_never_overwrites_a_file_that_appears_while_moving(tmp_path, monkeypatch):
    # Checked again just before each move, not only up front: shutil.move would copy over it.
    import saics.consolidate as c

    src = tmp_path / "x.mp3"
    src.write_bytes(b"mine")
    lib = tmp_path / "lib"
    real = c._sha256

    def sneaky(p):
        (lib / "x.mp3").write_bytes(b"someone else's") if lib.exists() else None
        return real(p)

    monkeypatch.setattr(c, "_sha256", sneaky)
    with pytest.raises((ValueError, RuntimeError)):
        move_files([src], lib, tmp_path / "m.json")
    assert (lib / "x.mp3").read_bytes() == b"someone else's"
    assert src.read_bytes() == b"mine"


def test_a_crash_right_after_a_move_can_still_be_undone(tmp_path, monkeypatch):
    # The laptop can stop at any moment: the record must be on disk before the file leaves its place.
    import saics.consolidate as c

    src = tmp_path / "x.mp3"
    src.write_bytes(b"mine")
    real = c.shutil.move

    def dies(a, b):
        real(a, b)
        raise KeyboardInterrupt

    monkeypatch.setattr(c.shutil, "move", dies)
    with pytest.raises(KeyboardInterrupt):
        move_files([src], tmp_path / "lib", tmp_path / "m.json")
    monkeypatch.setattr(c.shutil, "move", real)
    assert not src.exists()
    assert len(undo(tmp_path / "m.json")) == 1
    assert src.read_bytes() == b"mine"


def test_undo_passes_over_a_move_that_never_happened(tmp_path, monkeypatch):
    import saics.consolidate as c

    a, b = tmp_path / "a.mp3", tmp_path / "b.mp3"
    a.write_bytes(b"a")
    b.write_bytes(b"b")
    real = c.shutil.move

    def fails_on_b(x, y):
        if x.endswith("b.mp3"):
            raise OSError("the disk is full")
        return real(x, y)

    monkeypatch.setattr(c.shutil, "move", fails_on_b)
    with pytest.raises(OSError):
        move_files([a, b], tmp_path / "lib", tmp_path / "m.json")
    assert len(undo(tmp_path / "m.json")) == 1
    assert a.read_bytes() == b"a" and b.read_bytes() == b"b"
