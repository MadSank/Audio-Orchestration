// node --test tools/online.test.mjs   (Node 24 runs the .ts directly)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { lookOnline } from "../src/online.ts";

const text = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the phone matches songs by the website's rules (desktop/src/web/online.ts, tested there)", () => {
  assert.equal(text("../src/online.ts"), text("../../desktop/src/web/online.ts"));
});

test("LRCLIB is told which app is asking, as it requires; iTunes gets nothing extra", async () => {
  const sent = {};
  const get = async (url, headers) => {
    sent[new URL(url).host] = headers;
    return { ok: true, status: 200, json: async () => [], blob: async () => null };
  };
  await lookOnline("Artist - Song.mp3", 200, get);
  assert.deepEqual(sent, {
    "lrclib.net": { "Lrclib-Client": "SAICS v1.0 (https://github.com/MadSank/Audio-Orchestration)" },
    "itunes.apple.com": undefined,
  });
});

test("only what's missing is asked for", async () => {
  const asked = [];
  const get = async (url) => {
    asked.push(url);
    return { ok: true, status: 200, json: async () => (url.includes("lrclib") ? [] : { results: [] }), blob: async () => null };
  };
  assert.deepEqual(await lookOnline("Artist - Song & Co.mp3", 200, get, { lyrics: true, cover: false }), { lyrics: null, cover: undefined });
  assert.deepEqual(asked, ["https://lrclib.net/api/search?track_name=Song%20%26%20Co&artist_name=Artist"]);
  asked.length = 0;
  await lookOnline("Artist - Song.mp3", 200, get, { lyrics: false, cover: true });
  assert.deepEqual(asked, ["https://itunes.apple.com/search?term=Artist%20Song&entity=song&limit=5"]);
});
