# Metrics portal filter (`saics.portal_check`), first library run, 2026-12-03

Every portal in `portals.json` was rendered the way the player joins it now (seam 29 ms early, the
landing nudge applied, no landing trim) and measured. The list goes to `.saics/suspect_portals.csv`
(git-ignored, `source` = metrics); `portal_feedback.csv` is untouched.

## Calibration on the owner's untrimmed rated portals (rounds 3, 3c)

| rule | rated <=2 caught | rated 5 flagged |
|---|---|---|
| suspect: beat drift > 100 ms or level step > 1 dB | 15 of 21 | 5 of 23 |
| strong: beat drift > 150 ms or level step > 2 dB | 7 of 21 | 0 of 23 |

## Library (2357 portals)

| tier | portals |
|---|---|
| strong | 794 (34%) |
| suspect | 785 (33%) |
| ok | 778 (33%) |

- The level step drives most flags: 1409 portals step by more than 1 dB at the seam (median 1.3 dB),
  while the portals the owner rated 5 had a median of 0.1 dB. Beat drift alone flags 170.
- The owner's 8 "keep" portals: 4 ok, 4 suspect, none strong.
- **Verdict:** as a listening list, "suspect" is too broad (two-thirds of the library). "Strong" is the
  usable tier, but at 794 portals it is still a lot to listen to. The main finding is the level steps:
  most portals jump by more than the 1-2 LU that hard rule 10 allows, now that the landing trim is off.
  That points at level matching (a gentler trim, or a lower `portals.LEVEL_MAX_DB` than 6 dB) as the
  seam parameter to tune next. Like any algorithm change, it needs an eval round.

Rerun: `cd engine; $env:CUDA_VISIBLE_DEVICES=""; .\.venv\Scripts\python.exe -m saics.portal_check "<MusicFolder>"`
(about 80 minutes on CPU).
