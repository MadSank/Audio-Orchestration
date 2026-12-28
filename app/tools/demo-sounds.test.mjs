// The website's demo (web/main.js) picks the app's own sounds on Next x3, as far as a change of speed goes.
// Here and not in the website's tests: those also run on main, where the phone app may be older.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("the demo's sounds are the app's first ones, in its order", () => {
  const kt = read("../modules/saics-player/android/src/main/java/com/saics/player/engine/Speed.kt");
  const app = [...kt.matchAll(/Choice\("([^"]+)", ([\d.]+)f/g)].slice(0, 4).map((m) => [Number(m[2]), m[1]]);
  assert.equal(app.length, 4);
  assert.deepEqual(JSON.parse(/const SPEEDS = (\[\[.*?\]\]);/.exec(read("../../web/main.js"))[1]), app);
});
