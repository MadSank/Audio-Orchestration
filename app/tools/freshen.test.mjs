// Opening the app looks whether songs came or went in the music folder, and rescans only then.
import { test } from "node:test";
import assert from "node:assert/strict";
import { freshen, LOOK_EVERY_MS } from "../src/freshen.ts";

const player = (changed, calls) => ({
  getFolder: () => "content://x/tree/Music",
  folderChanged: async () => (calls.push("look"), changed),
  scanLibrary: async () => (calls.push("scan"), []),
});

test("nothing came or went: no scan", async () => {
  const calls = [];
  assert.equal(await freshen(player(false, calls), 1e9), false);
  assert.deepEqual(calls, ["look"]);
});
test("a song came or went: scanned once", async () => {
  const calls = [];
  assert.equal(await freshen(player(true, calls), 2e9), true);
  assert.deepEqual(calls, ["look", "scan"]);
});
test("switching apps back and forth doesn't look each time", async () => {
  const calls = [];
  await freshen(player(false, calls), 3e9);
  await freshen(player(false, calls), 3e9 + LOOK_EVERY_MS - 1);
  assert.deepEqual(calls, ["look"]);
  await freshen(player(false, calls), 3e9 + LOOK_EVERY_MS);
  assert.deepEqual(calls, ["look", "look"]);
});
test("no folder chosen, or one that can't be read: left alone", async () => {
  const calls = [];
  assert.equal(await freshen({ ...player(true, calls), getFolder: () => null }, 4e9), false);
  assert.deepEqual(calls, []);
  assert.equal(await freshen({ ...player(true, calls), folderChanged: async () => { throw new Error("gone"); } }, 5e9), false);
  assert.deepEqual(calls, []);
});
