/**
 * The road: the song playing, as land you ride through (experiments/06-website-previews). Each line
 * is one of its beats, red where a bar starts; the hills are what it sounded like as they came over
 * the horizon; a gate is the next jump or song, reached on its downbeat. The sky is left clear: the
 * record shows through it as the sun.
 */
import { beatAt, beatLines, fakeBeats, groupAt, ride } from "../core/roadTime";
import type { Player } from "../audio/player";

type Rgb = [number, number, number];
const TAU = Math.PI * 2;
const PAPER: Rgb = [238, 229, 211];
const RED: Rgb = [232, 69, 42];
const NIGHT: Rgb = [14, 12, 10];
/** By section group, so parts that sound alike look alike: the sky by the horizon, the sun, the ridges. */
const LOOKS: [Rgb, Rgb, Rgb][] = [
  [[34, 20, 14], RED, [207, 197, 176]],
  [[90, 26, 14], PAPER, [242, 106, 80]],
  [[22, 24, 29], [127, 151, 163], [159, 179, 189]],
  [[52, 24, 12], [240, 160, 92], [238, 229, 211]],
  [[60, 18, 16], [242, 106, 80], [245, 139, 115]],
];
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const smooth = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const css = (c: Rgb, a = 1) => `rgba(${c.map(Math.round).join(",")},${a})`;
const rnd = (i: number) => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };
const STEP = 0.36, FAR = 15, NEAR = 0.55, COLS = 34, BEAT = 0.9, ROAD = 0.62, WIDE = 7.5, CAM = 0.62;
/** Where the horizon is, down the panel. The record sits on it (styles.css, .np.road). */
export const HORIZON = 0.52;

interface Row { z: number; h: Float32Array }

export class Road {
  private rows: Row[] = [];
  /** Land ridden past and land not reached yet, nearest last: a hand turning the record back finds the same hills. */
  private behind: Row[] = [];
  private ahead: Row[] = [];
  private made = 0;
  private dist = 0;
  private lean = 0;
  private flash = 0;
  private file = "";
  private beat: number | null = null;
  private fake = fakeBeats(600);
  private gateAge = 0;
  private gateAt = -1;
  look: [Rgb, Rgb, Rgb] = LOOKS[0].map((c) => [...c]) as [Rgb, Rgb, Rgb];

  constructor() {
    this.rows.push(this.row(NEAR, null));
    this.travel(0);
  }

  private row(z: number, lv: Float32Array | null) {
    const h = new Float32Array(COLS * 2);
    const m = this.made++;
    for (let s = 0; s < 2; s++) for (let k = 0; k < COLS; k++) {
      const far = k / COLS, b = Math.min(11, Math.floor(far * 12));
      const l = lv ? lv[b] : 0.25 + 0.55 * rnd(m * 13 + b * 7) * (0.5 + 0.5 * Math.sin(m * 0.21 + b));
      h[s * COLS + k] = (0.12 + l * 1.15) * (0.35 + 1.5 * far ** 0.8) * (0.55 + 0.75 * rnd(m * 3.7 + k * 1.9 + s * 50));
    }
    return { z, h };
  }

  land(): readonly Row[] { return this.rows; }

  /** Moves the land towards you by `d`, or away when it's less than 0. */
  travel(d: number, lv: Float32Array | null = null) {
    const rows = this.rows, eps = 1e-6;
    for (const r of rows) r.z -= d;
    const put = (r: Row | undefined, z: number) => (r ? ((r.z = z), r) : this.row(z, lv));
    while (rows[0].z > NEAR + eps) rows.unshift(put(this.behind.pop(), rows[0].z - STEP));
    while (rows[rows.length - 1].z < FAR - eps) rows.push(put(this.ahead.pop(), rows[rows.length - 1].z + STEP));
    while (rows[0].z < NEAR - STEP - eps) this.behind.push(rows.shift()!);
    while (rows[rows.length - 2].z >= FAR - eps) this.ahead.push(rows.pop()!);
    if (this.behind.length > 3000) this.behind.splice(0, 1000);
    if (this.ahead.length > 3000) this.ahead.splice(0, 1000);
  }

