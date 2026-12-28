import type { SongWalk } from "../analysis/pipeline";

/**
 * What this browser has worked out about one song in a folder that has no `.saics` from the PC:
 * its analysis, and the lyrics found online. Kept in the browser's own storage
 * (IndexedDB), never in the music folder and never sent anywhere.
 */
export interface SongEntry {
  file: string; // relative to the picked folder
  size: number; // bytes: a different size means a different file, analysed again
  id: string;
  bundle?: string; // saics.analysis/9 JSON
  walk?: SongWalk | null;
  skipped?: string; // why it wasn't analysed (too short, couldn't decode)
  starts?: number; // analyses started for this file (a crash leaves it counted)
  lyrics?: string | null; // synced LRC; null: looked, found nothing
  roman?: string; // the lyrics in English letters, from Gemini with the visitor's key
  en?: string; // their meaning in English, from Gemini with the visitor's key
}

/**
 * Until 28 December 2026 the published site's worker never started, and songs were blamed for it
 * ("tries", then "couldn't analyse"). Those marks don't count: the songs are read again.
 */
export function unblamed(e: SongEntry & { tries?: number }): SongEntry {
  const { tries: _, ...rest } = e;
  if (rest.skipped === "couldn't analyse") delete rest.skipped;
  return rest;
}

export interface SongStore {
  all(): Promise<SongEntry[]>;
  get(file: string): Promise<SongEntry | undefined>;
  put(e: SongEntry): Promise<void>;
}

/** FNV-1a, twice with different seeds: a stable 16-hex id for a file (path and size). */
export function songId(file: string, size: number): string {
  const h = (seed: number) => {
    let x = seed >>> 0;
    const s = `${file}|${size}`;
    for (let i = 0; i < s.length; i++) {
      x ^= s.charCodeAt(i);
      x = Math.imul(x, 0x01000193) >>> 0;
    }
    return x.toString(16).padStart(8, "0");
  };
  return h(0x811c9dc5) + h(0x050c5d1f);
}

export class MemoryStore implements SongStore {
  private m = new Map<string, SongEntry>();
  async all() {
    return [...this.m.values()];
  }
  async get(file: string) {
    return this.m.get(file);
  }
  async put(e: SongEntry) {
    this.m.set(e.file, e);
  }
}

/** One IndexedDB store per picked folder (by name), so two folders don't mix. */
export class IdbStore implements SongStore {
  private db: Promise<IDBDatabase>;
  constructor(folder: string) {
    this.db = new Promise((resolve, reject) => {
      const r = indexedDB.open(`saics-web:${folder}`, 1);
      r.onupgradeneeded = () => r.result.createObjectStore("songs", { keyPath: "file" });
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  private async req<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const d = await this.db;
    return new Promise((resolve, reject) => {
      const r = f(d.transaction("songs", mode).objectStore("songs"));
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    });
  }
  all() {
    return this.req<SongEntry[]>("readonly", (s) => s.getAll());
  }
  get(file: string) {
    return this.req<SongEntry | undefined>("readonly", (s) => s.get(file));
  }
  async put(e: SongEntry) {
    await this.req("readwrite", (s) => s.put(e));
  }
}
