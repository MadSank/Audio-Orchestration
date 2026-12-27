/**
 * Portals between songs, worked out in the browser: a port of engine/saics/portals.py (with the
 * key and tempo helpers of structure.py and the Jukebox index of jukebox.py), for songs analysed
 * on the device. The device has no vocal stem, no break detector and no seam measurements, so,
 * like the phone's Lite analysis, it runs portals.py's rules with those inputs absent: sections are
 * never "verse", and level steps come from bar energy. Where somebody sings it hears by itself (singing.ts).
 * Checked against engine/tests/golden/portals_web.json.
 */
import type { Jump } from "../core/bundle";
import { GRAPH_SCHEMA } from "../core/mixWalk";
import { JUKEBOX_SCHEMA } from "../core/jukebox";
import { standardize } from "./lite";

const TEMPO_TOL = 0.05;
const CTX = 4;
const HARM_MIN = 0.72;
const SIM_MIN = 0.12;
const SCORE_MIN = 0.6;
const MIN_EXIT_S = 30;
const MIN_LAND_LEFT_S = 60;
const PER_SONG = 16;
const PER_TARGET = 3;
const EXIT_SPACING = 4;
const NO_BACK_TAIL_S = 60;
const SING_MAX = 0.1; // singing.SING_MAX: likelier than this to be sung across the seam, and no portal there

const PAIR_PREF: Record<string, number> = {
  "chorus,chorus": 1, "break,intro": 1, "break,break": 1, "break,chorus": 0.8, "verse,verse": 0.7,
  "inst,inst": 0.7, "intro,intro": 0.6, "verse,chorus": 0.5, "chorus,verse": 0.3,
};

export interface RawSection { start_bar: number; end_bar: number; group: number }

/** What a song needs to take part in portals: kept per song after its analysis. */
export interface WalkInput {
  id: string;
  file: string;
  group: string;
  bpm: number;
  camelot: string;
  meter: number;
  stable: boolean;
  barT: number[]; // n + 1 bar starts, the last at the song's end
  bars: Float64Array[]; // bar-slot features
  chroma: Float64Array[]; // unit bar chroma
  energy: Float64Array;
  sections: RawSection[];
  sung?: number[]; // how likely the beat before each bar is sung (singing.ts); missing: not known
}

export interface WalkSong extends WalkInput {
  n: number;
  x: Float64Array[];
  kinds: string[];
  barKind: string[];
  phrase: Set<number>;
  exits: number[];
  lands: number[];
  entries: number[];
}

export const walkable = (file: string) => !file.toLowerCase().includes("lofi vhs");

/** Same key, a neighbour on the wheel (±1, same letter), or the relative major/minor. */
export function camelotCompatible(a: string, b: string): boolean {
  if (!a || !b) return false;
  const na = parseInt(a.slice(0, -1), 10);
  const nb = parseInt(b.slice(0, -1), 10);
  if (a.slice(-1) === b.slice(-1)) return [0, 1, 11].includes((((na - nb) % 12) + 12) % 12);
  return na === nb;
}

export const tempoClose = (a: number, b: number, tol = TEMPO_TOL) => a > 0 && b > 0 && Math.abs(a - b) / Math.min(a, b) <= tol;

