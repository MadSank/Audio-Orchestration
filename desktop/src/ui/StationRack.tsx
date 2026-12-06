import { JUKEBOX, STATIONS, type Player } from "../audio/player";
import { inkOn } from "./Shelf";
import { EDGE, type Placed } from "./Room";

/** Each station's sleeve colour: vermilion for the ride, night blue, plum for Liked, brass for the Jukebox. */
const COLOURS = ["#E8452A", "#3E5C8A", "#8C4A6B", "#C9A227"];

/**
 * The station rack on the sideboard: one sleeve per station, standing in a row and overlapping.
 * The playing station's sleeve is pulled forward. The Jukebox sleeve opens the Jukebox plan.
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
        return (
          <button key={name} className={`rack-sleeve${on ? " on" : ""}`} aria-pressed={on}
            disabled={i === JUKEBOX && !canPlan}
            title={i === JUKEBOX ? "Plan the Jukebox" : `Play ${name}`}
            style={{ left: i * step, width: side, height: side, background: COLOURS[i], color: inkOn(COLOURS[i]), zIndex: on ? 5 : i }}
            onClick={() => (i === JUKEBOX ? onPlan() : player.startStation(i))}>
            <span>{name}</span>
          </button>
        );
      })}
    </div>
  );
}
