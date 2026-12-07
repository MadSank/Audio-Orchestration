/**
 * Forever analysis in the browser: a port of the phone's Lite.kt, which is itself a port of
 * engine/saics/lite.py with the parts of jumps.py and structure.py it uses. All three are checked
 * against engine/tests/golden/lite.json. Pure functions on arrays, for a Web Worker; never on the
 * audio thread.
 */
import { BUNDLE_SCHEMA, type Jump, type Section } from "../core/bundle";

export const BEAT_SR = 22050;
export const BEAT_FPS = 50;
export const N_MELS = 128;
export const CHUNK = 1500;
export const BORDER = 6;
const BEAT_FFT = 1024;
const BEAT_HOP = 441;
const FEAT_FFT = 4096;
const FEAT_HOP = 512;
const N_MFCC = 14;
const N_FEATS = 12 + 13 + 2;

// jumps.py
const CONTEXT_BARS = 4;
const MIN_JUMP_BARS = 16;
const PREFERRED_JUMP_S = 30.0;
const CTX_MIN = 0.2;
const STRONG_STRIPE = 0.7;
const LITE_CTX_MEAN = 0.62;
const PER_SECONDS = 20.0;
const ALIGN_BARS = 4;
const ALIGN_MARGIN = 0.04;
const SLOTS = 4;

/** Round half to even, as numpy's round and Java's Math.rint. */
function rint(x: number): number {
  const r = Math.round(x);
  return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}
const floorMod = (a: number, m: number) => ((a % m) + m) % m;

/** 44.1 kHz -> 22.05 kHz, as lite.halve (np.convolve "same", then every second sample). */
export function halve(y: Float32Array, length = y.length): Float32Array {
  const taps = 63;
  const h = new Float64Array(taps);
  let total = 0;
  for (let i = 0; i < taps; i++) {
    const n = i - (taps - 1) / 2;
    const x = Math.PI * n * 0.45;
    h[i] = (n === 0 ? 1 : Math.sin(x) / x) * 0.45 * (0.5 + 0.5 * Math.cos((2 * Math.PI * n) / (taps - 1)));
    total += h[i];
  }
  for (let i = 0; i < taps; i++) h[i] /= total;
  const half = (taps - 1) / 2;
  const out = new Float32Array(Math.trunc((length + 1) / 2));
  for (let o = 0; o < out.length; o++) {
    const c = o * 2;
    let acc = 0;
    for (let k = 0; k < taps; k++) {
      const j = c - half + k;
      if (j >= 0 && j < length) acc += y[j] * h[taps - 1 - k];
    }
    out[o] = acc;
  }
  return out;
}

class Fft {
  private cosT: Float64Array;
  private sinT: Float64Array;
  private rev: Int32Array;
  private re: Float64Array;
  private im: Float64Array;
  constructor(readonly n: number) {
    this.cosT = Float64Array.from({ length: n / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / n));
    this.sinT = Float64Array.from({ length: n / 2 }, (_, i) => Math.sin((2 * Math.PI * i) / n));
    const bits = Math.log2(n);
    this.rev = Int32Array.from({ length: n }, (_, i) => {
      let r = 0;
      for (let b = 0; b < bits; b++) r |= ((i >> b) & 1) << (bits - 1 - b);
      return r;
    });
    this.re = new Float64Array(n);
    this.im = new Float64Array(n);
  }

  /** |X[k]| of a real frame, k = 0..n/2. */
  magnitude(x: Float64Array, out: Float64Array) {
    const { n, re, im, rev, cosT, sinT } = this;
    for (let i = 0; i < n; i++) {
      re[i] = x[rev[i]];
      im[i] = 0;
    }
    for (let size = 2; size <= n; size *= 2) {
      const h = size / 2;
      const step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let j = 0; j < h; j++) {
          const c = cosT[j * step];
          const s = -sinT[j * step];
          const a = i + j;
          const b = a + h;
          const tr = re[b] * c - im[b] * s;
          const ti = re[b] * s + im[b] * c;
          re[b] = re[a] - tr;
          im[b] = im[a] - ti;
          re[a] += tr;
          im[a] += ti;
        }
      }
    }
    for (let k = 0; k <= n / 2; k++) out[k] = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
  }
}

