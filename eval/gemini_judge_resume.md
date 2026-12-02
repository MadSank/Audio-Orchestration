# Gemini judge: where it stopped

- Stopped 2026-12-03 at **39 of 72 batches** scored. The other 33 failed or never ran because the Antigravity
  5-hour quota ran out ("AI credits balance is too low"). Check the quota with `agy usage`.
- Scored batches are kept in `eval/results/gemini/runs.jsonl` (git-ignored). A rerun skips them and redoes
  only the failed or missing batches (same seed, so the same plan).
- Interim results are in `eval/gemini_judge_report.md`. On portals, Gemini agrees with the owner less well
  than the existing beat-phase metric does.

Resume (PowerShell, from the repo root):

```powershell
cd engine; $env:PYTHONUTF8=1; .\.venv\Scripts\python.exe -m saics.gemini_judge run --eval-dir ..\eval --workers 3
.\.venv\Scripts\python.exe -m saics.gemini_judge report --eval-dir ..\eval
```
