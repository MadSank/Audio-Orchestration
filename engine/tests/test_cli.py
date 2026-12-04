from saics.cli import main


def test_render_without_bundle_fails_cleanly(tmp_path, capsys):
    (tmp_path / ".saics").mkdir()
    (tmp_path / ".saics" / "library.json").write_text('{"tracks": []}')
    assert main(["render", str(tmp_path), "nope.mp3"]) == 2
    assert "no analysis bundle" in capsys.readouterr().err


def test_cli_lyrics_and_analyze_no_lyrics_flag():
    from saics.cli import build_parser

    p = build_parser()
    a = p.parse_args(["lyrics", "music", "--force"])
    assert a.command == "lyrics" and a.force and a.folder == "music"
    assert p.parse_args(["analyze", "music", "--no-lyrics"]).no_lyrics
    assert not p.parse_args(["analyze", "music"]).no_lyrics