/** Calls `frame` with each centred, reflect-padded, Hann-windowed frame's magnitudes. */
function stft(y: Float32Array, nFft: number, hop: number, frame: (f: number, mag: Float64Array) => void): number {
  const pad = nFft / 2;
  const frames = 1 + Math.trunc((y.length + 2 * pad - nFft) / hop);
  const win = Float64Array.from({ length: nFft }, (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / nFft));
  const fft = new Fft(nFft);
  const x = new Float64Array(nFft);
  const mag = new Float64Array(nFft / 2 + 1);
  const last = y.length - 1;
  for (let f = 0; f < frames; f++) {
    const start = f * hop - pad;
    for (let i = 0; i < nFft; i++) {
      let j = start + i;
      if (j < 0) j = -j; // reflect without repeating the edge, np.pad's mode="reflect"
      if (j > last) j = 2 * last - j;
      x[i] = j >= 0 && j <= last ? y[j] * win[i] : 0;
    }
    fft.magnitude(x, mag);
    frame(f, mag);
  }
  return frames;
}

const hzToMel = (f: number) => (f < 1000 ? (3 * f) / 200 : 15 + (27 * Math.log(Math.max(f, 1e-9) / 1000)) / Math.log(6.4));
const melToHz = (m: number) => (m < 15 ? (200 * m) / 3 : 1000 * 6.4 ** ((m - 15) / 27));

/** Sparse triangles: for each mel band, first bin and weights (torchaudio's norm=None). */
class MelBank {
  first: Int32Array;
  weights: Float64Array[] = [];
  constructor(nFft: number, sr: number, nMels: number, fMin: number, fMax: number) {
    const bins = nFft / 2 + 1;
    const lo = hzToMel(fMin);
    const hi = hzToMel(fMax);
    const pts = Float64Array.from({ length: nMels + 2 }, (_, i) => melToHz(lo + ((hi - lo) * i) / (nMels + 1)));
    this.first = new Int32Array(nMels);
    for (let m = 0; m < nMels; m++) {
      const w = Float64Array.from({ length: bins }, (_, k) => {
        const f = (k * sr) / nFft;
        return Math.max(0, Math.min((f - pts[m]) / (pts[m + 1] - pts[m]), (pts[m + 2] - f) / (pts[m + 2] - pts[m + 1])));
      });
      let a = w.findIndex((v) => v > 0);
      if (a < 0) a = 0;
      let b = a;
      for (let k = bins - 1; k >= 0; k--) if (w[k] > 0) { b = Math.max(k, a); break; }
      this.first[m] = a;
      this.weights.push(w.slice(a, b + 1));
    }
  }
  apply(spec: Float64Array, m: number): number {
    const w = this.weights[m];
    const a = this.first[m];
    let acc = 0;
    for (let i = 0; i < w.length; i++) acc += spec[a + i] * w[i];
    return acc;
  }
}

/** Beat This!'s input: rows of 128 values, flattened. */
export function logMel(y22: Float32Array): Float32Array {
  const bank = new MelBank(BEAT_FFT, BEAT_SR, N_MELS, 30, 11000);
  const pad = BEAT_FFT / 2;
  const frames = 1 + Math.trunc((y22.length + 2 * pad - BEAT_FFT) / BEAT_HOP);
  const out = new Float32Array(frames * N_MELS);
  const norm = 1 / Math.sqrt(BEAT_FFT);
  const spec = new Float64Array(BEAT_FFT / 2 + 1);
  stft(y22, BEAT_FFT, BEAT_HOP, (f, mag) => {
    for (let k = 0; k < spec.length; k++) spec[k] = mag[k] * norm;
    for (let m = 0; m < N_MELS; m++) out[f * N_MELS + m] = Math.log(1 + 1000 * bank.apply(spec, m));
  });
  return out;
}

export function chunkStarts(frames: number): number[] {
  const out: number[] = [];
  for (let s = -BORDER; s < frames - BORDER; s += CHUNK - 2 * BORDER) out.push(s);
  if (frames > CHUNK - 2 * BORDER) out[out.length - 1] = frames - (CHUNK - BORDER);
  return out;
}

export type ModelRun = (x: Float32Array, t: number) => [Float32Array, Float32Array] | Promise<[Float32Array, Float32Array]>;

/** The model over a whole song: `run` takes (T x 128 flattened, T) and gives (beat, downbeat)
 *  logits of length T. Overlaps keep the earlier chunk's prediction, as lite.frames_to_logits. */
export function framesToLogits(spect: Float32Array, run: (x: Float32Array, t: number) => [Float32Array, Float32Array]): [Float64Array, Float64Array] {
  const n = spect.length / N_MELS;
  const beat = new Float64Array(n).fill(-1000);
  const down = new Float64Array(n).fill(-1000);
  const starts = chunkStarts(n);
  for (let si = starts.length - 1; si >= 0; si--) {
    const { x, t, start } = chunkInput(spect, n, starts[si]);
    const [lb, ld] = run(x, t);
    keepChunk(beat, down, lb, ld, start, t, n);
  }
  return [beat, down];
}

