import { useEffect, useRef } from "react";
import type { Player } from "../audio/player";
import { css, Road } from "./road";

export const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * The road in front of the record. It colours its panel too (--sky, --sun), so the record behind it
 * is the sun of the part of the song playing. `hand`: where a hand is turning the record to. `up`: the land is here; else it has sunk out of sight.
 */
export function RoadView({ player, up, hand }: { player: Player | null; up: boolean; hand?: () => { s: number; bar: number } | null }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const want = useRef(up);
  want.current = up;
  const held = useRef(hand);
  held.current = hand;
  useEffect(() => {
    const cv = ref.current!;
    const panel = cv.parentElement!;
    const g = cv.getContext("2d")!;
    const road = new Road();
    const still = calm();
    let raf = 0;
    let last = performance.now();
    let rise = 0;
    let aim = 0;
    let drawn = "";
    const move = (e: PointerEvent) => void (aim = Math.max(-1, Math.min(1, (e.clientX / innerWidth) * 2 - 1)));
    const off = player?.on((e) => {
      if (e?.type === "jump" || e?.type === "portal") road.through();
    });
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const to = want.current ? 1 : 0;
      rise = still ? to : rise + Math.max(-dt * 2.4, Math.min(dt * 1.5, to - rise));
      if (rise === 0 && drawn === "gone") return;
      const dpr = Math.min(devicePixelRatio, 1.5);
      const [W, H] = [panel.clientWidth, panel.clientHeight];
      const [w, h] = [Math.round(W * dpr), Math.round(H * dpr)];
      if (cv.width !== w || cv.height !== h) [cv.width, cv.height] = [w, h];
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      const [sky, sun] = road.draw(g, W, H, dt, { player, aim, rise: rise * rise * (3 - 2 * rise), still, hand: held.current?.() });
      const colours = rise === 0 ? "gone" : `${css(sky, rise)}|${css(sun)}`;
      if (colours !== drawn) {
        drawn = colours;
        panel.style.setProperty("--sky", rise === 0 ? "transparent" : css(sky, rise));
        panel.style.setProperty("--sun", css(sun));
      }
    };
    addEventListener("pointermove", move);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("pointermove", move);
      off?.();
    };
  }, [player]);
  return <canvas ref={ref} className="road-view" aria-hidden="true" />;
}
