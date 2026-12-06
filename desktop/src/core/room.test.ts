import { describe, expect, test } from "vitest";
import { armAngle, countsAsPlayed, nextPlays, PlayCounter, sleeveColour, SLEEVES, coverFileFor, fillCubbies, fitCover, parseCoverIndex, shelfPicks, toScreen } from "./room";

describe("fitCover", () => {
  test("a 16:9 window fills by height on the room picture", () => {
    const f = fitCover(1920, 1080, 1376, 768, 0.45);
    expect(f.scale).toBeCloseTo(1080 / 768, 3);
    expect(f.offY).toBeCloseTo(0, 3);
    const c = toScreen(f, 1376, 768, 0.5, 0.5);
    expect(Math.abs(c.x - 960)).toBeLessThan(20);
    expect(c.y).toBeCloseTo(540, 0);
  });

  test("an ultra-wide window fills by width and centres vertically", () => {
    const f = fitCover(2560, 1080, 1376, 768, 0.45);
    expect(f.scale).toBeCloseTo(2560 / 1376, 3);
    expect(f.offY).toBeLessThan(0);
    expect(toScreen(f, 1376, 768, 0.5, 0.5).y).toBeCloseTo(540, 0);
  });

  test("a square window keeps the anchor in view", () => {
    const f = fitCover(1000, 1000, 1376, 768, 0.45);
    expect(f.scale).toBeCloseTo(1000 / 768, 3);
    const a = toScreen(f, 1376, 768, 0.45, 0.5);
    expect(a.x).toBeGreaterThan(0);
    expect(a.x).toBeLessThan(1000);
  });
});

test("a song counts as played after 30 s, or half of a short one", () => {
  expect(countsAsPlayed(29, 200)).toBe(false);
  expect(countsAsPlayed(30, 200)).toBe(true);
  expect(countsAsPlayed(25, 40)).toBe(true);
  expect(countsAsPlayed(19, 40)).toBe(false);
});

describe("shelfPicks", () => {
  test("most played, then liked, then the queue", () => {
    expect(shelfPicks(["a", "b", "c", "d"], { c: 3, a: 1 }, new Set(["d"]), ["b", "a"], 3)).toEqual(["c", "a", "d"]);
  });
  test("a small library with no history still fills, each song once", () => {
    const p = shelfPicks(["a", "b", "c"], {}, new Set(), ["b"], 10);
    expect(p).toHaveLength(3);
    expect(new Set(p).size).toBe(3);
    expect(p[0]).toBe("b");
  });
});

test("covers: a track without its own entry uses its group's", () => {
  const ix = parseCoverIndex(JSON.stringify({ t1: { file: "g1.jpg", source: "itunes" }, t9: { file: null, source: "none" } }));
  const tracks = [{ id: "t1", group: "g1" }, { id: "t2", group: "g1" }, { id: "t3", group: "g3" }];
  expect(coverFileFor(tracks[1], tracks, ix)).toBe("g1.jpg");
  expect(coverFileFor(tracks[2], tracks, ix)).toBeNull();
  expect(ix.has("t9")).toBe(false);
  expect(parseCoverIndex(null).size).toBe(0);
});

test("cubbies fill in order up to each cap", () => {
  expect(fillCubbies(["a", "b", "c", "d", "e"], [2, 2])).toEqual([["a", "b"], ["c", "d"]]);
});

test("the tonearm moves in with the song and lifts when paused", () => {
  expect(armAngle(0, false)).toBe(0);
  expect(armAngle(1, false)).toBe(22);
  expect(armAngle(2, false)).toBe(22);
  expect(armAngle(0.5, true)).toBe(5);
});

test("a song without a cover gets the same sleeve colour every time, from the palette", () => {
  expect(sleeveColour("g1")).toBe(sleeveColour("g1"));
  expect(SLEEVES).toContain(sleeveColour("anything at all"));
  expect(new Set(["a", "b", "c", "d", "e", "f", "g", "h"].map(sleeveColour)).size).toBeGreaterThan(2);
});

describe("PlayCounter", () => {
  test("counts a song once it has played long enough, once per start", () => {
    const c = new PlayCounter();
    const counted: string[] = [];
    for (let i = 0; i < 40; i++) {
      const k = c.add("a", 1, 200);
      if (k) counted.push(k);
    }
    expect(counted).toEqual(["a"]);
  });
  test("a new song starts its own count; coming back to one counts it again", () => {
    const c = new PlayCounter();
    expect(c.add("a", 29, 200)).toBeNull();
    expect(c.add("b", 29, 200)).toBeNull(); // a's 29 s don't carry over
    expect(c.add("b", 1, 200)).toBe("b");
    expect(c.add("a", 30, 200)).toBe("a");
  });
  test("plays are kept as counts per song", () => {
    expect(nextPlays({ a: 2 }, "a")).toEqual({ a: 3 });
    expect(nextPlays({}, "b")).toEqual({ b: 1 });
  });
});

test("a face-out record takes the room of several spines in its cubby", () => {
  const cost = (k: string) => (k === "b" ? 3 : 1);
  expect(fillCubbies(["a", "b", "c", "d", "e"], [3, 4], cost)).toEqual([["a"], ["b", "c"]]);
  expect(fillCubbies(["a", "b", "c"], [4, 4], cost)).toEqual([["a", "b"], ["c"]]);
});
