import type { AnalyseResult } from "../analysis/pipeline";
import type { LocalSource } from "./local";
import type { SongEntry, SongStore } from "./store";

export interface QueueDeps {
  local: LocalSource;
  store: SongStore;
  /** One song's analysis (analysis/client.analyseFile in the app). */
  analyse(bytes: ArrayBuffer): Promise<AnalyseResult>;
  /** Cover and lyrics, or null to skip looking online. */
  online: ((file: string, durationS: number) => Promise<{ lyrics: string | null | undefined; cover: Blob | null | undefined }>) | null;
  /** A song is done (analysed or skipped). */
  onSong(e: SongEntry): void;
  /** The song to do next if it still needs doing (the one playing), else null. */
  first?(): string | null;
  stopped?(): boolean;
}

const lengthOf = (bundle: string): number => {
  try {
    const o = JSON.parse(bundle);
    return Number(o.duration_s ?? o.track?.duration_s) || 0; // this browser's bundles, or the PC's
  } catch {
    return 0;
  }
};

/**
 * Works through the folder in the background, one song at a time: analyses each song this browser
 * hasn't seen (or whose file changed), then looks up its cover and lyrics if allowed. Resumable:
 * everything is stored as it goes, so a reload carries on where it stopped.
 */
export async function runQueue(d: QueueDeps): Promise<void> {
  const scanned = new Map(d.local.songs().map((f) => [f.file, f]));
  const fresh = (f: string, e: SongEntry | undefined) =>
    !!e && (e.bundle !== undefined || e.skipped !== undefined) && e.size === scanned.get(f)?.size;
  const files = [...scanned.keys()];
  const todo = files.filter((f) => !fresh(f, d.local.entry(f)) || (d.online && needsOnline(d.local.entry(f))));
  const failed = new Set<string>();
  while (todo.length && !d.stopped?.()) {
    const want = d.first?.();
    const i = want && !failed.has(want) ? Math.max(0, todo.indexOf(want)) : 0; // a failed song waits its turn
    const file = todo.splice(i, 1)[0];
    const meta = scanned.get(file);
    if (!meta) continue;
    let e = d.local.entry(file);
    if (!fresh(file, e)) {
      // Counted before the work, so a song that takes the page down is given up on after two tries.
      const tries = (e?.size === meta.size ? (e.tries ?? 0) : 0) + 1;
      e = { file, size: meta.size, id: meta.id, tries };
      if (tries > 2) {
        e.skipped = "couldn't analyse";
        await d.store.put(e);
        d.local.remember(e);
        d.onSong(e);
        continue;
      }
      await d.store.put(e);
      try {
        const r = await d.analyse(await d.local.bytes(file));
        if (r.ok) Object.assign(e, { bundle: r.bundle, walk: r.walk });
        else e.skipped = r.skipped;
      } catch {
        // Often passing (the worker restarting, the file busy): try once more at the end.
        if (!failed.has(file)) {
          failed.add(file);
          todo.push(file);
          continue;
        }
        continue; // left for the next visit; its tries count gives up on it at the third
      }
    }
    if (d.online && e && needsOnline(e) && e.bundle) {
      // A lookup that throws (an odd reply) counts as failed: the song is still stored, and tried again next visit.
      const found = await d.online(file, lengthOf(e.bundle)).catch(() => ({ lyrics: undefined, cover: undefined }));
      // A failed lookup (undefined) keeps what was known and is tried again on a later visit.
      e = { ...e, lyrics: found.lyrics === undefined ? e.lyrics : found.lyrics, cover: found.cover === undefined ? e.cover : found.cover };
    }
    await d.store.put(e!);
    d.local.remember(e!);
    d.onSong(e!);
  }
}

const needsOnline = (e: SongEntry | undefined) => !!e?.bundle && (e.lyrics === undefined || e.cover === undefined);
