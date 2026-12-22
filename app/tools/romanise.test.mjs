// node --test tools/romanise.test.mjs   (Node 24 runs the .ts directly)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { indicToLatin, romanLines } from "../src/romanise.ts";

const text = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const golden = JSON.parse(text("../../engine/tests/golden/romanise_web.json"));

test("the phone spells lyrics by the website's rules (desktop/src/web/romanise.ts)", () => {
  assert.equal(text("../src/romanise.ts"), text("../../desktop/src/web/romanise.ts"));
  for (const [line, want] of golden.hi) assert.equal(indicToLatin(line, "hi"), want);
  for (const [line, want] of golden.te) assert.equal(indicToLatin(line, "te"), want);
});

test("Hindi and Telugu lyrics get English letters, line by line, at the same times", () => {
  const [hi, wantHi] = golden.hi[0];
  assert.deepEqual(romanLines([{ t: 1, line: hi }, { t: 2, line: "Hey, hey" }, { t: 3, line: "" }]), [
    { t: 1, line: wantHi },
    { t: 2, line: "Hey, hey" }, // already English: untouched
    { t: 3, line: "" },
  ]);
  const [te, wantTe] = golden.te[0];
  assert.equal(romanLines([{ t: 1, line: te }])[0].line, wantTe);
});

test("other songs get none: English needs none, Japanese needs a dictionary", () => {
  assert.equal(romanLines([{ t: 1, line: "Hello there" }]), null);
  assert.equal(romanLines([{ t: 1, line: "月を追いかける" }]), null);
  assert.equal(romanLines([]), null);
});
