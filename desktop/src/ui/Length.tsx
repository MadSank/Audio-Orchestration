import { useState } from "react";
import type { Player } from "../audio/player";
import { planLength, type LengthPlan } from "../core/fit";
import { encodeWav, lengthName, limitPeak, renderPlan } from "../web/export";

/** The toggle for the new length tools (docs/features/01 and 02), off until the visitor turns it on. */
export const LENGTH_TOOLS = "saics.lengthTools";
export const lengthToolsOn = () => localStorage.getItem(LENGTH_TOOLS) === "true";

/** The longest Fit to length makes: a longer WAV wouldn't fit in a tab's memory twice over. */
export const MAX_FIT_S = 15 * 60;

const clock = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, "0")}`;

/** "1:30", "90" or "1:30.5" as seconds; NaN when it isn't a length. */
export function readLength(text: string): number {
  const m = /^\s*(?:(\d+):)?(\d+(?:\.\d+)?)\s*$/.exec(text);
  if (!m) return NaN;
  return (m[1] ? Number(m[1]) * 60 : 0) + Number(m[2]);
}

/** Fit to length tries 2 % first, then 5 %: closer when it can be, a result when it can't. */
export function fitPlan(barT: number[], jumps: Parameters<typeof planLength>[1], starts: number[], target: number): LengthPlan | null {
  return planLength(barT, jumps, target, 0, 0.02 * target, starts) ?? planLength(barT, jumps, target, 0, 0.05 * target, starts);
}

/**
 * The length panel, for the song playing: Fit to length (a WAV of exactly-ish that length, made
 * here) and End on time (Forever lands on the real ending at a chosen time, then pauses).
 */
export function LengthPanel({ player }: { player: Player }) {
  const src = player.fitSource();
  const [text, setText] = useState("1:30");
  // The plan with the song it was made for: another song may be playing by the time of Save.
  const [planned, setPlanned] = useState<{ plan: LengthPlan; file: string } | null>(null);
  // A note belongs to its song too: "X can't end near then" must not stay up for the next song.
  const [noted, setNoted] = useState<{ text: string; file: string | null }>({ text: "", file: null });
  const setNote = (text: string) => setNoted({ text, file: player.currentFile ?? null });
  const note = noted.file === (player.currentFile ?? null) ? noted.text : "";
  const [busy, setBusy] = useState(false);
  const endsAt = player.state().endsAt;
  const plan = planned && planned.file === player.currentFile ? planned.plan : null;

  if (!src) {
    return (
      <div className="gemini">
        <h2 className="serif">Song length</h2>
        <p>Play a song SAICS has listened to, then come back here.</p>
      </div>
    );
  }

  const fit = () => {
    const target = readLength(text);
    if (!(target >= 5 && target <= MAX_FIT_S)) return setNote("Type a length like 1:30, between 5 seconds and 15 minutes.");
    const p = fitPlan(src.barT, src.bundle.jumps, src.bundle.sections.map((s) => s.startBar), target);
    setPlanned(p && player.currentFile ? { plan: p, file: player.currentFile } : null);
    setNote(p ? "" : `${src.title} can't be made close to ${clock(target)}: it has too few bars that sound alike. Try another length.`);
  };

  const save = async () => {
    if (!plan) return;
    setBusy(true);
    setNote("Making the file…");
    await new Promise((r) => setTimeout(r, 30)); // let the note show before the work
    try {
      const b = src.buffer;
      const channels = Array.from({ length: b.numberOfChannels }, (_, c) => b.getChannelData(c));
      const out = renderPlan(channels, b.sampleRate, plan.segments, 0.03, src.gain);
      limitPeak(out);
      const url = URL.createObjectURL(new Blob([encodeWav(out, b.sampleRate)], { type: "audio/wav" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = lengthName(src.title, plan.seconds);
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
      setNote("Saved to your downloads. It was made in this browser; nothing was uploaded.");
    } catch {
      setNote("That didn't work: the song may be too long to hold in memory twice.");
    } finally {
      setBusy(false);
    }
  };

  const endIn = (min: number | null) => {
    const p = player.endOnTime(min == null ? null : min * 60);
    setNote(min == null ? "End on time is off." : p ? "" : player.state().jukebox ? "End on time works in the other stations." : `${src.title} can't end near then. Try another time or another song.`);
  };

  return (
    <div className="gemini">
      <h2 className="serif">Song length</h2>
      <p>
        <strong>{src.title}</strong>, made longer or shorter at bars that sound alike, always ending on its own ending.
      </p>
      <form className="gemini-key" onSubmit={(e) => (e.preventDefault(), fit())}>
        <label htmlFor="fit-length">Fit to length (minutes:seconds)</label>
        <input id="fit-length" inputMode="decimal" value={text} onChange={(e) => (setText(e.currentTarget.value), setPlanned(null))} />
        <div className="gemini-actions">
          <button className="word on">Plan it</button>
          {plan ? <button type="button" className="word" disabled={busy} onClick={save}>Save as WAV</button> : null}
        </div>
      </form>
      {plan ? (
        <p className="mono">
          {clock(plan.seconds)} ({plan.off >= 0 ? "+" : ""}{plan.off.toFixed(1)} S), {plan.jumps.length} {plan.jumps.length === 1 ? "JUMP" : "JUMPS"}
          {plan.segments[0][0] > 0 ? ", STARTS LATER, AT A SECTION" : ""}
        </p>
      ) : null}
      <label>End on time: this song plays until then, reaches its real ending, and stops.</label>
      <div className="gemini-actions">
        {[5, 10, 20, 30].map((m) => (
          <button key={m} className="word" onClick={() => endIn(m)}>{m} min</button>
        ))}
        {endsAt ? <button className="word" onClick={() => endIn(null)}>Off</button> : null}
      </div>
      {endsAt ? <p className="mono">ENDS AT {new Date(endsAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</p> : null}
      <p className="mono" aria-live="polite">{note}</p>
    </div>
  );
}
