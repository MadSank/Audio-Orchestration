# Website back to Obi Night — design (short)

Date: 2026-12-08 · Status: for the owner's approval · Area: `desktop/src/ui` only

## Why

The owner tried the daylight listening room (PC room, 2026-12-06) and it "isn't really what I imagined". They want
the website to look like the phone app again: the Obi Night look the website already had before the room.

## Approaches

1. **Old layout back** (chosen by the owner): the pre-room screen from commit `7fcbf50`, with everything
   added since carried over. The room's code is removed.
2. Keep the room's layout and repaint it in Obi Night colours: dropped by the owner.
3. Run the old version side by side first: not wanted.

## What comes back (as it was at `7fcbf50`)

- Now Playing: the big record cropped by the screen edge, the tonearm, title and artist in Shippori Mincho,
  the time in Plex Mono, Forever / Vinyl / Lyrics words, the round play button and skip buttons, the heart.
- The portal crossing animation (`Portal.tsx`): "Same beat. New song." on a jump between songs.
- The obi strip on the right edge: title, BPM, Camelot key.
- The side panel (`Side.tsx`): Crate (every song, searchable, versions folded), Stations (with the Jukebox
  plan), Keys.
- Colours and type from the app's tokens: night #0E0C0A, vinyl #16130F, paper #EEE5D3, vermilion #E8452A;
  Shippori Mincho ExtraBold, Archivo Narrow, IBM Plex Mono. No cards, boxes or dividers.

## What is carried over from after the room (behaviour unchanged)

- The first-run screen as it is now: Choose folder (or files in other browsers), the online lookups choice,
  Privacy, and the R16 messages (folder moved, permission refused). Restyled to Obi Night if it isn't already.
- Background analysis of any folder and the "Listening to your songs: X of Y" line, the 12-song refresh.
- Lyrics three ways (Original, Romanised, English) with the Gemini key panel.
- Fit to length and End on time, behind the "New: song length" toggle.
- Everything under the screen: the limiter, the Lite analysis, portals, lookups, the store.

## My calls (correct any)

- **Where the new panels go:** the side panel gains tabs: Crate · Stations · Lyrics (the Gemini panel) ·
  Length (only when the toggle is on) · Keys (which also holds the online and song-length toggles). Same
  word-tabs as now, no new chrome.
- **Covers:** still looked up (the same request brings the lyrics), but not shown: the record label carries
  the title, as before and as on the phone.
- **Removed:** Room, Shelf, Spine, CubbyWall, StationRack, WallRecord, WallTurntable, `room.css`, and the
  core helpers only they use (`room.ts`, `spine.ts`, and their tests). Play counts stay recorded (harmless,
  and the phone may use them).
- **The room's concept pictures** in `docs/superpowers/specs/2026-12-06-pc-room/` stay as a record.

## Done when

- The website looks like the `7fcbf50` screen, checked by screenshots in the browser (muted), and every
  carried-over feature still works there: first run, background analysis, lyrics three ways, Gemini panel,
  Length panel, a portal crossing.
- Desktop tests and the build check pass. Commits stay local on `v6`.
