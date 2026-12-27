from saics.lyrics_extras import detect_lang, script_of


def lrc(*lines):
    return "".join(f"[00:{i:02d}.00]{s}\n" for i, s in enumerate(lines))


def test_scripts():
    assert script_of("चाँद जैसे छुप गया है") == "deva"
    assert script_of("గాలివాలుగా ఓ గులాబి") == "telu"
    assert script_of("沈むように溶けてゆくように") == "ja"
    assert script_of("ソラネ") == "ja"
    assert script_of("Hello there") == "latin"
    assert script_of("♪ ... ♪") == "none"


def test_detect_native():
    assert detect_lang(lrc("अच्छा चलता हूँ", "")) == ("hi", False)
    assert detect_lang(lrc("వీచే చిరుగాలిని వెలివేస్తా")) == ("te", False)
    assert detect_lang(lrc("沈むように", "I'm with you")) == ("ja", False)  # majority script


def test_detect_latin_hindi():
    assert detect_lang(lrc("Hum tere bin ab reh nahi sakte", "Dil se kaho, ab dil se kaho")) == (
        "hi",
        True,
    )


def test_english_song_is_not_latin_hindi():
    assert detect_lang(
        lrc("Ho, here we go", "I main-tain the flow", "So say it to me", "Hey ho let's go")
    ) == (None, False)
    assert detect_lang(lrc("Always gonna hold you close")) == (None, False)


# ── Task 3: extras from Gemini ──

import hashlib  # noqa: E402
import json  # noqa: E402
import re  # noqa: E402

import pytest  # noqa: E402

from saics.gemini_judge import GeminiError  # noqa: E402
from saics.lyrics import parse_lrc  # noqa: E402
from saics.lyrics_extras import make_extras  # noqa: E402

JA = "[00:01.00]沈むように\n[00:03.00]\n[00:05.00]I'm with you\n"
HI_LATIN = "[00:01.00]Hum tere bin ab reh nahi sakte\n[00:04.00]Dil se kaho, ab dil se kaho\n"


def lyrics_dir(tmp_path, songs):
    """songs: {tid: (lrc text, index extras)}"""
    d = tmp_path / ".saics" / "lyrics"
    d.mkdir(parents=True)
    index = {}
    for tid, (text, extra) in songs.items():
        (d / f"{tid}.lrc").write_text(text, "utf-8")
        index[tid] = {"file": f"secret name {tid}.mp3", "source": "lrclib", "record_id": 1,
                      "query": "", "anchor": None, "status": "matched", **extra}  # fmt: skip
    (d / "index.json").write_text(json.dumps(index), "utf-8")
    return d


class FakeGemini:
    """Answers from the prompt's numbered lines: R:<text>, E:<text>, D:<text> (Devanagari)."""

    def __init__(self, mangle=None, fail_with=None):
        self.prompts, self.mangle, self.fail_with = [], mangle, fail_with

    def __call__(self, prompt, dirs, timeout_s=900):
        self.prompts.append(prompt)
        if self.fail_with:
            raise self.fail_with
        rows = [{"i": int(i), "roman": f"R:{t}", "en": f"E:{t}"}
                for i, t in re.findall(r"^(\d+)\t(.*)$", prompt, re.M)]  # fmt: skip
        if '"orig"' in prompt:
            for r in rows:
                r["orig"] = "D:" + r["roman"][2:]
        if self.mangle:
            rows = self.mangle(rows, len(self.prompts))
        return rows if isinstance(rows, str) else json.dumps(rows, ensure_ascii=False)


def read(d, name):
    return parse_lrc((d / name).read_text("utf-8"))


def entry(d, tid):
    return json.loads((d / "index.json").read_text("utf-8"))[tid]


