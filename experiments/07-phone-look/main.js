import { Player } from "./ride/player.js";
import { wirePlay, PLAY, calm, mix, clamp, smooth } from "./ride/ui.js";
import { createDisc, rOf, W, R0, TAU, TWO } from "./ride/disc.js";
import { Road } from "./ride/road.js";

const $ = (q) => document.querySelector(q), $$ = (q) => [...document.querySelectorAll(q)];
const player = new Player(), phone = $("#phone"), cv = $("#gl"), disc = createDisc(cv), fx = $("#fx"), g = fx.getContext("2d"), rc = $("#road"), rg = rc.getContext("2d"), road = new Road(player), finger = $("#finger");
wirePlay(player); $("#big").innerHTML = PLAY;
const TOUCH = 1.35; // where round the record the needle and the hand are: left of the strip, above the title
const TITLES = ["First demo song", "Second demo song"];

// ── the camera: one record, a place to stand for each screen ─────────
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); }, lerp3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const SPOTS = {
  tune: { p: [0.1, 2.5, 0.8], q: [0, 0, 0], f: 0.86, s: [-1.12, -0.02], dark: 0 },
  play: { p: [0, 1.25, 1.5], q: [0, 0, 0.05], f: 0.78, s: [-0.2, 0.36], dark: 0 },
  road: { p: [0, 2.6, 0.2], q: [0, 0, 0], f: 1.05, s: [-0.2, 0.2], dark: 0 },
  ride: { p: [0, 2.9, 0.5], q: [0, 0, 0], f: 0.74, s: [-0.2, -0.12], dark: 0.12, black: 1 },
};
let cam = null, size = [1, 1], now3 = structuredClone(SPOTS.tune), from = now3, moved = 1;
const aimAt = (k, x2) => { const p = [k.p[0] + x2, k.p[1], k.p[2]], q = [k.q[0] + x2, k.q[1], k.q[2]], fwd = unit(sub(q, p)), right = unit(cross(fwd, [0, 1, 0])); return { pos: p, fwd, right, up: cross(right, fwd), fov: k.f, shift: k.s }; };
function project(p, c = cam) {
  const d = sub(p, c.pos), z = dot(d, c.fwd); if (z < 0.01) return null;
  return [((dot(d, c.right) / (z * c.fov) / (size[0] / size[1]) + c.shift[0]) * 0.5 + 0.5) * size[0], (0.5 - (dot(d, c.up) / (z * c.fov) + c.shift[1]) * 0.5) * size[1], z];
}

// ── screens ──────────────────────────────────────────────────────────
let screen = "tune", roadT = 0;
function show(to) {
  if (to !== screen) { from = structuredClone(now3); moved = calm ? 1 : 0; }
  screen = to; const onPlay = to === "play" || to === "road";
  $("#tune").classList.toggle("here", to === "tune"); $("#play").classList.toggle("here", onPlay); $("#ride").classList.toggle("here", to === "ride");
  $("#strip").classList.toggle("away", to === "tune"); $("#toRoad").setAttribute("aria-pressed", to === "road");
  for (const b of $$("nav [data-to]")) b.setAttribute("aria-pressed", b.dataset.to === to);
}
for (const b of $$("[data-to]")) b.addEventListener("click", () => show(b.dataset.to));
$("#toRoad").onclick = () => show(screen === "road" ? "play" : "road");

// ── stations on the rim ──────────────────────────────────────────────
const STOPS = [["Infinite Ride", "Your whole library, one long walk"], ["Vinyl Ride", "The same walk, on a turntable"], ["Late Night", "Slowed, with reverb"], ["Liked", "Only the songs you hearted"], ["Jukebox", "Pin songs to their turn"], ["Artist vs Artist", "Two artists, taking turns"], ["Forever", "Stay in this song"]];
const STEP = 0.46, SPAN = STEP * STOPS.length; let dial = 0, dialTo = 0, lastTick = 0;
const wrap = (a) => a - SPAN * Math.round(a / SPAN);
const names = STOPS.map(([n, line], i) => { const b = document.createElement("button"); b.append(n); const s = document.createElement("small"); s.textContent = line; b.append(s); $("#names").append(b);
  b.onclick = () => { const a = wrap(i * STEP + dial); if (Math.abs(a) > 0.1) { dialTo = dial - a; return; } player.vinyl(i === 1); player.setSpeed(i === 2 ? 0.84 : 1); words(); player.toggle(true); show("play"); }; return b; });

