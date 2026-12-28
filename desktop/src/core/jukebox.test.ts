// Port of JukeboxTest.kt (engine/tests/test_jukebox.py checks the same cases on jukebox.py).
import { describe, expect, it } from "vitest";
import type { Jump, Section } from "./bundle";
import { JukeboxPlanner, JukeboxWalk, parseJukeboxIndex, PlanError, trackAt, type JukeboxIndex, type JukeboxPlan } from "./jukebox";
import { makeTrack, type Edge, type GraphTrack, type Move, type PortalGraph } from "./mixWalk";
import { Rng } from "./rng";

const n = 64;
const secs: Section[] = [0, 1, 2, 3].map((i) => ({ startBar: i * 16, endBar: i * 16 + 16, group: i }));
const kinds = [0, 1, 2, 3].map((i) => (i % 2 === 1 ? "chorus" : "verse"));
const barT = Array.from({ length: n + 1 }, (_, i) => i * 2);
const back: Jump = { fromBar: 47, toBar: 15, score: 0.9, kind: "repeat", label: "back" };

const edge = (fromBar: number, to: string, toBar: number, score: number): Edge => ({
  fromBar, to, toBar, score, pair: "chorus → chorus", sameGroup: false, offsetMs: 0,
});

function track(id: string, o: { portals?: Edge[]; group?: string; bpm?: number; camelot?: string; walkable?: boolean } = {}): GraphTrack {
  return makeTrack({
    id, file: `${id}.mp3`, group: o.group ?? id, bpm: o.bpm ?? 120, camelot: o.camelot ?? "8A", sections: kinds, bars: n,
    entries: [0], breakExits: new Set(), portals: o.portals ?? [], walkable: o.walkable ?? true,
  });
}

const graph = (...t: GraphTrack[]): PortalGraph => new Map(t.map((x) => [x.id, x]));
const ladder = (ids: string) => graph(...[...ids].map((c, k) => track(c, { bpm: 120 + k })));

/** As jukebox.write_index computes them for the synthetic songs (back-jump at bar 47). */
const index = (g: PortalGraph): JukeboxIndex => new Map([...g.keys()].map((id) => [id, { finalFrom: 48, cutAt: 60, barS: 2 }]));

const pins = (o: Record<number, string>) => new Map(Object.entries(o).map(([k, v]) => [Number(k), v]));
const plan = (g: PortalGraph, p: Record<number, string>, completions = 2, current?: [number, string, number]) =>
  new JukeboxPlanner(g, index(g)).plan(pins(p), completions, current);
const ids = (p: JukeboxPlan) => p.slots.map((s) => s.track);

