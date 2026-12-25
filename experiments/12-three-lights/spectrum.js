// How a song sounds all the way along, worked out once.
export const N = 3072, K = 72, BANDS = K / 2;
/** How loud each band is at N moments, 0 to 1. */
export function spectrum(samples, sr, seconds) {
  const F = 1024, out = new Float32Array(N * BANDS), re = new Float32Array(F), im = new Float32Array(F), win = Float32Array.from({ length: F }, (_, i) => 0.5 - 0.5 * Math.cos((i / F) * 2 * Math.PI)), rev = Uint16Array.from({ length: F }, (_, i) => { let r = 0; for (let b = 0; b < 10; b++) r |= ((i >> b) & 1) << (9 - b); return r; });
  const cos = Float32Array.from({ length: F / 2 }, (_, i) => Math.cos((2 * Math.PI * i) / F)), sin = Float32Array.from({ length: F / 2 }, (_, i) => -Math.sin((2 * Math.PI * i) / F)), edge = Array.from({ length: BANDS + 1 }, (_, b) => Math.round(1 + 340 ** (b / BANDS)) + b * 0.4 | 0);
  for (let n = 0; n < N; n++) {
    const at = Math.floor((n / N) * seconds * sr); for (let i = 0; i < F; i++) { re[rev[i]] = (samples[at + i] ?? 0) * win[i]; im[i] = 0; }
    for (let size = 2; size <= F; size *= 2) { const h = size / 2, step = F / size; for (let i = 0; i < F; i += size) for (let j = 0; j < h; j++) { const a = i + j, b = a + h, c = cos[j * step], s = sin[j * step], x = re[b] * c - im[b] * s, y = re[b] * s + im[b] * c; re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y; } }
    for (let b = 0; b < BANDS; b++) { let m = 0; for (let q = edge[b]; q < Math.max(edge[b] + 1, edge[b + 1]); q++) m = Math.max(m, Math.hypot(re[q], im[q])); out[n * BANDS + b] = Math.log1p(m * 3); }
  }
  for (let b = 0; b < BANDS; b++) { let top = 1e-6; for (let n = 0; n < N; n++) top = Math.max(top, out[n * BANDS + b]); let hold = 0; for (let n = 0; n < N; n++) { const v = (out[n * BANDS + b] / top) ** 1.8; hold = Math.max(v, hold * 0.72); out[n * BANDS + b] = hold; } }
  // smooth along the song, so a strand swells and falls instead of bristling
  const row = new Float32Array(N); for (let pass = 0; pass < 3; pass++) for (let b = 0; b < BANDS; b++) { for (let n = 0; n < N; n++) row[n] = out[n * BANDS + b]; for (let n = 0; n < N; n++) { let sum = 0; for (let q = -11; q <= 11; q++) sum += row[Math.max(0, Math.min(N - 1, n + q))]; out[n * BANDS + b] = sum / 23; } }
  for (let b = 0; b < BANDS; b++) { let top = 1e-6; for (let n = 0; n < N; n++) top = Math.max(top, out[n * BANDS + b]); for (let n = 0; n < N; n++) out[n * BANDS + b] /= top; }
  return out;
}
