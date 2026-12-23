import { describe, expect, it, test } from "vitest";
import { makeTrack, MixWalk, type Edge, type GraphTrack, type Move, type PortalGraph } from "./mixWalk";
import { Rng } from "./rng";
import type { Section } from "./bundle";
import { artistOf, interleave, perSide, sides, songsOf, suggestions, versusBlocked, versusQueue } from "./versus";

const t = (file: string, group = file, id = file) => ({ file, group, id, title: file.replace(/\.mp3$/, ""), groupName: "" });

test("the artist is what comes before ' - ', the first of several", () => {
  expect(artistOf("Arijit Singh - Tum Hi Ho.mp3")).toBe("Arijit Singh");
  expect(artistOf("Silvr Kidd feat. Rogue - Breeze.mp3")).toBe("Silvr Kidd");
  expect(artistOf("KAZENE x Starglow - Pebble.mp3")).toBe("KAZENE");
  expect(artistOf("Shreya Ghoshal, Sonu Nigam - Song.mp3")).toBe("Shreya Ghoshal");
  expect(artistOf("Just A Title.mp3")).toBe("");
  expect(artistOf("Song - Official Lyric Video.mp3")).toBe("");
});

test("suggestions: artists by songs (versions count once), most first", () => {
  const tracks = [t("Kazene - A.mp3", "a"), t("Kazene - A (slowed).mp3", "a"), t("kazene - B.mp3", "b"), t("Rogue - C.mp3", "c"), t("None.mp3")];
  expect(suggestions(tracks)).toEqual([{ name: "Kazene", songs: 2 }, { name: "Rogue", songs: 1 }]);
});

test("sides: a name matches whole words anywhere in the song's name, either case", () => {
  const tracks = [t("Kazene - A.mp3"), t("B ft KAZENE.mp3"), t("Kazenex - C.mp3"), t("Rogue - D.mp3"), t("E.mp3")];
  const s = sides(tracks, "kazene", "Rogue")!;
  expect(s.a.map((x) => x.file)).toEqual(["Kazene - A.mp3", "B ft KAZENE.mp3"]);
  expect(s.b.map((x) => x.file)).toEqual(["Rogue - D.mp3"]);
});

test("sides: a song by both artists belongs to neither", () => {
  const s = sides([t("Kazene x Rogue - Duet.mp3"), t("Kazene - A.mp3"), t("Rogue - B.mp3")], "Kazene", "Rogue")!;
  expect(s.a.map((x) => x.file)).toEqual(["Kazene - A.mp3"]);
  expect(s.b.map((x) => x.file)).toEqual(["Rogue - B.mp3"]);
});

test("sides: none for the same artist twice, an empty name, or a side with no songs", () => {
  const tracks = [t("Kazene - A.mp3"), t("Rogue - B.mp3")];
  expect(sides(tracks, "Kazene", " kazene ")).toBeNull();
  expect(sides(tracks, "", "Rogue")).toBeNull();
  expect(sides(tracks, "Kazene", "Nobody")).toBeNull();
});

test("sides: punctuation and accents don't stop a match", () => {
  const s = sides([t("Beyoncé - A.mp3"), t("AC_DC - B.mp3")], "beyonce", "ac dc")!;
  expect(s.a).toHaveLength(1);
  expect(s.b).toHaveLength(1);
});

test("interleave: A, B, A, B; the longer side's rest wraps round the shorter one", () => {
  expect(interleave(["a1", "a2", "a3"], ["b1"])).toEqual(["a1", "b1", "a2", "b1", "a3", "b1"]); // ends on B: the queue wraps to A
  expect(interleave(["a1"], ["b1", "b2"])).toEqual(["a1", "b1", "a1", "b2"]);
});

