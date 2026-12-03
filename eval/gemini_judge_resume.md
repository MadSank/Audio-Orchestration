# Gemini judge: where it stopped

- Paused 2026-12-03 at the owner's request, with **64 of 72 batches** scored. Missing: `portal-r2-b10`
  to `portal-r2-b17`, the third repeat for about 48 portal clips. Every clip has been judged at least twice.
  Earlier, the Antigravity 5-hour quota had run out at 39 batches; check it with `agy usage` before resuming.
- Scored batches are kept in `eval/results/gemini/runs.jsonl` (git-ignored). A rerun skips them and redoes
  only the missing batches (same seed, so the same plan).
- Interim results are in `eval/gemini_judge_report.md`. On portals, Gemini (Spearman 0.24, AUC 0.67) agrees
  with the owner less well than the existing beat-phase metric (0.43 / 0.79).

Resume (PowerShell, from the repo root):

```powershell
cd engine; $env:PYTHONUTF8=1; .\.venv\Scripts\python.exe -m saics.gemini_judge run --eval-dir ..\eval --workers 3
.\.venv\Scripts\python.exe -m saics.gemini_judge report --eval-dir ..\eval
```
