# Lyrics Three Ways Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Hindi, Japanese and Telugu songs show lyrics as Original, Romanised or English (Lyrics toggle cycles them), on the phone and the PC app.

**Architecture:**
- A new engine module, `saics/lyrics_extras.py`, decides each song's language and writes `<id>.roman.lrc` / `<id>.en.lrc` beside `<id>.lrc`, with the original's timestamps.
- Gemini, through `gemini_judge.ask`, writes both extra forms. Rule-based romanisation (and an optional offline translator) covers for it.
- Search fixes in `lyrics.py` find more of these songs.
- The apps load the extra files by kind, and a shared pure `nextMode` drives the toggle.

**Tech Stack:**
- Python 3.12 (engine, pytest).
- `indic-transliteration` (MIT); `cutlet` (MIT) + `fugashi` (MIT) + `unidic-lite` (BSD).
- Kotlin (`saics-player`, JUnit).
- TypeScript: React Native app; Vite/React desktop (vitest).

**Spec:** `docs/superpowers/specs/2026-12-04-lyrics-three-ways-design.md`

## Global Constraints

- Only `hi`, `ja`, `te` get extras. Other languages are a later table entry.
- File names: `<id>.lrc` (original), `<id>.roman.lrc`, `<id>.en.lrc` in `.saics/lyrics/`. All three have identical timestamps line for line, and blank lines stay blank.
- English lines inside these songs stay unchanged in all three files.
- Romanised style is casual, without diacritics. Hepburn without macrons for Japanese ("Yoru ni kakeru"); no accent marks for Hindi/Telugu ("Gaali vaaluga").
- Index entry fields: `lang` (`hi|ja|te`), `extras` (list of `"roman"`, `"en"` that exist), `extras_source` (`{"roman": "gemini|rules", "en": "gemini|madlad"}`), `extras_of` (sha1 of the original `.lrc` text).
- Gemini only through `saics.gemini_judge.ask(prompt, dirs, timeout_s)`. Lyric text goes in the prompt; file names, titles and audio never do.
- A re-run makes no Gemini call for a song whose `extras_of` matches and whose extras are all from Gemini.
- When Gemini fails (quota, error, bad reply after one retry), that run stops asking Gemini and uses the backup for the rest.
- MADLAD-400 is downloaded only after the owner says yes. Without it, a song with no Gemini English has no `.en.lrc`.
- Never in Ride mode. Never committed: `.saics/` and lyric text.
- Licences MIT/BSD/Apache/LGPL only: check each new package's licence before `pip install`, and ask about anything else.
- Commits carry no Claude attribution lines.

## Review Focus

1. **English songs mistaken for Latin-letter Hindi** (words like "ho", "main", "se" in English pop). They must stay `None`, so no Gemini call is made and the toggle is unchanged. Test: `test_english_song_is_not_latin_hindi` in Task 1.
2. **A Gemini reply that drops, merges or reorders lines.** It must be rejected, never written misaligned. Test: `test_reply_with_wrong_count_is_rejected` and `test_reply_with_shuffled_indices_is_rejected` in Task 3.
3. **The original changes after extras were made** (a forced re-fetch picks another record). The extras must be remade, never kept against new lines. Test: `test_changed_original_remakes_extras` in Task 3.
4. **A song with romanised but no English** (no Gemini, no MADLAD). The toggle skips English rather than showing an empty mode. Test: `nextMode skips kinds a song lacks` in Task 6.
5. **Retimed versions of a translated song.** They get extras at their own timestamps, not the anchor's. Test: `test_retimed_track_gets_extras_at_its_own_times` in Task 3.

---

### Task 1: Language and script detection

**Files:**
- Create: `engine/saics/lyrics_extras.py`
- Test: `engine/tests/test_lyrics_extras.py`

