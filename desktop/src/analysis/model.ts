import * as ort from "onnxruntime-web";
import { N_MELS, type ModelRun } from "./lite";

/** Beat This! `small0` (MIT) through ONNX Runtime Web: the same model file the phone runs. */
export async function loadBeatModel(model: ArrayBuffer | Uint8Array): Promise<{ run: ModelRun; close: () => Promise<void> }> {
  const bytes = model instanceof Uint8Array ? model : new Uint8Array(model);
  const session = await ort.InferenceSession.create(bytes, { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
  const [beatOut, downOut] = session.outputNames;
  const run: ModelRun = async (x, t) => {
    const out = await session.run({ spect: new ort.Tensor("float32", x, [1, t, N_MELS]) });
    return [out[beatOut].data as Float32Array, out[downOut].data as Float32Array];
  };
  return { run, close: () => session.release() };
}
