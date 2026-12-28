import { expect, test } from "vitest";
import { heardNote, lineAt, lyricFile, modeLabel, nextMode, parseLrc, type LyricKind } from "./lrc";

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

test("nextMode cycles orig, roman, en, off", () => {
  const all = new Set<LyricKind>(["orig", "roman", "en"]);
  expect(nextMode("orig", all)).toBe("roman");
  expect(nextMode("roman", all)).toBe("en");
  expect(nextMode("en", all)).toBe("off");
  expect(nextMode("off", all)).toBe("orig");
});

test("nextMode skips kinds a song lacks", () => {
  expect(nextMode("roman", new Set<LyricKind>(["orig", "roman"]))).toBe("off");
  expect(nextMode("orig", new Set<LyricKind>(["orig"]))).toBe("off");
  expect(nextMode("orig", new Set<LyricKind>(["orig", "en"]))).toBe("en");
});

test("lyricFile names", () => {
  expect(lyricFile("ab12cd34", "en")).toBe("ab12cd34.en.lrc");
  expect(lyricFile("ab12cd34", "roman")).toBe("ab12cd34.roman.lrc");
  expect(lyricFile("ab12cd34", "orig")).toBe("ab12cd34.lrc");
});

test("modeLabel", () => {
  expect(modeLabel("orig")).toBe("Lyrics");
  expect(modeLabel("roman")).toBe("Romanised");
  expect(modeLabel("en")).toBe("English");
  expect(modeLabel("off")).toBe("Lyrics");
});

test("old Mac files: lines end in a lone CR", () => {
  expect(parseLrc("[00:01.00]a\r[00:02.00]b")).toEqual([
    { t: 1, line: "a" },
    { t: 2, line: "b" },
  ]);
});

test("word-by-word stamps (<mm:ss.xx>) are dropped, the line is kept", () => {
  expect(parseLrc("[00:01.00]<00:01.00>he <00:01.50>llo <00:02.00>")).toEqual([{ t: 1, line: "he llo" }]);
});

test("lyrics the PC wrote down by ear say so, and the mark is not a line", () => {
  const text = "[by:heard by SAICS]\n[00:01.00]a\n";
  expect(heardNote(text)).toBe("heard by SAICS");
  expect(heardNote("[by:partly heard by SAICS]\n[00:01.00]a\n")).toBe("partly heard by SAICS");
  expect(parseLrc(text)).toEqual([{ t: 1, line: "a" }]);
  expect(heardNote("[by:someone]\n[00:01.00]a\n")).toBe("");
});
