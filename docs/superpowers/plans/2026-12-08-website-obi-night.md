# Website back to Obi Night — plan

**Spec:** `docs/superpowers/specs/2026-12-08-website-obi-night-design.md` (approved 2026-12-08).
**Execution:** inline, this session. Commits local on `v6`, never pushed. No attribution lines.

## Global constraints

- Only `desktop/src/ui` (and `desktop/public/room/` if the room's pictures are only used there) change.
- Everything under the screen keeps its behaviour: analysis, lookups, Gemini, length tools, limiter.
- Browser checks run muted (`setSinkId({type:"none"})` right after each reload, before any click).

## Tasks

1. **Old screen back.** Restore `App.tsx`, `Side.tsx`, `Portal.tsx`, `styles.css` (and `Record.tsx`,
   `Turntable.tsx` if the room changed them) from `7fcbf50`. Fix what the type check finds against today's
   player API (`useTurntable` signature, station/jukebox state, the status line's newer wording).
2. **Carry over.** Into the restored `App.tsx`: the current first-run screen (files fallback, online choice,
   R16 messages; the room picture dropped), `learn` (background analysis, progress line, 12-song refresh),
   the Gemini translate/consent state and `LyricsLock` under the lyrics, `lyricsVersion`. Into `Side.tsx`:
   tabs Crate · Stations · Lyrics (`GeminiPanel`) · Length (when on; `LengthPanel`) · Keys (`Keys` + the
   online and length toggles). Panel styles moved from `room.css` into `styles.css` in Obi Night colours.
3. **Remove the room.** Delete Room, Shelf, Spine, CubbyWall, StationRack, WallRecord, WallTurntable,
   `room.css`, `core/room.ts`, `core/spine.ts` and their tests, and anything only they import.
4. **Check.** `npx vitest run`, `npm run build` (includes the privacy build check), then the browser:
   first run (`?plain`), Now Playing, each side tab, lyrics cycle, a portal crossing, the Length and
   Gemini tabs. Screenshots against the `7fcbf50` look.
5. **Commit** locally: one commit for the switch.
