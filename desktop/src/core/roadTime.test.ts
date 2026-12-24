import { describe, expect, it } from "vitest";
import { beatAt, beatLines, fakeBeats, groupAt, ride } from "./roadTime";

const waltz = { beats: Array.from({ length: 13 }, (_, i) => 1 + i * 0.5), downbeats: [0, 3, 6, 9, 12] };

describe("the road's beats", () => {
  it("finds the beat between two beats, and carries on before the first and after the last", () => {
    expect(beatAt(waltz.beats, 1)).toBe(0);
    expect(beatAt(waltz.beats, 1.75)).toBeCloseTo(1.5);
    expect(beatAt(waltz.beats, 0.5)).toBeCloseTo(-1);
    expect(beatAt(waltz.beats, 8)).toBeCloseTo(14);
  });
  it("follows a song that speeds up", () => {
    expect(beatAt([0, 1, 1.5], 1.25)).toBeCloseTo(1.5);
  });
  it("draws the red line where a bar really starts: every third beat in a waltz", () => {
    expect(beatLines(waltz.downbeats, 0.5, 6).filter((l) => l.one).map((l) => l.beat)).toEqual([0, 3, 6]);
  });
  it("gives the lines ahead, and the one just gone, nearest first", () => {
    expect(beatLines([0, 4], 2.4, 3).map((l) => l.beat)).toEqual([2, 3, 4, 5]);
  });
  it("lands on a jump's downbeat at the same place on the road", () => {
    // from bar 3 (beat 9) to bar 1 (beat 3): the fraction of a beat is the same either side
    expect(beatAt(waltz.beats, waltz.beats[9]) % 1).toBeCloseTo(beatAt(waltz.beats, waltz.beats[3]) % 1);
  });
  it("still has a road for a song with no analysis, with no red lines to promise bars", () => {
    const f = fakeBeats(10);
    expect(beatAt(f.beats, 3)).toBeCloseTo(6);
    expect(beatLines(f.downbeats, 0, 5).some((l) => l.one)).toBe(false);
  });
  it("knows which part of the song a bar is in", () => {
    const s = [{ startBar: 0, endBar: 4, group: 2 }, { startBar: 4, endBar: 9, group: 0 }];
    expect(groupAt(s, 3)).toBe(2);
    expect(groupAt(s, 4)).toBe(0);
    expect(groupAt(s, 40)).toBeNull();
  });
});

describe("how far the road moves in a frame", () => {
  it("follows the song, and a jump doesn't jolt it", () => {
    expect(ride(10, 10.1, false, true, 0.016)).toBeCloseTo(0.1);
    expect(ride(10, 42, false, true, 0.016)).toBeCloseTo(0.032);
    expect(ride(10, 2, false, false, 0.016)).toBe(0);
  });
  it("follows the hand both ways, however fast", () => {
    expect(ride(10, 8.5, true, false, 0.016)).toBeCloseTo(-1.5);
    expect(ride(10, 14, true, false, 0.016)).toBeCloseTo(4);
  });
  it("stands still on the first frame of a song", () => {
    expect(ride(null, 30, true, true, 0.016)).toBe(0);
  });
});
