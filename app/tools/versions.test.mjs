import assert from "node:assert/strict";
import test from "node:test";

import { versionBeside } from "../src/versionStep.ts";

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
