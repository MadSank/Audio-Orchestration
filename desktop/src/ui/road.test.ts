import { describe, expect, it } from "vitest";
import { Road } from "./road";

const hills = (r: Road) => r.land().map((x) => `${x.z.toFixed(3)}:${x.h[5].toFixed(4)}:${x.h[60].toFixed(4)}`);

describe("the road under a hand on the record", () => {
  it("goes back over the same hills, however far", () => {
    const r = new Road();
    const before = hills(r);
    for (let i = 0; i < 40; i++) r.travel(0.7);
    expect(hills(r)).not.toEqual(before);
    for (let i = 0; i < 40; i++) r.travel(-0.7);
    expect(hills(r)).toEqual(before);
  });
  it("never leaves a gap in front or on the horizon, going back past where it began", () => {
    const r = new Road();
    for (let i = 0; i < 30; i++) r.travel(-1.3);
    const z = r.land().map((x) => x.z);
    expect(z[0]).toBeLessThanOrEqual(0.55 + 1e-6);
    expect(z[z.length - 1]).toBeGreaterThanOrEqual(15 - 0.36);
    z.slice(1).forEach((v, i) => expect(v - z[i]).toBeCloseTo(0.36, 5));
  });
});

/** A canvas that only remembers its circles, and the lines they were drawn with. */
function paper() {
  const rings: { r: number; line: number }[] = [];
  let r = 0;
  const g = { lineWidth: 1, arc: (_x: number, _y: number, q: number) => void (r = q), stroke: () => { if (r) rings.push({ r, line: g.lineWidth }); r = 0; } } as Record<string, unknown> & { lineWidth: number };
  const any = new Proxy(g, { get: (t, k) => (k in t ? t[k as string] : () => {}), set: (t, k, v) => ((t[k as string] = v), true) });
  return { rings, g: any as unknown as CanvasRenderingContext2D };
}

describe("the ring a jump goes through", () => {
  const beats = Array.from({ length: 200 }, (_, i) => i / 2);
  const player = { playing: true, position: () => 20, levels: () => new Float32Array(12), road: () => ({ file: "a", beats, downbeats: [], sections: [], bar: 10, gate: { at: 22, crossed: false } }) };
  const draw = (hand: { s: number; bar: number } | null) => {
    const { rings, g } = paper();
    const road = new Road();
    for (let i = 0; i < 40; i++) road.draw(g, 900, 700, 0.016, { player: player as never, aim: 0, rise: 1, still: false, hand });
    return rings;
  };
  it("is never a small filled disc, even when it turns up close", () => {
    const rings = draw(null);
    expect(rings.length).toBeGreaterThan(0);
    for (const x of rings) expect(x.r).toBeGreaterThan(x.line * 2);
  });
  it("stays away while a hand turns the record", () => expect(draw({ s: 20, bar: 10 })).toEqual([]));
});
