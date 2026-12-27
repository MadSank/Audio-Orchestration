/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parseGraph } from "../core/mixWalk";
import { parseJukeboxIndex } from "../core/jukebox";
import * as P from "./portals";

/** The TS port against engine/saics/portals.py and structure.py (tests/make_portals_golden.py). */
const g = JSON.parse(readFileSync(resolve(__dirname, "../../../engine/tests/golden/portals_web.json"), "utf-8"));

function walkSong(d: { id: string; feats: number[][]; chroma: number[][]; energy: number[]; bar_t: number[]; sections: P.RawSection[] }, sung?: number[]): P.WalkSong {
  return P.makeWalkSong({
    id: d.id, file: `${d.id}.mp3`, group: "", bpm: 120, camelot: "8B", meter: 4, stable: true,
    barT: d.bar_t, bars: d.feats.map((r) => Float64Array.from(r)), chroma: d.chroma.map((r) => Float64Array.from(r)),
    energy: Float64Array.from(d.energy), sections: d.sections, sung,
  });
}

describe("portals between songs", () => {
  const a = walkSong(g.a);
  const b = walkSong(g.b);

  it("labels sections as portals.py does without vocals or breaks", () => {
    expect(a.kinds).toEqual(g.kinds_a);
    expect(b.kinds).toEqual(g.kinds_b);
  });

  it("finds the same portals with the same scores", () => {
    const m = P.matchPair(a, b);
    expect(m.length).toBe(g.match.length);
    m.forEach((c, i) => {
      const [score, fa, tb, ctx, harm] = g.match[i];
      expect([c.fromBar, c.toBar]).toEqual([fa, tb]);
      expect(c.score).toBeCloseTo(score, 5);
      expect(c.context).toBeCloseTo(ctx, 5);
      expect(c.harmony).toBeCloseTo(harm, 5);
    });
  });

  it("puts no portal where somebody sings across the seam", () => {
    const all = P.matchPair(a, b);
    const { fromBar: out, toBar: into } = all[0];
    const a2 = walkSong(g.a, a.bars.map((_, i) => (i === out ? 0.11 : 0.1)));
    const b2 = walkSong(g.b, b.bars.map((_, i) => (i === into ? 0.9 : 0)));
    expect(P.matchPair(a2, b2)).toEqual(all.filter((c) => c.fromBar !== out && c.toBar !== into));
    expect(a2.entries).toEqual(a.entries); // where a plain cut lands stays
  });

  it("prunes per song and per target", () => {
    const cands = g.cands.map((c: Record<string, never>) => ({ fromBar: c.from_bar, to: c.to, toBar: c.to_bar, score: c.score }));
    const kept = P.prune(cands).map((c) => ({ from_bar: c.fromBar, to: c.to, to_bar: c.toBar, score: c.score }));
    expect(kept).toEqual(g.pruned);
  });

  it("checks keys and tempos", () => {
    for (const [x, y, ok] of g.camelot) expect(P.camelotCompatible(x, y)).toBe(ok);
    for (const [x, y, ok] of g.tempo_close) expect(P.tempoClose(x, y)).toBe(ok);
  });

  it("reads tempo and key", () => {
    const [bpm, stable, conf] = g.tempo;
    const t = P.tempoFromBeats(Float64Array.from(g.beats));
    expect(t.bpm).toBeCloseTo(bpm, 2);
    expect(t.stable).toBe(stable);
    expect(t.confidence).toBeCloseTo(conf, 3);
    const [tonic, mode, camelot] = g.key;
    const cb: number[][] = g.chroma_beats; // (12, n)
    const perBeat = cb[0].map((_, i) => Float64Array.from(cb.map((row) => row[i])));
    expect(P.keyFromChroma(perBeat)).toMatchObject({ tonic, mode, camelot });
  });

  it("writes a graph and a Jukebox index the player reads", () => {
    const graph = P.buildGraph([a, b]);
    const parsed = parseGraph(graph)!;
    expect(parsed.size).toBe(2);
    expect(parsed.get("a")!.portals.length).toBeGreaterThan(0);
    expect(parsed.get("a")!.portals.every((p) => p.to === "b")).toBe(true);
    const idx = parseJukeboxIndex(P.jukeboxIndex([a, b], [[], []]))!;
    expect(idx.get("a")!.barS).toBeCloseTo(2, 6);
    expect(idx.get("a")!.finalFrom).toBe(a.n - 30); // no jump-back: the last minute (2 s bars)
  });
});
