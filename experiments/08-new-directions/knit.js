// The song knits itself, four rows a bar. Matching bars share a pattern, so a jump leaves no seam.
import { clamp, mix, smooth } from "./ride/ui.js";
const WOOL = { f: "#0F4B3B", i: "#FFF5E1", m: "#F2B434", r: "#F59DAB", t: "#3E8F78" };
const COLS = 39, SW = 10, RH = 9, NEEDLE = 238;
const tri = (x, n) => Math.abs((((x % n) + n) % n) - n / 2);
// One pattern a part of the song: 13 stitches wide, 16 rows (four bars) long.
const PATTERNS = [
  (c, r) => (r % 8 === 0 && c % 2 ? "i" : "t"),
  (c, r) => { const z = (r + Math.round(tri(c, 13))) % 8; return z < 2 ? "m" : z === 4 ? "i" : "f"; },
  (c, r) => { const d = Math.round(tri(c, 13)) + Math.round(tri(r, 16)); return d < 3 ? "r" : d < 5 ? "i" : d === 8 ? "m" : "f"; },
  (c, r) => (r % 8 < 2 ? "m" : (c + (r >> 1)) % 4 === 0 ? "f" : "r"),
  (c, r) => { const x = Math.round(tri(c, 13)), y = Math.round(tri(r, 16)); return x === y || (x < 1 && y < 6) || (y < 1 && x < 6) ? "i" : "t"; },
  (c, r) => ((c + r) % 13 < 3 ? "i" : (c - r + 160) % 13 < 3 ? "m" : "r"),
];
const GLYPHS = { pause: ["1100011", "1100011", "1100011", "1100011", "1100011", "1100011", "1100011"], play: ["1100000", "1111000", "1111100", "1111111", "1111100", "1111000", "1100000"], 1: ["0011000", "0111000", "0011000", "0011000", "0011000", "0011000", "0111100"], 2: ["0111110", "1100011", "0000011", "0001110", "0111000", "1100000", "1111111"], 3: ["1111110", "0000011", "0000011", "0111110", "0000011", "0000011", "1111110"] };

const cache = new Map();
function stitch(c, w, h) { // one V of wool, drawn once per colour and size
  const key = c + w; if (cache.has(key)) return cache.get(key);
  const s = document.createElement("canvas"); s.width = Math.ceil(w * 2); s.height = Math.ceil(h * 3.4); const g = s.getContext("2d"); g.scale(2, 2);
  for (const side of [-1, 1]) { g.save(); g.translate(w / 2 + side * w * 0.235, h * 0.82); g.rotate(side * 0.42); g.beginPath(); g.ellipse(0, 0, w * 0.235, h * 0.78, 0, 0, 7); g.fillStyle = WOOL[c]; g.fill(); g.clip();
    g.fillStyle = "rgb(0 0 0 / 0.2)"; g.beginPath(); g.ellipse(side * w * 0.17, h * 0.2, w * 0.16, h * 0.85, 0, 0, 7); g.fill(); g.strokeStyle = "rgb(255 255 255 / 0.26)"; g.lineWidth = w * 0.045; for (let i = -3; i < 4; i++) { g.beginPath(); g.moveTo(-w * 0.2, i * h * 0.27 + h * 0.14); g.lineTo(w * 0.14, i * h * 0.27 - h * 0.04); g.stroke(); } g.restore(); }
  cache.set(key, s); return s;
}
const put = (g, c, x, y, w, h) => g.drawImage(stitch(c, w, h), x, y, w, h * 1.7);

