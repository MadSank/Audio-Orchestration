# Synced Lyrics — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Time-synced lyrics from LRCLIB for the library, retimed onto speed/pitch versions, copied to the phone by one command, and shown line by line on the phone's Now Playing and the PC app.

**Architecture:** A new engine module `saics.lyrics` fetches and matches lyrics on the PC and writes `.saics/lyrics/<track id>.lrc` plus `index.json`; a second pass retimes anchors onto same-recording versions with chroma DTW. `saics sync-phone` pushes `.saics/` to the phone with adb. Both players read the `.lrc` beside the bundles and pick the line from the main song's position.

**Tech Stack:** Python 3.12 (stdlib `urllib` for HTTP, numpy, librosa DTW), pytest; PC app Vite + React + TypeScript + vitest; phone Expo/React Native + Kotlin module (`app/modules/saics-player`).

**Spec:** `docs/superpowers/specs/2026-12-04-synced-lyrics-design.md`

## Global Constraints
- LRCLIB API (checked against its docs): `GET https://lrclib.net/api/search?q=…` (max 20 records), `GET /api/get/{id}`; record fields `id, trackName, artistName, albumName, duration, instrumental, syncedLyrics, plainLyrics`. Only `syncedLyrics` is used.
- Requests from the PC only, one at a time, ≥ 0.5 s apart, User-Agent `SAICS lyrics fetcher (personal music player)` — no personal details.
- Analysis writes only inside `<MusicFolder>/.saics/`; audio files are never touched; lyrics are never committed or published (website/eval pages never show them).
- No bundle schema change: lyrics live in `.saics/lyrics/`.
- Strict matching: better no lyrics than wrong ones. Retiming only onto same-recording speed/pitch versions.
- Lyrics are never shown in Ride mode or spoken in the helmet.
- Design: Obi Night tokens (current line amber `#FFB547` family as used by the app's theme, others warm off-white dimmed). Check phone UI with Expo MCP screenshots.
- Commits: no Claude co-author or "Generated with" lines; ask before pushing.

## Review Focus
1. Song whose LRCLIB record is the right title but another artist's cover (same length ±2 s): rejected unless the artist matches when the file name has one (test in Task 1).
2. LRC with metadata tags (`[ar:]`, `[offset:+250]`), blank timed lines and multiple stamps per line: parsed correctly, offset applied (tests in Tasks 1 and 5).
3. No network / LRCLIB 5xx / timeout: fetch stops cleanly, keeps what it has, re-run resumes (test in Task 2).
4. Track renamed after fetching (new id or new path): stale `.lrc` not shown for the wrong song; index keyed by track id (test in Task 2).
5. Seeking/jumping backwards and mixes: the shown line is recomputed from position every update, never "advanced" incrementally (tests in Tasks 5 and 6).

---

### Task 1: LRC parsing and strict matching (engine, pure)

**Files:**
- Create: `engine/saics/lyrics.py`
- Test: `engine/tests/test_lyrics.py`

**Interfaces:**
- Produces: `parse_lrc(text: str) -> list[tuple[float, str]]` — sorted `(seconds, line)`; applies `[offset:±ms]` (positive = earlier, per LRC); keeps empty lines as breaks; one entry per timestamp when a line has several.
- Produces: `to_lrc(lines: list[tuple[float, str]]) -> str` (`[mm:ss.xx]` stamps).
- Produces: `query_for(file: str) -> tuple[str, str | None]` — `(title, artist_or_None)` from the file stem via `groups.clean_stem`, version markers stripped; artist only when the stem has an `Artist - Title` shape.
- Produces: `pick_match(records: list[dict], title: str, artist: str | None, duration_s: float, tol_s: float = 2.0) -> dict | None` — keep records with `syncedLyrics`, not `instrumental`, `|duration - duration_s| <= tol_s`, title token overlap (tokens as in `groups.TOKEN`, NFKC-lowercased) ≥ 0.8 of the shorter title, and artist token overlap ≥ 0.5 when `artist` is given; among survivors the closest duration; ties → `None` (doubtful).

- [ ] **Step 1: Write failing tests**

```python
def test_parse_lrc_offset_multi_stamps_and_tags():
    t = "[ar:X]\n[offset:+500]\n[00:10.00][00:20.50]Hello\n[00:15.00]\n"
    assert parse_lrc(t) == [(9.5, "Hello"), (14.5, ""), (20.0, "Hello")]

def test_round_trip():
    lines = [(1.25, "a"), (62.0, "b")]
    assert parse_lrc(to_lrc(lines)) == lines

def test_query_for_strips_junk_and_versions():
    assert query_for("YOASOBI - KILLA (Official Music Video) [slowed + reverb].mp3") == ("KILLA", "YOASOBI")
    assert query_for("Bad Romance Lyrics.mp3") == ("Bad Romance", None)

REC = dict(id=1, trackName="KILLA", artistName="YOASOBI", duration=184.0, instrumental=False,
           syncedLyrics="[00:01.00]x", plainLyrics="x")

def test_pick_match_accepts_close_duration_and_title():
    assert pick_match([REC], "KILLA", "YOASOBI", 185.5)["id"] == 1

def test_pick_match_rejects_wrong_artist_same_length():
    assert pick_match([dict(REC, artistName="Someone Else")], "KILLA", "YOASOBI", 184.0) is None

def test_pick_match_rejects_far_duration_unsynced_and_instrumental():
    assert pick_match([dict(REC, duration=190.0)], "KILLA", None, 184.0) is None
    assert pick_match([dict(REC, syncedLyrics=None)], "KILLA", None, 184.0) is None
    assert pick_match([dict(REC, instrumental=True)], "KILLA", None, 184.0) is None

def test_pick_match_tie_is_doubtful():
    assert pick_match([REC, dict(REC, id=2)], "KILLA", None, 184.0) is None
```

- [ ] **Step 2: Run** `cd engine; pytest -q tests/test_lyrics.py` — Expected: FAIL (module missing).
- [ ] **Step 3: Implement** the four functions in `engine/saics/lyrics.py` (identical-content ties, e.g. two records with the same `syncedLyrics`, are not doubtful: pick the lower id).
- [ ] **Step 4: Run** the tests, then `pytest -q` — Expected: all pass. `ruff check . ; ruff format --check .` clean.
- [ ] **Step 5: Commit** `git commit -m "Lyrics: LRC parsing and strict LRCLIB matching"`

### Task 2: Fetch from LRCLIB into `.saics/lyrics/`

**Files:**
- Modify: `engine/saics/lyrics.py`; `engine/saics/cli.py` (subcommand `lyrics`; `analyze` runs it at the end unless `--no-lyrics`)
- Test: `engine/tests/test_lyrics.py`, `engine/tests/test_cli.py`

**Interfaces:**
- Produces: `class Lrclib` with `search(q: str) -> list[dict]` and `get(record_id: int) -> dict | None`; constructor `Lrclib(base="https://lrclib.net", delay_s=0.5, timeout_s=15, opener=urllib.request.urlopen)`; raises `LyricsUnavailable` on network errors/5xx (404 → `None`/`[]`).
- Produces: `fetch(folder: Path, client: Lrclib, force: bool = False, log=print) -> dict` → counts `{"matched", "skipped", "doubtful", "instrumental", "override"}`. Writes `.saics/lyrics/<id>.lrc` and `.saics/lyrics/index.json`: `{ "<track id>": {"file", "source": "lrclib"|"override"|"retimed"|"none", "record_id", "query", "anchor": null} }`. Tracks already in the index (same id) are skipped unless `force`. Reads `.saics/lyrics_overrides.csv`: rows `file,<record id>` or `file,none` (# comments).
- Track list, ids and durations come from `.saics/library.json` and each bundle's `track.duration_s`.

- [ ] **Step 1: Write failing tests** (fake opener returning canned JSON; tmp music folder with `library.json` + two bundles)

```python
def test_fetch_writes_lrc_and_index(tmp_path): ...       # matched track -> <id>.lrc; index source "lrclib", record_id set
def test_fetch_skips_known_unless_force(tmp_path): ...   # second run makes 0 requests; force=True re-queries
def test_override_id_and_none(tmp_path): ...             # "file,42" -> get(42) used; "file,none" -> no lrc, source "none"
def test_network_error_keeps_progress(tmp_path): ...     # opener raises on 2nd song: 1st saved, index written, LyricsUnavailable surfaced as a clean message
def test_index_keyed_by_track_id_not_path(tmp_path): ... # renamed file with same id keeps lyrics; a new id gets none until fetched
def test_cli_lyrics_and_analyze_no_lyrics_flag(): ...    # parser accepts `lyrics <folder> [--force]` and `analyze ... --no-lyrics`
```

- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** `Lrclib`, `fetch`, CLI wiring (`saics lyrics "<MusicFolder>" [--force]`). Query = `query_for(file)`; search with `q = f"{artist} {title}"` when artist else `title`; `pick_match`; write files atomically (temp then rename).
- [ ] **Step 4: Run** tests + full suite — Expected: pass.
- [ ] **Step 5: Commit** `git commit -m "Lyrics: fetch from LRCLIB into .saics/lyrics with overrides and resumable index"`

### Task 3: Retime anchors onto same-recording versions

**Files:**
- Modify: `engine/saics/lyrics.py` (`time_map`, `retime`, `retime_versions`; `fetch` calls `retime_versions` at the end)
- Test: `engine/tests/test_lyrics.py`

**Interfaces:**
- Consumes: `library.json` groups/versions; cached `.saics/features/<id>.npz` (beat-level `chroma`, 12×n_beats) and bundle `beats`.
- Produces: `RETIME_VERSIONS = {"original", "slowed", "reverb", "sped up", "nightcore", "8d", "bass boosted", "lofi", "vinyl", "underwater", "lyrics"}` — a combined label (e.g. `"slowed+reverb"`) qualifies only if every part is in the set. Never: english, japanese, cover, remix, instrumental, acoustic, extended, ringtone, ai cover.
- Produces: `time_map(chroma_a, beats_a, chroma_b, beats_b) -> tuple[Callable[[float], float], float]` — maps anchor seconds to version seconds via DTW on beat chroma, best of 12 transpositions; second value is a confidence in [0, 1].
- Produces: `retime(lines, fmap) -> list[tuple[float, str]]` (drops lines mapped outside the version).
- Produces: `retime_versions(folder: Path, min_conf: float, log=print) -> int` — for each group, each member without its own lyrics and with a qualifying label, from an anchor in the same group whose label also qualifies; writes `.lrc` and index `source: "retimed", anchor: <anchor id>`; skips when confidence < `min_conf`.

- [ ] **Step 1: Write failing tests** (synthetic chroma: a random 12×200 sequence; version = same sequence time-stretched ×1.25 and rolled +3 semitones)

```python
def test_time_map_recovers_stretch_and_transposition():
    fmap, conf = time_map(ca, beats_a, cb, beats_b)
    assert abs(fmap(40.0) - 50.0) < 0.5 and conf > 0.8
def test_unrelated_audio_has_low_confidence(): ...        # random vs random: conf < 0.5
def test_retime_drops_lines_outside_version(): ...
def test_label_rules(): ...                               # "slowed+reverb" ok; "english", "cover", "slowed+remix" not
def test_retime_versions_never_crosses_language(tmp_path): ...  # anchor original, member "english": no lrc written
```

- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** with `librosa.sequence.dtw` on cosine distance; confidence from the mean path similarity. Pick `min_conf` by running on the library's known slowed/nightcore pairs (Task 7) — start at 0.7; record the chosen value as a module constant `MIN_CONF`.
- [ ] **Step 4: Run** tests + full suite — Expected: pass.
- [ ] **Step 5: Commit** `git commit -m "Lyrics: retime onto slowed/nightcore/re-upload versions with DTW, never across covers or languages"`

### Task 4: `saics sync-phone`

**Files:**
- Create: `engine/saics/phone_sync.py`; Modify: `engine/saics/cli.py`
- Test: `engine/tests/test_phone_sync.py`

**Interfaces:**
- Produces: `plan_sync(local_saics: Path, state: dict) -> tuple[list[str], list[str]]` — `(to_push, to_delete)` relative paths under `.saics/`; a file is pushed when its `(size, mtime_ns)` differs from `state`; deleted when in `state` but gone locally. Only paths under `.saics/` ever appear.
- Produces: `sync(folder: Path, device_path: str = "/sdcard/Music/songs", run=subprocess.run, log=print) -> dict` → `{"pushed", "deleted", "unchanged"}`; uses `adb push <local> <device_path>/.saics/<rel>` and `adb shell rm "<device_path>/.saics/<rel>"`; keeps state in `.saics/phone_sync.json`; first checks `adb get-state` is `device` and that `<device_path>` exists (`adb shell ls`), else stops with a clear message.
- CLI: `saics sync-phone "<MusicFolder>" [--device-path …] [--dry-run]`.

- [ ] **Step 1: Write failing tests** (fake `run` recording commands)

```python
def test_plan_pushes_new_and_changed_deletes_gone(tmp_path): ...
def test_never_touches_paths_outside_saics(tmp_path): ...     # every adb command targets <device>/.saics/
def test_dry_run_runs_no_push_or_rm(tmp_path): ...
def test_no_device_stops_cleanly(tmp_path): ...               # get-state != device -> message, nothing pushed
def test_state_updated_only_for_successful_pushes(tmp_path): ...
```

- [ ] **Step 2: Run** — Expected: FAIL. **Step 3: Implement.** **Step 4: Run** tests + suite — pass.
- [ ] **Step 5: Verify on the real phone** (owner's phone connected): `saics sync-phone "C:\Users\ASUS\Music\songs" --dry-run`, confirm the device path with the owner if `/sdcard/Music/songs` is not where their copy lives, then a real run; open the app and check the library still loads.
- [ ] **Step 6: Commit** `git commit -m "saics sync-phone: push .saics to the phone over adb, changed files only"`

### Task 5: Lyrics view in the PC app

**Files:**
- Create: `desktop/src/core/lrc.ts`, `desktop/src/core/lrc.test.ts`, `desktop/src/ui/Lyrics.tsx`
- Modify: `desktop/src/ui/App.tsx` (mount the view on the now-playing area, toggle), `desktop/src/ui/styles.css`

**Interfaces:**
- Produces: `parseLrc(text: string): { t: number; line: string }[]` (same rules as `parse_lrc`, incl. offset) and `lineAt(lines, seconds): number` (index of the last line with `t <= seconds`, `-1` before the first).
- `Lyrics` props: `{ trackId: string | null; position: number; source: Source }` — loads `.saics/lyrics/<trackId>.lrc` with `source.text`, caches per id; renders nothing when the file is missing or the toggle is off; current line large and amber, next line dimmer; recomputes `lineAt` from `position` on every render (jumps/seeks need nothing else). During a mix it receives the main song's id/position from the player.

- [ ] **Step 1: Write failing vitest cases**

```ts
test("offset and multiple stamps", () => {
  expect(parseLrc("[offset:+500]\n[00:10.00][00:20.50]Hello")).toEqual([{ t: 9.5, line: "Hello" }, { t: 20, line: "Hello" }]);
});
test("lineAt goes backwards after a jump", () => {
  const l = parseLrc("[00:01.00]a\n[00:05.00]b\n[00:09.00]c");
  expect(lineAt(l, 9.5)).toBe(2); expect(lineAt(l, 4.9)).toBe(0); expect(lineAt(l, 0.5)).toBe(-1);
});
```

- [ ] **Step 2: Run** `cd desktop; npx vitest run` — Expected: FAIL. **Step 3: Implement** `lrc.ts`, `Lyrics.tsx`, mount in `App.tsx` (toggle stored in localStorage). **Step 4: Run** vitest (all 22+ pass) and `npm run build`.
- [ ] **Step 5: Verify in the browser** with the dev server against the real library: a song with lyrics shows the current line; turning the record by hand (seek) moves the line both ways; a song without lyrics shows nothing; take a screenshot.
- [ ] **Step 6: Commit** `git commit -m "PC app: synced lyrics view"`

### Task 6: Lyrics view on the phone

**Files:**
- Modify: `app/modules/saics-player/android/src/main/java/com/saics/player/SaicsPlayerModule.kt` (AsyncFunction `getLyrics`), the module's TS binding (`app/modules/saics-player/index.ts` or equivalent)
- Create: `app/src/lrc.ts` (+ test if the app has a JS test runner; otherwise the Kotlin side is tested)
- Modify: `app/src/app/now-playing.tsx`; `app/src/theme/tokens.ts` if a lyrics type style is missing

**Interfaces:**
- Produces (Kotlin → JS): `getLyrics(trackId: String): String?` — reads `.saics/lyrics/<trackId>.lrc` through the same SAF tree walk as `walkSaics` (also look in app storage where phone-analysed bundles live); `null` when absent.
- Produces: `app/src/lrc.ts` with `parseLrc` / `lineAt` identical in behaviour to Task 5.
- Now Playing shows the two-line view under the record; hidden when the toggle is off and never rendered in Ride mode (`Ride.tsx` untouched).

- [ ] **Step 1: Write failing tests** — Kotlin unit test for the path lookup helper (id → `.saics/lyrics/<id>.lrc`, missing → null) in `app/modules/saics-player/android/src/test/...`; the same `parseLrc`/`lineAt` cases as Task 5 for `app/src/lrc.ts`.
- [ ] **Step 2: Run** `cd app/android; .\gradlew :saics-player:testDebugUnitTest` — Expected: FAIL. **Step 3: Implement.** **Step 4: Run** — pass.
- [ ] **Step 5: Verify on device/emulator** (`npx expo run:android`, after `saics sync-phone`): lyrics follow the song, a Forever jump moves the line on the next update, Next during a mix switches lyrics when the new song becomes main, Ride mode shows none. Expo MCP screenshot against the design.
- [ ] **Step 6: Commit** `git commit -m "Phone: synced lyrics on Now Playing"`

### Task 7: Run on the library and record results

**Files:**
- Modify: `PLAN.md` (new "Synced lyrics" section with checkboxes ticked and the numbers)

- [ ] **Step 1:** `saics lyrics "C:\Users\ASUS\Music\songs"` — note counts (matched / doubtful / skipped / instrumental) and how many versions were retimed.
- [ ] **Step 2:** Spot-check 10 matched and 5 retimed songs in the PC app (correct song, lines on time); tune `MIN_CONF` if a retimed one drifts; add overrides for any wrong match found.
- [ ] **Step 3:** `saics sync-phone "C:\Users\ASUS\Music\songs"`; check on the phone.
- [ ] **Step 4:** PLAN.md section: what was built, coverage numbers, `MIN_CONF`, how to fix a wrong match (`lyrics_overrides.csv`), and that lyrics never appear in Ride mode.
- [ ] **Step 5: Commit** `git commit -m "Synced lyrics: library run, coverage, PLAN.md"`
