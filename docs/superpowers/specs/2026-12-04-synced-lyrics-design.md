# Synced lyrics (design)

## Why
Lyrics that light up line by line are the most-asked feature in local-file music players, and SAICS has none: none of the owner's 495 songs has an `.lrc` file or embedded lyrics (most are YouTube downloads named like `Song (Lyrics).mp3`). SAICS can do a version other players can't: because lyrics are keyed to song time, they stay correct through Forever jumps and across versions.

## Goals
- Time-synced lyrics for as many library songs as a free source has, shown line by line, highlighting the current line.
- Correct after every Forever jump (the shown line follows the new position on the next frame) and during mix transitions (the incoming song's lyrics take over when it becomes the main song).
- Versions in a song group (slowed, nightcore, sped up, other uploads) reuse lyrics found for any member, retimed to that version.
- Works offline on the phone and the PC app once fetched.

## Non-goals
- Transcribing lyrics with AI (rejected for now; maybe a later fallback).
- Lyrics in Ride mode or read out in the helmet: never (hard rule 1, no screen while riding).
- Editing lyrics in the app, translation, word-by-word karaoke.

## Anti-goals
- Wrong lyrics shown confidently (a different song, or badly misaligned): better no lyrics than wrong ones.
- Any network use from the phone or during playback.
- Changes to the analysis bundle schema for this (lyrics live in their own files).

## Constraints
- Hard rules: never modify audio files; analysis writes only inside `.saics/`; never commit lyrics or bundles; licences MIT/BSD/Apache/LGPL; the app degrades gracefully when files are missing.
- Lyrics are personal-use copies; they stay in the owner's music folder and are never published (website/eval pages must not show them).
- Owner approved sending song titles (artist, title, duration) to lrclib.net, from the PC, once per song.

## Approaches (owner picked the first)
1. **LRCLIB** (picked): free, open, no-account database of community time-synced lyrics (lrclib.net). Accurate human timings; coverage gaps.
2. Whisper transcription on the PC: covers everything, fully offline, but word errors (worse in Japanese), ~3 GB model, ~2 h GPU.
3. Both (LRCLIB then Whisper): best coverage, most work.

## The design
**Fetch (PC, engine).** A new `saics lyrics "<MusicFolder>"` step (also run at the end of `saics analyze`):
- For each song group, build search candidates from the group name and members' cleaned names (`groups.parse_name` / `clean_stem` strip junk like "(Lyrics)", "Official Video"), plus duration.
- Query LRCLIB; accept only synced lyrics, and only when the duration matches a group member within a small tolerance (that member becomes the group's **anchor**). Plain-text-only results are ignored (no timing).
- Save `.saics/lyrics/<track id>.lrc` for the anchor, and record the source, query and match in `.saics/lyrics/index.json`. Songs not found are recorded too, so re-runs skip them unless forced; a manual override file (`lyrics_overrides.csv`: file → LRCLIB id, or `none`) handles wrong matches.
- Instrumentals (LRCLIB marks them) get no lyrics.
- Be polite to the service: one request at a time, a short delay, a User-Agent naming the app (generic, no personal details).

**Matching is per track, strict (owner: automatic, strict checks, no review step).** Song groups are not "one recording": they also hold covers, English/Japanese versions, instrumental arrangements and mashups (`PLAN.md`, Song groups). So:
- Every track is searched on LRCLIB on its own first; a group's name only helps build the query. A match needs synced lyrics, a close title (and artist, when the file name has one) and a duration within a small tolerance. Anything doubtful is skipped. *(Owner's call: strict automatic matching; overrides fix mistakes.)*
- A group can have several anchors (e.g. the Japanese original and an English version each match on their own).
- `lyrics_overrides.csv` is per track: `file → LRCLIB id` or `file → none`.

**Retime for versions** *(my call, from the builder check)*. Only for a track with no match of its own, and only from an anchor that is the *same recording at another speed or pitch*: version labels like slowed, sped up, nightcore, reverb, 8D, bass boosted, or a plain re-upload, confirmed by audio similarity. Never across covers, language versions, instrumentals or mashups. The time map comes from audio alignment (beat-synchronous chroma with DTW, transposition-invariant like `groups.audio_similarity`, so nightcore's pitch shift is handled). If the alignment is poor (the builder picks the confidence measure), skip that version rather than show misaligned lyrics. `index.json` records, per track, whether its lyrics are a direct match or retimed from which anchor.

**Getting them to the phone (owner: a sync command).** The phone has its own copy of the music folder, and `.saics` files have so far been copied by hand. Add one PC command, `saics sync-phone "<MusicFolder>"`, that copies `.saics/lyrics/` and the other `.saics` files the phone reads (library, bundles, portals) to the phone's copy of the folder over USB with `adb`, skipping unchanged files. It never touches audio files and never deletes on the phone except stale files inside `.saics/`. The phone reads lyrics from its folder copy (and from app storage, where phone-analysed bundles live, if the builder finds lyrics belong there).

**Show (hands-on screens only).**
- Phone: the Now Playing screen (record visualiser) gets a lyrics view: current line large, the next line dimmer, in the Obi Night design (warm off-white on black; amber for the current line). A toggle hides it. Never in Ride mode.
- PC app (`desktop/`): the same on its now-playing view (`ui/App.tsx` / `Record.tsx` area).
- Both read `.saics/lyrics/<id>.lrc` from the music folder alongside the bundles; no file → no lyrics view, no error.
- The current line comes from the player's song position, so jumps and seeks need nothing special; during a mix the view follows whichever song is the main one.

## Left to the builder
LRC parsing details, duration tolerance, alignment confidence threshold, the exact layout (check against the design canvas and with Expo MCP screenshots), and whether the phone reads lyrics through the existing bundle loader or separately.
