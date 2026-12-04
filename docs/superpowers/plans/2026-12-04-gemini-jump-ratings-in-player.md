# Gemini's Jump Ratings in the Player — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Forever stops using a within-song jump Gemini rated "bad" whenever the song has another jump, after a check that Gemini's "bad" agrees with the owner.

**Architecture:** Gemini's flags (`<MusicFolder>/.saics/gemini_jump_flags.csv`) join the owner's keep/ban feedback at analysis time as a third action, `demote`. `find_jumps` drops demoted pairs unless that would leave the song with no jumps. Bundles change; the phone and PC players need no code change.

**Tech Stack:** Python 3.12 engine (`engine/saics`), pytest, the existing eval harness and rating page.

**Spec:** `docs/superpowers/specs/2026-12-04-gemini-jump-ratings-in-player-design.md`

## Global Constraints
- Precedence: owner keep > owner ban > Gemini bad > default ranking.
- A Gemini "bad" jump is demoted, never the cause of a song having zero jumps.
- Only verdict `bad` is used; `near` and `good` are ignored.
- No bundle schema change (if one turns out necessary: bump `schema`, update pydantic model and app type together, hard rule 8).
- Hard rule 6: an `saics eval report` before and after, no regression.
- Commits: no Claude co-author or "Generated with" lines; ask before pushing.

## Review Focus
1. A song whose only jump is Gemini-bad: must keep that jump (test in Task 2).
2. A Gemini-bad pair the owner marked `keep`: must stay pinned (test in Task 2).
3. Flags CSV missing, empty, or with only the comment line: analysis runs as before (test in Task 2).
4. Flag rows whose file was renamed/moved (no matching track): ignored, no crash (test in Task 2).
5. File paths with backslashes or commas in the CSV: matched like `read_jump_feedback` does (test in Task 2).

---

### Task 1: Agreement check (gate)

Ruling (from code reading): Gemini rated "the jump the player would use first that the owner hasn't marked", so its flags barely overlap `jump_feedback.csv`; round 4's in-song AUC 0.86 rests on only 4 owner ≤2 clips. The spec's gate ("overlap too small to judge → stop") would always trip, so this task first adds a small owner listening round to create the overlap. Its ratings also become real keep/ban rows through the existing `write_jump_feedback`.

**Files:**
- Modify: `engine/saics/gemini_jumps.py` (add `agreement`, `build_check`, CLI subcommands `check` and `agreement`)
- Test: `engine/tests/test_gemini_jumps.py`

**Interfaces:**
- Produces: `agreement(flags_csv: Path, feedback_csv: Path, tol_s: float = SAME_S) -> dict` with keys `n_overlap`, `bad_and_ban`, `bad_and_keep`, `good_and_keep`, `good_and_ban` (ints).
- Produces: `build_check(folder: Path, eval_dir: Path, n_bad: int = 12, n_good: int = 6, seed: int = 8) -> dict` — copies that many already-rendered clips from `work_dir(eval_dir)` into a new eval round in the same manifest format round 4 uses (`evaluation.build_round4`), so the existing rating page rates them and `saics eval feedback` writes them into `jump_feedback.csv`. Gemini's verdict is not shown on the page.

- [ ] **Step 1: Write failing tests**

```python
def test_agreement_counts_matching_jumps(tmp_path):
    flags = tmp_path / "f.csv"; fb = tmp_path / "fb.csv"
    flags.write_text("# c\nsource,verdict,gemini_rating,file,from_s,to_s,label,score,fix,issues\n"
                     "gemini,bad,1,a.mp3,10.0,50.0,x,0.9,,\n"
                     "gemini,good,5,b.mp3,20.0,80.0,x,0.9,,\n"
                     "gemini,bad,1,c.mp3,5.0,9.0,x,0.9,,\n", encoding="utf-8")
    fb.write_text("# c\nban,a.mp3,10.1,49.9,x,1\nkeep,b.mp3,20.0,80.0,x,5\nkeep,c.mp3,30.0,40.0,x,5\n",
                  encoding="utf-8")
    r = agreement(flags, fb)
    assert r == {"n_overlap": 2, "bad_and_ban": 1, "bad_and_keep": 0, "good_and_keep": 1, "good_and_ban": 0}

def test_build_check_picks_bad_and_good_without_showing_verdicts(tmp_path): ...
    # given a fake work_dir manifest with 20 bad + 10 good clips: the new round has 12 + 6 clips,
    # each manifest entry has file/from_s/to_s, and no field contains Gemini's verdict or rating.
```

