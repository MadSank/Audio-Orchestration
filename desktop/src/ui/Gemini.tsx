import { useState } from "react";
import { forgetKey, geminiKey, GeminiError, giveConsent, hasConsent, saveKey, testKey, type Post } from "../web/gemini";

const post: Post = (url, init) => fetch(url, init);

/**
 * The Gemini panel: the visitor's own key (kept only in this browser), Google sign-in (not ready),
 * and the consent asked once before any lyrics are sent. `asking` is the song waiting for that
 * consent; `onAgree` sends it.
 */
export function GeminiPanel({ asking, onAgree, onClose }: { asking: string | null; onAgree: () => void; onClose: () => void }) {
  const [key, setKey] = useState("");
  const [saved, setSaved] = useState(() => !!geminiKey());
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);

  if (asking && saved && !hasConsent()) {
    return (
      <div className="gemini">
        <h2 className="serif">Send these lyrics to Gemini?</h2>
        <p>
          To write <strong>{asking}</strong> in English letters and in English, SAICS sends that song's lyrics, and nothing else, to
          Google's Gemini with your key. Google's terms for your key apply. SAICS asks this once; turn it off by forgetting your key.
        </p>
        <div className="gemini-actions">
          <button className="word on" onClick={() => (giveConsent(), onAgree())}>Send the lyrics</button>
          <button className="word" onClick={onClose}>Not now</button>
        </div>
      </div>
    );
  }

  return (
    <div className="gemini">
      <h2 className="serif">Gemini</h2>
      <p>
        Romanised and English lyrics for Hindi, Telugu and Japanese songs come from Google's Gemini. SAICS has no key of its own:
        use yours. It stays in this browser and goes only to Google. Hindi and Telugu get romanised lyrics without a key, by spelling rules.
      </p>
      {saved ? (
        <>
          <p className="mono">YOUR KEY IS SAVED IN THIS BROWSER.</p>
          <div className="gemini-actions">
            {asking ? <button className="word on" onClick={onAgree}>Translate {asking}</button> : null}
            <button className="word" onClick={() => (forgetKey(), setSaved(false), setNote("Forgotten. Your key is no longer in this browser."))}>
              Forget my key
            </button>
          </div>
        </>
      ) : (
        <form
          className="gemini-key"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!key.trim()) return;
            setBusy(true);
            setNote("Checking the key with one short call…");
            try {
              await testKey(key.trim(), post);
              saveKey(key);
              setKey("");
              setSaved(true);
              setNote("The key works.");
            } catch (err) {
              setNote(err instanceof GeminiError ? err.message : "That didn't work. Try again.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <label htmlFor="gemini-key">Your Gemini API key</label>
          <input id="gemini-key" type="password" autoComplete="off" spellCheck={false} value={key} onChange={(e) => setKey(e.currentTarget.value)} />
          <div className="gemini-actions">
            <button className="word on" disabled={busy || !key.trim()}>Check and save</button>
            <a className="word" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener">Get a free key</a>
          </div>
        </form>
      )}
      <div className="gemini-actions">
        <button className="word" disabled title="Needs the site's Google sign-in, which isn't set up yet">Sign in with Google</button>
      </div>
      <p className="mono" aria-live="polite">{note}</p>
    </div>
  );
}

/** Under the lyrics: English (and Gemini romanisation) is locked until the visitor adds a key. */
export function LyricsLock({ state, onOpen }: { state: "locked" | "ready" | "working" | string; onOpen: () => void }) {
  if (state === "working") return <p className="lyric-lock mono">TRANSLATING WITH GEMINI…</p>;
  if (state === "locked" || state === "ready") {
    return (
      <button className="lyric-lock word" onClick={onOpen}>
        {state === "locked" ? "English lyrics: add your Gemini key" : "English lyrics with Gemini"}
      </button>
    );
  }
  return (
    <p className="lyric-lock mono">
      {state} <button className="word" onClick={onOpen}>Try again</button>
    </p>
  ); // an error, in words, and a way to try again
}
