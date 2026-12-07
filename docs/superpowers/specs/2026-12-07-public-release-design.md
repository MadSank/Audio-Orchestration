# SAICS for everyone: public website + Play Store app

Written 2026-12-07, before an overnight `/loop` run while the owner sleeps.

## Intent

Today SAICS works only on the owner's setup. Analysis runs once per song on the PC (Python, PyTorch, ffmpeg, fpcalc). Lyrics extras and the jump judge use Gemini through the owner's `agy`. The website reads the dev music folder.

The goal is that **any person** can open the website, or install the Android app from the Play Store, pick their own music, and use every feature without installing anything or having an account.

## Owner's decisions (2026-12-07)

1. **Nothing leaves this PC.** Commit locally on `v6` only. No push, no merge to `main`, no GitHub Pages deploy, no releases, no uploads. The morning report lists the commits that are ready.
2. **Play Store.** Make the Android app store-ready and check it against https://github.com/mjmirza/app-store-compliance. The owner pays the fee, creates the account, makes the upload key and uploads. Never create accounts or enter credentials.
3. **Gemini features are locked** for public users. A user unlocks lyric translation, romanisation by Gemini, the jump judge and any other Gemini feature only by linking **their own** Google account or pasting **their own** Gemini API key. The key is stored only on their device. The owner's key or `agy` is never used for anyone else. Without a key, the free rule-based fallbacks that already exist stay on (synced lyrics from lrclib, rule-based romanisation).
4. **New features.** Run the startup scout method from `D:\startup` on music listeners and motorbike riders. Its parts are `PIPELINE.md`, `_scout/SCOUT_BRIEF.md`, a problem bank, last-30-days signals and the gate. Write a card for every idea in `docs/features/`, and build only the top one or two, behind a toggle, with tests.

5. **GPU.** The PC's RTX 4070 Laptop GPU (8 GB) may be used for anything heavy: reference analysis, evaluation and model export. Shipped features must still run on the user's own device.
6. **No personal details leak.** Nothing that ships or is committed for the public may carry the owner's name, email, home paths, music library listings, song names from their library, device details or keys. The website and the app must send no personal data anywhere except the existing title-and-artist lookups.
7. **Licence: all rights reserved.** Add a proprietary notice and remove the stray Expo MIT template from `app/LICENSE`. People may view the code but not copy, modify or reuse it. Credit third-party libraries under their own licences. This protects the code, not the idea; only a patent protects an idea.

## Standing constraints

- Nothing paid; licences must be MIT, BSD, Apache or LGPL (no AGPL or GPL, so no essentia.js).
- Never modify users' audio.
- Never commit audio, bundles or caches.
- No AI attribution lines in commits.
- Never paste lyrics in chat or commit them.
- Only title and artist go to lrclib, iTunes and Deezer.
- The Hard rules in `CLAUDE.md` still hold: helmet buttons, background service, loudness, and the real-time render thread.

## Approach

**Analysis moves onto the user's device.** One TypeScript analysis package runs in a Web Worker on the website and in the app. It needs no install and no upload, and it is free. Where it needs a model, it uses ONNX Runtime Web (MIT) with an MIT- or Apache-licensed model, after checking the licence of the model's weights. Otherwise it uses classic DSP: onsets, tempo, dynamic-programming beats, downbeats from bar-level novelty, chroma for key, and self-similarity for jumps. It writes the same `saics.analysis` bundle the app already reads, kept in IndexedDB on the web and in app storage on Android.

Its quality is measured against the Python engine's bundles on the owner's library (beat F-measure, jump seam metrics). The Python engine stays as the reference and the high-quality path.

I rejected two alternatives:
- A free cloud server: it uploads users' songs, depends on free-tier limits, and the owner said nothing leaves the PC.
- Keeping PC-only analysis: that breaks "no prerequisites".

## Work, in order (the ledger)

Tick an item when it lands. One loop iteration takes the next unticked item.

