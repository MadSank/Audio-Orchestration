import { expect, test } from "vitest";

import { heard, readHeard } from "./history";

test("heard: newest first, a song heard again moves to the front, at most 20", () => {
  let h = heard([], { file: "a.mp3", at: 1 });
  h = heard(h, { file: "b.mp3", at: 2 });
  h = heard(h, { file: "a.mp3", at: 3 });
  expect(h).toEqual([{ file: "a.mp3", at: 3 }, { file: "b.mp3", at: 2 }]);
  for (let i = 0; i < 30; i++) h = heard(h, { file: `${i}.mp3`, at: 10 + i });
  expect(h).toHaveLength(20);
  expect(h[0].file).toBe("29.mp3");
});

test("readHeard: a broken or foreign saved value reads as nothing", () => {
  expect(readHeard("not json")).toEqual([]);
  expect(readHeard('{"a":1}')).toEqual([]);
  expect(readHeard('[{"file":"a.mp3","at":5},{"file":3},null]')).toEqual([{ file: "a.mp3", at: 5 }]);
});
