# SAICS

**A music player that never reaches the end of a song.** SAICS listens to a song once, finds the bars that match, and
jumps between them on the beat, so a song can play for as long as you like. It can also slip from one song into another
where the two fit.

**[Try it in your browser](https://madsank.github.io/Audio-Orchestration/)**: two demo songs, nothing to install.

| Playing | Stations | On the bike |
|---|---|---|
| ![A song playing](web/assets/screens/playing.webp) | ![Stations](web/assets/screens/stations.webp) | ![Ride mode](web/assets/screens/ride.webp) |

I built it for motorbike rides: the phone stays in a bag with the screen off, and three buttons on a helmet intercom
run everything.

## How a jump works

1. **Find the beat.** A neural beat tracker ([Beat This!](https://github.com/CPJKU/beat_this)) marks every beat. A jump
   may land only on the first beat of a bar.
2. **Compare every bar with every other bar**, by harmony and timbre.
3. **Ask the neighbours.** One bar can match by luck, so the four bars before and after must match too, and the two
   places must be at least 16 bars apart.
4. **Jump on the downbeat**, with the two bars overlapping for 30 ms.

Moving to another song is stricter: tempos within 5%, the same chords for four bars on both sides, and no sung line cut
in half. My library of 518 songs has 2,341 such places.

![How a jump is found](web/assets/diagrams/analysis.webp)

## Does it sound right?

I rate changes blind against what they would replace, out of 5. In the latest round, on the same 20 song-to-song moves:

| Version | Rating |
|---|---|
| **Seam 29 ms before the beat** (in the app) | 3.95 |
| Seam on the beat | 3.85 |
| 29 ms before, with the landing forced onto the beat grid | 3.75 |

Read these with care: they are **one listener's ratings, mine**, and gaps this small may be chance. Three cleverer ideas
sounded worse and were removed: a volume dip, a bass swap and a volume trim. 114 of the 518 songs had no good place to
jump at all when last counted (17 November 2026).

## The parts

![The whole system](web/assets/diagrams/architecture.webp)

| Folder | What it is |
|---|---|
| `engine/` | Analyses songs on a laptop (Python) |
| `app/` | The Android app; its player is written in Kotlin |
| `desktop/` | The PC app, in Chrome or Edge ([how to use it](desktop/README.md)) |
| `web/` | The website and the demo |
| `eval/` | The blind listening tests |
| `experiments/` | Ideas that were tried, with what was kept and dropped |

The laptop analyses each song once. The phone and the PC then play it offline, and never change your music files. The
phone can also analyse a song by itself with a smaller beat tracker, less accurately.

## Licence

All rights reserved. The code is public so that it can be read; see [LICENSE](LICENSE). Other people's work used here is
listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
