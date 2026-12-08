# PC app: the listening room — design

Date: 2026-12-06 · Status: draft for the owner's approval · Area: `desktop/` (PC app) and `engine/` (cover download)

## Why

The owner saw a viral portfolio template: a photographic room, a record sleeve hung on the wall with the
vinyl and a tonearm sliding out of it, a big title beside it, a floating shelf of record spines, a small
player card. They want the SAICS PC app to look like that ("this design looks really nice for the music
app"). The phone app is untouched; it keeps the Obi Night look.

Reference: the owner's screenshot of the template (not committed: someone else's design). Concept pictures
made with Gemini during the design talk, committed beside this file in `2026-12-06-pc-room/`:
`concept-a.jpg` (cover + record + title on the wall, long shelf, sideboard with turntable) and
`concept-stations.jpg` (the station rack). Chosen: concept A's layout **plus a tonearm on the record**: in
the template the record slides out of the sleeve to the right and a slim silver tonearm rests on it from
the upper right, pivot above the record's right edge. The cubby wall was also drafted (a wall of white
cubbies full of records, a few face-out) but not committed because the draft shows invented real-artist
covers.

## Goals

1. The PC app's main view is a realistic daylight room (an AI-generated photograph) with:
   - the playing song's **cover hung on the wall**, its **record slid out to the right** with a
     **tonearm** on it, like a wall clock;
   - the **title block** to the left of the cover (small line: artist · version; large: title);
   - a small floating **player card** to the right (cover thumbnail, title, previous / play-pause / next,
     the heart);
   - a long floating **shelf of record spines**: the owner's most-played songs; the **last spine says
     "More"**;
   - a low **sideboard with a turntable** and a **station rack** beside it: one sleeve per station
     (the PC's own station list: Infinite Ride, Late Night, Liked, Jukebox).
2. Clicking **More** slides the whole view to the right, to a second picture of the same room: a wall of
   white **cubbies** holding every song as spines, a few covers face-out, with **search** above. Clicking a
   record plays it (hand-picked → Infinite Ride, as on 2026-12-05). A way back slides left to the room.
3. **Covers**: the engine downloads each song's cover once and saves it under `.saics/covers/`. Source:
   **iTunes Search API** (album artwork), fallback **Deezer** (artist picture). The owner approved sending
   only the song title and artist to these two services (2026-12-06), once per song, from the PC.
   Songs with no cover anywhere get a drawn sleeve (the existing coloured-label style).
4. Everything the PC app does today keeps working (see "Carried over").

## Non-goals

- No change to the phone app, the engine's analysis, jumping, mixing or the Jukebox logic.
- No night/dark room for now (daylight only, as in the reference). A night version can come later.
- No 3D camera; the "turn" to the cubby wall is a horizontal slide between two pictures.
- Not a copy of the template's chrome: no user name, weather, clock or sign-out from the screenshot.

## Anti-goals (a failure even if it works)

- Text baked into the AI pictures (titles, spines, sleeves). Every word and every record is drawn by the
  app on top of an empty room, so the room never shows wrong or garbled text.
- Fake data: the shelf shows real play counts or real Liked songs, never invented "most played".
- A page that only looks right at one window size: the room must scale (cover-fit) and every overlay is
  placed in the picture's own coordinates so it stays on the wall/shelf at any size.
- Losing helmet-independent PC features (lyrics, Forever, Jukebox plan, keys).

## Constraints

- PC app stack as today: Vite + React + TypeScript in `desktop/`, Web Audio player in `desktop/src/audio/`.
- The room pictures are generated with Gemini via `agy` (free; owner chose AI over stock photos and over a
  drawn room). They're committed as static assets under `desktop/public/room/` (images are allowed; audio,
  bundles and caches are not).
- Covers live in the music folder: `.saics/covers/<trackId>.jpg` plus `.saics/covers/index.json`
  (`{trackId: {source: "itunes"|"deezer"|"none", query, fetched}}`). Never committed (CLAUDE.md rule 4).
- Engine writes only inside `.saics/` (rule 3). Only title and artist leave the PC, only to iTunes Search
  and Deezer (and lrclib for lyrics, as before). No API keys, nothing paid.
- Licences: no new dependency outside MIT/BSD/Apache/LGPL.
- Owner's design rules from earlier PC work still apply where they don't fight the room: Archivo /
  IBM Plex Mono for UI text; no lyrics anywhere in Ride (the PC has no Ride mode, so n/a).

## Approaches considered

1. **Real stock photo of an empty room** — most photographic, but one fixed photo and no matching second
   view for the cubby wall. Not chosen.
2. **AI-generated room (chosen)** — Gemini makes the exact room and a matching second view; free; may take a
   few tries per picture. The owner picked this.
3. **Room drawn in code** — flexible and sharp at any size, but looks illustrated, not "actual". Not chosen.

