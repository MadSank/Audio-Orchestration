# Planned Jukebox: Infinite Jukebox with portals, and a queue with pinned songs

Status: draft for the owner's approval (2026-12-03).

## Why

The owner wants to start a ride knowing which songs will come, and where, without giving up
the smooth DJ-style flow. They pick a few songs, pin each to a slot in the queue, and SAICS fills
the other slots with bridge songs that hand off into each pinned song as smoothly as the portal
graph allows. During the ride, nothing needs the screen: songs end or get skipped with the
helmet's Next, and the pinned songs arrive in their slots.

## The mode: Infinite Jukebox with portals

A new station/mode alongside Infinite Ride.

* **Within a song**, the Forever walk jumps all the time (unlike Infinite Ride, where it only runs
  with Forever on or at a dead end), as it does now (`ForeverSteps` / `ForeverWalk.kt`): pacing
  jumps every 60-120 s, each used at most once per pass; the last-chance back-jump options at
  `last_back`, each used `AVOID_MAX_USES` (1) times. Once those are used up the walk falls
  through to the end, so a song always ends. A song that isn't loopable has only pacing jumps.
* MixWalk's dwell rule and dead-end fallbacks (back / break / version / cut) are off in this mode;
  the only way out of a song is the hand-off to the next slot's song.
* **A completion** is the song reaching its last bar. It then goes back to its top like a normal
  music app (the existing repeat-one restart, `REPEAT_ONE_GAP_S`), and **all bans are lifted**
  (the walk's `used` counts reset, as `jumps.forever_path` and the phone's `ForeverWalk.repeatOne()`
  already do; Python's `ForeverSteps` gets a `reset()` for it), so every jump can be used again.
* **A song is over** after its set number of completions: **default 2**, a setting (1-5). Only
  then (or on a skip) does the queue move to the next slot. Completions do not move the slot.
* **Portals are used only for hand-offs** to the next slot's song (my call: a portal taken mid-song
  at random would end the song early and break slot counting).

## Starting it: plan or go blind

Starting the mode (from the screen, while stopped) asks **Plan** or **Blind**.

* **Blind:** no pins. Every hand-off is chosen live: at the song's end, the best portal out of the
  final stretch, as Infinite Ride ranks them (`_rank`, no-repeat window), else a cut.
* **Plan:** the owner picks songs and gives each a **slot number** (e.g. C=2, A=6, B=8). Rules:
  * slots are counted in songs: a slot moves on when its song is over or skipped, whatever the
    time. Skipping counts. So after C (slot 2), two skips mean slot 5;
  * two pinned songs need at least one slot between them (pins at 6 and 7 are refused);
  * a pin may be in slot 1; if not, slot 1 is a bridge chosen by the planner too;
  * after the last pin the queue carries on Blind.
* **Moving a pin** (or adding/removing one) re-plans every slot after the one playing; the song
  playing now stays, but its hand-off is re-planned too. This works mid-ride from the phone.

## The planner

### What it plans

For each gap between consecutive pins (and from slot 1 to the first pin), an exact-length chain
of bridge songs. Fixed slots mean a fixed number of bridges: pins at 6 and 8 need exactly one.

### Hand-off value

Every ordered pair of songs X -> Y gets a hand-off, so a plan always exists:

* **Portal:** X has a portal into Y (score >= `PORTAL_SCORE_MIN`, not same-group, Y walkable)
  that is **usable on X's final stretch** (see below). Value = `1 + best usable portal score`.
* **Cut:** otherwise. A cut on a phrase of X's final stretch (or at X's end) into Y's first entry
  (`entries[0]`). Value in [0, 1):
  `0.5 * tempo + 0.4 * key + 0.1 * Y has its own exits`, where
  `tempo = max(0, 1 - d / 0.08)`, `d` the relative tempo gap with half/double time folded in,
  and `key = 1` if `camelot_compatible`, else `0`.

