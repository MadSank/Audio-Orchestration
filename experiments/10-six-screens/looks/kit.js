export { clamp, mix, smooth } from "../ride/ui.js";
export const W = 390, H = 844, TAU = Math.PI * 2;
export const rnd = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
export function text(g, s, x, y, font, fill, { align = "left", space = 0, base = "alphabetic", stretch = "normal" } = {}) { g.font = font; g.letterSpacing = `${space}px`; g.fontStretch = stretch; g.textAlign = align; g.textBaseline = base; g.fillStyle = fill; g.fillText(s, x, y); const w = g.measureText(s).width; g.letterSpacing = "0px"; g.fontStretch = "normal"; return w; }
/** The biggest size, up to `size`, at which a line fits. */
export const fit = (g, s, font, size, w, space = 0) => { while (size > 16) { g.font = font.replace("$", size); if (g.measureText(s).width + space * s.length <= w) break; size -= 1; } return g.font; };
/** Previous, play or pause, next: plain shapes at the places given. */
export function keys(g, st, at, c, k = 1) {
  g.fillStyle = c; const tri = (x, y, s, d) => { g.beginPath(); g.moveTo(x - d * s * 0.55, y - s * 0.62); g.lineTo(x + d * s * 0.6, y); g.lineTo(x - d * s * 0.55, y + s * 0.62); g.fill(); };
  const [a, b, d] = at; tri(a[0] + 2, a[1], 16 * k, -1); g.fillRect(a[0] - 11 * k, a[1] - 10 * k, 3.5 * k, 20 * k); tri(d[0] - 2, d[1], 16 * k, 1); g.fillRect(d[0] + 7.5 * k, d[1] - 10 * k, 3.5 * k, 20 * k);
  if (st.playing) { g.fillRect(b[0] - 13 * k, b[1] - 17 * k, 9 * k, 34 * k); g.fillRect(b[0] + 4 * k, b[1] - 17 * k, 9 * k, 34 * k); } else tri(b[0] + 2, b[1], 29 * k, 1);
}
export const layer = (w, h, f) => { const c = document.createElement("canvas"); c.width = w * 2; c.height = h * 2; const g = c.getContext("2d"); g.scale(2, 2); f(g); return c; };
export const lines = (g, s, w) => { const out = [""]; for (const t of s.split(" ")) { const a = out.at(-1) ? `${out.at(-1)} ${t}` : t; if (g.measureText(a).width > w && out.at(-1)) out.push(t); else out[out.length - 1] = a; } return out; };
