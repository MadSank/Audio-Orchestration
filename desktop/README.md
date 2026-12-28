# SAICS on the PC

The phone app's player for Windows (and any desktop): an installable web app for Chrome or Edge.
It reads the `.saics` analysis the laptop writes, from the music folder you pick, or listens to the songs
itself, in the browser, when the folder has none. Your songs are only ever read, never changed or uploaded.
It plays offline; the one thing it can send is a song's title and artist, to look up lyrics (a switch).

## What it does

- **Forever** — loops a song by jumping between matching bars, on the downbeat (30 ms seams).
- **Stations** — Infinite Ride, Late Night and Liked walk your library through portals, with the
  phone's rules: the 29 ms early portal seam, each jump at most once a visit, Next within two bars.
- **Jukebox** — pin songs to their turn in the queue (Stations, then Jukebox); the songs between are
  planned through the portal graph so each flows into the next, and re-planned when a pin moves.
  Each song plays through twice by default (1-5). Next goes to the next slot's song; Previous in a
  song's first 5 seconds goes back a slot. Or go in blind. A port of the phone's `Jukebox.kt`.
- **Crate** — every song, searchable, versions grouped (the owner's `groups_overrides.csv` applies).
- **Media keys** — keyboard and headset buttons: Next x1 the next portal or song, x2 a new song now;
  Previous x1 from the top, x2 Forever on or off. Space, the arrow keys and F work in the window.

- **Artist vs Artist** — two artists' songs in turn.
- **Lyrics** — from the `.saics` folder, or looked up on LRCLIB; English and romanised ones with your own Gemini key.
- **Experiments** (Keys, then the last switch) — Fit to length and End on time, Tempo arc, Rarely played, More like this.

Not yet: the Vinyl version, Ride mode, and the phone's newer sounds (reverb, 8D and so on).

## Use it

Open **https://madsank.github.io/Audio-Orchestration/app/** in Chrome or Edge, click **Choose folder**, pick the music folder (any
folder of songs; one with the laptop's hidden `.saics` folder inside opens at once), then install it from the address bar's install button. It
then has its own window and Start-menu entry and opens offline.

## Develop

```powershell
cd desktop
npm install
npm test            # the walk rules, ported from the phone's tests
npm run dev         # http://localhost:5190
npm run build       # dist/: a static site, works from any address
```

Publishing is automatic: a push to `main` that touches `web/` or `desktop/` runs
`.github/workflows/site.yml`, which tests and builds this app, puts it under `app/` beside the website
and publishes both to the `gh-pages` branch that GitHub Pages serves. It can also be run by hand from
the repository's Actions tab. One deployment, one address:
https://madsank.github.io/Audio-Orchestration/ (the website) and `.../app/` (this app).

For development without the folder picker, put `SAICS_MUSIC=C:\path\to\songs` in `desktop/.env.local`
(not committed): the dev server then serves that folder read-only and the app opens it by itself.

The walk logic in `src/core/` is a port of the phone's `ForeverWalk.kt`, `MixWalk.kt` and `Jukebox.kt`
(themselves ports of `engine/saics/jumps.py`, `mixwalk.py` and `jukebox.py`): keep all of them in step.
