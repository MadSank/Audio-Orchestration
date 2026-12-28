/// <reference lib="webworker" />
import * as ort from "onnxruntime-web";
import { loadBeatModel } from "./model";
import { analyseAudio, type AnalyseResult } from "./pipeline";
import type { ModelRun } from "./lite";
import { siteRoot } from "./root";

const ROOT = siteRoot(self.location.href, import.meta.env.DEV);

// The runtime's own files are served from this site (never a CDN), single-threaded so the page
// needs no special headers.
ort.env.wasm.wasmPaths = new URL("ort/", ROOT).href;
ort.env.wasm.numThreads = 1;

export interface Job { id: number; channels: Float32Array[] }
export type Reply = { id: number; stage: string } | { id: number; result: AnalyseResult } | { id: number; error: string; notReady?: boolean };

let model: Promise<{ run: ModelRun }> | null = null;
function beatModel() {
  model ??= fetch(new URL("models/beat_small.onnx", ROOT))
    .then((r) => {
      if (!r.ok) throw new Error(`beat model: HTTP ${r.status}`);
      return r.arrayBuffer();
    })
    .then((b) => loadBeatModel(b));
  return model;
}

self.onmessage = async (e: MessageEvent<Job>) => {
  const { id, channels } = e.data;
  const post = (m: Reply) => self.postMessage(m);
  let ready = false;
  try {
    const { run } = await beatModel();
    ready = true;
    const result = await analyseAudio(channels, run, (stage) => post({ id, stage }));
    post({ id, result });
  } catch (err) {
    model = null;
    post({ id, error: String(err), notReady: !ready });
  }
};