**Interfaces:**
- Produces:
  - `script_of(text: str) -> str`: returns `"deva" | "telu" | "ja" | "latin" | "none"`. It counts letters per script; the majority wins, and `"none"` means no letters.
  - `detect_lang(lrc_text: str) -> tuple[str | None, bool]`: returns `(lang, latin)`. `deva` → `("hi", False)`, `telu` → `("te", False)`, `ja` → `("ja", False)`. For `latin` with ≥ 25% of words in `HINDI_WORDS` → `("hi", True)`; anything else → `(None, False)`.
  - `HINDI_WORDS: frozenset[str]`: common Hindi words, at least 40 of them, tuned against the library.

- [ ] **Step 1: Write the failing tests**

```python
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
    assert detect_lang(lrc("Hum tere bin ab reh nahi sakte", "Tum hi ho, ab tum hi ho")) == ("hi", True)

def test_english_song_is_not_latin_hindi():
    assert detect_lang(lrc("Ho, here we go", "I main-tain the flow", "So say it to me", "Hey ho let's go")) == (None, False)
    assert detect_lang(lrc("Never gonna give you up")) == (None, False)
```

- [ ] **Step 2: Run them to verify they fail**

Run: `cd engine; .venv\Scripts\python -m pytest tests/test_lyrics_extras.py -q`
Expected: FAIL, ModuleNotFoundError `saics.lyrics_extras`.

- [ ] **Step 3: Implement `script_of`, `HINDI_WORDS` and `detect_lang`**

- Ranges: Devanagari U+0900–097F; Telugu U+0C00–0C7F; Japanese = hiragana/katakana U+3040–30FF plus CJK U+4E00–9FFF; Latin = `[A-Za-z]`.
- `detect_lang` reads the lines through `lyrics.parse_lrc`.
- Tune `HINDI_WORDS` and the 25% threshold by running `detect_lang` over every matched `.lrc` in the library (`C:\Users\ASUS\Music\songs\.saics\lyrics`). No English song should be flagged, and the known Latin-letter Hindi ones (Tum Hi Ho, Channa Mereya when Latin) should be. Record the counts in the commit message.

- [ ] **Step 4: Run the tests to verify they pass**

Run: `.venv\Scripts\python -m pytest tests/test_lyrics_extras.py -q`
Expected: 4 passed.

- [ ] **Step 5: Commit**

```bash
git add engine/saics/lyrics_extras.py engine/tests/test_lyrics_extras.py
git commit -m "Lyrics extras: tell Hindi, Japanese and Telugu lyrics apart (own script or Hindi in Latin letters)"
```

### Task 2: Find more of these songs

**Files:**
- Modify: `engine/saics/lyrics.py` (`query_for`, `classify`)
- Test: `engine/tests/test_lyrics.py`

**Interfaces:**
- Consumes: `script_of` (Task 1).
- Produces: the same `query_for(file) -> (title, artist|None)` and `classify(...)` signatures, with better results.

- [ ] **Step 1: Write the failing tests** (real names from the library)

