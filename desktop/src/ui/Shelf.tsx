import { useMemo } from "react";
import { groupTracks, type Library, type Track } from "../audio/library";
import type { Player } from "../audio/player";
import { shelfPicks, sleeveColour } from "../core/room";
import { displayName } from "./names";
import { EDGE, type Placed } from "./Room";

const SPINE_PX = 22;
const SPINE_MIN_PX = 16;

/** A song group's main version: the original, else the first. */
export function mainVersion(versions: Track[]): Track {
  return versions.find((t) => t.version === "original") ?? versions[0];
}

/** A steady small difference in height per spine, so the row looks like real records. */
function heightFor(key: string): number {
  let h = 7;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) >>> 0;
  return 0.86 + (h % 15) / 100;
}

/** Ink or paper text, whichever reads on the spine's colour. */
export function inkOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const lum = 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
  return lum > 150 ? "var(--ink)" : "var(--card)";
}

/**
 * The floating shelf: the owner's most-played songs as record spines (then Liked songs, then the
 * station's queue, while there are few plays yet). The last spine looks like one more record in the
 * pile but reads "More": it opens the cubby wall of every song.
 */
export function Shelf({ player, lib, placed, onMore }: { player: Player; lib: Library; placed: Placed; onMore: () => void }) {
  const groups = useMemo(() => groupTracks(lib.tracks), [lib]);
  const byKey = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups]);
  const { map } = placed;
  // A cropped room keeps the shelf's records in view.
  const at0 = placed.at(map.shelf.x0, map.shelf.y);
  const left = { x: Math.max(EDGE, at0.x), y: at0.y };
  const right = { x: Math.min(placed.vw - EDGE, placed.at(map.shelf.x1, map.shelf.y).x) };
  const height = map.shelf.h * map.h * placed.fit.scale;
  const width = right.x - left.x;
  const spine = Math.max(SPINE_MIN_PX, Math.min(SPINE_PX, width / 12));
  const n = Math.max(2, Math.floor(width / spine));

  const likedGroups = new Set(lib.tracks.filter((t) => player.liked.has(t.file)).map((t) => t.group || t.file));
  const picks = shelfPicks([...byKey.keys()], player.plays(), likedGroups, player.queueGroups(), n - 1);

  return (
    <div className="shelf" style={{ left: left.x, top: left.y - height, width, height }} role="list" aria-label="Most played">
      {picks.map((key) => {
        const g = byKey.get(key)!;
        const title = displayName(g.name).title;
        return (
          <button key={key} role="listitem" className="spine" title={title}
            style={{ width: spine, height: `${heightFor(key) * 100}%`, background: sleeveColour(key), color: inkOn(sleeveColour(key)) }}
            onClick={() => player.playTrack(mainVersion(g.versions))}>
            <span>{title}</span>
          </button>
        );
      })}
      <button role="listitem" className="spine" title="Every song" aria-label="More: every song"
        style={{ width: spine, height: `${heightFor("more") * 100}%`, background: sleeveColour("more · every song"), color: inkOn(sleeveColour("more · every song")) }} onClick={onMore}>
        <span>More</span>
      </button>
    </div>
  );
}
