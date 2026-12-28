import { Player } from "./ride/player.js";
import { wirePlay, PLAY, calm, mix, clamp, smooth } from "./ride/ui.js";
import { createDisc, rOf, W, PITCH, R0, NEEDLE, TAU, TWO } from "./ride/disc.js";
import { Road } from "./ride/road.js";
const $ = (q) => document.querySelector(q);
const player = new Player(); $(".key.main").innerHTML = PLAY; wirePlay(player);
const cv = $("#gl"), disc = createDisc(cv), fx = $("#fx"), g = fx.getContext("2d"), rc = $("#road"), rg = rc.getContext("2d"), road = new Road(player);
const sections = [...document.querySelectorAll("section")], RIDE = 2, JUMP = 3, EARS = 4;

// ── the camera ───────────────────────────────────────────────────────
const sub = (a, b) => a.map((v, i) => v - b[i]), dot = (a, b) => a.reduce((s, v, i) => s + v * b[i], 0);
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const l = Math.hypot(...a); return a.map((v) => v / l); };
const lerp3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
let cam = null, size = [1, 1], obi = 84;
function aimAt(k) { const fwd = unit(sub(k.q, k.p)), right = unit(cross(fwd, [0, 1, 0])); return { pos: k.p, fwd, right, up: cross(right, fwd), fov: k.f, shift: k.s }; }
function project(p, c = cam) {
  const d = sub(p, c.pos), z = dot(d, c.fwd); if (z < 0.01) return null;
  const x = dot(d, c.right) / (z * c.fov) / (size[0] / size[1]) + c.shift[0], y = dot(d, c.up) / (z * c.fov) + c.shift[1];
  return [(x * 0.5 + 0.5) * size[0], (0.5 - y * 0.5) * size[1], z];
}

// ── the hand on the record ───────────────────────────────────────────
let held = null, idle = 0; const mouse = [0, 0], soft = [0, 0];
const at = (e) => {
  if (!cam || stage > 0.35 && stage < 2.7) return null;
  const x = ((e.clientX / size[0]) * 2 - 1 - cam.shift[0]) * (size[0] / size[1]) * cam.fov, y = (1 - (e.clientY / size[1]) * 2 - cam.shift[1]) * cam.fov;
  const d = cam.fwd.map((v, i) => v + cam.right[i] * x + cam.up[i] * y); if (d[1] >= 0) return null;
  const t = -cam.pos[1] / d[1], X = cam.pos[0] + d[0] * t - second * TWO, Z = cam.pos[2] + d[2] * t;
  return Math.hypot(X, Z) < 0.985 ? Math.atan2(Z, X) : null;
};
cv.style.touchAction = "pan-y";
cv.addEventListener("pointerdown", (e) => {
  const a = at(e); if (a === null) return;
  cv.setPointerCapture(e.pointerId); held = { a, t: performance.now(), v: 0 }; document.body.classList.add("held"); player.wake().then(() => held && player.hand(0));
});
addEventListener("pointermove", (e) => {
  mouse[0] = (e.clientX / innerWidth) * 2 - 1; mouse[1] = (e.clientY / innerHeight) * 2 - 1;
  const a = e.target === cv || held ? at(e) : null; document.body.classList.toggle("grab", a !== null);
  if (!held || a === null) return;
  const d = Math.atan2(Math.sin(a - held.a), Math.cos(a - held.a)), now = performance.now(), dt = Math.max(4, now - held.t) / 1000;
  held.v = mix(held.v, clamp(-d / dt / W, -9, 9), 0.5); held.a = a; held.t = now; idle += d; player.hand(held.v);
});
const drop = () => { if (held) { held = null; player.wake(); player.hand(null); document.body.classList.remove("held"); } }; addEventListener("pointerup", drop); addEventListener("pointercancel", drop);

