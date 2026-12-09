# Morning report: SAICS for everyone (2026-12-08, updated in the afternoon)

The plan is in `docs/superpowers/specs/2026-12-07-public-release-design.md`. R0 to R18 are ticked there with notes. **The website is live** at `madsank.github.io/Audio-Orchestration/app/`: `v6` and `main` were pushed on 2026-12-08 (`5a21c05`). Since then, small commits on this PC only. What still needs you is in `docs/public-release/APPROVALS.md`.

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

## Round 4, morning of 2026-12-09: experiments

You asked for more useful features, built as experiments. All are committed on `v6` on this PC only, **nothing is pushed**, and every one is hidden until you switch experiments on. R28 to R67 are ticked in the plan, with notes. R41, keeping the website's arc across a reload, was dropped: the website resumes no station after a reload.

**Where to switch them on:**
- **Website:** the "New: experiments" toggle (it used to say "New: song length"). Off by default.
- **Phone:** "New: experiments" on the Helmet screen, under What you hear. Off by default.

**The experiments:**
- **Tempo arc** (both). A station that starts calm, builds to a peak and winds down again, still moving between songs through portals. Its range is your library's own calm and lively ends.
  - Website: the Stations tab, with a choice of 30, 60 or 90 minutes. The status line reads like "Tempo arc · 136 BPM · 12 of 30 min".
  - Phone: on the station dial and on the helmet's Play ×3 ring (60 minutes). It's kept across a restart.
  - In a muted browser check on your library it ran from 94 to 136 BPM, and every Next ×2 at the peak landed on a song near 136.
- **Not again** (both). A word on Now Playing that keeps a song you're tired of, every version of it, out of all stations and the song walk, and moves on. It stays playable from the Crate, where the same word reads "Bring back". Not on the helmet: every gesture is taken.
- **Just played** (both). The last 20 songs you heard, newest first, with how long ago; a tap plays one again. For "what was that song?" after a ride. Website: the Crate tab. Phone: the Crate screen.
- **Most played** (both). Your 15 most played songs, in the Crate. On the phone, counting starts now.
- **Hidden** (both). The songs you marked Not again, in the Crate, so you can bring one back without playing it.
- **The X key** (website). Not again from the keyboard.
- **Play next** (both). Pick a song to come right after this one. In a walk it arrives through a portal when there is one, else a cut; in order it's queued next. The status line shows "Up next: …". Website: the "Next" word on a Crate row (on hover). Phone: hold a Crate row. You can line up several, and they come in the order picked ("Up next: … (and 2 more)"). Not in the Jukebox or Artist vs Artist.
- **More like this** (both). From the song playing, a station of songs in a compatible key near its tempo; the song carries on and the walk goes through songs like it. Website: the Stations tab. Phone: the station dial, a word on Now Playing, and the helmet's Play ×3 ring when the song playing is analysed. In a muted browser check, from a song in 11B at 91 BPM: 19 songs, all in 10B, 11A, 11B or 12B and within 6.4 % of its tempo.
- **Rarely played** (both). A station of the third of your songs played least (on this PC, or on this phone). Each start draws a different third among the many never played. Website: the Stations tab. Phone: the dial and the helmet ring.
- **Like this** (website). A word beside "Next" on a Crate row: More like this starting from that song.
- **End on time on the phone** (it was website-only). An "End on time" word on Now Playing: 5, 10, 20 or 30 minutes, then off. The song uses its own jumps to reach its real ending then, and the player pauses; Play goes on to the next song. It reads "Ends 10:42" while set. Not on the helmet (no gesture left). This one touches the phone's playback engine (the part that chooses jumps a bar ahead, not the real-time audio loop), so it most needs a check on the phone: that its jumps land on downbeats, the loudness holds, and the pause comes on the ending. It changes no jump finding or transitions, so no eval report applies; it only picks among the song's existing jumps. Not in the Jukebox (on either app). In a Shuffle walk it can say "can't end on time from here" when the walk has already queued the next song; try again a little later.
- **The L key** (website). More like this from the keyboard.
- **Voice "play …"** (phone). With experiments on: "play Liked on SAICS", "play Rarely played", "play We'll Meet Again", or just "play SAICS" to resume. It works for requests that reach the running app (Android Auto, or the Assistant while SAICS is playing, as on a ride); starting SAICS from cold by voice needs one more piece in the app (noted in the plan, R64). Not tried with a real assistant.