  /** A jump or a new song: speed lines, never a full flash. */
  through() { this.flash = 1; }

  /** rise: 0 the land is below the screen, 1 it's all here. Returns the look now, for the sun and the sky. */
  draw(g: CanvasRenderingContext2D, W: number, H: number, dt: number, o: { player: Player | null; aim: number; rise: number; still: boolean; hand?: { s: number; bar: number } | null }) {
    const song = o.player?.road() ?? null;
    const on = !!o.player?.playing && !!song;
    const beats = song ? (song.beats ?? this.fake.beats) : this.fake.beats;
    const downbeats = song ? (song.beats ? song.downbeats : []) : this.fake.downbeats;
    const at = song ? beatAt(beats, o.hand?.s ?? o.player!.position()) : this.dist / BEAT;

    // The land moves by the beats that went by, so it slows with the song; a jump doesn't jolt it.
    // Under a hand it goes back and forth with the record.
    const same = song != null && song.file === this.file, held = !!o.hand;
    const by = song ? ride(same ? this.beat : null, at, held, on, dt) : o.still ? 0 : 0.35 * dt;
    if (song && !held && (!same || (this.beat != null && Math.abs(at - this.beat) > 1))) this.behind = [], this.ahead = []; // elsewhere now
    this.beat = song ? at : null;
    this.file = song?.file ?? "";
    this.dist += by * BEAT;
    this.lean = mix(this.lean, o.still ? 0 : o.aim, 1 - Math.exp(-dt * 3));
    this.flash = Math.max(0, this.flash - dt * 1.7);
    const bar = o.hand ? Math.floor(o.hand.bar) : (song?.bar ?? -1);
    const group = song && bar >= 0 ? groupAt(song.sections, bar) : null;
    const want = LOOKS[group == null ? 0 : Math.abs(group) % LOOKS.length];
    this.look = this.look.map((c, i) => c.map((x, k) => mix(x, want[i][k], 1 - Math.exp(-dt * 2.2)))) as [Rgb, Rgb, Rgb];
    const levels = on ? o.player!.levels(12) : null;
    const bass = levels ? clamp(levels[0] * 0.7 + levels[1] * 0.5) : 0;

    const rows = this.rows;
    this.travel(by * BEAT, levels);

    const line = this.look[2];
    const cx = W / 2, hz = H * HORIZON + (1 - o.rise) * H * 0.6, F = Math.max(H * 0.62, W * 0.4), lean = this.lean;
    g.clearRect(0, 0, W, H);
    if (o.rise <= 0.001) return this.look;
    g.save();
    g.translate(cx, H * 0.8); g.rotate(-lean * 0.05); g.translate(-cx, -H * 0.8);
    const bend = Math.sin(this.dist * 0.045) * 0.032 + Math.sin(this.dist * 0.017) * 0.03 + lean * 0.012;
    const X = (x: number, z: number) => cx + ((x - lean * 0.35 + bend * z * z * 0.4) * F) / z;
    const Y = (y: number, z: number) => hz + ((CAM - y) * F) / z;
    g.fillStyle = css(NIGHT); g.fillRect(-W, hz, W * 3, H * 2);
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i];
      if (r.z < NEAR) continue;
      const near = 1 - r.z / FAR, grown = smooth(FAR, FAR * 0.72, r.z), y0 = Y(0, r.z);
      g.beginPath();
      for (let k = COLS - 1; k >= 0; k--) g.lineTo(X(-ROAD - (k / COLS) ** 1.35 * WIDE, r.z), k ? Y(r.h[k] * grown, r.z) : y0);
      for (let k = 0; k < COLS; k++) g.lineTo(X(ROAD + (k / COLS) ** 1.35 * WIDE, r.z), k ? Y(r.h[COLS + k] * grown, r.z) : y0);
      g.strokeStyle = css(line, 0.12 + near ** 1.6 * 0.8); g.lineWidth = 0.7 + near ** 3 * 2.2; g.stroke();
      // down to where the next rows' land begins: they cover the rest
      const foot = Math.min(H * 1.4, Y(0, Math.max(NEAR * 0.8, r.z - STEP * 2)) + 6);
      g.lineTo(W * 1.3, y0 + 4); g.lineTo(W * 1.3, foot); g.lineTo(-W * 0.3, foot); g.lineTo(-W * 0.3, y0 + 4); g.closePath();
      g.fillStyle = `rgb(${14 + near * 5},${12 + near * 4},${10 + near * 3})`; g.fill();
    }
    const strip = (x: number, w: number, a: number) => {
      g.beginPath();
      for (let z = NEAR * 0.8; z <= FAR * 1.2; z *= 1.14) g.lineTo(X(x - w, z), Y(0, z));
      for (let z = FAR * 1.2; z >= NEAR * 0.8; z /= 1.14) g.lineTo(X(x + w, z), Y(0, z));
      g.closePath(); g.fillStyle = css(PAPER, a); g.fill();
    };
    for (const s of [-1, 1]) strip(s * ROAD, 0.022, 0.95);
    for (const x of [-0.4, -0.2, 0, 0.2, 0.4]) strip(x, 0.004, 0.28);
    for (const l of beatLines(downbeats, at, Math.floor((FAR - NEAR) / BEAT)).reverse()) {
      const z = NEAR + (l.beat - at) * BEAT;
      if (z < NEAR * 0.9 || z > FAR) continue;
      const d = l.one ? 0.075 : 0.022;
      g.fillStyle = css(l.one ? RED : PAPER, (l.one ? 1 : 0.5) * smooth(FAR, FAR * 0.4, z));
      g.beginPath(); g.moveTo(X(-ROAD, z), Y(0, z)); g.lineTo(X(ROAD, z), Y(0, z)); g.lineTo(X(ROAD, z + d), Y(0, z + d)); g.lineTo(X(-ROAD, z + d), Y(0, z + d)); g.fill();
    }

    // Always full size, and faded in: grown from nothing, its thick lines made a little red record.
    const gate = held ? null : (song?.gate ?? null);
    if (!gate || gate.at !== this.gateAt) this.gateAge = 0;
    this.gateAt = gate?.at ?? -1;
    this.gateAge = Math.min(1, this.gateAge + dt * 1.6);
    if (gate) {
      const z = NEAR + (beatAt(beats, gate.at) - at) * BEAT;
      if (z > 0.2 && z < FAR) {
        const a = smooth(FAR, FAR * 0.6, z) * smooth(0, 1, this.gateAge), y = Y(1.05, z), r = (1.5 * F) / z, x = X(0, z), c = gate.crossed ? PAPER : RED;
        g.save(); g.beginPath(); g.rect(-W, -H, W * 3, H + Y(0, z)); g.clip();
        for (const [w, al] of [[0.34, 0.14], [0.17, 0.3], [0.07, 1]]) { g.beginPath(); g.arc(x, y, r, 0, TAU); g.lineWidth = (w * F) / z; g.strokeStyle = css(c, al * a); g.stroke(); }
        for (let k = 0; k < 24; k++) {
          const q = (k / 24) * TAU + this.dist * 0.3, l = 1.2 + bass * 0.25;
          g.beginPath(); g.moveTo(x + Math.cos(q) * r * 1.1, y + Math.sin(q) * r * 1.1); g.lineTo(x + Math.cos(q) * r * l, y + Math.sin(q) * r * l);
          g.lineWidth = (0.02 * F) / z; g.strokeStyle = css(c, a); g.stroke();
        }
        g.restore();
      }
    }
    g.restore();
    if (this.flash > 0 && !o.still) for (let k = 0; k < 70; k++) {
      const q = rnd(k) * TAU, M = Math.max(W, H), a = M * (0.18 + (1 - this.flash) * 0.6 + rnd(k + 90) * 0.25), l = M * 0.35 * this.flash;
      g.strokeStyle = css([242, 106, 80], this.flash * 0.75); g.lineWidth = 1 + rnd(k + 7) * 3;
      g.beginPath(); g.moveTo(cx + Math.cos(q) * a, hz + Math.sin(q) * a); g.lineTo(cx + Math.cos(q) * (a + l), hz + Math.sin(q) * (a + l)); g.stroke();
    }
    return this.look;
  }
}
