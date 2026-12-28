import { readFileSync } from "node:fs";
import vm from "node:vm";
import { beforeEach, expect, it } from "vitest";
import { stamp } from "../../offline";

const HOME = "https://x.test/app/";
let shelf: Map<string, string>;
let online: boolean;
const on: Record<string, (e: unknown) => void> = {};
const href = (r: string | { url: string }) => new URL(typeof r === "string" ? r : r.url, HOME).href;
const reply = (body: string) => ({ ok: true, body, clone: () => reply(body) });
type Reply = ReturnType<typeof reply>;

function worker(files: string[]) {
  const cache = {
    addAll: async (l: (string | { url: string })[]) => { for (const r of l) shelf.set(href(r), `file ${href(r)}`); },
    put: async (r: { url: string }, x: Reply) => void shelf.set(href(r), x.body),
    // Files arrive marked "Vary: Origin", and a page's own scripts are asked for with an Origin.
    match: async (r: string | { url: string; mode?: string }, o?: { ignoreVary?: boolean }) => { if (typeof r !== "string" && r.mode === "cors" && !o?.ignoreVary) return undefined; const b = shelf.get(href(r)); return b === undefined ? undefined : reply(b); },
    keys: async () => [...shelf.keys()].map((url) => ({ url })),
    delete: async (r: { url: string }) => shelf.delete(href(r)),
  };
  const code = stamp(readFileSync(new URL("../../public/sw.js", import.meta.url), "utf8"), files);
  vm.runInNewContext(code, {
    self: { addEventListener: (n: string, f: (e: unknown) => void) => (on[n] = f), skipWaiting() {}, clients: { claim() {} }, registration: { scope: HOME } },
    caches: { open: async () => cache, match: cache.match, keys: async () => ["saics-v1"], delete: async () => true },
    location: new URL(HOME), URL, Promise, Set,
    Request: class { url: string; constructor(u: string) { this.url = href(u); } },
    fetch: async (r: { url: string }) => { if (!online) throw new Error("offline"); return reply(`net ${r.url}`); },
  });
}
const life = async (name: string) => { let p: Promise<unknown> = Promise.resolve(); on[name]({ waitUntil: (x: Promise<unknown>) => (p = x) }); await p; };
const get = async (path: string, mode = "no-cors") => {
  let r: Promise<Reply | undefined> | undefined;
  on.fetch({ request: { url: href(path), method: "GET", mode }, respondWith: (x: Promise<Reply>) => (r = x) });
  return (await r!.catch(() => undefined))?.body;
};

beforeEach(() => { shelf = new Map(); online = true; });

it("opens offline after a single visit: the page's own files are kept at once", async () => {
  worker(["assets/index-1.js", "assets/index-1.css"]);
  await life("install"); await life("activate");
  online = false;
  expect(await get("./", "navigate")).toBeTruthy();
  expect(await get("assets/index-1.js", "cors")).toBe(`file ${HOME}assets/index-1.js`);
});

it("lets go of the last build's files, and keeps the listening models", async () => {
  shelf.set(`${HOME}assets/index-0.js`, "old"); shelf.set(`${HOME}models/beat_small.onnx`, "model");
  worker(["assets/index-1.js"]);
  await life("install"); await life("activate");
  expect(shelf.has(`${HOME}assets/index-0.js`)).toBe(false);
  expect(shelf.has(`${HOME}models/beat_small.onnx`)).toBe(true);
});

it("offline, a missing script or picture fails instead of getting the page", async () => {
  worker([]);
  await life("install"); await life("activate");
  online = false;
  expect(await get("assets/nowhere.js")).toBeUndefined();
  expect(await get("anything", "navigate")).toBe(`file ${HOME}index.html`);
});