def test_gemini_extras_share_the_originals_timestamps(tmp_path):
    d = lyrics_dir(tmp_path, {"aa11": (JA, {})})
    counts = make_extras(tmp_path, ask=FakeGemini(), log=lambda *_: None)
    orig = read(d, "aa11.lrc")
    roman, en = read(d, "aa11.roman.lrc"), read(d, "aa11.en.lrc")
    assert [t for t, _ in roman] == [t for t, _ in orig] == [t for t, _ in en]
    assert roman[0][1] == "R:沈むように" and en[0][1] == "E:沈むように"
    assert roman[1][1] == en[1][1] == ""
    assert roman[2][1] == en[2][1] == "I'm with you"  # English lines stay as they are
    e = entry(d, "aa11")
    assert e["lang"] == "ja" and e["extras"] == ["roman", "en"]
    assert e["extras_source"] == {"roman": "gemini", "en": "gemini"}
    assert e["extras_of"] == hashlib.sha1(JA.encode("utf-8")).hexdigest()
    assert counts["gemini"] == 1


def fake_backup(texts, lang):
    return [f"B:{t}" if t else "" for t in texts], None


def test_reply_with_wrong_count_is_rejected(tmp_path):
    d = lyrics_dir(tmp_path, {"aa11": (JA, {})})
    g = FakeGemini(mangle=lambda rows, n: rows[:-1])
    make_extras(tmp_path, ask=g, backup=fake_backup, log=lambda *_: None)
    assert len(g.prompts) == 2  # one retry
    assert read(d, "aa11.roman.lrc")[0][1] == "B:沈むように"
    assert not (d / "aa11.en.lrc").exists()
    assert entry(d, "aa11")["extras_source"] == {"roman": "rules"}


def test_reply_with_shuffled_indices_is_rejected(tmp_path):
    d = lyrics_dir(tmp_path, {"aa11": (JA, {})})
    make_extras(tmp_path, ask=FakeGemini(mangle=lambda rows, n: rows[::-1]),
                backup=fake_backup, log=lambda *_: None)  # fmt: skip
    assert entry(d, "aa11")["extras_source"] == {"roman": "rules"}


def test_broken_json_is_retried_once(tmp_path):
    d = lyrics_dir(tmp_path, {"aa11": (JA, {})})
    g = FakeGemini(mangle=lambda rows, n: "sorry, no" if n == 1 else rows)
    make_extras(tmp_path, ask=g, backup=fake_backup, log=lambda *_: None)
    assert entry(d, "aa11")["extras_source"] == {"roman": "gemini", "en": "gemini"}


def test_rerun_makes_no_gemini_call(tmp_path):
    lyrics_dir(tmp_path, {"aa11": (JA, {})})
    make_extras(tmp_path, ask=FakeGemini(), log=lambda *_: None)
    g = FakeGemini()
    counts = make_extras(tmp_path, ask=g, log=lambda *_: None)
    assert g.prompts == [] and counts["skipped"] == 1


def test_changed_original_remakes_extras(tmp_path):
    d = lyrics_dir(tmp_path, {"aa11": (JA, {})})
    make_extras(tmp_path, ask=FakeGemini(), log=lambda *_: None)
    (d / "aa11.lrc").write_text("[00:02.00]溶けてゆくように\n", "utf-8")
    g = FakeGemini()
    make_extras(tmp_path, ask=g, log=lambda *_: None)
    assert len(g.prompts) == 1
    assert read(d, "aa11.en.lrc") == [(2.0, "E:溶けてゆくように")]


def test_latin_hindi_gets_devanagari_original(tmp_path):
    d = lyrics_dir(tmp_path, {"bb22": (HI_LATIN, {})})
    make_extras(tmp_path, ask=FakeGemini(), log=lambda *_: None)
    assert read(d, "bb22.roman.lrc")[0][1] == "Hum tere bin ab reh nahi sakte"  # lrclib's own text
    assert read(d, "bb22.lrc")[0][1] == "D:Hum tere bin ab reh nahi sakte"
    assert read(d, "bb22.en.lrc")[1][1] == "E:Dil se kaho, ab dil se kaho"
    new = (d / "bb22.lrc").read_text("utf-8")
    assert entry(d, "bb22")["extras_of"] == hashlib.sha1(new.encode("utf-8")).hexdigest()


