// Small helpers every page uses.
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
