import { barAt, barTimes, type Bundle } from "../core/bundle";
import { nextPlays, rarelyPlayed, PlayCounter } from "../core/plays";
import { ForeverSetting } from "../core/forever";
import { ForeverWalk, PACE, REPEAT_ONE_GAP_S } from "../core/foreverWalk";
import { JukeboxWalk, PlanError, type JukeboxPlan, type Pins } from "../core/jukebox";
import { MixWalk, Seams, type Move } from "../core/mixWalk";
import { Rng } from "../core/rng";
import { LIMIT_RANGE, limitCurve } from "./limiter";
import { EndOnTime, endPlan } from "../core/endOnTime";
import type { LengthPlan } from "../core/fit";
import { ctxAt, nextSpeed, rateFor, SPEEDS, songAt, songSecondsFor, startOffset, wallMsLeft } from "../core/speed";
import { norm, perSide, sides, suggestions, versusBlocked, versusQueue } from "../core/versus";
import { arcBpm, arcPool } from "../core/arc";
import { notAgain, readHidden, saveHidden, songKey } from "../core/hidden";
import { Trail } from "../core/trail";
import { heard, readHeard, type Heard } from "../core/history";
import { insertNext } from "../core/upNext";
import { likeThis } from "../core/likeThis";
import { inOrder, pickedFirst, placeOf } from "../core/picked";
import { groupTracks, type Library, type Track } from "./library";
import { Plans } from "./plans";
import { readLiked } from "./saved";

/**
 * The desktop player: the phone engine (Engine.kt) on Web Audio. Each song is decoded whole, and
 * every seam is two buffer sources crossfaded on the downbeat. As on the phone, the bar that
 * follows the one playing is decided one bar ahead, by the Forever walk or the Infinite Ride walk.
 */

const SEAM_S = 0.03; // render.py's 30 ms seam crossfade, centred on the downbeat
const SWITCH_S = 0.05; // a song picked by hand, a version, a cut
const MAX_BOOST_DB = 10;
const KEEP_DECODED = 4; // whole songs in memory (about 90 MB each as float audio)
export const STATIONS = ["Infinite Ride", "Late Night", "Liked", "Jukebox", "Artist vs Artist", "Tempo arc", "Rarely played", "More like this"] as const;
export const JUKEBOX = 3; // the Planned Jukebox: pinned songs, bridges planned between them
export const LIKE = 7; // More like this (Round 4 experiment): songs like the one that was playing
export const RARE = 6; // Rarely played (Round 4 experiment): the songs played least on this PC
export const ARC = 5; // Tempo arc (Round 4 experiment): calm, a peak, calm again (core/arc.ts)
export const VERSUS = 4; // Artist vs Artist: two artists' songs, never the same artist twice in a row (core/versus.ts)

interface Loaded {
  track: Track;
  buffer: AudioBuffer;
  bundle: Bundle | null;
  barT: number[] | null;
  walk: ForeverWalk | null;
  gain: number;
}

interface Seg {
  loaded: Loaded;
  src: AudioBufferSourceNode;
  gain: GainNode;
  at: number; // context time it's fully in
  offset: number; // song seconds at `at`
  rate: number; // song seconds per second (Speed)
  why: "start" | "jump" | "move" | "repeat" | "skip" | "speed";
  move?: Move;
  label?: string;
  came?: [string, number, number];
  cameOffset?: number;
}

function readPlays(): Record<string, number> {
  try {
    const v = JSON.parse(localStorage.getItem("saics.plays") ?? "{}") as unknown;
    return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, number>) : {};
  } catch {
    return {};
  }
}

export type PlayerEvent =
  | { type: "jump-soon"; label: string; inMs: number; dir: -1 | 1 } // dir: back or ahead in the song
  | { type: "jump"; label: string }
  | { type: "portal"; kind: string; title: string; pair: string }
  | { type: "error"; message: string };

export interface PlayerState {
  track: Track | null;
  playing: boolean;
  loading: boolean;
  forever: boolean;
  station: string | null;
  jumps: number;
  jumpPoints: number | null; // null: not analysed
  bpm: number;
  camelot: string;
  next: { kind: string; title: string; inBars: number; atBar: number } | null;
  jukebox: { slot: number; done: number; completions: number; plan: JukeboxPlan | null } | null;
  upNext: string | null; // Play next (experiment): the title of the song picked to come next
  upNextMore: number; // and how many picks wait after it
  like: string | null; // More like this (experiment): the title of the song it started from
  endsAt: number | null; // End on time: when the song will reach its real ending (epoch ms)
  shuffle: boolean; // off: the crate's order, each song whole
  versus: { a: string; b: string } | null; // Artist vs Artist's two names, while it plays
  speed: { name: string; rate: number };
  arc: { bpm: number; minutes: number; played: number } | null; // Tempo arc, while it plays: the tempo it aims at now
}

const dbToGain = (db: number) => 10 ** (Math.max(-30, Math.min(MAX_BOOST_DB, db)) / 20);

export class Player {
  readonly ctx = new AudioContext({ latencyHint: "playback" });
  private master = this.ctx.createGain();
  private ears = new AnalyserNode(this.ctx, { fftSize: 1024, smoothingTimeConstant: 0.72 });
  private bins = new Uint8Array(512);
  private lib: Library | null = null;
  private byId = new Map<string, Track>();
  private mix: MixWalk | null = null;
  private juke: JukeboxWalk | null = null;
  private jukeOn = false;
  private jukeSkip: boolean | null = null; // Next pressed while the Jukebox's song was still loading (true: x2)
  private songStartMs = 0;
  private plans: Plans | null = null;
  private mixOn = false;
  private trail = new Trail<Track>((t) => songKey(t));
  private entered = false;
  private stationIndex = -1;
  private queue: Track[] = [];
  private index = 0;
  private live: Seg | null = null;
  private pending: Seg | null = null;
  private retry: Move | null = null;
  private lastBar = -2;
  private plan: Move | null = null;
  private decoded = new Map<string, Promise<Loaded>>();
  private order: string[] = [];
  private rng = new Rng();
  private bad = new Map<string, number>(); // file -> until (ms)
  private jumps = 0;
  private loading = false;
  private asked = 0; // the latest song asked for: an earlier one that opens later is dropped
  private coming = 0; // songs being opened to follow this one
  private stuck = { tries: 0, at: 0 }; // the song is over and nothing followed: when to look again
  private timer = 0;
  // Saved for the stations; the Jukebox keeps its own, off at the start of every ride.
  private foreverSetting = new ForeverSetting(localStorage.getItem("saics.forever") !== "false");
  get forever(): boolean {
    return this.foreverSetting.now;
  }
  liked = readLiked();
  /** Not again (Round 4 experiment): songs (by group) kept out of every station and the walk. */
  notAgainSongs = readHidden();
  /** Just played (Round 4 experiment): the last songs heard, newest first. */
  justPlayed: Heard[] = readHeard(localStorage.getItem("saics.heard"));
  /** On: a station walks through portals in a shuffled order. Off ("In order"): the crate's order, each song whole. */
  shuffle = localStorage.getItem("saics.shuffle") !== "false";
  /** Speed (core/speed.ts): not saved, every visit starts at Normal. A change waits for a seam already on its way. */
  private speedIndex = 0;
  /** Artist vs Artist: the two names, and each song's side (by file), from the library as it is now. */
  private versus: { a: string; b: string; side: Map<string, "a" | "b"> } | null = null;
  private wantSpeed: number | null = null;
  /** How fast `L` plays at speed `i`: each song has its own, from its tempo. */
  private rateOf(L: Loaded | undefined, i = this.speedIndex): number {
    return L ? rateFor(i, L.bundle?.bpm, L.track.version) : SPEEDS[i].rate;
  }
  private playCounts: Record<string, number> = readPlays();
  private counter = new PlayCounter();
  private heardAt = 0; // the audio clock at the last tick, for counting plays
  private listeners = new Set<(e: PlayerEvent | null) => void>();

  private ending: EndOnTime | null = null;
  private endsAt: number | null = null;
  private stopping: Seg | null = null; // End on time's last stretch: pause when this part reaches the song's end
  private pausedAt = 0;
  private held = false; // a hand on the record: silent, and the walk waits
  private wantPlaying = false; // what the owner asked for; the browser may suspend audio on its own

