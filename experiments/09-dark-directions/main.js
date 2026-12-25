import { Player } from "./ride/player.js";
import { wirePlay, PLAY, calm, clamp } from "./ride/ui.js";
import { visor } from "./visor.js";
import { deep } from "./deep.js";
import { magnet } from "./magnet.js";

const player = new Player();
const TITLES = ["First demo song", "Second demo song"];
const STATIONS = ["Infinite Ride", "Vinyl Ride", "Late Night", "Liked", "Jukebox", "Forever"];
const PREV = '<svg viewBox="0 0 24 24"><path d="M19 4L7 12l12 8zM3 4h3v16H3z"/></svg>', NEXT = '<svg viewBox="0 0 24 24"><path d="M5 4l12 8-12 8zM18 4h3v16h-3z"/></svg>';
const KEYS = `<div class="keys"><button class="prev" aria-label="Previous">${PREV}</button><button class="play"></button><button class="next" aria-label="Next">${NEXT}</button></div>`;
const WORDS = '<div class="words"><button class="forever" aria-pressed="true">Forever</button><button class="vinyl" aria-pressed="false">Vinyl</button></div>';

const next = async () => { if (!player.playing) await player.toggle(true); await player.both; if (player.bar < 7) player.seek(7); player.cross(); };
const prev = async () => { await player.wake(); player.seek(0); };
const words = () => { for (const b of document.querySelectorAll(".forever")) b.setAttribute("aria-pressed", player.forever); for (const b of document.querySelectorAll(".vinyl")) b.setAttribute("aria-pressed", !!player.isVinyl); };

const phones = [["Visor", visor], ["Deep", deep], ["Magnet", magnet]].map(([name, make]) => {
  const fig = document.createElement("figure"), cls = name.toLowerCase();
  fig.innerHTML = `<div class="phone ${cls}" data-v="play"><canvas></canvas>
    <div class="view play-v shade"></div><canvas class="line-map" width="684" height="112"></canvas><div class="view play-v"><h2 class="title"></h2><p class="state"></p>${WORDS}${KEYS}</div>
    <div class="view stations-v"></div>
    <div class="view ride-v"><button class="whole" aria-label="Play or pause"></button><p class="big line"></p><button class="after">Next</button></div></div>
    <div class="tabs" aria-label="${name}"><button data-v="play">${name}</button><button data-v="stations">Stations</button><button data-v="ride">Ride</button></div>`;
  document.querySelector("#row").append(fig);
  const el = fig.querySelector(".phone"), $ = (q) => fig.querySelector(q);
  const show = (v) => { el.dataset.v = v; for (const b of fig.querySelectorAll(".tabs button")) b.setAttribute("aria-pressed", b.dataset.v === v); };
  for (const b of fig.querySelectorAll(".tabs button")) b.onclick = () => show(b.dataset.v);
  $(".next").onclick = $(".after").onclick = next; $(".prev").onclick = prev; $(".whole").onclick = () => player.toggle();
  $(".forever").onclick = () => { player.forever = !player.forever; words(); };
  $(".vinyl").onclick = async () => { await player.wake(); player.vinyl(!player.isVinyl); words(); };
  const pick = (i) => { player.wake().then(() => { player.vinyl(i === 1); player.setSpeed(i === 2 ? 0.84 : 1); words(); player.toggle(true); }); show("play"); };
  show("play");
  return { name, el, show, g: $(".line-map").getContext("2d"), d: make(el, $("canvas"), $(".stations-v"), STATIONS, pick) };
});
wirePlay(player);

let arc = null, goal = 0, last = performance.now(), beat = 0, flow = 0;
const title = () => { for (const e of document.querySelectorAll(".title")) e.textContent = TITLES[goal]; };
player.on("jump", (j) => { arc = { ...j, t: 0 }; if (j.crossed) { goal = j.song; title(); } });
const fit = () => { const k = Math.min(1, (innerHeight - 24) / 940); for (const p of phones) p.el.parentElement.style.zoom = k; };
addEventListener("resize", fit); fit(); title();

function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  const song = player.songs[player.song], lv = player.levels(8); beat = Math.max(beat * 0.88, lv[0] * 0.7 + lv[1] * 0.5);
  if (arc && (arc.t += dt) > 1.2) arc = null;
  flow += player.rate * dt;
  const n = player.next, left = n && player.playing ? n.fromBar - player.bar : 99, bars = Math.max(1, Math.ceil(left));
  const line = !song ? "Getting ready" : !player.playing ? "Paused" : left < 90 ? `${n.crossed ? "Next song" : "Jump"} in ${bars}` : "Playing";
  for (const e of document.querySelectorAll(".state, .line")) if (e.textContent !== line) e.textContent = line;
  const st = { now: now / 1000, dt, song, i: goal, bar: player.bar, next: n, left, bars, arc, lv, beat, flow, playing: player.playing, calm };
  for (const p of phones) { p.d.frame(st, p.el.dataset.v); if (p.el.dataset.v === "play") songLine(p.g, st, p.d.ink); }
}
/** The song as one thin line, a gap between its parts, the place playing, and the jump it will take. */
function songLine(g, st, ink) {
  g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 342, 56); const s = st.song; if (!s) return; const y = 42, X = (b) => 5 + (b / s.bars) * 332; g.lineCap = "round"; g.strokeStyle = g.fillStyle = ink;
  for (let a = 0, b = 1; b <= s.bars; b++) if (b === s.bars || s.names[b] !== s.names[a]) { g.globalAlpha = 0.34; g.lineWidth = 2; g.beginPath(); g.moveTo(X(a) + 2, y); g.lineTo(X(b) - 3, y); g.stroke(); a = b; }
  const n = st.arc && !st.arc.crossed ? st.arc : st.next && !st.next.crossed && st.playing ? st.next : null, show = !n ? 0 : st.arc ? 1 - Math.min(1, st.arc.t / 1.1) : Math.min(1, Math.max(0, 2.6 - st.left)); let x = X(Math.min(st.bar, s.bars)), up = 0;
  if (show > 0) { const p = X(n.fromBar), q = X(n.toBar), h = Math.min(36, 10 + Math.abs(q - p) * 0.2), at = (t) => [p + (q - p) * t, y - Math.sin(t * Math.PI) * h]; g.globalAlpha = show; g.lineWidth = 1.6; g.beginPath(); for (let t = 0; t <= (st.arc ? 1 : show) + 0.001; t += 0.04) { const c = at(t); t ? g.lineTo(...c) : g.moveTo(...c); } g.stroke(); g.beginPath(); g.arc(q, y, 4, 0, 7); g.stroke(); if (st.arc && st.arc.t < 0.4) { const t = st.arc.t / 0.4; [x, up] = [at(t)[0], y - at(t)[1]]; } }
  g.globalAlpha = 1; g.beginPath(); g.arc(x, y - up, 5 + st.beat * 2, 0, 7); g.fill();
}
requestAnimationFrame(frame);
Object.assign(window, { player, phones });