```python
import pytest
from saics.lyrics import classify, query_for

@pytest.mark.parametrize("name,want", [
    ("x2mate.com - YOASOBI「海のまにまに」Official Music Video (128 kbps).mp3", ("海のまにまに", "YOASOBI")),
    ("YOASOBIハルカOfficial Music Video.mp3", ("ハルカ", "YOASOBI")),
    ("YOASOBI夜に駆けるジャズアレンジcover.mp3", ("夜に駆ける", "YOASOBI")),
    ("Gaali Vaaluga Full Video Song Agnyaathavaasi  Pawan kalyan,Trivikram Hits  Aditya Music.mp3", ("Gaali Vaaluga", None)),
    ("Enna Sona Lyric Video Shraddha Kapoor Aditya Roy Kapur A.R. Rahman Arijit Singh.mp3", ("Enna Sona", None)),
    ("Tum Hi Ho (Slowed  Reverb).mp3", ("Tum Hi Ho", None)),
    ("from-downloads/Bruno Mars - 24K Magic (Lyrics).mp3", ("24K Magic", "Bruno Mars")),
])
def test_query_for_names_in_other_languages(name, want):
    assert query_for(name) == want

def test_own_script_wins_a_tie_across_scripts():
    deva = "[00:10.00]अच्छा चलता हूँ\n[00:14.00]दुआओं में याद रखना\n"
    latin = "[00:10.00]Accha chalta hoon\n[00:14.00]Duaon mein yaad rakhna\n"
    recs = [{"id": 1, "trackName": "Channa Mereya", "artistName": "Arijit Singh", "duration": 289, "syncedLyrics": latin},
            {"id": 2, "trackName": "Channa Mereya", "artistName": "Arijit Singh", "duration": 289, "syncedLyrics": deva}]
    status, rec = classify(recs, "Channa Mereya", "Arijit Singh", 289.0)
    assert status == "matched" and rec["id"] == 2

def test_two_different_own_script_lyrics_stay_doubtful():
    a = "[00:10.00]अच्छा चलता हूँ\n"
    b = "[00:10.00]चाँद जैसे छुप गया है\n"
    recs = [{"id": 1, "trackName": "X", "artistName": "Y", "duration": 200, "syncedLyrics": a},
            {"id": 2, "trackName": "X", "artistName": "Y", "duration": 200, "syncedLyrics": b}]
    assert classify(recs, "X", "Y", 200.0)[0] == "doubtful"
```

- [ ] **Step 2: Run them to verify they fail**

Run: `.venv\Scripts\python -m pytest tests/test_lyrics.py -q -k "other_languages or own_script or own_script_lyrics"`
Expected: the Japanese, Telugu, Enna Sona and own-script cases fail. Tum Hi Ho and Bruno Mars pass already, as regression guards.

- [ ] **Step 3: Implement**

In `query_for`:
- A title inside 「」 or 『』 becomes the title, and the Latin text before it becomes the artist.
- Before splitting, a leading Latin word glued directly to CJK text is split off as the artist (`YOASOBIハルカ`).
- Strip Japanese version words, listed in a constant `JA_VERSION_WORDS` (ジャズアレンジ, アレンジ, カバー, 歌ってみた, フルver, ベース), and `Official Music Video` / `MV`.
- Cut the name at the first `TITLE_CUT` marker: `Full Video Song`, `Video Song`, `Full Song`, `Lyric Video`, `Lyrical`, `Full Video`. These are matched case-insensitively and only when at least two words come before them.

In `classify`, after `top` is built: when `top` holds records of more than one `script_of`, and exactly one non-Latin script is among them, keep only that script's records. The existing `same_lyrics` tie rule then applies to what is left.

- [ ] **Step 4: Run the whole lyrics suite**

Run: `.venv\Scripts\python -m pytest tests/test_lyrics.py tests/test_lyrics_extras.py -q`
Expected: all pass (the 39 earlier tests plus the new ones).

- [ ] **Step 5: Commit**

```bash
git add engine/saics/lyrics.py engine/tests/test_lyrics.py
git commit -m "Lyrics: find Japanese, Hindi and Telugu songs by their real titles; a song's own script wins a tie"
```

### Task 3: Extras via Gemini, with the backup hook

**Files:**
- Modify: `engine/saics/lyrics_extras.py`
- Test: `engine/tests/test_lyrics_extras.py`

**Interfaces:**
- Consumes: `detect_lang` (Task 1); `lyrics.parse_lrc`, `to_lrc`, `load_index`, `_write_atomic`, `INDEX`; `gemini_judge.ask`, `gemini_judge.GeminiError`.
- Produces:
  - `class ExtrasUnavailable(RuntimeError)`
  - `gemini_lines(texts: list[str], lang: str, latin: bool, ask) -> list[dict]`: each dict has `roman` and `en`, plus `orig` when `latin`. Raises `ExtrasUnavailable` on a bad reply after one retry.
  - `Backup = Callable[[list[str], str], tuple[list[str] | None, list[str] | None]]`: given the texts and the language, it returns `(roman or None, en or None)`.
  - `make_extras(folder: Path, ask=gemini_judge.ask, backup: Backup | None = None, force: bool = False, log=print) -> dict`: returns counts `{"gemini": n, "rules": n, "skipped": n, "none": n}`.

