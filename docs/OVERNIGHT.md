# Overnight log, 2026-12-28

The owner set the loop before sleeping: finish open work, hunt for bugs, fix them, find new work, repeat.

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
- PC: `consolidate.py`, `sessions.py`, `reanalyse.py`, `phone_sync.py`, `io.py`, the saving in `analysis.py`, `server/`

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
- Deleted songs came back: Android's Files app keeps a deleted song for 30 days as ".trashed-…mp3", and the phone's scan and the PC's analysis took it for a song. Now skipped, and a title like "...Baby One More Time" still counts (the website used to miss it). Not checked on a phone or the emulator.
- Jukebox (phone and website): when a planned song wouldn't open, the new plan could be refused, because a song you had asked to include, or a pinned one since hidden, was still asked for. The old plan stayed, and the ride stuck at that song. Now it plans without it.
- Phone, Next and Previous onto a song that had failed to open: the press waited for that song (2 to 15 minutes, or the whole session) and held up everything else, so the music stopped when the playing song ended. Both now pass such songs, and hidden ones. In a station that mixes, Next onto a song that fails picks another instead of doing nothing. The picking is tested; the change in `Engine.kt` itself compiles but hasn't been run on a phone or the emulator.
- Phone, Vinyl: about 1 switch-on in 200 gave a click up to 37 times louder than a normal crackle pop (measured over 12,000), because a pop cut short by switching Vinyl off was finished far too loud at the next switch-on. Old radio shares the crackle, so it had the same fault. The sound itself is unchanged: its reference test passes as before.

- Previous in a mix (phone and website): right after a song started, the phone went to its neighbour in a hidden list (a song you may never have heard) or just restarted the song; the website always restarted it. Now both go back through the songs really played. Found on the emulator. In order (Shuffle off) nothing changes, and the Jukebox keeps its own rule.

## On its own branch: `phone-portals` (not on v6)
The phone finds portals between songs it read itself. It works in tests (9 new, 310 in all), but isn't good enough: on the owner's library 71% of them leave in the middle of a sung line, against 0% for the PC's.
**The live website uses the same rule for folders without the PC's analysis**, so its portals there have the same fault.
Next: a small network that hears where the singing is, trained on the PC's analysis. Being prepared.

## Waiting for the owner

## Canon, seen from the user's side
- 00:05: `canon resources` couldn't reach its database (Docker is stopped), so no claim was possible. The error said so clearly. Asked the Canon session.
- 00:15: Canon's session answered: the card is free all night, the database is off on purpose (memory, processor errors). We take turns by message. So claiming through Canon itself was **not** tested.
- Sent it three notes: say in the error that it may be off on purpose; keep a readable list of claims for when the database is down; mention `share.cmd` where other projects would look.