Any portal beats any cut. As Gemini adds portals, more hand-offs become portals with no planner
change.

### Final pass, final stretch and landing bar

The hand-off out of X happens at the end of X's **final pass** (the last completion), which
plays like every other pass (owner, 2026-12-03): the walk keeps jumping, and the hand-off waits
until the song is on its **final stretch**, the bars after `last_back` (its last jump-back bar),
which the walk only passes once its last-chance options are used up. A song with no `last_back`
(not loopable, or no back-jumps): the final stretch is the bars after the last bar a pacing jump
can leave from on this pass. So a portal is **usable** when its `from_bar` is in X's final
stretch; with completions = 1 and a landing inside the stretch, it must also be at least
`MIN_DWELL_S` after the landing bar. The planner's state is therefore `(file, landing bar)`.
This means fewer portals are usable than "anywhere in the song", so more planned hand-offs are
cuts; the owner chose that so a song always sounds finished.

### Files, not groups

Pins are exact files: a pinned song plays the file the owner picked, so every hand-off into a pin
lands on that file. Bridges may be any file of any group (original, vinyl, any version): the
planner searches over files and keeps whichever has the best hand-offs. The no-repeat rule is
still per group.

### Search

Beam search slot by slot over `(song, landing bar, songs used)`, maximising the summed hand-off
values of the whole plan, with beam width 256 (my call; tune on the real library for speed on
the phone). Constraints:

* no song group appears twice in the plan (pins included), and pinned groups are never bridges;
* only walkable songs in the pool;
* if the pool is too small to fill the gaps without repeats, repeats are allowed (least recent
  first) and the plan says so.

Ties go to the shorter tempo gap, then lexicographic id (deterministic plans; the same pins give
the same plan).

### What the plan says

Per slot: song, pinned or bridge, and the hand-off into the next slot: `portal (score)` or
`cut`. The phone shows this; the engine's CLI prints it.

## Playback of a plan

* **Song ends (final pass):** on the final stretch, take the best usable portal into the next
  slot's file (the planned one, landing at its planned bar); if there is none, a beat-aligned cut
  on the final stretch's last phrase before the outro, else at the song's end, into the next
  file's `entries[0]`.
* **Skip (Next x1):** the slot moves on. A portal into the next slot's song within
  `NEXT_REACH_BARS` is taken at its bar; else a cut on the next phrase, into the landing of X's
  best portal into Y if one exists, else Y's `entries[0]` (same as today's `next_now`, but aimed
  at the planned song instead of any song).
* A planned song that fails to load (banned, missing) is replaced by re-planning from the slot
  playing.

## Helmet (hard rule 1)

Planning is done while stopped. The ride uses only the buttons, as now:

| Input | In Planned Jukebox |
|---|---|
| Next x1 | Skip: the slot moves on, flowing into the planned song as above |
| Next x2 | Skip now: a cut on the next downbeat into the next slot's song (slot moves on) |
| Previous x1 | Restart the song (completions back to 0; slot unchanged). Within 5 s of the start: back one slot (the previous slot's song plays again) |
| Previous x2 | Forever: hold this song (loops, completions stop counting) until toggled off |
| Play/Pause x1/x2/x3 | Unchanged (pause, Vinyl, station cycle; Planned Jukebox joins the cycle with its last plan, or Blind) |

Audio: the hand-off earcon as now; when the next slot is a pinned song, optional TTS
"Next: <title>" at the start of the final pass.

## Where it lives

* `engine/saics/jukebox.py` (new): the planner (`plan_queue`) and the Jukebox walk (completions,
  un-ban on loop-back, slot counting, planned hand-offs), reusing `ForeverSteps`, `TrackInfo`,
  `Move` from `mixwalk.py`. A CLI `saics plan "<MusicFolder>" --pin "<title>=6" ...` prints a
  plan against the real library, so it can be checked before the phone has it.
* Phone: `Jukebox.kt` (planner + walk, mirroring `jukebox.py`) in the engine; the engine runs the
  mode when the station is Planned Jukebox; plan and slot are saved for playback resumption.
* Phone UI: a "Plan or Blind" choice when the mode starts, and a Plan screen: pick songs (the
  crate's search), set or drag each pin's slot, and see the planned slots with each hand-off
  marked portal (cyan) or cut. Built in the app's design (tokens in `app/src/theme/tokens.ts`);
  no canvas design exists for it, so a screenshot goes to the owner for approval.
* PC app (`desktop/`): a later port, not in this work.

* Per-song facts the phone needs but `portals.json` lacks (where the final stretch starts, the cut
  bar, bar length) go in a new sidecar `.saics/jukebox.json` (schema `saics.jukebox/1`), written
  by `saics portals` and `saics jukebox-index`. Without it the phone still plans (whole song as
  the final stretch).

No change to the analysis bundle or `portals.json` schema, and no change to jump finding or seam
rendering (hard rule 6 eval not needed; the owner listens on the phone).

## Approaches considered

1. **Python reference, then the phone (chosen by the owner).** Matches how `mixwalk.py` and
   `MixWalk.kt` work; testable on synthetic graphs first; ride gets it first; PC later.
2. PC app first: fastest to see, but the ride waits and Python drifts out of step.
3. Plan on the PC, play on the phone: simple phone code, but no planning at a stop and moving a
   pin needs the laptop.

Fallback when portals can't join a gap: **best effort** (owner): cut hand-offs between the
closest-tempo, compatible-key songs, marked as cuts on the Plan screen.

## Goals, non-goals, anti-goals

* Goals: fixed-slot pins, exact-length bridge chains, portal-first hand-offs, live re-plan on pin
  moves, full ride control from the helmet, completions with un-banning.
* Non-goals: time-stretch or key-shift to create more joins (P4b); the PC port; changing how
  portals are found.
* Anti-goals: a plan that ever refuses or leaves silence; a skip that lands somewhere other than
  the planned song; any ride action that needs the screen.

## Tests (synthetic graphs with known answers)

Planner: exact-length chain found when one exists; the known best-scoring chain beats a shorter
or lower one; portal beats cut; no portal path -> cuts chosen by tempo/key; no repeats, pins never
bridges; completions = 1 respects landing bars; moving a pin re-plans and keeps the playing song;
pool too small -> repeats flagged; deterministic.
Walk: a completion resets bans; the song is over after N completions; slots count skips; skip
takes a near portal into the planned song, else a cut into it; Previous within 5 s goes back a
slot. The Kotlin port gets the same cases as JVM tests.

## Calls made in writing this up (owner to check)

* **Blind hand-offs** pick the target the way Infinite Ride ranks portals, then leave at that
  target's best usable portal on the final stretch, the same as a planned hand-off.
* **Bridge pool**: the whole walkable library (the mode is its own station, not Liked / Late Night).
* **Station plumbing**: Planned Jukebox is a new entry in `PlaybackService.STATIONS`; the plan,
  the slot playing and the completions count are saved with the settings, so Play/Pause x3 and
  playback resumption come back to the same plan. Engine.kt gets a jukebox path: its own
  song-end (completion counting instead of `nextInQueue`) and its own `next()` aimed at the
  planned song instead of `MixWalk.nextNow` / `newSong`.
* **Forever (Previous x2) in this mode**: completions stop counting and the song keeps looping
  (jumps, loop-back, un-banning); no version switch. Off: counting resumes where it was.
* **Previous x1 within 5 s**: the slot goes back one and that slot's song plays again from its
  top; the slots after it are unchanged (each slot's song is fixed by the plan).

## Left to the builder

Beam width, the cut value weights' fine-tuning, the Plan screen's exact layout within the design
tokens, and where the completions setting sits in Settings.
