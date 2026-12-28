# Overnight log, 2026-12-28

The owner set the loop before sleeping: finish open work, hunt for bugs, fix them, find new work, repeat. In the morning: it goes on until the owner says stop.

**Allowed tonight:** the graphics card, and one fresh Drive backup in the morning.
**Not allowed:** pushing or publishing anything (the owner reviews first). The phone isn't connected.
**Shared laptop:** ask the Canon project through Canon before using the graphics card or anything heavy.

## Covered
- PC lyrics and covers: `lyrics.py`, `lyrics_heard.py`, `lyrics_by_ear.py`, `lyrics_extras.py`, `covers.py`
- Phone, reading songs by itself: `LiteAnalyzer.kt`, `LiteIndex.kt`, `OnlineFiles.kt`, `Decoder.kt`
- Phone, buttons and calls: `PlaybackService.kt`, `HelmetButtons.kt`, `Feedback.kt`, `Focus.kt`, `SpeakerRule.kt`, `HelmetTour.kt`, `Overrides.kt`
- Website: `player.ts`, `web/`, `analysis/client.ts`, `App.tsx`, `Plan.tsx`, `Turntable.tsx`, `road.ts`, `foreverWalk.ts`, `runRules.ts`
- Phone: `SaicsPlayerModule.kt` (the folder scan), `SaicsPlayer.kt`, `Renderer.kt`, `Speed.kt`, `SoundGain.kt`, `MixWalk.kt`, `Jukebox.kt`, `Engine.kt`, `Pcm.kt`, `ForeverWalk.kt`, `RunRules.kt`, `Butter.kt`, `Vinyl.kt`, `Sounds.kt`, `LiveCard.kt`, `UnwoundView.kt`, `UnwoundStage.kt`, `Fit.kt` and the small engine files
- Phone screens: versions, last ride, groups, lyrics, the seek line, Artist vs Artist (nothing found)
- PC: `consolidate.py`, `sessions.py`, `reanalyse.py`, `phone_sync.py`, `io.py`, the saving in `analysis.py`, `server/`, `triage.py`, `groups.py`, `cli.py`, `structure.py`, `seams.py`, every phone screen, the website's panels and folder reading, the PC's `portals.py`, `mixwalk.py`, `jukebox.py`, `jumps.py` (nothing found in these four), the feedback lists in `evaluation.py` (its old rating rounds only skimmed), `gemini_judge.py`, `gemini_jumps.py`, `gemini_score.py`, `gemini_adaptive.py`, `lite.py` (nothing found in the last two)

