import type { Player } from "./player";

/**
 * Media keys (keyboard keys, headset buttons, Windows' media flyout) and the keyboard, mapped like
 * the helmet: Next x1 next portal or song, x2 a new song now; Previous x1 restart or the song
 * before, x2 Forever on or off. Presses within the window count together (HelmetButtons.kt).
 */
const WINDOW_MS = 700;

/** Is this key press meant for a text box, the record or the browser (Ctrl+F), not for the app? */
const elsewhere = (e: KeyboardEvent) => {
  if (e.ctrlKey || e.metaKey || e.altKey) return true;
  const el = e.target as HTMLElement;
  return !!el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.getAttribute?.("role") === "slider");
};

/** R: the road, or the record alone. Ctrl+R stays the browser's. */
export function bindRoadKey(toggle: () => void): () => void {
  const onKey = (e: KeyboardEvent) => {
    if (e.key.toLowerCase() === "r" && !e.repeat && !elsewhere(e)) toggle();
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}

export function bindKeys(player: Player, experiments: () => boolean = () => false): () => void {
  const counts: Record<string, { n: number; timer: number }> = {};
  const press = (key: "next" | "previous") => {
    const c = (counts[key] ??= { n: 0, timer: 0 });
    c.n++;
    clearTimeout(c.timer);
    c.timer = window.setTimeout(() => {
      const n = c.n;
      c.n = 0;
      if (key === "next") player.next(n >= 2);
      else if (n >= 2) player.toggleForever();
      else player.previous();
    }, WINDOW_MS);
  };

  if ("mediaSession" in navigator) {
    navigator.mediaSession.setActionHandler("play", () => void player.togglePlay());
    navigator.mediaSession.setActionHandler("pause", () => void player.togglePlay());
    navigator.mediaSession.setActionHandler("nexttrack", () => press("next"));
    navigator.mediaSession.setActionHandler("previoustrack", () => press("previous"));
  }

  const onKey = (e: KeyboardEvent) => {
    if (elsewhere(e)) return;
    const key = e.key.toLowerCase(); // Caps Lock
    if (e.repeat) { // held down: once is enough, and Space mustn't scroll
      if (e.code === "Space") e.preventDefault();
    } else if (e.code === "Space" || key === "k") {
      e.preventDefault();
      void player.togglePlay();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      if (e.shiftKey) player.next(true);
      else press("next");
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      press("previous");
    } else if (key === "f") player.toggleForever();
    else if (key === "s") player.toggleShuffle();
    else if (key === "v") player.cycleSpeed();
    else if (key === "x" && experiments()) player.toggleNotAgain(player.currentTrack); // Not again (experiment)
    else if (key === "l" && experiments()) player.startLike(); // More like this, from the song playing (experiment)
  };
  window.addEventListener("keydown", onKey);
  return () => window.removeEventListener("keydown", onKey);
}
