import type { AnalyseResult } from "../analysis/pipeline";
import { NotReady } from "../analysis/limits";
import type { LocalSource } from "./local";
import type { SongEntry, SongStore } from "./store";

export interface QueueDeps {
  local: LocalSource;
  store: SongStore;
  /** One song's analysis (analysis/client.analyseFile in the app). */
  analyse(bytes: ArrayBuffer): Promise<AnalyseResult>;
  /** Its lyrics (online.lookLyrics), or null to skip looking online. */
  online: ((file: string, durationS: number) => Promise<string | null | undefined>) | null;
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
 * hasn't seen (or whose file changed), then looks up its lyrics if allowed. Resumable:
 * everything is stored as it goes, so a reload carries on where it stopped. False when the listening
 * model could not be had (offline before its first download): it stops, and no song is blamed.
 */
export async function runQueue(d: QueueDeps): Promise<boolean> {
  const scanned = new Map(d.local.songs().map((f) => [f.file, f]));
  const fresh = (f: string, e: SongEntry | undefined) =>
    !!e && (e.bundle !== undefined || e.skipped !== undefined) && e.size === scanned.get(f)?.size;
  // Storage full or blocked: the song still counts for this visit (LocalSource has it), only not for the next.
  const keep = (e: SongEntry) => d.store.put(e).catch(() => undefined);
  const files = [...scanned.keys()];
  const todo = files.filter((f) => !fresh(f, d.local.entry(f)) || (d.online && needsOnline(d.local.entry(f))));
  const old = files.filter((f) => fresh(f, d.local.entry(f)) && unheard(d.local.entry(f)));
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
      const starts = (e?.size === meta.size ? (e.starts ?? 0) : 0) + 1;
      e = { file, size: meta.size, id: meta.id, starts };
      if (starts > 2) {
        e.skipped = "stopped twice while being read";
        await keep(e);
        d.local.remember(e);
        d.onSong(e);
        continue;
      }
      await keep(e);
      try {
        const r = await d.analyse(await d.local.bytes(file));
        if (r.ok) Object.assign(e, { bundle: r.bundle, walk: r.walk });
        else e.skipped = r.skipped;
      } catch (err) {
        if (err instanceof NotReady) {
          await keep({ ...e, starts: starts - 1 });
          return false;
        }
        // Often passing (the worker restarting, the file busy): try once more at the end.
        if (!failed.has(file)) {
          failed.add(file);
          todo.push(file);
          continue;
        }
        continue; // left for the next visit; its starts count gives up on it at the third
      }
    }
    if (d.online && e && needsOnline(e) && e.bundle) {
      // A lookup that throws (an odd reply) counts as failed: the song is still stored, and tried again next visit.
      const found = await d.online(file, lengthOf(e.bundle)).catch(() => undefined);
      // A failed lookup (undefined) is tried again on a later visit.
      if (found !== undefined) e = { ...e, lyrics: found };
    }
    await keep(e!);
    d.local.remember(e!);
    d.onSong(e!);
  }
  // Songs read before the browser could hear singing: read once more, last. They play as they are until then.
  for (const file of old) {
    if (d.stopped?.()) return true;
    const r = await d.local.bytes(file).then(d.analyse).catch((err) => err instanceof NotReady ? "no model" as const : null);
    if (r === "no model") return true; // the others would fail the same way; the next visit tries again
    const e = d.local.entry(file);
    if (!r?.ok || !e || d.stopped?.()) continue;
    const next = { ...e, bundle: r.bundle, walk: r.walk };
    await keep(next);
    d.local.remember(next);
    d.onSong(next);
  }
  return true;
}

const unheard = (e: SongEntry | undefined) => !!e?.bundle && !!e.walk && !e.walk.sung;

const needsOnline = (e: SongEntry | undefined) => !!e?.bundle && e.lyrics === undefined;