  constructor() {
    // The phone's soft limiter after everything (experiments/03): a boosted song's peaks bend
    // under full scale instead of clipping. Unchanged below 0.9.
    const pre = this.ctx.createGain();
    pre.gain.value = 1 / LIMIT_RANGE;
    const limiter = this.ctx.createWaveShaper();
    limiter.curve = limitCurve();
    this.master.connect(pre).connect(limiter).connect(this.ctx.destination);
    limiter.connect(this.ears); // listens only: nothing comes out of it
    this.timer = window.setInterval(() => this.tick(), 50);
    this.ctx.onstatechange = () => {
      // Suspended by the browser, not by Pause (a hidden pane, a device change): carry on.
      if (this.ctx.state === "suspended" && this.wantPlaying) void this.ctx.resume().catch(() => {});
      this.emit();
    };
  }

  // ── wiring ─────────────────────────────────────────────────────────────────

  on(f: (e: PlayerEvent | null) => void): () => void {
    this.listeners.add(f);
    return () => this.listeners.delete(f);
  }

  private emit(e: PlayerEvent | null = null): void {
    this.listeners.forEach((f) => f(e));
  }

  setLibrary(lib: Library): void {
    this.lib = lib;
    this.byId = new Map(lib.tracks.filter((t) => t.id).map((t) => [t.id, t]));
    this.mix = lib.graph ? new MixWalk(lib.graph, new Rng()) : null;
    this.juke = null;
    this.jukeOn = false;
    this.foreverSetting.leaveJukebox();
    if (lib.graph) {
      this.plans ??= new Plans();
      this.plans.setLibrary(lib.graph, lib.jukebox);
    }
    if (this.mix) {
      this.mix.forever = this.forever;
      this.mix.blocked = this.walkBlocked;
    }
    this.emit();
  }

  /**
   * More songs analysed in the background: the same library, with more in it. Keeps the station
   * (its pool takes in the new songs), Forever, the queue and the song playing, whose walk is
   * entered again where it is. False in the Jukebox, which plans on the library it started with.
   */
  refreshLibrary(lib: Library): boolean {
    if (this.jukeOn) return false;
    if (!this.live || !this.lib) {
      this.setLibrary(lib);
      return true;
    }
    this.lib = lib;
    this.byId = new Map(lib.tracks.filter((t) => t.id).map((t) => [t.id, t]));
    const byFile = new Map(lib.tracks.map((t) => [t.file, t]));
    this.queue = this.queue.map((t) => byFile.get(t.file) ?? t);
    this.upNext = null; // a new walk: a waiting Play next is let go
    this.mix = lib.graph ? new MixWalk(lib.graph, new Rng()) : null;
    if (lib.graph) {
      this.plans ??= new Plans();
      this.plans.setLibrary(lib.graph, lib.jukebox);
    }
    if (this.mix) {
      this.mix.forever = this.forever;
      this.mix.blocked = this.walkBlocked;
      if (this.stationIndex >= 0) this.mix.pool = new Set(this.stationPool(this.stationIndex).map((t) => t.id).filter(Boolean));
    }
    this.plan = null;
    const L = this.live.loaded;
    if (L.barT) this.reenter(Math.max(0, barAt(L.barT, this.position())));
    this.emit();
    return true;
  }

  /** Tempo arc: its length, the seconds heard so far, its tempo range, and the target its pool was made for. */
  private arc: { minutes: number; played: number; lo: number; hi: number; poolAt: number } | null = null;

  private get inArc(): boolean {
    return this.stationIndex === ARC && !!this.arc && !this.jukeOn;
  }

  private arcTarget(): number {
    const a = this.arc!;
    return arcBpm(a.played, a.minutes * 60, a.lo, a.hi);
  }

  /** The library's tempos, analysed songs only (the graph has them). */
  private tempos(): { id: string; bpm: number }[] {
    const g = this.lib?.graph;
    return g ? this.lib!.tracks.filter((t) => t.id && (g.get(t.id)?.bpm ?? 0) > 0).map((t) => ({ id: t.id, bpm: g.get(t.id)!.bpm })) : [];
  }

  /**
   * Tempo arc (Round 4 experiment): over `minutes`, from the library's calm end to its lively end
   * and back. The walk keeps its portals; its pool is the songs nearest the tempo the arc is at.
   * False without analysed tempos.
   */
  startArc(minutes: number): boolean {
    const bpms = this.tempos().map((t) => t.bpm).sort((x, y) => x - y);
    if (bpms.length < 4) return false;
    const at = (q: number) => bpms[Math.min(bpms.length - 1, Math.floor(q * bpms.length))];
    this.arc = { minutes, played: 0, lo: at(0.2), hi: at(0.8), poolAt: 0 };
    this.startStation(ARC);
    return true;
  }

  private get inVersus(): boolean {
    return this.stationIndex === VERSUS && !!this.versus && !this.jukeOn;
  }

  /** Songs the station's walk may not go to: unplayable now, or (Artist vs Artist) the wrong artist. */
  private walkBlocked = (id: string): boolean => {
    if (this.isBad(this.byId.get(id)?.file)) return true;
    const t = this.byId.get(id);
    if (t && this.notAgainSongs.has(songKey(t))) return true;
    if (!this.inVersus) return false;
    const side = this.versus!.side; // by file: a song not analysed yet still has its artist
    const sideOf = (x: string) => side.get(this.byId.get(x)?.file ?? x) ?? null;
    return versusBlocked(sideOf, () => this.live?.loaded.track.file ?? null)(id);
  };

  /** Each song's side, from the library as it is now (more songs come in as the website listens). */
  private versusSides(): { a: Track[]; b: Track[] } | null {
    if (!this.versus || !this.lib) return null;
    const s = sides(this.lib.tracks, this.versus.a, this.versus.b);
    this.versus.side = new Map([...(s?.a ?? []).map((t) => [t.file, "a"] as const), ...(s?.b ?? []).map((t) => [t.file, "b"] as const)]);
    return s;
  }

  /**
   * Artist vs Artist: `a`'s and `b`'s songs in turn, through portals when one goes across, else a
   * cut on the phrase. False when a name finds no songs, or both names are the same artist.
   */
  startVersus(a: string, b: string): boolean {
    if (!this.lib || !sides(this.lib.tracks, a, b)) return false;
    const names = suggestions(this.lib.tracks); // spelled as the songs spell them, not as typed
    const named = (x: string) => names.find((n) => norm(n.name) === norm(x))?.name ?? x.trim();
    this.versus = { a: named(a), b: named(b), side: new Map() };
    this.versusSides();
    this.startStation(VERSUS);
    return true;
  }

  /** The Jukebox is on (its plan holds the library as it was when it started). */
  get inJukebox(): boolean {
    return this.jukeOn;
  }

  /** The track playing now, if any. */
  get currentTrack(): Track | null {
    return this.live?.loaded.track ?? null;
  }

  /** The song playing now, if any. */
  get currentFile(): string | null {
    return this.live?.loaded.track.file ?? null;
  }

  get playing(): boolean {
    return this.wantPlaying && !!this.live;
  }

  private get mixActive(): boolean {
    return this.jukeOn ? !!this.juke : !!this.mix && (this.mixOn || this.forever);
  }

  /** The walk deciding across songs: the Jukebox's, else the Infinite Ride's. */
  private get walker(): MixWalk | JukeboxWalk | null {
    return this.jukeOn ? this.juke : this.mix;
  }

  state(): PlayerState {
    const L = this.live?.loaded;
    const p = this.plan;
    const bar = L?.barT ? barAt(L.barT, this.position()) : -1;
    return {
      track: L?.track ?? null,
      playing: this.playing,
      loading: this.loading,
      forever: this.forever,
      station: this.jukeOn ? STATIONS[JUKEBOX] : this.stationIndex >= 0 ? STATIONS[this.stationIndex] : null,
      jumps: this.jumps,
      jumpPoints: L ? (L.bundle ? L.bundle.jumps.length : null) : null,
      bpm: L?.bundle?.bpm ?? 0,
      camelot: L?.bundle?.camelot ?? "",
      next: p && (this.mixOn || this.jukeOn) ? { kind: p.kind, title: this.byId.get(p.to)?.title ?? "", inBars: Math.max(0, p.at - bar), atBar: p.at } : null,
      endsAt: this.endsAt,
      shuffle: this.shuffle,
      versus: this.inVersus && this.versus ? { a: this.versus.a, b: this.versus.b } : null,
      speed: { name: SPEEDS[this.wantSpeed ?? this.speedIndex].name, rate: this.rateOf(this.live?.loaded, this.wantSpeed ?? this.speedIndex) },
      arc: this.inArc && this.arc ? { bpm: Math.round(this.arcTarget()), minutes: this.arc.minutes, played: this.arc.played } : null,
      upNext: this.upNext?.picks[0]?.title ?? null,
      like: this.stationIndex === LIKE && this.like && !this.jukeOn ? this.like.title : null,
      upNextMore: Math.max(0, (this.upNext?.picks.length ?? 0) - 1),
      jukebox: this.jukeOn && this.juke ? { slot: this.juke.slot, done: this.juke.done, completions: this.juke.completions, plan: this.juke.plan } : null,
    };
  }

