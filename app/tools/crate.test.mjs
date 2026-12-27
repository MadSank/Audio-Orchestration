import assert from "node:assert/strict";
import { test } from "node:test";

import { songMatches, sorted } from "../src/crate.ts";

const v = (title, more = {}) => ({ title, version: "original", file: `${title}.mp3`, camelot: "", bpm: 0, trackId: "", ...more });
const g = (name, ...versions) => ({ id: name, name, versions });

test("search: accents and case don't matter, words in any order, every version counts", () => {
  const song = g("École du soir", v("École du soir", { camelot: "8A", bpm: 121.6 }), v("Ecole (slowed + reverb)", { version: "slowed+reverb" }));
  assert.equal(songMatches(song, "soir ECOLE"), true);
  assert.equal(songMatches(song, "slowed"), true);
  assert.equal(songMatches(song, "8a 122"), true);
  assert.equal(songMatches(song, "ecole matin"), false);
  assert.equal(songMatches(song, "  "), true);
});

test("by key and by tempo: songs not read yet go last, not first", () => {
  const list = [g("new", v("new")), g("ten", v("ten", { camelot: "10A", bpm: 90, trackId: "1" })), g("two", v("two", { camelot: "2B", bpm: 140, trackId: "2" }))];
  assert.deepEqual(sorted(list, "key").map((x) => x.name), ["two", "ten", "new"]);
  assert.deepEqual(sorted(list, "tempo").map((x) => x.name), ["ten", "two", "new"]);
  assert.deepEqual(sorted(list, "pending").map((x) => x.name), ["new"]);
  assert.deepEqual(sorted(list, "all"), list);
});
