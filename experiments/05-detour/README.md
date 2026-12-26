# 05: Detours

**Idea (the owner's).** A jump whose background suddenly changes is a bad jump if you stay there. Go for
about five seconds instead, then come back, so the sudden change is the point: out at 0:55 to 1:43, and
back to 0:58 at 1:48.

**The sound** (`detour.py`): whole bars only, whatever the meter; 30 ms joins; the visit is at most 2 dB
louder or quieter than the song around it. Three ways back:

- **resume**: where the song left off, so nothing is missed;
- **between**: a little further on, as in the owner's example;
- **onward**: as if the song had kept playing underneath.

**The test.** Ten songs, each as the ordinary jump and the three detours, in a hidden order. For each clip:
keep it, or not. Four are jumps Gemini faulted for a
sudden change of background. Six come from `same_chords`: the same chords as the song would have played,
beat for beat, with the most different sound behind them.

```powershell
engine\.venv\Scripts\python experiments\05-detour\make_clips.py "<MusicFolder>"
python experiments\05-detour\serve.py      # then http://localhost:8020
```

Answers go to `eval/results/detour.jsonl`, apart from the jump ratings.

**Found while building it.** Gemini's reasons often don't match the sound. Of the 28 jumps it faulted mainly
for the background that could be measured, most land somewhere that sounds nearly the same as what the song
was about to play (under 2 dB a band apart), even where it wrote "drums vanish". The
`same_chords` places are 8 to 14 dB apart. So the Gemini clips may sound like nothing happened.

**Limits.** Ten songs are few, and "different" is measured from averages, not heard. Nothing here touches the
app: to drop the idea, delete this folder.

**Result (2026-12-26).** All ten songs answered by the owner. Kept, of 10: onward 5, the ordinary jump 4, resume 2, between 1.
Four of the five songs whose "onward" was kept also had their ordinary jump kept, so the detour won something only on
one song. Five songs had nothing kept. The size of the change (2 to 14 dB) did not tell the kept from the rest.
Too few songs to be sure, but going back to where the song left off, or near it, is not liked; if this is ever
tried again, only "onward". **Closed: the owner chose to leave it out of the app (2026-12-26).**