  /** Seconds into the song now playing. */
  position(): number {
    const s = this.live;
    return s ? songAt(s, this.ctx.currentTime) : 0;
  }

  duration(): number {
    return this.live?.loaded.buffer.duration ?? 0;
  }

  /** The song playing, as the record draws it: its downbeats (null: not analysed) and length. */
  timeline(): { barT: number[] | null; duration: number; file: string } | null {
    const L = this.live?.loaded;
    return L ? { barT: L.barT, duration: L.buffer.duration, file: L.track.file } : null;
  }

  /** `n` levels of what's playing now, low notes to high, 0 to 1: for the record's light and the road's hills. */
  levels(n: number): Float32Array {
    const out = new Float32Array(n);
    this.ears.getByteFrequencyData(this.bins);
    for (let i = 0; i < n; i++) {
      const a = Math.floor(2 * 170 ** (i / n));
      const b = Math.max(a + 1, Math.floor(2 * 170 ** ((i + 1) / n)));
      let m = 0;
      for (let k = a; k < b; k++) m = Math.max(m, this.bins[k]);
      out[i] = (m / 255) ** 1.6;
    }
    return out;
  }

  /** The song playing, as the road draws it: its beats (null: not analysed), and the next jump or song, at `gate.at` song seconds. */
  road(): { file: string; beats: number[] | null; downbeats: number[]; sections: Bundle["sections"]; bar: number; gate: { at: number; crossed: boolean } | null } | null {
    const s = this.live;
    if (!s) return null;
    const L = s.loaded;
    const q = this.pending;
    const p = this.plan;
    const gate =
      q && q.why !== "speed" ? { at: songAt(s, q.at), crossed: q.loaded !== L }
      : p && L.barT && (this.mixOn || this.jukeOn) && p.at >= 0 ? { at: L.barT[Math.min(p.at, L.barT.length - 1)], crossed: true }
      : null;
    return {
      file: L.track.file,
      beats: L.barT && L.bundle ? L.bundle.beats : null,
      downbeats: L.bundle?.downbeats ?? [],
      sections: L.bundle?.sections ?? [],
      bar: L.barT ? barAt(L.barT, this.position()) : -1,
      gate,
    };
  }

  // ── decoding ───────────────────────────────────────────────────────────────

  private isBad(file?: string): boolean {
    return !!file && (this.bad.get(file) ?? 0) > Date.now();
  }

  private load(t: Track): Promise<Loaded> {
    const have = this.decoded.get(t.file);
    if (have) {
      this.order = [t.file, ...this.order.filter((f) => f !== t.file)];
      return have;
    }
    const lib = this.lib!;
    const p = (async () => {
      const [bytes, bundle] = await Promise.all([lib.source.bytes(t.file), lib.bundle(t)]);
      const buffer = await this.ctx.decodeAudioData(bytes);
      const barT = bundle && bundle.downbeats.length > 1 ? barTimes(bundle, buffer.duration) : null;
      const walk = bundle && barT ? new ForeverWalk(barT, bundle.sections, bundle.jumps, bundle.outroBar, bundle.loopable && !t.notLoopable, this.rng.nextSeed()) : null;
      if (walk) walk.forever = true; // only asked in Forever
      return { track: t, buffer, bundle, barT, walk, gain: dbToGain(bundle?.gainDb ?? 0) };
    })();
    p.catch(() => {
      this.decoded.delete(t.file);
      this.bad.set(t.file, Date.now() + 2 * 60_000); // a passing failure: try again later
      this.mix?.markBad(t.id);
      this.juke?.markBad(t.id);
      this.emit({ type: "error", message: `Couldn't play ${t.title}` });
    });
    this.decoded.set(t.file, p);
    this.order = [t.file, ...this.order.filter((f) => f !== t.file)];
    // Keep the few songs that matter; let the rest go.
    const keep = new Set([this.live?.loaded.track.file, this.pending?.loaded.track.file, t.file].filter(Boolean));
    for (const f of [...this.order].reverse()) {
      if (this.decoded.size <= KEEP_DECODED) break;
      if (!keep.has(f)) {
        this.decoded.delete(f);
        this.order = this.order.filter((x) => x !== f);
      }
    }
    return p;
  }

  // ── seams ──────────────────────────────────────────────────────────────────

  private source(L: Loaded, when: number, offset: number, fade: number): { src: AudioBufferSourceNode; gain: GainNode } {
    const src = this.ctx.createBufferSource();
    src.buffer = L.buffer;
    src.playbackRate.value = this.rateOf(L);
    const gain = this.ctx.createGain();
    src.connect(gain).connect(this.master);
    const start = Math.max(this.ctx.currentTime, when - fade / 2);
    gain.gain.setValueAtTime(fade ? 0 : L.gain, start);
    if (fade) gain.gain.linearRampToValueAtTime(L.gain, when + fade / 2);
    src.start(start, startOffset(offset, when, start, this.rateOf(L)));
    return { src, gain };
  }

  /** The current song gives way at `when` to `offset` of `L`, over `fade` seconds. */
  private seam(L: Loaded, when: number, offset: number, fade: number, info: Partial<Seg> & { why: Seg["why"] }): void {
    const old = this.live;
    if (this.pending) this.cancelPending();
    if (old) {
      const g = old.gain.gain;
      g.cancelScheduledValues(when - fade / 2);
      g.setValueAtTime(old.loaded.gain, Math.max(this.ctx.currentTime, when - fade / 2));
      g.linearRampToValueAtTime(0, when + fade / 2);
      old.src.stop(when + fade / 2 + 0.05);
    }
    const { src, gain } = this.source(L, when, offset, fade);
    const seg: Seg = { loaded: L, src, gain, at: when, offset, rate: this.rateOf(L), ...info };
    if (!old) {
      this.live = seg;
      this.songStarted(null, seg);
    } else {
      this.pending = seg;
    }
  }

  private cancelPending(): void {
    const p = this.pending;
    if (!p) return;
    try {
      p.src.stop();
    } catch {
      /* not started */
    }
    p.src.disconnect();
    this.pending = null;
    if (this.live) {
      const g = this.live.gain.gain;
      g.cancelScheduledValues(this.ctx.currentTime);
      g.setValueAtTime(this.live.loaded.gain, this.ctx.currentTime);
      try {
        this.live.src.stop(this.ctx.currentTime + 3600 * 24);
      } catch {
        /* already stopping */
      }
    }
  }

  /** When the song playing reaches `songSeconds`, in context time. */
  private when(songSeconds: number): number {
    return ctxAt(this.live!, songSeconds);
  }

  // ── the clock ──────────────────────────────────────────────────────────────

  private tick(): void {
    if (!this.live || this.ctx.state !== "running" || this.held) {
      this.heardAt = 0;
      return;
    }
    const now = this.ctx.currentTime;
    this.countPlay(now);
    if (this.pending && now >= this.pending.at) {
      const prev = this.live;
      this.live = this.pending;
      this.pending = null;
      if (this.stopping === prev && this.live.why === "speed") this.stopping = this.live; // the same ending, faster or slower
      this.songStarted(prev, this.live);
    }
    if (this.wantSpeed != null && !this.pending) this.applySpeed();
    else if (!this.pending && this.live.rate !== this.rateOf(this.live.loaded)) this.matchRate(); // a speed seam was cancelled (Shuffle, End on time…)
    const L = this.live.loaded;
    if (this.stopping) {
      if (this.stopping !== this.live) this.letGoOfEnding(); // a seek, Previous or another song: not this ending
      else if (this.position() >= L.buffer.duration - 0.03) return void this.endReached();
    }
    if (this.retry && !this.pending) {
      const m = this.retry;
      this.retry = null;
      void this.issueMove(m);
    }
    if (!L.barT) {
      // No analysis: play it through, then the next song.
      if (!this.pending && this.position() > L.buffer.duration - 1.5) this.songEnd();
      return;
    }
    if (this.overdue(L)) return void this.decide(L.barT.length - 1);
    const bar = barAt(L.barT, this.position());
    if (bar !== this.lastBar) {
      this.lastBar = bar;
      if (!this.pending) this.decide(bar + 1);
      this.emit();
    }
  }

