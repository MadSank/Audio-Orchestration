import { Player } from "./ride/player.js";
import { SR } from "./ride/song.js";
import { PLAY, calm, clamp, mix, smooth } from "./ride/ui.js";
import { spectrum } from "./spectrum.js";
import { eclipse } from "./looks/eclipse.js";
import { groove } from "./looks/groove.js";
import { ink } from "./looks/ink.js";
const player = new Player(), TITLES = ["First demo song", "Second demo song"], W = 390, H = 844;
const go = { prev: async () => { await player.wake(); player.seek(0); }, play: () => player.toggle(), next: async () => { if (!player.playing) await player.toggle(true); await player.both; if (player.bar < 7) player.seek(7); player.cross(); } };
const phones = [["Eclipse", eclipse], ["Groove", groove], ["Ink", ink]].map(([name, make]) => {
  const f = document.createElement("figure"); f.innerHTML = `<div class="phone ${name.toLowerCase()}"><canvas></canvas><div class="ui"><div class="words"><h2></h2><p></p></div><div class="keys"><button data-k="prev" aria-label="Previous"><svg viewBox="0 0 24 24"><path d="M19 4L7 12l12 8zM3 4h3v16H3z"/></svg></button><button data-k="play" class="big" aria-label="Play or pause">${PLAY}</button><button data-k="next" aria-label="Next"><svg viewBox="0 0 24 24"><path d="M5 4l12 8-12 8zM18 4h3v16h-3z"/></svg></button></div></div></div><figcaption>${name}</figcaption>`; document.querySelector("#all").append(f);
  const cv = f.querySelector("canvas"); cv.width = W * 1.5; cv.height = H * 1.5; const look = make(cv, null, W / H); for (const b of f.querySelectorAll("[data-k]")) b.onclick = go[b.dataset.k];
  cv.addEventListener("dblclick", () => player.jumpSoon()); if (look.stir) { let was = null; const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, 1 - (e.clientY - r.top) / r.height]; }; cv.addEventListener("pointermove", (e) => { const p = at(e); if (was) look.stir(p, [p[0] - was[0], p[1] - was[1]]); was = p; }); for (const n of ["pointerleave", "pointerup", "pointercancel"]) cv.addEventListener(n, () => (was = null)); }
  const p = { name, f, cv, look, h: f.querySelector("h2"), say: f.querySelector("p"), seen: true, scale: 1.5 }; new IntersectionObserver(([e]) => (p.seen = e.isIntersecting)).observe(f); return p; });
await Promise.all(["800 40px Mincho", "500 40px Archivo"].map((f) => document.fonts.load(f)));
const learn = (i) => { const s = player.songs[i], sp = spectrum(s.samples, SR, s.bars * s.barS); for (const p of phones) p.look.learn(i, sp); }; player.ready.then(() => { learn(0); document.body.classList.add("ready"); player.both.then(() => setTimeout(() => learn(1), 100)); });
let last = performance.now(), arc = null, landed = null, hit = 9, on = 0, beat = 0, song = 0, goal = 0, flow = 0, slow = 16, scale = 1.5, wait = 0;
const title = () => { for (const p of phones) { p.h.textContent = TITLES[goal]; for (let z = p.name === "Eclipse" ? 38 : 41; z > 26; z--) { p.h.style.fontSize = `${z}px`; if (p.name === "Eclipse" || p.h.offsetHeight < z * 1.6) break; } } }; title();
player.on("jump", (j) => { arc = { ...j, t: 0 }; landed = j; hit = 0; if (j.crossed) { goal = j.song; title(); } }); player.on("state", () => document.body.classList.toggle("playing", player.playing));
function frame(now) { requestAnimationFrame(frame); const gap = now - last, dt = clamp(gap / 1000, 0, 0.05); last = now; const s = player.songs[player.song]; if (!s) return;
  if (gap < 90) slow = mix(slow, gap, 0.05); if ((wait += dt) > 1.5) { if (slow > 21 && scale > 0.9) { scale -= 0.15; wait = 0; } else if (slow < 9 && scale < 1.5) { scale = Math.min(1.5, scale + 0.15); wait = 0; } }
  const lv = player.levels(12), kick = calm ? 0 : lv[0] * 0.7 + lv[1] * 0.45; beat = Math.max(beat * Math.exp(-dt * 8.5), kick); on = mix(on, +player.playing, 1 - Math.exp(-dt * 3)); song = mix(song, goal, 1 - Math.exp(-dt * 4)); flow += player.rate * dt; hit += dt; if (arc && (arc.t += dt) > 1.6) arc = null;
  const n = player.playing ? player.next : null, left = n ? n.fromBar - player.bar : 99, st = { dt, T: calm ? 0 : (now / 1000) % 3600, lv, beat, on, mix: song, song: player.song, bar: player.bar, bars: s.bars, otherBars: player.songs[1 - player.song]?.bars ?? s.bars, at: clamp(player.bar / s.bars), jump: left < 8 ? n : null, left, arc, landed, hit, flow };
  const word = !player.playing ? (player.ctx ? "Paused" : "Press play") : n && (left < 40 || n.crossed) ? `${n.crossed ? "Next song" : "Jump"} in ${Math.max(1, Math.ceil(left))}` : player.section;
  for (const p of phones) { if (p.say.textContent !== word) p.say.textContent = word; if (!p.seen) continue; if (p.scale !== scale) { p.scale = scale; p.cv.width = Math.round(W * scale); p.cv.height = Math.round(H * scale); } p.look.draw(st); } landed = null; }
requestAnimationFrame(frame); Object.assign(window, { player, info: () => ({ scale, slow }) });
