// Copies ONNX Runtime Web's wasm files into public/ort/ so the site serves them itself (no CDN).
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
const from = "node_modules/onnxruntime-web/dist/";
mkdirSync("public/ort", { recursive: true });
for (const f of readdirSync(from)) if (/^ort-wasm-simd-threaded(\.jsep)?\.(wasm|mjs)$/.test(f)) copyFileSync(from + f, "public/ort/" + f);
// The beat model: the same file the phone ships (tracked once, in the app's assets).
mkdirSync("public/models", { recursive: true });
copyFileSync("../app/modules/saics-player/android/src/main/assets/beat_small.onnx", "public/models/beat_small.onnx");