  /** The song has ended and the one to follow couldn't be opened: choose again, less and less often. */
  private overdue(L: Loaded): boolean {
    if (this.pending || this.coming || this.loading || this.stopping || this.position() < L.buffer.duration + 0.3) return false;
    const now = this.ctx.currentTime;
    if (now < this.stuck.at) return false;
    this.stuck = { tries: this.stuck.tries + 1, at: now + Math.min(30, 0.5 * 2 ** this.stuck.tries) };
    return true;
  }

  private decide(boundary: number): void {
    const L = this.live!.loaded;
    const n = L.barT!.length - 1;
    if (this.ending) {
      const s = this.ending.step(boundary);
      if (s.kind === "lost") {
        this.letGoOfEnding();
      } else {
        if (s.kind === "jump") this.scheduleJump(boundary, s.toBar, s.label);
        else if (s.kind === "play") L.walk?.plain(boundary);
        else this.stopAtEnd();
        return;
      }
    }
    const w = this.walker;
    if (this.mixActive && this.entered && w) {
      const d = w.step(boundary);
      this.plan = this.mixOn || this.jukeOn ? w.peek(boundary) : null;
      if (this.plan) {
        const t = this.byId.get(this.plan.to);
        if (t) void this.load(t).catch(() => {});
      }
      if (d.kind === "jump") this.scheduleJump(boundary, d.jump.toBar, d.jump.label);
      else if (d.kind === "leave") void this.issueMove(d.move);
      return;
    }
    if (this.forever && L.walk) {
      const s = L.walk.step(boundary);
      if (s.kind === "end") this.repeatOne();
      else if (s.jump) this.scheduleJump(boundary, s.jump.toBar, s.jump.label);
      return;
    }
    if (boundary >= n) this.songEnd();
    else this.preloadNext();
  }

  /**
   * End on time (docs/features/02): from the next downbeat, a plan through the jump graph that
   * reaches this song's real ending `seconds` from now, then playback stops. Null when the song
   * isn't analysed, a song change is already on its way, or no plan comes within 3 % (and half a
   * bar). `null` seconds turns it off.
   */
  endOnTime(seconds: number | null): LengthPlan | null {
    this.letGoOfEnding();
    const L = this.live?.loaded;
    if (seconds == null || !L?.barT || !L.bundle || this.jukeOn || (this.pending && this.pending.why !== "jump")) return null; // the Jukebox: the plan would take over from its walk
    const pos = this.position();
    const boundary = barAt(L.barT, pos) + 1;
    const n = L.barT.length - 1;
    if (boundary < 1 || boundary >= n) return null;
    const lead = L.barT[boundary] - pos;
    const remaining = songSecondsFor(seconds, this.rateOf(L)) - lead;
    const plan = endPlan(L.barT, L.bundle.jumps, remaining, boundary);
    if (!plan) return null;
    if (this.pending) this.cancelPending(); // a Forever jump already scheduled for that downbeat
    this.lastBar = boundary - 1;
    this.ending = new EndOnTime(plan, n, boundary);
    this.endsAt = Date.now() + ((lead + plan.seconds) / this.rateOf(L)) * 1000;
    this.decide(boundary);
    this.emit();
    return plan;
  }

  private letGoOfEnding(): void {
    if (!this.ending && !this.stopping && this.endsAt == null) return;
    this.ending = null;
    this.stopping = null;
    this.endsAt = null;
    this.emit();
  }

  /**
   * The planned ending has come: the part playing now runs to the song's end, then tick() pauses.
   * Watched on the audio clock, so a pause holds it, and a seek or another song cancels it.
   */
  private stopAtEnd(): void {
    this.ending = null;
    this.stopping = this.live;
  }

  /** The song ended on time: pause, and be ready to play it again from the top. */
  private async endReached(): Promise<void> {
    this.stopping = null;
    this.endsAt = null;
    if (this.wantPlaying) await this.togglePlay();
    this.seek(0);
  }

  /** The song playing, for Fit to length: its audio, bars, jumps, sections and loudness gain. */
  fitSource(): { buffer: AudioBuffer; barT: number[]; bundle: Bundle; gain: number; title: string } | null {
    const L = this.live?.loaded;
    return L?.barT && L.bundle ? { buffer: L.buffer, barT: L.barT, bundle: L.bundle, gain: L.gain, title: L.track.title } : null;
  }

  private scheduleJump(fromBar: number, toBar: number, label: string): void {
    const L = this.live!.loaded;
    const t = L.barT!;
    const when = this.when(t[fromBar]);
    if (when < this.ctx.currentTime + 0.02) return; // too late for this bar
    this.seam(L, when, t[toBar], SEAM_S, { why: "jump", label });
    this.emit({ type: "jump-soon", label, inMs: (when - this.ctx.currentTime) * 1000, dir: toBar < fromBar ? -1 : 1 });
  }

  private repeatOne(): void {
    const L = this.live!.loaded;
    if (!this.jukeOn) this.mix?.repeatOne(); // the Jukebox's walk has already counted the completion
    L.walk?.repeatOne();
    const when = this.when(L.buffer.duration) + REPEAT_ONE_GAP_S;
    this.seam(L, when, 0, 0, { why: "repeat" });
  }

  private preloadNext(): void {
    const next = this.nextInQueue();
    if (next && !this.mixOn) void this.load(next).catch(() => {});
  }

  /** The end of a song with no walk deciding: the next one in the queue, gapless. */
  private songEnd(): void {
    const L = this.live!.loaded;
    if (this.forever) {
      this.repeatOne();
      return;
    }
    const next = this.nextInQueue();
    if (!next) return;
    this.coming++;
    void this.load(next).finally(() => this.coming--).then((N) => {
      if (this.live?.loaded !== L || this.pending) return;
      this.index = placeOf(this.queue, this.index + 1, next);
      this.seam(N, Math.max(this.ctx.currentTime + 0.05, this.when(L.buffer.duration)), 0, 0, { why: "start" });
    }, () => {}); // said by load; the next look at the clock chooses again
  }

  private nextInQueue(): Track | null {
    for (let k = 1; k <= this.queue.length; k++) {
      const t = this.queue[(this.index + k) % this.queue.length];
      if (!this.isBad(t.file) && !this.notAgainSongs.has(songKey(t))) return t;
    }
    return null;
  }

  /**
   * A cross-song move from the walk, or `byHand` from Next: at its bar, with the portal's timing.
   * Whatever was planned while the song opened (a jump, a speed change, End on time) gives way to Next.
   */
  private async issueMove(m: Move, byHand = false): Promise<void> {
    const L = this.live?.loaded;
    if (!L || !L.barT) return;
    if (m.kind === "end") {
      this.repeatOne();
      return;
    }
    const target = this.byId.get(m.to);
    if (!target) {
      this.walker?.markBad(m.to); // not in this folder: the walk must not choose it again
      return;
    }
    const n = L.barT.length - 1;
    const atEnd = m.at >= n;
    let N: Loaded;
    this.coming++;
    try {
      N = await this.load(target);
    } catch {
      return;
    } finally {
      this.coming--;
    }
    if (this.pending && this.ctx.currentTime >= this.pending.at) this.tick(); // it is playing already: a hidden tab's clock runs slowly
    if (this.live?.loaded !== L) return;
    if (this.pending && byHand && (this.pending.why === "jump" || this.pending.why === "speed")) this.cancelPending();
    if (this.pending) return;
    if (this.ending && !byHand && m.at >= 0) return; // End on time took over while this song loaded; a Next still goes
    const early = Seams.earlyMs(m.kind, m.toBar) / 1000;
    const land = N.barT && m.toBar > 0 ? N.barT[Math.min(m.toBar, N.barT.length - 2)] + m.offsetMs / 1000 + early : 0;
    let when: number;
    if (m.at < 0) {
      when = this.ctx.currentTime + 0.08;
    } else {
      when = this.when(atEnd ? L.buffer.duration : L.barT[m.at] + early);
      if (when < this.ctx.currentTime + 0.02) {
        if (atEnd) when = this.ctx.currentTime + 0.05;
        else {
          // Decoding took too long: the next downbeat, by the song's own clock (the last tick may be old).
          let b = barAt(L.barT, this.position()) + 1;
          if (b < n && this.when(L.barT[b]) < this.ctx.currentTime + 0.02) b++;
          if (b < n) when = this.when(L.barT[b]);
          else if (byHand) when = this.ctx.currentTime + 0.08;
          else return;
        }
      }
    }
    const came: [string, number, number] | undefined = m.kind === "portal" ? [L.track.id, m.at, m.toBar] : undefined;
    this.seam(N, when, Math.max(0, land), atEnd ? 0 : m.kind === "portal" || m.kind === "back" ? SEAM_S : SWITCH_S, {
      why: "move", move: m, came, cameOffset: m.offsetMs,
    });
  }