def test_a_song_heard_by_saics_still_says_so_in_devanagari(tmp_path):
    d = lyrics_dir(tmp_path, {"bb22": ("[by:heard by SAICS]\n" + HI_LATIN, {})})
    make_extras(tmp_path, ask=FakeGemini(), log=lambda *_: None)
    assert (d / "bb22.lrc").read_text("utf-8").startswith("[by:heard by SAICS]\n[")
    assert make_extras(tmp_path, ask=FakeGemini(), log=lambda *_: None)["skipped"] == 1


def test_latin_hindi_without_gemini_keeps_its_text(tmp_path):
    d = lyrics_dir(tmp_path, {"bb22": (HI_LATIN, {})})
    make_extras(tmp_path, ask=FakeGemini(fail_with=GeminiError("quota")), backup=fake_backup,
                log=lambda *_: None)  # fmt: skip
    assert (d / "bb22.lrc").read_text("utf-8") == HI_LATIN
    assert not (d / "bb22.roman.lrc").exists() and not (d / "bb22.en.lrc").exists()


def test_gemini_failure_stops_asking_for_the_rest_of_the_run(tmp_path):
    lyrics_dir(tmp_path, {"aa11": (JA, {}), "aa22": (JA, {}), "aa33": (JA, {})})
    g = FakeGemini(fail_with=GeminiError("quota"))
    counts = make_extras(tmp_path, ask=g, backup=fake_backup, log=lambda *_: None)
    assert len(g.prompts) == 1 and counts["rules"] == 3


def test_english_songs_get_no_extras(tmp_path):
    d = lyrics_dir(tmp_path, {"cc33": ("[00:01.00]Always gonna hold you close\n", {})})
    g = FakeGemini()
    make_extras(tmp_path, ask=g, log=lambda *_: None)
    assert g.prompts == [] and not (d / "cc33.en.lrc").exists()
    assert "lang" not in entry(d, "cc33")


def test_retimed_track_gets_extras_at_its_own_times(tmp_path):
    child = "[00:02.00]沈むように\n[00:04.00]\n[00:06.50]I'm with you\n"
    d = lyrics_dir(tmp_path, {"aa11": (JA, {}), "dd44": (child, {})})
    idx = json.loads((d / "index.json").read_text("utf-8"))
    idx["dd44"].update(source="retimed", anchor="aa11", status="retimed")
    (d / "index.json").write_text(json.dumps(idx), "utf-8")
    g = FakeGemini()
    make_extras(tmp_path, ask=g, log=lambda *_: None)
    assert len(g.prompts) == 1  # the version reuses its anchor's lines
    assert read(d, "dd44.en.lrc") == [(2.0, "E:沈むように"), (4.0, ""), (6.5, "I'm with you")]
    assert entry(d, "dd44")["extras_source"] == {"roman": "gemini", "en": "gemini"}


def test_prompt_contains_no_file_name(tmp_path):
    lyrics_dir(tmp_path, {"aa11": (JA, {})})
    g = FakeGemini()
    make_extras(tmp_path, ask=g, log=lambda *_: None)
    assert "secret" not in g.prompts[0] and "aa11" not in g.prompts[0]


@pytest.mark.parametrize("bad", ['[{"i": 0, "roman": "", "en": "x"}]', "[]", "{}"])
def test_empty_or_wrong_shape_replies_are_rejected(tmp_path, bad):
    d = lyrics_dir(tmp_path, {"aa11": (JA, {})})
    make_extras(tmp_path, ask=FakeGemini(mangle=lambda rows, n: bad), backup=fake_backup,
                log=lambda *_: None)  # fmt: skip
    assert entry(d, "aa11")["extras_source"] == {"roman": "rules"}


