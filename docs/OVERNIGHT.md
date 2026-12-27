# Overnight log, 2026-12-28

The owner set the loop before sleeping: finish open work, hunt for bugs, fix them, find new work, repeat.

**Allowed tonight:** the graphics card, and one fresh Drive backup in the morning.
**Not allowed:** pushing or publishing anything (the owner reviews first). The phone isn't connected.
**Shared laptop:** ask the Canon project through Canon before using the graphics card or anything heavy.

## Covered
- PC lyrics and covers: `lyrics.py`, `lyrics_heard.py`, `lyrics_by_ear.py`, `lyrics_extras.py`, `covers.py`

## Found and fixed
Each one with a test that failed first. All 457 engine tests pass afterwards (83 skipped).
- Covers: two songs with non-Latin titles could share one cover file; an error page or a missing picture stopped the whole run.
- Lyrics: the first line of an overrides file saved by Excel or PowerShell was ignored.
- Lyrics: re-timing a song could mark out-of-date translations as finished. Checked the real library: none of the 108 songs was hit.
- Lyrics: "heard by SAICS" was lost when Hindi in Latin letters got its own script.
- The graphics card job "47 songs with no lyrics" was my mistake: 43 have almost no singing, 4 are instrumental versions. Nothing to do, card not used.

## Waiting for the owner

## Canon, seen from the user's side
- 00:05: `canon resources` couldn't reach its database (Docker is stopped), so no claim was possible. The error said so clearly. Asked the Canon session.
- 00:15: Canon's session answered: the card is free all night, the database is off on purpose (memory, processor errors). We take turns by message. So claiming through Canon itself was **not** tested.
- Sent it three notes: say in the error that it may be off on purpose; keep a readable list of claims for when the database is down; mention `share.cmd` where other projects would look.
