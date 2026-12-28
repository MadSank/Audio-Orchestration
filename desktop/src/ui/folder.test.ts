import { expect, it } from "vitest";
import { changeFolder } from "./folder";

const bench = (over: Partial<Parameters<typeof changeFolder>[0]> = {}) => {
  const did: string[] = [];
  const handle = { name: "New" } as FileSystemDirectoryHandle;
  return { did, go: () => changeFolder({ canPick: true, pick: async () => handle, remember: async (h) => void did.push(`remember ${h.name}`), reload: () => void did.push("reload"), ...over }) };
};

it("remembers the new folder, then starts afresh with it", async () => {
  const b = bench();
  expect(await b.go()).toBeNull();
  expect(b.did).toEqual(["remember New", "reload"]);
});
it("cancelled: the music goes on", async () => {
  const b = bench({ pick: async () => null });
  expect(await b.go()).toBeNull();
  expect(b.did).toEqual([]);
});
it("can't be remembered: says so and stays, or the old folder would open again", async () => {
  const b = bench({ remember: async () => { throw new Error("blocked"); } });
  expect(await b.go()).toMatch(/couldn't keep/);
  expect(b.did).toEqual([]);
});
it("a browser that can't remember folders goes back to the start page", async () => {
  const b = bench({ canPick: false });
  await b.go();
  expect(b.did).toEqual(["reload"]);
});
