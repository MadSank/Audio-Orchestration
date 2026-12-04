import { expect, test } from "vitest";
import { lineAt, parseLrc } from "./lrc";

test("offset and multiple stamps", () => {
  expect(parseLrc("[offset:+500]\n[00:10.00][00:20.50]Hello")).toEqual([
    { t: 9.5, line: "Hello" },
    { t: 20, line: "Hello" },
  ]);
});

test("tags, blank breaks, odd stamp formats, never before 0", () => {
  const l = parseLrc("[ar:X]\nplain\n[01:02.345] a \n[00:03]b\n[00:04:50]\n");
  expect(l).toEqual([
    { t: 3, line: "b" },
    { t: 4.5, line: "" },
    { t: 62.345, line: "a" },
  ]);
  expect(parseLrc("[offset:+3000]\n[00:01.00]x")).toEqual([{ t: 0, line: "x" }]);
  expect(parseLrc("[offset:-1000]\r\n[00:01.00]x")).toEqual([{ t: 2, line: "x" }]);
});

test("lineAt goes backwards after a jump", () => {
  const l = parseLrc("[00:01.00]a\n[00:05.00]b\n[00:09.00]c");
  expect(lineAt(l, 9.5)).toBe(2);
  expect(lineAt(l, 4.9)).toBe(0);
  expect(lineAt(l, 0.5)).toBe(-1);
  expect(lineAt(l, 5)).toBe(1);
  expect(lineAt([], 3)).toBe(-1);
});
