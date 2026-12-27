import { describe, expect, it } from "vitest";
import { FilesSource, FolderSource } from "./source";

// Just enough of FileSystemDirectoryHandle for listAudio: a folder whose listing can fail.
type Tree = { [name: string]: Tree | "file" | "locked" };
function dir(name: string, tree: Tree | "locked"): FileSystemDirectoryHandle {
  return {
    kind: "directory",
    name,
    async *[Symbol.asyncIterator]() {
      if (tree === "locked") throw new DOMException("The request is not allowed.", "NotAllowedError");
      for (const [n, v] of Object.entries(tree)) {
        yield [n, v === "file" ? { kind: "file", name: n } : dir(n, v)];
      }
    },
  } as unknown as FileSystemDirectoryHandle;
}

describe("FolderSource.listAudio", () => {
  it("skips a sub-folder it can't read and lists the rest", async () => {
    // A USB stick's root: Windows keeps folders there that no program may open.
    const root = dir("E:", { "System Volume Information": "locked", Music: { "a.mp3": "file", "b.flac": "file" }, "c.mp3": "file" });
    expect((await new FolderSource(root).listAudio()).sort()).toEqual(["Music/a.mp3", "Music/b.flac", "c.mp3"]);
  });

  it("says plainly when the folder itself can't be read (moved, deleted, unplugged)", async () => {
    await expect(new FolderSource(dir("Music", "locked")).listAudio()).rejects.toThrow(/can't be read/);
  });

  it("leaves out .saics, _set_aside and hidden folders, and files that aren't audio", async () => {
    const root = dir("Music", { ".saics": { "x.mp3": "file" }, _set_aside: { "y.mp3": "file" }, "notes.txt": "file", "d.MP3": "file" });
    expect(await new FolderSource(root).listAudio()).toEqual(["d.MP3"]);
  });

  it("leaves out deleted songs (.trashed-…) but keeps a title that starts with dots", async () => {
    const root = dir("Music", { ".trashed-1767225600-a.mp3": "file", "._b.mp3": "file", "...Baby.mp3": "file" });
    expect(await new FolderSource(root).listAudio()).toEqual(["...Baby.mp3"]);
  });
});

describe("FilesSource", () => {
  const file = (rel: string) => Object.assign(new File(["x"], rel.split("/").pop()!), { webkitRelativePath: rel });

  it("drops the picked folder's own name from paths, and keeps .saics apart", async () => {
    const s = new FilesSource([file("Music/a.mp3"), file("Music/sub/b.ogg"), file("Music/.saics/library.json"), file("Music/_set_aside/c.mp3")]);
    expect(s.name).toBe("Music");
    expect((await s.listAudio()).sort()).toEqual(["a.mp3", "sub/b.ogg"]);
    expect(await s.text(".saics/library.json")).toBe("x");
  });
});
