import * as Lite from "./lite";

/** The shortest and longest songs worth analysing, as the phone's LiteAnalyzer. */
export const MIN_S = 20;
export const MAX_S = 15 * 60;

export type AnalyseResult = { ok: true; bundle: string; bpm: number; jumps: number } | { ok: false; skipped: string };

/**
 * One song's whole analysis, as LiteAnalyzer.analyse on the phone: audio at 44.1 kHz (one or two
 * channels) in, a `saics.analysis/9` bundle out. `run` is the beat model.
 */
export async function analyseAudio(channels: Float32Array[], run: Lite.ModelRun, stage: (s: string) => void = () => {}): Promise<AnalyseResult> {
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
  const bundle = Lite.toJson(result, lufs, duration);
  return { ok: true, bundle, bpm: JSON.parse(bundle).tempo.bpm, jumps: result.jumps.length };
}
