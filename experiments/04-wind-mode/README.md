# 04: Wind mode

**Idea.** Riders say music gets too quiet to follow at speed. The helmet's top volume is fixed, so bring
the quiet parts of a song up to the loud ones and make the words clearer.

**The sound** (`wind_mode.py`, simple enough to run live on the phone): a high-pass at 90 Hz, +4 dB around
2.5 kHz, 3:1 levelling with at most 12 dB of boost, then the phone's own limiter.

**The test.** Ten 20 s passages from ten songs, each going from quiet to loud with singing in it. You switch
between "as now" and Wind mode without knowing which is which, over made-up wind you set to sound like your
ride. Five pairs are equally loud (-14 LUFS); in the other five Wind mode is 3 LU louder, which is only
possible because it evens out the peaks.

```powershell
engine\.venv\Scripts\python experiments\04-wind-mode\make_clips.py "<MusicFolder>"
python experiments\04-wind-mode\serve.py      # then http://localhost:8010
```

Answers go to `eval/results/wind_mode.jsonl`, apart from the jump ratings.

**Limits.** The wind is synthetic, not a helmet recording, and ten songs are few. The extra 3 LU goes past
the 1-2 LU rule for sudden loudness changes, so in the app it would have to fade in.

**Result.** Waiting for the owner's answers.
