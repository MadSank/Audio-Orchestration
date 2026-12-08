/// <reference types="node" />
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { LocalSource, type SizedSource } from "./local";
import { ask, forgetKey, geminiKey, giveConsent, hasConsent, lyricLang, parseLyricsReply, saveKey, testKey, translateLyrics, GEMINI_HOST, type Post } from "./gemini";
import { indicToLatin, scriptOf } from "./romanise";
import { MemoryStore, songId } from "./store";

const g = JSON.parse(readFileSync(resolve(__dirname, "../../../engine/tests/golden/romanise_web.json"), "utf-8"));

function memStorage() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

/** A Gemini that answers `reply` and records what it was sent. */
function fakeGemini(reply: (prompt: string) => string, status = 200) {
  const sent: { url: string; headers: Record<string, string>; prompt: string }[] = [];
  const post: Post = async (url, init) => {
    const prompt = JSON.parse(init.body).contents[0].parts[0].text as string;
    sent.push({ url, headers: init.headers, prompt });
    return { ok: status === 200, status, json: async () => (status === 200 ? { candidates: [{ content: { parts: [{ text: reply(prompt) }] } }] } : { error: { status: "INVALID_ARGUMENT", message: "API key not valid. Please pass a valid API key." } }) };
  };
  return { post, sent };
}

describe("rule-based romanisation (lyrics_extras.rules_backup)", () => {
  it("spells Hindi as the PC does", () => {
    for (const [line, want] of g.hi) expect(indicToLatin(line, "hi")).toBe(want);
  });
  it("spells Telugu as the PC does", () => {
    for (const [line, want] of g.te) expect(indicToLatin(line, "te")).toBe(want);
  });
  it("tells the script apart as the PC does", () => {
    for (const [text, want] of g.script) expect(scriptOf(text)).toBe(want);
  });
});

describe("the visitor's own Gemini key", () => {
  it("is kept only on this device, and forgetting it removes the consent too", () => {
    const s = memStorage();
    expect(geminiKey(s)).toBeNull();
    saveKey("  my-key ", s);
    giveConsent(s);
    expect(geminiKey(s)).toBe("my-key");
    expect(hasConsent(s)).toBe(true);
    forgetKey(s);
    expect(geminiKey(s)).toBeNull();
    expect(hasConsent(s)).toBe(false);
  });

  it("is tested with one call that sends no lyrics, to Google only, in a header", async () => {
    const { post, sent } = fakeGemini(() => "OK");
    await testKey("k1", post);
    expect(sent).toHaveLength(1);
    expect(new URL(sent[0].url).host).toBe(GEMINI_HOST);
    expect(sent[0].url).not.toContain("k1");
    expect(sent[0].headers["x-goog-api-key"]).toBe("k1");
  });

  it("explains a refused key and a used-up quota in plain words", async () => {
    await expect(ask("bad", "x", fakeGemini(() => "", 400).post)).rejects.toThrow("didn't accept that key");
    await expect(ask("k", "x", fakeGemini(() => "", 429).post)).rejects.toThrow("quota");
  });

  it("doesn't blame the key for a 400 that is about the request", async () => {
    const post: Post = async () => ({ ok: false, status: 400, json: async () => ({ error: { status: "INVALID_ARGUMENT", message: "Request payload size exceeds the limit" } }) });
    const err = (await ask("k", "x", post).catch((e: Error) => e)) as Error;
    expect(err.message).not.toContain("key");
    expect(err.message).toContain("Request payload size exceeds the limit");
  });
});

describe("romanised and English lyrics from Gemini", () => {
  const lrc = "[00:01.00]दिल से कहो\n[00:04.50]\n[00:05.00]दिल से\n";

  it("knows which songs need it", () => {
    expect(lyricLang(lrc)).toBe("hi");
    expect(lyricLang("[00:01.00]hello there\n")).toBeNull();
  });

  it("keeps every line's time and skips blank lines in the prompt", async () => {
    const { post, sent } = fakeGemini(() => JSON.stringify([{ i: 0, roman: "dil se kaho", en: "you are the one" }, { i: 2, roman: "dil se", en: "from the heart" }]));
    const out = await translateLyrics(lrc, "k", post);
    expect(sent[0].prompt).toContain("0\tदिल से कहो\n2\tदिल से");
    expect(out.roman).toBe("[00:01.00]dil se kaho\n[00:04.50]\n[00:05.00]dil se\n");
    expect(out.en).toBe("[00:01.00]you are the one\n[00:04.50]\n[00:05.00]from the heart\n");
  });

  it("asks twice at most when the answer doesn't fit the lines", async () => {
    const { post, sent } = fakeGemini(() => "[]");
    await expect(translateLyrics(lrc, "k", post)).rejects.toThrow("twice");
    expect(sent).toHaveLength(2);
    expect(() => parseLyricsReply('[{"i":0,"roman":"a","en":""}]', ["x"])).toThrow("empty en");
  });
});

describe("lyric forms in a folder analysed in the browser", () => {
  const folder: SizedSource = {
    name: "M", text: async () => null, bytes: async () => new ArrayBuffer(1), size: async () => 1,
    listAudio: async () => ["a.mp3", "b.mp3"], url: async () => null,
  };

  it("romanises Hindi and Telugu by rule for everyone, and English only once Gemini made it", async () => {
    const store = new MemoryStore();
    const local = new LocalSource(folder, store);
    await local.scan();
    const a = songId("a.mp3", 1);
    const b = songId("b.mp3", 1);
    local.remember({ file: "a.mp3", size: 1, id: a, lyrics: "[00:01.00]दिल से\n" });
    local.remember({ file: "b.mp3", size: 1, id: b, lyrics: "[00:01.00]hello\n" });
    expect(await local.text(`.saics/lyrics/${a}.roman.lrc`)).toBe("[00:01.00]dil se\n");
    expect(await local.text(`.saics/lyrics/${a}.en.lrc`)).toBeNull();
    expect(await local.text(`.saics/lyrics/${b}.roman.lrc`)).toBeNull(); // already in English letters
    local.remember({ file: "a.mp3", size: 1, id: a, lyrics: "[00:01.00]दिल से\n", roman: "[00:01.00]dil se (g)\n", en: "[00:01.00]from the heart\n" });
    expect(await local.text(`.saics/lyrics/${a}.roman.lrc`)).toBe("[00:01.00]dil se (g)\n");
    expect(await local.text(`.saics/lyrics/${a}.en.lrc`)).toBe("[00:01.00]from the heart\n");
  });
});