## The design

### Pictures (generated once, committed)

- `desktop/public/room/room.jpg` — concept A's room **without** the cover, record, title text, spines or
  the station sleeves: an empty wall, an empty white floating shelf, the sideboard with turntable, window,
  armchair, concrete floor. 16:9, the largest size the generator gives.
- `desktop/public/room/wall.jpg` — the cubby wall, **empty** cubbies, same light and palette.
- A small JSON next to each (`room.json`, `wall.json`) records, in picture fractions (0–1), where things
  go: the cover box, the shelf's top surface (left, right, y), the sideboard top where the station rack
  stands, the cubby grid (rows × columns and each cell's box). The app reads these, so a regenerated
  picture only needs new numbers, not new code.
- **Made first, before any UI work**, by the builder with `agy` (several generations; pick the best,
  show the owner, then measure `room.json` / `wall.json`). Builder's call (2026-12-06).
- Generated by a small script (`desktop/scripts/room-images.md` with the exact prompts) so the owner can
  regenerate them; the prompts insist on no text and no records on shelf/wall.

### Layout and scaling

- The room fills the window with `object-fit: cover` behaviour, anchored so the wall's centre stays in
  view; overlays are positioned by converting picture fractions to screen pixels on every resize.
- The window's horizontal scroll is never used; the slide to the cubby wall is a transform of a two-panel
  strip (room | wall).

### On the wall: cover, record, tonearm

- The cover (downloaded art or the drawn sleeve) hangs in the cover box with a soft shadow.
- The record sits half out to the right of the cover, with the song's coloured label; it **turns while
  playing** (one turn per ~1.8 s, like 33⅓), stops when paused.
- The **tonearm** pivots at the record's upper right. While playing, the needle moves from the outer
  groove inward with song progress; on pause the arm lifts a little; on a song change the old cover and
  record slide out to the right and the new ones slide in from the left (the existing PC "crossing"
  move), then the arm drops onto the new record.
- Forever jumps: a brief tick of the arm and a short cyan flash on the record (replaces today's drawn hand
  pushing the record; owner agreed 2026-12-06).
- **Dragging the wall record** scrubs through the song, as dragging today's record does (keep
  `tt.handlers` and its slider semantics).
- Today's "crossing" lens, grips and "Same beat. New song." copy are dropped; the song change is the
  plain slide described above (owner agreed).

### Title block (left of the cover)

- Small mono line: artist · version · BPM · key (e.g. `SILVR KIDD · ORIGINAL · 91 BPM · 6B`; BPM and key
  move here from today's obi strip), status line under it (station name,
  "Forever · 3 jumps", "Not analysed · plays straight through").
- Large title in Archivo (bold, expanded), like the screenshot's `AFTERIMAGE`.
- Under it the words **Forever · Vinyl · Lyrics** as today (Vinyl stays disabled on PC until vinyl comes
  to the PC), and the time.
- **Lyrics** get their own reserved area on the wall beside the playing song (owner, 2026-12-06): a box
  in `room.json` (`lyrics`) under the title block, reaching from the window side to the cover, at least
  30% of the picture's width and tall enough for 4 lines (the previous line, the current line large,
  the next two). Long lines wrap inside the box; the text never runs onto the cover, the record or the
  shelf. The room picture is generated with this stretch of wall left empty. Three forms as today
  (Lyrics / Romanised / English).

### Player card

- Floating white card right of the record: cover thumbnail, title, previous / play-pause / next, heart.
- Same actions as today's controls; keyboard shortcuts unchanged.

### The shelf (most played)

- The PC starts counting plays: a song counts as played when it has played for 30 s or half its length,
  whichever comes first (kept in `localStorage`, key `saics.plays`, `{file: count}`).
- The shelf shows the most-played songs, one spine per song group, as many as fit the shelf width at a
  readable spine width; until there are enough counted plays the rest is filled with Liked songs, then
  with the station's current queue. Spine colour comes from the cover's main colour (or the label
  colour); the title runs up the spine.
- Hovering a spine pulls it up slightly and shows its title; clicking plays it (hand-picked rule).
- The last spine is the **More** record, disguised as one more song in the pile: same width and kind of colour as the others, titled "More" (owner, 2026-12-06: not a black box).

### Station rack (on the sideboard)

