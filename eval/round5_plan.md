# Round 5 plan: level matching at portals

## Why
The metrics filter (`eval/portal_check_report.md`) found that, with the landing trim off, 1409 of 2357
portals step by more than 1 dB at the seam (median 1.3 dB). Hard rule 10 allows 1-2 LU. Round 3c
turned the trim off because trimmed portals rated worse (4.11 to 3.67). That trim set B to A's level
at once and glided back over 4 bars, so it was never clear what hurt: the **amount** or the
**speed** of the glide. This round separates the two.

## Clips
- **20 portals** from `.saics/suspect_portals.csv`: level step between 1.5 and 6 dB, but beat drift
  under 100 ms, so level is the only suspected problem. At most 2 per song, a mix of pair kinds,
  and about half where the incoming song is louder (the painful case at speed).
- **3 variants per portal, 60 clips**, rendered as the player joins them today (seam 29 ms early,
  landing nudge applied):

| variant | trim on the incoming song | glide back to its own level |
|---|---|---|
| `none` | 0 dB (today) | |
| `half_slow` | half the measured step, capped at 3 dB | over 8 bars |
| `full_slow` | the full step, capped at 6 dB (round 3c's amount) | over 8 bars (round 3c: 4) |

- Clips are 10 s before the seam and 25 s after, so the glide is audible. Blind, shuffled, on the
  usual 1-5 scale at the eval page; about 35-40 minutes of listening.

## Decision rule (written before listening)
- A trim variant replaces `none` only if its mean rating is at least 0.3 higher, more portals get
  better than worse, and no portal drops by 2 or more.
- If neither wins, the trim stays off. Then, if steeper steps rate lower within `none`, lower
  `portals.LEVEL_MAX_DB` from 6 dB to the step where the ratings fall, so those portals are never
  built.
- Either way the seam metrics go in the report, and the owner's ratings decide (hard rule 6).

## Work
1. `evaluation.build_round5` / `report_round5`, plus `eval round5` in the CLI, register round "5" in
   `server/eval_routes.py`, and add tests for the variant trims and glides.
2. Build the round, then the owner rates it.
3. Report. If a variant wins: change `seams.seam_trim_db` / `GLIDE_BARS` / `LANDING_TRIM`, mirror
   it in the app's `MixWalk.kt` (same rule, hard rule 5 spirit), and rerun `portal_check`.
