# SAICS handoff: start here (for a new Claude Code session)

This file brings a new session up to speed, for example one running in the cloud from the
phone. `CLAUDE.md` is kept on the owner's PC only (it isn't in git), so the rules a session
needs are repeated below. Last updated 2026-12-28.

## Where things stand

- **Working branch: `v6`.** Everything recent is on `v6`. `main` is older, and `gh-pages`
  holds the published website and PC app.
- **The phone app (`app/`)** is the main product: an Android app, installed on the owner's
  phone, that plays the music library with seamless in-song jumps, DJ-style song-to-song
  "portals", versions (vinyl, slowed, nightcore…), lyrics, and a planned **Jukebox**.
- **The engine (`engine/saics`)** runs on the PC. It analyses every song and writes the
  analysis bundles the app reads.
- **The website and PC app (`desktop/`)** use the Obi Night look. The phone moved on to Unwound on 2026-12-25.
  The 3D "listening room" redesign was rejected; don't propose room or photographic redesigns.

- **Nothing since 2026-12-21 is pushed on `v6`** (GitHub's copy ends at 49088ba), so a cloud session doesn't have it.

### Done recently (newest first)

- **Bug hunts, 2026-12-28** (`docs/OVERNIGHT.md`: what was covered, found and fixed, and what waits for the owner). The main ones:
  - **The live website can't analyse a plain folder**: its worker looked for the model at the wrong address. Fixed on `v6`
    (b079873), not published. Rehearsed: `main` with only `desktop/`, `web/` and `.github/` from `v6` passes its tests and builds.
  - Website tests must not need files that only `v6`'s `app/` has: they also run on `main`. Put such checks in `app/tools/`.
  - A phone build and a store bundle from 2026-12-28, 07:40, wait for the owner's OK (nothing installed).
- **Branch `phone-portals`** (local, 9e6dc30): portals between songs the phone read itself, with a small network that hears singing.
  Nobody has listened to them yet; the owner decides. Without it, a phone that never met the PC changes songs by a cut on a bar line,
  close in tempo, and has no Jukebox: don't promise mixes to strangers.

- **The phone's new look: Unwound** (2026-12-25; the owner picked `experiments/11-unwound` alone over the looks that combined it
  with others). Paused, the song is a record; Play unwinds it into its own shape (one point a bar, matching bars pulled together,
  the spectrum as 72 strands). `engine/Unwound.kt` (shape, strands) and `engine/UnwoundRig.kt` (camera, motion) are plain maths with
  tests; `UnwoundScene.kt` draws it in OpenGL ES 3, no library; `UnwoundStage.kt` is the one drawing thread and one record shared by
  every screen's `UnwoundView` (only the showing one is drawn). It only reads the player and never touches the audio thread. A phone
  that can't draw it gets a plain record (`src/Unwound.tsx`). Seeking moved from turning the record to `src/SeekLine.tsx`; the obi
  strip, tonearm and pencil hand are gone from the phone. "Report a problem" says how it is drawing.
- **Round 11** (`engine/saics/round11.py`, 2026-12-26): one jump each from the 149 songs no round had had, Gemini told to find those the
  owner can't tell happened. 51 passed and are on the rating page (round 11), not rated yet. Blind check on round 9 clips: it passed 10 of 18
  owner 5s and 10 of 15 of their 4s (AUC 0.46), but none of the three rated 2 or 3. So it weeds out bad jumps and can't pick the perfect ones.
  Round 10 (60 clips) still waits for the owner's ratings too.