  private songStarted(prev: Seg | null, seg: Seg): void {
    const L = seg.loaded;
    const songChanged = !prev || prev.loaded !== L;
    if (seg.why === "jump") {
      this.jumps++;
      this.emit({ type: "jump", label: seg.label ?? "" });
    }
    if (songChanged) {
      this.jumps = 0;
      this.stuck = { tries: 0, at: 0 };
      this.letGoOfEnding(); // another song: End on time was for the one before
      if (prev && this.entered) this.walker?.left();
      this.songStartMs = performance.now();
      this.entered = false;
      L.walk?.newVisit();
      const i = placeOf(this.queue, this.index, L.track); // its next turn: a queue may hold a song twice
      this.upNextArrived(L.track.file); // Play next: a pick has come
      this.trail.arrived(L.track);
      if (i >= 0) this.index = i;
      if (prev && (seg.why === "move" || seg.why === "skip")) {
        this.emit({ type: "portal", kind: seg.move?.kind ?? "cut", title: L.track.title, pair: seg.move?.kind === "portal" ? seg.move.pair : "" });
      }
      const g = this.lib?.graph?.get(L.track.id);
      const w = this.walker;
      if (w && g && L.bundle && L.barT && this.mixActive) {
        const landBar = seg.move ? seg.move.toBar : L.barT ? Math.max(0, barAt(L.barT, seg.offset)) : 0;
        w.enter(g, L.barT, L.bundle.sections, L.bundle.jumps, L.bundle.outroBar, L.bundle.loopable && !L.track.notLoopable,
          landBar, seg.came ?? null, seg.cameOffset ?? 0);
        this.entered = true;
      }
      this.lastBar = -2;
      this.updateMedia();
      // A Next pressed while this song was loading: now it can skip, once.
      if (this.jukeSkip != null && this.jukeOn && this.entered && this.juke?.current === L.track.id) {
        const hard = this.jukeSkip;
        this.jukeSkip = null;
        this.jukeNext(hard);
      }
    }
    this.emit();
  }

  // ── what the owner does ────────────────────────────────────────────────────

  private async startNow(t: Track, why: Seg["why"] = "start", orNext = false): Promise<void> {
    const turn = ++this.asked;
    this.loading = true;
    this.emit();
    try {
      const N = await this.load(t);
      if (turn !== this.asked) return; // another song was asked for meanwhile
      this.wantPlaying = true;
      if (this.ctx.state !== "running") await this.ctx.resume();
      if (turn !== this.asked) return;
      this.seam(N, this.ctx.currentTime + 0.06, 0, this.live ? SWITCH_S : 0, { why });
    } catch {
      // Reported by load. A station whose first song won't open starts with the next one.
      const nxt = orNext && turn === this.asked ? this.nextInQueue() : null;
      if (nxt) return void (await this.startNow(nxt, why, true));
    } finally {
      if (turn === this.asked) this.loading = false;
      this.emit();
    }
  }

  /** A song picked by hand (in the Jukebox too): it plays, and an Infinite Ride carries on after it. */
  playTrack(t: Track): void {
    if (!this.lib) return;
    this.bad.delete(t.file); // chosen by hand: try it again, whatever happened before
    this.startStation(0, t);
  }

  /** A station's songs (Slowed, Liked or all, analysed ones only when there are any), without the ones marked Not again (unless that leaves none). */
  private stationPool(i: number, analysedOnly = true): Track[] {
    return i === VERSUS ? this.stationPoolAll(i, analysedOnly) : notAgain(this.stationPoolAll(i, analysedOnly), this.notAgainSongs);
  }

  private stationPoolAll(i: number, analysedOnly = true): Track[] {
    const all = this.lib!.tracks;
    if (i === LIKE) {
      const seed = this.like;
      const g = this.lib?.graph;
      if (!seed || !g) return [];
      const songs = all.filter((t) => t.id && (g.get(t.id)?.bpm ?? 0) > 0).map((t) => ({ id: t.id, camelot: g.get(t.id)!.camelot, bpm: g.get(t.id)!.bpm }));
      const ids = likeThis(seed, songs, LIKE_POOL);
      return all.filter((t) => ids.has(t.id));
    }
    if (i === RARE) {
      const songs = analysedOnly && all.some((t) => t.id) ? all.filter((t) => t.id) : all;
      const keys = [...new Set(songs.map((t) => t.group || t.file))];
      if (!this.rareOrder) { // ties (most songs, never played) fall at random, drawn once per start so the pool holds still
        this.rareOrder = [...keys];
        for (let k = keys.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [this.rareOrder[k], this.rareOrder[j]] = [this.rareOrder[j], this.rareOrder[k]]; }
      }
      const drawn = new Set(this.rareOrder);
      keys.splice(0, keys.length, ...this.rareOrder.filter((k) => keys.includes(k)), ...keys.filter((k) => !drawn.has(k)));
      const rare = rarelyPlayed(keys, this.playCounts, 0.34, 12);
      return songs.filter((t) => rare.has(t.group || t.file));
    }
    if (i === ARC) {
      if (!this.arc) return [];
      const target = this.arcTarget();
      this.arc.poolAt = target;
      const ids = arcPool(this.tempos(), target, ARC_POOL);
      const near = all.filter((t) => ids.has(t.id));
      return near.length ? near : all.filter((t) => t.id);
    }
    if (i === VERSUS) {
      const v = this.versusSides();
      if (!v) return [];
      const ok = { a: notAgain(v.a, this.notAgainSongs), b: notAgain(v.b, this.notAgainSongs) }; // side by side, so neither artist vanishes
      const p = analysedOnly ? perSide(ok.a, ok.b, (t) => !!t.id) : ok; // side by side: an artist with none analysed yet keeps every song
      return [...p.a, ...p.b];
    }
    let pool = i === 1 ? all.filter((t) => t.version.includes("slowed")) : i === 2 ? all.filter((t) => this.liked.has(t.file)) : all;
    if (!pool.length) pool = all;
    const analysed = analysedOnly ? pool.filter((t) => t.id) : [];
    return analysed.length ? analysed : pool;
  }

  /**
   * Play next (Round 4 experiment): `t` comes right after the song playing. In a walk, the walk's
   * pool narrows to that one song, so it comes in through a portal when there is one, else by a
   * cut, at the walk's usual time; in order, it joins the queue after this song. Not in the Jukebox
   * or Artist vs Artist, whose order is their point. False when it can't.
   */
playNext(t: Track): boolean {
    const here = this.live?.loaded?.track.file ?? this.queue[this.index]?.file; // the song playing, or the one loading (just after a page load)
    if (!this.lib || this.stationIndex < 0 || !here || this.jukeOn || this.inVersus || t.file === here || this.notAgainSongs.has(songKey(t)) || this.isBad(t.file)) return false; // a hidden or failed song: the walk would refuse it
    if (this.upNext?.picks.some((p) => p.file === t.file)) return false; // already waiting
    const walk = this.mixOn && !!this.mix; // the walk picks the songs (in order, Next follows the queue even with Forever on)
    if (walk && (!t.id || !this.lib?.graph?.get(t.id)?.walkable)) return false; // the walk can only go to an analysed song
    if (this.upNext && (this.upNext.pool !== undefined) !== walk) this.letGoOfUpNext(); // Shuffle changed since: start again
    if (walk) {
      if (this.upNext) this.upNext.picks.push(t);
      else {
        this.upNext = { picks: [t], pool: this.mix!.pool };
        this.aimAt(t);
      }
    } else {
      const waiting = this.upNext?.picks.length ?? 0;
      const before = this.queue.slice(0, Math.max(0, this.index)).filter((x) => x.file === t.file).length;
      this.queue = insertNext(this.queue, this.index, t, waiting);
      this.index -= before;
      if (this.upNext) this.upNext.picks.push(t);
      else this.upNext = { picks: [t], pool: undefined };
    }
    this.emit();
    return true;
  }

  /** Play next: the songs picked, in order, and (in a walk) the pool to give back once they have all come. */
  private upNext: { picks: Track[]; pool: Set<string> | null | undefined } | null = null;

  /** The walk's next song must be `t`: its pool narrows to it (a portal when there is one, else a cut). */
  private aimAt(t: Track): void {
    if (!this.mix) return;
    this.mix.pool = new Set([t.id]);
    if (this.mix.fallback !== t.id) this.mix.fallback = null; // the stored cut target was for the old pool
  }

