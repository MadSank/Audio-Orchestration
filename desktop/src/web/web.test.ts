/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { loadLibrary } from "../audio/library";
import { parseBundle } from "../core/bundle";
import { parseGraph } from "../core/mixWalk";
import type { AnalyseResult, SongWalk } from "../analysis/pipeline";
import { LocalSource, type SizedSource } from "./local";
import { lookLyrics, pickLyrics, queryFor, type Fetch } from "./online";
import { NotReady } from "../analysis/limits";
import { runQueue } from "./queue";
import { MemoryStore, songId, type SongEntry } from "./store";

/** A plain folder in memory: audio files only, no .saics. */
function folder(files: Record<string, number>): SizedSource & { reads: string[] } {
  const reads: string[] = [];
  return {
    name: "Music",
    reads,
    text: async () => null,
    bytes: async (p) => {
      reads.push(p);
      return new ArrayBuffer(files[p]);
    },
    size: async (p) => files[p],
    listAudio: async () => Object.keys(files),
    url: async () => null,
  };
}

const BUNDLE = (bars: number) =>
  JSON.stringify({
    schema: "saics.analysis/9", source: "web", duration_s: 200, beats: Array.from({ length: bars * 4 + 1 }, (_, i) => i * 0.5),
    downbeats: Array.from({ length: bars + 1 }, (_, i) => i * 4), sections: [{ start_bar: 0, end_bar: bars, group: 0 }],
    jumps: [{ from_bar: 20, to_bar: 4, score: 0.9, kind: "repeat", label: "A:5" }], outro_bar: null, loopable: true,
    loudness: { gain_db: -2 }, tempo: { bpm: 120 }, key: { camelot: "8B" },
  });

/** The two synthetic songs of the portals golden test (7 portals between them). */
const golden = JSON.parse(readFileSync(resolve(__dirname, "../../../engine/tests/golden/portals_web.json"), "utf-8"));
function walk(size: number): SongWalk {
  const d = size === 10 ? golden.a : golden.b;
  return { bpm: 120, camelot: "8B", meter: 4, stable: true, barT: d.bar_t, bars: d.feats, chroma: d.chroma, energy: d.energy, sections: d.sections };
}

