/// <reference types="node" />
/**
 * The website's on-device analysis against the PC's bundles, on 20 songs of the owner's library.
 * Not part of the normal test run: it needs SAICS_MUSIC and ffmpeg, and takes minutes.
 *   $env:SAICS_COMPARE=1; $env:SAICS_MUSIC="<MusicFolder>"; npx vitest run --root . tools/compare-web.test.ts
 * Writes docs/public-release/WEB_ANALYSIS.md (song ids only, no names).
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join, resolve } from "node:path";
import { it } from "vitest";
import { loadBeatModel } from "../src/analysis/model";
import { analyseAudio, type SongWalk } from "../src/analysis/pipeline";
import { buildGraph, camelotCompatible, makeWalkSong } from "../src/analysis/portals";

const MUSIC = process.env.SAICS_MUSIC ?? "";
const N = Number(process.env.SAICS_COMPARE_N ?? 20);

function decode(file: string): Float32Array[] {
  const raw = execFileSync("ffmpeg", ["-v", "error", "-i", file, "-f", "f32le", "-ac", "2", "-ar", "44100", "-"], { maxBuffer: 1 << 30 });
  const all = new Float32Array(raw.buffer, raw.byteOffset, raw.byteLength / 4);
  const n = all.length / 2;
  const l = new Float32Array(n);
  const r = new Float32Array(n);
  for (let i = 0; i < n; i++) { l[i] = all[2 * i]; r[i] = all[2 * i + 1]; }
  return [l, r];
}

function fMeasure(ref: number[], est: number[], tol = 0.07): number {
  let hits = 0, j = 0;
  for (const x of ref) {
    while (j < est.length && est[j] < x - tol) j++;
    if (j < est.length && Math.abs(est[j] - x) <= tol) { hits++; j++; }
  }
  if (!ref.length || !est.length) return 0;
  const p = hits / est.length, r = hits / ref.length;
  return p + r ? (2 * p * r) / (p + r) : 0;
}

const mean = (x: number[]) => (x.length ? x.reduce((a, v) => a + v, 0) / x.length : 0);
const fmt = (x: number, d = 3) => x.toFixed(d);

it.skipIf(!process.env.SAICS_COMPARE || !MUSIC || !existsSync(join(MUSIC, ".saics", "library.json")))("web analysis vs the PC bundles", async () => {
  const sd = join(MUSIC, ".saics");
  const lib = JSON.parse(readFileSync(join(sd, "library.json"), "utf-8"));
  const tracks = (lib.tracks as Record<string, string>[]).filter((t) => (t.class ?? "music") === "music" && existsSync(join(sd, "tracks", `${t.id}.json`)));
  const step = Math.max(1, Math.floor(tracks.length / N));
  const pick = tracks.filter((_, i) => i % step === 0).slice(0, N);
  const { run, close } = await loadBeatModel(new Uint8Array(readFileSync(resolve(__dirname, "../public/models/beat_small.onnx"))));
  const rows: string[] = [];
  const stats = { beatF: [] as number[], barF: [] as number[], bpmErr: [] as number[], lufsErr: [] as number[], keySame: 0, keyNear: 0, pcJ: 0, webJ: 0, jMatch: 0, secs: [] as number[], len: [] as number[] };
  const walks: { id: string; file: string; group: string; w: SongWalk }[] = [];
  for (const t of pick) {
    const pc = JSON.parse(readFileSync(join(sd, "tracks", `${t.id}.json`), "utf-8"));
    const t0 = Date.now();
    const r = await analyseAudio(decode(join(MUSIC, t.file)), run);
    const secs = (Date.now() - t0) / 1000;
    if (!r.ok) { rows.push(`| ${t.id.slice(0, 8)} | skipped: ${r.skipped} |||||||`); continue; }
    const web = JSON.parse(r.bundle);
    if (r.walk) walks.push({ id: t.id, file: t.file, group: t.group ?? "", w: r.walk });
    const beatF = fMeasure(pc.beats, web.beats);
    const bars = (b: { beats: number[]; downbeats: number[] }) => b.downbeats.map((d) => b.beats[d]);
    const barF = fMeasure(bars(pc), bars(web));
    const bpmErr = Math.abs(web.tempo.bpm - pc.tempo.bpm) / pc.tempo.bpm;
    const lufsErr = Math.abs(web.loudness.integrated_lufs - pc.loudness.integrated_lufs);
    const pcK = pc.key?.camelot ?? "", webK = web.key?.camelot ?? "";
    const pcBarT = bars(pc), webBarT = bars(web);
    // a web jump matches a PC jump when both ends land within one bar's time of each other
    const tol = (pc.tempo.bpm ? 60 / pc.tempo.bpm : 0.5) * 4 * 1.01;
    const matched = web.jumps.filter((j: Record<string, number>) => pc.jumps.some((p: Record<string, number>) =>
      Math.abs(webBarT[j.from_bar] - pcBarT[p.from_bar]) <= tol && Math.abs(webBarT[j.to_bar] - pcBarT[p.to_bar]) <= tol)).length;
    stats.beatF.push(beatF); stats.barF.push(barF); stats.bpmErr.push(bpmErr); stats.lufsErr.push(lufsErr);
    stats.keySame += +(pcK === webK); stats.keyNear += +camelotCompatible(pcK, webK);
    stats.pcJ += pc.jumps.length; stats.webJ += web.jumps.length; stats.jMatch += matched;
    stats.secs.push(secs); stats.len.push(pc.track?.duration_s ?? 0);
    rows.push(`| ${t.id.slice(0, 8)} | ${fmt(beatF)} | ${fmt(barF)} | ${pc.tempo.bpm} / ${web.tempo.bpm} | ${pcK} / ${webK} | ${fmt(lufsErr, 2)} | ${pc.jumps.length} / ${web.jumps.length} (${matched}) | ${secs.toFixed(1)} |`);
  }
  await close();

  // portals among these songs: web graph against the PC graph restricted to the same songs
  const ids = new Set(walks.map((w) => w.id));
  const songs = walks.map(({ id, file, group, w }) => makeWalkSong({
    id, file, group, bpm: w.bpm, camelot: w.camelot, meter: w.meter, stable: w.stable, barT: w.barT,
    bars: w.bars.map((r) => Float64Array.from(r)), chroma: w.chroma.map((r) => Float64Array.from(r)), energy: Float64Array.from(w.energy), sections: w.sections,
  }));
  const webG = JSON.parse(buildGraph(songs));
  const pcG = existsSync(join(sd, "portals.json")) ? JSON.parse(readFileSync(join(sd, "portals.json"), "utf-8")) : { tracks: {} };
  const pairs = (g: { tracks: Record<string, { portals: { to: string }[] }> }) => {
    const s = new Set<string>();
    for (const [a, t] of Object.entries(g.tracks)) if (ids.has(a)) for (const p of t.portals) if (ids.has(p.to)) s.add(`${a}>${p.to}`);
    return s;
  };
  const pcPairs = pairs(pcG), webPairs = pairs(webG);
  const both = [...webPairs].filter((p) => pcPairs.has(p)).length;
  const webEdges = Object.values<{ portals: unknown[] }>(webG.tracks).reduce((a, t) => a + t.portals.length, 0);

  const md = `# On-device analysis against the PC (R2, ${new Date().toISOString().slice(0, 10)})

${rows.length} songs, evenly spread through the library (ids only). The browser runs \`desktop/src/analysis\`, the same model and steps as the phone's Lite analysis. The PC bundles come from Beat This \`final0\` + Demucs. Rerun: \`tools/compare-web.test.ts\`.

| | Mean |
|---|---|
| Beat F-measure (±70 ms) | ${fmt(mean(stats.beatF))} |
| Bar (downbeat) F-measure | ${fmt(mean(stats.barF))} |
| Tempo error | ${fmt(mean(stats.bpmErr) * 100, 2)} % |
| Same key / compatible key (Camelot) | ${stats.keySame} / ${stats.keyNear} of ${stats.beatF.length} |
| Loudness difference | ${fmt(mean(stats.lufsErr), 2)} LU |
| Forever jumps, PC / web (web jumps matching a PC jump) | ${stats.pcJ} / ${stats.webJ} (${stats.jMatch}) |
| Song pairs joined by portals, PC / web / both | ${pcPairs.size} / ${webPairs.size} / ${both} (web edges: ${webEdges}) |
| Analysis time in Node (one core) | ${fmt(mean(stats.secs), 1)} s per song of ${fmt(mean(stats.len), 0)} s on average |

| Song | Beat F | Bar F | BPM PC / web | Key PC / web | ΔLUFS | Jumps PC / web (match) | Time s |
|---|---|---|---|---|---|---|---|
${rows.join("\n")}
`;
  writeFileSync(resolve(__dirname, "../../docs/public-release/WEB_ANALYSIS.md"), md);
}, 3_600_000);
