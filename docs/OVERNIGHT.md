# Overnight log, 2026-12-28

The owner set the loop before sleeping: finish open work, hunt for bugs, fix them, find new work, repeat.

**Allowed tonight:** the graphics card, and one fresh Drive backup in the morning.
**Not allowed:** pushing or publishing anything (the owner reviews first). The phone isn't connected.
**Shared laptop:** ask the Canon project through Canon before using the graphics card or anything heavy.

## Covered
- PC lyrics and covers: `lyrics.py`, `lyrics_heard.py`, `lyrics_by_ear.py`, `lyrics_extras.py`, `covers.py`
- Phone, reading songs by itself: `LiteAnalyzer.kt`, `LiteIndex.kt`, `OnlineFiles.kt`, `Decoder.kt`
- Phone, buttons and calls: `PlaybackService.kt`, `HelmetButtons.kt`, `Feedback.kt`, `Focus.kt`, `SpeakerRule.kt`, `HelmetTour.kt`, `Overrides.kt`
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

## Waiting for the owner

## Canon, seen from the user's side
- 00:05: `canon resources` couldn't reach its database (Docker is stopped), so no claim was possible. The error said so clearly. Asked the Canon session.
- 00:15: Canon's session answered: the card is free all night, the database is off on purpose (memory, processor errors). We take turns by message. So claiming through Canon itself was **not** tested.
- Sent it three notes: say in the error that it may be off on purpose; keep a readable list of claims for when the database is down; mention `share.cmd` where other projects would look.
