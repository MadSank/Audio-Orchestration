"""Name parsing and version labels on real filenames from the owner's library."""

import re

import pytest

from saics.groups import decide_link, name_similarity, parse_name

CASES = [
    ("Y2meta.app - 月を追いかける running past the moon - KAZENE (𝙨𝙡𝙤𝙬𝙚𝙙 + 𝙧𝙚𝙫𝙚𝙧𝙗) (320 kbps)",
     "slowed+reverb"),
    ("KAZENE _ running past the moon_Sped up", "sped up"),
    ("Milo Grant - Swayin (VELTA Remix) (8D AUDIO)", "8d+remix"),
    ("Milo Grant - Swayin (VELTA Remix) - Lyrics", "remix+lyrics"),
    ("Nightcore - Swayin", "nightcore"),
    ("y2mate.is - KAZENE Fuwa Fuwa English Version Official Music Video-9Rt4LmQwZx2-192k-1702522",
     "english"),
    ("y2mate.is - KAZENE Fuwa Fuwa Official Music Video-pK3vNs8YbQ1-192k-1702521", "original"),
    ("y2mate.com - 月を追いかける 𝖼𝗈𝗏𝖾𝗋", "cover"),
    ("月を追いかけるを0.8倍速してみたらイケボと化した件 [7Hx2_kPqLmA]", "slowed"),
    ("riverlights - paper lanterns (sped upnightcore)", "sped up+nightcore"),
    ("Moon Walker - kiro (Marimba iPhone Ringtone)", "ringtone"),
    ("Y2Mate.is - KAZENE「月を追いかける Running past the Moon [1 HOUR LOOP]⏰-fJ5wRt-xbLp-160k-1660030022662",
     "extended"),
    ("TheBlueFox - Magnetized", "original"),
]  # fmt: skip


@pytest.mark.parametrize("stem,version", CASES)
def test_version_labels(stem, version):
    assert parse_name(stem).version == version


def test_junk_is_stripped():
    n = parse_name("y2mate.is - KAZENE Fuwa Fuwa Official Music Video-pK3vNs8YbQ1-192k-1702521")
    assert n.tokens == {"kazene", "fuwa"}


def test_language_versions_share_a_title():
    a = parse_name(
        "y2mate.is - KAZENE Fuwa Fuwa English Version Official Music Video-9Rt4LmQwZx2-192k-1"
    )
    b = parse_name("y2mate.is - KAZENE Fuwa Fuwa Official Music Video-pK3vNs8YbQ1-192k-1702521")
    assert name_similarity(a, b) == 1.0
    assert a.version != b.version


def test_mashups_do_not_bridge_by_audio():
    m = parse_name("yt1s.com - moon walker x running past the moon_320kbps")
    s = parse_name("Running past the Moon - KAZENE (Hoshino Aoi ver.)")
    assert m.mashup and not s.mashup
    # Strong audio but weak name: a mashup must not join through audio.
    assert decide_link(m, parse_name("Totally Different"), 0.9, False, True) is None


def test_versions_of_one_mashup_group_together():
    from saics.groups import build_groups

    stems = [
        "Sunburn x Lockstep - Nova Lane, Iris Vale (Mashup) (Lofi VHS)",
        "Sunburn x Lockstep - Nova Lane, Iris Vale (Mashup) (Sped Up)",
        "Sunburn x Lockstep - Nova Lane, Iris Vale (Mashup) (Vinyl Crackle)",
        "Sunburn x Lockstep - Nova Lane, Iris Vale (Mashup)",
        "lockstep x lockstep",
    ]
    g = build_groups(stems, [parse_name(s) for s in stems], [None] * 5, [220.0] * 5,
                     audio_fn=lambda a, b: 0.0)  # fmt: skip
    assert len(set(g.group[:4])) == 1
    assert g.version[:4] == ["lofi", "sped up", "vinyl", "original"]


def test_unrelated_names_need_audio():
    a, b = parse_name("Moon Walker - kiro"), parse_name("Running past the Moon - KAZENE")
    assert decide_link(a, b, 0.0, True, True) is None
    assert decide_link(a, b, 0.5, True, True) == "audio"


@pytest.mark.parametrize("stem", ["8 Days a Week", "Slowly", "Lyrical Miracle", "The Lyricist"])
def test_a_word_that_only_starts_like_a_version_is_the_title(stem):
    n = parse_name(stem)
    assert n.version == "original"
    assert max(re.findall(r"[a-z]+", stem.lower()), key=len) in n.tokens


@pytest.mark.parametrize(
    "stem,version",
    [("Song 8D", "8d"), ("Song (8DAudio)", "8d"), ("Song slowedreverb", "slowed+reverb"),
     ("Song slower", "slowed"), ("Song (Lyrics)", "lyrics"), ("Song lyricvideo", "lyrics")],
)  # fmt: skip
def test_versions_written_together_still_count(stem, version):
    assert parse_name(stem).version == version
