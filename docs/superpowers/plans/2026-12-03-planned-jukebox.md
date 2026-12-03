# Planned Jukebox Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The Infinite Jukebox with portals mode, plus a queue where the owner pins songs to fixed slots and a planner fills the other slots with bridge songs, portal-first, re-planning when a pin moves. Python reference first, then the phone.

**Architecture:** `engine/saics/jukebox.py` holds the planner (`plan_queue`, beam search over `(file, landing bar)`) and the walk (`JukeboxWalk`: completions, un-ban on loop-back, slots, planned hand-offs), reusing `mixwalk.py`'s `TrackInfo`, `ForeverSteps`, `Move`. Per-song facts the phone can't derive from `portals.json` (final stretch start, cut bar, bar length) go into a new sidecar `.saics/jukebox.json` (schema `saics.jukebox/1`), so `portals.json` and the PC app are untouched. `Jukebox.kt` mirrors `jukebox.py`; Engine.kt drives it through a small `SongWalk` interface shared with `MixWalk`; `PlaybackService` adds the station; the app gets a Plan screen.

**Tech Stack:** Python 3.12, pytest, pydantic; Kotlin + JUnit (JVM unit tests), Media3 service; Expo / React Native, TypeScript.

**Spec:** `docs/superpowers/specs/2026-12-03-planned-jukebox-design.md`

## Global Constraints

- Work in a git worktree `C:\saics-jukebox` on branch `jukebox` (from `v6`); never switch branches in `C:\saics` (another session works there). Commit messages without any Claude co-author or "Generated with" line. Ask before pushing.
- Don't touch `eval/round5`, `engine/saics/round5.py`, `engine/saics/gemini_judge.py`, `portal_check.py`.
- Hard rule 1: every ride action works from Next / Previous / Play-Pause; hard rule 3: write only inside `.saics/`; hard rule 7: hand-offs land on downbeats, never assume 4/4 (bar lengths come from downbeats); hard rule 8: a new file gets its own schema, pydantic model and app-side type in the same change.
- Constants: completions default **2** (setting 1-5); `PORTAL_SCORE_MIN = 0.6`; `MIN_DWELL_S = 30.0`; `NEXT_REACH_BARS = 2`; `REPEAT_ONE_GAP_S = 1.5`; beam width **256**.
- Hand-off value: portal = `1 + score`; cut = `0.5*tempo + 0.4*key + 0.1*(target has exits)`, `tempo = max(0, 1 - d/0.08)` with `d` the relative tempo gap after folding x2 / x0.5, `key = 1 if camelot_compatible else 0`.
- Pins are exact files; bridges any walkable file; no song group twice in a plan (pins included); pinned groups never bridges; two pins need >= 1 slot between them.

## Review Focus

