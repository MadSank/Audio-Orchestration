import { useMemo } from "react";
import { groupTracks, type Library, type Track } from "../audio/library";
import type { Player } from "../audio/player";
import { shelfPicks, sleeveColour } from "../core/room";
import { displayName } from "./names";
import { EDGE, type Placed } from "./Room";
import { Spine, useSpineColour } from "./Spine";

const SPINE_PX = 22;
const SPINE_MIN_PX = 16;

/** A song group's main version: the original, else the first. */
export function mainVersion(versions: Track[]): Track {
  return versions.find((t) => t.version === "original") ?? versions[0];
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
  const n = Math.max(2, Math.floor(width / (spine * 1.15 + 1)));

  const likedGroups = new Set(lib.tracks.filter((t) => player.liked.has(t.file)).map((t) => t.group || t.file));
  const picks = shelfPicks([...byKey.keys()], player.plays(), likedGroups, player.queueGroups(), n - 1);

  return (
    <div className="shelf" style={{ left: left.x, top: left.y - height, width, height }} role="list" aria-label="Most played">
      {picks.map((key) => {
        const g = byKey.get(key)!;
        return (
          <div key={key} role="listitem" className="shelf-slot">
            <ShelfSpine id={key} name={displayName(g.name).title} track={mainVersion(g.versions)} lib={lib} width={spine}
              onClick={() => player.playTrack(mainVersion(g.versions))} />
          </div>
        );
      })}
      <div role="listitem" className="shelf-slot">
        <Spine id="more" name="More: every song" label="More: every song" colour={sleeveColour("more · every song")} width={spine} height="100%" onClick={onMore} />
      </div>
    </div>
  );
}

function ShelfSpine({ id, name, track, lib, width, onClick }: { id: string; name: string; track: Track; lib: Library; width: number; onClick: () => void }) {
  const colour = useSpineColour(track, lib, sleeveColour(id));
  return <Spine id={id} name={name} colour={colour} width={width} height="100%" onClick={onClick} />;
}