- [ ] **Step 2: Run** `cd engine; pytest -q tests/test_gemini_jumps.py` — Expected: FAIL (`agreement` / `build_check` not defined).
- [ ] **Step 3: Implement** `agreement` (rows matched when file is equal after `\`→`/` and both times within `tol_s`) and `build_check` (random but seeded choice, worst-rated first among bad), plus `python -m saics.gemini_jumps check "<MusicFolder>"` and `... agreement "<MusicFolder>"` (prints the dict and a one-line verdict).
- [ ] **Step 4: Run** the tests — Expected: PASS. Then `pytest -q` (whole engine suite) — Expected: all pass.
- [ ] **Step 5: Commit** `git commit -m "Gemini jump flags: agreement count and an 18-clip owner check round"`
- [ ] **Step 6: Build the round** `python -m saics.gemini_jumps check "C:\Users\ASUS\Music\songs"`, start the rating page (`uvicorn server.main:app --reload`), and **stop: ask the owner to rate the round.**
- [ ] **Step 7: After the owner rates:** `saics eval feedback "<MusicFolder>"`, then `python -m saics.gemini_jumps agreement "<MusicFolder>"`. **Gate:** proceed only if, among overlapping jumps, Gemini-bad lines up with owner ban at least twice as often as with owner keep (`bad_and_ban >= 2 * bad_and_keep`) and `n_overlap >= 10`. Otherwise stop and report the numbers to the owner; Tasks 2–3 don't run.

### Task 2: `demote` action in jump finding

**Files:**
- Modify: `engine/saics/analysis.py` (`read_gemini_flags`, merge into feedback in `analyze` and `recompute_jumps`; `compute_jumps` maps `demote` to `info.demote`)
- Modify: `engine/saics/jumps.py` (`BarInfo.demote: list`, handling in `find_jumps`)
- Test: `engine/tests/test_jumps.py`, `engine/tests/test_analysis.py`

**Interfaces:**
- Consumes: flags CSV columns from `gemini_jumps.COLUMNS`.
- Produces: `read_gemini_flags(saics_dir: Path) -> dict[str, list[tuple[str, float, float]]]` returning `("demote", from_s, to_s)` for verdict `bad` only; `GEMINI_FLAGS = "gemini_jump_flags.csv"`.
- Produces: `merge_feedback(owner: dict, gemini: dict) -> dict` — per file, owner rows first, then Gemini rows.
- Produces: `BarInfo.demote: list[tuple[int, int]]`.

- [ ] **Step 1: Write failing tests**

```python
# test_jumps.py — reuse the synthetic BarInfo fixture the existing pin/ban tests use
def test_demoted_pair_is_dropped_when_others_exist(): ...   # demoted (a,b) not in output; other jumps remain
def test_only_jump_survives_demotion(): ...                  # song with one candidate: it is still returned
def test_owner_keep_beats_gemini_demote(): ...               # same pair in pin and demote: present
def test_owner_ban_still_removes(): ...                      # same pair in ban and demote: absent
# test_analysis.py
def test_read_gemini_flags_uses_only_bad(tmp_path): ...      # bad -> demote rows; near/good ignored
def test_missing_or_comment_only_flags_file(tmp_path): ...   # returns {} for both
def test_flags_paths_normalised(tmp_path): ...               # "sub\\a, b.mp3" quoted -> key "sub/a, b.mp3"
def test_unknown_file_in_flags_is_ignored(tmp_path): ...     # recompute_jumps runs; no error
```

- [ ] **Step 2: Run** `pytest -q tests/test_jumps.py tests/test_analysis.py` — Expected: FAIL.
- [ ] **Step 3: Implement.** In `find_jumps`, after bans: `demoted = set(info.demote) - set(map(tuple, info.pin))`; filter `scored` to drop demoted pairs only if at least one non-demoted candidate remains (otherwise keep `scored` as is). Do the same check after the `loose` fallback. In `compute_jumps`, route action `demote` to `info.demote`. In `analyze` and `recompute_jumps`, `feedback = merge_feedback(read_jump_feedback(out_dir), read_gemini_flags(out_dir))`.
- [ ] **Step 4: Run** the two files, then the full suite (`pytest -q`, incl. `test_jump_regressions.py` and `test_schema_contract.py`) — Expected: all pass.
- [ ] **Step 5: Commit** `git commit -m "Jumps: demote Gemini-bad jumps unless the song has no other; owner feedback wins"`

### Task 3: Apply to the library and evaluate

**Files:**
- Modify: `PLAN.md` (a note under P3/P2 with the agreement numbers and eval result)

- [ ] **Step 1: Baseline** `saics eval report` → save the output as `eval/gemini_demote_before.md` (not committed if under `eval/results/`).
- [ ] **Step 2: Apply** `saics jumps "C:\Users\ASUS\Music\songs"` — Expected: "recomputed jumps for N tracks"; count how many songs lost a Gemini-bad jump and how many kept it as their only jump (print or log it).
- [ ] **Step 3: After** `saics eval report` → `eval/gemini_demote_after.md`. Expected: no regression in ratings or seam metrics; if there is one, stop and report.
- [ ] **Step 4: PLAN.md** note: agreement numbers, songs affected, eval before/after, and that the phone needs the updated bundles (copy as today, or via `saics sync-phone` once the lyrics plan lands).
- [ ] **Step 5: Commit** `git commit -m "Gemini demotion applied: agreement, eval before/after"`