- [ ] **Step 1: Write the failing tests**

Use a temp folder with `.saics/lyrics/index.json` and `.lrc` files, a fake `ask` that returns JSON built from the prompt's numbered lines, and a fake `backup`.

```python
def test_gemini_extras_share_the_originals_timestamps(tmp_path): ...
    # original [00:01.00]沈むように / [00:03.00](blank) / [00:05.00]I'm with you
    # -> .roman.lrc and .en.lrc have the same 3 stamps; the blank stays blank; "I'm with you" is unchanged in both
    # index entry: lang "ja", extras ["roman","en"], extras_source {"roman":"gemini","en":"gemini"}, extras_of = sha1 of the .lrc text
def test_reply_with_wrong_count_is_rejected(tmp_path): ...      # ask always drops a line -> asked twice, then the backup is used, source "rules"
def test_reply_with_shuffled_indices_is_rejected(tmp_path): ...
def test_broken_json_is_retried_once(tmp_path): ...             # first reply garbage, second good -> gemini
def test_rerun_makes_no_gemini_call(tmp_path): ...              # second make_extras: ask not called, counts["skipped"] == 1
def test_changed_original_remakes_extras(tmp_path): ...         # rewrite <id>.lrc -> ask called again; files match the new lines
def test_latin_hindi_gets_devanagari_original(tmp_path): ...    # latin text moves to .roman.lrc; Gemini's `orig` becomes <id>.lrc; extras_of = sha1 of the new <id>.lrc
def test_latin_hindi_without_gemini_keeps_its_text(tmp_path): ... # backup only: <id>.lrc unchanged, no .roman.lrc, en only if backup gives it
def test_gemini_failure_stops_asking_for_the_rest_of_the_run(tmp_path): ...  # 3 songs, ask raises GeminiError on the first -> ask called once in total
def test_english_songs_get_no_extras(tmp_path): ...             # detect_lang None -> no files, no ask call
def test_retimed_track_gets_extras_at_its_own_times(tmp_path): ...
    # anchor A (gemini extras) + index entry B {source "retimed", anchor A} whose .lrc has the same texts at other times
    # -> B's extras carry B's timestamps, with each line's roman/en looked up by its original text in A
def test_prompt_contains_no_file_name(tmp_path): ...            # the captured prompt has no part of the index "file"
```

- [ ] **Step 2: Run them to verify they fail**

Run: `.venv\Scripts\python -m pytest tests/test_lyrics_extras.py -q`
Expected: the new tests fail with ImportError (`make_extras`).

- [ ] **Step 3: Implement**

The prompt gives:
- the language (e.g. `Japanese`), and the instruction to keep English lines as they are;
- the casual romanisation style from Global Constraints;
- the numbered non-blank lines `i<TAB>text`.

It asks for a JSON array `[{"i": int, "roman": str, "en": str}]` (plus `"orig"` in Devanagari when `latin`), with nothing else in the reply.

Parse the first `[...]` in the reply. Valid means the same set of `i` in the same order and no empty field where the source line has text.

For each track in the index with an `.lrc` and `detect_lang(...)[0]`:
- Skip it when `extras_of` matches and every source is `gemini`. It is also skipped when the sources are `rules` but Gemini is off for this run.
- Retimed entries come last. They get their lines from their anchor's mapping (original text → roman/en); a text missing from the map falls back to the backup for that line.
- Write the files with `_write_atomic`. When `latin` comes back without `orig`, keep the original.

Pass `dirs=[]` to `ask`, so Gemini gets no folder access.

- [ ] **Step 4: Run them to verify they pass**

