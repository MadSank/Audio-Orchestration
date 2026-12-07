// Experiment 02, step 1: plan Fit to length for every analysed song in a music folder, with the
// website's own planner and rules (Length.tsx fitPlan: 2 %, then 5 %; later starts at sections),
// and write the plans to out/plans.json for measure.py. Reads the folder; writes only out/.
// Built and run by run.sh (esbuild bundles this with desktop/src/core).
import fs from "node:fs";
import path from "node:path";
import { barTimes, parseBundle } from "../../desktop/src/core/bundle";
import { planLength } from "../../desktop/src/core/fit";

const folder = process.argv[2];
const targets = (process.argv[3] ?? "60,120,180,240").split(",").map(Number);
const out = import.meta.dirname; // the bundle runs from out/ (run.sh)
fs.mkdirSync(out, { recursive: true });

const lib = JSON.parse(fs.readFileSync(path.join(folder, ".saics", "library.json"), "utf8"));
const rows: unknown[] = [];
let songs = 0;
for (const t of lib.tracks as { id: string; file: string; duration_s?: number }[]) {
  const p = path.join(folder, ".saics", "tracks", `${t.id}.json`);
  if (!fs.existsSync(p)) continue;
  const text = fs.readFileSync(p, "utf8");
  const b = parseBundle(text);
  const seconds = JSON.parse(text)?.track?.duration_s;
  if (!b || !(seconds > 0)) continue;
  songs++;
  const barT = barTimes(b, seconds);
  const starts = b.sections.map((s) => s.startBar);
  for (const target of targets) {
    const plan = planLength(barT, b.jumps, target, 0, 0.02 * target, starts) ?? planLength(barT, b.jumps, target, 0, 0.05 * target, starts);
    if (!plan || plan.jumps.length === 0) continue; // a straight play or a later start has no seam to judge
    rows.push({
      id: t.id, file: t.file, target, seconds: plan.seconds, segments: plan.segments,
      jumps: plan.jumps.map((j) => ({ from: j.fromBar, to: j.toBar, score: j.score, kind: j.kind })),
      barT,
    });
  }
}
fs.writeFileSync(path.join(out, "plans.json"), JSON.stringify(rows));
console.log(`${songs} songs, ${rows.length} plans with at least one jump`);
