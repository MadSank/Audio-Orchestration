import { expect, test } from "vitest";
import { pickedFirst } from "./picked";

const t = (file: string, group = "") => ({ file, group });

test("the picked song plays first, then the ride", () => {
  expect(pickedFirst([t("a"), t("b"), t("c")], t("b")).map((x) => x.file)).toEqual(["b", "a", "c"]);
});

test("other versions of the picked song leave the ride", () => {
  expect(pickedFirst([t("a1", "A"), t("b", "B"), t("c")], t("a2", "A")).map((x) => x.file)).toEqual(["a2", "b", "c"]);
});
