# Unwound (phone preview)

The owner found 08, 09 and 10 unfinished, unexciting and not SAICS. This is one idea taken further:
the record comes apart into the song.

- `shape.js` makes a song's shape from its own data: one point a bar, matching bars (the real jumps) pulled together, the rest pushed apart. The threads round it are the song's spectrum.
- `scene.js` draws it: WebGL 2, about 200,000 thread points, light that glows, no library.
- Paused it is a record. Playing it unwinds. A jump leaps to the matching bar beside it.

Serve this folder (`unwound`, port 5186).
