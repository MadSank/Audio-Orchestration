import { existsSync } from "node:fs";
import { expect, it } from "vitest";

// The room redesign deleted these, and the look that uses them came back without them (2026-12-08 to 12-23).
it("the hand that moves the record and carries song changes is there to be shown", () => {
  for (const f of ["hand1", "grip0", "grip1", "grip2"]) expect(existsSync(new URL(`../../public/hand/${f}.webp`, import.meta.url)), f).toBe(true);
});
