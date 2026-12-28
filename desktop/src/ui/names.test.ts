import { expect, test } from "vitest";
import { canStart, mainVersion, matchesSearch, speedLabel, unshownPins } from "./names";

const group = {
  name: "Silvr Kidd - Breeze",
  versions: [
    { title: "Silvr Kidd - Breeze", file: "Silvr Kidd - Breeze.mp3" },
    { title: "Breeze slowed", file: "edits/Breeze (slowed + reverb).mp3" },
  ],
};

test("search matches the group's name, case-insensitively", () => {
  expect(matchesSearch(group, "BREEZE")).toBe(true);
  expect(matchesSearch(group, "golden")).toBe(false);
});

test("search matches any version's title or file name", () => {
  expect(matchesSearch(group, "slowed")).toBe(true);
  expect(matchesSearch(group, "reverb")).toBe(true);
});

test("an empty search matches everything", () => {
  expect(matchesSearch(group, "   ")).toBe(true);
});

test("Speed's word", () => {
  expect(speedLabel({ name: "Normal" })).toBe("Speed");
  expect(speedLabel({ name: "Nightcore" })).toBe("Nightcore"); // its name only, as on the phone (owner, 2026-12-09)
  expect(speedLabel({ name: "Slowed" })).toBe("Slowed"); // chosen, on a file that is slowed already
});

test("the search finds accents typed plainly, and words in any order, as on the phone", () => {
  const song = { name: "Indila - Dernière Danse", versions: [{ title: "Indila - Dernière Danse", file: "Indila - Dernière Danse.mp3", version: "nightcore" }] };
  expect(matchesSearch(song, "derniere")).toBe(true);
  expect(matchesSearch(song, "danse indila")).toBe(true);
  expect(matchesSearch(song, "danse nightcore")).toBe(true);
  expect(matchesSearch(song, "danse breeze")).toBe(false);
});

test("a song's own row stands for its original, or a version that has been read when the original hasn't", () => {
  const v = (version: string, id: string) => ({ version, id });
  expect(mainVersion({ versions: [v("slowed", "s"), v("original", "o")] }).id).toBe("o");
  expect(mainVersion({ versions: [v("original", ""), v("slowed", "s")] }).id).toBe("s");
  expect(mainVersion({ versions: [v("slowed", ""), v("original", "")] }).version).toBe("original");
});

test("Re-plan stays on during a ride, after a refused plan and with nothing pinned", () => {
  expect(canStart({ playing: true, error: "Slot 3 is taken", asked: 0 })).toBe(true);
  expect(canStart({ playing: false, error: null, asked: 1 })).toBe(true);
  expect(canStart({ playing: false, error: null, asked: 0 })).toBe(false);
  expect(canStart({ playing: false, error: "Slot 3 is taken", asked: 1 })).toBe(false);
});

test("the plan's pins that its rows don't show are listed, so a refused or waiting one can be taken off", () => {
  const ids: Record<string, string> = { a: "1", b: "2", c: "3" };
  const idOf = (f: string) => ids[f];
  const rows = [{ slot: 1, track: "1", pinned: true }, { slot: 2, track: "9", pinned: false }, { slot: 3, track: "2", pinned: true }];
  const pins = new Map([[1, "a"], [3, "b"], [5, "c"]]);
  expect(unshownPins(pins, rows, idOf, 0)).toEqual([[5, "c"]]);
  expect(unshownPins(pins, [], idOf, 0)).toEqual([[1, "a"], [3, "b"], [5, "c"]]); // refused from the start
  expect(unshownPins(pins, [], idOf, 3)).toEqual([[5, "c"]]); // slots already played don't count
  expect(unshownPins(new Map([[4, "gone"]]), rows, idOf, 0)).toEqual([[4, "gone"]]); // its file left the folder
});
