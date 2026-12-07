/**
 * Fit to length's export (docs/features/01): the plan's segments rendered into one file, in this
 * browser. Seams are crossfaded over `fadeS` centred on the downbeat, as the player does (30 ms),
 * and the song's loudness gain is applied, so the file sounds as the song does in SAICS.
 */
export function renderPlan(channels: Float32Array[], sr: number, segments: [number, number][], fadeS = 0.03, gain = 1): Float32Array[] {
  const lens = segments.map(([a, b]) => Math.max(0, Math.round((b - a) * sr)));
  const total = lens.reduce((s, n) => s + n, 0);
  const H = Math.max(1, Math.round((fadeS * sr) / 2));
  return channels.map((src) => {
    const out = new Float32Array(total);
    let P = 0;
    segments.forEach(([a], k) => {
      const len = lens[k];
      const from = Math.round(a * sr);
      const lo = Math.max(0, k > 0 ? P - H : P);
      const hi = Math.min(total, k < segments.length - 1 ? P + len + H : P + len);
      for (let i = lo; i < hi; i++) {
        const s = from + (i - P);
        if (s < 0 || s >= src.length) continue;
        let w = 1;
        if (k > 0 && i < P + H) w *= (i - (P - H)) / (2 * H);
        if (k < segments.length - 1 && i >= P + len - H) w *= (P + len + H - i) / (2 * H);
        out[i] += src[s] * w * gain;
      }
      P += len;
    });
    if (segments.length && segments[0][0] > 0) {
      const F = Math.min(total, Math.round(0.008 * sr)); // starts mid-song: 8 ms fade-in, no click
      for (let i = 0; i < F; i++) out[i] *= i / F;
    }
    return out;
  });
}

/** 16-bit PCM WAV, interleaved. */
export function encodeWav(channels: Float32Array[], sr: number): Uint8Array<ArrayBuffer> {
  const ch = channels.length;
  const n = channels[0]?.length ?? 0;
  const bytes = new Uint8Array(44 + n * ch * 2);
  const v = new DataView(bytes.buffer);
  const text = (o: number, s: string) => [...s].forEach((c, i) => (bytes[o + i] = c.charCodeAt(0)));
  text(0, "RIFF");
  v.setUint32(4, 36 + n * ch * 2, true);
  text(8, "WAVE");
  text(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, ch, true);
  v.setUint32(24, sr, true);
  v.setUint32(28, sr * ch * 2, true);
  v.setUint16(32, ch * 2, true);
  v.setUint16(34, 16, true);
  text(36, "data");
  v.setUint32(40, n * ch * 2, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      const x = Math.max(-1, Math.min(1, channels[c][i]));
      v.setInt16(o, Math.round(x * 32767), true);
      o += 2;
    }
  }
  return bytes;
}

/** "Song (1m30s).wav", safe as a file name. */
export function lengthName(title: string, seconds: number): string {
  const s = Math.round(seconds);
  const safe = title.replace(/[\\/:*?"<>|]/g, "-").trim() || "song";
  return `${safe} (${Math.floor(s / 60)}m${String(s % 60).padStart(2, "0")}s).wav`;
}

/** If any sample would clip, turn the whole file down so the peak is 0.99 (no hard clipping). */
export function limitPeak(channels: Float32Array[]): void {
  let peak = 0;
  for (const c of channels) for (const x of c) peak = Math.max(peak, Math.abs(x));
  if (peak <= 0.99) return;
  const k = 0.99 / peak;
  for (const c of channels) for (let i = 0; i < c.length; i++) c[i] *= k;
}
