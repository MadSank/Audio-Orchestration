# 03 Does the website clip?

**Idea.** Experiment 01's station mix peaked at 1.11. That pointed at a question about live playback. Each song is turned to -14 LUFS with its `gain_db` (capped at -30 to +10 dB), so a quiet song with sharp peaks can go over full scale. The phone has a soft limiter after the gain (`Renderer.kt` `limit`: from 0.9 it bends towards 1 with a tanh). The website has none: `master` gain goes straight to `ctx.destination`, and anything over 1.0 clips.

**How it was tried.** `measure.py` decodes 150 songs from the library, picked at random, at 44.1 kHz in stereo. It applies the website's gain rule (`dbToGain` in `player.ts`) and measures each song's peak, how much of the song is over full scale, and how many times it crosses 1. Then it applies the phone's limiter to the same samples.

```powershell
engine\.venv\Scripts\python experiments\03-web-clipping\measure.py "<MusicFolder>" --max-songs 150
```

## Result (2026-12-08)

- **15 of 150 songs (10 %) go over full scale on the website.** 14 of them are songs the website turns up: 14 of the 29 boosted songs, about half.
- **Ten peak more than 1 dB over, and one more than 3 dB over** (1.47).
- **It's brief but frequent.** The worst songs are over full scale for at most 0.2 % of their samples, in hundreds of short bursts: up to 1,897 in one song. That's audible as crackle on the loudest hits, most of all on headphones.
- **The phone's limiter brings every one of them to 1.0 or below.** On the phone this is already solved.
- The median song peaks at 0.74 after its gain, so most songs never come near the limiter.

## Keep or drop

**Keep, as a website fix:** the phone's limiter, ported. A `WaveShaperNode` after `master` can use the same curve as `Renderer.kt` `limit`: unchanged below 0.9, the same tanh knee above. Two details:
- A WaveShaper holds input beyond its curve's range at the last value, so a gain of 1/4 goes in front of it, and the curve is drawn over ±4. +10 dB of boost can reach about 3.2.
- Below 0.9 nothing changes, so 90 % of songs sound exactly as now.

It's the same sound the phone already makes, so the website and the phone match. Ledger item R14 does it, test-first.
