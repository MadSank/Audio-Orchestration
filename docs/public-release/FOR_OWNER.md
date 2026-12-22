# For the owner (overnight, 2026-12-22)

Things only you can do or decide. Newest at the bottom. Nothing has been pushed.

## Decisions

1. **Push the Telugu and two-language lyrics code?** Two commits are local only: `1f2fff6` (Telugu matched by consonants) and `0362991` (songs in English and another language heard in both). You said to push when you're sure they work. Play Seheri and Stranger Than Heaven on the phone, and say "push" when they're right.
2. **Lyrics and covers on the phone for strangers.** Settled 2026-12-22, after reading the terms:
   - **Lyrics: LRCLIB, off until switched on** ("Find lyrics online"). It sends only the title and artist, and says it is SAICS with the GitHub link, as LRCLIB requires. LRCLIB's terms (lrclib.net/terms) leave the right to show lyrics to the app, so that risk is yours.
   - **Covers: the picture inside the music file.** Nothing is looked up. Apple's terms allow iTunes covers only to promote its store, beside its badge, so the iTunes look-up is gone from the phone and the website's code. **The live website still has it until you OK a push.**
   - The store form still can't say "no data collected" because of the lyrics. The answers are in `PLAY_STORE.md`.

3. **Play without headphones, for strangers.** Decided 2026-12-22 (go): on a phone that has never had a headset connected, buttons may use the speaker. From the first headset on, your rule holds as before. Your own phone counts as having had one.

4. **More jumps in songs the phone reads itself.** Tried on 2026-12-22 and not included. It would have cut songs with no jumps from 25% to 12%, but Gemini scored the added jumps 76 out of 100 on average, against 89 for the normal ones, and 19% of them were under 60. The code is on the local branch `phone-top-up`. Your round 9 ratings will show whether looser jumps are good enough for you.

## Things to do

1. **Google Drive is backing up `C:\saics`, build folders included.** It made the store bundle fail until you paused it. In Drive's settings, stop it backing up `app\android`, `app\node_modules` and `desktop\node_modules` (or the whole project, if GitHub is backup enough). The `.tmp.driveupload` folder in the project is Drive's; I haven't touched it.
2. **Line up 12 testers** with Android phones for the 14-day closed test that Google requires of new personal accounts.
3. The Play Console steps are in `PLAY_STORE.md` ("The owner's steps"). The bundle builds: `app\android\app\build\outputs\bundle\release\app-release.aab`, signed with the debug key until you make the upload key.
