import { expect, test } from "vitest";

import { likeThis } from "./likeThis";

const s = (id: string, camelot: string, bpm: number) => ({ id, camelot, bpm });
const songs = [s("near", "8A", 122), s("nbr", "9A", 118), s("rel", "8B", 240), s("far", "8A", 150), s("clash", "3B", 120), s("none", "", 0)];

test("likeThis: a compatible key and a tempo within 8 % (half and double time count)", () => {
  expect([...likeThis(s("seed", "8A", 120), songs, 1)].sort()).toEqual(["nbr", "near", "rel"]);
});

test("likeThis: too few, so the nearest fill up to the minimum, compatible keys first", () => {
  expect([...likeThis(s("seed", "8A", 120), songs, 4)].sort()).toEqual(["far", "nbr", "near", "rel"]);
  expect(likeThis(s("seed", "8A", 120), songs, 9).has("none")).toBe(false); // no tempo: never
});
