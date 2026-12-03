# Taste model (step 2): learning the owner's portal ratings, 2026-12-03

`python -m saics.taste cv "<MusicFolder>"`. 203 rated portal clips (rounds 3, 3b, 3c, 5, 6) from 55 song
pairs, held out by song pair, 5 folds x 5 shuffles.

| scorer | Spearman vs owner | AUC: 5 vs <=2 |
|---|---|---|
| beat phase alone | 0.31 | 0.70 |
| beat phase + level step | 0.32 | 0.72 |
| model (gradient boosting), features every library portal has | 0.33 | 0.72 |
| model (gradient boosting), all features | **0.36** | **0.74** |

- What the model relies on most: tempo difference, the graph's own score, beat phase, chroma jump, level step.
- **Ceiling:** the owner's own blind re-rates of 27 clips (rounds 5 and 6) agree with the first ratings at
  Spearman 0.41 (11 exact, 21 within 1 point). These were mostly hard clips, but the model (0.36) is
  already close to how consistent a single rating is. So better ratings (steps 3-4: fewer clips, chosen
  where the model is unsure, with consistency checks) should help more than a fancier model.
