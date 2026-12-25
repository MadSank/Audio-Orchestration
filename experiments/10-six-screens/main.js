import { Player } from "./ride/player.js";
import { calm, clamp } from "./ride/ui.js";
import { tape } from "./looks/tape.js";
import { manga } from "./looks/manga.js";
import { board } from "./looks/board.js";
import { score } from "./looks/score.js";
import { print } from "./looks/print.js";
import { dash } from "./looks/dash.js";
const player = new Player(), TITLES = ["First demo song", "Second demo song"];
const next = async () => { if (!player.playing) await player.toggle(true); await player.both; if (player.bar < 7) player.seek(7); player.cross(); }, prev = async () => { await player.wake(); player.seek(0); };
await Promise.all(["800 40px Archivo", "400 40px Archivo", "800 40px Mincho"].map((f) => document.fonts.load(f)));
const phones = [["Tape", tape], ["Manga", manga], ["Board", board], ["Score", score], ["Print", print], ["Dash", dash]].map(([name, make]) => {
  const f = document.createElement("figure"); f.innerHTML = `<div class="phone"><canvas width="780" height="1688"></canvas></div><figcaption>${name}</figcaption>`; document.querySelector("#all").append(f);
  const cv = f.querySelector("canvas"), g = cv.getContext("2d"), look = make();
  [["Previous", prev, look.keys[0]], ["Play or pause", () => player.toggle(), look.keys[1]], ["Next", next, look.keys[2]]].forEach(([l, fn, [x, y, w, h]]) => { const b = document.createElement("button"); b.setAttribute("aria-label", l); b.style.cssText = `left:${x - w / 2}px;top:${y - h / 2}px;width:${w}px;height:${h}px`; b.onclick = fn; f.firstChild.append(b); });
  const p = { name, look, g, seen: true, el: f }; new IntersectionObserver(([e]) => (p.seen = e.isIntersecting)).observe(f); return p;
});
let arc = null, goal = 0, last = performance.now(), beat = 0, flow = 0, since = 99;
player.on("jump", (j) => { arc = { ...j, t: 0 }; since = 0; if (j.crossed) goal = j.song; });
function frame(now) {
  requestAnimationFrame(frame); const dt = clamp((now - last) / 1000, 0, 0.05); last = now; const song = player.songs[player.song], lv = player.levels(12);
  beat = Math.max(beat * 0.88, lv[0] * 0.7 + lv[1] * 0.5); if (arc && (arc.t += dt) > 1.4) arc = null; flow += player.rate * dt; since += dt; if (!song) return;
  const n = player.next, left = n && player.playing ? n.fromBar - player.bar : 99, bars = Math.max(1, Math.ceil(left));
  const st = { now: calm ? 0 : now / 1000, dt, song, title: TITLES[goal], key: goal ? "8B" : "8A", bar: Math.min(player.bar, song.bars - 0.01), next: left < 90 ? n : null, left, bars, arc, since, lv, beat: calm ? 0 : beat, flow, playing: player.playing, calm, part: player.section, rate: player.rate };
  for (const p of phones) if (p.seen) { p.g.setTransform(2, 0, 0, 2, 0, 0); p.g.globalAlpha = 1; p.look.draw(p.g, st); }
}
requestAnimationFrame(frame); Object.assign(window, { player, phones });
