# Website previews (2026-12-24)

Three throwaway directions for the front page, each playable. Nothing here is part of the live site (`web/`).

1. `record.html`: one 3D record you grab, dive into and cross from.
2. `ride.html`: a night road made of the song. A gate on the road is a jump.
3. `words.html`: a record made of letters.

Run: `python -m http.server 5181 --bind 127.0.0.1 --directory experiments/06-website-previews`, or the `previews` entry in `.claude/launch.json`.

## The journey (previews 1 and 2 joined)

`journey.html` is one scroll: the record, into its groove, the walls open out into the night road, and the sun at the end of the road is the record again. Then the jump, the guessing game, the crossing and the links.

`shared/disc.js` draws the record, `shared/road.js` the road, `shared/ui.js` holds the small helpers.
