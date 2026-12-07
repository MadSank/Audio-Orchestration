# Morning report: SAICS for everyone (2026-12-08)

The overnight plan is in `docs/superpowers/specs/2026-12-07-public-release-design.md`. Every item, R0 to R8, is ticked there with notes. **Nothing has been pushed, merged, deployed or uploaded.** Everything is committed on `v6`, on this PC only.

## What works now

**The website, for anyone, with nothing to install:**
- **Any music folder.** The visitor picks a folder (Chrome and Edge), or chooses files in other browsers. SAICS plays straight away and listens to each song in the background, inside the browser: beats, bars, key, loudness, jumps, then portals between songs and the Jukebox index. The song that is playing goes first. "Listening to your songs: X of Y" shows the progress.
- **Same quality as the PC, mostly.** On 20 of your songs compared with the PC: beat F 0.958, loudness within 0.14 LU, key the same or compatible on 16 of 20, 114 jumps against the PC's 129, about 7 s per song (`docs/public-release/WEB_ANALYSIS.md`).
- **Covers and lyrics** are fetched by the browser. Only the title and artist are sent, to LRCLIB and iTunes, and the visitor can turn that off on the first screen.
- **Romanised Hindi and Telugu lyrics for everyone**, by your PC's spelling rules, without a key.
- **Gemini is locked.** English lyrics, and Japanese romanisation, need the visitor's own Gemini key. The key is tested with one call, kept only in their browser and sent only to Google. Lyrics go to Gemini only after a consent screen, and "Forget my key" removes it. Your key and `agy` are never used for anyone.
- **Privacy page** and a build check (`npm run build` fails if a build contains a home path, an email, a key or an unexpected web address).
- **New, behind a toggle** ("New: song length" in the "?" panel):
  - **Fit to length**: make the song playing about N long, ending on its real ending, and save it as a WAV made in the browser.
  - **End on time**: the song plays for 5, 10, 20 or 30 minutes, reaches its real ending, then pauses.
  - Why these two: `docs/features/` (the scout cards, ranked).

**The Android app, ready for the Play Store except for your steps:**
- A first-run screen explains each permission before asking, and the app works if you say no.
- A privacy screen in the app.
- Backup off; the overlay and write-storage permissions removed.
- Release signing from your own upload key, kept outside the repo.
- `node tools/play-check.mjs` reports 0 FAIL and 2 WARN.
- Everything for the Play Console forms, plus your steps, is in `docs/public-release/PLAY_STORE.md`.

## What you need to do

1. **Decide the commit email before pushing.** Your Gmail address is the author of the earlier commits. The 80 commits on `v6` that aren't on GitHub yet can be re-authored with the no-reply email first (the command is in `docs/public-release/PRIVACY.md`). Commits already on GitHub need a history rewrite; that's your call.
2. **Push `v6`** when you're happy (80 commits, from `5f356fe` to the last R8 commit). The R-commits are `d1fb96c`, `a329336`, `dc0b390`, `c3df0c0`, `e84828d`, `0b1189d`, `28ecf7e` and `dc43a29`, plus the two R8 commits.
3. **Publish the website**: the site goes live from `main` (`.github/workflows/site.yml`). Merging `v6` into `main` and pushing it publishes it. These commits haven't been built by GitHub's runner yet, so watch the first run.
4. **Play Store**: the Play Console account (USD 25, once), the package name, the upload key, the bundle build, the forms, and a closed test with 12 testers for 14 days. Step by step in `docs/public-release/PLAY_STORE.md`.
5. **Google sign-in for Gemini** (optional): it needs an OAuth client that only you can create. Until then the button is shown, disabled; the visitor's own key works without it.
6. **Two decisions** from the Play check:
   - The "Allow background playback" battery permission: Play may refuse it. I recommend dropping it from the store build.
   - The portrait lock: check the app on a tablet or foldable.
