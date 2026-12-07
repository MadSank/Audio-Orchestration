# Card 1: Fit to length

**One line:** pick one of your songs and a length (say 1:30 for a video), and SAICS makes that song exactly that long by repeating or skipping bars at seams that sound the same, ending on the song's real ending. Then save it as a WAV.

## The gate

1. **Market.** Anyone cutting a video to music: short-form creators, wedding and event videographers, presentation makers, game and app makers needing a cue of a set length. Editors ship this as a feature, which is a sign people want it: Adobe Premiere Elements' Music Remix can "Fit Entire Video", using segments plus a final time-stretch ([Adobe help](https://helpx.adobe.com/premiere-elements/using/music-remix.html)); Wondershare Filmora has an AI audio extender ([Filmora](https://filmora.wondershare.com/ai-audio-extender.html)).
2. **Real problem.** A track is 3:12, and the edit is 1:30 or 6:00. Fading out sounds cheap; cutting by hand at bar lines takes a DAW and an ear. Audjust's pages describe exactly this pain, the editor "struggling to find the perfect music track that fits the precise length of their video" ([Audjust](https://www.audjust.com/tools/extend-song-length-online)).
3. **Competition.** Audjust (web, free with a paid tier, needs the song **uploaded**), Adobe's Remix (inside a paid editor), Filmora (paid editor). None of them works offline in the browser with your own files staying put.
4. **Why now.** In-browser beat tracking (SAICS runs its beat model through ONNX Runtime Web) means the analysis no longer needs a server, so the privacy angle costs nothing.
5. **Proxies.** Adobe and Wondershare building it into flagship editors; Audjust running dozens of SEO pages for "extend song" variants, which only pays if the searches are there.
6. **Scalable.** The work happens on the user's machine; serving it is a static site. No per-user cost.
7. **Gameplan.** Ship in the website's song menu as "Fit to length…", behind a toggle. Measure nothing (no analytics); ask testers.

## The gap

Exact length **and** a real ending **and** no upload. Adobe stretches the last bit to hit the time; SAICS lands on bar seams, so the result is close to the target in whole bars and can be trimmed by fractions of a bar only before the ending's last note, or stretched by under 2 % if the owner wants it exact.

## Why SAICS can

The jump graph is already the hard part: pairs of bars that sound the same, scored and checked. Fit to length is a shortest-path search over it: from the first bar to the last, total length within a tolerance of the target, fewest and best jumps.

## Kill criteria

- On the 20-song comparison set, fewer than 15 songs reach a target of 60 %, 150 % and 300 % of their length within one bar. (Sparse portals were a known weakness on the PC.)
- Testers hear the seams on more than a third of the exports.

## Confidence and sources

Medium-high on demand (two large editors ship it), medium on quality (depends on jump density). Sources: the links above.
