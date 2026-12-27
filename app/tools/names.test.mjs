// node --test tools/names.test.mjs   (Node 24 runs the .ts directly)
import assert from "node:assert/strict";
import { test } from "node:test";

import { counted, versionLabel } from "../src/names.ts";

test("one of something is singular", () => {
  assert.equal(counted(1, "SONG"), "1 SONG");
  assert.equal(counted(0, "SONG"), "0 SONGS");
  assert.equal(counted(24, "version"), "24 versions");
});

test("a version's name has one space either side of its plus, however it is written", () => {
  assert.equal(versionLabel("slowed+reverb"), "Slowed + reverb");
  assert.equal(versionLabel("Slowed + reverb"), "Slowed + reverb");
});
