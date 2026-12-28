import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Bundle } from "../core/bundle";
import type { Library, Track } from "./library";

/** The player on a pretend audio device: its clock moves when the test says so. */
let now = 0;
const param = () => ({ value: 1, setValueAtTime() {}, linearRampToValueAtTime() {}, cancelScheduledValues() {} });
const node = (extra: object = {}) => ({ connect: (n: unknown) => n, disconnect() {}, ...extra });
class Ctx {
  state = "running";
  destination = node();
  onstatechange: (() => void) | null = null;
  get currentTime() { return now; }
  createGain() { return node({ gain: param() }); }
  createWaveShaper() { return node({ curve: null }); }
  createBufferSource() { return node({ buffer: null, playbackRate: param(), start() {}, stop() {} }); }
  async decodeAudioData() { return { duration: 60 }; }
  async resume() {}
  async suspend() {}
}
class Quiet { loop = false; play = async () => {}; pause() {} }

const saved = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => saved.get(k) ?? null, setItem: (k: string, v: string) => void saved.set(k, v), removeItem: (k: string) => void saved.delete(k) });
vi.stubGlobal("window", { setInterval: () => 0 });
vi.stubGlobal("AudioContext", Ctx);
vi.stubGlobal("AnalyserNode", class { connect() {} });
vi.stubGlobal("Audio", Quiet);
vi.stubGlobal("MediaMetadata", class {});
const { Player } = await import("./player");

const track = (file: string): Track => ({ file, id: "", title: file, group: "", groupName: "", version: "original", notLoopable: false } as unknown as Track);
const bars = 30; // of 2 s: the song's 60 s
const bundle = {
  beats: Array.from({ length: bars * 4 }, (_, i) => i * 0.5), downbeats: Array.from({ length: bars }, (_, i) => i * 4),
  sections: [{ startBar: 0, endBar: bars, group: 0 }], jumps: [], outroBar: null, loopable: true, gainDb: 0, bpm: 120, camelot: "8B",
} as unknown as Bundle;

/** A folder where each song's file arrives when `open` says so; `broken` ones never do. */
function folder(files: string[], broken: string[] = [], open: (f: string) => Promise<void> = async () => {}): Library {
  return {
    tracks: files.map(track), graph: null, jukebox: null,
    bundle: async () => bundle,
    source: { bytes: async (f: string) => { await open(f); if (broken.includes(f)) throw new Error("gone"); return new ArrayBuffer(1); } },
  } as unknown as Library;
}
const settle = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
const run = async (p: InstanceType<typeof Player>, seconds: number) => {
  for (let t = 0; t < seconds; t += 0.25) { now += 0.25; (p as unknown as { tick(): void }).tick(); await settle(); }
};