  /** A picked song has come: on to the next pick, or (the last) the walk gets its pool back. */
  private upNextArrived(file: string): void {
    const u = this.upNext;
    if (!u || u.picks[0]?.file !== file) return;
    u.picks.shift();
    if (!u.picks.length) this.letGoOfUpNext();
    else if (u.pool !== undefined) this.aimAt(u.picks[0]);
  }

  /** Not again on a song waiting to come next: it leaves the picks (the walk aims at the next, or gets its pool back). */
  private dropPicks(key: string): void {
    const u = this.upNext;
    if (!u || !u.picks.some((p) => songKey(p) === key)) return;
    const firstGoes = songKey(u.picks[0]) === key;
    u.picks = u.picks.filter((p) => songKey(p) !== key);
    if (!u.picks.length) this.letGoOfUpNext();
    else if (firstGoes && u.pool !== undefined) this.aimAt(u.picks[0]);
    if (u.pool === undefined) this.queue = this.queue.filter((t, i) => i <= this.index || songKey(t) !== key); // in order: out of the queue ahead
  }

  /** The walk's pool; while a Play next waits, the pool it gets back once the songs have come. */
  private setPool(p: Set<string> | null): void {
    if (this.upNext && this.upNext.pool !== undefined) this.upNext.pool = p;
    else if (this.mix) this.mix.pool = p;
  }

  /** The picks have all come, or the station changed: the walk gets its pool back. */
  private letGoOfUpNext(): void {
    const u = this.upNext;
    if (!u) return;
    this.upNext = null;
    if (u.pool !== undefined && this.mix) this.mix.pool = u.pool;
  }

    /** More like this: the song it started from (its key and tempo). */
  private like: { id: string; camelot: string; bpm: number; title: string } | null = null;

  /**
   * More like this (Round 4 experiment): from the song playing, a walk through songs in a
   * compatible key near its tempo. The song carries on; what follows is like it. False without
   * an analysed song playing, or in the Jukebox. `from` (a song picked in the Crate): starts with that song instead.
   */
  startLike(from?: Track): boolean {
    const L = this.live?.loaded;
    const t = from ?? L?.track;
    const g = t?.id ? this.lib?.graph?.get(t.id) : undefined;
    if (!t || !g || g.bpm <= 0) return false;
    if (!L || t.file !== L.track.file) { // another song: the station starts with it
      this.like = { id: t.id, camelot: g.camelot, bpm: g.bpm, title: t.title };
      this.startStation(LIKE, t);
      return this.stationIndex === LIKE;
    }
    if (this.jukeOn) return false; // the Jukebox's song: pick it in the Crate to start from it
    this.letGoOfUpNext();
    this.like = { id: L.track.id, camelot: g.camelot, bpm: g.bpm, title: L.track.title };
    if (this.pending && this.pending.why !== "jump") this.cancelPending(); // a song change on its way was the old station's
    const pool = this.stationPool(LIKE);
    this.queue = this.stationQueue(LIKE, pool, L.track);
    this.index = 0;
    this.stationIndex = LIKE;
    this.mixOn = true;
    if (this.mix) this.mix.pool = new Set(pool.map((t) => t.id).filter(Boolean));
    this.plan = null;
    this.reenter(L.barT ? Math.max(0, barAt(L.barT, this.position())) : 0);
    this.emit();
    return true;
  }

  /** Rarely played: the random order its ties fall in, drawn once per start. */
  private rareOrder: string[] | null = null;

  startStation(i: number, picked?: Track): void {
    this.letGoOfUpNext();
    if (i === RARE) this.rareOrder = null; // a new draw
    if (!this.lib || i === JUKEBOX) return; // the Jukebox starts from its plan (startJukebox)
    if (i === VERSUS && !this.versus) return; // it starts from its two names (startVersus)
    if (i === ARC && !this.arc) return; // it starts from its length (startArc)
    if (i === LIKE && !this.like) return; // it starts from the song playing (startLike)
    const pool = this.stationPool(i);
    const queue = this.stationQueue(i, pool, picked);
    if (!queue.length) return;
    this.queue = queue;
    this.index = 0;
    this.stationIndex = i;
    this.mixOn = this.shuffle || this.stationIndex === ARC || this.stationIndex === LIKE; // the Tempo arc and More like this always walk
    this.leaveJukebox();
    if (this.mix) this.mix.pool = new Set(pool.map((t) => t.id).filter(Boolean));
    void this.startNow(queue[0], "start", !picked);
  }

  /** Shuffled: one version per song in random order (Late Night: any slowed one). In order: the crate's order. */
  private stationQueue(i: number, pool: Track[], picked?: Track): Track[] {
    if (i === VERSUS) {
      const v = this.versusSides();
      if (!v) return [];
      const inPool = new Set(pool);
      const a = v.a.filter((t) => inPool.has(t));
      const b = v.b.filter((t) => inPool.has(t));
      const order = (side: Track[], first?: Track) =>
        this.shuffle ? (first ? pickedFirst(this.oneEach(i, side), first) : this.oneEach(i, side)) : inOrder(groupTracks(side), first);
      return versusQueue(a, b, order, picked && (a.includes(picked) || b.includes(picked)) ? picked : undefined); // the playing song's side leads
    }
    if (!this.shuffle) return inOrder(groupTracks(this.stationPool(i, false)), picked); // whole songs: analysed or not
    const shuffled = this.oneEach(i, pool);
    return picked ? pickedFirst(shuffled, picked) : shuffled;
  }

  /** One version per song, in random order (Late Night: any slowed one; else the original half the time). */
  private oneEach(i: number, pool: Track[]): Track[] {
    const groups = new Map<string, Track[]>();
    for (const t of pool) groups.set(t.group || t.file, [...(groups.get(t.group || t.file) ?? []), t]);
    const shuffled = [...groups.values()]
      .map((vs) => (Math.random() < 0.5 && i !== 1 ? vs.find((v) => v.version === "original") : undefined) ?? vs[Math.floor(Math.random() * vs.length)])
      .sort(() => Math.random() - 0.5);
    return shuffled;
  }

  /** Shuffle on or off, from the song playing: it keeps playing, and what follows it changes. Saved. */
  toggleShuffle(): void {
    this.letGoOfUpNext(); // the queue and the walk are rebuilt for the other mode
    this.shuffle = !this.shuffle;
    localStorage.setItem("saics.shuffle", String(this.shuffle));
    const L = this.live?.loaded;
    if (L && !this.jukeOn && this.stationIndex >= 0 && this.stationIndex !== JUKEBOX) {
      if (this.pending && this.pending.why !== "jump") this.cancelPending(); // a song change on its way was the other mode's
      this.queue = this.stationQueue(this.stationIndex, this.stationPool(this.stationIndex), L.track);
      this.index = 0;
      this.mixOn = this.shuffle || this.stationIndex === ARC || this.stationIndex === LIKE; // the Tempo arc and More like this always walk
      this.plan = null;
      this.reenter(L.barT ? Math.max(0, barAt(L.barT, this.position())) : 0);
    }
    this.emit();
  }

  /** Speed: Normal, Slowed, Sped up or Nightcore, for every song from now on (`i`: SPEEDS). */
  setSpeed(i: number): void {
    if (i < 0 || i >= SPEEDS.length) return;
    this.wantSpeed = i;
    if (!this.pending) this.applySpeed();
    this.emit();
  }

  /** The next speed along: Normal → Slowed → Sped up → Nightcore → Normal. */
  cycleSpeed(): void {
    this.setSpeed(nextSpeed(this.wantSpeed ?? this.speedIndex));
  }

  /** The new speed from just after now, at the same place in the song, with a 50 ms crossfade. */
  private applySpeed(): void {
    const i = this.wantSpeed;
    this.wantSpeed = null;
    if (i == null || i === this.speedIndex) return;
    const old = this.rateOf(this.live?.loaded);
    this.speedIndex = i;
    if (this.endsAt != null) {
      const from = this.pausedAt || Date.now();
      this.endsAt = from + wallMsLeft(this.endsAt - from, old, this.rateOf(this.live?.loaded));
    }
    this.matchRate();
    this.emit();
  }

  /** The part playing goes on at the speed chosen, from the same place (nothing else scheduled). */
  private matchRate(): void {
    const s = this.live;
    if (!s || this.pending || s.rate === this.rateOf(s.loaded)) return;
    const when = this.ctx.currentTime + 0.06;
    this.seam(s.loaded, when, Math.min(songAt(s, when), s.loaded.buffer.duration - 0.05), SWITCH_S, { why: "speed" });
  }