def test_new_version_of_a_finished_song_reuses_its_lines(tmp_path):
    d = lyrics_dir(tmp_path, {"aa11": (JA, {})})
    make_extras(tmp_path, ask=FakeGemini(), log=lambda *_: None)
    (d / "dd44.lrc").write_text("[00:02.00]沈むように\n", "utf-8")
    idx = json.loads((d / "index.json").read_text("utf-8"))
    idx["dd44"] = {**idx["aa11"], "source": "retimed", "anchor": "aa11", "status": "retimed"}
    for k in ("lang", "extras", "extras_source", "extras_of"):
        idx["dd44"].pop(k)
    (d / "index.json").write_text(json.dumps(idx), "utf-8")
    g = FakeGemini()
    make_extras(tmp_path, ask=g, log=lambda *_: None)
    assert g.prompts == [] and read(d, "dd44.en.lrc") == [(2.0, "E:沈むように")]


# ── Task 4: rule-based romanisation ──

from saics.lyrics_extras import rules_backup  # noqa: E402


def test_rules_hindi_is_casual():
    roman, en = rules_backup(["दिल से कहो"], "hi")
    assert en is None and roman[0].lower() == "dil se kaho"


@pytest.mark.parametrize(
    "deva,want",
    [
        ("दिल", "dil"), ("प्यार", "pyaar"), ("ज़िंदगी", "zindagi"), ("मेरी", "meri"),
        ("तेरा", "tera"), ("रखना", "rakhna"), ("चलता", "chalta"), ("तुझसे", "tujhse"),
        ("में", "mein"), ("नहीं", "nahin"), ("जाऊँ", "jaaun"), ("मैंने", "maine"),
        ("ज़ुबान", "zubaan"), ("ग़म", "gham"), ("फ़िक्र", "fikr"),
        ("पिया,", "piya,"), ("हुआ", "hua"), ("हूँ", "hoon"), ("काजल", "kaajal"), ("मौसम", "mausam"),
    ],
)  # fmt: skip
def test_rules_hindi_words(deva, want):
    assert rules_backup([deva], "hi")[0][0].lower() == want


def test_rules_telugu_has_no_diacritics():
    roman, _ = rules_backup(["గాలివాలుగా"], "te")
    assert roman[0].isascii() and roman[0].lower().startswith("gaali")
    assert roman[0].lower() == "gaalivaaluga"  # a final long a is written short


def test_rules_japanese_hepburn():
    roman, _ = rules_backup(["星に願う"], "ja")
    assert roman[0].lower().replace(" ", "") == "hoshininegau"


def test_rules_keep_english_lines():
    assert rules_backup(["I'm with you"], "ja")[0] == ["I'm with you"]
    assert rules_backup(["", "ok"], "hi")[0] == ["", "ok"]


# ── Task 5: the CLI ──


def test_cli_lyrics_runs_extras_after_fetch(monkeypatch, tmp_path):
    import saics.lyrics as ly
    import saics.lyrics_extras as lx
    from saics import cli

    calls, seen = [], {}
    monkeypatch.setattr(ly, "Lrclib", lambda: None)
    monkeypatch.setattr(ly, "fetch", lambda *a, **k: calls.append("fetch") or {})

    def fake_extras(folder, ask=None, backup=None, force=False, log=print):
        calls.append("extras")
        seen.update(ask=ask, backup=backup, force=force)
        return {}

    monkeypatch.setattr(lx, "make_extras", fake_extras)
    assert cli.main(["lyrics", str(tmp_path), "--no-gemini", "--force-extras"]) == 0
    assert calls == ["fetch", "extras"]
    assert seen["backup"] is lx.rules_backup and seen["force"] is True
    with pytest.raises(lx.ExtrasUnavailable):
        seen["ask"]("prompt", [])


