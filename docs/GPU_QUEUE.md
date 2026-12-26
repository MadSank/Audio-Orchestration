# Graphics card to-do list

Written 2026-12-23. Work that needs the GPU, best value first. None of it holds up the Play Store release.

**Before starting any of it**
- The owner is at the PC or has said yes: no GPU work unattended, and it stops at once on "pause" or "stop".
- The other project isn't using the GPU (ask by message), and no app build or emulator is running.
- Commit first, because the laptop blue-screens. Watch for new WHEA errors, and stop if one appears.
- Time the first few songs, tell the owner how long the rest will take, then go on. Results are saved song by song, so a crash loses little.
- The GPU reached 88 C under the other project's load on 2026-12-23: run in batches with pauses.

## Ready to run

1. **Listen to the 47 songs that have no lyrics and were never listened to** (`saics lyrics --listen`).
   Some may be instrumentals or versions; those stay blank. Of the 507 songs, 171 have no lyrics file; the
   other 124 were heard already and gave nothing good enough.
2. **Analyse new songs**, whenever some are added (`saics analyze`: Beat This and Demucs). None are waiting now.
3. **Lyrics that don't line up in versions** (slowed, nightcore and so on): many fail to re-time from the
   original's lyrics. Try listening to the version itself. A small trial of 10 songs first.

## Waits for the owner's ratings

4. **Train the learned jump finder again** (`saics.lab.learned_jumps`), then compare it with the current rules on
   the newer ratings. 156 of 507 songs have fewer than four jumps and 55 have none, so this is where a better
   finder would be heard most. Stays an experiment: rule 6 needs an evaluation before it reaches the app.
5. **Detours (experiment 05)**: more clips, only if the owner likes the first ones. None are rated yet.

## Worth trying, not promised

6. **Telugu lyrics with a bigger or Telugu-trained speech model**: today's model misspells the vowels. A new
   model means a download, which needs the owner's OK, and a licence check (MIT, BSD, Apache or LGPL).
7. **Songs in two languages** (asked for 2026-12-26, code ready): 126 songs, about 8 hours of music, to hear again with
   `saics lyrics "<MusicFolder>" --languages`. A trial of a few songs first.

## Does not need the GPU

App builds, the emulator, store screenshots, the engine tests, Gemini's ratings and the phone's own analysis.
