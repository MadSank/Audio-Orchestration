from saics.lyrics import parse_lrc, pick_match, query_for, to_lrc


def test_parse_lrc_offset_multi_stamps_and_tags():
    t = "[ar:X]\n[offset:+500]\n[00:10.00][00:20.50]Hello\n[00:15.00]\n"
    assert parse_lrc(t) == [(9.5, "Hello"), (14.5, ""), (20.0, "Hello")]


def test_parse_lrc_formats_and_junk():
    t = "plain line\n[01:02.345] a \n[00:03]b\n[00:04:50]c\n[length: 3:00]\n"
    assert parse_lrc(t) == [(3.0, "b"), (4.5, "c"), (62.345, "a")]
    assert parse_lrc("[offset:-1000]\n[00:01.00]x") == [(2.0, "x")]
    assert parse_lrc("[offset:+3000]\n[00:01.00]x") == [(0.0, "x")]  # never before the start


def test_round_trip():
    lines = [(1.25, "a"), (62.0, "b")]
    assert parse_lrc(to_lrc(lines)) == lines


def test_query_for_strips_junk_and_versions():
    assert query_for("YOASOBI - KILLA (Official Music Video) [slowed + reverb].mp3") == (
        "KILLA",
        "YOASOBI",
    )
    assert query_for("Bad Romance Lyrics.mp3") == ("Bad Romance", None)
    assert query_for("sub/folder/Song Name (Nightcore).mp3") == ("Song Name", None)


REC = dict(id=1, trackName="KILLA", artistName="YOASOBI", duration=184.0, instrumental=False,
           syncedLyrics="[00:01.00]x", plainLyrics="x")  # fmt: skip


def test_pick_match_accepts_close_duration_and_title():
    assert pick_match([REC], "KILLA", "YOASOBI", 185.5)["id"] == 1


def test_pick_match_rejects_wrong_artist_same_length():
    assert pick_match([dict(REC, artistName="Someone Else")], "KILLA", "YOASOBI", 184.0) is None


def test_pick_match_rejects_far_duration_unsynced_and_instrumental():
    assert pick_match([dict(REC, duration=190.0)], "KILLA", None, 184.0) is None
    assert pick_match([dict(REC, syncedLyrics=None)], "KILLA", None, 184.0) is None
    assert pick_match([dict(REC, instrumental=True)], "KILLA", None, 184.0) is None


def test_pick_match_rejects_other_title():
    assert pick_match([dict(REC, trackName="KILLA KILLA REMIX PARTY")], "KILLA", None, 184.0)
    assert pick_match([dict(REC, trackName="Idol")], "KILLA", None, 184.0) is None


def test_pick_match_tie_is_doubtful():
    assert (
        pick_match([REC, dict(REC, id=2, syncedLyrics="[00:02.00]y")], "KILLA", None, 184) is None
    )


def test_pick_match_identical_tie_takes_lower_id_and_closest_wins():
    assert pick_match([dict(REC, id=7), dict(REC, id=3)], "KILLA", None, 184.0)["id"] == 3
    far = dict(REC, id=9, duration=185.5, syncedLyrics="[00:02.00]y")
    assert pick_match([far, REC], "KILLA", None, 184.2)["id"] == 1


def test_query_keeps_title_words_groups_would_drop():
    assert query_for("From the Start (Official Video).mp3") == ("From the Start", None)
    assert query_for("Laufey - Song For You ft. Someone.mp3") == ("Song For You", "Laufey")
