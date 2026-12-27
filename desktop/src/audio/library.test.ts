import { describe, expect, it } from "vitest";
import { loadLibrary } from "./library";
import type { Source } from "./source";

const folder = (files: Record<string, string>, audio: string[]): Source => ({
  name: "f",
  text: async (p) => files[p] ?? null,
  bytes: async () => new ArrayBuffer(0),
  listAudio: async () => audio,
  url: async () => null,
});

describe("a PC folder's library.json", () => {
  it("plays the folder plainly when library.json is broken, instead of refusing to open it", async () => {
    const lib = await loadLibrary(folder({ ".saics/library.json": "{broken" }, ["a.mp3", "b.mp3"]));
    expect(lib.tracks.map((t) => t.file)).toEqual(["a.mp3", "b.mp3"]);
    expect(lib.tracks.every((t) => t.id === "")).toBe(true);
  });

  it("skips entries that aren't songs", async () => {
    const json = JSON.stringify({ tracks: [null, 5, { file: "a.mp3", id: "x1", group: "g", version: "original", class: "music" }], groups: null });
    const lib = await loadLibrary(folder({ ".saics/library.json": json }, ["a.mp3"]));
    expect(lib.tracks.map((t) => t.id)).toEqual(["x1"]);
  });

  it("a group fix typed by hand, with a capital and back slashes, counts as on the phone", async () => {
    const lib = await loadLibrary(folder({ ".saics/groups_overrides.csv": "Merge,x\\a.mp3,x\\b.mp3\n" }, ["x/a.mp3", "x/b.mp3"]));
    expect(lib.tracks[0].group).not.toBe("");
    expect(lib.tracks[0].group).toBe(lib.tracks[1].group);
  });

  it("replays a merge made on the phone between songs the PC never saw", async () => {
    const lib = await loadLibrary(folder({ ".saics/groups_overrides.csv": "merge,a.mp3,b.mp3\n" }, ["a.mp3", "b.mp3", "c.mp3"]));
    expect(lib.tracks.map((t) => t.group)).toEqual(["split:b.mp3", "split:b.mp3", ""]);
    expect(lib.tracks.map((t) => t.groupName)).toEqual(["b", "b", ""]);
  });
});