**Bugs found on the way:**
- **Both apps:** after the song walk's allowed songs changed mid-song, a skip could go to a song outside them. Fixed.
- **Phone:** the Tempo arc could walk into the lofi VHS files, which are meant to be picked by hand only. Fixed.
- **Phone:** switching experiments off mid-arc made the station dial point at the wrong stop. Fixed.
- **Website:** with Forever on (the default), Play next waited for the walk while Next followed the queue. Fixed and checked in the browser.
- **Both apps:** Play next on a hidden song, or hiding a song while it waited as Play next, left the walk nowhere to go. Fixed.
- **Phone:** Android Auto and voice listed the experiment stations even with experiments off, and starting the Tempo arc from there said "No songs" (since R31). Fixed: listed only when switched on, and started as the helmet starts them.
- **Both apps:** Rarely played re-drew its songs at random whenever the walk's list was rebuilt (Not again, a Play next arriving, Shuffle), so it changed under you mid-station. Now drawn once per start.
- **Phone:** with a stop hidden on the station dial, it pointed one stop too far. It now turns by the stop's place on the rim.
- **Website:** the Crate row's words were drawn over the song title. Fixed.
- **Phone:** with experiments on, Now Playing's row of words was wider than the screen, so the last were cut off. The experiment words now have a row of their own.
- **Phone:** End on time's first version would have played silence after you pressed Play at the ending. Fixed before commit.
- **Both apps:** Play next refused, silently, a pick made in the moment after a page load (or app start) before the first song had loaded. This was the one in-order run that failed in R46; reproduced on purpose and fixed.

**Please try on the phone first** (experiments on):
1. **End on time**, stopped, with headphones: set 5 minutes and listen to the last minute. The jumps should land on the beat, the loudness should hold, and it should pause on the song's real ending. It's the only experiment that touches the playback engine.
2. **Play ×3** round the ring to Tempo arc, then More like this and Rarely played, and whether the arc's tempo rise is noticeable on the bike.
3. **Voice:** while SAICS plays, ask the Assistant to "play Liked on SAICS".

**Checks:** 213 website tests, 141 engine tests, the build check and `tsc` all pass, and the phone module compiles. None of the phone experiments has run on a device.

## Round 3, night of 2026-12-09: Shuffle, Speed, Artist vs Artist

Everything is committed on `v6` on this PC only. **Nothing is pushed** (the site is unchanged until you say so). R19 to R27 are ticked in the plan, with notes.