def test_cli_lyrics_no_extras(monkeypatch, tmp_path):
    import saics.lyrics as ly
    import saics.lyrics_extras as lx
    from saics import cli

    calls = []
    monkeypatch.setattr(ly, "Lrclib", lambda: None)
    monkeypatch.setattr(ly, "fetch", lambda *a, **k: calls.append("fetch") or {})
    monkeypatch.setattr(lx, "make_extras", lambda *a, **k: calls.append("extras") or {})
    cli.main(["lyrics", str(tmp_path), "--no-extras"])
    assert calls == ["fetch"]


# ── final review fixes ──


def test_chant_heavy_english_is_not_latin_hindi():
    # "hi", "ho", "na", "re" are chant words in English too: occurrences alone mustn't decide it
    assert detect_lang(lrc("Hi ho, hi ho", "Ho ho ho, hi", "Na na na na", "Hey hi ho, ho")) == (
        None,
        False,
    )


def test_stale_extras_go_when_the_original_is_gone(tmp_path):
    # a withdrawn retime or a "none" override: the .lrc and the index fields are gone already
    d = lyrics_dir(tmp_path, {"a1": (JA, {})})
    (d / "a1.lrc").unlink()
    for k in ("roman", "en"):
        (d / f"a1.{k}.lrc").write_text("[00:01.00]old\n", "utf-8")
    make_extras(tmp_path, ask=FakeGemini(), backup=fake_backup, log=lambda *_: None)
    assert not (d / "a1.roman.lrc").exists() and not (d / "a1.en.lrc").exists()


def test_stale_extras_go_when_a_refetch_finds_an_english_song(tmp_path):
    # a forced re-fetch rewrote the entry (no lang, no extras) with an English record
    d = lyrics_dir(tmp_path, {"a1": ("[00:01.00]Always gonna hold you close\n", {})})
    for k in ("roman", "en"):
        (d / f"a1.{k}.lrc").write_text("[00:01.00]old\n", "utf-8")
    make_extras(tmp_path, ask=FakeGemini(), backup=fake_backup, log=lambda *_: None)
    assert not (d / "a1.roman.lrc").exists() and not (d / "a1.en.lrc").exists()


def test_extras_with_no_index_entry_are_removed(tmp_path):
    d = lyrics_dir(tmp_path, {})
    for k in ("roman", "en"):
        (d / f"zz.{k}.lrc").write_text("[00:01.00]old\n", "utf-8")
    make_extras(tmp_path, ask=FakeGemini(), backup=fake_backup, log=lambda *_: None)
    assert not (d / "zz.roman.lrc").exists() and not (d / "zz.en.lrc").exists()


def test_an_extras_file_deleted_by_hand_is_made_again(tmp_path):
    d = lyrics_dir(tmp_path, {"a1": (JA, {})})
    make_extras(tmp_path, ask=FakeGemini(), backup=fake_backup, log=lambda *_: None)
    (d / "a1.en.lrc").unlink()
    make_extras(tmp_path, ask=FakeGemini(), backup=fake_backup, log=lambda *_: None)
    assert (d / "a1.en.lrc").exists()


def test_telugu_long_a_at_the_end_is_short_before_punctuation_too():
    from saics.lyrics_extras import _indic_to_latin

    assert _indic_to_latin("వాలుగా, వాలుగా", "te") == "vaaluga, vaaluga"


def test_a_few_lines_in_another_script_make_it_that_languages_song():
    english = [f"we keep on walking down the longest road {i}" for i in range(30)]
    ja = ["迷う街", "夜の光", "君の声"]
    assert detect_lang(lrc(*english, *ja)) == ("ja", False)
    assert detect_lang(lrc(*english, ja[0], ja[0], ja[0])) == (None, False)


def test_only_english_and_bare_marks_stay_as_they_are():
    from saics.lyrics_extras import stays

    assert stays("Oh baby") and stays("♪ ...") and stays("(1, 2, 3)")
    assert not stays("사랑해") and not stays("夜に") and not stays("oh 사랑") and not stays("")