- [x] **R0 Survey.** (2026-12-07: see `docs/public-release/FEATURES.md`. The phone already analyses on the device with `Lite.kt`; the web ports `lite.py`.)
  - Read the compliance repo and note every rule that applies.
  - List every feature, its prerequisite today and its public-user path, in `docs/public-release/FEATURES.md`.
- [x] **R0b Licence and privacy scrub.** (2026-12-07: see `docs/public-release/PRIVACY.md`; the history and song-name questions are left for the owner.)
  - Write the proprietary `LICENSE` at the root and in `app/`, with a third-party notices file.
  - Scan the working tree for personal details: name, email, home paths, music paths, library CSVs and reports, song names in tests or fixtures.
  - Move personal content out of tracked files, or into git-ignored files.
  - Report what is already in old git history. Rewriting history is the owner's call; don't do it.
- [x] **R1 On-device analysis, core.** (2026-12-08: `desktop/src/analysis/`, a TS port of Lite.kt that passes all of `lite.json`, with onnxruntime-web in a Web Worker and the runtime served locally. On one real song against the PC bundle: beat F 0.996, the same 138 bars, LUFS within 0.16 LU, 2 jumps against the PC's 6. 21.6 s in the browser.) (Port `engine/saics/lite.py` to TS with onnxruntime-web and the same `beat_small.onnx`; check it against Lite's golden values in `engine/tests/golden/lite.json`.)
  - Write a TS package `analysis/` with beats, downbeats, tempo, key, loudness and sections, tested on synthetic click tracks and sweeps.
