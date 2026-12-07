import type { AnalyseResult } from "./pipeline";
import type { Job, Reply } from "./worker";

/** Decodes a song's file at 44.1 kHz on this thread (decoding needs an audio context), up to two channels. */
export async function decode44(file: ArrayBuffer): Promise<Float32Array[]> {
  const ctx = new OfflineAudioContext(2, 44100, 44100);
  const buf = await ctx.decodeAudioData(file);
  // decodeAudioData resamples to the context's rate, so these are 44.1 kHz.
  return Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, c) => buf.getChannelData(c).slice());
}

let worker: Worker | null = null;
let next = 1;
const waiting = new Map<number, { done: (r: AnalyseResult) => void; fail: (e: Error) => void; stage?: (s: string) => void }>();

function analysisWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent<Reply>) => {
    const w = waiting.get(e.data.id);
    if (!w) return;
    if ("stage" in e.data) w.stage?.(e.data.stage);
    else {
      waiting.delete(e.data.id);
      if ("result" in e.data) w.done(e.data.result);
      else w.fail(new Error(e.data.error));
    }
  };
  return worker;
}

/** One song's analysis in the background worker: its file's bytes in, a bundle (or why not) out. */
export async function analyseFile(file: ArrayBuffer, stage?: (s: string) => void): Promise<AnalyseResult> {
  stage?.("decoding");
  const channels = await decode44(file);
  const id = next++;
  return new Promise<AnalyseResult>((done, fail) => {
    waiting.set(id, { done, fail, stage });
    const job: Job = { id, channels };
    analysisWorker().postMessage(job, channels.map((c) => c.buffer));
  });
}