export function knit(el, cv, stations, names, pick) {
  const g = cv.getContext("2d"); cv.width = 780; cv.height = 1688;
  const cloth = document.createElement("canvas"); cloth.width = 780; cloth.height = 1360; const k = cloth.getContext("2d");
  const swatch = document.createElement("canvas"); swatch.width = 780; swatch.height = 1700; const s = swatch.getContext("2d"); s.scale(2, 2); s.fillStyle = "#0A3529"; s.fillRect(0, 0, 390, 850);
  for (let r = 94; r >= 0; r--) for (let c = 0; c < COLS; c++) put(s, PATTERNS[Math.min(5, Math.floor(r / 15.7))](c, r % 16), c * SW, r * RH - 4, SW, RH);
  stations.innerHTML = '<div class="labels"></div>'; names.forEach((n, i) => { const b = document.createElement("button"); b.textContent = n; b.style.top = `${46 + i * 141}px`; b.onclick = () => pick(i); stations.firstChild.append(b); });
  let song = null, kinds = [], row = null, done = [], pulse = 0;
  const colour = (r, c) => { const n = song.bars * 4, q = ((r % n) + n) % n; return PATTERNS[kinds[Math.floor(q / 4)]](c, q % 16); };
  function add(r) { // the cloth moves down one row and a new one goes on at the needle
    k.setTransform(1, 0, 0, 1, 0, 0); k.globalCompositeOperation = "copy"; k.drawImage(cloth, 0, RH * 2); k.globalCompositeOperation = "source-over"; k.setTransform(2, 0, 0, 2, 0, 0); k.fillStyle = "#0A3529"; k.fillRect(0, 0, 390, RH);
    for (let c = 0; c < COLS; c++) put(k, colour(r, c), c * SW, 0, SW, RH); done.unshift(r); if (done.length > 80) done.pop();
  }
  function start(st) { song = st.song; const seen = [...new Set(song.names)]; kinds = song.names.map((n) => (seen.indexOf(n) + 1) % PATTERNS.length); row = Math.floor(st.bar * 4); done = []; for (let r = row - 78; r < row; r++) add(r); }

  function play(st) {
    if (!st.song) return; if (song !== st.song) start(st);
    const at = st.bar * 4, now = Math.floor(at); if (now !== row) { if (now > row && now - row < 9) for (let r = row; r < now; r++) add(r); else add(row); row = now; }
    const f = at - now, col = f * COLS, right = now % 2 === 0;
    g.drawImage(cloth, 0, 0, 780, 1300, 0, NEEDLE + f * RH, 390, 650);
    g.fillStyle = "#0F4B3B"; g.fillRect(0, NEEDLE - 10, 390, 10); // the row being made comes out from under the needle
    for (let c = 0; c < COLS; c++) { const on = right ? c < col : c > COLS - col; if (on) put(g, colour(now, c), c * SW, NEEDLE + (f - 1) * RH + 3, SW, RH); }
    // the strand to the place that matches
    const n = st.next && !st.next.crossed && st.playing ? st.next : st.arc && !st.arc.crossed ? st.arc : null;
    if (n) { const show = st.arc ? 1 - smooth(0.2, 1.1, st.arc.t) : smooth(2.2, 1.2, st.left), i = done.indexOf(n.toBar * 4), y = i >= 0 && i < 48 ? NEEDLE + i * RH + 10 : 660, pull = st.arc ? st.arc.t * 60 : 0;
      if (show > 0.01) { g.globalAlpha = show; if (i >= 0 && i < 48) { g.fillStyle = "rgb(255 245 225 / 0.35)"; g.fillRect(0, y - 24, 390, 36); }
        for (const [w, c] of [[11, "rgb(0 0 0 / 0.28)"], [8, "#FFF5E1"], [2, "#D8C49C"]]) { g.lineWidth = w; g.strokeStyle = c; g.lineCap = "round"; g.setLineDash(w === 2 ? [3, 5] : []); g.beginPath(); g.moveTo(360, NEEDLE); g.bezierCurveTo(470 - pull * 2, NEEDLE + 60, 300 - pull, y - 90, 330, y - 6); g.stroke(); } g.setLineDash([]); g.globalAlpha = 1; } }
    // the needles, with the loops still on them
    const stick = (x, y, a, len) => { g.save(); g.translate(x, y); g.rotate(a); g.fillStyle = "rgb(0 0 0 / 0.25)"; g.beginPath(); g.roundRect(-len, 1, len + 6, 13, 6); g.fill(); const w = g.createLinearGradient(0, -6, 0, 7); w.addColorStop(0, "#FFD98C"); w.addColorStop(1, "#D08E3A"); g.fillStyle = w; g.beginPath(); g.moveTo(-len, -6); g.lineTo(-22, -6); g.lineTo(4, 0); g.lineTo(-22, 6); g.lineTo(-len, 6); g.fill(); g.restore(); };
    stick(410, NEEDLE - 4, 0, 430); for (let c = 0; c < COLS; c++) { const on = right ? c < col : c > COLS - col; g.fillStyle = WOOL[colour(on ? now : now - 1, c)]; g.beginPath(); g.roundRect(c * SW + 1.6, NEEDLE - 13 - (on ? 0 : 1.5), 6.8, 19, 3.4); g.fill(); }
    const x = right ? col * SW : 390 - col * SW, dip = Math.sin(f * COLS * Math.PI) * 4 * (st.playing && !st.calm ? 1 : 0.3); g.save(); if (!right) { g.translate(390, 0); g.scale(-1, 1); } const X = right ? x : 390 - x;
    g.lineWidth = 5; g.lineCap = "round"; g.strokeStyle = "#FFF5E1"; g.beginPath(); g.moveTo(X, NEEDLE - 6); g.bezierCurveTo(X + 60, NEEDLE - 40 - st.beat * 14, 360, NEEDLE + 6, 410, NEEDLE - 46); g.stroke(); stick(X + 14, NEEDLE - 2 + dip, 0.3, 130); g.restore();
  }

  function ride(st) { // big wool, one sign knitted into it
    const w = 30, h = 26, sign = GLYPHS[!st.playing ? "play" : st.left < 3 ? st.bars : "pause"] ?? GLYPHS.pause, bg = st.arc ? "r" : "f"; pulse = st.beat;
    g.fillStyle = "#0A3529"; g.fillRect(0, 0, 390, 844);
    for (let r = 33; r >= 0; r--) for (let c = 0; c < 13; c++) { const a = c - 3, b = Math.floor((r - 9) / 2), lit = b >= 0 && r >= 9 && b < 7 && sign[b]?.[a] === "1", beatRow = r === 1 || r === 2 || r === 4 || r > 28 && r < 31 || r === 26;
      put(g, lit ? "m" : beatRow ? (r === 4 || r === 26 ? "r" : "t") : bg, c * w, r * h - 14 - (lit && !st.calm ? pulse * 5 : 0), w, h); }
  }
  return { frame(st, v) {
    g.setTransform(2, 0, 0, 2, 0, 0); g.fillStyle = "#0F4B3B"; g.fillRect(0, 0, 390, 844);
    if (v === "play") play(st); else if (v === "ride") ride(st); else g.drawImage(swatch, 0, 0, 390, 850);
  } };
}
