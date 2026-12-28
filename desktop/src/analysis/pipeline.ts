import * as Lite from "./lite";
import { keyFromChroma, tempoFromBeats } from "./portals";
import { perBeat, singing, type SingRun } from "./singing";

/** The shortest and longest songs worth analysing, as the phone's LiteAnalyzer. */
export { MAX_S, MIN_S } from "./limits";
import { MAX_S, MIN_S } from "./limits";

/** What portals need from a song, kept beside its bundle (see portals.WalkInput). `sung` is missing for songs read before 2026-12-28. */
export interface SongWalk { bpm: number; camelot: string; meter: number; stable: boolean; barT: number[]; bars: number[][]; chroma: number[][]; energy: number[]; sections: { start_bar: number; end_bar: number; group: number }[]; sung?: number[] }

export type AnalyseResult = { ok: true; bundle: string; bpm: number; jumps: number; walk: SongWalk | null } | { ok: false; skipped: string };

/**
 * One song's whole analysis, as LiteAnalyzer.analyse on the phone: audio at 44.1 kHz (one or two
 * channels) in, a `saics.analysis/9` bundle out. `run` is the beat model, `sing` the one that hears singing.
 */
export async function analyseAudio(channels: Float32Array[], run: Lite.ModelRun, stage: (s: string) => void = () => {}, sing?: SingRun): Promise<AnalyseResult> {
  const frames = channels[0]?.length ?? 0;
  const duration = frames / 44100;
  if (duration < MIN_S || duration > MAX_S) return { ok: false, skipped: `length ${Math.trunc(duration)} s` };
  const mono = new Float32Array(frames);
  if (channels.length > 1) for (let i = 0; i < frames; i++) mono[i] = (channels[0][i] + channels[1][i]) / 2;
  else mono.set(channels[0]);
  stage("listening");
  const y22 = Lite.halve(mono);
  const spect = Lite.logMel(y22);
  stage("beats");
  const [bl, dl] = await Lite.framesToLogitsAsync(spect, run);
  const [beats, raw] = Lite.beatsFromLogits(bl, dl);
  stage("structure");
  const result = Lite.analyse(y22, duration, beats, raw);
  const lufs = Lite.integratedLufs(channels);
  const tempo = tempoFromBeats(result.beats);
  const key = result.beatChroma?.length ? keyFromChroma(result.beatChroma) : undefined;
  const bundle = Lite.toJson(result, lufs, duration, { tempo, key });
  const w = result.walk;
  const sung = sing && w ? perBeat(await singing(spect, sing), result.beats) : null; // per beat
  const walk: SongWalk | null = w ? {
    bpm: tempo.bpm, camelot: key?.camelot ?? "", meter: w.beatsPerBar, stable: tempo.stable, barT: w.barT,
    bars: w.bars.map((r) => Array.from(r, (v) => Math.round(v * 1e4) / 1e4)),
    chroma: w.chroma.map((r) => Array.from(r, (v) => Math.round(v * 1e4) / 1e4)),
    energy: Array.from(w.energy, (v) => Math.round(v * 1e4) / 1e4),
    sections: result.sections.map((s) => ({ start_bar: s.startBar, end_bar: s.endBar, group: s.group })),
    ...(sung && { sung: w.bars.map((_, i) => (result.downbeats[i] > 0 ? Math.round(sung[result.downbeats[i] - 1] * 1e3) / 1e3 : 0)) }),
  } : null;
  return { ok: true, bundle, bpm: tempo.bpm, jumps: result.jumps.length, walk };
}
