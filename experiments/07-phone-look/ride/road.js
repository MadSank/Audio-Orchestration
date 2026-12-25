// The night ride: a road made of the song, hills made of its sound, and a sun that is a record.
import { mix, clamp, smooth } from "./ui.js";
const TAU = Math.PI * 2, PAPER = "#EEE5D3", RED = "#E8452A", NIGHT = "#0E0C0A";
const PALETTE = { // sky by the horizon, sun, ridge line
  intro: ["#16130F", "#CFC5B0", "#8d8371"], verse: ["#1d130e", RED, "#CFC5B0"], verse2: ["#24130d", RED, PAPER],
  chorus: ["#5a1a0e", PAPER, "#F26A50"], chorus2: ["#6d1f10", PAPER, "#F58B73"], break: ["#101216", "#7f97a3", "#9fb3bd"], outro: ["#16130F", "#CFC5B0", "#8d8371"],
};
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const css = (c, a = 1) => `rgba(${c.map(Math.round).join(",")},${a})`;
const rnd = (i) => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };
const STEP = 0.36, FAR = 15, NEAR = 0.55, COLS = 34, BEAT = 0.9, STEEP = 1.18, ROAD = 0.62, WIDE = 7.5, CAM = 0.62;

// how far up the wall each of the groove's lines runs
const LINES = [0.16, 0.34, 0.54, 0.77, 1.03, 1.33, 1.68, 2.08, 2.55, 3.1, 3.75, 4.5, 5.4, 6.5];

