import { expect, test } from "vitest";
import { inOrder, pickedFirst } from "./picked";

const t = (file: string, group = "") => ({ file, group });

test("the picked song plays first, then the ride", () => {
  expect(pickedFirst([t("a"), t("b"), t("c")], t("b")).map((x) => x.file)).toEqual(["b", "a", "c"]);
});

test("other versions of the picked song leave the ride", () => {
  expect(pickedFirst([t("a1", "A"), t("b", "B"), t("c")], t("a2", "A")).map((x) => x.file)).toEqual(["a2", "b", "c"]);
});

const v = (file: string, group: string, version = "original") => ({ file, group, version });
const A = { versions: [v("a-slow", "A", "slowed_reverb"), v("a", "A")] };
const B = { versions: [v("b", "B")] };
const C = { versions: [v("c", "C")] };

test("in order: the crate's order, each song's original", () => {
  expect(inOrder([A, B, C]).map((x) => x.file)).toEqual(["a", "b", "c"]);
});

test("in order: from the picked song on, round to the start", () => {
  expect(inOrder([A, B, C], B.versions[0]).map((x) => x.file)).toEqual(["b", "c", "a"]);
});

test("in order: the picked version plays, not the original", () => {
  expect(inOrder([A, B, C], A.versions[0]).map((x) => x.file)).toEqual(["a-slow", "b", "c"]);
});

test("in order: a picked song outside the list goes first", () => {
  expect(inOrder([B, C], v("z", "Z")).map((x) => x.file)).toEqual(["z", "b", "c"]);
});

test("in order: a song with no original plays its first version", () => {
  expect(inOrder([{ versions: [v("d-fast", "D", "sped_up")] }]).map((x) => x.file)).toEqual(["d-fast"]);
});

test("in order: empty groups don't shift the start", () => {
  expect(inOrder([{ versions: [] }, { versions: [] }, A, B, C], A.versions[1]).map((x) => x.file)).toEqual(["a", "b", "c"]);
});