Run: `.venv\Scripts\python -m pytest tests/test_lyrics_extras.py -q`
Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add engine/saics/lyrics_extras.py engine/tests/test_lyrics_extras.py
git commit -m "Lyrics extras: romanised and English lines from Gemini, checked line for line, made once per song"
```

### Task 4: Rule-based romanisation backup

**Files:**
- Modify: `engine/saics/lyrics_extras.py`, `engine/pyproject.toml`
- Test: `engine/tests/test_lyrics_extras.py`

**Interfaces:**
- Produces: `rules_backup(texts: list[str], lang: str) -> tuple[list[str] | None, None]`. It fits `Backup` and returns English as None.

- [ ] **Step 1: Check licences, then install.** Confirm on PyPI that `indic-transliteration` is MIT, `cutlet` MIT, `fugashi` MIT, `unidic-lite` BSD. Stop and ask the owner if any differs. Then run `.venv\Scripts\pip install indic-transliteration cutlet fugashi unidic-lite`, and add the four packages to `pyproject.toml` under a `lyrics` optional extra.

- [ ] **Step 2: Write the failing tests**

```python
def test_rules_hindi_is_casual():
    roman, en = rules_backup(["तुम ही हो"], "hi")
    assert en is None and roman[0].lower() == "tum hi ho"
def test_rules_telugu_has_no_diacritics():
    roman, _ = rules_backup(["గాలివాలుగా"], "te")
    assert roman[0].isascii() and roman[0].lower().startswith("gaali")
def test_rules_japanese_hepburn():
    roman, _ = rules_backup(["夜に駆ける"], "ja")
    assert roman[0].lower().replace(" ", "") == "yorunikakeru"
def test_rules_keep_english_lines():
    assert rules_backup(["I'm with you"], "ja")[0] == ["I'm with you"]
```

- [ ] **Step 3: Run them to verify they fail.** Run `.venv\Scripts\python -m pytest tests/test_lyrics_extras.py -q -k rules`. Expected: ImportError `rules_backup`.

- [ ] **Step 4: Implement `rules_backup`**

- Hindi/Telugu: `indic_transliteration.sanscript` to ITRANS, then simplified to casual ASCII by `_casual(s)`:
  - lowercase;
  - drop `~`, `^`, `.`, `` ` `` and `M`/`H` markers;
  - map `aa`/`A`→`aa`, `ii`/`I`→`ee`, `uu`/`U`→`oo`.
  - Drop the inherent final `a` for Hindi words (`tuma`→`tum`), but not for Telugu.
- Japanese: `cutlet.Cutlet()` with `use_foreign_spelling=False`.
- Lines that are already ASCII stay unchanged.
- Tune `_casual` until the tests pass. Then spot-check 5 real lines per language from the library, and put them in the commit message as romanised text only (no originals).

- [ ] **Step 5: Run the tests, then commit**

Run: `.venv\Scripts\python -m pytest tests/test_lyrics_extras.py -q` → all pass.

```bash
git add engine/saics/lyrics_extras.py engine/tests/test_lyrics_extras.py engine/pyproject.toml
git commit -m "Lyrics extras: rule-based romanisation when Gemini isn't available"
```

### Task 5: CLI wiring

**Files:**
- Modify: `engine/saics/cli.py` (`_lyrics`, the `lyrics` subparser)
- Test: `engine/tests/test_lyrics_extras.py`

**Interfaces:**
- Consumes: `make_extras`, `rules_backup`.
- Produces:
  - `saics lyrics <folder> [--force] [--force-extras] [--no-gemini] [--no-extras]`.
  - `fetch` runs first and `make_extras` after it.
  - `--no-gemini` passes an `ask` that raises `ExtrasUnavailable`.
  - `saics analyze` runs extras too, unless `--no-lyrics`.

- [ ] **Step 1: Write the failing test.** `test_cli_lyrics_runs_extras_after_fetch(monkeypatch, tmp_path)`: monkeypatch `fetch` and `make_extras` to record calls, run `cli.main(["lyrics", str(tmp_path), "--no-gemini"])`, and assert the order `["fetch", "extras"]` and that the `ask` passed raises.

