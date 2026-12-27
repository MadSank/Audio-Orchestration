import assert from "node:assert/strict";
import test from "node:test";

import { pageShown, rings, versionBeside } from "../src/versionStep.ts";

const list = [{ uri: "a" }, { uri: "b" }, { uri: "c" }];

test("TalkBack's swipe goes one version on or back, and stops at the ends", () => {
  assert.equal(versionBeside(list, "a", 1), "b");
  assert.equal(versionBeside(list, "b", -1), "a");
  assert.equal(versionBeside(list, "c", 1), null);
  assert.equal(versionBeside(list, "a", -1), null);
});

test("nothing playing: nowhere to go", () => {
  assert.equal(versionBeside(list, undefined, 1), null);
  assert.equal(versionBeside([], "a", 1), null);
});

test("a song with fewer versions never leaves the record on a page that isn't there", () => {
  assert.equal(pageShown(1, 9, 6), 1);
  assert.equal(pageShown(1, 4, 6), 0);
  assert.equal(pageShown(2, 9, 6), 1);
  assert.equal(pageShown(0, 0, 6), 0);
});

const files = [{ uri: "a", version: "original" }, { uri: "b", version: "cover" }];
const sounds = [{ uri: "sound:1", version: "Slowed" }, { uri: "sound:2", version: "8D" }];

test("the record: the song's files, then the sounds made from it", () => {
  assert.deepEqual(rings(files, sounds, 2, 0), { list: [...files, ...sounds], current: "b" });
});

test("with a sound on, its ring is the one lit", () => {
  assert.equal(rings(files, sounds, 1, 2).current, "sound:2");
});

test("nothing playing: an empty record; an older player without sounds: just the files", () => {
  assert.deepEqual(rings([], sounds, 0, 0), { list: [], current: undefined });
  assert.deepEqual(rings(files, undefined, 1, undefined), { list: files, current: "a" });
});
