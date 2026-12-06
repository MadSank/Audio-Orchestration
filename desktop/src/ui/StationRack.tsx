import type { ReactNode } from "react";
import { JUKEBOX, STATIONS, type Player } from "../audio/player";
import { EDGE, type Placed } from "./Room";
import { printOn } from "./Spine";

/** Each station's sleeve colour: vermilion for the ride, night blue, plum for Liked, brass for the Jukebox. */
const COLOURS = ["#E8452A", "#3E5C8A", "#8C4A6B", "#C9A227"];

/** Each sleeve's printed face, drawn in the sleeve's print colour on a 100×100 square. */
const FACES: ReactNode[] = [
  // Infinite Ride: a record running off into a road of lines
  <>
    <circle cx="62" cy="40" r="26" fill="none" stroke="currentColor" strokeWidth="2.5" />
    <circle cx="62" cy="40" r="17" fill="none" stroke="currentColor" strokeWidth="1" opacity="0.6" />
    <circle cx="62" cy="40" r="6" fill="currentColor" />
    <path d="M8 92 L44 64 M22 92 L50 68 M36 92 L56 72" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
  </>,
  // Late Night: a moon over a low skyline
  <>
    <path d="M70 18 a18 18 0 1 0 12 30 a14 14 0 1 1 -12 -30 z" fill="currentColor" />
    <path d="M6 94 V76 H18 V68 H28 V80 H40 V62 H52 V84 H64 V72 H76 V88 H94 V94 Z" fill="currentColor" opacity="0.75" />
    <circle cx="22" cy="24" r="1.6" fill="currentColor" /><circle cx="40" cy="14" r="1.2" fill="currentColor" /><circle cx="34" cy="40" r="1" fill="currentColor" />
  </>,
  // Liked: two records overlapping
  <>
    <circle cx="40" cy="52" r="24" fill="none" stroke="currentColor" strokeWidth="2.5" />
    <circle cx="62" cy="52" r="24" fill="currentColor" opacity="0.55" />
    <circle cx="40" cy="52" r="5" fill="currentColor" /><circle cx="62" cy="52" r="5" fill="none" stroke="currentColor" strokeWidth="2" />
  </>,
  // Jukebox: a grid of pinned records with one lit
  <>
    {[0, 1, 2].flatMap((r) => [0, 1, 2].map((c) => (
      <circle key={`${r}${c}`} cx={26 + c * 24} cy={26 + r * 24} r="8" fill={r === 1 && c === 2 ? "currentColor" : "none"} stroke="currentColor" strokeWidth="2" />
    )))}
  </>,
];

/**
 * The station rack on the sideboard: one printed sleeve per station, standing in a row and
 * overlapping. The playing station's sleeve is pulled forward; a name shows on hover. The Jukebox
 * sleeve opens the Jukebox plan.
 */
export function StationRack({ player, placed, onPlan, canPlan }: { player: Player; placed: Placed; onPlan: () => void; canPlan: boolean }) {
  const { map } = placed;
  const at = placed.at(map.rack.x, map.rack.y);
  const side = map.rack.h * map.h * placed.fit.scale;
  const w = Math.max(side * 1.6, placed.px(map.rack.w));
  const left = Math.min(Math.max(EDGE, at.x), placed.vw - w - EDGE);
  const step = (w - side) / (STATIONS.length - 1);
  const playing = player.state().station;
  return (
    <div className="rack" role="group" aria-label="Stations" style={{ left, top: at.y, width: w, height: side }}>
      {STATIONS.map((name, i) => {
        const on = playing === name;
        const tag = i === JUKEBOX ? "Plan the Jukebox" : name;
        return (
          <button key={name} className={`rack-sleeve${on ? " on" : ""}`} aria-pressed={on} aria-label={i === JUKEBOX ? tag : `Play ${name}`}
            disabled={i === JUKEBOX && !canPlan}
            style={{ left: i * step, width: side, height: side, "--c": COLOURS[i], color: printOn(COLOURS[i]) } as React.CSSProperties}
            onClick={() => (i === JUKEBOX ? onPlan() : player.startStation(i))}>
            <svg viewBox="0 0 100 100" aria-hidden="true">{FACES[i]}</svg>
            <span className="spine-tag" aria-hidden="true">{tag}</span>
          </button>
        );
      })}
    </div>
  );
}
