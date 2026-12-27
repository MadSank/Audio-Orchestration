// The phone's "Font size" at its largest: typed text must not be cut off by its own box.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const src = path.resolve(import.meta.dirname, "../src");
const files = fs.readdirSync(src, { recursive: true }).map(String).filter((f) => f.endsWith(".tsx"));

test("every text box limits how far its text grows, and none has a fixed height", () => {
  for (const f of files) {
    const text = fs.readFileSync(path.join(src, f), "utf8");
    for (const box of text.match(/<TextInput\b(?:=>|[^>])*>/g) ?? []) assert.match(box, /maxFontSizeMultiplier=/, `${f}: ${box.slice(0, 60)}`);
    assert.doesNotMatch(text, /\b\w*[iI]nput: \{[^}]*\bheight:/, `${f}: use minHeight for a text box`);
  }
});
