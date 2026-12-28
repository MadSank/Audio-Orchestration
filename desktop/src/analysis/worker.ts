/// <reference lib="webworker" />
import * as ort from "onnxruntime-web";
import { loadBeatModel, loadSingModel } from "./model";
import { analyseAudio, type AnalyseResult } from "./pipeline";
import type { ModelRun } from "./lite";
import { siteRoot } from "./root";
import type { SingRun } from "./singing";

const ROOT = siteRoot(self.location.href, import.meta.env.DEV);

// The runtime's own files are served from this site (never a CDN), single-threaded so the page
// needs no special headers.
ort.env.wasm.wasmPaths = new URL("ort/", ROOT).href;
ort.env.wasm.numThreads = 1;

export interface Job { id: number; channels: Float32Array[] }
export type Reply = { id: number; stage: string } | { id: number; result: AnalyseResult } | { id: number; error: string; notReady?: boolean };

const get = async (name: string) => {
  const r = await fetch(new URL(`models/${name}.onnx`, ROOT));
  if (!r.ok) throw new Error(`${name}: HTTP ${r.status}`);
  return r.arrayBuffer();
};
let models: Promise<{ beat: ModelRun; sing: SingRun }> | null = null;
const loadModels = () => (models ??= Promise.all([get("beat_small").then(loadBeatModel), get("singing").then(loadSingModel)])
  .then(([b, s]) => ({ beat: b.run, sing: s.run })));

self.onmessage = async (e: MessageEvent<Job>) => {
  const { id, channels } = e.data;
  const post = (m: Reply) => self.postMessage(m);
  let ready = false;
  try {
    const { beat, sing } = await loadModels();
    ready = true;
    const result = await analyseAudio(channels, beat, (stage) => post({ id, stage }), sing);
    post({ id, result });
  } catch (err) {
    models = null;
    post({ id, error: String(err), notReady: !ready });
  }
};