describe("a plain folder analysed in the browser", () => {
  it("lists every song with a stable id and plays them plainly before any analysis", async () => {
    const local = new LocalSource(folder({ "a.mp3": 10, "sub/b.mp3": 20 }), new MemoryStore());
    await local.scan();
    const lib = await loadLibrary(local);
    expect(lib.tracks.map((t) => t.file).sort()).toEqual(["a.mp3", "sub/b.mp3"]);
    expect(lib.tracks.find((t) => t.file === "a.mp3")!.id).toBe(songId("a.mp3", 10));
    expect(await lib.bundle(lib.tracks[0])).toBeNull();
    expect(local.progress()).toEqual({ done: 0, total: 2 });
  });

  it("works for this visit when the browser won't store anything (full, or a private window)", async () => {
    const no = async () => { throw new DOMException("full", "QuotaExceededError"); };
    const store = { all: no, get: no, put: no } as unknown as MemoryStore;
    const local = new LocalSource(folder({ "a.mp3": 10, "b.mp3": 20 }), store);
    await local.scan();
    await runQueue({
      local, store, online: null, onSong: () => {},
      analyse: async (bytes): Promise<AnalyseResult> => ({ ok: true, bundle: BUNDLE(96), bpm: 120, jumps: 1, walk: walk(bytes.byteLength) }),
    });
    expect(local.progress()).toEqual({ done: 2, total: 2 });
  });

  it("answers .saics/ from the store once a song is analysed, and builds portals and the Jukebox index", async () => {
    const store = new MemoryStore();
    const local = new LocalSource(folder({ "a.mp3": 10, "b.mp3": 20 }), store);
    await local.scan();
    const done: string[] = [];
    await runQueue({
      local, store, online: null, onSong: (e) => done.push(e.file),
      analyse: async (bytes): Promise<AnalyseResult> => ({ ok: true, bundle: BUNDLE(96), bpm: 120, jumps: 1, walk: walk(bytes.byteLength) }),
    });
    expect(done.sort()).toEqual(["a.mp3", "b.mp3"]);
    expect(local.progress()).toEqual({ done: 2, total: 2 });
    const id = songId("a.mp3", 10);
    expect(parseBundle((await local.text(`.saics/tracks/${id}.json`))!)?.bpm).toBe(120);
    const graph = parseGraph((await local.text(".saics/portals.json"))!);
    expect(graph?.size).toBe(2);
    expect([...graph!.values()].some((t) => t.portals.length > 0)).toBe(true);
    const jb = JSON.parse((await local.text(".saics/jukebox.json"))!);
    expect(jb.tracks[id].final_from).toBe(21); // after the last jump back
  });

  it("carries on where it stopped and analyses a changed file again", async () => {
    const store = new MemoryStore();
    const files = { "a.mp3": 10, "b.mp3": 20 };
    const run = async () => {
      const src = folder(files);
      const local = new LocalSource(src, store);
      await local.scan();
      await runQueue({ local, store, online: null, onSong: () => {}, analyse: async () => ({ ok: false, skipped: "length 5 s" }) });
      return src.reads;
    };
    expect((await run()).sort()).toEqual(["a.mp3", "b.mp3"]);
    expect(await run()).toEqual([]);
    files["b.mp3"] = 21;
    expect(await run()).toEqual(["b.mp3"]);
  });

  it("reads the songs of an earlier version again, for where they are sung, and keeps the rest of them", async () => {
    const store = new MemoryStore();
    const old = (file: string, size: number) => ({ file, size, id: songId(file, size), bundle: BUNDLE(96), walk: walk(size), lyrics: "[00:01.00]la", en: "la" });
    await store.put(old("a.mp3", 10));
    await store.put(old("b.mp3", 20));
    const run = async (fails = false) => {
      const src = folder({ "a.mp3": 10, "b.mp3": 20 });
      const local = new LocalSource(src, store);
      await local.scan();
      await runQueue({
        local, store, online: null, onSong: () => {},
        analyse: async (bytes): Promise<AnalyseResult> => {
          if (fails) throw new Error("no");
          return { ok: true, bundle: BUNDLE(96), bpm: 120, jumps: 1, walk: { ...walk(bytes.byteLength), sung: [0, 0.5] } };
        },
      });
      return { reads: src.reads, local };
    };
    const failed = await run(true);
    expect(failed.local.entry("a.mp3")).toMatchObject({ lyrics: "[00:01.00]la", bundle: BUNDLE(96) }); // still plays
    const { reads, local } = await run();
    expect(reads.sort()).toEqual(["a.mp3", "b.mp3"]);
    expect(local.entry("a.mp3")).toMatchObject({ lyrics: "[00:01.00]la", en: "la", walk: { sung: [0, 0.5] } });
    expect((await run()).reads).toEqual([]);
  });

  it("stops at the first song read again when the models can't be had, without calling the folder unread", async () => {
    const store = new MemoryStore();
    for (const [file, size] of [["a.mp3", 1], ["b.mp3", 2]] as const) await store.put({ file, size, id: songId(file, size), bundle: BUNDLE(96), walk: walk(size), lyrics: null });
    const local = new LocalSource(folder({ "a.mp3": 1, "b.mp3": 2 }), store);
    await local.scan();
    let asked = 0;
    const ready = await runQueue({ local, store, online: null, onSong: () => {}, analyse: () => (asked++, Promise.reject(new NotReady("offline"))) });
    expect(asked).toBe(1);
    expect(ready).toBe(true); // every song plays as it is
    expect(local.entry("a.mp3")?.bundle).toBeTruthy();
  });

  it("tries a song again once when its analysis fails, before giving up on it", async () => {
    const store = new MemoryStore();
    const local = new LocalSource(folder({ "a.mp3": 1, "b.mp3": 2 }), store);
    await local.scan();
    const tries: Record<string, number> = {};
    await runQueue({
      local, store, online: null, onSong: () => {},
      analyse: async (bytes) => {
        const f = bytes.byteLength === 1 ? "a" : "b";
        tries[f] = (tries[f] ?? 0) + 1;
        if (f === "b" || tries[f] === 1) throw new Error("worker busy");
        return { ok: true, bundle: BUNDLE(96), bpm: 120, jumps: 1, walk: null };
      },
    });
    expect(tries).toEqual({ a: 2, b: 2 });
    expect(local.entry("a.mp3")?.bundle).toBeTruthy();
    // A bad visit (a busy worker, a file being copied) isn't the song's fault: the next visit tries again.
    expect(local.entry("b.mp3")?.skipped).toBeUndefined();
  });

  it("never holds it against the songs when the listening model can't be downloaded", async () => {
    const store = new MemoryStore();
    const visit = async (analyse: () => Promise<AnalyseResult>) => {
      const local = new LocalSource(folder({ "a.mp3": 1, "b.mp3": 2 }), store);
      await local.scan();
      return { local, ready: await runQueue({ local, store, online: null, onSong: () => {}, analyse }) };
    };
    let asked = 0;
    for (let i = 0; i < 4; i++) expect((await visit(() => (asked++, Promise.reject(new NotReady("offline"))))).ready).toBe(false);
    expect(asked).toBe(4); // one song each visit: the others would only fail the same way
    const { local, ready } = await visit(async () => ({ ok: true, bundle: BUNDLE(96), bpm: 120, jumps: 1, walk: null }));
    expect(ready).toBe(true);
    expect(local.entry("a.mp3")?.bundle).toBeTruthy();
    expect(local.entry("b.mp3")?.bundle).toBeTruthy();
  });

  it("reads the songs again that were given up on while the published site couldn't listen (December 2026)", async () => {
    const store = new MemoryStore();
    await store.put({ file: "a.mp3", size: 1, id: songId("a.mp3", 1), tries: 3, skipped: "couldn't analyse" } as SongEntry);
    await store.put({ file: "b.mp3", size: 2, id: songId("b.mp3", 2), tries: 2 } as SongEntry);
    const local = new LocalSource(folder({ "a.mp3": 1, "b.mp3": 2 }), store);
    await local.scan();
    expect(local.progress()).toEqual({ done: 0, total: 2 });
    await runQueue({ local, store, online: null, onSong: () => {}, analyse: async () => ({ ok: true, bundle: BUNDLE(96), bpm: 120, jumps: 1, walk: null }) });
    expect(local.entry("a.mp3")?.bundle).toBeTruthy();
    expect(local.entry("a.mp3")?.skipped).toBeUndefined();
    expect(local.entry("b.mp3")?.bundle).toBeTruthy();
  });

  it("puts a failed song at the back even when it's the one playing", async () => {
    const store = new MemoryStore();
    const src = folder({ "a.mp3": 1, "b.mp3": 2 });
    const local = new LocalSource(src, store);
    await local.scan();
    let n = 0;
    await runQueue({
      local, store, online: null, onSong: () => {}, first: () => "a.mp3",
      analyse: async () => (n++ === 0 ? Promise.reject(new Error("busy")) : { ok: false, skipped: "x" }),
    });
    expect(src.reads).toEqual(["a.mp3", "b.mp3", "a.mp3"]);
  });

  it("carries on with the other songs when a lookup throws", async () => {
    const store = new MemoryStore();
    const local = new LocalSource(folder({ "a.mp3": 1, "b.mp3": 2 }), store);
    await local.scan();
    const done: string[] = [];
    await runQueue({
      local, store, onSong: (e) => done.push(e.file),
      analyse: async () => ({ ok: true, bundle: BUNDLE(48), bpm: 120, jumps: 1, walk: null }),
      online: async () => {
        throw new TypeError("odd reply");
      },
    });
    expect(done.sort()).toEqual(["a.mp3", "b.mp3"]);
    expect(local.entry("a.mp3")?.lyrics).toBeUndefined(); // tried again next visit
  });

  it("gives up on a song that fails on three visits", async () => {
    const store = new MemoryStore();
    let calls = 0;
    const visit = async () => {
      const local = new LocalSource(folder({ "b.mp3": 2 }), store);
      await local.scan();
      await runQueue({ local, store, online: null, onSong: () => {}, analyse: async () => (calls++, Promise.reject(new Error("bad file"))) });
      return local;
    };
    await visit();
    await visit();
    const third = await visit();
    expect(calls).toBe(4); // two tries on each of the first two visits, none on the third
    expect(third.entry("b.mp3")?.skipped).toBe("stopped twice while being read");
  });

  it("gives up on a song that brought the page down twice, instead of crashing on every visit", async () => {
    const store = new MemoryStore();
    const files = { "huge.mp3": 9 };
    let calls = 0;
    const visit = async () => {
      const local = new LocalSource(folder(files), store);
      await local.scan();
      // The tab dies while this song is analysed: the promise never settles.
      void runQueue({ local, store, online: null, onSong: () => {}, analyse: () => (calls++, new Promise<AnalyseResult>(() => {})) });
      await new Promise((r) => setTimeout(r, 10));
      return local;
    };
    await visit();
    await visit();
    const third = new LocalSource(folder(files), store);
    await third.scan();
    await runQueue({ local: third, store, online: null, onSong: () => {}, analyse: () => (calls++, new Promise<AnalyseResult>(() => {})) });
    expect(calls).toBe(2);
    expect(third.entry("huge.mp3")?.skipped).toBe("stopped twice while being read");
  });

  it("does the song that's playing first", async () => {
    const store = new MemoryStore();
    const src = folder({ "a.mp3": 1, "b.mp3": 2, "c.mp3": 3 });
    const local = new LocalSource(src, store);
    await local.scan();
    await runQueue({ local, store, online: null, onSong: () => {}, first: () => "c.mp3", analyse: async () => ({ ok: false, skipped: "x" }) });
    expect(src.reads[0]).toBe("c.mp3");
  });

  it("looks a song up again on the next visit when the lookup failed", async () => {
    const store = new MemoryStore();
    const local = new LocalSource(folder({ "Artist - Song.mp3": 5 }), store);
    await local.scan();
    const analyse = async (): Promise<AnalyseResult> => ({ ok: true, bundle: BUNDLE(48), bpm: 120, jumps: 1, walk: null });
    let asked = 0;
    await runQueue({ local, store, onSong: () => {}, analyse, online: async () => (asked++, undefined) });
    const again = new LocalSource(folder({ "Artist - Song.mp3": 5 }), store);
    await again.scan();
    await runQueue({ local: again, store, onSong: () => {}, analyse, online: async () => (asked++, "[00:01.00]la") });
    expect(asked).toBe(2);
    const e = again.entry("Artist - Song.mp3")!;
    expect(e.lyrics).toBe("[00:01.00]la");
  });

  it("serves found lyrics under .saics/", async () => {
    const store = new MemoryStore();
    const local = new LocalSource(folder({ "Artist - Song.mp3": 5 }), store);
    const asked: [string, number][] = [];
    await local.scan();
    await runQueue({
      local, store, onSong: () => {},
      analyse: async () => ({ ok: true, bundle: BUNDLE(48), bpm: 120, jumps: 1, walk: null }),
      online: async (file, s) => {
        asked.push([file, s]);
        return "[00:01.00]la";
      },
    });
    expect(asked).toEqual([["Artist - Song.mp3", 200]]); // the song's length, for matching
    const id = songId("Artist - Song.mp3", 5);
    expect(await local.text(`.saics/lyrics/${id}.lrc`)).toBe("[00:01.00]la");
  });
});

