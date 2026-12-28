/**
 * Where the music comes from. The installed app reads a folder the owner picks (the browser's File
 * System Access API, read-only: the songs are never changed). In development the dev server can
 * also serve a folder over HTTP (vite.config.ts), so the app can be tried without the picker.
 */
export interface Source {
  name: string;
  /** A text file relative to the music folder, or null when it isn't there. */
  text(path: string): Promise<string | null>;
  bytes(path: string): Promise<ArrayBuffer>;
  /** Every audio file in the folder (skipping .saics and _set_aside), relative paths. */
  listAudio(): Promise<string[]>;
  /** A file as a URL an <img> can show, or null when it isn't there. The caller revokes it
   *  (URL.revokeObjectURL; harmless for the dev server's plain URLs). */
  url(path: string): Promise<string | null>;
}

/** A name with one dot in front is hidden (".trashed-…", "._" twins, .saics); "...Baby One More Time" is a song. */
const hidden = (name: string) => /^\.(?!\.)/.test(name);
const AUDIO = /\.(mp3|m4a|flac|wav|ogg|opus|aac|mpeg)$/i;

export class FolderSource implements Source {
  constructor(private root: FileSystemDirectoryHandle) {}

  get name(): string {
    return this.root.name;
  }

  private async file(path: string): Promise<File | null> {
    const parts = path.split("/").filter(Boolean);
    let dir = this.root;
    try {
      for (const p of parts.slice(0, -1)) dir = await dir.getDirectoryHandle(p);
      return await (await dir.getFileHandle(parts[parts.length - 1])).getFile();
    } catch {
      return null;
    }
  }

  async text(path: string): Promise<string | null> {
    const f = await this.file(path);
    return f ? f.text() : null;
  }

  async bytes(path: string): Promise<ArrayBuffer> {
    const f = await this.file(path);
    if (!f) throw new Error(`not found: ${path}`);
    return f.arrayBuffer();
  }

  async size(path: string): Promise<number> {
    return (await this.file(path))?.size ?? 0;
  }

  async url(path: string): Promise<string | null> {
    const f = await this.file(path);
    return f ? URL.createObjectURL(f) : null;
  }

  async listAudio(): Promise<string[]> {
    const out: string[] = [];
    const walk = async (dir: FileSystemDirectoryHandle, prefix: string) => {
      for await (const [name, h] of dir as unknown as AsyncIterable<[string, FileSystemHandle]>) {
        if (hidden(name) || name === "_set_aside") continue;
        if (h.kind !== "directory") {
          if (AUDIO.test(name)) out.push(prefix + name);
          continue;
        }
        // A folder no program may open (a drive's System Volume Information) is skipped, not fatal.
        await walk(h as FileSystemDirectoryHandle, `${prefix}${name}/`).catch(() => undefined);
      }
    };
    try {
      await walk(this.root, "");
    } catch {
      throw new Error(`The folder "${this.root.name}" can't be read any more: it may have been moved, deleted or unplugged. Choose it again.`);
    }
    return out;
  }
}

/**
 * The files of a folder picked with <input webkitdirectory>, for browsers without the folder
 * picker (Firefox, Safari). The browser can't remember it, so it is picked again on each visit;
 * what was analysed stays in the browser's storage.
 */
export class FilesSource implements Source {
  private byPath = new Map<string, File>();
  private meta = new Map<string, File>();
  readonly name: string;

  constructor(files: Iterable<File>) {
    let root = "";
    for (const f of files) {
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      const parts = rel.split("/");
      if (parts.length > 1) root ||= parts[0];
      const path = parts.length > 1 ? parts.slice(1).join("/") : rel;
      if (path.startsWith(".saics/")) this.meta.set(path, f); // a folder the PC analysed
      else if (!path.split("/").some((p) => hidden(p) || p === "_set_aside")) this.byPath.set(path, f);
    }
    this.name = root || "music";
  }

  async text(path: string): Promise<string | null> {
    return (await this.meta.get(path)?.text()) ?? null;
  }

  async bytes(path: string): Promise<ArrayBuffer> {
    const f = this.byPath.get(path);
    if (!f) throw new Error(`not found: ${path}`);
    return f.arrayBuffer();
  }

  async size(path: string): Promise<number> {
    return this.byPath.get(path)?.size ?? 0;
  }

  async url(path: string): Promise<string | null> {
    const f = this.byPath.get(path) ?? this.meta.get(path);
    return f ? URL.createObjectURL(f) : null;
  }

  async listAudio(): Promise<string[]> {
    return [...this.byPath.keys()].filter((p) => AUDIO.test(p));
  }
}

export class DevSource implements Source {
  name = "dev server";
  /** `plain`: act like a folder with no .saics from the PC (to try the browser's own analysis). */
  constructor(private plain = false) {
    if (plain) this.name = "dev server (plain)";
  }

  async size(path: string): Promise<number> {
    const r = await fetch(this.href(path) + "?size");
    return r.ok ? Number(await r.text()) : 0;
  }

  private href(path: string): string {
    return "/__music/" + path.split("/").map(encodeURIComponent).join("/");
  }

  async url(path: string): Promise<string | null> {
    const r = await fetch(this.href(path)).catch(() => null); // the dev server answers GET only
    return r?.ok ? this.href(path) : null;
  }

  async text(path: string): Promise<string | null> {
    if (this.plain && path.startsWith(".saics/")) return null;
    const r = await fetch(this.href(path));
    return r.ok ? r.text() : null;
  }

  async bytes(path: string): Promise<ArrayBuffer> {
    const r = await fetch(this.href(path));
    if (!r.ok) throw new Error(`not found: ${path}`);
    return r.arrayBuffer();
  }

  async listAudio(): Promise<string[]> {
    const r = await fetch("/__music/");
    return r.ok ? (await r.text()).split("\n").filter(Boolean) : [];
  }
}

// ── remembering the picked folder (IndexedDB holds the handle; the browser asks again for access) ──

const DB = "saics";
const STORE = "handles";

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

export async function rememberFolder(h: FileSystemDirectoryHandle): Promise<void> {
  const d = await db();
  await new Promise<void>((resolve, reject) => {
    const tx = d.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(h, "music");
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function rememberedFolder(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const d = await db();
    return await new Promise((resolve) => {
      const r = d.transaction(STORE).objectStore(STORE).get("music");
      r.onsuccess = () => resolve((r.result as FileSystemDirectoryHandle) ?? null);
      r.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

type Permissioned = FileSystemDirectoryHandle & {
  queryPermission(o: { mode: string }): Promise<PermissionState>;
  requestPermission(o: { mode: string }): Promise<PermissionState>;
};

/** True when the remembered folder can be read; asks the owner if needed (needs a click). */
export async function canRead(h: FileSystemDirectoryHandle, ask: boolean): Promise<boolean> {
  const p = h as Permissioned;
  if ((await p.queryPermission({ mode: "read" })) === "granted") return true;
  return ask && (await p.requestPermission({ mode: "read" })) === "granted";
}

export async function pickFolder(): Promise<FileSystemDirectoryHandle | null> {
  const w = window as unknown as { showDirectoryPicker?: (o: object) => Promise<FileSystemDirectoryHandle> };
  if (!w.showDirectoryPicker) return null;
  try {
    return await w.showDirectoryPicker({ id: "saics-music", mode: "read" });
  } catch {
    return null; // cancelled
  }
}
