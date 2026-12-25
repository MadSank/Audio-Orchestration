// A departure board: what is playing, and what leaves next. Every change clatters round.
import { W, H, text, keys, clamp, rnd } from "./kit.js";
const ABC = " ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789", DOWN = "9876543210 ";
class Row {
  constructor(n, abc = ABC) { this.abc = abc; this.blank = abc.indexOf(" "); this.c = Array.from({ length: n }, (_, i) => ({ a: this.blank, to: this.blank, t: -i * 0.4 })); }
  set(s) { s = s.toUpperCase(); this.c.forEach((q, i) => { const to = (this.abc.indexOf(s[i] ?? " ") + this.abc.length + (this.abc.includes(s[i] ?? " ") ? 0 : this.blank + 1)) % this.abc.length; if (to !== q.to) { q.to = to; if (q.a === to) q.a = to; q.t = -i * 0.35; } }); return this; }
  draw(g, x, y, w, h, dt, ink, calm) {
    const font = `600 ${h * 0.78}px Archivo`, gap = Math.max(2, w * 0.08);
    this.c.forEach((q, i) => { if (q.a !== q.to) { q.t += dt * (this.abc === ABC ? 62 : 14); if (calm) q.a = q.to; while (q.t >= 1 && q.a !== q.to) { q.a = (q.a + 1) % this.abc.length; q.t -= 1; } } const X = x + i * w, cw = w - gap, m = y + h / 2, move = q.a !== q.to && q.t > 0 ? q.t : 0, now = this.abc[q.a], then = this.abc[(q.a + 1) % this.abc.length];
      const half = (ch, top, k = 1, shade = 0) => { g.save(); g.translate(0, m); g.scale(1, k); g.translate(0, -m); g.beginPath(); top ? g.roundRect(X, y, cw, h / 2 - 0.35, [3, 3, 0, 0]) : g.roundRect(X, m + 0.35, cw, h / 2 - 0.35, [0, 0, 3, 3]); const l = g.createLinearGradient(0, y, 0, y + h); l.addColorStop(0, "#2B2B2A"); l.addColorStop(0.49, "#1C1C1B"); l.addColorStop(0.51, "#232322"); l.addColorStop(1, "#161615"); g.fillStyle = l; g.fill(); g.clip(); if (ch !== " ") text(g, ch, X + cw / 2, m + h * 0.285, font, ink, { align: "center", stretch: "extra-condensed" }); if (shade) { g.fillStyle = `rgb(0 0 0 / ${shade})`; g.fillRect(X, y, cw, h); } g.restore(); };
      half(move ? then : now, true); half(now, false); if (move) move < 0.5 ? half(now, true, 1 - move * 2, move) : half(then, false, move * 2 - 1, 1 - move); });
  }
}
export function board() {
  const big = [new Row(8), new Row(8), new Row(8)], head = new Row(16), list = Array.from({ length: 6 }, () => [new Row(2, DOWN), new Row(12)]); let lamp = 0;
  return { keys: [[62, 780, 90, 90], [195, 780, 110, 100], [328, 780, 90, 90]], draw(g, st) {
    g.fillStyle = "#0B0B0A"; g.fillRect(0, 0, W, H); const v = g.createRadialGradient(195, 120, 20, 195, 300, 620); v.addColorStop(0, "rgb(255 240 205 / 0.075)"); v.addColorStop(1, "rgb(0 0 0 / 0)"); g.fillStyle = v; g.fillRect(0, 0, W, H);
    const w = st.title.split(" "), rows = ["", "", ""]; let r = 0; for (const t of w) { if (rows[r] && rows[r].length + 1 + t.length > 8) r++; if (r < 3) rows[r] += (rows[r] ? " " : "") + t; } big.forEach((b, i) => b.set(rows[i]).draw(g, 20, 46 + i * 82, 44.2, 76, st.dt, "#F6EFD9", st.calm));
    // what comes next, in the order it will really be heard
    const names = st.song.names, out = []; let b = Math.floor(st.bar), away = 0, jumped = false; out.push(["", names[b], false]); for (let i = 0; i < 90 && out.length < 6; i++) { if (st.next && !jumped && b + 1 === st.next.fromBar) { jumped = true; away++; out.push([away, "jump", true]); b = st.next.toBar; if (out.length < 6) out.push([away, names[b] ?? "", false]); continue; } const p = names[b]; b++; away++; if (b >= st.song.bars) { out.push([away, "end", false]); break; } if (names[b] !== p) out.push([away, names[b], false]); }
    lamp += st.dt; for (let i = 0; i < 6; i++) { const [n, s, j] = out[i] ?? ["", "", false], y = 318 + i * 62, ink = j ? "#FFC23A" : i === 0 ? "#F6EFD9" : "#BDB8A9"; list[i][1].set(s).draw(g, 20, y, 23.6, 48, st.dt, ink, st.calm); list[i][0].set(n === "" ? "" : String(n).padStart(2, " ")).draw(g, 322, y, 24.6, 48, st.dt, ink, st.calm); if (i === 0 && st.playing) { g.fillStyle = `rgb(255 194 58 / ${0.35 + st.beat * 0.65})`; for (const x of [334, 353]) { g.beginPath(); g.arc(x, y + 24, 6, 0, 7); g.fill(); } } }
    keys(g, st, [[62, 780], [195, 780], [328, 780]], "#F6EFD9", 1.1);
  } };
}
