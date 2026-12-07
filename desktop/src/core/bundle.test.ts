import { describe, expect, it } from "vitest";
import { BUNDLE_SCHEMA, parseBundle } from "./bundle";

const ok = {
  schema: BUNDLE_SCHEMA, beats: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5, 4], downbeats: [0, 4, 8], sections: [{ start_bar: 0, end_bar: 2, group: 0 }],
  jumps: [{ from_bar: 1, to_bar: 0, score: 0.9, kind: "repeat", label: "A" }], outro_bar: null, loopable: true,
};
const parse = (o: object) => parseBundle(JSON.stringify({ ...ok, ...o }));

describe("a song's bundle from the folder", () => {
  it("reads a good one", () => {
    expect(parse({})?.downbeats).toEqual([0, 4, 8]);
  });

  it("plays the song plainly (null) when its beats or downbeats can't be bar times", () => {
    expect(parse({ downbeats: [0, 4, 99] })).toBeNull(); // past the last beat
    expect(parse({ downbeats: [0, 8, 4] })).toBeNull(); // backwards
    expect(parse({ beats: [0, 0.5, "x", 1.5, 2, 2.5, 3, 3.5, 4] })).toBeNull();
    expect(parse({ beats: [0, 0.5, 1, 0.2, 2, 2.5, 3, 3.5, 4] })).toBeNull(); // time going back
  });

  it("drops jumps and sections that point outside the song", () => {
    const b = parse({ jumps: [...ok.jumps, { from_bar: 50, to_bar: 0, score: 1, kind: "repeat", label: "B" }, { from_bar: 1, to_bar: -3, score: 1, kind: "repeat", label: "C" }] })!;
    expect(b.jumps.map((j) => j.label)).toEqual(["A"]);
    expect(parse({ sections: [{ start_bar: 0, end_bar: 2, group: 0 }, { start_bar: "a", end_bar: 9, group: 1 }] })!.sections).toHaveLength(1);
  });
});
