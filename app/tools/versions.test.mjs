import assert from "node:assert/strict";
import test from "node:test";

import { pageShown, versionBeside } from "../src/versionStep.ts";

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
