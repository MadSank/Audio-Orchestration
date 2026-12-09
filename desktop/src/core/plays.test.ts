import { describe, expect, test } from "vitest";
import { countsAsPlayed, mostPlayed, nextPlays, PlayCounter, rarelyPlayed } from "./plays";

test("a song counts as played after 30 s, or half of a short one", () => {
  expect(countsAsPlayed(29, 200)).toBe(false);
  expect(countsAsPlayed(30, 200)).toBe(true);
  expect(countsAsPlayed(25, 40)).toBe(true);
  expect(countsAsPlayed(19, 40)).toBe(false);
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



test("mostPlayed: the most played first, ties by name, at most n, never a song played 0 times", () => {
  const plays = { b: 3, a: 3, c: 5, d: 1, z: 0 };
  expect(mostPlayed(plays, 3)).toEqual([["c", 5], ["a", 3], ["b", 3]]);
  expect(mostPlayed(plays, 10).map(([k]) => k)).toEqual(["c", "a", "b", "d"]);
  expect(mostPlayed({}, 5)).toEqual([]);
});

test("rarelyPlayed: the least played share of the songs, at least a minimum, never played first", () => {
  const keys = ["a", "b", "c", "d", "e", "f"];
  const plays = { a: 5, b: 0, c: 2, d: 9, e: 1 }; // f never played
  expect([...rarelyPlayed(keys, plays, 0.34, 1)].sort()).toEqual(["b", "f"]);
  expect([...rarelyPlayed(keys, plays, 0.34, 4)].sort()).toEqual(["b", "c", "e", "f"]);
  expect(rarelyPlayed([], plays, 0.3, 12).size).toBe(0);
});