/** The same, with a model that answers asynchronously (ONNX Runtime Web). */
export async function framesToLogitsAsync(spect: Float32Array, run: ModelRun): Promise<[Float64Array, Float64Array]> {
  const n = spect.length / N_MELS;
  const beat = new Float64Array(n).fill(-1000);
  const down = new Float64Array(n).fill(-1000);
  const starts = chunkStarts(n);
  for (let si = starts.length - 1; si >= 0; si--) {
    const { x, t, start } = chunkInput(spect, n, starts[si]);
    const [lb, ld] = await run(x, t);
    keepChunk(beat, down, lb, ld, start, t, n);
  }
  return [beat, down];
}

function chunkInput(spect: Float32Array, n: number, start: number) {
  const a = Math.max(start, 0);
  const b = Math.min(start + CHUNK, n);
  const left = Math.max(0, -start);
  const right = Math.max(0, Math.min(BORDER, start + CHUNK - n));
  const t = left + (b - a) + right;
  const x = new Float32Array(t * N_MELS);
  x.set(spect.subarray(a * N_MELS, b * N_MELS), left * N_MELS);
  return { x, t, start };
}

function keepChunk(beat: Float64Array, down: Float64Array, lb: Float32Array, ld: Float32Array, start: number, t: number, n: number) {
  const lo = start + BORDER;
  for (let i = 0; i < t - 2 * BORDER; i++) {
    const at = lo + i;
    if (at >= 0 && at < n) {
      beat[at] = lb[BORDER + i];
      down[at] = ld[BORDER + i];
    }
  }
}

/** Frames of maxima within ±3 frames with logit > 0; adjacent ones merge to their mean. */
export function peaks(logits: Float64Array): number[] {
  const out: number[] = [];
  let sum = 0;
  let count = 0;
  let prev = -10;
  for (let i = 0; i < logits.length; i++) {
    if (logits[i] <= 0) continue;
    let top = logits[i];
    for (let j = Math.max(0, i - 3); j <= Math.min(logits.length - 1, i + 3); j++) top = Math.max(top, logits[j]);
    if (logits[i] !== top) continue;
    if (count > 0 && i - prev > 1) {
      out.push(sum / count);
      sum = 0;
      count = 0;
    }
    sum += i;
    count++;
    prev = i;
  }
  if (count > 0) out.push(sum / count);
  return out;
}

/** (beat times, indices of the beats that are downbeats). */
export function beatsFromLogits(beat: Float64Array, down: Float64Array): [Float64Array, number[]] {
  const b = Float64Array.from(peaks(beat), (p) => p / BEAT_FPS);
  const d = peaks(down).map((p) => p / BEAT_FPS);
  if (b.length === 0) return [b, []];
  const idx = new Set<number>();
  for (const t of d) {
    let best = 0;
    for (let i = 0; i < b.length; i++) if (Math.abs(b[i] - t) < Math.abs(b[best] - t)) best = i;
    idx.add(best);
  }
  return [b, [...idx].sort((x, y) => x - y)];
}

// ── features ────────────────────────────────────────────────────────────────

export interface BeatFeatures { chroma: Float64Array[]; mfcc: Float64Array[]; onset: Float64Array; rms: Float64Array }