// ── the hand on the record ───────────────────────────────────────────
let held = null, idle = 0, swipe = null;
const at = (e) => {
  if (!cam || screen === "road") return null;
  const box = phone.getBoundingClientRect(), x = (((e.clientX - box.left) / size[0]) * 2 - 1 - cam.shift[0]) * (size[0] / size[1]) * cam.fov, y = (1 - ((e.clientY - box.top) / size[1]) * 2 - cam.shift[1]) * cam.fov;
  const d = cam.fwd.map((v, i) => v + cam.right[i] * x + cam.up[i] * y); if (d[1] >= 0) return null;
  const t = -cam.pos[1] / d[1], X = cam.pos[0] + d[0] * t - second * TWO, Z = cam.pos[2] + d[2] * t;
  return Math.hypot(X, Z) < 1.05 ? Math.atan2(Z, X) : null;
};
cv.addEventListener("pointerdown", (e) => {
  const a = at(e); swipe = { x: e.clientX, y: e.clientY, on: a !== null }; cv.setPointerCapture(e.pointerId); if (a === null || screen === "ride") return;
  held = { a, t: performance.now(), v: 0 }; if (screen === "play") player.wake().then(() => held && player.hand(0));
});
cv.addEventListener("pointermove", (e) => {
  if (!held) return; const a = at(e); if (a === null) return;
  const d = Math.atan2(Math.sin(a - held.a), Math.cos(a - held.a)), t = performance.now(), dt = Math.max(4, t - held.t) / 1000; held.a = a; held.t = t; idle += d;
  if (screen === "tune") { dial += d; dialTo = dial; const k = Math.round(dial / STEP); if (k !== lastTick) { lastTick = k; navigator.vibrate?.(8); } return; }
  held.v = mix(held.v, clamp(-d / dt / W, -9, 9), 0.5); player.hand(held.v);
});
const drop = (e) => {
  if (held) { held = null; if (screen === "tune") dialTo = Math.round(dial / STEP) * STEP; else player.hand(null); }
  else if (swipe && e.type === "pointerup") { const dx = e.clientX - swipe.x, ORDER = ["tune", "play", "ride"], i = ORDER.indexOf(screen === "road" ? "play" : screen);
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - swipe.y)) show(ORDER[clamp(i - Math.sign(dx), 0, 2)]); else if (screen === "ride" && swipe.on) player.toggle(); }
  swipe = null;
};
cv.addEventListener("pointerup", drop); cv.addEventListener("pointercancel", drop);

// ── buttons ──────────────────────────────────────────────────────────
const SPEEDS = [[1, "Speed"], [0.84, "Slowed"], [1.18, "Sped up"]];
function words() { $("#forever").setAttribute("aria-pressed", player.forever); $("#vinyl").setAttribute("aria-pressed", !!player.isVinyl); const s = SPEEDS.find((x) => x[0] === player.speed) ?? SPEEDS[0]; $("#speed").textContent = s[1]; $("#speed").setAttribute("aria-pressed", s[0] !== 1); }
$("#forever").onclick = () => { player.forever = !player.forever; words(); };
$("#vinyl").onclick = async () => { await player.wake(); player.vinyl(!player.isVinyl); words(); };
$("#speed").onclick = () => { player.setSpeed(SPEEDS[(SPEEDS.findIndex((x) => x[0] === player.speed) + 1) % 3][0]); words(); };
$("#heart").onclick = (e) => e.currentTarget.setAttribute("aria-pressed", e.currentTarget.getAttribute("aria-pressed") !== "true");
const next = async () => { if (!player.playing) await player.toggle(true); await player.both; if (player.bar < 7) player.seek(7); player.cross(); };
$("#next").onclick = $("#next2").onclick = next; $("#prev").onclick = async () => { await player.wake(); player.seek(0); };
const title = () => { for (const e of $$(".title")) e.textContent = TITLES[goal]; $("#key").textContent = goal ? "8B" : "8A"; };