export class Road {
  past = new Float32Array(80); clock = 0; t = 0;
  rows = []; made = 0; dist = 0; spin = 0; lean = 0; look = PALETTE.verse.map(rgb);
  constructor(player) { this.player = player; for (let z = NEAR; z < FAR; z += STEP) this.rows.push(this.#row(z, null)); }
  #row(z, lv) {
    const h = new Float32Array(COLS * 2), m = this.made++;
    for (let s = 0; s < 2; s++) for (let k = 0; k < COLS; k++) {
      const far = k / COLS, b = Math.min(11, Math.floor(far * 12));
      const l = lv ? lv[b] : 0.25 + 0.55 * rnd(m * 13 + b * 7) * (0.5 + 0.5 * Math.sin(m * 0.21 + b));
      h[s * COLS + k] = (0.12 + l * 1.15) * (0.35 + 1.5 * far ** 0.8) * (0.55 + 0.75 * rnd(m * 3.7 + k * 1.9 + s * 50));
    }
    return { z, h };
  }
  /**
   * One shape all the way: the record's lines lie flat, fold up into the groove's walls (sunk: 0 to 1),
   * and fall open again into the land beside the road (open: 0 to 1), the far end first. up: 0 riding, 1 looking up at the sun,
   * which is then at `sun` ({x, y, r}). side: how far the sun stands to the right. disc: the sun's own fade.
   */
  draw(g, W, H, dt, { aim, sunk = 1, open, up, sun, side, bass, flash, disc, still }) {
    const p = this.player, on = p.playing, barS = p.songs[p.song]?.barS ?? 2.07, beats = p.bar * 4;
    const v = (on ? Math.max(0, p.rate) : still ? 0 : 0.12) * (4 / barS) * BEAT; this.dist += v * dt; this.spin += v * dt * 0.06;
    this.lean = mix(this.lean, still ? 0 : aim, 1 - Math.exp(-dt * 3));
    // each beat is a pulse of light that runs away from you down the groove
    this.t += dt; this.clock += dt; const beatNow = on ? bass : still ? 0 : 0.5 * Math.max(0, Math.sin(this.t * 3)) ** 6;
    while (this.clock > 1 / 60) { this.clock -= 1 / 60; this.past.copyWithin(1, 0); this.past[0] = beatNow; }
    const pulse = (z) => { const q = clamp((z - NEAR) / FAR) * 72, i = Math.floor(q); return mix(this.past[i], this.past[i + 1], q - i); };
    const opened = (z) => smooth(0, 1, open * 1.75 - 0.75 * (1 - clamp(z / FAR)));
    const risen = (z) => smooth(0, 1, sunk * 1.6 - 0.6 * clamp(z / FAR));
    const wig = (z) => (still ? 0 : (0.05 + pulse(z) * 0.2) * Math.sin(z * 1.25 + this.t * 2.2) * risen(z) * (1 - opened(z)) * Math.min(1, z / 2) * (1 - 0.6 * clamp(z / FAR)));
    const pal = PALETTE[on ? p.section : "verse"]; this.look = this.look.map((c, i) => c.map((x, k) => mix(x, rgb(pal[i])[k], 1 - Math.exp(-dt * 2.2))));
    // what the sound was when a hill was made is the shape it keeps
    const rows = this.rows; for (const r of rows) r.z -= v * dt;
    while (rows.length && rows[0].z < NEAR - STEP) rows.shift();
    while (!rows.length || rows.at(-1).z < FAR) rows.push(this.#row((rows.at(-1)?.z ?? NEAR) + STEP, on ? p.levels(12) : null));

    const cx = W / 2, hy = H * (W < 660 ? 0.55 : 0.5), F = Math.max(H * 0.62, W * 0.4), dist = this.dist, lean = this.lean * open;
    const [sky, sunC, line] = this.look;
    g.fillStyle = NIGHT; g.fillRect(-9, -9, W + 200, H + 18);
    g.save(); g.translate(cx, H * 0.8); g.rotate(-lean * 0.075 * (1 - up)); g.scale(1.12, 1.12); g.translate(-cx, -H * 0.8);
    const sink = up * H * 1.05; // looking up, the land drops away
    const hz = hy + sink;
    const grad = g.createLinearGradient(0, hz - hy, 0, hz); grad.addColorStop(0.1, css(sky, 0)); grad.addColorStop(1, css(sky)); g.globalAlpha = open * (1 - up); g.fillStyle = grad; g.fillRect(-W, -H * 0.2, W * 3, hz + H * 0.2); g.globalAlpha = 1;
    const bend = (Math.sin(dist * 0.045) * 0.032 + Math.sin(dist * 0.017) * 0.03) * open + lean * 0.012;
    const X = (x, z) => cx + ((x - lean * 0.35 + bend * z * z * 0.4 + wig(z)) * F) / z, Y = (y, z) => hz + ((CAM - y) * F) / z;
    // the sun rises as the walls fall, and at the end it is the record itself
    const back = (x, y) => [(x - cx) / 1.12 + cx, (y - H * 0.8) / 1.12 + H * 0.8];
    const R0 = Math.min(W, H) * 0.3 * (1 + bass * 0.05), [tx, ty] = back(sun.x, sun.y);
    const R = mix(R0, sun.r / 1.12, up), sx = mix(X(0, FAR) * 0.45 + cx * 0.55 + side * W * 0.2, tx, up), sy = mix(hy - R0 * 0.32 + (1 - smooth(0.05, 0.75, open)) * R0 * 1.7, ty, up);
    g.globalAlpha = disc * smooth(0.02, 0.2, open); g.fillStyle = css(sunC); g.beginPath(); g.arc(sx, sy, R, 0, TAU); g.fill();
    g.strokeStyle = "rgba(14,12,10,.34)"; g.lineWidth = 1.2; for (let k = 0; k < 13; k++) { g.beginPath(); g.arc(sx, sy, Math.min(R, R * (0.42 + k * 0.043) + (k % 3 === 0 ? bass * 3 : 0)), 0, TAU); g.stroke(); }
    g.save(); g.translate(sx, sy); g.rotate(this.spin * TAU * 0.5); g.fillStyle = "rgba(14,12,10,.2)"; for (const a of [0, Math.PI]) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, R, a, a + 0.42); g.fill(); } g.restore();
    g.fillStyle = NIGHT; g.beginPath(); g.arc(sx, sy, R * 0.34, 0, TAU); g.fill(); g.fillStyle = css(sunC); g.beginPath(); g.arc(sx, sy, R * 0.045, 0, TAU); g.fill(); g.globalAlpha = 1;
    if (up > 0.97) return g.restore();
    g.fillStyle = NIGHT; g.fillRect(-W, hz, W * 3, H * 2);
    // far to near, so each row hides what's behind it. A row folds up into walls, or lies down into hills.
    const hill = smooth(0.35, 1, open), paper = rgb(PAPER), red = rgb(RED), night = rgb(NIGHT), across = Array.from({ length: COLS }, (_, k) => (k / COLS) ** 1.35 * WIDE);
    const fold = (z) => { const a = STEEP * risen(z) * (1 - opened(z)); return [Math.cos(a), Math.sin(a)]; };
    const point = (s, d, z, c, y = 0) => [X((s ? 1 : -1) * (ROAD + d * c[0]), z), Y(d * c[1] + y, z)];
    const high = (r, s, d, land) => { const k = Math.min(COLS - 1.001, (d / WIDE) ** (1 / 1.35) * COLS), i = Math.floor(k); return mix(i ? r.h[s * COLS + i] : 0, r.h[s * COLS + i + 1], k - i) * land; };
    let behind = null;
    for (let i = rows.length - 1; i >= 0; i--) {
      const r = rows[i], z = Math.max(r.z, NEAR * 0.55), near = 1 - z / FAR, c = fold(z), o = opened(z), land = o * smooth(FAR, FAR * 0.72, z);
      if (behind) { // the lines between this row and the one behind it
        const parts = still || z > 5 ? 1 : z > 2 ? 3 : 6;
        for (let n = 0; n < LINES.length; n++) {
          const d = LINES[n], mid = (z + behind.z) / 2, lit = (1 - opened(mid)) * smooth(FAR, FAR * 0.5, mid) * smooth(0, 0.25, sunk);
          if (lit < 0.02) continue;
          const hue = n / (LINES.length - 1), beat = pulse(mid), glow = lit * Math.min(1, mix(0.34, 0.5, risen(mid)) + beat * 0.8) * (n % 2 ? 0.5 : 1), warm = risen(mid);
          g.strokeStyle = css(red.map((q, j) => mix(night[j], mix(paper[j], mix(q, paper[j], hue), warm), glow))); g.lineCap = "round"; g.globalAlpha = Math.min(1, lit * 2.5);
          for (let s = 0; s < 2; s++) for (let q = 0; q < parts; q++) {
            const z1 = mix(behind.z, z, q / parts), z2 = mix(behind.z, z, (q + 1) / parts), h1 = high(behind, s, d, behind.land), h2 = high(r, s, d, land);
            const p1 = point(s, d, z1, fold(z1), mix(h1, h2, q / parts)), p2 = point(s, d, z2, fold(z2), mix(h1, h2, (q + 1) / parts));
            g.lineWidth = Math.max(0.6, ((0.016 + pulse((z1 + z2) / 2) * 0.03 * warm) * F) / ((z1 + z2) / 2)); g.beginPath(); g.moveTo(...p1); g.lineTo(...p2); g.stroke();
          }
        }
        g.globalAlpha = 1;
      }
      const out = 0.05 * risen(z) * (1 - o); // drawn a little behind the walls, so it never cuts into their lines
      g.beginPath();
      for (let k = COLS - 1; k >= 0; k--) g.lineTo(...point(0, across[k] + out, z, c, k ? r.h[k] * land : 0));
      for (let k = 0; k < COLS; k++) g.lineTo(...point(1, across[k] + out, z, c, k ? r.h[COLS + k] * land : 0));
      if (o > 0.02) { g.lineCap = "butt"; g.strokeStyle = css(line, (0.12 + near ** 1.6 * 0.8) * o); g.lineWidth = 0.7 + near ** 3 * 2.2; g.stroke(); }
      // a beat is a ring of light round the groove, running away from you
      const ring = pulse(z) * risen(z) * (1 - o) * smooth(FAR, FAR * 0.5, z);
      if (ring > 0.03) { g.lineCap = "butt"; g.strokeStyle = css(rgb("#F26A50"), Math.min(0.9, ring)); g.lineWidth = Math.max(0.6, (0.02 * F) / z); g.stroke(); }
      const y0 = Y(0, z), wide = W * 2.5; g.lineTo(wide, Y(across[COLS - 1] * c[1], z)); g.lineTo(wide, y0 + H); g.lineTo(W - wide, y0 + H); g.lineTo(W - wide, Y(across[COLS - 1] * c[1], z)); g.closePath(); { const w = risen(z) * (1 - o), glow = w * (0.05 + ring * 0.32) * (0.35 + near * 0.65); g.fillStyle = css([14 + near * 5, 12 + near * 4, 10 + near * 3].map((q, j) => mix(q, red[j], glow))); g.fill(); }
      behind = { z, h: r.h, land }; if (r.z < NEAR * 0.55) continue;
    }
    const strip = (x, w, a, c, y = 0) => { if (a < 0.01) return; g.beginPath(); for (let z = NEAR * 0.8; z <= FAR * 1.2; z *= 1.14) g.lineTo(X(x - w, z), Y(y, z)); for (let z = FAR * 1.2; z >= NEAR * 0.8; z /= 1.14) g.lineTo(X(x + w, z), Y(y, z)); g.closePath(); g.fillStyle = css(c, a); g.fill(); };
    for (const s of [-1, 1]) strip(s * ROAD, 0.022, mix(0.35, 0.95, sunk) * smooth(0, 0.25, sunk), red.map((q, i) => mix(q, paper[i], open)));
    for (const x of [-0.4, -0.2, 0, 0.2, 0.4]) strip(x, 0.004, 0.28 * hill, paper);
    const reach = Math.floor((FAR - NEAR) / BEAT), start = on ? beats : dist / BEAT;
    for (let b = Math.ceil(start) + reach; b >= Math.floor(start); b--) {
      const z = NEAR + (b - start) * BEAT; if (z < NEAR * 0.9 || z > FAR) continue; const one = b % 4 === 0, d = one ? 0.075 : 0.022;
      g.fillStyle = css(one ? red : paper, (one ? 1 : 0.5) * smooth(FAR, FAR * 0.4, z) * opened(z)); g.beginPath(); g.moveTo(X(-ROAD, z), Y(0, z)); g.lineTo(X(ROAD, z), Y(0, z)); g.lineTo(X(ROAD, z + d), Y(0, z + d)); g.lineTo(X(-ROAD, z + d), Y(0, z + d)); g.fill();
    }
    // a jump is a gate, and you reach it on its downbeat
    if (p.next && on) {
      const z = NEAR + (p.next.fromBar * 4 - beats) * BEAT;
      if (z > 0.2 && z < FAR) {
        const y = Y(1.05, z), rr = (1.5 * F) / z, x = X(0, z), c = rgb(p.next.crossed ? PAPER : RED), a = smooth(FAR, FAR * 0.6, z) * hill;
        g.save(); g.beginPath(); g.rect(-W, -H, W * 3, H + Y(0, z)); g.clip();
        for (const [w, al] of [[0.34, 0.14], [0.17, 0.3], [0.07, 1]]) { g.beginPath(); g.arc(x, y, rr, 0, TAU); g.lineWidth = (w * F) / z; g.strokeStyle = css(c, al * a); g.stroke(); }
        for (let k = 0; k < 24; k++) { const q = (k / 24) * TAU + dist * 0.3, l = 1.2 + bass * 0.25; g.beginPath(); g.moveTo(x + Math.cos(q) * rr * 1.1, y + Math.sin(q) * rr * 1.1); g.lineTo(x + Math.cos(q) * rr * l, y + Math.sin(q) * rr * l); g.lineWidth = (0.02 * F) / z; g.strokeStyle = css(c, a); g.stroke(); }
        g.restore();
      }
    }
    g.restore();
    if (flash > 0 && !still) for (let k = 0; k < 70; k++) { // through the gate: speed lines, never a full flash
      const q = rnd(k) * TAU, M = Math.max(W, H), a = M * (0.18 + (1 - flash) * 0.6 + rnd(k + 90) * 0.25), l = M * 0.35 * flash;
      g.strokeStyle = css(rgb("#F26A50"), flash * 0.75 * hill * (1 - up)); g.lineWidth = 1 + rnd(k + 7) * 3; g.beginPath(); g.moveTo(cx + Math.cos(q) * a, hy + Math.sin(q) * a); g.lineTo(cx + Math.cos(q) * (a + l), hy + Math.sin(q) * (a + l)); g.stroke();
    }
  }
}
