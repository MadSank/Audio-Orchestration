/**
 * Gemini features, locked behind the visitor's own key: SAICS never ships a key of its own. The
 * key stays in this browser (localStorage) and goes only to Google's Gemini API, and only after
 * the visitor has agreed to what is sent. Today: romanised and English lyrics (the PC's
 * lyrics_extras prompt).
 */
import { parseLrc } from "../core/lrc";
import { LANG_OF_SCRIPT, scriptOf } from "./romanise";

export const GEMINI_HOST = "generativelanguage.googleapis.com";
export const GEMINI_MODEL = "gemini-3.8-flash";
const KEY = "saics.gemini.key";
const CONSENT = "saics.gemini.consent";

type Storage = Pick<globalThis.Storage, "getItem" | "setItem" | "removeItem">;
export type Post = (url: string, init: { method: "POST"; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export const geminiKey = (s: Storage = localStorage) => s.getItem(KEY);
export const hasConsent = (s: Storage = localStorage) => s.getItem(CONSENT) === "lyrics";
export const giveConsent = (s: Storage = localStorage) => s.setItem(CONSENT, "lyrics");
export const saveKey = (key: string, s: Storage = localStorage) => s.setItem(KEY, key.trim());
/** "Forget my key": the key and the consent go; translations already made stay. */
export function forgetKey(s: Storage = localStorage): void {
  s.removeItem(KEY);
  s.removeItem(CONSENT);
}

export class GeminiError extends Error {}

/** One prompt to Gemini with the visitor's key; the reply's text. */
export async function ask(key: string, prompt: string, post: Post, json = false): Promise<string> {
  let r;
  try {
    r = await post(`https://${GEMINI_HOST}/v1beta/models/${GEMINI_MODEL}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], ...(json ? { generationConfig: { responseMimeType: "application/json" } } : {}) }),
    });
  } catch {
    throw new GeminiError("Gemini can't be reached. Check the connection.");
  }
  const body = (await r.json().catch(() => null)) as { candidates?: { content?: { parts?: { text?: string }[] } }[]; error?: { message?: string; status?: string } } | null;
  if (!r.ok) {
    const msg = body?.error?.message ?? "";
    const keyProblem = r.status === 401 || r.status === 403 || (r.status === 400 && /api key/i.test(msg));
    if (keyProblem) throw new GeminiError("Gemini didn't accept that key.");
    if (r.status === 400) throw new GeminiError(`Gemini couldn't do that: ${msg || "a bad request"}.`);
    if (r.status === 429) throw new GeminiError("This key has used up its Gemini quota for now.");
    throw new GeminiError(body?.error?.message ?? `Gemini answered ${r.status}.`);
  }
  const text = body?.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("") ?? "";
  if (!text) throw new GeminiError("Gemini sent an empty answer.");
  return text;
}

/** The one call that checks a key works (it sends no lyrics). */
export async function testKey(key: string, post: Post): Promise<void> {
  await ask(key, "Reply with the word OK.", post);
}

// ── lyrics: romanised and English (lyrics_extras._prompt and _parse_reply) ──

const LANG_NAME = { hi: "Hindi", ja: "Japanese", te: "Telugu" } as const;
const STYLE = {
  ja: "Hepburn without macrons, particles as sung (wa, o, e), words separated by spaces",
  hi: "the casual way fans type it, no accent marks (dil se kaho, dil se)",
  te: "the casual way fans type it, no accent marks (gaali vaaluga)",
} as const;
export type Lang = keyof typeof LANG_NAME;

/** The song's language when its lyrics are in Hindi, Telugu or Japanese script; else null. */
export function lyricLang(lrc: string): Lang | null {
  return LANG_OF_SCRIPT[scriptOf(parseLrc(lrc).map((l) => l.line).join("\n"))] ?? null;
}

export function lyricsPrompt(texts: string[], lang: Lang): string {
  const rows = texts.map((t, i) => (t.trim() ? `${i}\t${t}` : null)).filter(Boolean).join("\n");
  return (
    `These are the lines of a ${LANG_NAME[lang]} song's lyrics, numbered. For every line give ` +
    `"roman": the same words in English letters as sung (${STYLE[lang]}), and "en": what the ` +
    `line means in natural English. Lines already in English stay exactly as they ` +
    `are in every field. Answer with only a JSON array of objects with the keys "i", "roman", "en", ` +
    `one per numbered line, in the same order, nothing else.\n\nLINES:\n${rows}\n`
  );
}

/** One {roman, en} per line (blank lines: empty strings); throws if the reply doesn't fit. */
export function parseLyricsReply(reply: string, texts: string[]): { roman: string; en: string }[] {
  const m = /\[[\s\S]*\]/.exec(reply);
  const rows = m ? (JSON.parse(m[0]) as unknown) : null;
  const want = texts.map((t, i) => (t.trim() ? i : -1)).filter((i) => i >= 0);
  if (!Array.isArray(rows) || rows.map((r) => (r && typeof r === "object" ? (r as { i?: unknown }).i : null)).join() !== want.join()) {
    throw new Error("lines missing, extra or out of order");
  }
  const out = texts.map(() => ({ roman: "", en: "" }));
  for (const r of rows as Record<string, unknown>[]) {
    for (const k of ["roman", "en"] as const) {
      const v = r[k];
      if (typeof v !== "string" || !v.trim()) throw new Error(`line ${r.i}: empty ${k}`);
      out[r.i as number][k] = v.trim();
    }
  }
  return out;
}

const stamp = (t: number) => {
  const cs = Math.round(t * 100);
  return `[${String(Math.floor(cs / 6000)).padStart(2, "0")}:${String(Math.floor(cs / 100) % 60).padStart(2, "0")}.${String(cs % 100).padStart(2, "0")}]`;
};
export const toLrc = (lines: { t: number; text: string }[]) => lines.map((l) => stamp(l.t) + l.text).join("\n") + "\n";

/** Romanised and English LRC for a song's lyrics, from Gemini (two tries, as the PC). */
export async function translateLyrics(lrc: string, key: string, post: Post): Promise<{ roman: string; en: string }> {
  const lang = lyricLang(lrc);
  if (!lang) throw new GeminiError("These lyrics are already in English letters.");
  const lines = parseLrc(lrc);
  const texts = lines.map((l) => l.line);
  const prompt = lyricsPrompt(texts, lang);
  for (let attempt = 0; attempt < 2; attempt++) {
    const reply = await ask(key, prompt, post, true);
    try {
      const rows = parseLyricsReply(reply, texts);
      return {
        roman: toLrc(lines.map((l, i) => ({ t: l.t, text: rows[i].roman }))),
        en: toLrc(lines.map((l, i) => ({ t: l.t, text: rows[i].en }))),
      };
    } catch {
      /* try once more */
    }
  }
  throw new GeminiError("Gemini's answer didn't fit the lines, twice.");
}