/** chroma[beat][12], mfcc[beat][13], onset[beat], rms[beat]. */
export function beatFeatures(y22: Float32Array, beats: Float64Array): BeatFeatures {
  const bins = FEAT_FFT / 2 + 1;
  const pitch = Int32Array.from({ length: bins }, (_, k) => {
    const f = (k * BEAT_SR) / FEAT_FFT;
    return f < 55 || f > 5000 ? -1 : floorMod(rint((12 * Math.log(f / 440)) / Math.log(2) + 9), 12);
  });
  const bank = new MelBank(FEAT_FFT, BEAT_SR, N_MELS, 0, BEAT_SR / 2);
  const dct = Array.from({ length: N_MFCC }, (_, k) =>
    Float64Array.from({ length: N_MELS }, (_, i) => Math.cos((Math.PI * k * (2 * i + 1)) / (2 * N_MELS)) * Math.sqrt(2 / N_MELS) * (k === 0 ? 1 / Math.sqrt(2) : 1)),
  );
  const pad = FEAT_FFT / 2;
  const frames = 1 + Math.trunc((y22.length + 2 * pad - FEAT_FFT) / FEAT_HOP);
  const data = new Float32Array(frames * N_FEATS);
  const power = new Float64Array(bins);
  const logmel = new Float64Array(N_MELS);
  const prev = new Float64Array(N_MELS);
  const chroma = new Float64Array(12);
  stft(y22, FEAT_FFT, FEAT_HOP, (f, mag) => {
    let total = 0;
    chroma.fill(0);
    for (let k = 0; k < bins; k++) {
      const p = mag[k] * mag[k];
      power[k] = p;
      total += p;
      if (pitch[k] >= 0) chroma[pitch[k]] += p;
    }
    let top = -Infinity;
    for (const c of chroma) top = Math.max(top, c);
    top += 1e-9;
    const o = f * N_FEATS;
    for (let c = 0; c < 12; c++) data[o + c] = chroma[c] / top;
    let flux = 0;
    for (let m = 0; m < N_MELS; m++) {
      logmel[m] = 10 * Math.log10(Math.max(bank.apply(power, m), 1e-10));
      if (f > 0) flux += Math.max(0, logmel[m] - prev[m]);
      prev[m] = logmel[m];
    }
    for (let c = 1; c < N_MFCC; c++) {
      let acc = 0;
      for (let m = 0; m < N_MELS; m++) acc += logmel[m] * dct[c][m];
      data[o + 11 + c] = acc;
    }
    data[o + 25] = flux / N_MELS;
    data[o + 26] = Math.sqrt(total) / FEAT_FFT;
  });
  const nb = beats.length;
  const edges = Int32Array.from({ length: nb + 1 }, (_, i) =>
    i === nb ? frames : Math.min(Math.max(rint((beats[i] * BEAT_SR) / FEAT_HOP), 0), frames),
  );
  const mean = Array.from({ length: nb }, (_, i) => {
    const out = new Float64Array(N_FEATS);
    const a = edges[i];
    const b = edges[i + 1];
    if (b > a) {
      for (let f = a; f < b; f++) for (let d = 0; d < N_FEATS; d++) out[d] += data[f * N_FEATS + d];
      for (let d = 0; d < N_FEATS; d++) out[d] /= b - a;
    }
    return out;
  });
  return {
    chroma: mean.map((m) => m.slice(0, 12)),
    mfcc: mean.map((m) => m.slice(12, 25)),
    onset: Float64Array.from(mean, (m) => m[25]),
    rms: Float64Array.from(mean, (m) => m[26]),
  };
}

/** BS.1770 integrated loudness at 44.1 kHz (lite.integrated_lufs); channels as Float32Arrays. */
export function integratedLufs(channels: Float32Array[]): number {
  const frames = channels[0]?.length ?? 0;
  const power = new Float64Array(frames);
  for (const src of channels.slice(0, 2)) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0, v1 = 0, v2 = 0;
    for (let i = 0; i < frames; i++) {
      const x = src[i];
      const y = 1.53084 * x - 2.6501 * x1 + 1.16927 * x2 + 1.66365 * y1 - 0.71265 * y2;
      x2 = x1; x1 = x; y2 = y1; y1 = y;
      const v = y - 2 * u1 + u2 + 1.98916 * v1 - 0.98919 * v2;
      u2 = u1; u1 = y; v2 = v1; v1 = v;
      power[i] += v * v;
    }
  }
  if (channels.length === 1) for (let i = 0; i < frames; i++) power[i] *= 2; // mono plays on both sides
  const win = Math.trunc(0.4 * 44100);
  const hop = Math.trunc(0.1 * 44100);
  if (frames < win) return -70;
  const cum = new Float64Array(frames + 1);
  for (let i = 0; i < frames; i++) cum[i + 1] = cum[i] + power[i];
  const blocks: number[] = [];
  for (let s = 0; s + win <= frames; s += hop) blocks.push((cum[s + win] - cum[s]) / win);
  const loud = (b: number) => -0.691 + 10 * Math.log10(b + 1e-12);
  const avg = (a: number[]) => a.reduce((s, v) => s + v, 0) / a.length;
  const keep = blocks.filter((b) => loud(b) > -70);
  if (!keep.length) return -70;
  const rel = -0.691 + 10 * Math.log10(avg(keep)) - 10;
  const kept = blocks.filter((b) => loud(b) > Math.max(rel, -70));
  return kept.length ? -0.691 + 10 * Math.log10(avg(kept)) : -70;
}

// ── structure.py ────────────────────────────────────────────────────────────