7. **Clean-ups only you can do** (the sandbox couldn't delete them):
   ```powershell
   Remove-Item -Recurse -Force C:\saics-jukebox
   ```
   ```powershell
   git -C C:\saics worktree prune
   ```
   An empty folder `C:\tmpcd` was made by a slip of mine and the safety check wouldn't let me remove it:
   ```powershell
   Remove-Item C:\tmpcd
   ```
8. **Song names from your library** are in tests and eval reports. My recommendation is to keep them (`docs/public-release/PRIVACY.md`, point 3).

## What isn't done or is weak

- **The phone doesn't fetch covers or lyrics**, and has no rule-based romanisation yet. It shows them only when the music folder brings them from the PC.
- **The Gradle release build** couldn't run here: the sandbox can't delete old build folders. Build the bundle on your PC (step 4 in `PLAY_STORE.md`) and run `node tools/play-check.mjs` again; it then reads the merged manifest.
- **Not tested on Android 17 (API 37)**, which tightens background audio.
- **Analysis weak spots:** a tempo sometimes comes out halved (that song then gets no jumps); key agreement with the PC is 12 of 20 exact; the web finds fewer portals than the PC.
- **Fit to length** reaches about 85 % of songs within 5 % of a target. Songs with no jump points can't be fitted. Nobody has listened to the seams in an exported file yet.
- **End on time** isn't on the phone and has no helmet gesture.
- **End on time** now accepts landing up to 6 % off when 3 % finds nothing (R11), so a 5-minute timer may end about 18 s late. Say if you'd rather it refused.
- **Clipping on the website, fixed (R14):** each song is turned to -14 LUFS with up to +10 dB, and nothing caught the peaks: 15 of 150 songs went over full scale (worst 1.47, experiment 03). The website now has the phone's soft limiter, the same curve, so the two match; songs below 0.9 are untouched. The PC renderer (eval clips, experiment 01) still has none.
- **A slip in my browser checks (R11):** once, after a code change reloaded the page, a song played out loud for a few seconds before I muted it again. Sorry if it woke you.

## The final review

A fresh reviewer read all the release commits (R1 to R7). It found **no Critical problems**: no personal data in committed or built files, the Gemini key goes only to Google in a header, lyrics go only after consent, and there's nowhere a page could inject script. It found **8 Important problems, all fixed** in the R8 commit:

1. **Save as WAV could use the wrong song** if another song started after planning. A plan now belongs to its song.
2. **After End on time stopped, Play played silence.** It now pauses at the end and Play starts the song again from the top.
3. **End on time's stop ran on a wall-clock timer.** A pause, a seek or Previous could stop the wrong song or no song, and the "ends at" time drifted while paused. The stop now follows the audio clock: a pause holds it, a seek or another song cancels it, and a pause moves "ends at" on.
4. **The background refresh every 12 songs reset the station**: Slowed and Liked mixed into everything, and the song lost its portals. The refresh now keeps the station, Forever, the queue and the song's walk. It still waits while the Jukebox is on.
5. **A crashed analysis worker froze "Listening to your songs" for good.** A crash now fails the waiting songs and starts a new worker. A song taking over 4 minutes is given up on.
6. **A very long file (an hour-long mix) could crash the tab on every visit.** Its length is read from the header before decoding and checked again before copying. A song that brings the page down twice is skipped.
7. **A long Fit to length export could run out of memory.** Fit to length now goes up to 15 minutes.
8. **A failed cover or lyrics lookup (offline, an ad blocker, a server error) was saved as "nothing found" for good.** It is now tried again on a later visit, and what was already found is kept.

New tests cover 5, 6 and 8: each failed before its fix and passes after.
- 1 and 7 are small changes in the panel, without a test of their own.
- 2 and 3 need a real audio context, so I checked them in the browser with the sound muted: the song paused at its end, Play started it again, a pause held the ending, and a seek cancelled it.
- 4 is checked only by the type checker. A dev-server music folder doesn't run the background analysis, so the refresh never happened in the browser.

All 155 desktop tests pass, and the build check passes.

**Deferred minors** (not fixed, for you to judge):
- A song that fails twice in one visit is marked "couldn't analyse" until its file changes.
- Any Gemini 400 error says "didn't accept that key", and an error under the lyrics has no retry button.
- End on time can be dropped quietly when a mix move was already on its way, or when Forever is switched while a jump is scheduled.
- An export that starts at a later section has no fade-in, so it may click.
- Planning a 15-minute fit can take a second or two on the main thread.
- The build check's email pattern only knows the big webmail domains.
- The signing plugin doesn't fail loudly if Expo changes its template.
- Feature card 2 lists other minutes than the app has.
- **Worth knowing:** on `<user>.github.io`, every GitHub Pages project of that account shares one origin. So the visitor's Gemini key and library data in the browser are readable by your other Pages projects there. A custom domain avoids that.

**Not judged by the reviewer:** whether the Gemini model name exists today, whether iTunes allows browser requests (it worked in my browser checks), Play's decisions on the battery permission, and how the export seams sound.
