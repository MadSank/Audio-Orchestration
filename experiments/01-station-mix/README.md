# 01 Save a station mix as one file

**Idea.** "Save this station": N minutes of the Infinite Ride (or any station), with its portals, cuts and loops, as one audio file to keep or play anywhere. It was parked in `docs/features/README.md` (idea 5).

**How it was tried.** `station_mix.py` uses the PC engine's own walk (`saics.mixwalk.walk_path`) and renderer (`saics.render.render_walk`), the way the eval harness builds its "Infinite Ride" clips. It renders three 15-minute walks from your library into `out/` (git-ignored). Then it measures every seam between two songs: the loudness of the second before against the second after. As a baseline it measures the same at ordinary bar lines inside songs, since music changes level at a bar line anyway.

```powershell
engine\.venv\Scripts\python experiments\01-station-mix\station_mix.py "<MusicFolder>" --minutes 15 --seeds 11 22 33
```

## Result (2026-12-08)

Three walks of about 15 minutes: 12, 8 and 8 songs; 13 portals, 9 cuts, 4 loops, 3 version switches.

| Level step, 1 s before against 1 s after | Seams between songs | Bar lines inside songs |
|---|---|---|
| How many | 25 | 1066 |
| Median | 1.1 dB | 0.75 dB |
| 90th percentile | 5.3 dB | 3.1 dB |
| Over 2 dB | 7 (28 %) | 221 (21 %) |
| Over 4 dB | 4 (16 %) | 75 (7 %) |

- **It works.** The PC can already make the file: about 36 MB of MP3 per 15 minutes. No new mixing code is needed.
- **Seams are a little rougher than the music's own bar lines.** The 90th percentile is 5.3 dB against 3.1 dB. CLAUDE.md rule 10 asks for 1 to 2 LU. This is a 1-second level, not LUFS, so it's a rough guide, and a cut into a loud chorus can be the music's own drop. Nobody has listened yet.
- **One finding that matters beyond this experiment: a walk peaked at 1.11, so the file clips.** The renderer applies each song's gain to reach -14 LUFS (up to +10 dB) with no limiter, so a quiet but peaky song goes over full scale. Live playback may clip the same way. Worth checking before the feature ships, and possibly in the players too.
- **The website can't simply reuse this.** The browser would hold 15 minutes of stereo float audio (about 320 MB) plus the decoded songs. A website version would need to render and write the WAV in pieces, as Fit to length does for one song, and its cap is 15 minutes.

## Keep or drop

**Keep, as a PC command first.** `saics mix "<folder>" --minutes 30 --station "Late Night"` is a small wrapper around this script, plus a peak limiter (`limitPeak` already does this on the website). Then listen to a few seams. The website or phone version comes later, if you want it.

**Your call:** listen to the three files in `out/` and say whether the seams are fine. The seams' level steps, in order, are in `out/report.json`; the script doesn't record their times yet.
