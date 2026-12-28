import { parseBundle, type Bundle } from "../core/bundle";
import { parseJukeboxIndex, type JukeboxIndex } from "../core/jukebox";
import { parseGraph, type PortalGraph } from "../core/mixWalk";
import type { Source } from "./source";

/** One file in the music folder, with what the laptop's analysis knows about it. */
export interface Track {
  file: string; // relative to the folder holding .saics
  title: string;
  id: string; // the analysis id ("" when the laptop hasn't analysed it)
  group: string;
  groupName: string;
  version: string;
  notLoopable: boolean;
}

export interface SongGroup {
  id: string;
  name: string;
  versions: Track[];
}

export interface Library {
  tracks: Track[];
  graph: PortalGraph | null;
  jukebox: JukeboxIndex | null; // .saics/jukebox.json: where each song's final stretch starts
  source: Source;
  bundle(t: Track): Promise<Bundle | null>;
}

const stem = (f: string) => f.split("/").pop()!.replace(/\.[^.]+$/, "");

function parseCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q && c === '"' && line[i + 1] === '"') {
      cur += '"';
      i++;
    } else if (c === '"') q = !q;
    else if (!q && c === ",") {
      out.push(cur);
      cur = "";
    } else cur += c;
  }
  out.push(cur);
  return out.map((s) => s.trim());
}

interface LibraryJson {
  tracks: { file?: unknown; id?: unknown; group?: unknown; version?: unknown; class?: unknown }[];
  groups: Record<string, { name?: string }>;
}

/** library.json as written by the PC; broken or odd, the folder plays plainly (no analysis). */
function readLibraryJson(text: string | null): LibraryJson {
  try {
    const o = JSON.parse(text ?? "{}") as Partial<LibraryJson> | null;
    return {
      tracks: Array.isArray(o?.tracks) ? o.tracks : [],
      groups: o?.groups && typeof o.groups === "object" ? o.groups : {},
    };
  } catch {
    return { tracks: [], groups: {} };
  }
}

/** Reads the folder: library.json, the portal graph, the owner's overrides, and every audio file. */
export async function loadLibrary(source: Source): Promise<Library> {
  const lib = readLibraryJson(await source.text(".saics/library.json"));
  const graph = parseGraph((await source.text(".saics/portals.json")) ?? "");
  const jukebox = parseJukeboxIndex((await source.text(".saics/jukebox.json")) ?? "");
  const names: Record<string, { name?: string }> = lib.groups ?? {};
  const meta = new Map<string, { id: string; group: string; version: string; cls: string }>();
  for (const t of lib.tracks) {
    if (t && typeof t === "object" && typeof t.file === "string") meta.set(t.file, { id: String(t.id ?? ""), group: String(t.group ?? ""), version: String(t.version ?? "original"), cls: String(t.class ?? "music") });
  }

  const notLoopable = new Set(
    ((await source.text(".saics/forever_overrides.csv")) ?? "")
      .split(/\r?\n/)
      .filter((l) => !l.startsWith("#"))
      .map((l) => [l.slice(0, l.indexOf(",")).trim().toLowerCase(), l.slice(l.indexOf(",") + 1).trim()])
      .filter(([a]) => a === "not_loopable")
      .map(([, f]) => f.replace(/\\/g, "/")),
  );

  const files = (await source.listAudio()).sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase()));
  let tracks: Track[] = files
    .filter((f) => (meta.get(f)?.cls ?? "music") === "music")
    .map((f) => {
      const m = meta.get(f);
      return {
        file: f, title: stem(f), id: m?.id ?? "", group: m?.group ?? "", groupName: (m && names[m.group]?.name) || "",
        version: m?.version ?? "original", notLoopable: notLoopable.has(f),
      };
    });

  // The owner's group fixes (groups_overrides.csv), the same rows the phone replays.
  for (const line of ((await source.text(".saics/groups_overrides.csv")) ?? "").split(/\r?\n/)) {
    if (!line.trim() || line.startsWith("#")) continue;
    const cells = parseCsvLine(line);
    const action = cells[0].toLowerCase();
    const [file, value] = cells.slice(1).map((c) => c.replace(/\\/g, "/")); // both are files in these two
    if (action === "split") tracks = tracks.map((t) => (t.file === file ? { ...t, group: `split:${file}`, groupName: t.title } : t));
    if (action === "merge") {
      const target = tracks.find((t) => t.file === value);
      if (!target) continue;
      // A song the PC never saw has no group: it gets one of its own first (OverrideRows.kt does the same).
      const joined = { group: target.group || `split:${value}`, groupName: target.groupName || target.title };
      tracks = tracks.map((t) => (t.file === file || t.file === value ? { ...t, ...joined } : t));
    }
  }

  const cache = new Map<string, Promise<Bundle | null>>();
  return {
    tracks,
    graph,
    jukebox,
    source,
    bundle(t: Track) {
      if (!t.id) return Promise.resolve(null);
      if (!cache.has(t.id)) {
        const p = source.text(`.saics/tracks/${t.id}.json`).then((s) => (s ? parseBundle(s) : null));
        // Not there yet (a song the browser is still analysing): ask again next time.
        void p.then((b) => b ?? (cache.get(t.id) === p && cache.delete(t.id)), () => cache.delete(t.id));
        cache.set(t.id, p);
      }
      return cache.get(t.id)!;
    },
  };
}

/** One row per song: a track's group, or the track itself when it has none. */
export function groupTracks(tracks: Track[]): SongGroup[] {
  const map = new Map<string, SongGroup>();
  for (const t of tracks) {
    const id = t.group || t.file;
    const g = map.get(id) ?? { id, name: t.groupName || t.title, versions: [] };
    g.versions.push(t);
    map.set(id, g);
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
}
