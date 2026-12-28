import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

// Half a screen (960 px) hid the Crate and the Stations, with no way to reach them.
it("a narrow window still has the side panel", () => {
  const css = readFileSync(new URL("./styles.css", import.meta.url), "utf8");
  expect(css).not.toMatch(/\.side\s*\{[^}]*display:\s*none/);
});

// With the experiments on, "Hidden" was off the panel's edge at 1024 px, behind a sideways scrollbar.
it("the Crate's row of words wraps", () => {
  const css = readFileSync(new URL("./styles.css", import.meta.url), "utf8");
  expect(css).toMatch(/\.crate-modes\s*\{[^}]*flex-wrap:\s*wrap/);
});
