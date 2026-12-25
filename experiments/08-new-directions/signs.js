// The song is one long road on a sign. A jump is a shortcut between two places that match.
import { clamp, mix, smooth } from "./ride/ui.js";
const TAR = "#17181A", YELLOW = "#FFCB05", BLUE = "#0A56C2", WHITE = "#FFFFFF";
const L = 62, R = 328, TOP = 84, LOW = 480;

export function signs(el, cv, stations, names, pick) {
  const g = cv.getContext("2d"); cv.width = 780; cv.height = 1688;
  stations.innerHTML = '<div class="post"></div>'; const post = stations.firstChild;
  ["#00734A", "#0A56C2", "#17181A", "#7A3F1D", "#0A56C2", "#00734A"].forEach((c, i) => { const b = document.createElement("button"); b.textContent = names[i]; b.className = i % 2 ? "l" : ""; b.style.cssText = `--c:${c};top:${112 + i * 112}px;left:${i % 2 ? 16 : 62}px`; b.onclick = () => pick(i); post.append(b); });
  let laid = null, park = 0;

  function lay(song) { // the whole song as one road that winds down the sign
    const rows = Math.max(4, Math.ceil(song.bars / 14)), gap = (LOW - TOP) / (rows - 1), r = gap / 2, pts = [];
    for (let i = 0; i < rows; i++) {
      const y = TOP + i * gap, right = i % 2 === 0, a = right ? L : R, b = right ? R : L;
      for (let k = 0; k <= 40; k++) pts.push([mix(a, b, k / 40), y]);
      if (i < rows - 1) for (let k = 1; k < 16; k++) { const t = (k / 16) * Math.PI; pts.push([b + (right ? 1 : -1) * Math.sin(t) * r, y + r - Math.cos(t) * r]); }
    }
    const len = [0]; for (let i = 1; i < pts.length; i++) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const at = (bar) => { const want = clamp(bar / song.bars) * len.at(-1); let i = 1; while (i < len.length - 1 && len[i] < want) i++; const t = (want - len[i - 1]) / (len[i] - len[i - 1]), [p, q] = [pts[i - 1], pts[i]]; return [mix(p[0], q[0], t), mix(p[1], q[1], t), Math.atan2(q[1] - p[1], q[0] - p[0])]; };
    const path = new Path2D(); pts.forEach((p, i) => (i ? path.lineTo(...p) : path.moveTo(...p)));
    const places = song.names.map((n, b) => [n, b]).filter(([n, b]) => b === 0 || song.names[b - 1] !== n);
    return { song, at, path, places, wide: Math.min(24, gap * 0.42) };
  }
  const line = (p, w, c, dash) => { g.lineWidth = w; g.strokeStyle = c; g.setLineDash(dash ?? []); g.stroke(p); g.setLineDash([]); };
  function arrow(x, y, a, k) { g.save(); g.translate(x, y); g.rotate(a); g.scale(k, k); g.beginPath(); g.moveTo(17, 0); g.lineTo(-11, -13); g.lineTo(-5, 0); g.lineTo(-11, 13); g.closePath(); g.lineJoin = "round"; g.lineWidth = 9; g.strokeStyle = TAR; g.stroke(); g.fillStyle = WHITE; g.fill(); g.restore(); }

  function map(st) {
    if (!st.song) return; if (laid?.song !== st.song) laid = lay(st.song);
    const { at, path, wide } = laid; g.lineCap = "round"; g.lineJoin = "round";
    line(path, wide, TAR); line(path, 2, YELLOW, [9, 9]);
    g.fillStyle = TAR; g.font = "700 13px Archivo"; g.textBaseline = "alphabetic";
    let free = [-1, 0]; for (const [n, b] of laid.places) { const w = g.measureText(n).width; let e = b + 0.6; while (e < b + 3 && Math.abs(Math.sin(at(e)[2])) > 0.1) e += 0.2; const [x, y] = at(e), X = clamp(x - w / 2, L - 4, R - w + 4); if (free[0] === Math.round(y) && Math.abs(X - free[1]) < w + 14) continue; free = [Math.round(y), X]; g.fillText(n, X, y - wide / 2 - 6); }
    const n = st.arc && !st.arc.crossed ? st.arc : st.next && !st.next.crossed && st.playing ? st.next : null; let [x, y, a] = at(st.bar), grow = 1;
    if (n) {
      const p = at(n.fromBar), q = at(n.toBar), show = st.arc ? 1 - smooth(0.7, 1.2, st.arc.t) : smooth(2.2, 1.6, st.left), bend = Math.abs(p[0] - q[0]) < 90 ? 90 * (p[0] > 195 ? -1 : 1) : 0, mx = (p[0] + q[0]) / 2 + bend, my = (p[1] + q[1]) / 2;
      const spot = (t) => [(1 - t) ** 2 * p[0] + 2 * t * (1 - t) * mx + t * t * q[0], (1 - t) ** 2 * p[1] + 2 * t * (1 - t) * my + t * t * q[1]];
      const cut = new Path2D(); for (let t = 0; t <= show + 0.001; t += 0.04) { const s = spot(t); t ? cut.lineTo(...s) : cut.moveTo(...s); }
      if (show > 0.02) { line(cut, wide + 8, YELLOW); line(cut, wide, BLUE); line(cut, 2.5, WHITE, [9, 9]); g.beginPath(); g.arc(q[0], q[1], wide * 0.72 * show, 0, 7); g.fillStyle = WHITE; g.fill(); g.lineWidth = 5; g.strokeStyle = BLUE; g.stroke(); }
      if (st.arc && !st.calm && st.arc.t < 0.45) { const t = smooth(0, 0.45, st.arc.t), s = spot(t), e = spot(Math.min(1, t + 0.02)); [x, y] = s; if (t < 0.97) a = Math.atan2(e[1] - s[1], e[0] - s[0]); grow = 1 + Math.sin(t * Math.PI) * 0.5; }
    }
    arrow(x, y, a, (1 + st.beat * 0.22) * grow);
  }

  function ride(st) { // one arrow: straight on, or about to turn back
    const c = park > 0.5 ? WHITE : TAR, turn = st.arc ? 1 - smooth(0.6, 1.2, st.arc.t) : smooth(3, 0.4, st.left), k = 1 + st.beat * 0.04;
    g.save(); g.translate(195, 520); g.scale(k, k); g.fillStyle = g.strokeStyle = c;
    if (!st.playing) { g.fillRect(-82, -130, 58, 260); g.fillRect(24, -130, 58, 260); g.restore(); return; }
    g.lineWidth = 62; g.lineCap = "butt"; g.lineJoin = "round"; g.beginPath(); g.moveTo(turn * 78, 190); g.lineTo(turn * 78, mix(-70, -40, turn));
    if (turn > 0.01) g.arc(0, -40, Math.max(1, 78 * turn), 0, -Math.PI * turn, true); g.stroke();
    const a = -Math.PI * turn, R0 = 78 * turn; g.translate(turn > 0.01 ? Math.cos(a) * R0 : 0, turn > 0.01 ? -40 + Math.sin(a) * R0 : -70); g.rotate(a);
    g.beginPath(); g.moveTo(-92, 2); g.lineTo(92, 2); g.lineTo(0, -124); g.closePath(); g.fill(); g.restore();
    if (st.arc) { g.globalAlpha = 1 - smooth(0, 0.5, st.arc.t); g.fillStyle = WHITE; g.fillRect(0, 0, 390, 844); g.globalAlpha = 1; }
  }
  return { frame(st, v) {
    park = clamp(park + (v === "ride" && !st.playing ? 5 : -5) * st.dt); g.setTransform(2, 0, 0, 2, 0, 0);
    g.fillStyle = YELLOW; g.fillRect(0, 0, 390, 844); if (park) { g.globalAlpha = park; g.fillStyle = BLUE; g.fillRect(0, 0, 390, 844); g.globalAlpha = 1; }
    el.style.setProperty("--ink", park > 0.5 ? WHITE : TAR); if (v === "play") map(st); else if (v === "ride") ride(st);
  } };
}