// ── every frame ──────────────────────────────────────────────────────
let arc = null, second = 0, goal = 0, last = performance.now(), angle = 0, beat = 0, flash = 0, shock = 9, ease = 1, slow = 16, settled = 12000;
player.on("jump", (j) => { shock = 0; flash = 1; if (j.crossed) { goal = j.song; title(); } else arc = { ...j, t: 0 }; });
const sizeTo = (c, w, h) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } };
function frame(now) {
  const gap = now - last, dt = clamp(gap / 1000, 0, 0.05); last = now; if (gap < 60) slow = mix(slow, gap, 0.05);
  if (now > settled + 3000) { if (slow > 28 && ease > 0.7) { ease *= 0.9; settled = now; slow = 16; } else if (slow < 17.5 && ease < 1 && now > settled + 9000) { ease = Math.min(1, ease / 0.9); settled = now; } }
  const w = phone.clientWidth, h = phone.clientHeight; size = [w, h];
  moved = Math.min(1, moved + dt / 0.85); const T = smooth(0, 1, moved), to = SPOTS[screen];
  now3 = { p: lerp3(from.p, to.p, T), q: lerp3(from.q, to.q, T), f: mix(from.f, to.f, T), s: lerp3(from.s, to.s, T), dark: mix(from.dark, to.dark, T), black: mix(from.black ?? 0, to.black ?? 0, T) };
  roadT = calm ? +(screen === "road") : clamp(roadT + (screen === "road" ? (moved > 0.75 ? dt / 1.1 : 0) : -dt / 0.5));
  second = mix(second, goal, 1 - Math.exp(-dt * 2.6)); if (Math.abs(second - goal) < 0.0005) second = goal;
  const x2 = second * TWO, song = player.songs[player.song], barS = song?.barS ?? 2.07, lv = player.levels(8); beat = Math.max(beat * 0.88, lv[0] * 0.7 + lv[1] * 0.5);
  cam = aimAt(now3, x2);
  if (!held && dial !== dialTo) { const d = (dialTo - dial) * (1 - Math.exp(-dt * 11)); dial = Math.abs(dialTo - dial) < 0.0005 ? dialTo : dial + d; if (screen === "tune") angle += d; }
  if (screen !== "tune") angle -= ((held ? 0 : player.rate) * W + (player.playing || held ? 0 : 0.05)) * dt; angle += idle; idle = 0;
  if (arc) { arc.t += dt; if (arc.t < 0.5 && !calm && screen !== "tune") angle += (arc.toBar < arc.fromBar ? 5 : -5) * Math.sin(arc.t * TAU) * dt; if (arc.t > 1.6) arc = null; }
  shock += dt * 0.9; flash = Math.max(0, flash - dt * 1.7);
  const n = player.next, inBars = n ? Math.max(1, Math.ceil(n.fromBar - player.bar)) : 0, line = n && player.playing ? `${n.crossed ? "Next song" : "Jump"} in ${inBars} ${inBars === 1 ? "bar" : "bars"}` : player.playing ? (player.forever ? `Forever, ${player.jumps} ${player.jumps === 1 ? "jump" : "jumps"}` : "Playing") : song ? "Paused" : "Getting the song ready";
  for (const e of $$(".state")) if (e.textContent !== line) e.textContent = line;

  // the names ride the rim
  if (screen === "tune" || moved < 1) names.forEach((b, i) => {
    const a = wrap(i * STEP + dial), near = Math.max(0, 1 - Math.abs(a) / (STEP * 0.6)), pt = project([Math.cos(a) * 1.05 + x2, 0, Math.sin(a) * 1.05]);
    const o = pt ? smooth(130, 175, pt[1]) * smooth(h - 105, h - 155, pt[1]) * smooth(1.5, 1.1, Math.abs(a)) : 0;
    b.style.visibility = o > 0.02 ? "" : "hidden"; b.style.opacity = o; b.classList.toggle("on", near > 0.5); b.lastChild.style.opacity = near; b.style.transform = pt ? `translate(${pt[0] + 8}px, ${pt[1] - 27}px) scale(${mix(0.6, 0.88, near)})` : "";
  });

  const onRoad = smooth(0, 0.22, roadT); rc.style.opacity = onRoad; rc.style.visibility = onRoad ? "visible" : "hidden";
  const strip = 80;
  if (onRoad) {
    const dpr = Math.min(devicePixelRatio, 1.5), over = aimAt(SPOTS.road, x2), o = project([x2, 0, 0], over), e = project([x2 + 0.985, 0, 0], over);
    sizeTo(rc, Math.round(w * dpr), Math.round(h * dpr)); rg.setTransform(dpr, 0, 0, dpr, 0, 0);
    road.draw(rg, w - strip, h, dt, { aim: 0, sunk: 1, open: 1, up: 1 - smooth(0.12, 1, roadT), sun: { x: o[0], y: o[1], r: e[0] - o[0] }, side: 0, bass: beat, flash, disc: 1, still: calm });
  }
  const r = song ? rOf(player.bar, barS) : R0, mark = arc ?? (n && !n.crossed ? n : null), on = second > 0.5 ? 1 : 0;
  if (disc && onRoad < 1) {
    const res = Math.min(Math.max(devicePixelRatio, 1.5), 2) * ease;
    disc.listen(player.playing || held ? player.ears : null, now / 1000);
    disc.draw(Math.round(w * res), Math.round(h * res), {
      uShift: cam.shift, uCam: cam.pos, uRight: cam.right, uUp: cam.up, uFwd: cam.fwd, uFov: cam.fov, uAng: on ? angle * 0.1 : angle, uAng2: on ? angle : angle * 0.1, uNear: [Math.cos(TOUCH), Math.sin(TOUCH)], uDive0: 0,
      uDive: 0, uPlay: 1, uDark: now3.dark, uBlack: now3.black, uShock: calm ? 9 : shock, uLive: screen === "play" ? 1 : 0, uTime: calm ? 0 : (now / 1000) % 100, uBass: beat, uMark: [r, mark ? rOf(mark.fromBar, barS) : 9, mark ? rOf(mark.toBar, barS) : 9, on], uLight: [x2 + 0.7, -0.7],
    });
  }
  // the needle, the arc of a jump, and the hand that makes it
  sizeTo(fx, w * 2, h * 2); g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, w, h);
  const see = (screen === "play" ? T : 1 - T) * (1 - onRoad), at3 = (rr, y = 0) => [Math.cos(TOUCH) * rr + x2, y, Math.sin(TOUCH) * rr], nd = project(at3(r));
  if (see > 0.05 && screen === "play") {
    if (nd && song) { g.fillStyle = "#E8452A"; for (const [q, a] of [[2.4, 0.22], [1, 1]]) { g.globalAlpha = see * a; g.beginPath(); g.arc(nd[0], nd[1], (4 + beat * 4) * q, 0, TAU); g.fill(); } }
    if (arc) { const a = rOf(arc.fromBar, barS), b = rOf(arc.toBar, barS), head = clamp(arc.t / 0.4), tail = clamp((arc.t - 0.5) / 0.9);
      for (const [width, al, colour] of [[16, 0.12, "#E8452A"], [7, 0.35, "#E8452A"], [2.5, 1, "#EEE5D3"]]) { g.beginPath(); for (let q = tail; q <= head + 0.001; q += 0.02) { const pt = project(at3(mix(a, b, q), Math.sin(q * Math.PI) * 0.42)); if (pt) g.lineTo(pt[0], pt[1]); } g.lineWidth = width; g.lineCap = "round"; g.globalAlpha = al * see * (1 - tail); g.strokeStyle = colour; g.stroke(); } }
    g.globalAlpha = 1;
  }
  const soon = n && !n.crossed && player.playing ? smooth(0.75, 0.1, (n.fromBar - player.bar) * barS) : 0, reach = screen === "play" && moved === 1 ? (arc ? 1 - smooth(0.5, 1, arc.t) : soon) : 0;
  const tip = reach > 0.01 && project(at3(arc ? mix(rOf(arc.fromBar, barS), rOf(arc.toBar, barS), clamp(arc.t / 0.4)) : r)); finger.style.visibility = tip ? "visible" : "hidden";
  if (tip) { const H = 560, away = calm ? 0 : 1 - reach; finger.style.opacity = Math.min(1, reach * 3); finger.style.transform = `translate(${tip[0] - H * 0.057 + away * H * 0.35}px, ${tip[1] - H * 0.03 + away * H * 0.7}px) rotate(${-14 + away * 10}deg)`; }
  const mid = project([x2, 0, 0]); const lab = project([x2 + 0.36, 0, 0]); if (mid && lab && screen === "ride") $("#big").style.setProperty("--d", `${(lab[0] - mid[0]) * 2}px`), $("#big").style.transform = `translate(${mid[0]}px, ${mid[1]}px)`;
}
const loop = (t) => { frame(t); requestAnimationFrame(loop); };
title(); words(); show("tune"); requestAnimationFrame(loop);
Object.assign(window, { player, show, view: () => ({ screen, moved, roadT, ease, dial }) });