- Four sleeves stand in a rack beside the turntable, each in its own colour with the station's name.
  The playing station's sleeve is pulled forward. Clicking a sleeve starts that station; the Jukebox
  sleeve opens the existing Jukebox Plan (shown as a panel over the room, as today's Plan screen).

### The cubby wall (More)

- Every song group as spines in the cubbies, in the current library order (A–Z by group name), filling
  cubbies left to right, top to bottom; a cubby holds as many spines as fit; covers of the playing song
  and of Liked songs stand face-out where there's room.
- Search field at the top of the wall (same matching as today's Crate search); matching spines stay,
  others fade.
- A song group with several versions opens a small row of its versions when clicked (same as the Crate
  today); clicking a version plays it.
- "Back to the room" at the left slides back. Escape also slides back.

### Covers (engine)

- **One cover per song group** (versions share it; the lookup uses the group's original, or its first
  version). The file is `.saics/covers/<groupKey>.jpg` with the index keyed by group; the app maps a
  track to its group. Builder's call.
- **No artist in the name:** search iTunes on the title alone and accept only a result whose title
  matches after normalising and whose length is within ±10% of the song's; otherwise `none` (drawn
  sleeve). Deezer's artist picture is only tried when an artist is known. A missing cover beats a wrong
  one. Builder's call.
- New command: `saics covers "<MusicFolder>" [--force]`. For each song group without a cover in the
  index: query iTunes Search (`term = artist + title`, `entity=song`, `limit=5`), pick the best match by
  title/artist similarity, download the 600×600 artwork; if none, query Deezer for the artist and take
  the artist picture; if none, record `source: "none"`. Polite: one request at a time, a short pause,
  retries with backoff, a 10 s timeout. Title/artist come from the same names the app shows
  (`groupName` / file name parsing already used for lyrics).
- Writes `.saics/covers/<trackId>.jpg` and updates `index.json` after each song (resumable).
- `sync-phone` copies `.saics/covers/` too (cheap, makes them available to the phone later; the phone
  doesn't use them yet).
- Tests with a fake HTTP layer: best-match picking, fallback order, "none" recorded, resumability, nothing
  written outside `.saics/covers/`.

### PC app reading covers

- `FolderSource` gains a way to get a file as a blob URL (it already reads audio files); the app asks for
  `.saics/covers/<id>.jpg` and falls back to the drawn sleeve on a miss.
- The whole PC app goes daylight: the welcome screen (pick a folder) uses the room picture as its
  background, and the Jukebox Plan opens as a light panel over the room. Builder's call.

## Carried over (must still work)

Playing / pausing / next / previous; stations; Jukebox plan; hand-picked songs; Forever toggle and
status; lyrics (three forms); likes; play state across reloads; keyboard shortcuts; the "Not analysed"
note; the "What SAICS does" link. Today's side panel (Crate / Stations / Keys) is replaced by the shelf,
the rack, the cubby wall and a small "?" for keys.

## Left to the builder

- Exact spine widths, colours and font sizes; animation timings within the feel described.
- How to make the AI prompts produce empty shelves/cubbies (may take several generations; pick the best).
- Exact match scoring for iTunes results.
- Whether the record's label shows the existing hand-lettered label or just a colour.

## Revision 2 (2026-12-06, owner): a real wall turntable, in 3D

The owner's verdict on the first build: "a reskin of what we had earlier but more cumbersome to work
with". What they want is "a record hung up on a room and the thing is playing on that". Chosen after a
search for ready-made parts (owner picked "Real 3D (three.js)" over adapting the 21st.dev CSS-3D CLEF
turntable): **a vertical, wall-mounted turntable** (like Ruka Studio's TD-1 or Gramovox's Floating
Record) **rendered in real 3D** with three.js + React Three Fiber (both MIT), hung on the room's wall and
lit to match it. It replaces the flat wall record, the drawn tonearm and the floating player card.

- **The object:** a wall plate (pale oak), an upright platter, the playing song's record on it (black
  vinyl with fine grooves; the label is the song's cover, or its sleeve colour with the name), a silver
  tonearm pivoting at the upper right, three small metal buttons and a two-way switch on the plate.
  The song's sleeve hangs on the wall beside it.
- **It is the controls:**
  - the record spins while the song plays (33⅓ look) and stops when paused;
  - tap the record: play/pause (the arm lifts off and settles back);
  - grab the record and turn it: scrub through the song (today's 8 bars per turn);
  - drag the tonearm across the record: jump to that place (outer edge = start, label = end);
  - the buttons: previous, play/pause, next; the switch: Forever on/off (where 33/45 would be);
  - keyboard and media keys unchanged.
- **Moves:** the arm follows the song inward; a Forever jump makes the arm skip with a short cyan
  glint on the record; a song change swaps the record (the old one lifts off and away, the new one
  drops onto the platter) and the sleeve on the wall changes.
- **Stays:** the title block and the lyrics area beside the player, the heart (a small word under the
  title), the most-played shelf with its disguised More, the cubby wall, the station rack, the light
  panels. The floating player card goes.
- **Look:** soft daylight from the room's window side, the player casting a soft shadow on the wall
  (a transparent shadow-catcher over the room picture). Reduced motion: no spin, no swaps animating.
- **No WebGL:** the flat wall record from the first build stays as the fallback.
