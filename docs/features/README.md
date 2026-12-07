# New features from what SAICS already has (R6 scout, 2026-12-08)

Method: the startup scout's gate (market, real problem, competition, why now, proxies, scalable, gameplan), at most about five searches per idea, with sources. The ideas come from parts SAICS already has and others don't: a **jump graph** (bars that sound the same, so a song can be lengthened or shortened at seams nobody hears), beats and downbeats, sections, and analysis that runs **on the listener's own device** with no upload.

| Rank | Feature | Verdict | Confidence | Build cost |
|---|---|---|---|---|
| 1 | [Fit to length](01-fit-to-length.md): make any of your songs exactly N seconds long, ending on its real ending, and save it | **Build (R7)** | Medium-high | Small: a path search over the jump graph, plus a WAV export |
| 2 | [End on time](02-end-on-time.md): Forever plays until a chosen time, then lands on the song's real ending instead of a fade | **Build (R7)** | Medium | Small: the same path search, started from where the song is playing |
| 3 | [Run to the beat](03-run-to-the-beat.md): songs held at your step rate | Park | Low | Medium; a crowded field |
| 4 | Practice loop with slow-down | Kill | High (that it's taken) | Small, but Moises owns it |
| 5 | Save a station mix as one file | Park, behind 1 | Medium | Medium: reuses 1's export |

Why 1 and 2 together: they are one engine, a planner that finds a run of bars and jumps adding up to a target length and ending where the song really ends. Fit to length uses it offline and exports the result. End on time uses it live, from the bar playing now.

**What none of these do:** upload a song, or send anything off the device. The planner and the export run in the browser or on the phone.

## Short notes on 4 and 5

- **4, practice loop.** Moises already loops song parts "with downbeat precision", detects BPM and slows a looped section ([Moises song parts](https://moises.ai/features/song-parts), [Moises web player](https://moises.ai/newsroom/product-announcements/new-moises-web-player)), and dedicated slow-downers exist ([Practice Player](https://apps.apple.com/app/id1435249989), [Tempo SlowMo](https://apps.apple.com/us/app/id460008289)). SAICS would add nothing a musician can't already get. Kill.
- **5, save a station mix.** Worth doing once card 1's export exists, because the mix engine is the hard part and it is built. Park it until the owner has heard card 1's output.