describe("lyrics online", () => {
  it("guesses the title and artist from the file name", () => {
    expect(queryFor("Music/Artist Name - Song Title (Official Video).mp3")).toEqual(["Song Title", "Artist Name"]);
    expect(queryFor("03 - Night Drive [HQ] feat. Someone.flac")).toEqual(["Night Drive", null]);
    expect(queryFor("Song Title (slowed + reverb).mp3")).toEqual(["Song Title", null]);
    expect(queryFor("KAZENE「月を追いかける」.mp3")).toEqual(["月を追いかける", "KAZENE"]);
  });

  it("takes lyrics only when the title, artist and length surely match", () => {
    const rec = { trackName: "Song Title", artistName: "Artist Name", duration: 200, syncedLyrics: "[00:01.00]a", id: 2 };
    expect(pickLyrics([rec], "Song Title", "Artist Name", 201)).toBe(rec);
    expect(pickLyrics([rec], "Song Title", "Artist Name", 205)).toBeNull(); // length off
    expect(pickLyrics([rec], "Other Song", "Artist Name", 200)).toBeNull();
    expect(pickLyrics([{ ...rec, syncedLyrics: null }], "Song Title", "Artist Name", 200)).toBeNull();
    expect(pickLyrics([rec, { ...rec, id: 3, syncedLyrics: "[00:01.00]b" }], "Song Title", "Artist Name", 200)).toBeNull(); // two lyrics
  });

  it("sends only the title and artist, and only to LRCLIB", async () => {
    const urls: string[] = [];
    const get: Fetch = async (url) => {
      urls.push(url);
      return { ok: false, status: 404, json: async () => null };
    };
    expect(await lookLyrics("private/folder/Artist - Song.mp3", 200, get)).toBeUndefined();
    expect(urls).toEqual(["https://lrclib.net/api/search?track_name=Song&artist_name=Artist"]);
  });

  it("survives malformed replies (treated as no match)", async () => {
    const reply = (body: unknown): Fetch => async () => ({ ok: true, status: 200, json: async () => body });
    expect(await lookLyrics("Artist - Song.mp3", 200, reply([null, { trackName: 7, artistName: {}, duration: "x", syncedLyrics: 5 }]))).toBeNull();
    expect(await lookLyrics("Artist - Song.mp3", 200, reply({ results: [] }))).toBeNull();
  });

  it("keeps a failed lookup apart from 'nothing found', so it is tried again later", async () => {
    const offline: Fetch = async () => {
      throw new TypeError("Failed to fetch");
    };
    expect(await lookLyrics("Artist - Song.mp3", 200, offline)).toBeUndefined();
    expect(await lookLyrics("Artist - Song.mp3", 200, async () => ({ ok: true, status: 200, json: async () => [] }))).toBeNull();
  });
});