  async togglePlay(): Promise<void> {
    if (!this.live) {
      if (this.lib?.tracks.length) this.startStation(0);
      return;
    }
    const g = this.master.gain;
    const now = this.ctx.currentTime;
    if (this.wantPlaying) {
      this.wantPlaying = false;
      this.pausedAt = Date.now(); // End on time's clock time moves on by the pause
      g.setValueAtTime(g.value, now);
      g.linearRampToValueAtTime(0, now + 0.1);
      await new Promise((r) => setTimeout(r, 120));
      await this.ctx.suspend();
    } else {
      this.wantPlaying = true;
      if (this.endsAt != null && this.pausedAt) this.endsAt += Date.now() - this.pausedAt;
      this.pausedAt = 0;
      await this.ctx.resume();
      g.cancelScheduledValues(this.ctx.currentTime);
      g.setValueAtTime(0, this.ctx.currentTime);
      g.linearRampToValueAtTime(1, this.ctx.currentTime + 0.1);
    }
    this.updateMedia();
    this.emit();
  }

  /** Next x1: a portal within two bars, else a different song now. Next x2: a different song now. */
  next(hard: boolean): void {
    const L = this.live?.loaded;
    if (!L || !this.lib) return;
    const bar = L.barT ? barAt(L.barT, this.position()) : -1;
    if (this.pending && this.pending.why === "jump") this.cancelPending();
    if (this.jukeOn && this.juke) {
      // Into the next slot's song; before the song has started, once it does.
      if (this.entered && this.juke.current === L.track.id) this.jukeNext(hard);
      else this.jukeSkip = hard;
      return;
    }
    if (!this.mixOn && this.stationIndex >= 0) {
      // In order (shuffle off): the next song in the crate's order, Forever on or off.
      const nxt = this.nextInQueue();
      if (nxt) void this.startNow(nxt, "skip");
      return;
    }
    if (!(hard && this.forever) && this.mixActive && this.entered && this.mix) {
      const m = this.mix.nextNow(bar);
      if (m) {
        void this.issueMove(hard ? { ...m, kind: "cut", at: -1 } : m, true);
        return;
      }
    }
    if (this.forever || this.mixActive) {
      const m = this.mix && this.entered ? this.mix.newSong(bar) : null;
      if (m) {
        void this.issueMove(m, true);
        return;
      }
      const v = this.inVersus ? this.versus!.side : null;
      const others = this.lib.tracks.filter((t) => t.file !== L.track.file && (!L.track.group || t.group !== L.track.group) && !this.isBad(t.file) && !this.notAgainSongs.has(songKey(t))
        && (!v || (v.has(t.file) && v.get(t.file) !== v.get(L.track.file))));
      const pick = others[Math.floor(Math.random() * others.length)];
      if (pick) void this.startNow(pick, "skip");
      return;
    }
    const nxt = this.nextInQueue();
    if (nxt) void this.startNow(nxt, "skip");
  }

  /** Jukebox Next: a portal into the next slot's song within two bars, else a cut on the phrase (x2: the next downbeat). */
  private jukeNext(hard: boolean): void {
    const L = this.live?.loaded;
    const j = this.juke;
    if (!L?.barT || !j) return;
    const m = j.skip(barAt(L.barT, this.position()), hard);
    if (!this.byId.has(m.to)) {
      j.markBad(m.to); // not in this folder: plan around it
      return;
    }
    void this.issueMove(m, true);
  }

  /** Previous: the song before when it has only just started, else from the top. */
  previous(): void {
    const L = this.live?.loaded;
    if (!L) return;
    if (this.jukeOn && this.juke && this.entered && this.juke.current === L.track.id) {
      // Within 5 s of the song starting: the previous slot's song (slot 1: from the top).
      const since = (performance.now() - this.songStartMs) / 1000;
      this.songStartMs = performance.now();
      if (since < 5) {
        const id = this.juke.back();
        const t = this.byId.get(id);
        if (id !== L.track.id && t) return void this.startNow(t, "skip");
      } else this.juke.restart();
      this.cancelPending();
      L.walk?.reset(0);
      this.seam(L, this.ctx.currentTime + 0.06, 0, SWITCH_S, { why: "start" });
      this.lastBar = -2;
      return;
    }
    if (this.position() < 5 && this.mixOn) {
      const t = this.trail.back((x) => !this.isBad(x.file) && !this.notAgainSongs.has(songKey(x)));
      if (t) return void this.startNow(t, "skip");
    } else if (this.position() < 5 && this.index > 0) {
      this.index--; // the song before, not an earlier turn of the same song
      void this.startNow(this.queue[this.index], "skip");
      return;
    }
    this.cancelPending();
    L.walk?.reset(0);
    this.seam(L, this.ctx.currentTime + 0.06, 0, SWITCH_S, { why: "start" });
    this.lastBar = -2;
  }

  /** Back to a station or a song: the saved Forever is in force again. */
  private leaveJukebox(): void {
    this.jukeOn = false;
    this.jukeSkip = null;
    this.foreverSetting.leaveJukebox();
    if (this.mix) this.mix.forever = this.forever;
  }

  toggleForever(): void {
    this.foreverSetting.toggle();
    if (this.mix) this.mix.forever = this.forever;
    if (this.juke) this.juke.forever = this.forever;
    if (!this.forever && this.pending?.why === "jump" && !this.ending) this.cancelPending(); // End on time's jumps stay
    localStorage.setItem("saics.forever", String(this.foreverSetting.saved));
    // Re-enter the walk so the change counts from the next bar.
    const L = this.live?.loaded;
    if (L) this.reenter(L.barT ? Math.max(0, barAt(L.barT, this.position())) : 0);
    this.emit();
  }

  /** Start the cross-song walk again from `bar` of the song playing (no portal brought us here). */
  private reenter(bar: number): void {
    const L = this.live?.loaded;
    if (!L) return;
    const g = this.lib?.graph?.get(L.track.id);
    this.entered = false;
    const w = this.walker;
    if (w && g && L.bundle && L.barT && this.mixActive) {
      w.enter(g, L.barT, L.bundle.sections, L.bundle.jumps, L.bundle.outroBar, L.bundle.loopable && !L.track.notLoopable, bar, null);
      this.entered = true;
    }
  }

  /** A hand on the record (turning it to find a place): the sound fades out and the walk waits. */
  hold(on: boolean): void {
    if (this.held === on) return;
    this.held = on;
    const g = this.master.gain;
    const now = this.ctx.currentTime;
    g.cancelScheduledValues(now);
    g.setValueAtTime(g.value, now);
    g.linearRampToValueAtTime(on || !this.wantPlaying ? 0 : 1, now + (on ? 0.08 : 0.15));
  }

  /** Play on from `seconds` of the song playing, on the nearest downbeat (jumps stay on the beat). */
  seek(seconds: number): void {
    const L = this.live?.loaded;
    if (!L) return;
    let at = Math.max(0, Math.min(seconds, L.buffer.duration - 1));
    let bar = 0;
    if (L.barT) {
      const t = L.barT;
      const n = t.length - 1;
      const i = barAt(t, at);
      if (i < 0) at = at < t[0] / 2 ? 0 : t[0];
      else {
        bar = Math.min(n - 1, at - t[i] > t[Math.min(n, i + 1)] - at ? i + 1 : i);
        at = t[bar];
      }
    }
    this.cancelPending();
    L.walk?.reset(bar);
    this.seam(L, this.ctx.currentTime + 0.03, at, SWITCH_S, { why: "start" });
    if (this.ctx.state !== "running" && this.pending) {
      // Paused: the clock isn't running to make the switch, so make it now.
      const prev = this.live!;
      this.live = this.pending;
      this.pending = null;
      try {
        prev.src.stop();
      } catch {
        /* never started */
      }
    }
    this.reenter(bar);
    this.lastBar = -2;
    this.emit();
  }

  // ── the Planned Jukebox ─────────────────────────────────────────────────────

  /** The saved plan: pins by file (slot -> file), and how many times each song plays through. */
  jukeboxSaved(): { pins: Map<number, string>; completions: number } {
    try {
      const o = JSON.parse(localStorage.getItem("saics.jukebox") ?? "{}");
      return { pins: new Map(Object.entries<string>(o.pins ?? {}).map(([k, v]) => [Number(k), v])), completions: o.completions ?? 2 };
    } catch {
      return { pins: new Map(), completions: 2 };
    }
  }

