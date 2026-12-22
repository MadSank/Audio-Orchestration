// node --test tools/online.test.mjs   (Node 24 runs the .ts directly)
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { lookLyrics } from "../src/online.ts";

const text = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the phone matches songs by the website's rules (desktop/src/web/online.ts, tested there)", () => {
  assert.equal(text("../src/online.ts"), text("../../desktop/src/web/online.ts"));
});

test("only LRCLIB is asked, and told which app is asking, as it requires", async () => {
  const sent = [];
  const get = async (url, headers) => {
    sent.push([url, headers]);
    return { ok: true, status: 200, json: async () => [] };
  };
  assert.equal(await lookLyrics("Artist - Song & Co.mp3", 200, get), null);
  assert.deepEqual(sent, [
    [
      "https://lrclib.net/api/search?track_name=Song%20%26%20Co&artist_name=Artist",
      { "Lrclib-Client": "SAICS v1.0 (https://github.com/MadSank/Audio-Orchestration)" },
    ],
  ]);
});

test("nothing in the app or the website asks iTunes for covers (Apple's terms)", () => {
  for (const p of ["../src/online.ts", "../src/Lookups.tsx", "../src/app/privacy.tsx", "../src/screens/Helmet.tsx", "../src/screens/Welcome.tsx", "../../desktop/src/ui/App.tsx", "../../desktop/src/ui/Side.tsx", "../../desktop/public/privacy.html"])
    assert.doesNotMatch(text(p), /itunes|mzstatic/i, p);
});