1. **A pin moved to before or onto the slot playing** (mid-ride): re-plan must keep the playing song and slot, and refuse or clamp a pin at or below the current slot rather than crash. Test in Task 2 (`test_replan_rejects_pin_in_the_past`).
2. **A pinned file missing from the graph or not walkable** (deleted, Lofi VHS, set aside): `plan_queue` raises a clear `ValueError` naming it; the phone shows the message instead of starting. Test in Task 2 (`test_unknown_or_unwalkable_pin`).
3. **`jukebox.json` missing or old** (owner hasn't re-run the PC step): the phone still plans, treating the final stretch as the whole song and the cut bar as the song's end; the plan still plays. Test in Task 5 (`plansWithoutSidecar`).
4. **A skip during the last bars before a planned portal, or after the planned exit bar has passed**: the walk still lands on the planned song (cut on next phrase) and the slot moves exactly once. Test in Task 3 (`test_skip_after_planned_exit_still_lands_on_plan`).
5. **Previous within 5 s on slot 1, and Previous after a skip chain**: slot never goes below 1; the previous slot's song replays from its top. Test in Task 3 (`test_previous_on_first_slot_restarts`).

---

### Task 0: Worktree

- [ ] `git -C C:\saics worktree add C:\saics-jukebox -b jukebox v6`
- [ ] Engine tests run from `C:\saics-jukebox\engine` with the main venv: `C:\saics\engine\.venv\Scripts\python.exe -m pytest -q` (cwd first on `sys.path`, so the worktree's `saics` is imported). Expected: same pass count as `C:\saics`.
- [ ] For the app (Task 6): junction `C:\saics-jukebox\app\node_modules` to `C:\saics\app\node_modules` (`New-Item -ItemType Junction`), then `npx expo prebuild --platform android` in the worktree's `app`.

### Task 1: Sidecar `jukebox.json` and per-song final stretch

**Files:**
- Modify: `engine/saics/schema.py` (add `JUKEBOX_SCHEMA = "saics.jukebox/1"`, `JukeboxTrack`, `JukeboxIndex`)
- Modify: `engine/saics/mixwalk.py` (`TrackInfo.camelot: str = ""`, filled in `load_walk_graph`; `ForeverSteps.stop_at: int | None = None` and `ForeverSteps.reset_bans()`)
- Create: `engine/saics/jukebox.py` (this task: `final_from`, `cut_at`, `write_index`, `read_index`)
- Modify: `engine/saics/portals.py` (`write_graph` also calls `jukebox.write_index`)
- Modify: `engine/saics/cli.py` (`saics jukebox-index "<folder>"`)
- Modify: `app/src/types/analysis.ts` (`JUKEBOX_SCHEMA`, `JukeboxTrack`), `engine/tests/test_schema_contract.py`
- Test: `engine/tests/test_jukebox.py`

**Interfaces:**
- Produces: `JukeboxTrack(final_from: int, cut_at: int, bar_s: float)`; `JukeboxIndex(schema, generated: str, tracks: dict[str, JukeboxTrack])`; `final_from(t: TrackInfo) -> int`; `cut_at(t: TrackInfo) -> int`; `write_index(folder, graph: dict[str, TrackInfo]) -> JukeboxIndex`; `read_index(folder) -> JukeboxIndex | None`. `ForeverSteps(..., stop_at=None)`: at `bar >= stop_at` no jump is taken (plain play); `reset_bans()` clears `used` and `recent`.
- Definitions: `final_from` = `last_back + 1` where `last_back` is computed exactly as `ForeverSteps.__init__` does (loopable, last repeat-back else last break-back); with no `last_back`, the first bar whose start is >= `bar_t[n] - 60.0`, floored at 0. `cut_at` = the last `is_phrase` bar in `[final_from, outro_bar or n)`, else `n`. `bar_s` = `(bar_t[n] - bar_t[0]) / n`.

- [ ] **Step 1: failing tests** in `test_jukebox.py` on a synthetic `TrackInfo` (64 bars of 2.0 s, sections of 16 bars, jumps incl. a repeat back-jump from bar 47 to 15):
  - `test_final_from_after_last_back`: `final_from(t) == 48`.
  - `test_final_from_without_back_jumps`: no jumps, 64 bars x 2 s -> `final_from == 34` (first bar starting at >= 68 s).
  - `test_cut_at_last_phrase_before_outro`: `outro_bar=60` -> `cut_at == 56`.
  - `test_stop_at_blocks_jumps`: a `ForeverSteps` with `stop_at=40` never returns a jump for bars >= 40 over a long run (seeded).
  - `test_reset_bans_reoffers_used_jump`: take the last-chance jump once, it isn't offered again; after `reset_bans()` it is.
  - `test_index_roundtrip(tmp_path)`: `write_index` then `read_index` gives the same values; `read_index` returns `None` for a missing file or another schema.
  - In `test_schema_contract.py`: `test_jukebox_schema_matches` (schema string and `JukeboxTrack` fields equal the TS interface).
- [ ] **Step 2:** run `python -m pytest tests/test_jukebox.py tests/test_schema_contract.py -q` -> FAIL (import errors).
- [ ] **Step 3:** implement per Interfaces. `write_index` writes `<folder>/.saics/jukebox.json`; `write_graph` calls it after `portals.json` (it has the bundles via `load_walk_graph(folder)`).
- [ ] **Step 4:** run the full engine suite -> PASS, ruff clean (`ruff check . ; ruff format --check .`).
- [ ] **Step 5:** commit `Jukebox: final stretch per song, in a jukebox.json sidecar`.

### Task 2: The planner

**Files:**
- Modify: `engine/saics/jukebox.py`
- Test: `engine/tests/test_jukebox.py`

**Interfaces:**
- Consumes: Task 1 (`final_from`, `cut_at`, `TrackInfo.camelot`); `portals.camelot_compatible`; `mixwalk.PORTAL_SCORE_MIN`, `MIN_DWELL_S`.
- Produces:
  - `@dataclass Handoff(kind: str, at: int, to_bar: int, score: float, pair: str, offset_ms: float, value: float)`; `kind` is `"portal"` or `"cut"`; `at` is the exit bar in the outgoing song (for a cut, its `cut_at`).
  - `@dataclass Slot(slot: int, track: str, pinned: bool, land_bar: int, handoff: Handoff | None)` (`handoff` = into the next slot; `None` on the last planned slot).
  - `@dataclass Plan(slots: list[Slot], repeats: bool, completions: int)`; `Plan.track_at(slot) -> str | None`.
  - `handoff(x: TrackInfo, land: int, y: TrackInfo, completions: int) -> Handoff`.
  - `plan_queue(graph: dict[str, TrackInfo], pins: dict[int, str], completions: int = 2, current: tuple[int, str, int] | None = None, beam: int = 256) -> Plan`. `current = (slot, track, land_bar)` re-plans mid-ride: that slot is fixed as given, earlier slots are copied from nowhere (the result starts at `current`'s slot). Raises `ValueError` for: slot < 1, two pins less than 2 apart, a pin at or before `current`'s slot, an unknown / unwalkable pinned id, two pins in one group.
- Usable portal rule (`handoff`): `e.to == y.id`, `not e.same_group`, `e.score >= PORTAL_SCORE_MIN`, `y.walkable`, `e.from_bar >= final_from(x)`, and if `completions == 1` and `land >= final_from(x)`: `x.bar_t[e.from_bar] - x.bar_t[land] >= MIN_DWELL_S`. Best usable by score; `to_bar`/`offset_ms`/`pair` from that edge. Cut: `at = cut_at(x)`, `to_bar = y.entries[0]`.
- Search: beam over states `(total value, -total tempo gap, track ids tuple, land bar, used groups)`, slot by slot from the first slot (1, or `current`'s) to the last pin. A pinned slot transitions every state into the pin; a free slot expands into every walkable track whose group is unused and not pinned. Keep the top `beam` states by `(value, -tempo gap, ids)` (ids ascending as the final tie-break, so plans are deterministic). If a free slot has no candidate for any state, allow used groups (not the previous slot's) with value `-0.5` and set `repeats = True`. Cache `handoff` per `(x, land, y)`.

- [ ] **Step 1: failing tests** (helper `g = synth(...)` builds `TrackInfo`s with 64 bars x 2 s, `final_from` 48 via a back-jump at 47, bpm/camelot/group per id, portals given as `(from_bar, to, to_bar, score)`):
  - `test_exact_length_chain`: portals A->X(50), X->B(52); pins `{1: "A", 3: "B"}` -> slots `["A", "X", "B"]`, both hand-offs `"portal"`.
  - `test_best_scoring_chain_wins`: A->X 0.7, X->B 0.7, A->Y 0.9, Y->B 0.95 -> bridge `Y`.
  - `test_portal_beats_cut`: A->X portal only into X; Y has perfect tempo/key but no portals -> `X`.
  - `test_cut_prefers_close_tempo_and_key`: no portals; bridges at 120/8A, 150/3B, pins at 120/8A -> the 120/8A bridge; hand-offs `"cut"` with `at == cut_at`.
  - `test_half_time_counts_as_close`: a 60 bpm candidate beats a 100 bpm one next to 120 bpm pins.
  - `test_portal_must_be_on_final_stretch`: an A->X portal from bar 20 (before `final_from`) is not usable -> hand-off `"cut"`.
  - `test_completions_one_respects_landing`: completions=1, `handoff(X, land=50, B, 1)` with X->B portals from bars 52 (4 s after landing) and 60 (20 s) -> `"cut"`; with a third from bar 63 (26 s) still `"cut"`; with land=10 (before `final_from`) the bar-52 portal is usable -> `"portal"`.
  - `test_no_repeats_and_pins_not_bridges`: a graph where the best route revisits a group -> plan has unique groups; pin groups don't appear in free slots.
  - `test_pool_too_small_flags_repeats`: 3 songs, pins at 1 and 5 -> a plan exists and `repeats is True`.
  - `test_first_slot_planned_when_not_pinned`: pins `{3: "B"}` -> slots 1 and 2 are chosen and slot 2's hand-off into B is a portal where one exists.
  - `test_replan_keeps_current`: `current=(2, "X", 50)`, pins `{5: "B"}` -> result starts with `Slot(2, "X", ...)` and ends with B at 5.
  - `test_moving_a_pin_replans`: same pins but B moved 3 -> 5 changes the slot count and the bridges, and every hand-off is recomputed.
  - `test_replan_rejects_pin_in_the_past`, `test_unknown_or_unwalkable_pin`, `test_adjacent_pins_rejected`: `ValueError`.
  - `test_deterministic`: two calls give equal plans.
- [ ] **Step 2:** run -> FAIL.
- [ ] **Step 3:** implement per Interfaces.
- [ ] **Step 4:** run -> PASS; then time `plan_queue` on the real library (`load_walk_graph(r"C:\Users\ASUS\Music\songs")`, 3 pins up to slot 8): note the time in the commit message; if over 10 s, cut candidates per free slot to the 64 best one-step hand-offs from each state before the beam (keeps portals first).
- [ ] **Step 5:** commit `Jukebox planner: pinned slots, portal-first bridges`.

### Task 3: The Jukebox walk

**Files:**
- Modify: `engine/saics/jukebox.py`
- Test: `engine/tests/test_jukebox.py`

**Interfaces:**
- Consumes: Task 2 (`Plan`, `handoff`, `plan_queue`), `ForeverSteps(stop_at)`, `reset_bans()`, `mixwalk.Move`, `_rank`-style ranking (`score + EXITS_BONUS`).
- Produces:
  - `class JukeboxWalk(graph, plan: Plan | None, completions: int = 2, seed: int = 0, start: str | None = None)`; attributes `slot: int` (1-based), `done: int` (completions finished in this song), `cur: TrackInfo`, `forever: bool`, `history: list[str]` (track per slot played).
  - `step(bar) -> Move | tuple | None` (same contract as `MixWalk.step`). At `bar >= cur.n`: `done += 1`; if `done < completions` or `forever`: `reset_bans()` and return `Move("loop", cur.id, 0, bar)`; else the planned cut (if not already left). On the final pass (`done == completions - 1`, not `forever`) `ForeverSteps.stop_at = final_from(cur)` and at `bar == handoff.at` return the planned `Move("portal" | "cut", ...)`. Otherwise the Forever walk's step.
  - `target() -> tuple[str, Handoff]`: the next slot's file and the hand-off from here: from the plan, else blind (best `handoff` value over allowed tracks, no group from the last 8 slots, `rng` jitter 0-0.02).
  - `skip(bar, hard: bool = False) -> Move`: a usable-or-not portal into the target with `from_bar` in `(bar, bar + NEXT_REACH_BARS]` (score >= min) -> that portal; else `Move("cut", target, land, at)` with `at = bar + 1` if `hard` else `cur.next_phrase(bar)`, `land` = `to_bar` of the best portal from here into the target, else its `entries[0]`.
  - `arrive(m)`: `"loop"` keeps slot and song; any other move: `slot += 1`, `history.append`, `done = 0`, new `ForeverSteps`.
  - `restart()`: `done = 0`, bans reset. `back() -> str | None`: `slot = max(1, slot - 1)`, returns that slot's track (from the plan, else `history`), `done = 0`.
  - `replan(pins: dict[int, str]) -> None`: `plan = plan_queue(graph, pins, completions, current=(slot, cur.id, land))`.
  - `jukebox_path(graph, plan, songs: int, completions=2, seed=0, skips: dict[int, int] | None = None) -> list[dict]`: simulates song by song (`skips`: slot -> bar at which Next is pressed) and returns the move log (`slot`, `from`, `to`, `kind`, `at`, `to_bar`).

- [ ] **Step 1: failing tests:**
  - `test_completion_resets_bans_and_loops`: completions=2, a song played to its end returns `Move("loop")`, slot unchanged, the last-chance jump is offered again on pass 2.
  - `test_song_over_after_n_completions`: completions=2 -> the hand-off happens on pass 2 only; completions=3 -> pass 3.
  - `test_final_pass_takes_planned_portal`: plan A->X portal from bar 50 -> on pass 2 the walk returns that portal at bar 50 and no in-song jump happens at bars >= 48.
  - `test_slots_count_skips`: plan with pins `{2: "C", 6: "A"}`; skip slot 1 and slots 3, 4 -> slot 5 after C's hand-off, as the spec's example.
  - `test_skip_takes_close_portal_into_plan`, `test_skip_cuts_on_phrase_into_plan`, `test_skip_after_planned_exit_still_lands_on_plan`, `test_hard_skip_cuts_next_downbeat`.
  - `test_previous_on_first_slot_restarts`, `test_back_replays_previous_slot`.
  - `test_forever_holds_the_slot`: with `forever=True` the song loops past `completions` and the slot stays.
  - `test_blind_after_last_pin`: after the last planned slot, `target()` picks a portal target, not a recent group.
  - `test_replan_mid_song`: after `replan`, `target()` is the new plan's next slot; slot and `cur` unchanged.
- [ ] **Step 2:** run -> FAIL. **Step 3:** implement. **Step 4:** full suite + ruff -> PASS.
- [ ] **Step 5:** commit `Jukebox walk: completions, un-banning, slots, planned hand-offs`.

### Task 4: `saics plan` on the real library

**Files:** Modify `engine/saics/cli.py`; Test `engine/tests/test_cli.py`.

**Interfaces:** `saics plan "<folder>" --pin "<name>=<slot>" [--pin ...] [--completions N] [--simulate SONGS]`. `<name>` matches a file name case-insensitively (substring; an ambiguous match lists the candidates and exits 2). Prints one row per slot: `slot | pinned/bridge | file | bpm camelot | hand-off (portal 0.82 @bar 51 -> bar 12 | cut @bar 60)`, then a summary `N portals, M cuts`. `--simulate` prints `jukebox_path`'s log.

- [ ] Test `test_plan_cli_prints_slots` on a tmp folder with a tiny synthetic bundle set (reuse `test_cli.py`'s fixtures pattern) -> rows for every slot and the summary line.
- [ ] Run on the real library with three pins (e.g. slots 2, 6, 8) and save the output to the notes folder for the owner.
- [ ] Commit `saics plan: print a planned queue`.

### Task 5: Kotlin port

**Files:**
- Create: `app/modules/saics-player/android/src/main/java/com/saics/player/engine/Jukebox.kt` (`JukeboxIndex.parse`, `JukeboxPlanner`, `JukeboxWalk`)
- Modify: `.../engine/ForeverWalk.kt` (`var stopAt = Int.MAX_VALUE`; `resetBans()`)
- Modify: `.../engine/MixWalk.kt` (extract `interface SongWalk` with the members Engine uses: `enter(...)`, `step(bar): MixWalk.Decision`, `peek(bar): Move?`, `left()`, `stay(m)`, `nextNow(bar): Move?`, `newSong(bar): Move?`, `fallback`, `forever`, `pool`, `blocked`, `markBad(id)`; `MixWalk : SongWalk`)
- Test: `.../src/test/java/com/saics/player/engine/JukeboxTest.kt`

**Interfaces:** same names and semantics as Tasks 1-3, Kotlin-cased: `JukeboxPlanner.plan(graph: PortalGraph, index: JukeboxIndex?, pins: Map<Int, String>, completions: Int = 2, current: Triple<Int, String, Int>? = null, beam: Int = 256): JukeboxPlan` (throws `IllegalArgumentException` where Python raises `ValueError`); `JukeboxWalk(graph, index, plan: JukeboxPlan?, completions: Int, rng) : SongWalk` plus `slot`, `done`, `skip(bar, hard): Move?`, `restart()`, `back(): String?`, `replan(pins)`, `onSongEnd(): Move` (`kind == "loop"` -> Engine repeats the song). Without an index entry: `finalFrom = 0`, `cutAt = bars`, `barS` from the bundle's bar times at `enter`, else `4 * 60 / bpm`.

- [ ] Port the Task 2 and Task 3 test cases one-for-one into `JukeboxTest.kt` (same synthetic graphs, same expected slots), plus `plansWithoutSidecar` and `parsesIndexAndRejectsOtherSchema`.
- [ ] `cd C:\saics-jukebox\app\android; .\gradlew :saics-player:testDebugUnitTest` -> FAIL, implement, -> PASS (existing `MixWalkTest`, `ForeverWalkTest` still pass).
- [ ] Commit `Jukebox on the phone: planner and walk (mirrors jukebox.py)`.

### Task 6: Engine, station, buttons and the Plan screen

**Files:**
- Modify: `.../engine/Engine.kt`: reads `.saics/jukebox.json` beside `portals.json`; `setJukebox(plan: JukeboxPlan?, completions: Int)` switches the walk used at the decision site, `songEnd` (a `"loop"` move = repeat-one instruction with `REPEAT_ONE_GAP_S`, as Forever does today), `next(hard)` (-> `skip`), `previous()` (restart / `back()` within 5 s); emits `jukebox` events (`slot`, `final-pass`, next title).
- Modify: `.../PlaybackService.kt`: `STATIONS += "Jukebox"`; `startStation(4)` starts the saved plan or Blind; plan (pins as `uri -> slot`), slot and completions saved in prefs and restored on resumption; TTS "Next: <title>" on `final-pass` when the next slot is a pin and TTS is on; Forever (Previous x2) sets `walk.forever`.
- Modify: `.../SaicsPlayerModule.kt`: `planJukebox(pins: List<Map>, completions: Int): List<Map>` (rows: slot, uri, title, pinned, handoff kind, score), `startJukebox(pins, completions)` (re-plans if already playing), `getJukebox()`.
- Modify: `app/src/screens/Stations.tsx` (Jukebox stop -> "Plan / Blind" sheet), Create: `app/src/app/plan.tsx` (pick songs with the crate's search, a slot list with pins amber and hand-offs cyan "portal 0.82" / dim "cut", - / + to move a pin, re-plan on each change, Start), using `app/src/theme/tokens.ts` only; Modify: `app/src/types` for the new module calls.

- [ ] Build and install: `npx expo run:android` from the worktree's `app`.
- [ ] On the phone/emulator: plan C=2, A=6, B=8; start; `adb shell cmd media_session dispatch next` through slots 1, 3, 4 and confirm in `adb logcat` that the slot counter and each landing match the plan, that a pin arrives in its slot, that a song loops twice before its hand-off, and that moving a pin on the Plan screen mid-play re-plans without changing the song playing.
- [ ] Screenshot the Plan screen for the owner (no canvas design exists for it).
- [ ] Commit `Jukebox station: plan screen, helmet controls, resumption`.

### Task 7: Hand-over

- [ ] Run `saics jukebox-index "C:\Users\ASUS\Music\songs"` (writes only `.saics/jukebox.json`) and copy it to the phone's music folder with the usual sync.
- [ ] PLAN.md: a short Planned Jukebox entry with ticked boxes; note the PC app port as not done.
- [ ] Show the owner on the phone; ask before pushing `jukebox`.
