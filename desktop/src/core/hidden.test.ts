import { expect, test } from "vitest";

import { hiddenSongs, notAgain, songKey } from "./hidden";

const t = (file: string, group = "") => ({ file, group });

test("notAgain: a hidden song leaves the pool with every version", () => {
  const pool = [t("a.mp3", "A"), t("a-slowed.mp3", "A"), t("b.mp3"), t("c.mp3", "C")];
  const hidden = new Set([songKey(t("a.mp3", "A")), songKey(t("b.mp3"))]);
  expect(notAgain(pool, hidden).map((x) => x.file)).toEqual(["c.mp3"]);
});

test("notAgain: a pool that would be empty keeps its songs (a station never goes silent)", () => {
  const pool = [t("a.mp3", "A")];
  expect(notAgain(pool, new Set(["A"])).map((x) => x.file)).toEqual(["a.mp3"]);
  expect(notAgain(pool, new Set())).toEqual(pool);
});

test("hiddenSongs: one row per hidden song, its original when it has one; songs gone from the library left out", () => {
  const tracks = [{ file: "a-slowed.mp3", group: "A", version: "slowed" }, { file: "a.mp3", group: "A", version: "original" }, { file: "b.mp3", group: "", version: "original" }, { file: "c.mp3", group: "", version: "original" }];
  expect(hiddenSongs(tracks, new Set(["A", "b.mp3", "gone"])).map((t) => t.file)).toEqual(["a.mp3", "b.mp3"]);
});
