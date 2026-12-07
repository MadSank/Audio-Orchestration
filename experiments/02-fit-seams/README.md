# 02 A seam score for Fit to length

**Idea.** Nobody has listened to the seams in a Fit to length file. Can they be measured instead, so the website could warn about a rough one, or the planner could avoid them?

**How it was tried.**
1. `plans.ts` runs the website's own planner (`desktop/src/core/fit.ts`, the same rules as Length.tsx: 2 % then 5 %, later starts at sections). It plans 1, 2, 3 and 4 minutes for every analysed song in the folder: 881 plans with at least one jump, from 502 songs.
2. `measure.py` takes one plan per song (150) and renders each exactly as Save as WAV does: a port of `renderPlan`, with a 30 ms crossfade centred on each seam. At every seam it measures two things:
   - **Level step:** the loudness of the second after minus the second before.
   - **Timbre step:** the distance between the average spectrum (64 log-mel bands, in dB) of the half second before and the half second after.

   It measures the same two things at every ordinary bar line in the same files, at least 2 s from a seam. That is how much music changes at a bar line anyway.

```sh
sh experiments/02-fit-seams/run.sh "<MusicFolder>" 150
```

## Result (2026-12-08)

| | Seams (246) | Bar lines inside songs (12 921) |
|---|---|---|
| Level step, median | 0.72 dB | 0.80 dB |
| Level step, 90th percentile | 2.6 dB | 3.1 dB |
| Timbre step, median | 4.64 | 4.65 |
| Timbre step, 90th percentile | 8.33 | 8.33 |

- **By these two measures, a Fit to length seam looks like an ordinary bar line.** That's the best result possible here. It is also why a seam score built on them can't single out bad seams: they don't stand out.
- **The jump's score helps a little.** A seam is "rough" here if its level step is over 2 dB, or its timbre step is above the bar lines' 90th percentile. That gives 53 of 246 rough seams. By the jump's score:

  | Jump score | Seams | Rough |
  |---|---|---|
  | 0.60 to 0.75 | 53 | 14 (26 %) |
  | 0.75 to 0.90 | 101 | 28 (28 %) |
  | 0.90 and up | 92 | 11 (12 %) |

  The correlation between score and roughness is weak: -0.08 for level, -0.19 for timbre.
- **What these measures can't hear:** a beat that lands a little off, a vocal line cut mid-word, or a lyric that makes no sense after the jump. Only listening finds those. In `eval/`, the listening ratings are what decide.

## Keep or drop

- **Drop the seam score as a feature.** The seams don't stand out on level or timbre, so a warning would fire almost at random.
- **Keep one small idea for later, untested:** prefer jumps scoring 0.9 or more when a plan can still hit its length. For example, a lower-scoring jump would cost a little more than `JUMP_COST` in the planner. Rough seams fell from about 27 % to 12 % in that band. The planner is a jump-finding change, so by CLAUDE.md rule 6 it needs an `saics eval report` before it goes in.
- **Your call:** listen to a few saved files. Plan 2:00 of a song you know in the website's Length panel and press Save as WAV.
