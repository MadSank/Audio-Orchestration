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
