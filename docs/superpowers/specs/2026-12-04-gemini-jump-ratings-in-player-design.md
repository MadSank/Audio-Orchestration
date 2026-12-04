# Gemini's jump ratings in the player (short design)

**Why:** Gemini listened to one within-song jump per song (299 songs) and rated 68 "bad", 148 "near", 83 "good" (`<MusicFolder>/.saics/gemini_jump_flags.csv`, written by `engine/saics/gemini_jumps.py`). The players don't use it yet, so Forever can still loop on jumps that sound broken. The owner wants the player to avoid them. The Gemini judge is a permanent SAICS part.

**Goal:** a Forever loop avoids a jump Gemini rated "bad", unless the owner said otherwise. **Non-goals:** using "near"/"good" verdicts; re-rating jumps; changing the jump finder. **Anti-goal:** a song that loops today stops looping because of Gemini.

**Approaches (owner picked the first):**
1. *Check, then demote* (picked): measure Gemini's agreement with the owner's own verdicts first; if it is good enough, a "bad" jump drops to the bottom of the song's jumps, so it is used only when the song has no other.
2. Ban outright: simplest, but Gemini's verdicts swing between batches and a song with one jump would stop looping.
3. Owner reviews all 68: most accurate, about 68 listens.

**Design:**
- **Agreement check first.** Join Gemini's flags with the owner's `jump_feedback.csv` (keep = rating 5, ban = rating ≤ 2) on file + jump times (same tolerance the feedback reader uses). Report agreement (how often Gemini "bad" lines up with owner ban, and "bad" with owner keep). **Gate:** if the overlap is too small to judge, or Gemini calls owner-kept jumps "bad" more often than owner-banned ones, stop and report to the owner instead of wiring it in. The threshold is the builder's call, stated in the report.
- **Where it applies:** at analysis time, beside the owner's keep/ban feedback in `recompute_jumps` / `analysis.py` (`read_jump_feedback`). Bundles change, so the phone and the PC app both follow with no player code change.
- **Precedence:** owner keep > owner ban > Gemini bad > default ranking. A Gemini "bad" jump is demoted (pushed below every other jump of that song), never removed.
- **Re-analysis:** `saics reanalyse` (or `recompute_jumps`) picks it up from cached features; no audio decoding.
- **Schema:** no bundle field changes expected; if one is needed, rule 8 applies (bump `schema`, update the pydantic model and app type together).
- **Evaluation (hard rule 6):** an `saics eval report` before and after showing no regression against previous ratings and seam metrics.

**Left to the builder:** the exact matching tolerance, the agreement threshold, and how demotion is expressed in the ranking.
