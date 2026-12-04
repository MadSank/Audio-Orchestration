# Gemini's screen of within-song jumps (2026-12-04)

`saics.gemini_jumps`: one jump per song from 300 random songs, the top-scored jump the owner hasn't
marked (the one the player would use first). 299 rendered (one song failed to decode): 15 s either side
of the seam, the jump's own crossfade, 16 kHz mono. Gemini used the v1 prompt and scale with three of
the owner's round 4 jumps as examples (rated 5, 4 and 2). There were 50 batches of 6, one pass each,
and none failed. It used about 21% of the weekly Antigravity allowance (35% left before, 14% after).

Output: `<MusicFolder>/.saics/gemini_jump_flags.csv`, worst first, with source `gemini`. Nothing reads
it yet; `jump_feedback.csv` is untouched.

## What Gemini said

| verdict | Gemini rating | jumps |
|---|---|---|
| bad | 1-2 | 68 (4 of them rated 1, "stutter") |
| near | 3-4 | 148 |
| good | 5 | 83 |

- Fixes it suggests for the jumps it didn't call good: different spot 112, landing nudge 71, handover
  style 28, trims 5.
- Problems on the bad ones: beat clash 60, timbre jump 42, vocal cut 41, loudness step 31, energy drop
  29, key clash 13.
- The jump finder's own score barely separates them: mean 0.84 for bad, 0.86 for near, 0.88 for good.
  So Gemini is hearing something the score misses.

## Read with care
Gemini is harsher than the owner on jumps. In round 4 the owner rated 31 of 40 jumps 5, and Gemini's
batch averages ran up to 1.9 points below the owner's. So "only 28% good" probably overstates the
problem. Its *ranking* is the useful part: the bad list is where to listen first. A sensible next use
is to drop the bad-verdict jumps (or prefer each song's next jump) in the player, which is a change to
jump selection and needs an eval report before it merges (hard rule 6).
