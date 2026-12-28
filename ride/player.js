import { SR } from "./song.js";

const GAP_BARS = 12;
const AHEAD_BARS = 2;

/** The demo songs, a playhead you can push, and jumps that land on matching downbeats. */
export class Player {
  songs = []; ctx = null; playing = false; forever = true; song = 0; rate = 0; speed = 1; next = null; jumps = 0;
  #pos = 0; #t = 0; #last = 0; #uses = new Map(); #want = false; #on = {};
  constructor() {
    this.ready = this.#press(0);
    this.both = this.ready.then(() => this.#press(1));
    setInterval(() => this.#plan(), 100);
  }
  on(name, f) { (this.#on[name] ??= []).push(f); return this; }
  #tell(name, v) { for (const f of this.#on[name] ?? []) f(v); }
  #press(i) {
    this.press ??= new Worker(new URL("./press.js", import.meta.url), { type: "module" });
    return new Promise((done) => {
      this.press.addEventListener("message", ({ data: m }) => {
        if (m.i !== i) return;
        this.songs[i] = { ...m.r, jumps: m.jumps };
        if (this.deck) this.#send(i);
        done();
      });
      this.press.postMessage(i);
    });
  }
  #send(i) { if (this.songs[i]) this.deck.port.postMessage({ type: "song", i, samples: this.songs[i].samples }); }
  /** Call it on every press: a finger going down isn't enough for a browser to allow sound, and a call can take it away. */
  async wake() {
    if (this.waking) { if (this.ctx.state !== "running") this.ctx.resume(); return this.waking; }
    this.waking = (async () => {
      this.ctx = new AudioContext({ sampleRate: SR });
      this.ctx.resume();
      await this.ctx.audioWorklet.addModule(new URL("./worklet.js", import.meta.url));
      this.deck = new AudioWorkletNode(this.ctx, "deck", { numberOfInputs: 0, outputChannelCount: [1] });
      this.filter = new BiquadFilterNode(this.ctx, { type: "lowpass", frequency: 15000, Q: 0.4 });
      this.ears = new AnalyserNode(this.ctx, { fftSize: 1024, smoothingTimeConstant: 0.72 });
      const room = new DelayNode(this.ctx, { delayTime: 0.011 });
      const both = new ChannelMergerNode(this.ctx, { numberOfInputs: 2 });
      this.deck.connect(this.filter).connect(this.ears);
      this.ears.connect(both, 0, 0); this.ears.connect(room).connect(both, 0, 1);
      both.connect(this.ctx.destination);
      this.deck.port.onmessage = ({ data: m }) => {
        if (m.type === "at") { this.song = m.song; this.#pos = m.pos; this.rate = m.rate; this.#t = performance.now(); return; }
        const [fromBar, toBar] = [m.fromBar, m.toBar];
        this.#pos = m.to; this.song = m.song; this.#t = performance.now();
        this.next = null; this.#last = toBar; this.#want = false; this.jumps++;
        this.#tell("jump", { fromBar, toBar, song: m.song, crossed: m.crossed });
      };
      await this.ready;
      this.songs.forEach((_, i) => this.#send(i));
    })();
    return this.waking;
  }
  async toggle(on = !this.playing) {
    this.playing = on; this.#tell("state");
    await this.wake();
    this.deck.port.postMessage({ type: "play", on: this.playing });
  }
  hand(v) { this.deck?.port.postMessage({ type: "hand", v }); }
  setSpeed(v) { this.speed = v; this.deck?.port.postMessage({ type: "speed", v }); }
  vinyl(on) { this.isVinyl = on; this.filter?.frequency.setTargetAtTime(on ? 2600 : 15000, this.ctx.currentTime, 0.1); }
  seek(bar, song = this.song) {
    if (!this.songs[song] || !this.deck) return;
    this.#clear(); this.#last = bar;
    this.deck.port.postMessage({ type: "seek", song, to: Math.round(bar * this.songs[song].barS * SR) });
  }
  /** Take the next match, whichever bar it's on. */
  jumpSoon() { this.#want = true; this.#clear(); }
  /** Into the other song on the next downbeat. */
  cross() {
    const other = 1 - this.song;
    if (!this.songs[other] || !this.deck) return false;
    const from = Math.ceil(this.bar + 0.15);
    this.#set(from, 8 + (from % 8), other, true);
    return true;
  }
  get seconds() { return Math.max(0, (this.#pos / SR) + this.rate * Math.min(0.25, (performance.now() - this.#t) / 1000)); }
  get bar() { const s = this.songs[this.song]; return s ? this.seconds / s.barS : 0; }
  get section() { return this.songs[this.song]?.names[Math.floor(this.bar)] ?? "intro"; }
  /** `n` levels from low to high, 0 to 1. */
  levels(n) {
    const out = new Float32Array(n);
    if (!this.ears) return out;
    this.bins ??= new Uint8Array(this.ears.frequencyBinCount);
    this.ears.getByteFrequencyData(this.bins);
    for (let i = 0; i < n; i++) {
      const a = Math.floor(2 * 170 ** (i / n)); const b = Math.max(a + 1, Math.floor(2 * 170 ** ((i + 1) / n)));
      let m = 0;
      for (let k = a; k < b; k++) m = Math.max(m, this.bins[k]);
      out[i] = (m / 255) ** 1.6;
    }
    return out;
  }
  #clear() { this.next = null; this.deck?.port.postMessage({ type: "seam", seam: null }); }
  #set(fromBar, toBar, song, crossed = false) {
    const k = this.songs[this.song].barS * SR;
    this.next = { fromBar, toBar, song, crossed };
    this.deck.port.postMessage({ type: "seam", seam: { ...this.next, from: Math.round(fromBar * k), to: Math.round(toBar * this.songs[song].barS * SR) } });
  }
  #plan() {
    const s = this.songs[this.song];
    if (!this.playing || !s || !this.deck) return;
    const bar = this.bar;
    if (bar >= s.bars) return this.seek(0);
    if (this.next && bar > this.next.fromBar + 0.2) this.#clear();
    if (this.next || !this.forever) return;
    const first = Math.ceil(bar + 0.15);
    const ok = (b) => s.names[b] !== "intro" && s.names[b] !== "outro";
    for (let b = first; b <= first + AHEAD_BARS && b < s.bars; b++) {
      const last = b >= s.bars - 12;
      if (!ok(b) || !(this.#want || last || b - this.#last >= GAP_BARS)) continue;
      const best = s.jumps[b].filter((j) => ok(j.to))
        .map((j) => ({ to: j.to, v: j.score - 0.3 * (this.#uses.get(`${this.song}:${b}>${j.to}`) ?? 0) }))
        .sort((x, y) => y.v - x.v)[0];
      if (!best || (best.v < 0.6 && !last && !this.#want)) continue;
      const key = `${this.song}:${b}>${best.to}`;
      this.#uses.set(key, (this.#uses.get(key) ?? 0) + 1);
      return this.#set(b, best.to, this.song);
    }
  }
}
