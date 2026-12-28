import { expect, it, vi } from "vitest";

/** The explainer page's demo player (web/ride/player.js), on a pretend audio device. */
const node = () => ({ connect: (n: unknown) => n, port: { postMessage() {} }, frequency: { setTargetAtTime() {} } });
class Ctx {
  static made: Ctx[] = [];
  state = "suspended";
  allowed = false;
  currentTime = 0;
  destination = {};
  audioWorklet = { addModule: async () => {} };
  constructor() { Ctx.made.push(this); }
  async resume() { if (this.allowed) this.state = "running"; }
}
class Press {
  heard: ((e: object) => void)[] = [];
  addEventListener(_: string, f: (e: object) => void) { this.heard.push(f); }
  postMessage(i: number) { queueMicrotask(() => this.heard.forEach((f) => f({ data: { i, r: { samples: new Float32Array(1), barS: 2, bars: 8, names: [] }, jumps: [] } }))); }
}
vi.stubGlobal("AudioContext", Ctx);
vi.stubGlobal("Worker", Press);
vi.stubGlobal("setInterval", () => 0);
for (const n of ["AudioWorkletNode", "BiquadFilterNode", "AnalyserNode", "DelayNode", "ChannelMergerNode"]) vi.stubGlobal(n, function () { return node(); });

it("asks for sound again on Play, when a finger on the record came first (a touch isn't a click yet)", async () => {
  // @ts-expect-error plain JavaScript, shipped as it is
  const { Player } = await import("../../../web/ride/player.js");
  const p = new Player();
  await p.wake(); // the finger goes down: the browser doesn't allow sound yet
  expect(Ctx.made[0].state).toBe("suspended");
  Ctx.made[0].allowed = true;
  await p.toggle(true);
  expect(Ctx.made).toHaveLength(1);
  expect(Ctx.made[0].state).toBe("running");
});