describe("JukeboxPlanner", () => {
  it("fills an exact-length chain", () => {
    const g = graph(track("A", { portals: [edge(50, "X", 8, 0.8)] }), track("X", { portals: [edge(52, "B", 8, 0.8)] }), track("Y"), track("Z"), track("B"));
    const p = plan(g, { 1: "A", 3: "B" });
    expect(ids(p)).toEqual(["A", "X", "B"]);
    expect(p.slots.slice(0, 2).map((s) => s.handoff!.kind)).toEqual(["portal", "portal"]);
    expect(p.slots[0].handoff!.at).toBe(50);
    expect(p.slots[1].landBar).toBe(8);
    expect(p.slots[2].handoff).toBeNull();
    expect(p.slots.map((s) => s.pinned)).toEqual([true, false, true]);
  });

  it("picks the best-scoring chain", () => {
    const g = graph(
      track("A", { portals: [edge(50, "X", 8, 0.7), edge(51, "Y", 8, 0.9)] }), track("X", { portals: [edge(52, "B", 8, 0.7)] }),
      track("Y", { portals: [edge(52, "B", 8, 0.95)] }), track("B"),
    );
    expect(ids(plan(g, { 1: "A", 3: "B" }))).toEqual(["A", "Y", "B"]);
  });

  it("prefers a portal to a cut", () => {
    const g = graph(track("A", { portals: [edge(50, "X", 8, 0.65)] }), track("X", { bpm: 126 }), track("Y"), track("B"));
    const p = plan(g, { 1: "A", 3: "B" });
    expect(ids(p)).toEqual(["A", "X", "B"]);
    expect(p.slots[1].handoff!.kind).toBe("cut");
  });

  it("cuts to a close tempo and key", () => {
    const g = graph(track("A"), track("P"), track("Q", { bpm: 150, camelot: "3B" }), track("B"));
    const p = plan(g, { 1: "A", 3: "B" });
    expect(ids(p)).toEqual(["A", "P", "B"]);
    expect(p.slots[0].handoff!.kind).toBe("cut");
    expect(p.slots[0].handoff!.at).toBe(60);
  });

  it("counts half time as close", () => {
    const g = graph(track("A"), track("H", { bpm: 60 }), track("F", { bpm: 100 }), track("B"));
    expect(ids(plan(g, { 1: "A", 3: "B" }))[1]).toBe("H");
  });

  it("only takes portals on the final stretch", () => {
    const g = graph(track("A", { portals: [edge(20, "X", 8, 0.9)] }), track("X"), track("B"));
    expect(plan(g, { 1: "A", 3: "B" }).slots[0].handoff!.kind).toBe("cut");
  });

  it("with one completion, leaves a late landing time to play", () => {
    const x = track("X", { portals: [edge(52, "B", 8, 0.9), edge(60, "B", 4, 0.9), edge(63, "B", 4, 0.9)] });
    const g = graph(x, track("B"));
    const pl = new JukeboxPlanner(g, index(g));
    expect(pl.handoff(x, 50, g.get("B")!, 1).kind).toBe("cut");
    expect(pl.handoff(x, 10, g.get("B")!, 1).kind).toBe("portal");
    expect(pl.handoff(x, 50, g.get("B")!, 2).kind).toBe("portal");
  });

  it("never repeats a song, and pinned songs are never bridges", () => {
    const g = graph(
      track("A", { portals: [edge(50, "X1", 8, 0.9), edge(51, "A2", 8, 0.99)] }), track("A2", { portals: [edge(50, "Y", 8, 0.99)], group: "A" }),
      track("X1", { portals: [edge(50, "X2", 8, 0.9), edge(51, "Z", 8, 0.6)], group: "x" }), track("X2", { portals: [edge(50, "Y", 8, 0.9)], group: "x" }),
      track("Z", { portals: [edge(50, "Y", 8, 0.6)] }), track("Y", { portals: [edge(50, "B", 8, 0.9)] }), track("B"),
    );
    const groups = ids(plan(g, { 1: "A", 5: "B" })).map((id) => g.get(id)!.key);
    expect(new Set(groups).size).toBe(groups.length);
    expect(groups.slice(1, -1)).not.toContain("A");
  });

  it("flags repeats when the pool is too small", () => {
    const p = plan(graph(track("A"), track("C"), track("B")), { 1: "A", 5: "B" });
    expect(p.slots.length).toBe(5);
    expect(p.repeats).toBe(true);
  });

  it("plans the first slot when it isn't pinned", () => {
    const g = graph(track("X", { portals: [edge(50, "B", 8, 0.9)] }), track("Y"), track("Z"), track("B"));
    const p = plan(g, { 3: "B" });
    expect(p.slots.map((s) => s.slot)).toEqual([1, 2, 3]);
    expect(ids(p)[1]).toBe("X");
  });

  it("re-plans from the song playing", () => {
    const g = graph(track("X", { portals: [edge(50, "Y", 8, 0.9)] }), track("Y"), track("Z"), track("W"), track("B"));
    const p = plan(g, { 5: "B" }, 2, [2, "X", 50]);
    expect([p.slots[0].slot, p.slots[0].track, p.slots[0].landBar]).toEqual([2, "X", 50]);
    expect([p.slots.at(-1)!.slot, p.slots.at(-1)!.track]).toEqual([5, "B"]);
    expect(ids(p)[1]).toBe("Y");
  });

  it("refuses bad pins", () => {
    const g = graph(track("A"), track("X"), track("Y"), track("B"), track("V", { walkable: false }));
    const bad: Record<number, string>[] = [{ 1: "A", 2: "B" }, { 0: "A", 2: "B" }, { 1: "A", 3: "nope" }, { 1: "A", 3: "V" }];
    for (const p of bad) {
      expect(() => plan(g, p)).toThrow(PlanError);
    }
    expect(() => plan(g, { 1: "A", 4: "B" }, 2, [2, "X", 0])).toThrow(PlanError);
  });

  it("is deterministic", () => {
    const g = ladder("AXYZWVB");
    expect(plan(g, { 1: "A", 5: "B" })).toEqual(plan(g, { 1: "A", 5: "B" }));
  });

  it("plans without the sidecar", () => {
    const g = graph(track("A", { portals: [edge(20, "X", 8, 0.9)] }), track("X"), track("B"));
    const p = new JukeboxPlanner(g, null).plan(pins({ 1: "A", 3: "B" }));
    expect(ids(p)).toEqual(["A", "X", "B"]);
    expect(p.slots[0].handoff!.kind).toBe("portal"); // no index: the whole song is the final stretch
    expect(p.slots[1].handoff!.at).toBe(n); // and a cut leaves at the end
  });

  it("parses the sidecar and rejects another schema", () => {
    const idx = parseJukeboxIndex('{"schema":"saics.jukebox/1","generated":"x","tracks":{"a":{"final_from":48,"cut_at":60,"bar_s":2.0}}}');
    expect(idx?.get("a")?.finalFrom).toBe(48);
    expect(parseJukeboxIndex('{"schema":"saics.jukebox/0","tracks":{}}')).toBeNull();
    expect(parseJukeboxIndex("not json")).toBeNull();
  });

  it("validates without planning", () => {
    const g = graph(track("A"), track("X"), track("B"));
    new JukeboxPlanner(g, index(g)).validate(pins({ 1: "A", 3: "B" }));
    expect(() => new JukeboxPlanner(g, index(g)).validate(pins({ 1: "A", 2: "B" }))).toThrow(PlanError);
  });
});