describe("the player", () => {
  it("gives each song its own speed, from its tempo", async () => {
    const p = new Player();
    const lib = folder(["quick", "calm"]);
    (lib as unknown as { bundle: (t: Track) => Promise<Bundle> }).bundle = async (t) => ({ ...bundle, bpm: t.file === "quick" ? 120 : 98 });
    p.setLibrary(lib);
    p.playTrack(track("quick"));
    await run(p, 1);
    p.setSpeed(1);
    await run(p, 1);
    expect(p.state().speed).toEqual({ name: "Slowed", rate: 0.72 });
    const from = p.position();
    await run(p, 10);
    expect(p.position() - from).toBeCloseTo(7.2);
    p.playTrack(track("calm"));
    await run(p, 1);
    expect(p.state().speed).toEqual({ name: "Slowed", rate: 0.88 });
    const calm = p.position();
    await run(p, 10);
    expect(p.position() - calm).toBeCloseTo(8.8);
  });

  it("names Artist vs Artist as the songs do, however the names were typed", () => {
    const p = new Player();
    p.setLibrary(folder(["Ann Lee - One.mp3", "Bob - Two.mp3"]));
    expect(p.startVersus("ann lee", " BOB ")).toBe(true);
    expect(p.state().versus).toMatchObject({ a: "Ann Lee", b: "Bob" });
    p.startVersus("lee", "bob"); // part of a name finds the songs too, but it's no artist's whole name
    expect(p.state().versus).toMatchObject({ a: "lee", b: "Bob" });
  });

  beforeEach(() => { now = 1; saved.clear(); saved.set("saics.shuffle", "false"); saved.set("saics.forever", "false"); });

  it("plays the song picked last, even when an earlier pick takes longer to open", async () => {
    let arrive = () => {};
    const p = new Player();
    p.setLibrary(folder(["a", "slow", "b"], [], (f) => (f === "slow" ? new Promise((r) => (arrive = r)) : Promise.resolve())));
    p.playTrack(track("slow"));
    p.playTrack(track("b"));
    await run(p, 1);
    expect(p.currentFile).toBe("b");
    arrive();
    await run(p, 1);
    expect(p.currentFile).toBe("b");
    expect(p.state().loading).toBe(false);
  });

  it("goes on to another song when the next one fails only after this one has ended", async () => {
    let fail = () => {};
    const p = new Player();
    p.setLibrary(folder(["a", "b", "c"], ["b"], (f) => (f === "b" ? new Promise((r) => (fail = r)) : Promise.resolve())));
    p.playTrack(track("a"));
    await run(p, 65);
    expect(p.currentFile).toBe("a"); // over, and waiting for b
    fail();
    await run(p, 3);
    expect(p.currentFile).toBe("c");
  });

  it("says once that a song coming up can't be opened, not on every bar", async () => {
    const p = new Player();
    const errors: string[] = [];
    p.on((e) => e?.type === "error" && errors.push(e.message));
    p.setLibrary(folder(["a", "b", "c"], ["b"]));
    p.playTrack(track("a"));
    await run(p, 62);
    expect(errors).toEqual(["Couldn't play b"]);
    expect(p.currentFile).toBe("c");
  });

  it("starts a station with the next song when its first can't be opened", async () => {
    const p = new Player();
    p.setLibrary(folder(["a", "b"], ["a"]));
    p.startStation(0);
    await run(p, 1);
    expect(p.currentFile).toBe("b");
  });

  it("goes back to the song really played before, in a mix that doesn't follow the queue", async () => {
    saved.set("saics.shuffle", "true"); // Next picks any other song
    const p = new Player();
    p.setLibrary(folder(["a", "b", "c", "d", "e", "f", "g", "h"]));
    p.startStation(0);
    await run(p, 1);
    const heard = [p.currentFile];
    for (let i = 0; i < 4; i++) {
      p.next(false);
      await run(p, 3);
      heard.push(p.currentFile);
    }
    expect(heard.every((f, i) => f !== heard[i - 1])).toBe(true);
    for (const f of heard.slice(0, -1).reverse()) {
      p.previous();
      await run(p, 2);
      expect(p.currentFile).toBe(f);
    }
    p.previous(); // nothing before the first song: from the top
    await run(p, 1);
    expect(p.currentFile).toBe(heard[0]);
  });

  it("leaves the song playing when the one picked by hand can't be opened", async () => {
    const p = new Player();
    p.setLibrary(folder(["a", "b", "c"], ["b"]));
    p.playTrack(track("a"));
    await run(p, 1);
    p.playTrack(track("b"));
    await run(p, 1);
    expect(p.currentFile).toBe("a");
  });

  describe("a song asked for while another plays, which takes a while to open", () => {
    type Inside = { issueMove(m: object, byHand?: boolean): Promise<void>; scheduleJump(from: number, to: number, label: string): void; tick(): void; entered: boolean; mix: object; ending: unknown };
    const cut = { kind: "cut", to: "B", toBar: 0, at: 2, pair: "cut", score: 0, offsetMs: 0 };
    async function waiting() {
      saved.set("saics.forever", "true");
      saved.set("saics.shuffle", "true");
      let arrive = () => {};
      const lib = folder(["a", "b"], [], (f) => (f === "b" ? new Promise((r) => (arrive = r)) : Promise.resolve()));
      (lib as { tracks: Track[] }).tracks = [{ ...track("a"), id: "A" }, { ...track("b"), id: "B" }];
      const p = new Player();
      p.setLibrary(lib);
      p.playTrack(lib.tracks[0]);
      await run(p, 1);
      expect(p.currentFile).toBe("a");
      return { p, inside: p as unknown as Inside, arrive: async () => { arrive(); await settle(); } };
    }

    it("comes at the next downbeat, however long ago the clock was last looked at (a hidden tab)", async () => {
      const { inside, p, arrive } = await waiting();
      void inside.issueMove(cut);
      now += 3.6; // two downbeats go by without a tick
      await arrive();
      await run(p, 3);
      expect(p.currentFile).toBe("b");
    });

    it("isn't lost to a jump that was planned while it opened", async () => {
      const { inside, p, arrive } = await waiting();
      inside.entered = true;
      inside.mix = { newSong: () => cut, nextNow: () => cut, step: () => ({ kind: "play" }), peek: () => null, left() {}, forever: false };
      p.next(false);
      inside.scheduleJump(2, 0, "again");
      await arrive();
      await run(p, 5);
      expect(p.currentFile).toBe("b");
    });

    it("isn't lost to End on time", async () => {
      const { inside, p, arrive } = await waiting();
      inside.entered = true;
      inside.mix = { newSong: () => cut, nextNow: () => cut, step: () => ({ kind: "play" }), peek: () => null, left() {}, forever: false };
      inside.ending = { step: () => ({ kind: "play" }) };
      p.next(false);
      await arrive();
      await run(p, 5);
      expect(p.currentFile).toBe("b");
    });
  });
});
