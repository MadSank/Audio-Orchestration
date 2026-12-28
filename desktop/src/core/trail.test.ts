import { describe, expect, it } from "vitest";
import { Trail } from "./trail";

/** The same checks as the phone's TrailTest.kt. */
const yes = () => true;
const trail = (...s: string[]) => {
  const t = new Trail<string>((x) => x.split("/")[0]);
  s.forEach((x) => t.arrived(x));
  return t;
};

describe("the songs played, for Previous", () => {
  it("goes back through the songs played, not the queue", () => {
    const t = trail("a", "b", "c");
    expect(t.back(yes)).toBe("b");
    t.arrived("b");
    expect(t.back(yes)).toBe("a");
    t.arrived("a");
    expect(t.back(yes)).toBeNull(); // the first song: the caller restarts it
    t.arrived("d"); // on from there: the way back is the new one
    expect(t.back(yes)).toBe("a");
  });

  it("doesn't take a restart or another version for another song", () => {
    expect(trail("a", "b", "b", "b/vinyl").back(yes)).toBe("a");
    expect(trail("a", "a/vinyl", "b").back(yes)).toBe("a/vinyl"); // as it was last heard
  });

  it("passes songs that can't play", () => {
    const ok = (s: string) => s !== "bad";
    expect(trail("a", "bad", "c").back(ok)).toBe("a");
    expect(trail("bad", "c").back(ok)).toBeNull();
    expect(trail().back(yes)).toBeNull();
  });

  it("loses only one step when a song gone back to never arrives", () => {
    const t = trail("a", "b", "c");
    expect(t.back(yes)).toBe("b");
    expect(t.back((s) => s !== "b")).toBe("a"); // b didn't open, c plays on
  });

  it("keeps a short trail on a long ride", () => {
    const t = trail(...Array.from({ length: 500 }, (_, i) => `s${i}`));
    for (let i = 498; i >= 500 - Trail.KEPT; i--) {
      expect(t.back(yes)).toBe(`s${i}`);
      t.arrived(`s${i}`);
    }
    expect(t.back(yes)).toBeNull();
  });
});