## Found and fixed
Each one with a test that failed first. All 457 engine tests pass afterwards (83 skipped).
- Covers: two songs with non-Latin titles could share one cover file; an error page or a missing picture stopped the whole run.
- Lyrics: the first line of an overrides file saved by Excel or PowerShell was ignored.
- Lyrics: re-timing a song could mark out-of-date translations as finished. Checked the real library: none of the 108 songs was hit.
- Lyrics: "heard by SAICS" was lost when Hindi in Latin letters got its own script.
- The graphics card job "47 songs with no lyrics" was my mistake: 43 have almost no singing, 4 are instrumental versions. Nothing to do, card not used.
- Phone, songs read by itself (Play Store users; the owner's songs are read by the PC). All 301 phone tests pass:
  - Two songs with one file name ("01 Intro.mp3" in two albums) shared one song's beats. Seen fixed on the emulator.
  - A song too long for the phone's memory was tried again every minute for ever; now it is skipped.
  - A song cut off while being read could be kept as if it were whole.
  - Closing the app in the middle of saving could lose the list of songs already read.
- Phone, Jukebox: without the PC's analysis it played one song round and round, and Next restarted that song. Reproduced on the emulator. Now the helmet's stations skip the Jukebox and the screen says why.
  Seen fixed on the emulator: the ring skips it, the Plan screen says why, the music carries on.
- PC, crashes: a blue screen in the middle of a save could leave a song file that looked done and stopped every later `saics analyze`; could lose a whole day of ratings; or could move a music file without a record to undo it. Everything is now written beside the old file and swapped in. All engine tests pass.
- PC, `sync-phone`: a new or emptied phone was told "unchanged" and got nothing.
- Website, player (all 238 website tests pass; 5 new ones play songs on a pretend audio device; not listened to in a browser):
  - When the next song couldn't be opened just as one ended, the music stopped for good. Now it picks another.
  - Picking a song while an earlier pick was still opening could end with the earlier one playing.
  - A station whose first song wouldn't open never started. The "Couldn't play" message came back on every bar.
- Website, plain folders: lyrics found while a song was playing only showed the next time; full or blocked browser storage stopped the listening.
- Deleted songs came back: Android's Files app keeps a deleted song for 30 days as ".trashed-…mp3", and the phone's scan and the PC's analysis took it for a song. Now skipped (seen on the emulator), and a title like "...Baby One More Time" still counts (the website used to miss it).
- Jukebox (phone and website): when a planned song wouldn't open, the new plan could be refused, because a song you had asked to include, or a pinned one since hidden, was still asked for. The old plan stayed, and the ride stuck at that song. Now it plans without it.
- Phone, Next and Previous onto a song that had failed to open: the press waited for that song (2 to 15 minutes, or the whole session) and held up everything else, so the music stopped when the playing song ended. Both now pass such songs, and hidden ones. In a station that mixes, Next onto a song that fails picks another instead of doing nothing. Seen working on the emulator: a broken file failed after 0.1 s and the ride went on.
- Phone, Vinyl: about 1 switch-on in 200 gave a click up to 37 times louder than a normal crackle pop (measured over 12,000), because a pop cut short by switching Vinyl off was finished far too loud at the next switch-on. Old radio shares the crackle, so it had the same fault. The sound itself is unchanged: its reference test passes as before.

- Previous in a mix (phone and website): right after a song started, the phone went to its neighbour in a hidden list (a song you may never have heard) or just restarted the song; the website always restarted it. Now both go back through the songs really played. Found on the emulator. In order (Shuffle off) nothing changes, and the Jukebox keeps its own rule.
- PC, setting files aside: a run cut off halfway refused to carry on; and a duplicate was moved even when the better copy had been deleted since the report. Both fixed.
- PC, song lists (`--only`, the eval set) saved by PowerShell or Excel lost their first song. Same fault as the lyrics overrides.
- PC, version labels: "Slowly" counted as slowed, "8 Days" as 8D, "Lyrical" as a lyric video. One song in the library has the wrong label "slowed" because of this; the next `saics triage` and `analyze` put it right.
- Plan the Jukebox, phone and website: during a ride, a refused Re-plan left the button off for good (on the phone, until the ride ended or the screen was reopened), and unpinning the last song turned it off too, so that change could not be used. It now stays on during a ride.
- Website: the Crate search finds accents typed plainly and words in any order, as on the phone; "Like this" works when only another version of the song has been read; group fixes typed by hand with capitals or back slashes count.
- Plan the Jukebox, found by trying it on the emulator (02:20 to 02:50):
  - Phone: a song could be refused with "can't be pinned" although nothing was wrong with it, because the plan was checked against the station chosen last, not the Jukebox's own songs. Fixed; planning also works while another song plays.
  - Phone and website: a pin that was refused, or was waiting for Re-plan, wasn't shown, so it couldn't be taken off. Now it is listed with a ×.
  - Phone: the keyboard covered Cancel and the last search results, and a search without a match showed nothing. The phone's Back now closes the search, not the whole plan.
  - A song unpinned during a ride still said "pinned" until Re-plan. Now it says "unpinned".
  - Seen working: pinning, starting, pinning and unpinning during a ride, Re-plan with nothing pinned (the fix from 01:44). The website's plan was tried in a browser at 03:45: starting, pinning, unpinning and Re-plan during a ride, also with nothing pinned. All work. Next was pressed there too, but not watched long enough to see the song change (it waits for the end of the phrase).
  - **My mistake:** the first part of that browser check wasn't muted as I thought. Up to 35 seconds of music may have played on the PC's speakers at about 03:44. After that the sound output was disconnected.
- PC, crashes: a seam measurement or a song's features cut off by a blue screen stayed broken and stopped every later `saics portals`; a song analysed again kept measurements of its old beats; `reanalyse.py` wrote song files in place. All saved in one step now, and broken or outdated measurements are made again. The library is fine: all 507 match.
- Phone, Crate and Groups, found by trying them on the emulator and seen fixed there (03:20 to 03:45, 0 crashes):
  - Crate: Just played, Most played and Hidden sat above the list and didn't scroll. They now scroll with it. By key and By tempo put songs that aren't read yet last.
  - Groups: the first tap after a search only closed the keyboard, and a search without a match showed nothing. Back now stops a merge instead of leaving the screen (seen working at 04:25).
- PC, your keep/ban lists: `saics eval feedback` run from another folder, or with the ratings moved, emptied the list of jumps you rated. Now it leaves the list alone and says so. Your lists are intact: 176 jumps, 23 portals.
- PC, Gemini judge: a line cut off by a crash stopped every later run, a half-made audio copy could be judged, and a reply of an odd shape stopped the run. Fixed; the result files on disk are all fine. Not run against Gemini itself.
- Phone, largest "Font size" setting: the Groups search box was cut in half, the first lines of Plan the Jukebox ran off the edge, and a line on Off the shelf was cut short. Fixed; the first two seen on the emulator at 05:24, the last one only in the code. Normal size looks as before.
- Phone: a wrong `saics://` link showed a developer page with a list of the app's screens. It now opens the home screen (seen on the emulator, also with the app closed).
- Read, nothing found: `render.py`, `schema.py`, `portal_check.py`, `taste.py`, the app's build plugins, `play-check.mjs`.
- Tablets and foldables (Android 16 ignores the portrait lock there): seven screens tried upright, sideways and nearly square at 05:33. All usable, no crash.
- Phone, music files that go missing, tried on the emulator from 06:20 and seen fixed there at 06:36 (0 crashes):
  - With no file left to open (folder moved or emptied), the player said "loading" for ever and kept using about 28% of a processor core. Now it pauses and says "None of these songs will open. Check the music folder, then press play." Play tries them all again.
  - A deleted song stayed in the Crate, and a new one stayed out, until Rescan was pressed. The app now looks at the folder's names when it opens or comes back to the front (at most once a minute) and rescans only if songs came or went. An empty folder keeps the library.
  - Already fine: files vanishing in the middle of a ride (it carries on with what is loaded), the folder renamed and back, the app crashed or in the background and then a headset button, notifications refused.
- Website, shortcuts: Ctrl+F also switched Forever and Ctrl+S Shuffle; Alt+Left (back) also counted as Previous; a key held down fired over and over; with Caps Lock on the letters did nothing. All fixed.
- Website, narrow windows (under 1000 pixels, such as half a screen): the Crate, Stations, Lyrics and Keys vanished with no way to reach them. They are now under the record, their names showing at the foot. Measured at four sizes; the wide layout is unchanged.
- Phone, first start with the wrong folder: after choosing a folder without songs and reopening the app, the welcome screen was gone, the front page said "0 songs" and Play did nothing. The welcome now stays until there are songs, and says why. Seen on the emulator at 07:38, also a song copied in later.
- Phone, Versions with nothing playing asked for a tap on a record with no rings. Now it says to play a song.
- Tried while music played, muted (07:23 to 07:31), nothing wrong: all ten sounds and back to Normal, quick taps on Sound, the rings, seeking and skipping quickly, lyrics on and off.
- Explainer page: its app pictures were from early November, one with "Official Lyric Video" as the title. Now the current screens with made-up names, the Ride screen too. The button list said Next x3 is "Slower or faster"; it is the next sound. The front page on GitHub shows the same pictures, so it is right as soon as the website is published.
- **Website, the published version could not read songs (since 8 December, live now).** In a folder the PC program hasn't analysed, the listening part looked for its files at the wrong address and stopped, so every song just played straight through: no jumps, no portals. Folders with `.saics` were not affected. It worked on the dev server, which is why the tests didn't show it. Fixed 07:53, tried on a published-style copy in a sub-folder: two made-up tracks read in 15 s. The build now refuses that kind of address. Songs already given up on because of it are read again.
- Website: when the listening part can't be downloaded, no song is blamed for it any more (three such visits marked songs as unreadable for good), and the page says so.
- Website: "opens offline" was only true from the second visit; the first one left an empty page. Now one visit is enough (tried with the server off). Files of older builds are let go.
- Website: once a folder was open there was no way to choose another. "Another folder" is now in the Keys panel. The browser's own folder window can't be tried automatically, so that last click is untried.
- Phone in airplane mode (07:58, muted, 0 crashes): opens, plays, skips, lyrics button, back online: all fine. Looked-up lyrics are now saved in one step.
- **Website, played from start to finish in a published-style copy (08:15 to 08:45, silent, six made-up songs):** reading, jumps, Infinite Ride, Late Night, Liked, Jukebox and its Next/Previous, Speed, Fit to length with the saved WAV (right length, no gaps, no clipping) and End on time all work. Not tried: Artist vs Artist beyond its first page, Tempo arc, two real songs with lyrics.
- Website: a Next could vanish without a word if the next song took a moment to open: in a tab the browser had slowed down, when a jump was planned meanwhile, or with End on time on. Fixed with a test for each. The phone keeps a Next waiting and never had this.
- Website: Liked with nothing liked, and Late Night with no slowed versions, play every song (on purpose). The page now says so. The phone does the same without saying it.
- Privacy page: no longer offers a Google sign-in that isn't there.
- Front page of the website, the demo record: on a touch screen, a finger on the record before pressing Play could leave the demo silent while it said "Playing" (browsers allow sound only once the finger lifts, and the page asked just once). It now asks on every press. Tested on a pretend audio device; not tried on a real phone.
- Its Next x3 still said "Faster" and "Slower"; it now goes through the app's own first sounds (Slowed, Sped up, Nightcore). All its buttons tried, silent: they work, no errors.
- **Publishing rehearsed:** the website from `v6` on top of `main`'s other files, as GitHub would do it, tests and builds without a fault.
- The rest of the PC app tried in a browser, silent, with eight made-up songs by two artists and a pretend lyrics service: Artist vs Artist (turns kept through eight songs), Tempo arc, Rarely played, More like this, lyrics that follow the song. All work. Fixed on the way:
  - Tempo arc kept counting past its length ("35 of 30 min"), on the phone too. It now says "30 min done, still calm".
  - Its length buttons did nothing with fewer than four analysed songs; now a line says why.
  - "Sign in with Google" under Lyrics was a button nobody could ever press; gone.
  - Artist vs Artist shows the names as the songs spell them, not as typed.
- Release papers checked against the app (README on `main`, handoff notes, store text, testers' text, both privacy pages, permissions):
  - **The store text promised too much**: songs flowing into each other "in key and in time, like a DJ set". That needs the PC's analysis, so nobody installing from Play would hear it. The draft now says what they get, and keeps the old promise ready in case `phone-portals` goes in.
  - The PC app's README said it can't analyse songs (it can) and left out half its stations; the handoff notes stopped at 26 December. Both current now.
  - Both privacy pages, the data safety answers and the permissions agree with the code.
- Website speeds follow each song's tempo, as the phone's have since 9 December (an open item): a fast song is slowed more and sped up less, within the same limits; a file already slowed isn't slowed again; only the name shows, not the number. A test keeps the two the same. Tried silent in a browser. Normal speed is untouched. A song whose tempo is read at half or double gets the nearest limit (0.9 instead of 0.7 for one made-up song); the phone does the same.
- The Crate's row of words ran off the panel in a 1024 px window with the experiments on, hiding "Hidden". It wraps now.
- Tempo read by the small tracker (phone and browser), measured on 96 random songs of the library against the PC: 88 the same, 1 at half, 1 at double, 6 otherwise off (mostly songs without a steady tempo). Left as it is: a correction would risk more songs than it helps.
- `bundle-check` passed a store bundle signed with the debug key, which Play refuses: the build falls back to that key without a word when the upload key's lines are missing or misspelled. It fails now, and says so; so does an unsigned bundle. The bundle on disk is debug-signed, as expected until the upload key exists.
- The 82 tests that keep the owner's top-rated jumps skipped unless the music folder was named by hand. They find it by themselves on this PC now (from `desktop/.env.local`, not in git), and all 82 jumps are still there. 575 engine tests pass, 1 skipped.
- Jukebox plan (an open item): beside its three buttons a pinned song had room for about nine letters on the phone, and its tempo and key were cut too. The buttons are under the text now, and titles may take two lines, on the website as well.
  Seen on the emulator (short names only; two-line titles not seen there): the row, "Later", Start and the plan while playing all work, no crash.
- Paused by the owner on 28 December, about 11:30 ("save everything so far we continue later"). Next: Tempo arc and the lyrics-saving changes on the emulator (that build has them; Tempo arc needs the experiments switched on), then a new part to hunt in. The owner's phone still has the older build.
- **Website published 28 December, 20:37** (owner: "publish it"): `cc7f1c2` on `main`, the website only. The live site read a made-up song afterwards (125 bpm, right).
- Round 12 for the owner: 24 blind clips of portals (14 made as the phone does on `phone-portals`, 5 by the PC, 5 without hearing the singing), at http://localhost:8000/eval/?round=12. The singing guesses are from networks that never heard the song.
- **Round 12 rated by the owner, 28 December (24 of 24, blind).** Portals made as the phone does: mean 4.57, nine 5s, four 4s, one 3 (14 clips). The PC's: 4.40, two 5s, three 4s (5). Made without hearing the singing: 4.40, two 5s, three 4s (5). None jittery, no 1 or 2.
  - The phone's are as good as the PC's to the owner's ear. Five clips of the other kinds are too few to rank the three.
  - Hearing the singing isn't shown to matter: the four clips that really left in the middle of a line got 5, 4, 4, 4.
  - The only 3 has a 16 dB step in loudness (break into chorus). Two others with 11 and 20 dB steps got 5.
  - The clips used the PC's beats, and the singing guesses of networks that never heard the song.

## The phone's own portals (merged into v6 on 28 December, after round 12; was the branch `phone-portals`)
The phone finds portals between songs it read itself, for people without the PC. The website already does this for plain folders, but 71% of those portals leave in the middle of a sung line (the PC's: 0%).
- A small network (546 KB) now hears where somebody sings, on the phone and in the browser. It was trained on the PC's own analysis of the library. On songs it had never heard, 8% of its portals leave mid-line.
- The price: fewer portals. 173 of 507 songs have a way out, against 387 with the old rule and 275 on the PC. The rest leave by a cut.
- Tried on the emulator with 12 songs: it reads them in 14 to 42 s each, made 18 portals and played one. It hears the same amount of singing as on the PC (11 of 12 songs within 0.01, one 0.08 off).
- Rated in round 12 (above). Numbers and limits: `eval/device_portals_report.md`.
- Found while merging: the website's build didn't copy the singing model, so the published site would have read no songs. Fixed and tested. `main` needs `singing.onnx` in `app/` at the next publish.
- Songs read by an earlier version of the phone app would never have got portals. They are now read once more, after the new songs, and play as they are meanwhile.
- Emulator, updating an older app in place: the 4 songs it had read were read again, 18 portals between 11 songs, Next goes through them, and the Jukebox opens. Nothing crashed.
- Seen there, older than this change: a song whose reading is cut off twice (the app force-stopped or updated in the middle) is given up on for good, though the song is fine.
- The network was trained on the owner's own music collection. That is worth a thought before it goes into a public app.

## Waiting for the owner
- The singing network was trained on the owner's own music collection: fine with them for the public app?
- Install the new phone build (made 07:40 from `v6`; only the lyrics-saving change and the Tempo arc's clock are newer) when the phone is plugged in.
- Store bundle rebuilt at 07:42, same fixes: `app/android/app/build/outputs/bundle/release/app-release.aab` (112 MB). It has no personal text or music in it. It carries the debug signature, so it can't go to the Play Store until you make your upload key and it is built again with it.
- Previous after a portal: a portal lands in the middle of a song, so Previous starts that song from the top, even 2 seconds after arriving. Going back to the song you came from may feel more natural. Not changed: it's your rule ("within 5 s of the start").
- Checks: 489 engine tests (83 skipped) at 03:37, not changed since; 317 phone player tests and 256 website tests by 06:35; 75 app tests at 07:33; 279 website tests (1 skipped) and 78 app tests at 10:19, and the phone player and app tests again at 08:00. All passing. One run of the phone player tests crashed inside Java itself while the emulator was also open; the rerun passed, and Windows logged no new processor error.
- A sideways tablet: on Now playing the song title lies over the edge of the record. Usable; whether tablets deserve their own layout is a design choice.
- Drive backup: `saics-backup-2026-12-28.zip` (71 MB) beside yesterday's, same contents plus ten reports, all branches up to 265bfba. Restore tested. Upload confirmed at 05:47. Commits after that one are only on the laptop.

## Canon, seen from the user's side
- 00:05: `canon resources` couldn't reach its database (Docker is stopped), so no claim was possible. The error said so clearly. Asked the Canon session.
- 00:15: Canon's session answered: the card is free all night, the database is off on purpose (memory, processor errors). We take turns by message. So claiming through Canon itself was **not** tested.
- Sent it three notes: say in the error that it may be off on purpose; keep a readable list of claims for when the database is down; mention `share.cmd` where other projects would look.