// ── the helmet's three buttons ───────────────────────────────────────
const say = (t) => { const s = document.createElement("span"); s.textContent = t; $("#did").replaceChildren(s); clearTimeout(say.t); say.t = setTimeout(() => $("#did").replaceChildren(), 3500); };
const start = async (bar) => { if (player.playing) return false; await player.toggle(true); if (player.bar < bar) player.seek(bar); return true; };
const SPEEDS = [[1, "Normal"], [0.8, "Slowed"], [1.25, "Sped up"], [1.3, "Nightcore"]]; let pace = 0, shuffled = false, presses = 0, timer = 0, which = "";
const DO = {
  play: [() => { player.toggle(); say(player.playing ? "Riding" : "Paused"); }, () => { player.vinyl(!player.isVinyl); say(player.isVinyl ? "Vinyl on" : "Vinyl off"); }, () => say("Next station")],
  next: [() => say(player.cross() ? "Into the next song" : "Still pressing the next song"), () => { const o = 1 - player.song; if (player.songs[o]) { player.seek(8, o); goal = o; flash = 1; say("A new song, now"); } else say("Still pressing the next song"); }, () => { pace = (pace + 1) % SPEEDS.length; player.setSpeed(SPEEDS[pace][0]); say(SPEEDS[pace][1]); }],
  prev: [() => { player.seek(0); say("From the top"); }, () => { player.forever = !player.forever; say(player.forever ? "Forever on" : "Forever off"); }, () => { shuffled = !shuffled; say(shuffled ? "Shuffle on" : "Shuffle off"); }],
};
async function press(key) {
  if (key !== which) presses = 0; which = key; presses = Math.min(3, presses + 1); clearTimeout(timer);
  const b = $(`[data-key=${key}]`); b.classList.add("down"); setTimeout(() => b.classList.remove("down"), 110);
  await player.wake(); clearTimeout(timer);
  timer = setTimeout(async () => { const n = presses; presses = 0; if (!(key === "play" && n === 1)) await start(7); DO[key][n - 1](); }, 380);
}
for (const b of document.querySelectorAll(".key")) b.addEventListener("click", () => press(b.dataset.key));

// ── what happens ─────────────────────────────────────────────────────
const finger = $("#finger");
let stage = 0, shock = 9, arc = null, second = 0, goal = 0, heard = null, last = performance.now(), angle = 0, sparks = [], beat = 0, flash = 0;
player.ready.then(() => { $("#status").textContent = "Ready. Press play, or grab the record."; });
player.on("state", () => { $("#status").textContent = player.playing ? "Playing. Now scroll." : "Paused"; });
player.on("jump", (j) => {
  heard = performance.now(); shock = 0; flash = 1; if (j.crossed) { goal = j.song; return; }
  arc = { ...j, t: 0 }; if (Math.abs(stage - RIDE) < 0.5) say(player.jumps === 1 ? "That was a jump" : `Jump ${player.jumps}`);
  if (stage > 2.6 && stage < EARS - 0.4 && !calm) { const r = rOf(j.toBar, player.songs[j.song].barS), p = [Math.cos(NEEDLE) * r + second * TWO, 0, Math.sin(NEEDLE) * r];
    for (let i = 0; i < 90; i++) { const a = Math.random() * TAU, v = 0.15 + Math.random() * 0.8; sparks.push({ p: [...p], v: [Math.cos(a) * v, 0.4 + Math.random() * 1.1, Math.sin(a) * v], l: 1 }); } }
});
$("#jump").onclick = async () => { await start(10); if (player.section === "intro") player.seek(10); /* nothing matches in the intro */ player.forever = true; player.jumpSoon(); };
let crossing = false;
$("#over").onclick = async () => { // the second song may still be on its way: then it crosses as soon as it's here
  if (crossing) return; crossing = true; const b = $("#over"), words = b.textContent;
  await start(10); if (!player.songs[1]) { b.textContent = "Pressing the other record"; await player.both; b.textContent = words; }
  crossing = false; if (player.playing) player.cross();
};
$("#guess").onclick = async () => {
  const tell = (t) => { $("#said").textContent = t; };
  if (await start(16)) { heard = null; return tell("Listening. There’s one coming."); }
  if (!heard) return tell("Not yet. It’s still on the same stretch.");
  const s = (performance.now() - heard) / 1000; heard = null;
  tell(s < 0.6 ? `${s.toFixed(1)} s. Sharp ears.` : s < 2.5 ? `Yes, ${s.toFixed(1)} s ago.` : `It jumped ${s.toFixed(1)} s ago, and you missed it.`);
};

