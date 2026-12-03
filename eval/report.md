| variant | clips | rated | mean rating | rated ≥4 | jittery | median flux spike | median chroma jump | median loudness step (dB) | median beat-phase err (ms) | clips >10 ms |
|---|---|---|---|---|---|---|---|---|---|---|
| baseline | 147 | 147 | 2.38 | 7% | 2% | 6.71 | -0.002 | 0.90 | 15.4 | 94 |
| legacy | 147 | 147 | 1.01 | 0% | 99% | 5.75 | -0.002 | 0.86 | 30.0 | 119 |

## Round 2 (15 s context)

| variant | clips | rated | mean rating | rated ≥4 | jittery | median flux spike | median chroma jump | median loudness step (dB) | median beat-phase err (ms) | clips >10 ms |
|---|---|---|---|---|---|---|---|---|---|---|
| baseline | 18 | 18 | 2.22 | 6% | 0% | 7.00 | -0.007 | 0.82 | 10.6 | 9 |
| current | 57 | 57 | 4.79 | 95% | 0% | 5.66 | 0.014 | 0.73 | 10.7 | 31 |

## Full-song Forever test (P3 acceptance)

| song | jumps | overall | marks | marks within 5 s of a jump |
|---|---|---|---|---|
| Y2meta.app - YOASOBI - Racing Into the Night （夜に駆け | 3 | 5 | 0 | 0 |
| Maroon 5 - Memories (Lyrics) | 4 | 5 | 0 | 0 |
| Passenger - Let Her Go (Feat. Ed Sheeran - Anniver | 3 | 4 | 1 | 1 |
| Earth, Wind & Fire - September (Lyrics) | 1 | 5 | 0 | 0 |
| Lady Gaga - Bad Romance (Lyrics) | 3 | 5 | 1 | 1 |

Mean overall: **4.80** over 5 of 5 renders (target >= 4.0, none below 3).

## Round 3: portal clips (15 s each side)

| variant | clips | rated | mean rating | rated ≥4 | jittery | median flux spike | median chroma jump | median loudness step (dB) | median beat-phase err (ms) | clips >10 ms |
|---|---|---|---|---|---|---|---|---|---|---|
| baseline | 8 | 8 | 3.25 | 38% | 0% | 7.36 | 0.061 | 2.20 | 57.3 | 7 |
| current | 36 | 36 | 3.47 | 50% | 0% | 4.74 | 0.016 | 1.14 | 50.0 | 34 |

## Infinite Ride walks (P4a acceptance)

| song | jumps | overall | marks | marks within 5 s of a jump |
|---|---|---|---|---|
| walk 1 from YOASOBI - 夜に駆ける [ベース] | 14 | 4 | 4 | 4 |
| walk 2 from Aaron Smith - Dancin (Krono Remix) (Ba | 11 | 4 | 6 | 5 |

Mean overall: **4.00** over 2 of 2 renders (target >= 4.0, none below 3).

## Round 3b: seam handover styles

7 of 54 rated, 18 portals.

Measured on the plain cut, before -> after the volume and timing fixes (median): level step 1.4 -> 0.1 dB, first beats 19 -> 13 ms.

| Style | Clips rated | Mean | >=4 | Change from round 3 (same portals) | Flux spike |
|---|---|---|---|---|---|
| cut | 2 | 3.50 | 50% | +1.00 | 3.90 |
| dip | 3 | 2.00 | 0% | -0.33 | 3.72 |
| swap | 2 | 2.00 | 0% | +0.00 | 4.47 |

## Round 3c: seam timing

59 of 59 rated.

| Variant | Rated | Mean | >=4 | Change from round 3 | First-beat median ms |
|---|---|---|---|---|---|
| current | 20 | 3.85 | 65% | -0.30 | 10.2 |
| early | 19 | 3.95 | 68% | -0.21 | 11.4 |
| early_grid | 20 | 3.75 | 60% | -0.40 | 14.7 |

## Round 4: loop points for songs that had none

40 of 40 rated. Songs per kind: {'fallback': 52, 'cleaned': 64, 'control': 286}.

| Kind | Rated | Mean | >=4 | <=2 |
|---|---|---|---|---|
| fallback | 20 | 4.35 | 80% | 15% |
| cleaned | 10 | 4.30 | 80% | 20% |
| control | 10 | 5.00 | 100% | 0% |

群青  YOASOBI1978年.mp3: rated 3 (E1:8 → J1:6)

## Round 5: level matching at portals

72 of 72 rated.

| Variant | Rated | Mean | >=4 | Better / worse than none | Median seam step dB |
|---|---|---|---|---|---|
| none | 20 | 3.55 | 55% |  | 3.11 |
| half_slow | 20 | 3.30 | 45% | 2 / 4 (worst -3) | 1.34 |
| full_slow | 20 | 3.15 | 35% | 2 / 7 (worst -3) | 0.21 |

Within `none`: Spearman of |level step| vs rating -0.04 over 20 portals.

### Gemini spot check (12 clips, blind re-rates)

- You now vs you before: exact 6/12, within 1: 8, Spearman 0.38
- Gemini vs you now: exact 3/12, within 1: 7, Spearman 0.16
- Gemini vs you before: exact 4/12, within 1: 4, Spearman -0.04

| group | you before | you now | Gemini (median of 3) |
|---|---|---|---|
| agree | 5 | 5 | 5 |
| agree | 2 | 4 | 2 |
| agree | 2 | 2 | 2 |
| agree | 4 | 3 | 4 |
| gemini_higher | 2 | 2 | 4 |
| gemini_higher | 3 | 5 | 5 |
| gemini_higher | 2 | 3 | 4 |
| gemini_higher | 2 | 2 | 4 |
| gemini_lower | 5 | 2 | 3 |
| gemini_lower | 5 | 5 | 2 |
| gemini_lower | 5 | 5 | 3 |
| gemini_lower | 5 | 2 | 3 |

## Round 6: can Gemini fix near-miss portals?

33 of 33 rated.

### Near misses (rated 4 or 3 before): 12 portals

| pick | mean | better / worse than the original |
|---|---|---|
| original | 3.58 |  |
| gemini | 3.75 | 3 / 1 |
| metric | 3.58 | 3 / 3 |

Gemini's pick vs the metric's: better on 4, worse on 2 of 12.

### Controls (rated 5 before): 3 portals

| pick | mean | better / worse than the original |
|---|---|---|
| original | 4.67 |  |
| gemini | 4.00 | 0 / 1 |
| metric | 3.00 | 0 / 2 |

Gemini's pick vs the metric's: better on 1, worse on 0 of 3.

Gemini picked the same version twice on 0 of 1 portals.
