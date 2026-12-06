import { expect, test } from "vitest";
import { matchesSearch } from "./names";

const group = {
  name: "24kGoldn - Mood",
  versions: [
    { title: "24kGoldn - Mood", file: "24kGoldn - Mood.mp3" },
    { title: "Mood slowed", file: "edits/Mood (slowed + reverb).mp3" },
  ],
};

test("search matches the group's name, case-insensitively", () => {
  expect(matchesSearch(group, "MOOD")).toBe(true);
  expect(matchesSearch(group, "golden")).toBe(false);
});

test("search matches any version's title or file name", () => {
  expect(matchesSearch(group, "slowed")).toBe(true);
  expect(matchesSearch(group, "reverb")).toBe(true);
});

test("an empty search matches everything", () => {
  expect(matchesSearch(group, "   ")).toBe(true);
});