function votes(raw: Set<number>, lo: number, hi: number, m: number, strength: ArrayLike<number>): Float64Array {
  const v = new Float64Array(m);
  for (let i = Math.max(lo, 0); i < Math.min(hi, strength.length); i++) {
    if (raw.has(i)) v[i % m] += 1;
    v[i % m] += 0.01 * strength[i];
  }
  return v;
}

function argmax(x: ArrayLike<number>): number {
  let b = 0;
  for (let i = 0; i < x.length; i++) if (x[i] > x[b]) b = i;
  return b;
}

/** Never assumes 4/4: raw downbeats when consistent, else a tracked 4- (or clearly 3-) beat grid. */
export function regularizeDownbeats(raw: number[], nBeats: number, strength: ArrayLike<number>): number[] {
  if (raw.length >= 3) {
    const counts = new Map<number, number>();
    for (let i = 1; i < raw.length; i++) counts.set(raw[i] - raw[i - 1], (counts.get(raw[i] - raw[i - 1]) ?? 0) + 1);
    const gaps = raw.length - 1;
    const best = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    if (best[1] / gaps >= 0.9 && best[0] >= 3 && best[0] <= 7) return raw;
  }
  if (nBeats === 0) return [];
  const set = new Set(raw);
  const agree = (m: number) => {
    if (!raw.length) return 0;
    let top = -Infinity;
    for (let ph = 0; ph < m; ph++) top = Math.max(top, raw.filter((r) => floorMod(r - ph, m) === 0).length / raw.length);
    return top;
  };
  const m = agree(3) > agree(4) + 0.15 ? 3 : 4;
  const window = 8 * m;
  let pos = argmax(votes(set, 0, window, m, strength));
  const grid = [pos];
  for (;;) {
    let nxt = pos + m;
    if (nxt >= nBeats) break;
    const v = votes(set, nxt, nxt + window, m, strength);
    const best = argmax(v);
    if (best !== nxt % m && v[best] >= v[nxt % m] + 2) {
      const shift = floorMod(best - nxt, m);
      nxt = shift <= Math.trunc(m / 2) ? nxt + shift : nxt + shift - m;
      nxt = Math.max(nxt, pos + 2);
    }
    grid.push(nxt);
    pos = nxt;
  }
  return grid;
}

/** Each bar's beats resampled to 4 slots, so that order within the bar counts. */
function barSlots(beatFeats: Float64Array[], downbeats: number[]): Float64Array[] {
  const nb = beatFeats.length;
  const out: Float64Array[] = [];
  for (let i = 0; i < downbeats.length - 1; i++) {
    const a = downbeats[i];
    const b = downbeats[i + 1];
    if (b <= a || b > nb) continue;
    const d = beatFeats[a].length;
    const row = new Float64Array(SLOTS * d);
    for (let s = 0; s < SLOTS; s++) row.set(beatFeats[rint(a + ((b - 1 - a) * s) / (SLOTS - 1))], s * d);
    out.push(row);
  }
  return out;
}

export function standardize(x: Float64Array[]): Float64Array[] {
  const n = x.length;
  const d = x[0].length;
  const mean = new Float64Array(d);
  const std = new Float64Array(d);
  for (const r of x) for (let j = 0; j < d; j++) mean[j] += r[j] / n;
  for (const r of x) for (let j = 0; j < d; j++) std[j] += (r[j] - mean[j]) ** 2 / n;
  return x.map((r) => {
    const z = Float64Array.from(r, (v, j) => (v - mean[j]) / (Math.sqrt(std[j]) + 1e-9));
    let norm = 0;
    for (const v of z) norm += v * v;
    norm = Math.sqrt(norm) + 1e-9;
    for (let j = 0; j < d; j++) z[j] /= norm;
    return z;
  });
}

function selfSimilarity(x: Float64Array[]): Float64Array[] {
  const z = standardize(x);
  const n = z.length;
  const ssm = Array.from({ length: n }, () => new Float64Array(n));
  for (let i = 0; i < n; i++) for (let j = i; j < n; j++) {
    let acc = 0;
    for (let k = 0; k < z[i].length; k++) acc += z[i][k] * z[j][k];
    ssm[i][j] = acc;
    ssm[j][i] = acc;
  }
  return ssm;
}

function percentile(values: ArrayLike<number>, q: number): number {
  if (!values.length) return 0;
  const s = Float64Array.from(values).sort();
  const p = (q / 100) * (s.length - 1);
  const lo = Math.floor(p);
  const hi = Math.min(lo + 1, s.length - 1);
  return s[lo] + (s[hi] - s[lo]) * (p - lo);
}

