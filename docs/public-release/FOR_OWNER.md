# For the owner (overnight, 2026-12-22)

Things only you can do or decide. Newest at the bottom. Nothing has been pushed.

## Decisions

1. **Push the Telugu and two-language lyrics code?** Two commits are local only: `1f2fff6` (Telugu matched by consonants) and `0362991` (songs in English and another language heard in both). You said to push when you're sure they work. Play Seheri and Stranger Than Heaven on the phone, and say "push" when they're right.
2. **Lyrics and covers on the phone for strangers.** Settled 2026-12-22, after reading the terms:
   - **Lyrics: LRCLIB, off until switched on** ("Find lyrics online"). It sends only the title and artist, and says it is SAICS with the GitHub link, as LRCLIB requires. LRCLIB's terms (lrclib.net/terms) leave the right to show lyrics to the app, so that risk is yours.
   - **Covers: the picture inside the music file.** Nothing is looked up. Apple's terms allow iTunes covers only to promote its store, beside its badge, so the iTunes look-up is gone from the phone and the website's code. **The live website still has it until you OK a push.**
   - The store form still can't say "no data collected" because of the lyrics. The answers are in `PLAY_STORE.md`.

3. **Play without headphones, for strangers.** Decided 2026-12-22 (go): on a phone that has never had a headset connected, buttons may use the speaker. From the first headset on, your rule holds as before. Your own phone counts as having had one.

4. **More jumps in songs the phone reads itself.** Tried on 2026-12-22 and not included. It would have cut songs with no jumps from 25% to 12%, but Gemini scored the added jumps 76 out of 100 on average, against 89 for the normal ones, and 19% of them were under 60. The code is on the local branch `phone-top-up`. Round 9 went well (42 of 60 got a 5), but those were the PC's jumps with Gemini scores of 91 or more. The phone can't ask Gemini, so this stays out for now.

5. **To rate when you have time** (the pages are off since 2026-12-23: ask for them; none of these change anything until you answer):
   - http://localhost:8000/eval/ : round 10, more jumps for songs that still have few.
   - http://localhost:8020 : ten detours, your idea of a jump that comes back after five seconds.
   - http://localhost:8010 : ten pairs for Wind mode.

## New ideas (2026-12-22, evening)

Pick any; nothing here is built. Best first.

1. **Wind mode.** Riders' most repeated complaint in the forum threads I read (Adventure Rider, GL1800Riders, BMW MOA) is that music gets too quiet to follow at speed, more so with earplugs. The helmet's maximum volume can't be raised from the phone, but the quiet parts of a song can be brought up to the loud ones and the voice range made clearer. It would be a switch, off by default, and the versions' frozen sound wouldn't change. **The clips are ready (2026-12-22)**: ten songs at http://localhost:8010, a page of its own (`experiments/04-wind-mode/`). Listen in the helmet if you can.
2. **Albums stay whole.** Listeners who like mixes still complain when an app mixes albums meant to run together. When two songs in a row are neighbours on the same album, play them straight through with no gap and no mix. Not built: only 8 of your 507 songs name an album and none has a track number, so it can't be tried here.
3. **Ride summary.** Built 2026-12-23: "Last ride" on the Helmet screen lists the songs, jumps and mixes since your last half-hour break. "Never again" beside a jump stops it on this phone, and a second tap allows it again. The list stays on the phone.
4. **A short tour of the buttons by ear.** Built 2026-12-23: "Learn the buttons" on the Helmet screen. Each press says what it does and does nothing else. It ends after 30 quiet seconds, or when you leave the screen, so the buttons never stay dead.

## Things to do

1. **Google Drive is backing up `C:\saics`, build folders included.** It made the store bundle fail until you paused it. In Drive's settings, stop it backing up `app\android`, `app\node_modules` and `desktop\node_modules` (or the whole project, if GitHub is backup enough). The `.tmp.driveupload` folder in the project is Drive's; I haven't touched it.
2. **Line up 12 testers** with Android phones for the 14-day closed test that Google requires of new personal accounts. Invite 15 or more: anyone who leaves early doesn't count. The message to send, what to ask them to try and the questions Google asks afterwards are in `TESTERS.md` (2026-12-23).
3. **Look at the store banner**: `store/feature-1024x500.png` (new, 2026-12-23). Google requires one. Its words are "Your songs, without an end". **And the four screenshots** beside it, `shot-1` to `shot-4` (2026-12-23), with made-up songs.
4. The Play Console steps are in `PLAY_STORE.md` ("The owner's steps"). The bundle builds: `app\android\app\build\outputs\bundle\release\app-release.aab`, signed with the debug key until you make the upload key.
5. **The laptop's blue screens** (looked into 2026-12-23). Windows logged about 17 restarts without a clean shutdown since 31 October. The recorded codes differ (0x3B, 0x101, 0x20001, 0x1E), which points to the processor or memory more than to one program.
   - **The processor is the likely cause** (added 2026-12-23, afternoon). Windows also logged 44 corrected processor errors since 22 October (WHEA-Logger, event 19: internal parity and translation buffer errors), 6 of them on 23 December. All came from the same two cores (APIC ids 32/33 and 40/41). Bad memory or a driver wouldn't normally pick the same two cores each time.
   - **Show ASUS this list and ask about warranty.** On a laptop the processor is part of the mainboard, so they would replace that. To see it: Event Viewer, Windows Logs, System, filter by source WHEA-Logger.
   - Turbo stays on: you decided on 2026-12-23, because of the fans in the other modes.
   - Windows Memory Diagnostic is still worth one run, to rule memory out (search for it in Start; it restarts the laptop).
   - If it still crashes, take it to ASUS with those codes. The BIOS (322) is already the newest on ASUS's page.
6. **Publish the new privacy page before filling in the store form** (2026-12-23). The form asks for a privacy link. The page on the live website covers only the browser version, so Google could reject the app for it. The new page covers the phone app too, but it's only on this laptop until you OK a push and a website update.
7. **The rating pages are off**, as you asked on 2026-12-23. Say so when you want them back.
8. **On your next ride** (the new version is on your phone since 2026-12-23): look at Last ride afterwards and check that songs, jumps and mixes are listed. With SAICS closed, press Play twice, wait half a minute, then press Play once: the music should start.
9. **Plug the phone in for a newer version** (2026-12-23, 17:36): it is built, but the phone wasn't connected.
