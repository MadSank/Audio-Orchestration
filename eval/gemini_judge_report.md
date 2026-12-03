# Gemini listening judge: agreement with the owner

Clips: 146 rated clips judged (anchors excluded: 5). Batches: 64 of 72 returned usable JSON. Gemini via `agy -p` (free), 16 kHz mono copies, random clip ids.
Each batch: the same anchor clips with the owner's ratings, plus about 6 shuffled clips; every clip judged in 3 different batches. Rounds 3, 3b, 3c (portals) and 4 (in-song jumps).

## Agreement

### Portals (cross-song) (108 clips)

| score | Spearman vs owner | AUC: rated 5 vs rated <=2 | n(5) | n(<=2) |
|---|---|---|---|---|
| absolute rating (median of repeats) | 0.24 | 0.67 | 40 | 34 |
| rating z-scored within batch (mean) | 0.25 | 0.69 | 40 | 34 |
| within-batch rank (mean, 1 = best) | 0.21 | 0.66 | 40 | 34 |

### In-song jumps (round 4; 31 of 40 rated 5, so little to separate) (38 clips)

| score | Spearman vs owner | AUC: rated 5 vs rated <=2 | n(5) | n(<=2) |
|---|---|---|---|---|
| absolute rating (median of repeats) | 0.41 | 0.87 | 30 | 4 |
| rating z-scored within batch (mean) | 0.37 | 0.86 | 30 | 4 |
| within-batch rank (mean, 1 = best) | 0.36 | 0.87 | 30 | 4 |

### All (146 clips)

| score | Spearman vs owner | AUC: rated 5 vs rated <=2 | n(5) | n(<=2) |
|---|---|---|---|---|
| absolute rating (median of repeats) | 0.33 | 0.73 | 70 | 38 |
| rating z-scored within batch (mean) | 0.26 | 0.71 | 70 | 38 |
| within-batch rank (mean, 1 = best) | 0.22 | 0.69 | 70 | 38 |

## Run-to-run stability

- Absolute rating spread across a clip's repeats: median 1.00, share of clips spread >= 2 points: 0.17
- Repeat 0 vs repeat 1: Spearman 0.62 over 146 clips
- Repeat 0 vs repeat 2: Spearman 0.68 over 98 clips
- Repeat 1 vs repeat 2: Spearman 0.51 over 98 clips
- Batch mean drift (jump): Gemini minus owner per batch ranges -1.86 to +0.17 (sd 0.44)
- Batch mean drift (portal): Gemini minus owner per batch ranges -1.83 to +0.67 (sd 0.56)

## Baseline: the automatic seam metrics on the same portal clips

| metric (bigger = better) | Spearman vs owner | AUC: 5 vs <=2 |
|---|---|---|
| -abs(loudness_step_db) | 0.35 | 0.72 |
| -abs(beat_phase_ms) | 0.43 | 0.79 |
| -abs(flux_spike) | 0.02 | 0.51 |
| -abs(chroma_jump) | 0.08 | 0.54 |

## What Gemini hears on the portals

- **owner rated <=2** (34 clips): severity>=2 issues per judgement: timbre_jump 0.72, beat_clash 0.69, key_clash 0.53, loudness_step 0.47, energy_drop 0.32, vocal_cut 0.19, other 0.01
  - suggested fix: different_spot 55, handover_style 10, landing_nudge 9, trims 7, none 4
- **owner rated 5** (40 clips): severity>=2 issues per judgement: beat_clash 0.51, key_clash 0.47, timbre_jump 0.43, energy_drop 0.24, loudness_step 0.13, vocal_cut 0.09, stutter 0.02, other 0.02
  - suggested fix: different_spot 39, landing_nudge 20, handover_style 19, none 17, trims 10