describe("JukeboxWalk", () => {
  let tracks: PortalGraph = new Map();
  const use = (g: PortalGraph) => ((tracks = g), g);
  const walk = (g: PortalGraph, p: JukeboxPlan | null, completions = 2, pace: [number, number] = [60, 120], seed = 0) =>
    new JukeboxWalk(g, index(g), p, completions, new Rng(seed), pace);
  const short = [{ ...back, fromBar: 47, toBar: 40, label: "short" }]; // too short to circle: the song still reaches its end
  const go = (w: JukeboxWalk, id: string, bar = 0, jumps: Jump[] = [back]) => w.enter(tracks.get(id)!, barT, secs, jumps, null, true, bar, null, 0);

  /** Steps until the walk leaves or loops: the move, and the jumps taken (from, to). */
  function play(w: JukeboxWalk, from = 0): [Move, [number, number][]] {
    let bar = from;
    const jumps: [number, number][] = [];
    for (let i = 0; i < 5000; i++) {
      const d = w.step(bar);
      if (d.kind === "carry") bar++;
      else if (d.kind === "jump") {
        jumps.push([bar, d.jump.toBar]);
        bar = d.jump.toBar + 1;
      } else return [d.move, jumps];
    }
    throw new Error("never left");
  }
  const has = (js: [number, number][], a: number, b: number) => js.some(([x, y]) => x === a && y === b);
  const three = (aPortals: Edge[] = []) => use(graph(track("A", { portals: aPortals }), track("X"), track("B")));

  it("loops the song, and a completion gives the jumps back", () => {
    const g = three();
    const w = walk(g, plan(g, { 1: "A", 3: "B" }));
    go(w, "A");
    const [m, j1] = play(w);
    expect(m.kind).toBe("end"); // repeat-one in the player
    expect(w.slot).toBe(1);
    expect(has(j1, 47, 15)).toBe(true);
    const [m2, j2] = play(w);
    expect(has(j2, 47, 15)).toBe(true); // the last-chance jump is allowed again
    expect([m2.kind, m2.to, m2.at]).toEqual(["cut", "X", 60]);
  });

  it("hands off after N completions", () => {
    const g = three();
    for (const c of [1, 3]) {
      const w = walk(g, plan(g, { 1: "A", 3: "B" }, c), c);
      go(w, "A");
      const got: string[] = [];
      for (;;) {
        const [m] = play(w);
        got.push(m.kind);
        if (m.kind !== "end") break;
      }
      expect(got).toEqual([...Array(c - 1).fill("end"), "cut"]);
    }
  });

  it("takes the planned portal on the final pass", () => {
    const g = three([edge(50, "X", 8, 0.8)]);
    const jumps: Jump[] = [back, { fromBar: 49, toBar: 5, score: 0.9, kind: "break", label: "late" }];
    const w = walk(g, plan(g, { 1: "A", 3: "B" }), 2, [1, 2]);
    go(w, "A", 0, jumps);
    const [m, j1] = play(w);
    expect(m.kind).toBe("end");
    expect(has(j1, 49, 5)).toBe(true); // pass 1 jumps freely
    const [m2, j2] = play(w);
    expect(j2.every(([a]) => a < 48)).toBe(true);
    expect([m2.kind, m2.to, m2.at, m2.toBar]).toEqual(["portal", "X", 50, 8]);
  });

  it("counts skips as slots", () => {
    const g = use(ladder("SCPQRAZB"));
    const p = plan(g, { 2: "C", 6: "A", 8: "B" });
    const w = walk(g, p);
    go(w, trackAt(p, 1)!);
    const skipOnce = () => {
      const m = w.skip(3, false);
      expect(m.to).toBe(trackAt(p, w.slot + 1));
      go(w, m.to, m.toBar);
    };
    skipOnce();
    expect([w.slot, w.current]).toEqual([2, "C"]);
    for (;;) {
      const [m] = play(w);
      if (m.kind !== "end") {
        go(w, m.to, m.toBar);
        break;
      }
    }
    skipOnce();
    skipOnce();
    expect([w.slot, w.current]).toEqual([5, trackAt(p, 5)]);
  });

  it("skips through a close portal, else cuts on the phrase", () => {
    const g = three([edge(20, "X", 12, 0.8)]);
    const w = walk(g, plan(g, { 1: "A", 3: "B" }));
    go(w, "A");
    const f = (m: Move) => [m.kind, m.to, m.at, m.toBar];
    expect(f(w.skip(19, false))).toEqual(["portal", "X", 20, 12]);
    expect(f(w.skip(5, false))).toEqual(["cut", "X", 8, 12]);
    expect(f(w.skip(10, true)).slice(0, 3)).toEqual(["cut", "X", 11]);
  });

  it("lands on the plan when skipping after the planned exit", () => {
    const g = three([edge(50, "X", 8, 0.8)]);
    const w = walk(g, plan(g, { 1: "A", 3: "B" }));
    go(w, "A");
    play(w); // pass 1
    const m = w.skip(55, false);
    expect([m.kind, m.to, m.at]).toEqual(["cut", "X", 56]);
    go(w, m.to, m.toBar);
    expect([w.slot, w.current]).toEqual([2, "X"]);
  });

  it("Previous restarts slot 1, and goes back a slot after that", () => {
    const g = three();
    const w = walk(g, plan(g, { 1: "A", 3: "B" }));
    go(w, "A");
    expect(w.back()).toBe("A");
    expect(w.slot).toBe(1);
    const m = w.skip(5, false);
    go(w, m.to, m.toBar);
    expect(w.slot).toBe(2);
    expect(w.back()).toBe("A");
    go(w, "A");
    expect([w.slot, w.current, w.done]).toEqual([1, "A", 0]);
  });

  it("holds the slot in Forever", () => {
    const g = three();
    const w = walk(g, plan(g, { 1: "A", 3: "B" }));
    go(w, "A", 0, short);
    w.forever = true;
    for (let i = 0; i < 3; i++) expect(play(w)[0].kind).toBe("end");
    expect(w.slot).toBe(1);
  });

  it("goes blind after the last pin", () => {
    const g = use(graph(track("A"), track("X"), track("B", { portals: [edge(50, "X", 8, 0.99), edge(52, "Y", 8, 0.7)] }), track("Y")));
    const w = walk(g, plan(g, { 1: "A", 3: "B" }));
    go(w, "A");
    for (let i = 0; i < 2; i++) {
      const m = w.skip(5, false);
      go(w, m.to, m.toBar);
    }
    expect([w.slot, w.current]).toEqual([3, "B"]);
    expect(w.target()[0]).toBe("Y");
  });

  it("re-plans mid-song", () => {
    const g = use(ladder("AXYZB"));
    const w = walk(g, plan(g, { 1: "A", 3: "B" }));
    go(w, "A");
    w.replan(pins({ 1: "A", 4: "B" }));
    expect(trackAt(w.plan!, 4)).toBe("B");
    expect([w.slot, w.current]).toEqual([1, "A"]);
    expect(w.target()[0]).toBe(trackAt(w.plan!, 2));
  });

  it("keeps the slot when the record is turned", () => {
    const g = three();
    const w = walk(g, plan(g, { 1: "A", 3: "B" }));
    go(w, "A");
    go(w, "A", 30);
    expect(w.slot).toBe(1);
  });

  it("replaces a planned song that won't play", () => {
    const g = use(ladder("AXYB"));
    const w = walk(g, plan(g, { 1: "A", 3: "B" }));
    go(w, "A");
    const planned = w.target()[0];
    w.markBad(planned);
    const now = w.target()[0];
    expect(now).not.toBe(planned);
    expect(["X", "Y"]).toContain(now);
    expect(trackAt(w.plan!, 3)).toBe("B");
  });

  it("replaces it too when a pinned song has been hidden meanwhile", () => {
    const g = use(ladder("AXYZB"));
    const w = walk(g, plan(g, { 1: "A", 4: "B" }));
    go(w, "A");
    const planned = w.target()[0];
    w.pool = new Set(["A", "X", "Y", "Z"]);
    w.markBad(planned);
    expect([planned, "B"]).not.toContain(w.target()[0]);
  });

  it("ignores the song still playing when it starts", () => {
    const g = use(graph(track("S"), track("A"), track("X"), track("B")));
    const p = plan(g, { 1: "A", 3: "B" });
    const w = new JukeboxWalk(g, index(g), p, 2, new Rng(0), [60, 120], "A");
    go(w, "S");
    expect(w.current).toBeNull();
    go(w, "A");
    expect([w.slot, w.current]).toEqual([1, "A"]);
    expect(w.target()[0]).toBe(trackAt(p, 2));
  });

  it("Forever doesn't use up completions", () => {
    const g = three();
    const w = walk(g, plan(g, { 1: "A", 3: "B" }));
    go(w, "A", 0, short);
    w.forever = true;
    for (let i = 0; i < 3; i++) expect(play(w)[0].kind).toBe("end");
    w.forever = false;
    expect(w.done).toBe(0);
    expect(play(w)[0].kind).toBe("end");
    expect(play(w)[0].kind).toBe("cut");
  });

  it("re-plans inside the pool", () => {
    const g = use(ladder("AXYB"));
    const w = walk(g, plan(g, { 1: "A", 3: "B" }));
    w.pool = new Set(["A", "Y", "B"]);
    go(w, "A");
    w.replan(pins({ 3: "B" }));
    expect(ids(w.plan!)).toEqual(["A", "Y", "B"]);
  });

  it("drops a re-plan made elsewhere once the slot has moved", () => {
    const g = use(ladder("AXYZB"));
    const w = walk(g, plan(g, { 1: "A", 3: "B" }));
    go(w, "A");
    const job = w.replanJob(pins({ 4: "B" }))!;
    const fresh = JukeboxWalk.planFor(g, index(g), job);
    const m = w.skip(5, false);
    go(w, m.to, m.toBar);
    expect(w.applyPlan(job, fresh)).toBe(false);
    const job2 = w.replanJob(pins({ 4: "B" }))!;
    expect(w.applyPlan(job2, JukeboxWalk.planFor(g, index(g), job2))).toBe(true);
    expect(trackAt(w.plan!, 4)).toBe("B");
  });

  it("takes a new completions setting mid-ride", () => {
    const g = three();
    const w = walk(g, plan(g, { 1: "A", 3: "B" }), 2);
    go(w, "A");
    w.completions = 3;
    for (let i = 0; i < 2; i++) expect(play(w)[0].kind).toBe("end");
    expect(play(w)[0].kind).toBe("cut");
  });
});
