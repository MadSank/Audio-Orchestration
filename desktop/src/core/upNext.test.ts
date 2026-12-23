import { expect, test } from "vitest";

import { insertNext } from "./upNext";

const q = ["a", "b", "c", "d"].map((file) => ({ file }));

test("insertNext: the song comes right after the one playing", () => {
  expect(insertNext(q, 1, { file: "x" }).map((t) => t.file)).toEqual(["a", "b", "x", "c", "d"]);
});

test("insertNext: a song already in the queue moves up rather than playing twice", () => {
  expect(insertNext(q, 0, { file: "d" }).map((t) => t.file)).toEqual(["a", "d", "b", "c"]);
  expect(insertNext(q, 3, { file: "b" }).map((t) => t.file)).toEqual(["a", "c", "d", "b"]);
});

test("insertNext: the song playing itself, or an empty queue", () => {
  expect(insertNext(q, 1, { file: "b" }).map((t) => t.file)).toEqual(["a", "b", "c", "d"]);
  expect(insertNext([], -1, { file: "x" }).map((t) => t.file)).toEqual(["x"]);
});

test("insertNext: after the picks already waiting, so they play in the order picked", () => {
  expect(insertNext(q, 1, { file: "x" }, 1).map((t) => t.file)).toEqual(["a", "b", "c", "x", "d"]);
  expect(insertNext(q, 1, { file: "x" }, 9).map((t) => t.file)).toEqual(["a", "b", "c", "d", "x"]); // never past the end
});