describe("Artist vs Artist through the walk", () => {
  const secs: Section[] = Array.from({ length: 5 }, (_, i) => ({ startBar: i * 16, endBar: i * 16 + 16, group: i }));
  const kinds = Array.from({ length: 5 }, (_, i) => (i % 2 === 1 ? "chorus" : "verse"));
  const barT = Array.from({ length: 81 }, (_, i) => i * 2);
  const edge = (fromBar: number, to: string, toBar: number, score = 0.9): Edge => ({ fromBar, to, toBar, score, pair: "chorus → chorus", sameGroup: false, offsetMs: 0 });
  const track = (id: string, portals: Edge[] = []): GraphTrack =>
    makeTrack({ id, file: `${id}.mp3`, group: id, bpm: 120, camelot: "8A", sections: kinds, bars: 80, entries: [8, 0], breakExits: new Set(), portals, walkable: true });
  const graph = (...x: GraphTrack[]): PortalGraph => new Map(x.map((g) => [g.id, g]));
  function leave(w: MixWalk): Move {
    let bar = 0;
    for (let i = 0; i < 4000; i++) {
      const d = w.step(bar);
      if (d.kind === "carry") bar++;
      else if (d.kind === "jump") bar = d.jump.toBar + 1;
      else return d.move;
    }
    throw new Error("never left");
  }
  const side = new Map<string, "a" | "b">([["a1", "a"], ["a2", "a"], ["b1", "b"], ["b2", "b"]]);

  it("takes the portal to the other artist, not the better one to the same artist", () => {
    const g = graph(track("a1", [edge(40, "a2", 8, 0.99), edge(48, "b1", 8, 0.7)]), track("a2"), track("b1"), track("b2"));
    const w = new MixWalk(g, new Rng(1));
    w.pool = new Set(side.keys());
    w.blocked = versusBlocked((id) => side.get(id) ?? null, () => w.cur?.id ?? null);
    w.enter(g.get("a1")!, barT, secs, [], null, true, 0, null);
    expect(leave(w)).toMatchObject({ kind: "portal", to: "b1" });
  });

  it("with no portal across, cuts to the other artist", () => {
    for (let seed = 1; seed <= 20; seed++) {
      const g = graph(track("a1", [edge(40, "a2", 8)]), track("a2"), track("b1"), track("b2"));
      const w = new MixWalk(g, new Rng(seed));
      w.pool = new Set(side.keys());
      w.blocked = versusBlocked((id) => side.get(id) ?? null, () => w.cur?.id ?? null);
      w.enter(g.get("a1")!, barT, secs, [], null, true, 0, null);
      expect(side.get(leave(w).to)).toBe("b");
    }
  });

  it("Next goes to the other artist too", () => {
    const g = graph(track("a1", [edge(2, "a2", 8)]), track("a2"), track("b1"));
    const w = new MixWalk(g, new Rng(1));
    w.pool = new Set(side.keys());
    w.blocked = versusBlocked((id) => side.get(id) ?? null, () => w.cur?.id ?? null);
    w.enter(g.get("a1")!, barT, secs, [], null, true, 0, null);
    expect(side.get(w.nextNow(0)!.to)).toBe("b");
    expect(side.get(w.newSong(0)!.to)).toBe("b");
  });

  it("when every song of the other artist was heard lately, still the other artist", () => {
    const g = graph(track("a1"), track("a2"), track("b1"));
    const w = new MixWalk(g, new Rng(1));
    w.pool = new Set(side.keys());
    w.blocked = versusBlocked((id) => side.get(id) ?? null, () => w.cur?.id ?? null);
    w.enter(g.get("b1")!, barT, secs, [], null, true, 0, null);
    leave(w);
    w.left();
    w.enter(g.get("a1")!, barT, secs, [], null, true, 0, null); // b1, the only B song, is in the no-repeat window
    expect(side.get(leave(w).to)).toBe("b");
  });

  it("an unknown song (neither side) is never chosen", () => {
    const blocked = versusBlocked((id) => side.get(id) ?? null, () => "a1");
    expect(blocked("x")).toBe(true);
    expect(blocked("a2")).toBe(true);
    expect(blocked("b1")).toBe(false);
  });
});

test("songsOf: one name's songs, versions counted once", () => {
  const tracks = [t("Kazene - A.mp3", "a"), t("Kazene - A (slowed).mp3", "a"), t("B ft Kazene.mp3", "b"), t("Rogue - C.mp3", "c")];
  expect(songsOf(tracks, "kazene")).toBe(2);
  expect(songsOf(tracks, " ")).toBe(0);
});

test("the phone's copy (app/src/versus.ts) is this file", async () => {
  const { readFileSync } = await import("node:fs");
  const body = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r/g, "").split("\n").filter((l) => !l.startsWith("import ") && !l.startsWith("// A copy of")).join("\n");
  expect(body("../../../app/src/versus.ts")).toBe(body("./versus.ts"));
});

test("interleave: going round the end never puts one artist twice in a row", () => {
  for (const [na, nb] of [[2, 1], [3, 1], [1, 3], [4, 2], [3, 3], [5, 2]]) {
    const q = interleave(Array.from({ length: na }, (_, i) => "a" + i), Array.from({ length: nb }, (_, i) => "b" + i));
    for (let i = 0; i < q.length; i++) expect(q[i][0], `${na}/${nb} at ${i}`).not.toBe(q[(i + 1) % q.length][0]);
  }
});

test("perSide: analysed songs only, side by side: a side with none keeps all its songs", () => {
  const ok = (x: string) => x.endsWith("+");
  expect(perSide(["a1+", "a2"], ["b1", "b2"], ok)).toEqual({ a: ["a1+"], b: ["b1", "b2"] });
  expect(perSide(["a1+"], ["b1+", "b2"], ok)).toEqual({ a: ["a1+"], b: ["b1+"] });
});

test("versusQueue: the playing song's side leads, with it first", () => {
  const order = (side: string[], first?: string) => (first ? [first, ...side.filter((x) => x !== first)] : side);
  expect(versusQueue(["a1", "a2"], ["b1", "b2"], order)).toEqual(["a1", "b1", "a2", "b2"]);
  expect(versusQueue(["a1", "a2"], ["b1", "b2"], order, "b2")).toEqual(["b2", "a1", "b1", "a2"]);
  expect(versusQueue(["a1", "a2"], ["b1", "b2"], order, "a2")).toEqual(["a2", "b1", "a1", "b2"]);
  expect(versusQueue(["a1"], ["b1"], order, "zz")).toEqual(["a1", "b1"]); // not on a side: A leads
});
