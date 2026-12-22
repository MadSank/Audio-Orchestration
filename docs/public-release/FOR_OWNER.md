# For the owner (overnight, 2026-12-22)

Things only you can do or decide. Newest at the bottom. Nothing has been pushed.

## Decisions

1. **Push the Telugu and two-language lyrics code?** Two commits are local only: `1f2fff6` (Telugu matched by consonants) and `0362991` (songs in English and another language heard in both). You said to push when you're sure they work. Play Seheri and Stranger Than Heaven on the phone, and say "push" when they're right.
2. **Lyrics and covers on the phone for strangers.** Decided 2026-12-22 (go), and built as a switch that is off until the user turns it on: "Lyrics and covers online" on the first screen, "Find them online" on the Helmet screen. It sends only the title and artist of the songs played, to LRCLIB and iTunes. Covers show in the notification and on the lock screen. Two things follow:
   - The store form can't say "no data collected" any more. The new answers are in `PLAY_STORE.md`, and the app's privacy page says the same.
   - Lyrics and cover art belong to their publishers, and I haven't checked the terms of LRCLIB or Apple's search for a published app. Read them before you submit, or leave the switch out of version 1.

3. **Play without headphones, for strangers.** Decided 2026-12-22 (go): on a phone that has never had a headset connected, buttons may use the speaker. From the first headset on, your rule holds as before. Your own phone counts as having had one.

4. **More jumps in songs the phone reads itself.** Tried on 2026-12-22 and not included. It would have cut songs with no jumps from 25% to 12%, but Gemini scored the added jumps 76 out of 100 on average, against 89 for the normal ones, and 19% of them were under 60. The code is on the local branch `phone-top-up`. Your round 9 ratings will show whether looser jumps are good enough for you.

## Things to do

1. **Google Drive is backing up `C:\saics`, build folders included.** It made the store bundle fail until you paused it. In Drive's settings, stop it backing up `app\android`, `app\node_modules` and `desktop\node_modules` (or the whole project, if GitHub is backup enough). The `.tmp.driveupload` folder in the project is Drive's; I haven't touched it.
2. **Line up 12 testers** with Android phones for the 14-day closed test that Google requires of new personal accounts.
3. The Play Console steps are in `PLAY_STORE.md` ("The owner's steps"). The bundle builds: `app\android\app\build\outputs\bundle\release\app-release.aab`, signed with the debug key until you make the upload key.
