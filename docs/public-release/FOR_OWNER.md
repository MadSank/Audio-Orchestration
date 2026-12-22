# For the owner (overnight, 2026-12-22)

Things only you can do or decide. Newest at the bottom. Nothing has been pushed.

## Decisions

1. **Push the Telugu and two-language lyrics code?** Two commits are local only: `1f2fff6` (Telugu matched by consonants) and `0362991` (songs in English and another language heard in both). You said to push when you're sure they work. Play Seheri and Stranger Than Heaven on the phone, and say "push" when they're right.
2. **Lyrics and covers on the phone for strangers.** Today a phone without your PC shows none. My suggestion for version 1: leave it out, so the store form can say "no data collected". Say if you want them.

3. **Play without headphones, for strangers.** Decided 2026-12-22 (go): on a phone that has never had a headset connected, buttons may use the speaker. From the first headset on, your rule holds as before. Your own phone counts as having had one.

## Things to do

1. **Google Drive is backing up `C:\saics`, build folders included.** It made the store bundle fail until you paused it. In Drive's settings, stop it backing up `app\android`, `app\node_modules` and `desktop\node_modules` (or the whole project, if GitHub is backup enough). The `.tmp.driveupload` folder in the project is Drive's; I haven't touched it.
2. **Line up 12 testers** with Android phones for the 14-day closed test that Google requires of new personal accounts.
3. The Play Console steps are in `PLAY_STORE.md` ("The owner's steps"). The bundle builds: `app\android\app\build\outputs\bundle\release\app-release.aab`, signed with the debug key until you make the upload key.
