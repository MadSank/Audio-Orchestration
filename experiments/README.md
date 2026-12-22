# Experiments

Ideas tried overnight, one folder each. Each folder has a README: the idea, how it was tried, the result, and keep or drop.

Nothing here changes the app or the website. An idea moves into the app only when you say so.

Rules for every experiment:
- Output goes only into the experiment's own `out/` folder, which git ignores. Never into the music folder.
- No audio, bundles or song names are committed. The music folder is passed on the command line.

| # | Idea | Result | Keep? |
|---|------|--------|-------|
| 01 | [Save a station mix as one file](01-station-mix/) | Works on the PC; seams a little rougher than bar lines; one walk clips (peak 1.11) | Keep, as a PC command with a limiter |
| 02 | [A seam score for Fit to length](02-fit-seams/) | Seams look like ordinary bar lines (level 0.72 dB vs 0.80 dB median; timbre the same); jumps scoring 0.9+ are rough half as often | Drop the score; maybe prefer 0.9+ jumps (needs an eval) |
| 03 | [Does the website clip?](03-web-clipping/) | Yes: 15 of 150 songs go over full scale after their gain (worst 1.47); the phone's limiter fixes all of them | Keep: port the phone's limiter to the website (R14) |
| 04 | [Wind mode](04-wind-mode/) | Ten blind pairs made; the owner hasn't compared them yet | Waiting for the owner |
| 05 | [Detours](05-detour/) | Ten songs, four ways each; the owner hasn't listened yet | Waiting for the owner |
