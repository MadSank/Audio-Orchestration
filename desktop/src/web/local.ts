import { buildGraph, jukeboxIndex, makeWalkSong, type WalkSong } from "../analysis/portals";
import type { SongWalk } from "../analysis/pipeline";
import { parseBundle } from "../core/bundle";
import type { Source } from "../audio/source";
import { parseLrc } from "../core/lrc";
import { indicToLatin, LANG_OF_SCRIPT, scriptOf } from "./romanise";
import { songId, type SongEntry, type SongStore } from "./store";
import { toLrc } from "./gemini";

/** Hindi and Telugu lyrics in English letters by the PC's letter rules (null for other songs). */
function romanByRule(lrc: string): string | null {
  const lines = parseLrc(lrc);
  const lang = LANG_OF_SCRIPT[scriptOf(lines.map((l) => l.line).join("\n"))];
  if (lang !== "hi" && lang !== "te") return null;
  return toLrc(lines.map((l) => ({ t: l.t, text: /^[\x20-\x7e]*$/.test(l.line) ? l.line : indicToLatin(l.line, lang) })));
}

/** A source that can say how big a file is (to tell a song apart from an edited copy). */
export interface SizedSource extends Source {
  size(path: string): Promise<number>;
}

const toWalk = (e: SongEntry & { walk: SongWalk }): WalkSong =>
  makeWalkSong({
    id: e.id, file: e.file, group: "", bpm: e.walk.bpm, camelot: e.walk.camelot, meter: e.walk.meter, stable: e.walk.stable,
    barT: e.walk.barT, bars: e.walk.bars.map((r) => Float64Array.from(r)), chroma: e.walk.chroma.map((r) => Float64Array.from(r)),
    energy: Float64Array.from(e.walk.energy), sections: e.walk.sections,
  });

/**
 * A plain music folder (no `.saics` from the PC) seen as if it had one: the songs come from the
 * folder, and `.saics/…` is answered from what this browser analysed and found (the SongStore).
 * So the rest of the app reads it exactly like a folder the PC analysed.
 */
export class LocalSource implements Source {
  private files: { file: string; size: number; id: string }[] = [];
  private byFile = new Map<string, SongEntry>();
  private byId = new Map<string, SongEntry>();
  private derived: { key: string; graph: string; jukebox: string } | null = null;

  constructor(private base: SizedSource, private store: SongStore) {}

  get name(): string {
    return this.base.name;
  }

  /** Lists the folder and reads what's stored. Returns the songs with their ids. */
  async scan(): Promise<{ file: string; size: number; id: string }[]> {
    const list = await this.base.listAudio();
    this.files = await Promise.all(list.map(async (file) => {
      const size = await this.base.size(file);
      return { file, size, id: songId(file, size) };
    }));
    for (const e of await this.store.all()) this.remember(e);
    return this.files;
  }

  /** The songs found by the last scan. */
  songs(): readonly { file: string; size: number; id: string }[] {
    return this.files;
  }

  /** A song's analysis or online finds have changed (the store already has them). */
  remember(e: SongEntry): void {
    this.byFile.set(e.file, e);
    this.byId.set(e.id, e);
    if (e.walk) this.derived = null;
  }

  entryById(id: string): SongEntry | undefined {
    return this.current(id);
  }

  /** Keeps Gemini's romanised and English lyrics for a song. */
  async saveExtras(id: string, roman: string, en: string): Promise<void> {
    const e = this.current(id);
    if (!e) return;
    const next = { ...e, roman, en };
    await this.store.put(next);
    this.remember(next);
  }

  entry(file: string): SongEntry | undefined {
    return this.byFile.get(file);
  }

  /** The songs analysed so far and how many there are in all. */
  progress(): { done: number; total: number } {
    let done = 0;
    for (const f of this.files) {
      const e = this.byFile.get(f.file);
      if (e && e.size === f.size && (e.bundle || e.skipped)) done++;
    }
    return { done, total: this.files.length };
  }

  private current(id: string): SongEntry | undefined {
    const e = this.byId.get(id);
    return e && this.files.some((f) => f.id === id) ? e : undefined;
  }

  private portals(): { graph: string; jukebox: string } {
    const live = this.files.map((f) => this.byId.get(f.id)).filter((e): e is SongEntry & { walk: SongWalk } => !!e?.walk && !!e.bundle);
    const key = live.map((e) => e.id).join(",");
    if (this.derived?.key !== key) {
      const songs = live.map(toWalk);
      const bundles = live.map((e) => parseBundle(e.bundle!));
      this.derived = {
        key,
        graph: buildGraph(songs),
        jukebox: jukeboxIndex(songs, bundles.map((b) => b?.jumps ?? []), bundles.map((b) => b?.outroBar ?? null)),
      };
    }
    return this.derived;
  }

  async text(path: string): Promise<string | null> {
    if (!path.startsWith(".saics/")) return this.base.text(path);
    const p = path.slice(".saics/".length);
    if (p === "library.json") {
      return JSON.stringify({
        tracks: this.files.map((f) => ({ file: f.file, id: f.id, group: "", version: "original", class: "music" })),
        groups: {},
      });
    }
    if (p === "portals.json") return this.portals().graph;
    if (p === "jukebox.json") return this.portals().jukebox;
    if (p === "covers/index.json") {
      const out: Record<string, { file: string }> = {};
      for (const f of this.files) if (this.current(f.id)?.cover) out[f.id] = { file: `${f.id}.img` };
      return JSON.stringify(out);
    }
    let m = /^tracks\/([0-9a-f]+)\.json$/.exec(p);
    if (m) return this.current(m[1])?.bundle ?? null;
    m = /^lyrics\/([0-9a-f]+)(\.roman|\.en)?\.lrc$/.exec(p);
    if (m) {
      const e = this.current(m[1]);
      if (!m[2]) return e?.lyrics ?? null;
      if (m[2] === ".en") return e?.en ?? null;
      return e?.roman ?? (e?.lyrics ? romanByRule(e.lyrics) : null);
    }
    return null; // overrides and the rest: none in a plain folder
  }

  bytes(path: string): Promise<ArrayBuffer> {
    return this.base.bytes(path);
  }

  listAudio(): Promise<string[]> {
    return Promise.resolve(this.files.map((f) => f.file));
  }

  async url(path: string): Promise<string | null> {
    const m = /^\.saics\/covers\/([0-9a-f]+)\.img$/.exec(path);
    if (m) {
      const c = this.current(m[1])?.cover;
      return c ? URL.createObjectURL(c) : null;
    }
    return path.startsWith(".saics/") ? null : this.base.url(path);
  }
}
