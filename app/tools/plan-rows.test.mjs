// The Jukebox plan: a pinned song had about nine letters of room beside its three buttons.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const plan = readFileSync(new URL("../src/app/plan.tsx", import.meta.url), "utf8");

test("a pinned row's buttons are under its text, not beside it", () => {
  const row = plan.slice(plan.indexOf("renderItem={({ item, index })"));
  const text = row.slice(row.indexOf("<View style={{ flex: 1 }}>"));
  let depth = 0, end = 0;
  for (const m of text.matchAll(/<View\b[^>]*>|<\/View>/g)) {
    depth += m[0] === "</View>" ? -1 : 1;
    if (!depth) { end = m.index; break; }
  }
  assert.ok(text.slice(0, end).includes("s.moves"), "‹ › × take the title's width");
});

test("every title in the plan may take two lines", () => {
  for (const m of plan.matchAll(/<Head [^\n]*displayName\([^\n]*/g)) assert.match(m[0], /numberOfLines=\{2\}/);
});
