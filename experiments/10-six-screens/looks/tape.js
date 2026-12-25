// A smoked cassette, so close it runs off the screen. The song winds from one reel to the other; a jump is a splice.
import { W, H, TAU, rnd, text, keys, layer, mix, smooth, clamp } from "./kit.js";
const X = 158, Y1 = 196, Y2 = 528, PATH = 338;
export function tape() {
  let a1 = 0, a2 = 0, prog = null;
  const shell = layer(W, H, (g) => { const l = g.createLinearGradient(0, 0, W, H); l.addColorStop(0, "#26231F"); l.addColorStop(0.5, "#171513"); l.addColorStop(1, "#0E0D0C"); g.fillStyle = l; g.fillRect(0, 0, W, H); for (let i = 0; i < 5000; i++) { g.fillStyle = `rgb(255 240 220 / ${rnd(i) * 0.035})`; g.fillRect(rnd(i + 0.3) * W, rnd(i + 0.7) * H, 1, 1); } });
  const pack = (g, y, r, a) => { // wound tape: brown, with a sheen that stays put while it turns
    const c = g.createRadialGradient(X, y, 30, X, y, r); c.addColorStop(0, "#1A0F0A"); c.addColorStop(0.85, "#3B2317"); c.addColorStop(1, "#54331F"); g.fillStyle = c; g.beginPath(); g.arc(X, y, r, 0, TAU); g.fill();
    const s = g.createConicGradient(-0.9, X, y); for (const [t, o] of [[0, 0], [0.06, 0.34], [0.13, 0], [0.5, 0], [0.57, 0.22], [0.65, 0], [1, 0]]) s.addColorStop(t, `rgb(255 214 170 / ${o})`); g.fillStyle = s; g.beginPath(); g.arc(X, y, r, 0, TAU); g.fill();
    g.lineWidth = 0.5; for (let q = 48; q < r; q += 2.2) { g.strokeStyle = `rgb(0 0 0 / ${0.12 + 0.3 * rnd(Math.round(q * 3) + 5)})`; g.beginPath(); g.arc(X, y, q + Math.sin(a + q) * 0.25, 0, TAU); g.stroke(); }
    g.fillStyle = "#E9E1D2"; g.beginPath(); g.arc(X, y, 45, 0, TAU); g.fill(); g.fillStyle = "#0B0A09"; g.beginPath(); g.arc(X, y, 29, 0, TAU); g.fill(); g.save(); g.translate(X, y); g.rotate(a); g.fillStyle = "#E9E1D2"; for (let i = 0; i < 6; i++) { g.rotate(TAU / 6); g.fillRect(-4, -30, 8, 12); } g.fillStyle = "#C87F1E"; g.fillRect(-2, -44, 4, 12); g.restore(); };
  return { keys: [[58, 788, 80, 80], [158, 788, 90, 90], [258, 788, 80, 80]], draw(g, st) {
    const p = st.bar / st.song.bars; prog ??= p; prog += (p - prog) * (1 - Math.exp(-st.dt * 7)); const whip = (p - prog) * 90, R = (q) => Math.sqrt(48 ** 2 + q * (152 ** 2 - 48 ** 2)), r1 = R(1 - prog * 0.86 - 0.07), r2 = R(prog * 0.86 + 0.07), v = st.rate * 72 + whip * 60; a1 -= (v / r1) * st.dt; a2 -= (v / r2) * st.dt;
    g.drawImage(shell, 0, 0, W, H);
    // the window, and the reels behind it
    g.save(); g.beginPath(); g.roundRect(-30, 26, 400, 672, 26); g.clip(); g.fillStyle = "#0A0908"; g.fillRect(0, 0, W, 710); pack(g, Y1, r1, a1); pack(g, Y2, r2, a2);
    g.lineCap = "butt"; g.strokeStyle = "#5C3822"; g.lineWidth = 5; g.beginPath(); g.moveTo(X + r1 * 0.94, Y1 - r1 * 0.34); g.lineTo(PATH, 66); g.lineTo(PATH, 662); g.lineTo(X + r2 * 0.94, Y2 + r2 * 0.34); g.stroke(); g.strokeStyle = "rgb(255 220 180 / 0.35)"; g.lineWidth = 1; g.beginPath(); g.moveTo(PATH + 2, 66); g.lineTo(PATH + 2, 662); g.stroke();
    for (const y of [66, 662]) { g.fillStyle = "#D8D0C2"; g.beginPath(); g.arc(PATH - 9, y, 13, 0, TAU); g.fill(); g.fillStyle = "#4A443C"; g.beginPath(); g.arc(PATH - 9, y, 4, 0, TAU); g.fill(); }
    // the song written along the tape: a pen mark where each part starts, a splice where it will jump
    const at = (b) => 364 + (b - st.bar) * -44, seen = (y) => y > 70 && y < 658; const names = st.song.names;
    for (let b = Math.max(1, Math.floor(st.bar) - 7); b < Math.min(st.song.bars, st.bar + 8); b++) { const y = at(b); if (!seen(y)) continue; const cut = st.next && b > st.next.fromBar; if (cut) break; const starts = names[b] !== names[b - 1]; g.fillStyle = "#E9E1D2"; g.fillRect(PATH - 3, y - 1, 6, starts ? 3 : 1); if (starts) { g.save(); g.translate(PATH - 16, y); g.rotate(-Math.PI / 2); text(g, names[b], 0, 4, "500 14px Archivo", "#E9E1D2", { align: "center" }); g.restore(); } }
    const splice = st.next ? at(st.next.fromBar) : st.arc ? 364 + st.arc.t * 21 : null; if (splice && seen(splice)) { g.fillStyle = "#F3EBDC"; g.save(); g.translate(PATH, splice); g.beginPath(); g.moveTo(-6, -22); g.lineTo(6, -30); g.lineTo(6, 22); g.lineTo(-6, 30); g.fill(); g.strokeStyle = "#C87F1E"; g.lineWidth = 2; g.beginPath(); g.moveTo(-6, 4); g.lineTo(6, -4); g.stroke(); g.restore(); }
    g.fillStyle = "#C87F1E"; g.beginPath(); g.moveTo(352, 364); g.lineTo(372, 354 - st.beat * 2); g.lineTo(372, 374 + st.beat * 2); g.fill();
    const sh = g.createLinearGradient(0, 0, 330, 700); sh.addColorStop(0.12, "rgb(255 250 240 / 0)"); sh.addColorStop(0.2, "rgb(255 250 240 / 0.09)"); sh.addColorStop(0.33, "rgb(255 250 240 / 0.05)"); sh.addColorStop(0.335, "rgb(255 250 240 / 0)"); g.fillStyle = sh; g.fillRect(0, 0, W, 710); g.restore();
    g.strokeStyle = "rgb(255 240 220 / 0.16)"; g.lineWidth = 1.5; g.beginPath(); g.roundRect(-30, 26, 400, 672, 26); g.stroke();
    // the label, wrapped over the middle
    g.save(); g.translate(0, 362); g.fillStyle = "#C87F1E"; g.fillRect(0, -44, 300, 88); g.fillStyle = "#17110A"; g.fillRect(0, -44, 300, 3); g.fillRect(0, 41, 300, 3); text(g, st.title, 24, 1, "700 33px Archivo", "#17110A", { space: -1.2, stretch: "condensed" }); text(g, st.next ? `Splice in ${st.bars}` : st.playing ? st.part : "Stopped", 24, 26, "500 16px Archivo", "#17110A"); text(g, "A", 286, 12, "800 38px Archivo", "#17110A", { align: "right" }); g.restore();
    keys(g, st, [[58, 788], [158, 788], [258, 788]], "#E9E1D2");
    for (const [x, y] of [[362, 726], [362, 816]]) { g.fillStyle = "#0A0908"; g.beginPath(); g.arc(x, y, 8, 0, TAU); g.fill(); g.strokeStyle = "#5B554B"; g.lineWidth = 2; g.beginPath(); g.moveTo(x - 4, y - 4); g.lineTo(x + 4, y + 4); g.stroke(); }
  } };
}
