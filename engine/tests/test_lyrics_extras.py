from saics.lyrics_extras import detect_lang, script_of


def lrc(*lines):
    return "".join(f"[00:{i:02d}.00]{s}\n" for i, s in enumerate(lines))


def test_scripts():
    assert script_of("चाँद जैसे छुप गया है") == "deva"
    assert script_of("గాలివాలుగా ఓ గులాబి") == "telu"
    assert script_of("沈むように溶けてゆくように") == "ja"
    assert script_of("ハルカ") == "ja"
    assert script_of("Hello there") == "latin"
    assert script_of("♪ ... ♪") == "none"


def test_detect_native():
    assert detect_lang(lrc("अच्छा चलता हूँ", "")) == ("hi", False)
    assert detect_lang(lrc("వీచే చిరుగాలిని వెలివేస్తా")) == ("te", False)
    assert detect_lang(lrc("沈むように", "I'm with you")) == ("ja", False)  # majority script


def test_detect_latin_hindi():
    assert detect_lang(lrc("Hum tere bin ab reh nahi sakte", "Tum hi ho, ab tum hi ho")) == (
        "hi",
        True,
    )


def test_english_song_is_not_latin_hindi():
    assert detect_lang(
        lrc("Ho, here we go", "I main-tain the flow", "So say it to me", "Hey ho let's go")
    ) == (None, False)
    assert detect_lang(lrc("Never gonna give you up")) == (None, False)
