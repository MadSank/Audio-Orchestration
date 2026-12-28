# SAICS on the Play Store (R5, 2026-12-08)

Everything here is ready except the steps only the owner can take: the Play Console account, the upload key, the screenshots and video, and the forms. Nothing has been uploaded.

## What changed in the app for anyone

- **First run** (`src/screens/Welcome.tsx`): before asking for anything, the app says what it does and what each permission is for. Permissions are asked only when the owner taps "Choose music folder", and the app works if they're refused. The folder picker needs no permission; the music permission only adds songs from Download.
- **Privacy** (`src/app/privacy.tsx`): the policy inside the app, reachable from the first screen and the helmet screen. The website's `privacy.html` covers the browser version and the phone app (since 2026-12-23); `play-check` fails if it stops doing so.
- **Permissions**: the overlay permission (`SYSTEM_ALERT_WINDOW`, added by React Native for development) and `WRITE_EXTERNAL_STORAGE` are blocked in `app.json`. Backup is off (`allowBackup: false`), so nothing from the app goes to Google's backup.
- **Signing** (`plugins/withReleaseSigning.js`): a release build is signed with the upload key named in Gradle properties outside the repo, otherwise with the debug key.
- **Check**: `node tools/play-check.mjs` from `app/`. It is our own list, written from the Play policies that the compliance repo's guard also covers. It reports 0 FAIL and 2 WARN (below).

The phone already analysed songs itself (Lite, from earlier work), so a stranger with no PC gets Forever loops. Since 28 December it also finds matched crossings (portals) between the songs it read; about a third of the owner's songs get one that way (173 of 507). Other songs follow each other by a cut on a bar line, close in tempo.

## The owner's steps, in order

1. **Play Console account**: a one-off USD 25 registration, in your name. Choose a personal or organisation account. A new personal account must run a **closed test with at least 12 testers for 14 days** before it can publish.
2. **Register the package name** `com.saics.app` for developer verification. Change it first if you'd like another, because it can't change after the first upload.
3. **Make the upload key** (once, and keep it safe and backed up outside the repo):
   ```powershell
   keytool -genkeypair -v -keystore $env:USERPROFILE\keys\saics-upload.jks -alias saics-upload -keyalg RSA -keysize 2048 -validity 10000
   ```
   Then add these lines to `%USERPROFILE%\.gradle\gradle.properties`, never to the repo:
   ```
   SAICS_UPLOAD_STORE_FILE=C:/Users/<you>/keys/saics-upload.jks
   SAICS_UPLOAD_STORE_PASSWORD=...
   SAICS_UPLOAD_KEY_ALIAS=saics-upload
   SAICS_UPLOAD_KEY_PASSWORD=...
   ```
   Use Play App Signing (the default): Google keeps the app signing key, and yours is only the upload key.
4. **Build the bundle**:
   ```powershell
   cd C:\saics\app; npx expo prebuild --platform android --no-install; cd android; .\gradlew.bat :app:bundleRelease
   ```
   The bundle is `app/android/app/build/outputs/bundle/release/app-release.aab`. Raise `versionCode` in `app.json` for every upload.
5. **Run the checks** from `C:\saics\app`: `node tools/play-check.mjs`, then `python tools/bundle-check.py --private <your email>`, which looks inside the finished bundle (nothing it searches for is printed or sent). It also says if the bundle was signed with the debug key, which means the four lines from step 3 weren't found; the bundle there now is one of those. If you want the compliance repo's own guard too, run it yourself in Git Bash on `app/`. I read its checks but didn't run it, because it is someone else's script.
6. **Fill in the Play Console forms** with the answers below, upload the bundle to the closed test, and invite the testers (the message, what to try and the questions Google asks afterwards are in `TESTERS.md`).

## Store listing (draft)

- **Name**: SAICS
- **Short description** (up to 80 characters): Your own songs, looped for as long as you like, analysed on your phone
- **Full description**:
  > SAICS plays the music already on your phone in a new way. It listens to each song once, on the phone, finds its beats and bars, and then:
  >
  > • Forever: a song keeps playing, jumping between bars that sound the same, so it never has to end.
  > • Stations: your library as one long ride. Where two songs share the same chords and tempo, one flows into the other on the beat; otherwise the next one comes in on a bar line, without a gap.
  > • Versions: vinyl, slowed with reverb, nightcore and more, switched live.
  > • Helmet and headset buttons: play, next and previous do everything with the screen off, single, double or triple press, with spoken confirmations.
  >
  > Your songs are never uploaded or changed. No account, no ads, no tracking. If you switch on "Find lyrics online", only a song's title and artist are sent, to find its lyrics.
  - Changed 2026-12-28: the draft said songs flow into each other "in key and in time, like a DJ set", which promised more than a phone without the PC does. It now says what happens when two songs match, true since the phone finds its own portals (rated 4.57 of 5 by the owner, round 12).
