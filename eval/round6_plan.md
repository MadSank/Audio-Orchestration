# Round 6 plan: can Gemini fix near-miss portals?

## Why
The owner's 4 means "a perfect transition is right next to this one", and 3 means "the pair has potential
but this spot is far off". Gemini as a scorer trails the free beat-phase metric (`eval/gemini_judge_resume.md`),
but comparing clips side by side is its steadier mode. So: give it shifted versions of near-miss portals
and see whether the one it picks is actually better, and better than what the free metric would pick.

## Which portals
24 portals the owner already rated, from rounds 3 and 3c (the clips with known spots):
- 12 rated 4 and 8 rated 3: the near misses;
- 4 rated 5 as controls: shifting a perfect portal should not beat the original.

## Candidates per portal (7)
Hard rule 7 says jumps land on downbeats only, so "a few beats" becomes whole bars, plus the small
millisecond nudge the player already uses within the bar:

| candidate | change |
|---|---|
| original | as rated |
| land -1 bar / +1 bar | land one bar earlier or later in the incoming song |
| both -1 bar / +1 bar | leave one bar earlier or later and land one bar earlier or later |
| nudge -30 ms / +30 ms | the landing nudge, within the bar |

All are rendered as the player joins them today (seam 29 ms early, no trim), 10 s before and 15 s after.

## Gemini's pick
One `agy` call per portal: the 7 candidates under random names, shuffled, plus the four v2 example
clips. It ranks them and names the best. 8 of the portals get a second call in a new order, to check
that it picks consistently. That makes about 32 calls, roughly one 5-hour window and about a quarter of
the weekly allowance.

## Free baseline pick
Per portal, the candidate with the smallest beat-phase error (ties broken by level step), from
`evaluation.seam_metrics`. No quota needed.

## Owner's listening round (round 6)
Per portal: the original, Gemini's pick and the metric's pick (duplicates merged, so up to 72 clips,
probably fewer). Blind and shuffled on the usual scale, about 40 minutes.

## Decision rule (written before listening)
- Gemini earns the "fixer" role if its picks average at least 0.5 higher than the originals on the
  near misses, improve more portals than they hurt, and beat the metric's picks.
- If the metric's picks do as well, use the free metric to search shifts and leave Gemini out.
- If neither beats the originals, shifts don't fix near misses, and the 4s need a different search
  (another landing section, say).
- Controls: if shifted versions beat the originals on the 5s, read the whole round with caution.

## Build notes (2026-12-03)
- 15 portals, not 24 (6 rated 4, 6 rated 3, 3 rated 5): that is how many unique spots were left with at
  most 2 portals per song.
- Gemini picked for all 15 (the original on 8). The Antigravity quota ran out during the second tries, so
  only 1 of the 8 repeat checks finished, and Gemini changed its pick on it. Its consistency is untested.
- The metric's pick matched Gemini's on 4 portals. Round 6 has 33 clips after merging duplicates.

## Result (owner rated all 33 clips, 2026-12-03)
- Near misses (12 portals): originals 3.58, Gemini's picks 3.75 (3 better, 1 worse), the metric's picks 3.58
  (3 better, 3 worse). Gemini's pick beat the metric's on 4 portals and lost on 2.
- Controls (3 portals rated 5): originals 4.67, Gemini 4.00 (it kept the original on 2), metric 3.00 (worse
  on 2 of 3).
- **Decision, by the rule above:** Gemini does not earn the fixer role (+0.17, not +0.5), and neither pick
  clearly beats the originals. So small shifts don't reliably fix near misses. On this small sample, Gemini
  is the safer chooser: it mostly keeps the original and rarely makes things worse, while the metric's bar
  shifts often do. The owner's fresh ratings of the originals moved too (several 4s are now 5s), so
  differences of 0.2 are within the noise.
