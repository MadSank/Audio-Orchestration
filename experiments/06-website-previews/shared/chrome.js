// The strip down the side: which preview this is, and the way to the others.
const pages = [["record.html", "the 3D record"], ["ride.html", "the night ride"], ["words.html", "the record of words"]];
const here = location.pathname.split("/").pop();
const obi = document.createElement("aside");
obi.className = "obi";
obi.innerHTML = `<b>SAICS</b><nav aria-label="Previews">${pages.map(([u, n], i) => `<a href="${u}" aria-label="Preview ${i + 1}, ${n}" ${u === here ? 'aria-current="page"' : ""}>${i + 1}</a>`).join("")}</nav>`;
document.body.append(obi);
export const PLAY = '<svg class="go" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z"/></svg><svg class="pause" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>';
export function wirePlay(player) {
  for (const b of document.querySelectorAll(".play")) { b.innerHTML = PLAY; b.addEventListener("click", () => player.toggle()); }
  player.on("state", () => {
    document.body.classList.toggle("playing", player.playing);
    for (const b of document.querySelectorAll(".play")) b.setAttribute("aria-label", player.playing ? "Pause" : "Play the demo song");
  });
}
export const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
export const mix = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
