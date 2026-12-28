// Copies ONNX Runtime Web's wasm files into public/ort/ so the site serves them itself (no CDN).
import { copyFileSync, mkdirSync, readdirSync } from "node:fs";
const from = "node_modules/onnxruntime-web/dist/";
mkdirSync("public/ort", { recursive: true });
for (const f of readdirSync(from)) if (/^ort-wasm-simd-threaded(\.jsep)?\.(wasm|mjs)$/.test(f)) copyFileSync(from + f, "public/ort/" + f);
// The listening models (beats, singing): the same files the phone ships (tracked once, in the app's assets).
mkdirSync("public/models", { recursive: true });
for (const m of ["beat_small", "singing"]) copyFileSync(`../app/modules/saics-player/android/src/main/assets/${m}.onnx`, `public/models/${m}.onnx`);