- [x] **R2 On-device analysis, jumps and mix cues.** (2026-12-08: `desktop/src/analysis/portals.ts` ports the portal graph and Jukebox index and passes `portals_web.json`. Over 20 songs against the PC (`docs/public-release/WEB_ANALYSIS.md`): beat F 0.958, bar F 0.857, tempo off by 2.6 % on average, key the same on 12 of 20 and compatible on 16, loudness within 0.14 LU, 114 jumps against the PC's 129 (48 at the same place), 7 s per song. Weak spots: one tempo halved (no jumps for that song), weaker bars on two songs.)
  - Add jump candidates and portal cues in the TS package.
  - Write a comparison report against the Python bundles for 20 songs.
- [x] **R3 Website for anyone.** (2026-12-08: `desktop/src/web/`. A folder without the PC's `.saics` is analysed in the browser in the background, one song at a time, with the song playing done first. The results stay in IndexedDB and are served to the app as if they were `.saics`, so portals, the Jukebox, covers and lyrics all work the same way; songs play plainly until they're ready. Covers (iTunes) and lyrics (LRCLIB) use the PC's strict matching and send only the title and artist; there's a switch on the first screen. Firefox and Safari pick the folder with a file input instead. `public/privacy.html`. `npm run build` now runs `tools/check-dist.mjs`, which fails on the dev music endpoint, home paths, emails, keys or any host the privacy page doesn't name. Checked in the preview: 6 songs analysed, and lyrics found for a real song. Limits: no Deezer fallback for covers, because Deezer doesn't allow browser calls; portals are rebuilt on the main thread every 12 songs, which may stall a very large library briefly; Firefox and Safari pick the folder again on each visit; in a hidden tab the browser slows it to about 40 s a song.)
  - First run: pick a music folder, using the File System Access API, with a file-picker fallback for other browsers.
  - Analysis runs in the background with progress, and the app plays plainly until a song's analysis is ready.
  - Covers and lyrics are fetched from the browser.
  - Add a privacy page.
  - The build serves from the static `dist/`.
- [x] **R4 Gemini lock.** (2026-12-08: `desktop/src/web/gemini.ts` and `romanise.ts`, `ui/Gemini.tsx`. There is a "Gemini" button next to "?". The visitor's key is checked with one call that sends no lyrics, kept only in localStorage, sent only to generativelanguage.googleapis.com in a header, and "Forget my key" removes it and the consent. Under the lyrics of a Hindi, Telugu or Japanese song, the visitor sees "English lyrics: add your Gemini key" (locked), or "English lyrics with Gemini". The first use asks for consent, naming the song and the data. Gemini writes the romanised and English forms with the PC's prompt (two tries), and they are stored with the song. Hindi and Telugu get romanised lyrics by the PC's spelling rules for everyone, without a key; they match `romanise_web.json`. Japanese romanisation needs Gemini. "Sign in with Google" is shown, disabled, until the owner makes an OAuth client. The build check now finds service hosts anywhere in the code. Checked in the browser: a made-up key is refused by Google with a plain message and isn't saved. Not done: the Gemini jump judge on the device; translation for folders the PC analysed, which bring their own forms; checking the lock state against a real Hindi song in the preview.)
  - Add a settings panel: "Use your own Gemini key" (stored locally, tested with one call) and "Sign in with Google" (needs the owner's OAuth client id; stubbed until then).
  - Features without a key show a locked state, not an error.
- [x] **R5 Android for anyone.** (2026-12-08: the phone already analysed songs itself (Lite). New: a first-run screen (`app/src/screens/Welcome.tsx`) that explains each permission before asking, and the app works if they are refused; a privacy screen in the app; the overlay and write-storage permissions blocked; backup off; release signing from the owner's Gradle properties (`plugins/withReleaseSigning.js`); and `app/tools/play-check.mjs`, our own Play check (0 FAIL, 2 WARN: the battery-optimisation permission and the portrait lock, left to the owner). The listing text, Data safety answers, foreground-service declaration and the owner's steps are in `docs/public-release/PLAY_STORE.md`. The compliance repo's checks were read and covered; its script was not run, because it is third-party code (the owner can run it). Not done: the Gradle release build and manifest merge, blocked here by build folders the sandbox can't delete (the old lock); covers, lyrics and rule-based romanisation on the phone; a test on API 37.)
  - Run the same analysis on the phone.
  - Ask for music with `READ_MEDIA_AUDIO` / the folder picker.
  - Play Store readiness: target SDK, foreground service type declaration, permissions rationale, data-safety answers, privacy policy, store listing text, and an `aab` build config with a placeholder for the owner's upload key.
  - Check it against the compliance repo.
- [x] **R6 Scout new features.** (2026-12-08: `docs/features/`. Five ideas went through the scout's gate. The two to build are one engine, a planner that finds a run of bars and jumps adding up to a target length and ending on the song's real ending: 1 **Fit to length** (make one of your songs exactly N seconds and save it as a WAV; Adobe and Filmora ship this, and Audjust offers it but needs an upload) and 2 **End on time** (Forever reaches the real ending at a chosen time instead of fading). Parked: run to the beat (a crowded field, and it would hit the halved-tempo weakness) and saving a station mix (after 1). Killed: a practice loop (Moises owns it).)
  - Run the scout method and write cards in `docs/features/`, ranked.
- [x] **R7 Build the top 1–2 features** behind a toggle, with tests. (2026-12-08, website only: `core/fit.ts` (the planner), `core/endOnTime.ts`, `web/export.ts` (crossfaded render, 16-bit WAV, no clipping), `ui/Length.tsx`, `Player.endOnTime` and `fitSource`. The toggle is "New: song length" in the "?" panel, off by default; it adds a "Length" button. **Fit to length** plans the song playing to a typed length, first within 2 %, then 5 %, and may start at a later section to shorten (as an editor cuts an intro); "Save as WAV" renders it in the browser. **End on time** (5, 10, 20, 30 min) steers from the next downbeat to the real ending within 3 %, shows when, then pauses; a seek, Previous or another song lets go of it. On 200 of the owner's analysed songs, targets of 60 %, 150 % and 300 % of the length were reached by 56 %, 76 % and 84 % of songs within 2 %, and by about 85 % of songs within 5 % (most of the rest have no jump points). Before the intro cut, shortening reached only 9 % within 2 %. Checked in the browser with the sound muted: a 4:32 song planned to 3:00 gave 2:58.5 with one jump, the WAV came out 178.5 s and stereo, and End on time, set for 5 minutes, jumped back once, reached the song's real ending 6 s after the 5 minutes and paused, with no repeat and no next song. Not done: the phone, a helmet gesture for End on time, and hearing the seams in the exports.)
- [x] **R8 Final review** by a fresh reviewer. (2026-12-08: no Critical findings; the 8 Important ones are fixed (see `docs/public-release/MORNING.md`, which also lists the deferred minors). 155 desktop tests pass; the build check passes.) Fix what is Critical or Important, then write the morning report `docs/public-release/MORNING.md`: what works, what is left, the commits to push, and what the owner must do (Play Console, upload key, OAuth client).

### Round 2 (owner, 2026-12-08 night: "keep trying out ideas from the research, find bugs in the app, don't stop until I wake")

Bug hunts use the method of `elementalsouls/Claude-BugHunter`, read and not run (third-party scripts; its installer edits the shell profile). The method, adapted to our own code: map trust boundaries and data flows first; one bug class at a time; a bug counts only when reproduced (a failing test, or a browser or `adb` run), with its impact stated; any "no" from the gate kills it (can it really happen, does a user lose something, is it ours, is it new). Each finding gets a failing test first, then the fix. Only the local dev server, the emulator and our own code; never another site.

- [x] **R9 The review's deferred minors.** (2026-12-08: fixed, test-first where it can run outside a browser: a Gemini 400 no longer blames the key unless it's about the key, and a lyrics error has "Try again"; exports that start mid-song fade in over 8 ms; a song that fails twice in one visit is tried again next visit (given up on at the third), and a failed playing song waits its turn; End on time survives a mix move already on its way and switching Forever (type-checked only: needs Web Audio); the build check catches any email address and words listed in `CHECK_DIST_DENY` on the owner's PC; the signing plugin stops the build if Expo's template changes (checked against the real template), and play-check looks for the release signing line itself; feature card 2 matches the app. Left: planning runs on the main thread (up to about 2 s at 15 min); the shared github.io origin, for the owner.)
- [x] **R10 Bug hunt: the website's trust boundaries.** (2026-12-08: 6 bugs, each reproduced by a failing test first, one also in the browser. (1) A malformed LRCLIB or iTunes reply (a null record, a number for a title) threw, and the throw stopped the whole background queue: now treated as no match, and a lookup that throws counts as failed and is retried next visit. (2) A cover URL from iTunes was fetched from any host it named: now only https Apple image servers (`*.mzstatic.com`), as the privacy page promises. (3) A broken `saics.liked` in the browser's storage left a blank page on every visit (reproduced in the browser): now read safely (`audio/saved.ts`). (4) A broken or odd `.saics/library.json` in a PC folder stopped the folder opening: it now plays plainly. (5) A bundle whose downbeats point past its beats, run backwards, or hold non-numbers gave NaN bar times, which Web Audio throws on: it is now read as no analysis (plain playback), and jumps and sections outside the song are dropped; all 502 of the owner's bundles still parse with every jump kept. Checked and fine: the dev server's `/__music` refuses paths outside the folder; Gemini replies are checked line by line, and a bad one is retried then reported; lyrics, titles and file names are shown as text, never HTML; the saved Jukebox and play counts were already read safely. Not a bug by the gate: two folders with the same name share one browser store, but they'd need the same files at the same sizes to mix.)
- [ ] **R11 Bug hunt: the website's flows.** Run every flow in the browser with the sound muted: first run, both pickers, analysis progress, stations, Forever, Jukebox, versions, lyrics, Gemini lock, Length tools, the keys. Fix what breaks.
- [ ] **R12 Bug hunt: the Android app.** Read the app code (the TS screens, the Kotlin module, the manifest and plugins) with the same method, run what tests can run here, and use the emulator if it starts. Fix what is safe without a Gradle build, and list the rest.
- [ ] **R13 Experiments.** Make `experiments/` (one folder per idea, with a README: the idea, the result, keep or drop). Try the parked ideas first: save a station mix as one file, then a seam-quality score for Fit to length exports. Then scout new ideas from the research and try the best. Nothing in `experiments/` changes the app until the owner says so.

## Left to the builder

- Exact DSP algorithms.
- The on-device model choice, after a licence check.
- UI details, which follow the existing daylight room design.
