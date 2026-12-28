import { expect, test } from "vitest";

import { arcBpm, arcPool, arcTime } from "./arc";

test("arcBpm: calm at the start, the peak in the middle stretch, calm again at the end", () => {
  const at = (f: number) => arcBpm(f * 3600, 3600, 80, 140);
  expect(at(0)).toBe(80);
  expect(at(0.2)).toBeCloseTo(110); // half way up (the climb takes the first 40 %)
  expect(at(0.4)).toBe(140);
  expect(at(0.55)).toBe(140); // the peak holds to 70 %
  expect(at(0.85)).toBeCloseTo(110);
  expect(at(1)).toBe(80);
  expect(at(1.5)).toBe(80); // after the length: stays calm
});

test("arcPool: the songs nearest the target tempo, at least a few, never fewer than asked", () => {
  const songs = [
    { id: "a", bpm: 76 }, { id: "b", bpm: 90 }, { id: "c", bpm: 100 }, { id: "d", bpm: 120 }, { id: "e", bpm: 140 }, { id: "x", bpm: 0 },
  ];
  expect([...arcPool(songs, 100, 3)].sort()).toEqual(["b", "c", "d"]);
  expect([...arcPool(songs, 140, 2)].sort()).toEqual(["a", "e"]); // 76 in double time is 152, nearer than 120
  expect(arcPool(songs, 100, 3).has("x")).toBe(false); // no tempo: left out
  // Everything within 6 BPM joins even past the minimum.
  expect([...arcPool([...songs, { id: "c2", bpm: 104 }, { id: "c3", bpm: 97 }], 100, 1)].sort()).toEqual(["c", "c2", "c3"]);
});

test("arcBpm: a half-time / double-time reading counts as the same pace", () => {
  const songs = [{ id: "slow", bpm: 70 }, { id: "fast", bpm: 175 }, { id: "far", bpm: 110 }];
  expect([...arcPool(songs, 140, 1)]).toEqual(["slow"]); // 70 ×2 = 140
});

// The pool moves while a song plays (Tempo arc): the walk's stored fallback must keep to the new pool.
import type { Section } from "./bundle";
import { makeTrack, MixWalk, type GraphTrack, type PortalGraph } from "./mixWalk";
import { Rng } from "./rng";

test("a cut keeps to the pool as it is now, not as it was when the song began", () => {
  const kinds = Array.from({ length: 5 }, (_, i) => (i % 2 === 1 ? "chorus" : "verse"));
  const secs: Section[] = Array.from({ length: 5 }, (_, i) => ({ startBar: i * 16, endBar: i * 16 + 16, group: i }));
  const barT = Array.from({ length: 81 }, (_, i) => i * 2);
  const track = (id: string): GraphTrack =>
    makeTrack({ id, file: `${id}.mp3`, group: id, bpm: 120, camelot: "8A", sections: kinds, bars: 80, entries: [8, 0], breakExits: new Set(), portals: [], walkable: true });
  for (let seed = 1; seed <= 20; seed++) {
    const g: PortalGraph = new Map(["a", "b", "c"].map((id) => [id, track(id)]));
    const w = new MixWalk(g, new Rng(seed));
    w.pool = new Set(["a", "b", "c"]);
    w.enter(g.get("a")!, barT, secs, [], null, true, 0, null);
    const other = w.fallback === "b" ? "c" : "b";
    w.pool = new Set(["a", other]); // the arc moved on: the old fallback is out
    expect(w.newSong(4)?.to, `seed ${seed}`).toBe(other);
  }
});

test("arcTime: the minutes so far, and never more than the length", () => {
  expect(arcTime(0, 30)).toBe("0 of 30 min");
  expect(arcTime(29 * 60 + 59, 30)).toBe("29 of 30 min");
  expect(arcTime(30 * 60, 30)).toBe("30 min done, still calm"); // it goes on at its calm end
  expect(arcTime(47 * 60, 30)).toBe("30 min done, still calm");
});
