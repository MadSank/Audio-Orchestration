# Short rating sessions (taste model + active learning)

## Why
Human rating is the bottleneck: long rounds get tiring, and the owner's re-rate consistency was 0.41
on 27 clips (`eval/taste_model_report.md`), so tired ratings teach little. Short sessions keep each
rating fresh, spend it where the taste model learns most, and measure how steady each session was.

## A session (about 6 minutes)
- **6 portals rated** on the owner's scale (5 perfect; 4 a perfect jump is nearby; 3 the songs could
  work but this spot is wildly off; 2 just bad; 1 jittery).
- **3 pairs**: two different portals side by side, each rated 1-5 (both good or both bad is fine); only
  equal ratings ask "is one slightly better, or truly equal?" (Session 1 used a forced A/B pick.)
- **2 hidden repeats**: one clip from an earlier round under a new id, and one clip of this session
  played again a few items later.

## How clips are picked
`saics.sessions` trains 20 copies of the taste model on bootstrap samples of the rated song pairs and
scores every library portal measured by `saics.portal_check` (`.saics/suspect_portals.csv`). The
spread between the copies is the model's uncertainty. A session takes the most uncertain portals
nobody has heard yet (and none the owner already marked), at most 2 per song and 3 per section-pair
kind. The A/B pairs come from the next most uncertain, paired where the model predicts nearly the same
score, so the choice settles something the model can't.

Rendered as the player joins today (seam 29 ms early, landing nudge, no trim), 10 s before the seam
and 15 s after.

## How the answers are used
- Session ratings join the taste model's training data (`saics.taste.dataset`). Hidden repeats are
  left out of training.
- Each session is weighted by its repeats: within 1 point, weight 1; 2 points, 0.5; more, 0.25.
- A/B choices are a held-back check: how often the model, trained on all ratings, prefers the same
  jump as the owner. (Later they can also train it directly, as pairwise preferences.)

## Commands
```powershell
cd C:\saics
engine\.venv\Scripts\python.exe -m saics.sessions build "<MusicFolder>"   # next session: eval/sessions/<n>/
uvicorn server.main:app --reload                                          # then open /eval/session
engine\.venv\Scripts\python.exe -m saics.sessions report "<MusicFolder>"  # weights, A/B agreement, CV
```
Ratings go to `eval/results/<date>.json` as before; A/B choices to `eval/results/ab-<date>.json`.
Nothing writes to `portal_feedback.csv`.

## When to stop
Re-run the report after every 2-3 sessions. If the cross-validated Spearman stops rising and A/B
agreement stays near chance (50%) after about 30 pairs, the measurable features have run out, and the
next step is new features (for example the jump's position in the phrase), not more ratings.
