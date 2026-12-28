// SAICS service worker: keeps the app's own files so it opens offline, also after a single visit.
// The music is read straight from the folder the owner picked and never passes through here.
const CACHE = "saics-v1";
// Every file of this build under assets/. The build writes the names here (offline.ts), which also
// makes each build's worker a new one, so its files are fetched and the last build's let go.
const FILES = ["assets/ArchivoNarrow-Regular-Cjfy_rtp.ttf","assets/ArchivoNarrow-SemiBold-DsymCPfE.ttf","assets/IBMPlexMono-Regular-BF3vfe7_.ttf","assets/ShipporiMincho-ExtraBold-_vnnj89G.ttf","assets/index-Cpa8-pu7.css","assets/index-DLQOlvol.js","assets/ort-wasm-simd-threaded.jsep-Dt5UNR3U.wasm","assets/planWorker-CSHeXckH.js","assets/worker-ClppXFKm.js"];

self.addEventListener("install", (e) => {
  const now = ["./", "./index.html", "./manifest.webmanifest", "./hand/hand1.webp", ...FILES.filter((f) => !f.endsWith(".wasm"))];
  // Past the browser's own cache: an old page there would ask for files that are gone.
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(now.map((f) => new Request(f, { cache: "reload" })))));
  self.skipWaiting();
});

self.addEventListener("activate", (e) => {
  const mine = new Set(FILES.map((f) => new URL(f, self.registration.scope).href));
  const assets = new URL("assets/", self.registration.scope).href;
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    const c = await caches.open(CACHE);
    for (const r of await c.keys()) if (r.url.startsWith(assets) && !mine.has(r.url)) await c.delete(r);
  })());
  self.clients.claim();
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // Network first (a new build shows at once), the cache when offline.
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        const copy = r.clone();
        if (r.ok) void caches.open(CACHE).then((c) => c.put(e.request, copy));
        return r;
      })
      .catch(async (err) => {
        const kept = (await caches.match(e.request, { ignoreVary: true })) ?? (e.request.mode === "navigate" ? await caches.match(new URL("index.html", self.registration.scope).href, { ignoreVary: true }) : null);
        if (kept) return kept;
        throw err; // a missing script must fail, not get the page
      }),
  );
});