/** Novelty segmentation; repeat groups by aligned diagonal similarity. */
function sectionsFromBars(ssm: Float64Array[], n: number, minLen = 4, kernel = 8): Section[] {
  if (n < 2 * minLen) return [{ startBar: 0, endBar: Math.max(1, n), group: 0 }];
  const half = Math.trunc(Math.min(kernel, Math.trunc(n / 2)) / 2);
  const size = 2 * half;
  const sgn = Float64Array.from({ length: size }, (_, i) => Math.sign(i - half + 0.5));
  const taper = Float64Array.from({ length: size }, (_, i) => {
    const t = i - half + 0.5;
    return Math.exp(-(t * t) / (2 * (half / 2) * (half / 2)));
  });
  const nov = Float64Array.from({ length: n }, (_, i) => {
    let acc = 0;
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      // np.pad(ssm, half, mode="edge") read at (i + r, i + c)
      const a = Math.min(Math.max(i + r - half, 0), n - 1);
      const b = Math.min(Math.max(i + c - half, 0), n - 1);
      acc += ssm[a][b] * sgn[r] * sgn[c] * taper[r] * taper[c];
    }
    return Math.max(acc, 0);
  });
  const thr = percentile(nov, 70);
  const bounds = [0];
  const order = Array.from({ length: n }, (_, i) => i).sort((a, b) => nov[b] - nov[a]);
  for (const i of order) {
    if (nov[i] < thr) break;
    if (bounds.every((b) => Math.abs(i - b) >= minLen) && n - i >= minLen) bounds.push(i);
  }
  bounds.sort((a, b) => a - b);
  bounds.push(n);
  const segs: [number, number][] = [];
  for (let i = 0; i < bounds.length - 1; i++) if (bounds[i + 1] > bounds[i]) segs.push([bounds[i], bounds[i + 1]]);
  const groups: number[] = [];
  segs.forEach(([a, b], i) => {
    let g: number | null = null;
    for (let j = 0; j < i; j++) {
      const [c, d] = segs[j];
      const len = Math.min(b - a, d - c);
      if (len < 2) continue;
      let acc = 0;
      for (let t = 0; t < len; t++) acc += ssm[a + t][c + t];
      if (acc / len >= 0.45 && Math.abs(b - a - (d - c)) <= Math.max(2, Math.trunc(len / 2))) {
        g = groups[j];
        break;
      }
    }
    groups.push(g ?? (groups.length ? Math.max(...groups) + 1 : 0));
  });
  return segs.map(([a, b], i) => ({ startBar: a, endBar: b, group: groups[i] }));
}

// ── jumps.py, without a vocal stem ──────────────────────────────────────────

function colCos(x: Float64Array[], a: number, b: number): number {
  let num = 0, na = 0, nb = 0;
  const u = x[a];
  const v = x[b];
  for (let k = 0; k < u.length; k++) {
    num += u[k] * v[k];
    na += u[k] * u[k];
    nb += v[k] * v[k];
  }
  return num / (Math.sqrt(na) * Math.sqrt(nb) + 1e-9);
}

/** The bar offset that aligns the mix chroma clearly better, else 0. Corrects, never vetoes. */
function bestAlignment(chroma: Float64Array[], db: number[], a: number, b: number): number {
  const gaps = Array.from({ length: Math.max(0, db.length - 1) }, (_, i) => db[i + 1] - db[i]).sort((x, y) => x - y);
  const bpb = !gaps.length ? 4 : gaps.length % 2 === 1 ? gaps[gaps.length >> 1] : Math.trunc((gaps[gaps.length / 2 - 1] + gaps[gaps.length / 2]) / 2);
  const w = CONTEXT_BARS * bpb;
  const nBeats = chroma.length;
  if (a >= db.length) return 0;
  const aa = db[a];
  if (aa - w < 0 || aa + w > nBeats) return 0;
  const s = new Map<number, number>();
  for (let k = -ALIGN_BARS; k <= ALIGN_BARS; k++) {
    const bk = b + k;
    if (bk < 0 || bk >= db.length) continue;
    const bb = db[bk];
    if (bb - w < 0 || bb + w > nBeats || Math.abs(bb - aa) < Math.trunc((MIN_JUMP_BARS * bpb) / 2)) continue;
    let acc = 0;
    for (let t = -w; t < w; t++) acc += colCos(chroma, aa + t, bb + t);
    s.set(k, acc / (2 * w));
  }
  const zero = s.get(0);
  if (zero === undefined) return 0;
  let k = 0;
  let top = -Infinity;
  for (const [key, v] of s) if (v > top) { top = v; k = key; }
  if (k === 0 || top - zero < ALIGN_MARGIN) return 0;
  const rivals = [-2, -1, 1, 2].map((d) => s.get(k + d)).filter((v): v is number => v !== undefined);
  if (rivals.length && top - Math.max(...rivals) < ALIGN_MARGIN / 2) return 0;
  return k;
}

