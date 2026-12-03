# Gemini judge: status and verdict

- **Complete** 2026-12-03: all 72 batches scored (146 rated clips, each judged 3 times in shuffled batches
  with fixed anchor clips). Full numbers are in `eval/gemini_judge_report.md`; raw replies are in
  `eval/results/gemini/runs.jsonl` (git-ignored).
- **Portals:** Gemini agrees with the owner weakly (Spearman 0.24; it scores a 5-rated portal above one
  rated 2 or lower 66% of the time). The existing beat-phase metric does better (0.43 / 79%), and so does
  beat phase + loudness step combined (0.51 / 84%). Adding Gemini to that combination makes it slightly
  *worse* (0.47 / 82%), so it adds no information for portals.
- **In-song jumps:** better (0.41 / 87%), but 30 of the 38 scored clips are rated 5, so there is little to separate.
- **Stability:** repeats correlate 0.59 to 0.68, and 21% of clips swing by 2 or more points between repeats.
  Ranking clips within a batch was no better than absolute ratings.
- **Issues:** Gemini flags beat clash, timbre jump and key clash on both the good and the bad portals, so its
  categories do not point at a specific seam parameter.
- **Recommendation:** don't use it as a portal filter (phase 2 not started). If anything, try the free
  beat-phase + loudness ranking as the filter instead.

Rerun or rebuild (PowerShell, from the repo root):

```powershell
cd engine; $env:PYTHONUTF8=1; .\.venv\Scripts\python.exe -m saics.gemini_judge run --eval-dir ..\eval --workers 3
.\.venv\Scripts\python.exe -m saics.gemini_judge report --eval-dir ..\eval
```

## v2 (2026-12-03): the owner's meaning of each rating

The prompt now explains what the owner's numbers mean: 4 = a perfect transition is a few beats away, 3 = the
pair has potential but this spot is far off, 2 = just bad. It uses one example clip each for 5/4/3/2 and gives
each clip's section, tempo and key (no song names). One pass over 105 portals (`--version v2`,
`eval/gemini_judge_report_v2.md`):

| ranked by | Spearman | AUC 5 vs <=2 | AUC 4 vs <=2 |
|---|---|---|---|
| Gemini v1, single pass | 0.25 | 0.66 | 0.66 |
| Gemini v2 rating | 0.26 | 0.68 | 0.65 |
| Gemini v2 within-batch rank | 0.29 | 0.71 | 0.68 |
| beat phase metric | 0.42 | 0.78 | 0.72 |
| beat phase + level step | 0.50 | 0.84 | 0.76 |
| beat phase + level step + Gemini v2 | 0.48 | 0.83 | 0.74 |

v2 matches the owner exactly on 41 of 105 and within 1 point on 68. It recognises the owner's 4s better
(10 of 18 rated 4), but it also gives 4 to 10 of 33 portals rated 2. The wording barely changed the ranking.
Gemini is roughly right, but it still adds nothing on top of the free metrics.