// ── every frame ──────────────────────────────────────────────────────
let ease = 1, slow = 0, settled = 12000, wasEars = false;
const sizeTo = (c, w, h) => { if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } };
function frame(now) {
  const gap = now - last, dt = clamp(gap / 1000, 0, 0.05); last = now;
  // as sharp as the screen, a little less while a slow computer can't keep up, and back again once it can
  if (gap < 60) slow = mix(slow, gap, 0.05); if (now > settled + 3000) { if (slow > 28 && ease > 0.85) { ease *= 0.9; settled = now; slow = 16; } else if (slow < 17.5 && ease < 1 && now > settled + 9000) { ease = Math.min(1, ease / 0.9); settled = now; } }
  const w = innerWidth, h = innerHeight, small = w < 700; size = [w, h]; obi = $(".obi").offsetWidth;

  // where on the page: whole numbers are scenes at rest, the rest is on the way
  let s = 0, hold = 0;
  sections.forEach((el, i) => { const r = el.getBoundingClientRect(); if (r.top < h * 0.15 && i < sections.length - 1) s = i + clamp((h * 1.1 - r.bottom) / (h * 0.95)); if (i === RIDE) hold = clamp(-r.top / (r.height - h * 1.1)); });
  stage = calm ? Math.round(s) : mix(stage, s, 1 - Math.exp(-dt * 6));
  const ridden = smooth(0.18, 0.4, hold);
  sections.forEach((el, i) => { const o = (i ? smooth(i - 0.3, i - 0.03, s) : 1) * (1 - smooth(i + 0.03, i + 0.3, s)) * (i === RIDE ? 1 - ridden : 1); el.firstElementChild.style.setProperty("--o", o); el.firstElementChild.toggleAttribute("data-off", o < 0.02); });
  $("#bars").classList.toggle("here", s > RIDE - 0.12 && s < RIDE + 0.12);
  const inEars = Math.abs(s - EARS) < 0.45; if (inEars && !wasEars) heard = null; wasEars = inEars;
  $("#bar").textContent = `bar ${Math.floor(player.bar) + 1}`; $("#bar").classList.toggle("shy", inEars); // it would give the jump away

  const dive = stage < 1.9 ? smooth(0.35, 0.95, stage) : 0, dark = smooth(EARS - 0.5, EARS, stage) * (1 - smooth(EARS + 0.1, EARS + 0.6, stage));
  second = mix(second, goal, 1 - Math.exp(-dt * 2.6)); if (Math.abs(second - goal) < 0.0005) second = goal;
  const song = player.songs[player.song], barS = song?.barS ?? 2.07, lv = player.levels(8); beat = Math.max(beat * 0.88, lv[0] * 0.7 + lv[1] * 0.5);
  angle -= ((held ? 0 : player.rate) * W * mix(1, 0.022, smooth(0, 0.4, dive)) + (player.playing || held ? 0 : 0.05)) * dt; angle += idle; idle = 0;
  if (arc) { arc.t += dt; if (arc.t < 0.5 && !dive && !calm) angle += (arc.toBar < arc.fromBar ? 5 : -5) * Math.sin(arc.t * TAU) * dt; if (arc.t > 1.6) arc = null; }
  shock += dt * 0.9; flash = Math.max(0, flash - dt * 1.7); soft[0] = mix(soft[0], mouse[0], 0.06); soft[1] = mix(soft[1], mouse[1], 0.06);

  if (Math.abs(stage - JUMP) > 0.4) finger.style.visibility = "hidden";

  // ── the record's camera ──
  const x2 = second * TWO, mx = calm ? 0 : soft[0], my = calm ? 0 : soft[1], c = Math.cos(NEEDLE), n = Math.sin(NEEDLE), left = -obi / w;
  const deep = R0 - PITCH * (Math.round((R0 - 0.7) / PITCH) + 0.5) - PITCH * (((-angle + NEEDLE) / TAU) % 1);
  const bottom = [c * deep + (stage < 1.9 ? x2 : 0), -PITCH * 0.22, n * deep];
  const keys = [
    { p: [x2 + mx * 0.35, 1.05 - my * 0.2, 1.45], q: [x2, 0, 0.05], f: 0.62, s: small ? [left, 0.42] : [0.3, 0.12] },
    { p: bottom, q: [bottom[0] - n * 0.05 + mx * 0.003, bottom[1] + PITCH * 0.1, bottom[2] + c * 0.05], f: 0.95, s: [left, small ? -0.1 : 0] },
    { p: [x2, 2.6, 0.2], q: [x2, 0, 0], f: small ? 1.05 : 0.6, s: [left, small ? 0.2 : 0.06] },
    { p: [x2 + mx * 0.3, 1.95, 1.15 + my * 0.1], q: [x2, 0, 0], f: small ? 0.78 : 0.6, s: small ? [left, 0.36] : [0.24, -0.04] },
    { p: [x2 + 0.9 + mx * 0.2, 0.34, 1.25], q: [x2, 0, 0], f: 0.62, s: small ? [left, 0.4] : [0.3, 0] },
    { p: [x2 * 0.8 + 0.5 + mx * 0.2, small ? 3.4 : 2.1, small ? 5.2 : 3], q: [x2 * (small ? 0.45 : 0.8) + (small ? 0.75 : 0.5), 0, 0], f: 0.62, s: small ? [left, -0.1] : [left, -0.28] },
    { p: [x2 - 0.25 + mx * 0.25, 0.75, 1.15 - my * 0.1], q: [x2, 0, -0.1], f: 0.62, s: small ? [left, 0.4] : [0.36, 0.1] },
  ];
  const i = Math.min(keys.length - 2, Math.floor(stage)), f = stage - i, A = keys[i], B = keys[i + 1]; let k;
  if (i === 0) { const t = smooth(0, 1, f); k = { p: lerp3(B.p, A.p, (1 - t) ** 2.6), q: lerp3(A.q, B.q, 1 - (1 - t) ** 2.2), f: mix(A.f, B.f, t), s: A.s.map((v, j) => mix(v, B.s[j], t)) }; }
  else if (i === 1) k = A; // the road takes over from here
  else { const t = i === RIDE ? smooth(0.55, 1, f) : smooth(0, 1, f); k = { p: lerp3(A.p, B.p, t), q: lerp3(A.q, B.q, t), f: mix(A.f, B.f, t), s: A.s.map((v, j) => mix(v, B.s[j], t)) }; }
  cam = aimAt(k);

  // ── which of the two is on: the groove opens into the road, and the sun turns out to be the record ──
  const roadIn = disc ? smooth(0.5, 0.62, stage) : 1, roadOut = disc ? smooth(2.42, 2.6, stage) : 0, onRoad = roadIn * (1 - roadOut);
  rc.style.opacity = onRoad; rc.style.visibility = onRoad ? "visible" : "hidden";
  if (onRoad) {
    const dpr = Math.min(devicePixelRatio, 1.5), over = aimAt(keys[2]), o = project([x2, 0, 0], over), e = project([x2 + 0.985, 0, 0], over);
    sizeTo(rc, Math.round(w * dpr), Math.round(h * dpr)); rg.setTransform(dpr, 0, 0, dpr, 0, 0);
    road.draw(rg, w - obi, h, dt, { aim: soft[0], sunk: disc ? smooth(0.6, 0.98, stage) : 1, open: smooth(1.2, 1.95, stage), up: smooth(2.02, 2.42, stage), sun: { x: o[0], y: o[1], r: e[0] - o[0] }, side: small || calm ? 0 : 1 - ridden, bass: beat, flash, disc: 1, still: calm });
  }
  if (!disc || onRoad === 1) { g.clearRect(0, 0, w, h); return; }
  const res = Math.min(Math.max(devicePixelRatio, 1.5), 2, Math.max(1, Math.sqrt(1.7e6 / (w * h)))) * ease, on = second > 0.5 ? 1 : 0, r = song ? rOf(player.bar, barS) : R0, mark = arc ?? (player.next && !player.next.crossed ? player.next : null);
  disc.listen(player.playing || held ? player.ears : null, now / 1000);
  disc.draw(Math.round(w * res), Math.round(h * res), {
    uShift: cam.shift, uCam: cam.pos, uRight: cam.right, uUp: cam.up, uFwd: cam.fwd, uFov: cam.fov, uAng: on ? angle * 0.1 : angle, uAng2: on ? angle : angle * 0.1, uNear: [c, n], uDive0: NEEDLE - angle,
    uDive: 0, uPlay: 1, uDark: dark, uShock: dark > 0.4 || calm ? 9 : shock, uLive: (1 - dark) * (1 - dive) * smooth(JUMP - 0.4, JUMP, stage) * (1 - smooth(EARS + 0.5, EARS + 1, stage)), uTime: calm ? 0 : (now / 1000) % 100, uBass: beat,
    uMark: [r, mark ? rOf(mark.fromBar, barS) : 9, mark ? rOf(mark.toBar, barS) : 9, on], uLight: [x2 + 0.7 + mx * 1.4, -0.7 + my * 1.2],
  });

  // ── the needle, the arc and the sparks ──
  sizeTo(fx, w, h); g.clearRect(0, 0, w, h); if (dive > 0.25 || onRoad > 0.5) return;
  const show = (1 - dark) * (1 - onRoad), at3 = (rr, y = 0) => [c * rr + x2, y, n * rr], nd = project(at3(r));
  if (nd && show > 0.05 && song) { const rad = 4 + beat * 5; g.fillStyle = "#E8452A"; for (const [q, a] of [[2.4, 0.22], [1, 1]]) { g.globalAlpha = show * a; g.beginPath(); g.arc(nd[0], nd[1], rad * q, 0, TAU); g.fill(); } }
  if (arc && !arc.crossed && show > 0.05) {
    const a = rOf(arc.fromBar, barS), b = rOf(arc.toBar, barS), head = clamp(arc.t / 0.4), tail = clamp((arc.t - 0.5) / 0.9);
    for (const [width, al, colour] of [[22, 0.12, "#E8452A"], [9, 0.35, "#E8452A"], [3, 1, "#EEE5D3"]]) {
      g.beginPath(); for (let q = tail; q <= head + 0.001; q += 0.02) { const pt = project(at3(mix(a, b, q), Math.sin(q * Math.PI) * 0.42)); if (pt) g.lineTo(pt[0], pt[1]); }
      g.lineWidth = width; g.lineCap = "round"; g.globalAlpha = al * show * (1 - tail); g.strokeStyle = colour; g.stroke();
    }
  }
  // the hand: it comes in as the downbeat does, and pushes the record to the bar that matches
  if (Math.abs(stage - JUMP) <= 0.4 && song) {
    const n = player.next, soon = n && !n.crossed && player.playing ? smooth(0.75, 0.1, (n.fromBar - player.bar) * barS) : 0;
    const on = arc && !arc.crossed ? 1 - smooth(0.5, 1, arc.t) : soon, tip = project(at3(arc && !arc.crossed ? mix(rOf(arc.fromBar, barS), rOf(arc.toBar, barS), clamp(arc.t / 0.4)) : r));
    finger.style.visibility = on > 0.01 && tip ? "visible" : "hidden";
    if (tip) { const H = finger.offsetHeight, away = calm ? 0 : 1 - on; finger.style.opacity = Math.min(1, on * 3) * show; finger.style.transform = `translate(${tip[0] - H * 0.057 + away * H * 0.35}px, ${tip[1] - H * 0.03 + away * H * 0.7}px) rotate(${-14 + away * 10}deg)`; }
  }
  sparks = sparks.filter((q) => q.l > 0); g.fillStyle = "#F26A50";
  for (const q of sparks) { q.v[1] -= 2.4 * dt; q.p = q.p.map((v, z) => v + q.v[z] * dt); if (q.p[1] < 0) { q.p[1] = 0; q.v[1] *= -0.4; } q.l -= dt * 0.9; const pt = project(q.p); if (pt) { g.globalAlpha = Math.max(0, q.l) * show; const z = 5 / pt[2]; g.fillRect(pt[0], pt[1], z, z); } }
  g.globalAlpha = 1;
}
const loop = (now) => { frame(now); requestAnimationFrame(loop); }; requestAnimationFrame(loop);
window.preview = player; window.step = (n) => { for (let i = 0; i < n; i++) frame(last + 16); }; window.view = () => ({ stage, ease, res: cv.width / innerWidth });
/** For checking: rest the page at a scene, or partway to the next. */
window.go = async (v) => { const i = Math.floor(v), el = sections[i], h = innerHeight, bottom = el.offsetTop + el.offsetHeight; scrollTo({ top: v === i ? el.offsetTop + (i === RIDE ? el.offsetHeight * 0.45 : 0) : bottom - h * 1.1 + (v - i) * h * 0.95, behavior: "instant" }); await new Promise((r) => setTimeout(r, 120)); step(220); return stage; };