function median(x: ArrayLike<number>): number {
  const s = Float64Array.from(x).sort();
  if (!s.length) return 0;
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
const round = (x: number, d: number) => Math.round(x * 10 ** d) / 10 ** d;

/** Functional label per section from repeats and energy (portals.section_kinds, no vocals or breaks). */
export function sectionKinds(sections: RawSection[], energy: Float64Array): string[] {
  const n = energy.length;
  if (!sections.length) return [];
  const groups = new Map<number, RawSection[]>();
  for (const s of sections) groups.set(s.group, [...(groups.get(s.group) ?? []), s]);
  const mean = (s: RawSection) => {
    const end = Math.min(s.end_bar, n);
    if (end <= s.start_bar) return 0;
    let acc = 0;
    for (let b = s.start_bar; b < end; b++) acc += energy[b];
    return acc / (end - s.start_bar);
  };
  const typical = n ? median(energy) : 0;
  const rep = new Map<number, number>();
  for (const [gid, ss] of groups) if (ss.length >= 2) rep.set(gid, ss.reduce((a, s) => a + mean(s), 0) / ss.length);
  const top = Math.max(0, ...rep.values());
  const chorus = new Set([...rep].filter(([, e]) => e >= 0.92 * top && e >= typical * 0.95).map(([gid]) => gid));
  return sections.map((s, k) => {
    const e = mean(s);
    const repeats = groups.get(s.group)!.length >= 2;
    if (k === 0 && !repeats && s.end_bar - s.start_bar <= 16 && e < typical * 1.1) return "intro";
    if (k === sections.length - 1 && !repeats) return "outro";
    if (e < 0.55 * typical) return "break";
    if (chorus.has(s.group)) return "chorus";
    return "inst";
  });
}

export function makeWalkSong(t: WalkInput): WalkSong {
  const n = t.bars.length;
  const kinds = sectionKinds(t.sections, t.energy);
  const barKind = new Array<string>(n).fill("inst");
  const phrase = new Set<number>();
  t.sections.forEach((s, i) => {
    for (let b = s.start_bar; b < Math.min(s.end_bar, n); b++) {
      barKind[b] = kinds[i];
      if ((b - s.start_bar) % 4 === 0) phrase.add(b);
    }
  });
  const ph = [...phrase].sort((x, y) => x - y);
  const end = t.barT[t.barT.length - 1];
  const inner = ph.filter((p) => p >= CTX && p < n - CTX && (t.sung?.[p] ?? 0) <= SING_MAX);
  const exits = inner.filter((p) => t.barT[p] >= MIN_EXIT_S);
  const lands = inner.filter((p) => end - t.barT[p] >= MIN_LAND_LEFT_S);
  const entries: number[] = [];
  t.sections.forEach((s, i) => {
    if (kinds[i] === "chorus" && end - t.barT[s.start_bar] >= MIN_LAND_LEFT_S && !entries.includes(s.start_bar)) entries.push(s.start_bar);
  });
  entries.push(0);
  return { ...t, n, x: n ? standardize(t.bars) : [], kinds, barKind, phrase, exits, lands, entries: entries.slice(0, 6) };
}

export const compatible = (a: WalkSong, b: WalkSong) =>
  a.id !== b.id && a.stable && b.stable && a.meter === b.meter && tempoClose(a.bpm, b.bpm) && camelotCompatible(a.camelot, b.camelot);

export interface Cand { score: number; fromBar: number; toBar: number; context: number; harmony: number }

const dot = (u: Float64Array, v: Float64Array) => {
  let s = 0;
  for (let k = 0; k < u.length; k++) s += u[k] * v[k];
  return s;
};

/** Scored portals a -> b, best first (portals.match_pair). */
export function matchPair(a: WalkSong, b: WalkSong): Cand[] {
  if (!a.exits.length || !b.lands.length) return [];
  const out: Cand[] = [];
  for (const fa of a.exits) {
    for (const tb of b.lands) {
      let sim = 0, harm = 0, lo = Infinity;
      for (let k = -CTX; k < CTX; k++) {
        sim += dot(a.x[fa + k], b.x[tb + k]);
        const h = dot(a.chroma[fa + k], b.chroma[tb + k]);
        harm += h;
        lo = Math.min(lo, h);
      }
      const mSim = sim / (2 * CTX);
      const mHarm = harm / (2 * CTX);
      const step = Math.abs(a.energy[fa] - b.energy[tb]);
      const ka = a.barKind[fa];
      const kb = b.barKind[tb];
      const pref = PAIR_PREF[`${ka},${kb}`] ?? 0;
      // The silence of a break carries the change: harmony and timbre matter less there.
      const relaxed = ka === "break" && ["intro", "break", "chorus"].includes(kb);
      if (!relaxed && (mHarm < HARM_MIN || mSim < SIM_MIN)) continue;
      let score = 0.3 * Math.min(1, Math.max(0, mSim) / 0.5) + 0.3 * Math.max(0, mHarm) + 0.1 * Math.max(0, lo) + 0.2 * pref + 0.1 * (1 - Math.min(1, 3 * step));
      if (relaxed) score = Math.max(score, 0.62 + 0.2 * pref);
      if (score < SCORE_MIN) continue;
      out.push({ score, fromBar: fa, toBar: tb, context: mSim, harmony: mHarm });
    }
  }
  // Python sorts the tuples (score, from, to, ctx, harm) in reverse.
  return out.sort((x, y) => y.score - x.score || y.fromBar - x.fromBar || y.toBar - x.toBar || y.context - x.context || y.harmony - x.harmony);
}

export interface Edge { fromBar: number; to: string; toBar: number; score: number }

/** Per song: PER_TARGET per target, EXIT_SPACING between exits, PER_SONG in all (portals.prune). */
export function prune<T extends Edge>(cands: T[]): T[] {
  const kept: T[] = [];
  const perTarget = new Map<string, number>();
  const used = new Map<string, number[]>();
  for (const c of [...cands].sort((x, y) => y.score - x.score)) {
    if ((perTarget.get(c.to) ?? 0) >= PER_TARGET) continue;
    if ((used.get(c.to) ?? []).some((x) => Math.abs(c.fromBar - x) < EXIT_SPACING)) continue;
    perTarget.set(c.to, (perTarget.get(c.to) ?? 0) + 1);
    used.set(c.to, [...(used.get(c.to) ?? []), c.fromBar]);
    kept.push(c);
    if (kept.length >= PER_SONG) break;
  }
  return kept.sort((x, y) => x.fromBar - y.fromBar);
}

/** `.saics/portals.json` (saics.portals/2) for the songs analysed on this device. */
export function buildGraph(songs: WalkSong[]): string {
  const byId = new Map(songs.map((s) => [s.id, s]));
  const kept = new Map<string, (Edge & { pair: string; context: number; harmony: number; sameGroup: boolean })[]>();
  for (const a of songs) {
    const edges: (Edge & { pair: string; context: number; harmony: number; sameGroup: boolean })[] = [];
    for (const b of songs) {
      if (!compatible(a, b) || !walkable(b.file)) continue;
      for (const c of matchPair(a, b)) {
        edges.push({
          fromBar: c.fromBar, to: b.id, toBar: c.toBar, score: round(c.score, 4), pair: `${a.barKind[c.fromBar]} → ${b.barKind[c.toBar]}`,
          context: round(c.context, 3), harmony: round(c.harmony, 3), sameGroup: !!a.group && a.group === b.group,
        });
      }
    }
    kept.set(a.id, prune(edges));
  }
  const index = new Set<string>();
  for (const [sid, es] of kept) for (const e of es) index.add(`${sid}|${e.fromBar}|${e.to}|${e.toBar}`);
  const tracks: Record<string, unknown> = {};
  for (const s of songs) {
    tracks[s.id] = {
      file: s.file, group: s.group, bpm: round(s.bpm, 2), camelot: s.camelot, sections: s.kinds, bars: s.n,
      entries: s.entries, break_exits: [], level_out: [], level_in: [], walkable: walkable(s.file),
      portals: kept.get(s.id)!.map((e) => ({
        from_bar: e.fromBar, to: e.to, to_bar: e.toBar, score: e.score, pair: e.pair, context: e.context, harmony: e.harmony,
        same_group: e.sameGroup, two_way: index.has(`${e.to}|${e.toBar}|${s.id}|${e.fromBar}`) && byId.has(e.to), offset_ms: 0,
      })),
    };
  }
  return JSON.stringify({ schema: GRAPH_SCHEMA, generated: new Date().toISOString().slice(0, 19), tracks });
}

/** `.saics/jukebox.json` (jukebox.write_index): where each song's final stretch starts. */
export function jukeboxIndex(songs: WalkSong[], jumps: Jump[][], outro: (number | null)[] = []): string {
  const tracks: Record<string, unknown> = {};
  songs.forEach((t, i) => {
    const n = t.n;
    const out = outro[i] || n;
    const back = (jumps[i] ?? []).filter((j) => j.toBar < j.fromBar && j.fromBar <= out);
    const rep = back.filter((j) => j.kind === "repeat").map((j) => j.fromBar);
    const brk = back.filter((j) => j.kind === "break").map((j) => j.fromBar);
    const lastBack = rep.length ? Math.max(...rep) : brk.length ? Math.max(...brk) : null;
    let finalFrom = 0;
    if (lastBack !== null) finalFrom = Math.min(lastBack + 1, n);
    else {
      const start = t.barT[n] - NO_BACK_TAIL_S;
      const b = t.barT.findIndex((x, k) => k < n && x >= start);
      finalFrom = b < 0 ? 0 : b;
    }
    const isPhrase = (b: number) => b === 0 || t.sections.some((s) => b >= s.start_bar && b < s.end_bar && (b - s.start_bar) % 4 === 0);
    let cutAt = n;
    for (let b = finalFrom; b < out; b++) if (isPhrase(b)) cutAt = b;
    tracks[t.id] = { final_from: finalFrom, cut_at: cutAt, bar_s: round((t.barT[n] - t.barT[0]) / Math.max(1, n), 4) };
  });
  return JSON.stringify({ schema: JUKEBOX_SCHEMA, generated: new Date().toISOString().slice(0, 19), tracks });
}

// ── tempo and key (structure.py) ────────────────────────────────────────────

/** Stable: ≥ 90% of 16-beat windows within 4% of the median (structure.tempo_from_beats). */
export function tempoFromBeats(beats: Float64Array): { bpm: number; stable: boolean; confidence: number } {
  const ibi = Float64Array.from({ length: Math.max(0, beats.length - 1) }, (_, i) => beats[i + 1] - beats[i]);
  if (ibi.length < 4) return { bpm: 0, stable: false, confidence: 0 };
  const med = median(ibi);
  const win = ibi.length >= 16 ? 16 : ibi.length;
  const local: number[] = [];
  for (let i = 0; i <= ibi.length - win; i += win >> 1) local.push(median(ibi.subarray(i, i + win)));
  const within = local.filter((l) => Math.abs(l / med - 1) <= 0.04).length / local.length;
  return { bpm: round(60 / med, 2), stable: within >= 0.9, confidence: round(within, 3) };
}

const PITCHES = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const KK_MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const KK_MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const TP_MAJOR = [5.0, 2.0, 3.5, 2.0, 4.5, 4.0, 2.0, 4.5, 2.0, 3.5, 1.5, 4.0];
const TP_MINOR = [5.0, 2.0, 3.5, 4.5, 2.0, 4.0, 2.0, 4.5, 3.5, 2.0, 1.5, 4.0];
const CAMELOT_MAJOR = [8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1];
const CAMELOT_MINOR = [5, 12, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10];

function z(x: number[]): number[] {
  const m = x.reduce((a, v) => a + v, 0) / x.length;
  const sd = Math.sqrt(x.reduce((a, v) => a + (v - m) ** 2, 0) / x.length);
  return x.map((v) => (v - m) / (sd + 1e-9));
}
const roll = (p: number[], t: number) => p.map((_, i) => p[(((i - t) % 12) + 12) % 12]);

/** The song's key from beat chroma (structure.key_from_chroma, without the bass check). */
export function keyFromChroma(chromaPerBeat: Float64Array[]): { tonic: string; mode: string; camelot: string; confidence: number } {
  const prof = new Array(12).fill(0);
  for (const c of chromaPerBeat) {
    const top = Math.max(...c) + 1e-9;
    for (let k = 0; k < 12; k++) prof[k] += c[k] / top / chromaPerBeat.length;
  }
  const c = z(prof);
  const scores: [number, number, string][] = [];
  for (const [mode, profs] of [["major", [KK_MAJOR, TP_MAJOR]], ["minor", [KK_MINOR, TP_MINOR]]] as const) {
    for (let t = 0; t < 12; t++) {
      const r = profs.reduce((acc, pr) => acc + z(roll(pr, t)).reduce((s, v, i) => s + v * c[i], 0) / 12, 0) / profs.length;
      scores.push([r, t, mode]);
    }
  }
  scores.sort((x, y) => y[0] - x[0] || y[1] - x[1] || (y[2] > x[2] ? 1 : y[2] < x[2] ? -1 : 0));
  const [best, tonic, mode] = scores[0];
  const second = scores.find((s) => s[1] !== tonic || s[2] !== mode)![0];
  const num = (mode === "major" ? CAMELOT_MAJOR : CAMELOT_MINOR)[tonic];
  return {
    tonic: PITCHES[tonic], mode, camelot: `${num}${mode === "major" ? "B" : "A"}`,
    confidence: round(Math.max(0, Math.min(1, (best - second) * 4 + Math.max(0, best) * 0.5)), 3),
  };
}
