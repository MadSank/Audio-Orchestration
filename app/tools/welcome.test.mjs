// The welcome screen stays until there is a song to play. Versions doesn't ask for a tap on a record with no rings.
import { test } from "node:test";
import assert from "node:assert/strict";
import { homeReady } from "../src/ready.ts";
import { ringsNote } from "../src/versionStep.ts";

test("opened with a folder that holds no songs: the welcome again", () => assert.equal(homeReady(true, true, 0), false));
test("opened with songs: home", () => assert.equal(homeReady(true, true, 12), true));
test("songs turn up later (chosen, or copied in): home", () => assert.equal(homeReady(false, false, 1), true));
test("no songs yet on the welcome: it stays", () => assert.equal(homeReady(false, false, 0), false));
test("a rescan that finds nothing doesn't throw anyone off the screen they're on", () => assert.equal(homeReady(true, false, 0), true));
test("no rings, no tapping", () => {
  assert.match(ringsNote(0), /Play a song/);
  assert.match(ringsNote(3), /Tap a ring/);
});
