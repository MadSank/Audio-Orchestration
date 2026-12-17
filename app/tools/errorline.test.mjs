// errorVisible: a spoken error shows for ERROR_SHOW_MS, unless the owner tapped it away.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// ErrorLine.tsx imports React Native; pull out the two pure exports and evaluate just those.
const src = readFileSync(new URL("../src/ErrorLine.tsx", import.meta.url), "utf8");
const ms = Number(src.match(/ERROR_SHOW_MS = (\d+)/)[1]);
const body = src.match(/export function errorVisible\([^)]*\): boolean \{([\s\S]*?)\n\}/)[1];
const errorVisible = new Function("error", "now", "dismissedAt", "ERROR_SHOW_MS", body);
const show = (e, now, d) => errorVisible(e, now, d, ms);

test("no error, nothing shows", () => assert.equal(show(null, 1000, 0), false));
test("a fresh error shows", () => assert.equal(show({ text: "x", at: 1000 }, 1500, 0), true));
test("it hides after the show time", () => assert.equal(show({ text: "x", at: 1000 }, 1000 + ms, 0), false));
test("a dismissed error stays hidden", () => assert.equal(show({ text: "x", at: 1000 }, 1500, 1000), false));
test("a newer error shows after a dismiss", () => assert.equal(show({ text: "y", at: 2000 }, 2500, 1000), true));