interface Cand { score: number; a: number; b: number }

function findJumps(ssm: Float64Array[], n: number, sections: Section[], downbeats: number[], barT: Float64Array, energy: Float64Array, chroma: Float64Array[], duration: number): Jump[] {
  if (n < 2 * MIN_JUMP_BARS || !sections.length) return [];
  const sec = new Int32Array(n).fill(-1);
  sections.forEach((s, k) => { for (let b = s.startBar; b < Math.min(s.endBar, n); b++) sec[b] = k; });
  const count = new Map<number, number>();
  const labels = sections.map((s) => {
    const c = (count.get(s.group) ?? 0) + 1;
    count.set(s.group, c);
    return `${String.fromCharCode(65 + (s.group % 26))}${c}`;
  });
  const secLen = sections.map((s) => s.endBar - s.startBar);
  const label = (bar: number) => {
    const k = bar >= 0 && bar < n ? sec[bar] : -1;
    return k >= 0 ? `${labels[k]}:${bar - sections[k].startBar + 1}` : `end:${bar}`;
  };

  const scored: Cand[] = [];
  const seen = new Set<string>();
  for (let a = CONTEXT_BARS; a < n - CONTEXT_BARS; a++) {
    for (let b = CONTEXT_BARS; b < n - CONTEXT_BARS; b++) {
      const dist = Math.abs(a - b);
      if (dist < MIN_JUMP_BARS || sec[a] === sec[b] || sec[a] < 0 || sec[b] < 0) continue;
      if (dist < Math.max(secLen[sec[a]], secLen[sec[b]])) continue;
      let sum = 0;
      let lo = Infinity;
      for (let t = -CONTEXT_BARS; t < CONTEXT_BARS; t++) {
        const v = ssm[a + t][b + t];
        sum += v;
        lo = Math.min(lo, v);
      }
      const m = sum / (2 * CONTEXT_BARS);
      const same = sections[sec[a]].group === sections[sec[b]].group;
      if (lo < CTX_MIN || m < (same ? LITE_CTX_MEAN : Math.max(LITE_CTX_MEAN, STRONG_STRIPE))) continue;
      // The order matters, as in jumps.py: a target moved onto an earlier pair's is dropped.
      const b2 = b + bestAlignment(chroma, downbeats, a, b);
      const key = `${a},${b2}`;
      if (seen.has(key) || b2 < 0 || b2 >= n || Math.abs(a - b2) < MIN_JUMP_BARS || sec[b2] === sec[a]) continue;
      seen.add(key);
      const distS = Math.abs(barT[b2] - barT[a]);
      const step = Math.abs(energy[a] - energy[b2]);
      const score = 0.45 * m + 0.15 * lo + 0.2 + 0.1 * Math.min(1, distS / PREFERRED_JUMP_S) + 0.1 * (1 - Math.min(1, 3 * step));
      scored.push({ score, a, b: b2 });
    }
  }
  const order = (x: Cand, y: Cand) => y.score - x.score || y.a - x.a || y.b - x.b;
  const best = new Map<number, Cand>();
  for (const c of [...scored].sort(order)) if (!best.has(c.a)) best.set(c.a, c);
  const keep = Math.max(2, Math.trunc(duration / PER_SECONDS));
  const chosen: Cand[] = [];
  for (const c of [...best.values()].sort(order)) {
    if (chosen.some((o) => Math.abs(c.a - o.a) < 4)) continue;
    chosen.push(c);
    if (chosen.length >= keep) break;
  }
  return chosen.sort((x, y) => x.a - y.a).map((c) => ({ fromBar: c.a, toBar: c.b, score: c.score, kind: "repeat", label: `${label(c.a)} → ${label(c.b)}` }));
}

function outroBar(sections: Section[], nBars: number): number {
  if (sections.length >= 3) {
    const last = sections[sections.length - 1];
    if (sections.filter((s) => s.group === last.group).length === 1) return last.startBar;
  }
  return nBars;
}

/** Per bar, what portals between songs compare (portals.load_song): kept beside the bundle. */
export interface BarWalk { bars: Float64Array[]; chroma: Float64Array[]; energy: Float64Array; barT: number[]; beatsPerBar: number }

