// The website's speeds (desktop/src/core/speed.ts) are the phone's first four (Speed.kt), limits and reference tempo included.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");

test("the website's speeds are the phone's", () => {
  const kt = read("../modules/saics-player/android/src/main/java/com/saics/player/engine/Speed.kt");
  const ts = read("../../desktop/src/core/speed.ts");
  const phone = [...kt.matchAll(/Choice\("([^"]+)", ([\d.]+)f, ([\d.]+)f, ([\d.]+)f/g)].slice(0, 4).map((m) => [m[1], ...m.slice(2).map(Number)]);
  const web = [...ts.matchAll(/\{ name: "([^"]+)", rate: ([\d.]+), low: ([\d.]+), high: ([\d.]+) \}/g)].map((m) => [m[1], ...m.slice(2).map(Number)]);
  assert.equal(phone.length, 4);
  assert.deepEqual(web, phone);
  assert.equal(Number(/REF_BPM = ([\d.]+)/.exec(ts)[1]), Number(/REF_BPM = ([\d.]+)/.exec(kt)[1]));
});
