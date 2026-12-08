import { expect, test } from "vitest";
import { matchesSearch } from "./names";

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