- **New app icon, Unravel** (owner's pick, 2026-12-26): `app/tools/art/unwound_icon.py` draws it for the phone app, website files and store
  icon, `docs/public-release/store/make_art.py` the store banner. The store screenshots were retaken in the new look on 2026-12-27. Loading screen: `app/android` (not in git) had Expo's white grid as
  `Theme.App.SplashScreen`'s background, now `@color/activityBackground`; do it again if that folder is ever regenerated. Needs a build.
- **Strands react to the switches; lyrics in several languages** (2026-12-26). Forever adds red strands, Vinyl gold ones, speed loosens or
  tightens them, lyrics brighten a few; paused, a ring crosses the record (`UnwoundRig.lit`). Seen on the emulator, with the new icon and a
  dark start. **Installed on the owner's phone 2026-12-26 19:13**, lyrics copied; opens with its library, nothing played there yet.
  Lyrics: `sung_languages` checks the whole song in 30 s windows, `add_languages` adds verses the lyrics leave out ("partly heard by
  SAICS", old files in `.saics/lyrics-before-languages/`). All 126 likely songs were heard again: 31 had a second language somewhere, four
  gained verses. A second language needs a real verse (`_second_language`): Whisper translates Hindi into English and makes up words.
- **Unwound installed on the owner's phone** (2026-12-25 19:03, `73692f3`): the 13 reported review bugs are fixed, and every screen was looked at
  on the emulator, with a jump, lyrics, first run and headset buttons with the screen off. One more bug found there and fixed: back from the
  background the record filled only part of the screen (Android resets the view's buffer size). The arm64 APK is built:
  `app/android/app/build/outputs/apk/release/app-release.apk` (any later build replaces it). It opens there
  with the library intact and no errors; playing, smoothness, heat and the helmet are untried on it. Nothing pushed.
- **PC app's new look published** (2026-12-24; `main` 2d35def, same recipe): lit vinyl record, Road view (R), turning the record rides the road.
  Published 2026-12-24 (main 7742618): the new front page in `web/` (`index.html`, `main.js`, `ride/`) and the drawings page `web/how.html`.
- **Website published** (2026-12-23, 23:25; `main` 99c5b15 = main plus v6's `web/`, `desktop/` and `app/src/versus.ts`; v6 itself not
  pushed). It fixes the single-jump bug the owner reported: the old live app used each jump once and never gave it back. Over the
  owner's loopable songs, 10 minutes each: median 2 jumps before, 5 now. 87 of the 98 songs still on one jump have only 1-3 to
  offer; more needs new jump finding, so ratings first. Also back: the hand's pictures, missing since 2026-12-08.
- **Open on 2026-12-23**: the laptop blue-screens (see `docs/public-release/FOR_OWNER.md`); the owner keeps Turbo
  on and said to carry on. One heavy job at a time, and commit first. While the GPU is busy, do light work (the
  owner's rule); GPU jobs wait in `docs/GPU_QUEUE.md`. The phone has commit 1c41f62;
  the store bundle and a finished phone build (not installed: no phone was plugged in) have bfe7def (2026-12-23, 20:57; the first save of Don't loop, Split off or Merge now makes `.saics/` when the PC never did). Run
  `app/tools/unlock-build.ps1` before a build. The rating pages stay off until the owner asks.
- **Headphones, voice, titles** (2026-12-23, evening), found by reading the code, test first: USB-C headphone
  adapters that call themselves "device" count as headphones (`SpeakerRule.isHeadset`; before, music from a helmet
  button was blocked or stopped with only one of those connected); "play some music" by voice carries on where it was
  (`onSetMediaItems`; before, it queued an entry that couldn't play); "Announce the next song" speaks when the new song
  starts (`NextTitle.kt`; before, 2.5 s after the press, so often the old title). TalkBack: page titles are headings.
  On the emulator the title came within 0.2 s of the song change, three times of three. The adapter and voice fixes
  have unit tests or a compile check only: neither can be tried on the emulator.
- **Calls, lost sound, stuck volume** (2026-12-23), tried on the emulator the same day (below):
  Play during a call no longer plays over it, and plays when it ends (`Focus.kt`); the sound output is made
  again if Android's audio service restarts (`Outlet.kt`); music turned down for a spoken line comes back within
  12 s even if the voice dies; a line said before the voice has started waits for it, up to 5 s (`HeldLine.kt`).
  On the emulator: `adb emu gsm call 5551234`, then a Play press, then `gsm cancel 5551234`; and
  `adb root; adb shell pkill audioserver` while playing (the place in the song must not race ahead).
- **Play pressed twice with SAICS closed** (2026-12-23): Media3 starts the service as a foreground one on any
  Play press, and Android crashes the app if no music follows. Vinyl (x2), or no songs yet, played nothing.
  `StartPromise.kt` and `keepStartPromise` now go to the foreground for a moment. Found by reading Media3 1.8's
  code; **never seen happen, and the fix isn't tried yet**. To check on the emulator: play, swipe SAICS away,
  send Play twice, wait 15 s, look for ForegroundServiceDidNotStartInTimeException in logcat; then Play once
  must still start the music. Try it on the old build first, to see the crash.
- **On the owner's phone since 2026-12-23, 16:03**: the build of commit 1c41f62, and the 33 songs with round 9's extra jumps
  (synced and rescanned, 525 files). Last ride was empty, so its mixes are still unchecked: look after the next ride.
- **Checked on the emulator** (2026-12-23, 15:00, API 37): the old build does crash 30 s after Play x2 with SAICS
  closed, the new one doesn't, and one press then plays; music stays silent through a call, also when Play is
  tapped on the screen, and comes back after it (Android itself takes headset presses during a call); it plays on
  after `pkill audioserver` (Android reconnected by itself, so `Outlet`'s own path is still untried); the "y" is
  whole; Last ride's list, Clear, Never again and allowing it again in the song playing. Later the same
  afternoon, on a newer build: "Stopped earlier" on Last ride, also after Clear; a clean first run with the Welcome
  line; the Stations dial, which now shrinks on short screens to clear the heading (`dialScale`); and **TalkBack
  switched on**: every control on Stations, The crate and Now Playing gets focus in order, a double tap plays a song,
  and flicking up or down on the record moves one bar. TalkBack ignores `input swipe`: send touches with
  `adb emu event mouse`. Its spoken words weren't checked, nor the other pages.
- **Privacy and TalkBack** (2026-12-23): `privacy.html` and the app's own page now cover the phone app and the
  songs it remembers; live since 2026-12-23. With TalkBack, the dial's faded stations are
  skipped and a swipe up or down on the versions record changes version (`versionStep.ts`). `play-check` guards both.
- **Store files** (2026-12-23): `docs/public-release/store/` (icon, banner, the script that draws them) and
  `TESTERS.md` for the 14-day test.
- **Last ride** (2026-12-23): `RideLog.kt` keeps the songs, jumps and mixes heard since a 30-minute break;
  `last-ride.tsx` (from the Helmet screen) shows them, with "Never again" for a jump. `JumpBans` stores a
  stopped jump by song and seconds; the engine leaves it out at once (a jump already due still plays). On the phone only: the PC's
  `jump_feedback.csv` doesn't hear of it.
- **Learn the buttons** (2026-12-23): on the Helmet screen, presses say what they do instead of doing it
  (`HelmetTour.kt`). It ends after 30 s without a press, off the screen, or once all nine are heard. Its
  lines and `MAP` in `Helmet.tsx` must say the same.
- **Round 9 rated** (2026-12-22): 42 of 60 looser jumps got a 5, 15 a 4, three 2 or 3. Only the 5s went
  into the songs (`jump_feedback.csv`, 33 songs; median jump places 2 to 3); the bundles from before are in
  `eval/results/round9/songs-before/`. On round 4, Gemini's score told good from bad with AUC 0.74 (0.53 on
  round 8), so it is good for choosing what to rate, not for skipping the rating. Round 10
  (`python -m saics.round9 more`) is the next best clips, for songs still under four places.
- **Experiment 05, detours** (2026-12-22): the owner's idea of jumping somewhere different for five seconds
  and back. Answered 2026-12-26: "onward" kept on 5 of 10 songs, the ordinary jump on 4, the two ways that go back on 2 and 1. Not in the app.
- **Jukebox includes** (2026-12-22): included songs come in any order, a new one each ride
  (`JukeboxAsks.seed`), share a stretch of slots that grows with them, and can be rerolled; Reroll all
  draws again when most slots kept their song (`tooAlike`). More randomness than `WOBBLE` 0.35 costs portals.
- **Strangers' music folders** (2026-12-22, emulator only): a phone without the PC's song map went
  silent at a song's end with Shuffle on (`UpNext.queueLeads`); songs read while a station plays now join
  it; the beat model no longer holds over 1 GB; songs over 20 minutes are skipped with the reason; 24 and
  32 bit files are read as what they are. Store bundles built before commit 940d0ac have the silence bug.
  Start the emulator with `-no-audio`: its music plays on the owner's PC.
- **A stranger's first run (2026-12-22)**, tried on an Android 17 emulator: permissions are asked once, on
  the Welcome screen, never at launch; an empty folder says so; titles and data stop growing at 1.3 times
  the phone's font size (`obi.tsx`), reading text doesn't; `scaleFor` (`src/scale.ts`) fits wide, low
  screens. A call pauses and resumes the music. The phone spells Hindi and Telugu lyrics in English
  letters itself (`src/romanise.ts`, a copy of the website's; the PC's own version wins).
  Before an upload: `python app/tools/bundle-check.py --private <email>`.
- **Phone without a PC (2026-12-22)**: a phone that has never had a headset may play from its speaker
  on a button press (`SpeakerRule.kt`). "Find lyrics online" (off by default) looks up lyrics
  for the song playing: `app/src/Lookups.tsx`, with `app/src/online.ts` a copy of
  `desktop/src/web/online.ts` (`app/tools/online.test.mjs` checks they're the same), kept by
  `OnlineFiles.kt` in the app's own storage. Lyrics from `.saics/` win.
  Covers are the pictures inside the files (`FileCovers.kt`), never iTunes: its terms allow them only to
  promote its store. The PC's own `covers.py` still uses iTunes and Deezer, for the owner only.
- **Parked: looser jumps for songs the phone reads itself** (local branch `phone-top-up`, 2026-12-22):
  `lite.top_up` in all three languages, tested. Of 160 songs, those with no jump went from 25% to 12%,
  but Gemini scored 36 added jumps 76 on average (19% under 60) against 89 (none) for 18 normal ones,
  and neither the finder's mark nor its threshold told the good from the bad. Round 9 doesn't settle it:
  its clips were the PC finder's, and only those Gemini scored 91 or more.
- **More jumps a song (2026-12-22)**: the owner usually heard one and wants at least 4 or 5. The jumps
  were there; the walk waited 60-120 s and never landed on anything heard in the last minute, which
  ruled out every jump back of less than a minute. Now `PACE` is 25-50 s and `HEARD_S` 30 s
  (`jumps.py`, `ForeverWalk.kt`, `foreverWalk.ts`: keep in step). Over 507 songs, those with four good
  places or more (337) went from 3 jumps to 6 before the ending (median). The jumps themselves didn't
  change, so past ratings hold. A song marked not loopable no longer gets jumps back, so it still ends.
  Open: 170 songs have fewer than four good places (61 have none); more would mean the looser pass
  (rated 4.35 against 5.00), so it needs a rating round first (hard rule 6).
- **Forever's runs (2026-12-20, changed 2026-12-25)**: used jumps come back only when the song has
  finished, never during it (owner). So in Forever a song plays its jumps, reaches its end (another
  version, or the top again) and starts over with all of them. Each of its first three runs has at
  least one jump if the song has a good one. `RunRules` in `jumps.py`, `RunRules.kt`, `runRules.ts`: keep the three in step.
  It also fixed stations on the phone never giving jumps back when a song repeated (run 2 had no jump
  in 294 of 449 songs).
- **Lyrics by ear (2026-12-20)**: `saics lyrics --listen` writes down songs without lyrics with Whisper
  large-v3 (`lyrics_heard.py`, transcripts in `.saics/heard/`, resumable). `lyrics_by_ear.py` then
  picks: an LRCLIB record or another version's lyrics whose words match what was heard, else the
  transcript itself (first line `[by:heard by SAICS]`, shown in both apps) when confidence is 0.86 or
  more, else blank. It never touches existing lyrics or overrides.

1. **Bug-proofing for the public release (2026-12-17):**
   - Jukebox includes: several songs sharing a range now all fit (the planner looks ahead).
     Mid-ride, an include with no room left plays as soon as it can.
   - `JukeboxFuzzTest`: 6,000 random libraries and requests per run (40,000 checked once)
     against the planner's rules (pins hold, includes land in range, no song twice, every
     slot hands off). It found four more bugs, all fixed.
   - Every spoken error also shows on screen (`src/ErrorLine.tsx`, tap to hide, 12 s).
   - Helmet screen: "Report a problem" shares the engine's recent log through Android's
     share sheet. Nothing leaves the phone unless the owner sends it.
   - Next ideas, not started: Maestro scripts on the phone, a release checklist (empty
     folder, permissions refused, BT drop, call mid-transition, killed app), closed beta
     and a staged rollout.

1. **Round 8 rated by the owner (all 272 of Gemini round 2's 5s):** 209 fives, 59 fours.
   - Jumps left where SAICS put them: 117 of 122 are 5s. Landings Gemini had nudged
     by 40-80 ms: about 60% are 5s. The 4s are a doubled beat (the beat the jump leaves and
     the beat it lands on are both heard). Gemini can't hear 40 ms, so don't nudge landings
     on its say-so. The player never used the nudges.
   - Gemini's 1-5 rating gave every round 8 clip a 5. Owner's call: score jumps 0-100 on the
     jump alone. `engine/saics/gemini_score.py` does that (10 s clips, a doubled beat named
     outright), first tested blind on round 8: `python -m saics.gemini_score run`, then
     `report` (eval/results/gemini_score/report.md).
2. **Jukebox: reroll, include, one more pass** (`Jukebox.kt`, `Engine.kt`, `PlaybackService.kt`, `plan.tsx`):
   - ↻ on a bridge (filler) row picks another song for that slot. The old one is kept out of
     that slot; the songs next to it may change too. "Undo rerolls" clears them all.
   - "Include a song": the song plays somewhere between two slots you type (0 means the
     first open slot); the planner picks where. It refuses when there is no room.
   - Previous in the Jukebox: one press = one more pass of this song, no seek. Two quick taps
     of |< on screen = from the top (the pass the first tap added is taken back). Helmet:
     Previous x1 = one more pass, x2 = Forever (unchanged), x3 = from the top (Shuffle elsewhere).
     Going back to the previous song by button is gone in the Jukebox.
   - Kotlin tests pass (157). Not yet checked on the phone.
3. **Jukebox plan screen** (`app/src/app/plan.tsx`, `app/src/slots.ts`):
   - When a song has several versions, you choose which version to pin.
   - You can tap a pinned song's slot number and type a new slot. If that slot is next to
     another pin or has already played, the song goes to the nearest slot that works.
   - Checked on the phone.
4. **Gemini round 2 for in-song jumps** (`engine/saics/gemini_adaptive.py`):
   - Gemini rates each jump. If it doesn't give a 5, the landing is nudged ±40 ms, then
     ±80 ms, and rated again.
   - Every jump Gemini rated 5 went into owner rating round 8 (272 clips, on the rating
     page). The owner is rating it now.
5. **Experiment A, a learned jump-point model** (`engine/saics/lab/learned_jumps.py`):
   - A self-supervised model that learns each song's bar-to-bar flow. It is lab only:
     nothing in the app, website or bundles uses it.
   - First results: AUC 0.71 against the owner's ratings (only 13 bans behind that), and
     no better than chance against Gemini's.
   - **Next step:** re-test it on the owner's round 8 ratings once they're done.
6. **Phone Speed:** Slowed, Sped up and Nightcore scale with each song's tempo, and only
   the names are shown, not the numbers. The website still uses fixed amounts; bringing
   it in line is open.
   Since 2026-12-27 seven more sounds follow them (`Sounds.kt`, listed in `Speed.ALL`): Slowed + reverb, Bass boost,
   8D, Lo-fi, Underwater (all matching `versions.py`, `SoundsTest`), Concert hall and Old radio. Every song has them
   as rings on the Versions record; on the helmet they are Next x3 (after 10 s on one: back to Normal). Each song's gain is
   measured before it plays (`SoundGain`, `Level`); a file already slowed, sped up or with the sound doesn't get it twice.
   The website doesn't have them yet. Changing the singer's voice was tried and dropped by the owner (2026-12-27): don't re-offer.

### Open threads

- Gemini 0-100 jump score FAILED its round 8 test (2026-12-15): AUC 0.53 for the owner's 5s over 4s,
  doubled beat "heard" on 97 of 207 owner 5s. Gemini can't hear 40 ms timing; don't switch
- Wire Gemini's jump flags (`<MusicFolder>/.saics/gemini_jump_flags.csv`) into the player.
- Website speed: BPM-scaled amounts, names only (`desktop/src/core/speed.ts`, `player.ts`,
  `ui/names.ts`, `App.tsx`).
- Jukebox: pinned rows cut their title short because of the ‹ › × buttons (not looked at since the new look). A song with
  no way in or out can't be pinned; both apps say so, and the pin can be taken off.
- PC app: Vinyl (port `Vinyl.kt` to an AudioWorklet), Ride mode, the Versions rings.
- Lyrics:
  - LRCLIB lyrics that run early or late are moved by ear (`lyrics_by_ear.fix_timing`, owner's yes
    2026-12-20): times only, originals kept in `.saics/lyrics-before-timing/`. Different edits, where
    the lines don't agree on one shift, get a better-fitting record or are placed line by line
    (`fix_edits`); lines the edit leaves out go.
  - Telugu: Whisper misspells the vowels, so records are matched by consonants (`lyrics_by_ear.tokens`,
    `_follow`, which also follows cuts). LRCLIB has most Telugu songs, but the search often misses them
    because of messy file names and spellings ("Seheri" is "Sehari" there): search by hand.
  - Many versions fail to retime.
  - "The Brave English Ver." gets Japanese lyrics.
- Public release plan: `docs/superpowers/specs/2026-12-07-public-release-design.md`.

## What a cloud session can and can't do

The cloud machine has the code, but none of the owner's hardware or private files:

| Needs the owner's PC | Fine in the cloud |
|---|---|
| The music library and its `.saics/` bundles (not in git) | Reading and changing code |
| The phone (adb), Android release builds, installing | App typecheck: `cd app && npx tsc --noEmit` |
| Gemini via `agy` (signed in on the PC only) | Slot tests: `cd app && node --test tools/slots.test.mjs` |
| The rating page with audio (`eval/` clips aren't in git) | Website tests: `cd desktop && npm ci && npm test` |
| The GPU, and training on the songs | Engine tests: `cd engine && pip install -e ".[dev]" && pytest -q` (tests that need the library skip themselves) |

So a cloud session should write code and tests, push its own branch, and leave anything that
needs the phone, the music or Gemini as a short note for the owner to run on the PC.

## Project rules (from the owner's `CLAUDE.md`)

1. **Helmet buttons first.** Every riding feature must work with play/pause, next and
   previous alone, from a Bluetooth helmet intercom with the screen off, and must give audio
   feedback. The mapping lives in `MediaSession.Callback.onMediaButtonEvent`.
2. **Never lose the buttons in the background:** a foreground `mediaPlayback` service and
   audio focus. Pause on Bluetooth disconnect, and never fall back to the phone speaker.
   Once any headset has been used, that is: on a phone that has never had one connected, buttons may start the speaker (`SpeakerRule`, owner 2026-12-22).
3. **Never delete or modify the user's audio files.** Triage only moves files to
   `_set_aside/` (reversible with `--undo`), and analysis writes only inside `.saics/`.
4. **The version chains' sound is frozen:** `versions.py` must pass its golden tests
   unchanged, and Kotlin ports match its parameters exactly.
5. **Never assume 4/4:** meter comes from the detected downbeats, and jumps and cuts land on
   downbeats only.
6. **The analysis bundle schema is a contract:** any change bumps `schema`
   (`saics.analysis/N`) and updates the pydantic model and the app type together. The app
   falls back to plain playback when a bundle is missing or old.
7. **The Android audio render thread is real-time:** no allocations, locks, logging or JNI
   calls in the render loop.
8. **Loudness:** everything is normalised to -14 LUFS, and switches stay within 1–2 LU.
9. **Design:** the phone is Unwound (night `#050403`, ember `#FF6A4A` for lit words); the website and PC app are Obi Night: night `#0E0C0A`, vinyl `#16130F`, paper `#EEE5D3`, vermilion
   `#E8452A`, Shippori Mincho, Archivo Narrow, IBM Plex Mono. Records are cropped by the
   screen edges, with no cards, boxes or dividers. Tokens: `app/src/theme/tokens.ts`.
10. **Tests with the code.** For DSP, use synthetic signals with known answers.

## Rules the owner has set

- **Never push, merge, deploy or release without the owner's explicit go-ahead.** In a cloud
  session, push only your own work branch, and only after they say so.
- **No AI attribution:** no `Co-Authored-By: Claude` and no "Generated with" lines in
  commits or pull requests. The owner wants sole credit.
- **No personal details in committed files:** no names, emails, home folder paths, library
  listings or keys. The music folder path comes from `SAICS_MUSIC` in `.env.local`, which
  isn't committed.
- **Never commit** audio, analysis bundles, eval clips, caches or build output, and never
  paste song lyrics.
- **Licences:** MIT, BSD, Apache or LGPL only.
- **Gemini features stay locked for public users:** they work only with the user's own
  Google account or key, never the owner's.
- **Rule 6 of `CLAUDE.md`:** no change to jump finding or transitions merges without an
  evaluation.
- **Explain things in plain words.** The owner tests on the phone, often while away from the PC.

## Where to look

| What | Where |
|---|---|
| Phases, defects, bundle schema | `PLAN.md` |
| Designs for recent features | `docs/superpowers/specs/` |
| Phone screens | `app/src/app/*.tsx`, `app/src/screens/` |
| Phone playback engine (Kotlin) | `app/modules/saics-player/android/src/main/java/com/saics/player/` |
| Analysis engine | `engine/saics/` (tests in `engine/tests/`) |
| Website and PC app | `desktop/src/` |
| Rating page server | `server/` (`eval_routes.py`) |

## Keeping this file current

When a session finishes something, update "Done recently" and "Open threads" here in the same
commit, so the next session, in the cloud or on the PC, starts from the truth.