- **Category**: Music & Audio. **Contact email**: the owner's, entered in Play Console (not in the repo).
- **Privacy policy URL**: https://madsank.github.io/Audio-Orchestration/app/privacy.html (live since 2026-12-23, covers the phone app).
- **Icon and feature graphic**: `store/icon-512.png` and `store/feature-1024x500.png`, both in Google's sizes; `store/make_art.py` draws them. Alt text for the graphic: "A red record unwinding into glowing strands, and the words: Your songs, without an end".
- **Screenshots**: phone 9:16, at least 2: Stations, Now Playing with the record, the helmet map and Ride. `store/shot-1` to `shot-5` (Now Playing, Stations, The crate, the button map, Versions; 1080 x 1920), retaken 2026-12-27 in the new look on the emulator with made-up songs (`store/make_demo_songs.py`), so no real artist or anyone's library shows.

## Data safety answers

- **Does the app collect or share user data?** Yes, one optional thing: "App activity: other actions", the title and artist of songs played, sent to LRCLIB to find lyrics. Purpose: app functionality. Optional (off until the user switches on "Find lyrics online"), not linked to the user, not used for tracking. With the switch off, the app makes no network calls. (Before 2026-12-22 the answer was No.)
- **Is data encrypted in transit?** Yes: HTTPS only.
- **Can users ask for data deletion?** No account and no server of ours. Uninstalling removes everything on the phone.

## Foreground service declaration

- **Type**: Media playback (`mediaPlayback`), for `com.saics.player.PlaybackService`.
- **Why**: "Plays the user's music with the screen off and keeps the headset or helmet media buttons working; the user starts and stops it."
- **Video**: record the phone starting a station, locking the screen, and the buttons on a Bluetooth headset skipping and pausing. Upload it to YouTube as unlisted and give the link.

## Content rating (IARC)

Answer the questionnaire as a music player. There is no user content, no chat, no purchases and no location. The lyrics shown are the user's own songs' lyrics.

## The two decisions (settled 2026-12-08)

1. **Battery: Spotify's way.** `REQUEST_IGNORE_BATTERY_OPTIMIZATIONS` is gone, so there's nothing to justify in the Permissions declaration. When SAICS isn't exempt, the helmet screen says "Playback stops with the screen off? Set SAICS's battery use to Unrestricted." Its "Battery settings" button opens SAICS's own page in Android's settings. `play-check` now fails if the permission comes back.
2. **Portrait stays.** On phones the lock holds. On tablets and foldables, Android 16 and later ignore it for apps targeting SDK 36, so the app may still turn there. Checked at 1280 x 800 both ways up on 2026-12-22: layouts go by the screen's height when it is wide (`src/scale.ts`). Foldable screenshots are due by April 2027. `play-check` keeps this as a warning.

## Newest bundle

Built 2026-12-28, 07:42, from `v6`: 113 MB, the new look and icon, debug signature. Build it again after making the upload key. `play-check` the same day: 0 FAIL, 1 WARN (portrait).

## Checked 2026-12-22

- **The bundle builds**: 113 MB, for arm64-v8a, armeabi-v7a, x86 and x86_64. It is signed with the debug key until the upload key exists. `play-check` reports 0 FAIL and 1 WARN (portrait). Rebuilt in the evening with the first-run and large-screen fixes; the same code was checked on an Android 17 emulator. The bundle itself has not been installed from Play.
- **The build PC's folders are out of the bundle** (2026-12-22): `plugins/withShortCxxPath.js` replaces them with `~`, and `tools/bundle-check.py` fails if they come back.
- **Build with `-Pkotlin.incremental=false`**: with the cache, Gradle once failed on code that compiles.
- **Built again 2026-12-23, 20:57**, with everything up to commit bfe7def: bundle 113 MB, `play-check` 0 FAIL and 1 WARN (portrait), `bundle-check` 0 problems.
- **Target SDK 36**, as Play requires of new apps.
- **16 KB pages**: every arm64 native library is aligned to at least 16 KB.
- **Network calls**: only the lyrics look-up (LRCLIB), and only with "Find lyrics online" on (off by default; with it off, nothing was looked up on the test phone). "Report a problem" only opens Android's share sheet.
- **Google Drive** backing up `C:\saics` makes Gradle fail (read-only folders, locked files). Run `tools/unlock-build.ps1` just before a build (it also covers the libraries in `node_modules`); if that isn't enough, quit Drive while building.
- **A stranger's first run, on Android 16 and 17 emulators** (fresh install, six songs, no PC): the first screen, the permissions, the folder picker, the phone reading the songs (about 10 s each), stations, and the headset buttons with the screen off (sent with `adb shell cmd media_session dispatch`) all work. It found three things, now fixed: the app crashed when opened within seconds of being installed (Android 17 refused the audio output for a moment), the library kept saying "Not read yet" until a restart, and a song read on the phone showed no tempo.
- `adb shell input keyevent` does nothing with the screen off on an emulator; use `cmd media_session dispatch`. On a phone that has never had a headset connected, Play from a button uses the speaker; once one has been connected, it stays paused without one, on purpose, and says so.