  private saveJukebox(pins: Map<number, string>, completions: number): void {
    localStorage.setItem("saics.jukebox", JSON.stringify({ pins: Object.fromEntries(pins), completions }));
  }

  /** Songs the PC can play: analysed files in this folder that aren't failing. */
  private jukePool(): Set<string> {
    return new Set((this.lib?.tracks ?? []).filter((t) => t.id && !this.isBad(t.file)).map((t) => t.id));
  }

  private jukeExclude(): Set<string> {
    const pool = this.jukePool();
    return new Set([...(this.lib?.graph?.keys() ?? [])].filter((id) => !pool.has(id)));
  }

  /** Pins by file (what's saved) as pins by analysis id (what the planner takes); a song no longer here drops out. */
  private pinIds(pins: Map<number, string>): Pins {
    const byFile = new Map((this.lib?.tracks ?? []).filter((t) => t.id).map((t) => [t.file, t.id]));
    return new Map([...pins].flatMap(([slot, file]) => (byFile.has(file) ? [[slot, byFile.get(file)!] as [number, string]] : [])));
  }

  /** A plan to show (nothing plays). Rejects with PlanError when the pins can't be planned. */
  planJukebox(pins: Map<number, string>, completions: number): Promise<JukeboxPlan> {
    if (!this.plans || !this.lib?.graph) return Promise.reject(new PlanError("No portals in this folder yet: analyse it on the laptop."));
    return this.plans.plan(this.pinIds(pins), completions, this.jukeExclude());
  }

  /** Start the Jukebox: the plan for `pins` (none: Blind), from slot 1. */
  async startJukebox(pins: Map<number, string>, completions: number): Promise<void> {
    const lib = this.lib;
    const graph = lib?.graph;
    if (!lib || !graph || !this.plans) throw new PlanError("No portals in this folder yet: analyse it on the laptop.");
    if (pins.size) this.saveJukebox(pins, completions);
    const ids = this.pinIds(pins);
    const plan = ids.size ? await this.plans.plan(ids, completions, this.jukeExclude()) : null;
    const pool = this.jukePool();
    let first = plan?.slots[0]?.track ?? null;
    if (!first) {
      const songs = [...pool].filter((id) => graph.get(id)?.walkable);
      first = songs[Math.floor(Math.random() * songs.length)] ?? null;
    }
    const t = first ? this.byId.get(first) : undefined;
    if (!first || !t) throw new PlanError("No analysed songs to play.");
    const w = new JukeboxWalk(graph, lib.jukebox, plan, completions, new Rng(), PACE, first);
    w.pool = pool;
    w.blocked = (id) => this.isBad(this.byId.get(id)?.file);
    this.foreverSetting.enterJukebox(); // a new ride: the saved Forever doesn't hold its songs
    w.forever = this.forever;
    this.juke = w;
    this.letGoOfUpNext();
    this.jukeOn = true;
    this.jukeSkip = null;
    this.mixOn = false;
    this.stationIndex = JUKEBOX;
    this.queue = [t];
    this.index = 0;
    this.bad.delete(t.file);
    await this.startNow(t);
    // The same song was already playing: no song change to enter the walk, so enter it here.
    if (this.juke === w && w.current == null && this.live?.loaded.track === t) this.reenter(0);
  }

  /** Mid-ride: re-plan every slot after the one playing; the song playing carries on. */
  async replanJukebox(pins: Map<number, string>, completions: number): Promise<void> {
    const j = this.juke;
    if (!this.jukeOn || !j || !this.plans || !this.lib?.graph) return this.startJukebox(pins, completions);
    this.saveJukebox(pins, completions);
    j.completions = completions;
    const job = j.replanJob(this.pinIds(pins));
    if (!job) return;
    const plan = await this.plans.plan(job.keep, job.completions, job.exclude, [job.slot, job.track, job.land]);
    j.applyPlan(job, plan); // dropped if the song changed meanwhile
    this.emit();
  }

  /** How often each song (by group) has been played on this PC: 30 s, or half a short song. */
  plays(): Record<string, number> {
    return this.playCounts;
  }

  /** The song groups coming up in the station's queue, in order. */
  queueGroups(): string[] {
    const n = this.queue.length;
    return Array.from({ length: n }, (_, k) => this.queue[(this.index + k) % n]).map((t) => t.group || t.file);
  }

  private countPlay(now: number): void {
    const dt = this.heardAt ? Math.min(1, now - this.heardAt) : 0;
    this.heardAt = now;
    const L = this.live?.loaded;
    if (!L || !this.playing || dt <= 0) return;
    if (this.inArc && this.arc) {
      this.arc.played += dt; // wall time: the ride's length is a length of time
      // The pool follows the arc: renewed when the target has moved 2 BPM.
      if (Math.abs(this.arcTarget() - this.arc.poolAt) >= 2 && this.mix) this.setPool(new Set(this.stationPool(ARC).map((t) => t.id)));
    }
    const key = this.counter.add(L.track.group || L.track.file, dt * (this.live?.rate ?? 1), L.buffer.duration);
    if (!key) return;
    this.playCounts = nextPlays(this.playCounts, key);
    this.justPlayed = heard(this.justPlayed, { file: L.track.file, at: Date.now() });
    localStorage.setItem("saics.heard", JSON.stringify(this.justPlayed));
    localStorage.setItem("saics.plays", JSON.stringify(this.playCounts));
  }

  /** Not again: keep this song (every version) out of stations and the walk, and move on; again: bring it back. */
  toggleNotAgain(t: Track | null): void {
    if (!t || !this.lib) return;
    const k = songKey(t);
    const hiding = !this.notAgainSongs.has(k);
    if (hiding) this.notAgainSongs.add(k);
    else this.notAgainSongs.delete(k);
    saveHidden(this.notAgainSongs);
    if (hiding) this.dropPicks(k); // a hidden song can't come next: the walk would refuse it
    if (this.mix && this.stationIndex >= 0) this.setPool(new Set(this.stationPool(this.stationIndex).map((x) => x.id).filter(Boolean)));
    if (hiding && this.live?.loaded.track && songKey(this.live.loaded.track) === k && !this.jukeOn) this.next(true);
    this.emit();
  }

  toggleLike(t: Track | null): void {
    if (!t) return;
    if (this.liked.has(t.file)) this.liked.delete(t.file);
    else this.liked.add(t.file);
    localStorage.setItem("saics.liked", JSON.stringify([...this.liked]));
    this.emit();
  }

  // ── the OS's media controls (keyboard keys, headset buttons) ─────────────────

  private silence: HTMLAudioElement | null = null;

  /** Chrome only shows media controls for a playing media element: a silent one keeps them up. */
  private updateMedia(): void {
    if (!("mediaSession" in navigator)) return;
    const t = this.live?.loaded.track;
    if (!this.silence) {
      this.silence = new Audio(silentWav());
      this.silence.loop = true;
    }
    if (this.playing) void this.silence.play().catch(() => {});
    else this.silence.pause();
    navigator.mediaSession.playbackState = this.playing ? "playing" : "paused";
    if (t) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: t.groupName && t.version !== "original" ? `${t.title}` : t.title,
        artist: this.forever ? "SAICS · Forever" : "SAICS",
        artwork: [{ src: "icons/icon-512.png", sizes: "512x512", type: "image/png" }],
      });
    }
  }

  dispose(): void {
    clearInterval(this.timer);
    void this.ctx.close();
  }
}

/** Two seconds of silence as a WAV data URL. */
function silentWav(): string {
  const rate = 8000;
  const n = rate * 2;
  const b = new DataView(new ArrayBuffer(44 + n));
  const w = (o: number, s: string) => [...s].forEach((c, i) => b.setUint8(o + i, c.charCodeAt(0)));
  w(0, "RIFF");
  b.setUint32(4, 36 + n, true);
  w(8, "WAVEfmt ");
  b.setUint32(16, 16, true);
  b.setUint16(20, 1, true);
  b.setUint16(22, 1, true);
  b.setUint32(24, rate, true);
  b.setUint32(28, rate, true);
  b.setUint16(32, 1, true);
  b.setUint16(34, 8, true);
  w(36, "data");
  b.setUint32(40, n, true);
  for (let i = 0; i < n; i++) b.setUint8(44 + i, 128);
  let s = "";
  new Uint8Array(b.buffer).forEach((x) => (s += String.fromCharCode(x)));
  return `data:audio/wav;base64,${btoa(s)}`;
}

const ARC_POOL = 12; // Tempo arc: the walk's pool, at least this many songs near the target

const LIKE_POOL = 12; // More like this: at least this many songs in the walk's pool