export interface Result { beats: Float64Array; downbeats: number[]; sections: Section[]; jumps: Jump[]; outroBar: number; walk?: BarWalk; beatChroma?: Float64Array[] }

/** Bundle fields from audio and a beat list (lite.analyse). */
export function analyse(y22: Float32Array, duration: number, beats: Float64Array, rawDown: number[]): Result {
  if (beats.length < 8) return { beats, downbeats: [], sections: [], jumps: [], outroBar: 0 };
  const f = beatFeatures(y22, beats);
  const downbeats = regularizeDownbeats(rawDown, beats.length, f.onset);
  let top = -Infinity;
  for (const v of f.onset) top = Math.max(top, v);
  top += 1e-9;
  const beatFeats = Array.from({ length: beats.length }, (_, i) =>
    Float64Array.from({ length: 26 }, (_, d) => (d < 12 ? f.chroma[i][d] : d < 25 ? f.mfcc[i][d - 12] / 10 : f.onset[i] / top)),
  );
  const bars = barSlots(beatFeats, downbeats);
  const n = bars.length;
  if (n === 0) return { beats, downbeats, sections: [], jumps: [], outroBar: 0 };
  const ssm = selfSimilarity(bars);
  const sections = sectionsFromBars(ssm, n);
  const barRms = Float64Array.from({ length: n }, (_, i) => {
    const a = downbeats[i];
    const b = downbeats[i + 1];
    let acc = 0;
    for (let t = a; t < b; t++) acc += f.rms[t];
    return acc / Math.max(1, b - a);
  });
  const ref = percentile(barRms, 95);
  const energy = Float64Array.from(barRms, (v) => Math.min(Math.max(v / (ref + 1e-9), 0), 1));
  const barT = Float64Array.from({ length: n + 1 }, (_, i) => (i < downbeats.length ? beats[downbeats[i]] : duration));
  const jumps = findJumps(ssm, n, sections, downbeats, barT, energy, f.chroma, duration);
  const chroma = Array.from({ length: n }, (_, i) => {
    const c = new Float64Array(12);
    const a = downbeats[i];
    const b = downbeats[i + 1];
    for (let t = a; t < b; t++) for (let k = 0; k < 12; k++) c[k] += f.chroma[t][k] / (b - a);
    let norm = 0;
    for (const v of c) norm += v * v;
    norm = Math.sqrt(norm) + 1e-9;
    return c.map((v) => v / norm);
  });
  const gaps = downbeats.slice(1).map((d, i) => d - downbeats[i]).sort((x, y) => x - y);
  const beatsPerBar = gaps.length ? gaps[gaps.length >> 1] : 4;
  const walk: BarWalk = { bars, chroma, energy, barT: Array.from(barT), beatsPerBar };
  return { beats, downbeats, sections, jumps, outroBar: outroBar(sections, n), walk, beatChroma: f.chroma };
}

/** As a `saics.analysis/9` bundle, with the fields parseBundle reads (Lite.toJson). */
export function toJson(r: Result, lufs: number, duration: number, extra: { tempo?: { bpm: number; stable: boolean }; key?: { tonic: string; mode: string; camelot: string; confidence: number } } = {}): string {
  const ibi: number[] = [];
  for (let i = 1; i < r.beats.length; i++) ibi.push(r.beats[i] - r.beats[i - 1]);
  ibi.sort((a, b) => a - b);
  const bpm = extra.tempo?.bpm ?? (ibi.length ? 60 / ibi[ibi.length >> 1] : 0);
  return JSON.stringify({
    schema: BUNDLE_SCHEMA,
    source: "web",
    duration_s: duration,
    beats: Array.from(r.beats, (b) => Math.round(b * 10000) / 10000),
    downbeats: r.downbeats,
    sections: r.sections.map((s) => ({ start_bar: s.startBar, end_bar: s.endBar, group: s.group })),
    jumps: r.jumps.map((j) => ({ from_bar: j.fromBar, to_bar: j.toBar, score: j.score, kind: j.kind, label: j.label })),
    outro_bar: r.outroBar,
    loopable: true,
    loudness: { integrated_lufs: lufs, gain_db: -14 - lufs },
    tempo: { bpm, stable: extra.tempo?.stable ?? false },
    ...(extra.key ? { key: extra.key } : {}),
    meter: { beats_per_bar: r.walk?.beatsPerBar ?? 4 },
    bar_energy: r.walk ? Array.from(r.walk.energy, (e) => Math.round(e * 1000) / 1000) : [],
  });
}
