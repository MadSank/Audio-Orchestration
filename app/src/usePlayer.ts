import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import SaicsPlayer, { addListener, type PlayerState, type Track } from "../modules/saics-player";
import { leftToRead, readOne } from "./reading";

/** Live player state from the native service (onState events + a once-a-second poll). */
export function usePlayerState(): PlayerState | null {
  const [state, setState] = useState<PlayerState | null>(null);
  useEffect(() => {
    let alive = true;
    const get = () => SaicsPlayer.getState().then((s) => alive && setState(s)).catch(() => {});
    get();
    const sub = addListener("onState", get);
    const timer = setInterval(get, 1000);
    return () => {
      alive = false;
      sub.remove();
      clearInterval(timer);
    };
  }, []);
  return state;
}

export interface SongGroup {
  id: string;
  name: string;
  versions: Track[];
}

/** One row per song: a track's group, or the track itself when it has none. */
export function groupTracks(tracks: Track[]): SongGroup[] {
  const map = new Map<string, SongGroup>();
  for (const t of tracks) {
    const id = t.group || t.uri;
    const g = map.get(id) ?? { id, name: t.groupName || t.title, versions: [] };
    g.versions.push(t);
    map.set(id, g);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}

// Screens stay mounted in the pager, so a rescan or a group fix has to tell them to fetch again.
const libraryListeners = new Set<() => void>();

/** Every screen showing the library fetches it again (after a rescan or a group change). */
export function libraryChanged() {
  libraryListeners.forEach((f) => f());
}

/** The library the service holds (from the last scan); scans only if there is none yet. */
export function useLibrary() {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(true);
  const reload = useCallback(() => SaicsPlayer.getLibrary().then(setTracks).catch(() => {}), []);
  useEffect(() => {
    libraryListeners.add(reload);
    return () => {
      libraryListeners.delete(reload);
    };
  }, [reload]);
  useEffect(() => {
    SaicsPlayer.getLibrary()
      .then((t) => (t.length || !SaicsPlayer.getFolder() ? t : SaicsPlayer.scanLibrary()))
      .then(setTracks)
      .catch(() => setTracks([]))
      .finally(() => setLoading(false));
  }, []);
  // A song read on the phone gets its tempo, key and jumps in the service's library: fetch again,
  // or it says "Not read yet" until the app restarts.
  const left = useRef(0);
  useEffect(() => {
    const check = () =>
      SaicsPlayer.getState()
        .then((s) => {
          if (readOne(left.current, s.analysis)) reload();
          left.current = leftToRead(s.analysis);
        })
        .catch(() => {});
    const sub = addListener("onState", check);
    const timer = setInterval(check, 2000);
    return () => {
      sub.remove();
      clearInterval(timer);
    };
  }, [reload]);
  const groups = useMemo(() => groupTracks(tracks), [tracks]);
  return { tracks, groups, loading, reload };
}