**The website:**
- **Shuffle** on the Crate: on is as before; off is "In order", the crate's order, each song whole. The `S` key does the same.
- **Speed**, the word before Lyrics, and the `V` key: Normal, then Slowed ×0.8, Sped up ×1.25 and Nightcore ×1.3 (versions.py's factors). Each is made live from the song by playing it faster or slower, like a turntable. The line under the title shows it. It isn't saved, so every visit starts at Normal. End on time keeps its clock at any speed.
- **Artist vs Artist**, the fifth station: type or pick two artists (taken from your song names, with song counts), and their songs take turns. Two by the same artist never play in a row, with Shuffle or without, and Next ×1 and ×2 keep to that too.

**The phone** (not built or heard on a device: Gradle can't run on this PC, so the whole module was compiled against Gradle's cached files with the new `app/tools/module-compile.sh`):
- **Shuffle** and **Artist vs Artist** on the Stations dial; a picker screen for the two artists.
- **Speed**: a Speed word on Now Playing. The renderer reads the song faster or slower. At Normal the output is the same as before, sample for sample, and Vinyl sounds the same at any speed.
- **Helmet (your rule 1):**
  - **Previous ×3** turns Shuffle on or off ("Shuffle on/off").
  - **Next ×3** cycles Speed ("Slowed", "Nightcore", …).
  - **Play ×3**'s station ring now ends with Artist vs Artist, once you've picked a pair on screen.
  - The catch: Next ×2 (a new song) and Previous ×2 (Forever) now wait out the 700 ms window, because a third press might follow. The helmet map screen and `PLAN.md` show the new rows.

**Bugs found on the way:**
- **Website, Artist vs Artist In order lost its place at a repeated song.** The shorter artist's songs repeat to keep the turns, and the player jumped back to the start, so six songs never played. Fixed and checked in the browser, muted.
- **The song walk's last resort ignored the rules (website and phone).** It could play the same artist twice in a row, or a song that had just failed. Fixed.
- **Phone, after the app was killed.** Every station except the Jukebox came back as a plain queue: no portal walk, no Shuffle mode, no artist rule. Fixed. A station with no songs now changes nothing.
- **A fresh reviewer's five findings, all fixed:**
  - turns going round the end of the queue;
  - Next in order with Forever on;
  - an artist with no analysed songs yet;
  - Shuffle switched mid-song;
  - the place saved for a restart.
- Five minor findings are listed in the plan (R26) for later.

**Please try on the phone first:** the three triple presses on the Cardo, and whether the new 700 ms wait on Next ×2 and Previous ×2 is acceptable on the bike. Also, Speed switches pitch at once on the phone; listen for a click.

**Checks:** 196 website tests, 109 engine tests, the build check and `tsc` all pass.

## What happened since the night (your decisions, 2026-12-08)

- **Website look:** back to Obi Night, like the phone. The listening room is gone (`3e4a195`).
- **Commit email:** the commits that were only on this PC now carry the GitHub no-reply address. The older ones on GitHub keep Gmail. Commit ids from before the swap, quoted in older notes, changed.
- **Song names:** out of the repo (`69692e9`). Your eval set, reports and rated jumps stay on your PC; eval rounds 2 and 4 read `eval/local_songs.json`; tests and docs use invented names. Older commits still contain the real ones.
- **Battery:** Spotify's way (`4956ff4`): no exemption request; the helmet screen opens SAICS's battery settings. `play-check` now reports 0 FAIL and 1 WARN (orientation).
- **Portrait:** kept. Android 16+ ignores it on tablets and foldables.
- **End on time:** keeps the 6 % fallback.
- **Published:** the first site build failed (the tests ran before the beat model was copied in); fixed in `5a21c05`, and the site is live.

## Round 2, R9 to R17 (bug hunts and experiments)

Ids after the email swap.
- **R9** the review's deferred minors (`9d0bce5`, `62bd86a`): Gemini errors, export fade-in, analysis retries, End on time guards, build and signing checks.
- **R10** website trust boundaries (`e41e2ba`, `eb55616`): odd online replies, cover hosts, broken saved values, library.json and bundles. 5 bugs.
- **R11** website flows (`0dfaec0`): End on time falls back to 6 %, the Length note belongs to its song.
- **R12** Android app (`b80f73c`): the bundle reader checks bars and gain like the website; the Kotlin engine tests run without Gradle (`app/tools/engine-tests.sh`).
- **R13** experiments (`56e4f34`, `147c14d`, `48660ee`): 01 a station mix as one file, 02 Fit to length seams, 03 the website clipped on 10 % of songs.
- **R14** the website gets the phone's soft limiter (`3824346`).
- **R15** PC engine commands (`a587e06`): file moves refuse names that differ only in case.
- **R16** first run and pickers (`a396b5d`): unreadable sub-folders, moved folders, a refused permission, re-picking the same folder.
- **R17** lyrics (`fffd458`): old-Mac line endings, word-by-word stamps, Telugu short final a before punctuation.
- **R18** an engine test that failed now and then overnight: not reproduced in 19 runs, including under load (notes in the plan).

## What isn't done or is weak

- **The phone doesn't fetch covers or lyrics**, and has no rule-based romanisation yet. It shows them only when the music folder brings them from the PC.
- **The Gradle release build** (and the battery change in Kotlin) couldn't run here: the sandbox can't delete old build folders. Build the bundle on your PC (step 4 in `PLAY_STORE.md`) and run `node tools/play-check.mjs` again; it then reads the merged manifest.
- **Not tested on Android 17 (API 37)**, which tightens background audio.
- **Analysis weak spots:** a tempo sometimes comes out halved (that song then gets no jumps); key agreement with the PC is 12 of 20 exact; the web finds fewer portals than the PC.
- **Fit to length** reaches about 85 % of songs within 5 % of a target. Songs with no jump points can't be fitted. Nobody has listened to the seams in an exported file yet.
- **End on time** isn't on the phone and has no helmet gesture.
- **End on time** accepts landing up to 6 % off when 3 % finds nothing (R11), so a 5-minute timer may end about 18 s late (you chose to keep it).
- **Clipping on the website, fixed (R14):** each song is turned to -14 LUFS with up to +10 dB, and nothing caught the peaks: 15 of 150 songs went over full scale (worst 1.47, experiment 03). The website now has the phone's soft limiter, the same curve, so the two match; songs below 0.9 are untouched. The PC renderer (eval clips, experiment 01) still has none.
- **A slip in my browser checks (R11):** once, after a code change reloaded the page, a song played out loud for a few seconds before I muted it again. Sorry if it woke you.

## The final review (night, R1 to R7)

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
