import * as ort from "onnxruntime-web";
import { N_MELS, type ModelRun } from "./lite";
import type { SingRun } from "./singing";

const open = (model: ArrayBuffer | Uint8Array) =>
  ort.InferenceSession.create(model instanceof Uint8Array ? model : new Uint8Array(model), { executionProviders: ["wasm"], graphOptimizationLevel: "all" });

/** The network that hears singing (engine/tools/train_singing.py): the phone's file too. */
export async function loadSingModel(model: ArrayBuffer | Uint8Array): Promise<{ run: SingRun; close: () => Promise<void> }> {
  const session = await open(model);
  const run: SingRun = async (x, t) => (await session.run({ spect: new ort.Tensor("float32", x, [1, t, N_MELS]) }))[session.outputNames[0]].data as Float32Array;
  return { run, close: () => session.release() };
}

/** Beat This! `small0` (MIT) through ONNX Runtime Web: the same model file the phone runs. */
export async function loadBeatModel(model: ArrayBuffer | Uint8Array): Promise<{ run: ModelRun; close: () => Promise<void> }> {
  const session = await open(model);
  const [beatOut, downOut] = session.outputNames;
  const run: ModelRun = async (x, t) => {
    const out = await session.run({ spect: new ort.Tensor("float32", x, [1, t, N_MELS]) });
    return [out[beatOut].data as Float32Array, out[downOut].data as Float32Array];
  };
  return { run, close: () => session.release() };
}
