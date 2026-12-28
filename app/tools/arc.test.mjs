import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const fn = (p) => /export function arcTime[\s\S]*?\n}/.exec(readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n"))?.[0];

test("the Tempo arc's time reads the same on the phone and the PC, and both use it", () => {
  assert.ok(fn("../src/arc.ts"));
  assert.equal(fn("../src/arc.ts"), fn("../../desktop/src/core/arc.ts"));
  assert.match(readFileSync(new URL("../src/app/now-playing.tsx", import.meta.url), "utf8"), /arcTime\(state\.arc\.played, state\.arc\.minutes\)/);
});
