// A song's own shape, from its own data.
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

/** One point a bar in space. Neighbours hold hands, matching bars come close, everything else keeps apart. */
export function shape({ bars: M, jumps }) {
  const p = [], v = []; for (let i = 0; i < M; i++) { const a = (i / M) * Math.PI * 6; p.push([Math.cos(a) * (1.5 + 0.5 * Math.cos(a * 0.5)), Math.sin(a * 0.71 + 0.6) * 1.1, Math.sin(a) * (1.5 + 0.5 * Math.cos(a * 0.5))]); v.push([0, 0, 0]); }
  const mate = Array.from({ length: M }, (_, i) => (jumps[i] ?? []).filter((j) => j.score > 0.62).sort((a, b) => b.score - a.score).slice(0, 2).map((j) => j.to)), twin = new Set(mate.flatMap((m, i) => m.map((j) => i * M + j)));
  for (let it = 0; it < 900; it++) { const heat = 1 - it / 900, f = p.map(() => [0, 0, 0]);
    const pull = (i, j, want, k) => { const d = [0, 1, 2].map((q) => p[j][q] - p[i][q]), l = Math.hypot(...d) || 1e-4, s = ((l - want) / l) * k; for (let q = 0; q < 3; q++) { f[i][q] += d[q] * s; f[j][q] -= d[q] * s; } };
    for (let i = 0; i < M; i++) { if (i + 1 < M) pull(i, i + 1, 0.36, 0.34); if (i + 2 < M) pull(i, i + 2, 0.70, 0.16); if (i + 5 < M) pull(i, i + 5, 1.55, 0.035); for (const j of mate[i]) pull(i, j, 0.95, 0.05);
      for (let j = i + 3; j < M; j++) { const d = [0, 1, 2].map((q) => p[j][q] - p[i][q]), l2 = d[0] ** 2 + d[1] ** 2 + d[2] ** 2 + 0.02, s = ((twin.has(i * M + j) || twin.has(j * M + i) ? 0.002 : 0.016) / l2) ; if (l2 < 9) for (let q = 0; q < 3; q++) { f[i][q] -= d[q] * s; f[j][q] += d[q] * s; } } for (let q = 0; q < 3; q++) f[i][q] -= p[i][q] * 0.004; }
    for (let i = 0; i < M; i++) for (let q = 0; q < 3; q++) { v[i][q] = (v[i][q] + f[i][q]) * 0.72; p[i][q] += Math.max(-0.12, Math.min(0.12, v[i][q])) * (0.35 + 0.65 * heat); } }
  for (let r = 0; r < 2; r++) { const c = p.map((q) => [...q]); for (let i = 1; i < M - 1; i++) for (let q = 0; q < 3; q++) p[i][q] = c[i][q] * 0.5 + (c[i - 1][q] + c[i + 1][q]) * 0.25; }
  const mid = [0, 1, 2].map((q) => p.reduce((a, c) => a + c[q], 0) / M); let far = 0; for (const c of p) { for (let q = 0; q < 3; q++) c[q] -= mid[q]; far = Math.max(far, Math.hypot(...c)); } for (const c of p) for (let q = 0; q < 3; q++) c[q] *= 2.5 / far;
  // a smooth line through the points, and which way is up all along it
  const pos = new Float32Array(N * 4), nrm = new Float32Array(N * 4), at = (i) => p[Math.max(0, Math.min(M - 1, i))];
  for (let n = 0; n < N; n++) { const x = (n / (N - 1)) * (M - 1), i = Math.floor(x), t = x - i, [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)]; for (let q = 0; q < 3; q++) pos[n * 4 + q] = 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t ** 3); }
  let u = [0, 1, 0]; for (let n = 0; n < N; n++) { const a = Math.max(0, n - 1) * 4, b = Math.min(N - 1, n + 1) * 4, t = [0, 1, 2].map((q) => pos[b + q] - pos[a + q]), l = Math.hypot(...t) || 1; const d = (u[0] * t[0] + u[1] * t[1] + u[2] * t[2]) / l; u = u.map((c, q) => c - (t[q] / l) * d); const m = Math.hypot(...u) || 1; u = u.map((c) => c / m); nrm.set(u, n * 4); }
  return { pos, nrm };
}
