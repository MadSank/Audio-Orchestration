import { MAX_S, NotReady } from "./limits";
import type { AnalyseResult } from "./pipeline";
import type { Job, Reply } from "./worker";

/** A song may take this long in the worker before it is given up on and the worker restarted. */
export const JOB_TIMEOUT_MS = 4 * 60_000;

/** Decodes a song's file at 44.1 kHz on this thread (decoding needs an audio context), up to two channels. */
export async function decode44(file: ArrayBuffer): Promise<Float32Array[] | { tooLong: number }> {
  const ctx = new OfflineAudioContext(2, 44100, 44100);
  const buf = await ctx.decodeAudioData(file);
  if (buf.duration > MAX_S) return { tooLong: buf.duration }; // before copying: an hour is gigabytes
  // decodeAudioData resamples to the context's rate, so these are 44.1 kHz.
  return Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, c) => buf.getChannelData(c).slice());
}

/** The length from the file's header, without decoding it (null when the browser can't tell). */
async function probeSeconds(file: ArrayBuffer): Promise<number | null> {
  if (typeof Audio === "undefined" || typeof URL.createObjectURL !== "function") return null;
  const url = URL.createObjectURL(new Blob([file]));
  try {
    return await new Promise<number | null>((done) => {
      const a = new Audio();
      a.preload = "metadata";
      a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : null);
      a.onerror = () => done(null);
      setTimeout(() => done(null), 5000);
      a.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}

let makeWorker = () => new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
let worker: Worker | null = null;
let next = 1;
const waiting = new Map<number, { done: (r: AnalyseResult) => void; fail: (e: Error) => void; stage?: (s: string) => void; timer: ReturnType<typeof setTimeout> }>();

/** Tests: where workers come from. */
export function useWorkerFactory(f: () => Worker): void {
  makeWorker = f;
  worker = null;
  waiting.clear();
}

/** The worker is gone (a crash, out of memory, a song that never ends): fail its songs, start afresh next time. */
function restart(why: Error): void {
  worker?.terminate();
  worker = null;
  const jobs = [...waiting.values()];
  waiting.clear();
  for (const w of jobs) {
    clearTimeout(w.timer);
    w.fail(why);
  }
}

function analysisWorker(): Worker {
  if (worker) return worker;
  const w = makeWorker();
  worker = w;
  let started = false; // a worker that never said a word couldn't load: no song's fault
  const stopped = () => worker === w && restart(new (started ? Error : NotReady)("the analysis worker stopped"));
  w.onmessage = (e: MessageEvent<Reply>) => {
    started = true;
    const job = waiting.get(e.data.id);
    if (!job) return;
    if ("stage" in e.data) job.stage?.(e.data.stage);
    else {
      waiting.delete(e.data.id);
      clearTimeout(job.timer);
      if ("result" in e.data) job.done(e.data.result);
      else job.fail(e.data.notReady ? new NotReady(e.data.error) : new Error(e.data.error));
    }
  };
  w.onerror = stopped;
  w.onmessageerror = stopped;
  return w;
}

/** One decoded song through the worker. */
export function runJob(channels: Float32Array[], stage?: (s: string) => void): Promise<AnalyseResult> {
  const id = next++;
  return new Promise<AnalyseResult>((done, fail) => {
    const timer = setTimeout(() => restart(new Error("the song took too long to analyse")), JOB_TIMEOUT_MS);
    waiting.set(id, { done, fail, stage, timer });
    const job: Job = { id, channels };
    analysisWorker().postMessage(job, channels.map((c) => c.buffer));
  });
}

/** One song's analysis in the background worker: its file's bytes in, a bundle (or why not) out. */
export async function analyseFile(file: ArrayBuffer, stage?: (s: string) => void): Promise<AnalyseResult> {
  const probed = await probeSeconds(file);
  if (probed != null && probed > MAX_S + 5) return { ok: false, skipped: `length ${Math.trunc(probed)} s` };
  stage?.("decoding");
  const channels = await decode44(file);
  if (!Array.isArray(channels)) return { ok: false, skipped: `length ${Math.trunc(channels.tooLong)} s` };
  return runJob(channels, stage);
}
