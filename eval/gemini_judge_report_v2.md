# Gemini listening judge: agreement with the owner

Clips: 107 rated clips judged (anchors excluded: 4). Batches: 18 of 18 returned usable JSON. Gemini via `agy -p` (free), 16 kHz mono copies, random clip ids.
Each batch: the same anchor clips with the owner's ratings, plus about 6 shuffled clips; every clip judged in 3 different batches. Rounds 3, 3b, 3c (portals) and 4 (in-song jumps).

## Agreement

### Portals (cross-song) (107 clips)

| score | Spearman vs owner | AUC: rated 5 vs rated <=2 | n(5) | n(<=2) |
|---|---|---|---|---|
| absolute rating (median of repeats) | 0.25 | 0.68 | 40 | 34 |
| rating z-scored within batch (mean) | 0.26 | 0.69 | 40 | 34 |
| within-batch rank (mean, 1 = best) | 0.29 | 0.71 | 40 | 34 |

### In-song jumps (round 4; 31 of 40 rated 5, so little to separate) (0 clips)

| score | Spearman vs owner | AUC: rated 5 vs rated <=2 | n(5) | n(<=2) |
|---|---|---|---|---|
| absolute rating (median of repeats) | n/a | n/a | 0 | 0 |
| rating z-scored within batch (mean) | n/a | n/a | 0 | 0 |
| within-batch rank (mean, 1 = best) | n/a | n/a | 0 | 0 |

### All (107 clips)

| score | Spearman vs owner | AUC: rated 5 vs rated <=2 | n(5) | n(<=2) |
|---|---|---|---|---|
| absolute rating (median of repeats) | 0.25 | 0.68 | 40 | 34 |
| rating z-scored within batch (mean) | 0.26 | 0.69 | 40 | 34 |
| within-batch rank (mean, 1 = best) | 0.29 | 0.71 | 40 | 34 |

## Run-to-run stability

- Absolute rating spread across a clip's repeats: median n/a, share of clips spread >= 2 points: n/a
- Batch mean drift (portal): Gemini minus owner per batch ranges -1.00 to +1.50 (sd 0.54)

## Baseline: the automatic seam metrics on the same portal clips

| metric (bigger = better) | Spearman vs owner | AUC: 5 vs <=2 |
|---|---|---|
| -abs(loudness_step_db) | 0.35 | 0.72 |
| -abs(beat_phase_ms) | 0.41 | 0.78 |
| -abs(flux_spike) | 0.03 | 0.51 |
| -abs(chroma_jump) | 0.11 | 0.56 |

## What Gemini hears on the portals

- **owner rated <=2** (34 clips): severity>=2 issues per judgement: timbre_jump 0.74, beat_clash 0.71, energy_drop 0.29, loudness_step 0.26, vocal_cut 0.24, key_clash 0.15, other 0.03
  - suggested fix: none 11, landing_nudge 11, different_spot 9, handover_style 3
- **owner rated 5** (40 clips): severity>=2 issues per judgement: beat_clash 0.42, timbre_jump 0.40, energy_drop 0.15, loudness_step 0.12, vocal_cut 0.07, other 0.05, key_clash 0.05
  - suggested fix: none 16, landing_nudge 9, handover_style 8, different_spot 7