- [ ] **Step 2: Run it to verify it fails.** Expected: FAIL (`make_extras` not called / unknown flag).

- [ ] **Step 3: Implement the wiring.**

- [ ] **Step 4: Run the full engine suite.** `.venv\Scripts\python -m pytest -q` → all pass (347 + new).

- [ ] **Step 5: Commit**

```bash
git add engine/saics/cli.py engine/tests/test_lyrics_extras.py
git commit -m "saics lyrics: make romanised and English lyrics after fetching"
```

### Task 6: The toggle and loading by kind (PC app and phone JS)

**Files:**
- Modify: `desktop/src/core/lrc.ts`, `desktop/src/core/lrc.test.ts`, `desktop/src/ui/Lyrics.tsx`, `desktop/src/ui/App.tsx`
- Modify: `app/src/lrc.ts` (kept identical to the desktop copy), `app/src/Lyrics.tsx`, `app/src/app/now-playing.tsx`, `app/modules/saics-player/index.ts`

**Interfaces:**
- Produces, in `lrc.ts`:
  - `type LyricKind = "orig" | "roman" | "en"`
  - `type LyricMode = LyricKind | "off"`
  - `lyricFile(trackId: string, kind: LyricKind): string`, giving `${id}.lrc`, `${id}.roman.lrc` or `${id}.en.lrc`
  - `nextMode(mode: LyricMode, have: ReadonlySet<LyricKind>): LyricMode`: cycles orig → roman → en → off → orig, skipping kinds not in `have` (and `orig` always exists)
  - `modeLabel(mode: LyricMode): string`: `orig`→"Lyrics", `roman`→"Romaji" for ja and "Sung" otherwise (builder's call, see the design check in Task 8), `en`→"English", `off`→"Lyrics"
- Native (Task 7) gains `getLyrics(trackId: string, kind?: LyricKind): Promise<string | null>`, with the default `"orig"`.
- `Lyrics` props gain `mode: LyricKind` and `onKinds(have: Set<LyricKind>)`. The component loads all three kinds once per track (cached per `id+kind`) and reports which exist.

- [ ] **Step 1: Write the failing vitest tests** in `lrc.test.ts`

```ts
test("nextMode cycles orig, roman, en, off", () => {
  const all = new Set<LyricKind>(["orig", "roman", "en"]);
  expect(nextMode("orig", all)).toBe("roman");
  expect(nextMode("roman", all)).toBe("en");
  expect(nextMode("en", all)).toBe("off");
  expect(nextMode("off", all)).toBe("orig");
});
test("nextMode skips kinds a song lacks", () => {
  expect(nextMode("roman", new Set<LyricKind>(["orig", "roman"]))).toBe("off");
  expect(nextMode("orig", new Set<LyricKind>(["orig"]))).toBe("off");
});
test("lyricFile names", () => {
  expect(lyricFile("ab12cd34", "en")).toBe("ab12cd34.en.lrc");
  expect(lyricFile("ab12cd34", "orig")).toBe("ab12cd34.lrc");
});
```

- [ ] **Step 2: Run them to verify they fail.** `cd desktop; npx vitest run src/core/lrc.test.ts`. Expected: FAIL (`nextMode` not exported).

- [ ] **Step 3: Implement.**
  - `lrc.ts` in both apps; afterwards `diff desktop/src/core/lrc.ts app/src/lrc.ts` must be empty.
  - Desktop `Lyrics` reads `.saics/lyrics/${lyricFile(id, kind)}`.
  - App.tsx keeps the mode in localStorage key `saics.lyrics`: values `orig|roman|en|off`, with old `on` read as `orig`.
  - Phone `now-playing.tsx` keeps the mode in memory, replacing `showLyrics`/`lyricsShown` with `lyricMode`/`setLyricMode`.
  - The Word button's label is `modeLabel(mode)`, and it is lit unless `off`.
  - When a new song lacks the current kind, show `orig` for that song without changing the stored mode.

- [ ] **Step 4: Verify.**
  - `npx vitest run` → all pass.
  - `npx tsc --noEmit -p .` in `desktop` and in `app` → clean.
  - PC app (preview server): play a Japanese song with extras (from Task 8's run, or a hand-made fixture `.roman.lrc` in the scratchpad's test folder). Click Lyrics three times and read the label and line each time.

- [ ] **Step 5: Commit**

```bash
git add desktop/src app/src app/modules/saics-player/index.ts
git commit -m "Lyrics toggle: Original, romanised, English, off (phone and PC)"
```

### Task 7: Phone native: read the extra files

**Files:**
- Modify: `app/modules/saics-player/android/src/main/java/com/saics/player/LyricsFiles.kt`, `SaicsPlayerModule.kt` (`getLyrics`)
- Test: `app/modules/saics-player/android/src/test/java/com/saics/player/LyricsFilesTest.kt`

**Interfaces:**
- Produces:
  - `LyricsFiles.fileName(trackId: String, kind: String = "orig"): String?`, giving `<id>.lrc`, `<id>.roman.lrc` or `<id>.en.lrc`. Any other kind, or a non-hex id, returns null.
  - `LyricsFiles.find(saicsDoc, trackId, kind, children)`.
  - `AsyncFunction("getLyrics") { trackId: String, kind: String? -> ... }`, where a null kind means `"orig"`.

- [ ] **Step 1: Write the failing tests:** `fileNameForEachKind`, `unknownKindIsNull` (`"../x"` and `"fr"` → null), `findLooksUpTheKindsFile`.
- [ ] **Step 2: Run them to verify they fail.** Run the Gradle unit tests through the owner's terminal tab, with the script-file pattern: `.\gradlew :saics-player:testDebugUnitTest`. Expected: compile failure (no `kind` parameter).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run them to verify they pass.** Same command → BUILD SUCCESSFUL, LyricsFilesTest 5+ passed.
- [ ] **Step 5: Commit**

```bash
git add app/modules/saics-player/android/src
git commit -m "Phone: read romanised and English lyric files by kind"
```

### Task 8: Run it on the library, ship to the phone, document

**Files:**
- Modify: `PLAN.md` (the "Synced lyrics" section: three-way lyrics, coverage numbers, the `--force-extras` / `--no-gemini` flags, never in Ride mode)

- [ ] **Step 1: Re-fetch with the new search.** Run `saics lyrics "C:\Users\ASUS\Music\songs" --force --no-extras` (lrclib, titles only, approved). Record before/after matched counts for hi/ja/te songs.
- [ ] **Step 2: Make the extras.** Run `saics lyrics "C:\Users\ASUS\Music\songs"` in the background, logging to the scratchpad. Report the counts: gemini, rules, none.
- [ ] **Step 3: Spot-check without pasting lyrics in chat.** For 3 Japanese, 3 Hindi and 2 Telugu songs, check:
  - line counts are equal across the three files;
  - the romanised lines are ASCII;
  - the English lines aren't copies of the original.

  Tell the owner which songs to look at on the phone.
- [ ] **Step 4: Ship to the phone.**
  - `saics sync-phone "C:\Users\ASUS\Music\songs"`.
  - Build the release APK and install it in the owner's terminal tab (the script-file pattern).
  - Screenshot Now Playing on a Japanese song in each of the 4 modes, and check the labels against the design (Archivo Narrow / Serif, `color.unread` for the next line).
  - Pause playback afterwards.
- [ ] **Step 5: Ask about the offline English model.** Ask the owner whether to download MADLAD-400 (~6 GB, Apache-2.0) for songs left without English. If yes, that's a follow-up task: an `en` backup through `transformers`, behind `--offline-english`.
- [ ] **Step 6: Commit `PLAN.md`.**

```bash
git add PLAN.md
git commit -m "PLAN: three-way lyrics (original, romanised, English) for Hindi, Japanese and Telugu"
```
