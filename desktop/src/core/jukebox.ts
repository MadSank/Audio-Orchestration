import type { Jump, Section } from "./bundle";
import { ForeverWalk, PACE } from "./foreverWalk";
import { MIN_DWELL_S, NEXT_REACH_BARS, NO_REPEAT_COUNT, PORTAL_SCORE_MIN, type Decision, type Edge, type GraphTrack, type Move, type PortalGraph } from "./mixWalk";
import { Rng } from "./rng";

/**
 * The Planned Jukebox on the PC: a port of the phone's Jukebox.kt (itself engine/saics/jukebox.py;
 * same rules and constants, keep all three in step). Design:
 * docs/superpowers/specs/2026-12-03-planned-jukebox-design.md.
 */

/** `.saics/jukebox.json` (engine/saics/schema.py JukeboxIndex): per-song facts for the planner. */
export type JukeboxIndex = Map<string, { finalFrom: number; cutAt: number; barS: number }>;
export const JUKEBOX_SCHEMA = "saics.jukebox/1";

/** Null when missing, unreadable or another schema: the planner then uses the whole song. */
export function parseJukeboxIndex(text: string): JukeboxIndex | null {
  try {
    const o = JSON.parse(text);
    if (o.schema !== JUKEBOX_SCHEMA) return null;
    const out: JukeboxIndex = new Map();
    for (const [id, t] of Object.entries<Record<string, number>>(o.tracks)) {
      out.set(id, { finalFrom: Number(t.final_from), cutAt: Number(t.cut_at), barS: Number(t.bar_s) });
    }
    return out;
  } catch {
    return null;
  }
}

/** How the song in one slot hands off into the next slot's file. */
export interface Handoff {
  kind: string; // portal | cut
  at: number; // exit bar in the outgoing song
  toBar: number; // landing bar in the next one
  score: number;
  pair: string;
  offsetMs: number;
  value: number; // portal: 1 + score; cut: [0, 1) from tempo, key and exits
}

export interface JukeboxSlot {
  slot: number;
  track: string;
  pinned: boolean;
  landBar: number;
  handoff: Handoff | null;
}

export interface JukeboxPlan {
  slots: JukeboxSlot[];
  repeats: boolean;
  completions: number;
}

export type Pins = Map<number, string>; // slot -> track id

export const trackAt = (p: JukeboxPlan, slot: number): string | null => p.slots.find((s) => s.slot === slot)?.track ?? null;
export const pinsOf = (p: JukeboxPlan): Pins => new Map(p.slots.filter((s) => s.pinned).map((s) => [s.slot, s.track]));

/** Pins that can't be planned (the phone's IllegalArgumentException): the message is for the owner. */
export class PlanError extends Error {}

/** portals.camelot_compatible: same key, a neighbour on the wheel, or the relative key. */
export function camelotCompatible(a: string, b: string): boolean {
  if (a.length < 2 || b.length < 2) return false;
  const na = Number(a.slice(0, -1));
  const nb = Number(b.slice(0, -1));
  if (!Number.isInteger(na) || !Number.isInteger(nb)) return false;
  if (a.at(-1) === b.at(-1)) return [0, 1, 11].includes((((na - nb) % 12) + 12) % 12);
  return na === nb;
}

export const COMPLETIONS = 2; // owner's default; a setting (1-5)
export const BEAM = 256;
const CUT_TEMPO_SPAN = 0.08;

/** Relative tempo difference with half and double time folded in. */
export function tempoGap(a: number, b: number): number {
  if (a <= 0 || b <= 0) return 1;
  return Math.min(...[1, 2, 0.5].map((r) => Math.abs(a * r - b) / Math.min(a * r, b)));
}

export function cutValue(x: GraphTrack, y: GraphTrack): number {
  const tempo = Math.max(0, 1 - tempoGap(x.bpm, y.bpm) / CUT_TEMPO_SPAN);
  const key = camelotCompatible(x.camelot, y.camelot) ? 1 : 0;
  return 0.5 * tempo + 0.4 * key + 0.1 * (y.exits > 0 ? 1 : 0);
}

interface St {
  value: number;
  gap: number;
  path: string[];
  lands: number[];
  hs: Handoff[];
  used: Set<string>;
  rep: boolean;
  ids: string;
}

const st = (value: number, gap: number, path: string[], lands: number[], hs: Handoff[], used: Set<string>, rep: boolean): St => ({
  value, gap, path, lands, hs, used, rep, ids: path.join("\u0000"),
});

const order = (a: { value: number; gap: number; ids: string }, b: { value: number; gap: number; ids: string }) => b.value - a.value || a.gap - b.gap || (a.ids < b.ids ? -1 : a.ids > b.ids ? 1 : 0);

/** jukebox.plan_queue / handoff. `exclude`: songs the PC can't play (never planned). */
export class JukeboxPlanner {
  constructor(private graph: PortalGraph, private index: JukeboxIndex | null, private exclude: Set<string> = new Set()) {}

  finalFrom(t: GraphTrack): number {
    return this.index?.get(t.id)?.finalFrom ?? 0;
  }

  cutAt(t: GraphTrack): number {
    return this.index?.get(t.id)?.cutAt ?? t.bars;
  }

  barS(t: GraphTrack): number {
    return this.index?.get(t.id)?.barS ?? (t.bpm > 0 ? 240 / t.bpm : 2);
  }

  /** The best hand-off from `x` (entered at `land`) into `y`, on x's final stretch. */
  handoff(x: GraphTrack, land: number, y: GraphTrack, completions: number): Handoff {
    const ff = this.finalFrom(x);
    const late = completions === 1 && land >= ff;
    let best: Edge | null = null;
    for (const e of x.portals) {
      if (e.to !== y.id || e.sameGroup || e.score < PORTAL_SCORE_MIN || !y.walkable) continue;
      if (e.fromBar < ff || e.fromBar >= x.bars) continue;
      if (late && (e.fromBar - land) * this.barS(x) < MIN_DWELL_S) continue;
      if (!best || e.score > best.score) best = e;
    }
    if (best) return { kind: "portal", at: best.fromBar, toBar: best.toBar, score: best.score, pair: best.pair, offsetMs: best.offsetMs, value: 1 + best.score };
    let at = this.cutAt(x);
    if (late && at <= land) at = x.bars;
    return { kind: "cut", at, toBar: y.entries[0], score: 0, pair: "cut", offsetMs: 0, value: cutValue(x, y) };
  }

  private key(id: string): string {
    return this.graph.get(id)!.key;
  }

  private check(pins: Pins, current: [number, string, number] | null): void {
    for (const [slot, id] of pins) {
      if (slot < 1) throw new PlanError(`slot ${slot}: slots start at 1`);
      const t = this.graph.get(id);
      if (!t) throw new PlanError(`${id}: not in the portal graph`);
      if (!t.walkable || this.exclude.has(id)) throw new PlanError(`${id}: can't be played`);
    }
    const slots = [...pins.keys()].sort((a, b) => a - b);
    for (let i = 1; i < slots.length; i++) {
      if (slots[i] - slots[i - 1] < 2) throw new PlanError(`slots ${slots[i - 1]} and ${slots[i]}: pinned songs need a song between them`);
    }
    const groups = slots.map((s) => this.key(pins.get(s)!));
    if (new Set(groups).size !== groups.length) throw new PlanError("two pinned songs are versions of the same song");
    if (current) {
      for (const s of slots) {
        if (!(s > current[0] || (s === current[0] && pins.get(s) === current[1]))) throw new PlanError(`slot ${s} has already played`);
      }
    }
  }

  /** The pins' checks alone (no planning). */
  validate(pins: Pins): void {
    this.check(pins, null);
  }

  /** Fills the slots up to the last pin; `current` = (slot, track, landing bar) re-plans from the song playing. */
  plan(pins: Pins, completions = COMPLETIONS, current: [number, string, number] | null = null, beam = BEAM): JukeboxPlan {
    this.check(pins, current);
    const start = current?.[0] ?? 1;
    const last = Math.max(start, ...pins.keys());
    const pinnedGroups = new Set([...pins.values()].map((id) => this.key(id)));
    const walkable = [...this.graph.values()].filter((t) => t.walkable && !this.exclude.has(t.id)).map((t) => t.id).sort();
    const cands = walkable.filter((id) => !pinnedGroups.has(this.key(id)));
    const cache = new Map<string, Handoff>();
    const hand = (x: string, land: number, y: string): Handoff => {
      const k = `${x}\u0000${land}\u0000${y}`;
      let h = cache.get(k);
      if (!h) {
        h = this.handoff(this.graph.get(x)!, land, this.graph.get(y)!, completions);
        cache.set(k, h);
      }
      return h;
    };
    const gapOf = (x: string, y: string) => tempoGap(this.graph.get(x)!.bpm, this.graph.get(y)!.bpm);
    // Candidates stay light until they make the beam: only the kept ones copy their path.
    type Cand = { s: St; y: string; h: Handoff; value: number; gap: number; ids: string; rep: boolean };
    const cand = (s: St, y: string, h: Handoff, penalty: number, rep: boolean): Cand => ({
      s, y, h, value: s.value + h.value - penalty, gap: s.gap + gapOf(s.path.at(-1)!, y), ids: `${s.ids}\u0000${y}`, rep,
    });
    const grow = (c: Cand): St => ({
      value: c.value, gap: c.gap, path: [...c.s.path, c.y], lands: [...c.s.lands, c.h.toBar], hs: [...c.s.hs, c.h],
      used: new Set([...c.s.used, this.key(c.y)]), rep: c.rep, ids: c.ids,
    });

    const first = pins.get(1);
    let states: St[] = current
      ? [st(0, 0, [current[1]], [current[2]], [], new Set([this.key(current[1])]), false)]
      : first
        ? [st(0, 0, [first], [0], [], new Set([this.key(first)]), false)]
        : cands.map((id) => st(0, 0, [id], [0], [], new Set([this.key(id)]), false));
    for (let slot = start + 1; slot <= last; slot++) {
      const nxt: Cand[] = [];
      const pin = pins.get(slot);
      const options = pin != null ? [pin] : cands;
      for (const s of states) {
        const x = s.path.at(-1)!;
        for (const y of options) {
          if (pin == null && s.used.has(this.key(y))) continue;
          nxt.push(cand(s, y, hand(x, s.lands.at(-1)!, y), 0, s.rep));
        }
      }
      if (!nxt.length) {
        // The pool is too small: allow a repeat (never the song before or after).
        const afterId = pins.get(slot + 1);
        const after = afterId != null ? this.key(afterId) : null;
        for (const s of states) {
          const x = s.path.at(-1)!;
          for (const y of walkable) {
            if (this.key(y) === this.key(x) || this.key(y) === after) continue;
            nxt.push(cand(s, y, hand(x, s.lands.at(-1)!, y), 0.5, true));
          }
        }
      }
      nxt.sort(order);
      states = nxt.slice(0, beam).map(grow);
    }
    const best = states.length ? [...states].sort(order)[0] : null;
    if (!best) return { slots: [], repeats: false, completions };
    const slots = best.path.map((id, i) => ({ slot: start + i, track: id, pinned: pins.has(start + i), landBar: best.lands[i], handoff: best.hs[i] ?? null }));
    return { slots, repeats: best.rep, completions };
  }
}

/** What a re-plan needs, taken from the walk; the planning itself may run elsewhere (`planFor`). */
export interface ReplanJob {
  keep: Pins;
  slot: number;
  track: string;
  land: number;
  completions: number;
  exclude: Set<string>;
}

/**
 * jukebox.JukeboxWalk: plays a plan (or Blind), one bar ahead of the audio. The player calls
 * `enter` when a song starts (or after a seek) and `step` once a bar. A song's end is a
 * completion: the walk answers a repeat-one ("end") until the last one, then the hand-off.
 */
export class JukeboxWalk {
  plan: JukeboxPlan | null;
  slot: number;
  done = 0; // completions finished in this song
  forever = false;
  pool: Set<string> | null = null;
  blocked: (id: string) => boolean = () => false;
  readonly history: (string | null)[] = []; // track per slot played, slot 1 first

  private bad = new Set<string>();
  private cur: GraphTrack | null = null;
  private land = 0;
  private walk: ForeverWalk | null = null;
  private finalFrom = 0;
  private n = 0;
  private expectBack: string | null = null;
  private blind: [string, Handoff] | null = null;
  private sections: Section[] = [];
  private awaiting: string | null; // the plan's first song; anything entered before it is the old station's

  constructor(
    private graph: PortalGraph,
    private index: JukeboxIndex | null,
    plan: JukeboxPlan | null,
    public completions: number = COMPLETIONS, // songs per pass; the owner may change it mid-ride (Re-plan)
    private rng: Rng = new Rng(),
    private pace: [number, number] = PACE,
    startTrack: string | null = null,
  ) {
    this.plan = plan;
    this.slot = plan?.slots[0]?.slot ?? 1;
    this.awaiting = startTrack;
  }

  get current(): string | null {
    return this.cur?.id ?? null;
  }

  private excluded(): Set<string> {
    const p = this.pool;
    if (!p) return new Set(this.bad);
    return new Set([...this.bad, ...[...this.graph.keys()].filter((id) => !p.has(id))]); // only songs the PC has
  }

  private planner(): JukeboxPlanner {
    return new JukeboxPlanner(this.graph, this.index, this.excluded());
  }

  enter(
    track: GraphTrack, times: number[], secs: Section[], jumps: Jump[], outro: number | null, loopable: boolean,
    bar: number, _came: [string, number, number] | null = null, _cameOffset = 0,
  ): void {
    if (this.awaiting) {
      if (track.id !== this.awaiting) return;
      this.awaiting = null;
    }
    const prev = this.cur;
    if (prev && track.id !== prev.id && track.key !== prev.key) {
      if (this.expectBack !== track.id) this.slot++; // a hand-off, a skip, or a replacement: the next slot
      this.done = 0;
      this.blind = null;
    } // another version of the same song: same slot, same completions
    this.expectBack = null;
    this.cur = track;
    this.land = Math.max(0, bar);
    this.n = times.length - 1;
    this.sections = secs;
    const w = new ForeverWalk(times, secs, jumps, outro, loopable, this.rng.nextSeed(), this.pace);
    if (bar > 0) w.reset(bar);
    this.walk = w;
    this.finalFrom = this.index?.get(track.id)?.finalFrom ?? (w.lastBack != null ? w.lastBack + 1 : 0);
    while (this.history.length < this.slot) this.history.push(null);
    this.history[this.slot - 1] = track.id;
  }

  private finalPass(): boolean {
    return !this.forever && this.done >= this.completions - 1;
  }

  /** (next slot's file, hand-off from here): from the plan, else Blind. */
  target(): [string, Handoff] {
    const c = this.cur!;
    const p = this.plan;
    const nxt = p?.slots.find((s) => s.slot === this.slot + 1);
    if (p && nxt) {
      const here = p.slots.find((s) => s.slot === this.slot);
      const h = here?.handoff && here.track === c.id && here.landBar === this.land
        ? here.handoff
        : this.planner().handoff(c, this.land, this.graph.get(nxt.track)!, this.completions);
      return [nxt.track, h];
    }
    if (this.blind) return this.blind;
    const recent = new Set(
      this.history.slice(-NO_REPEAT_COUNT).filter((x): x is string => !!x).map((id) => this.graph.get(id)?.key).filter((k): k is string => !!k),
    );
    let best: [number, string, Handoff] | null = null;
    const planner = this.planner();
    for (const id of [...this.graph.keys()].sort()) {
      const t = this.graph.get(id)!;
      if (!t.walkable || this.bad.has(id) || this.blocked(id) || (this.pool && !this.pool.has(id)) || recent.has(t.key) || t.key === c.key) continue;
      const h = planner.handoff(c, this.land, t, this.completions);
      const v = h.value + this.rng.nextDouble() * 0.02;
      if (!best || v > best[0]) best = [v, id, h];
    }
    let pick: [string, Handoff];
    if (best) pick = [best[1], best[2]];
    else {
      const other = [...this.graph.values()].filter((t) => t.walkable && t.key !== c.key && !this.bad.has(t.id)).map((t) => t.id).sort()[0] ?? c.id;
      pick = [other, planner.handoff(c, this.land, this.graph.get(other)!, this.completions)];
    }
    this.blind = pick;
    return pick;
  }

  step(bar: number): Decision {
    const c = this.cur;
    const w = this.walk;
    if (!c || !w) return { kind: "carry" };
    if (bar >= this.n) {
      if (!this.forever) this.done++; // Forever holds the song without using up its completions
      if (this.forever || this.done < this.completions) {
        w.repeatOne();
        this.land = 0;
        return { kind: "leave", move: mv("end", c.id, 0, bar, "repeat") };
      }
      const [id, h] = this.target(); // the planned exit didn't happen: cut at the end
      return { kind: "leave", move: mv("cut", id, h.toBar, bar, "cut") };
    }
    const fin = this.finalPass();
    w.stopAt = fin ? this.finalFrom : Number.MAX_SAFE_INTEGER;
    if (fin) {
      const [id, h] = this.target();
      if (bar === h.at) return { kind: "leave", move: mv(h.kind, id, h.toBar, bar, h.pair, h.score, h.offsetMs) };
    }
    w.forever = this.forever; // only then: otherwise its completions must be able to come
    const r = w.step(bar);
    if (r.kind === "play" && r.jump) return { kind: "jump", jump: r.jump, why: r.why };
    return { kind: "carry" };
  }

  private isPhrase(bar: number): boolean {
    if (bar === 0) return true;
    const s = this.sections.find((x) => bar >= x.startBar && bar < x.endBar);
    return !!s && (bar - s.startBar) % 4 === 0;
  }

  private nextPhrase(bar: number): number {
    for (let b = bar + 1; b < this.n; b++) if (this.isPhrase(b)) return b;
    return this.n;
  }

  /** Next: into the next slot's file. A portal within NEXT_REACH_BARS, else a cut on the next
   *  phrase (hard: the next downbeat), landing where a portal into it would. */
  skip(bar: number, hard: boolean): Move {
    const [id] = this.target();
    const c = this.cur!;
    const into = c.portals.filter((e) => e.to === id && !e.sameGroup && e.score >= PORTAL_SCORE_MIN);
    const top = (es: Edge[]) => es.reduce<Edge | null>((a, e) => (!a || e.score > a.score ? e : a), null);
    if (!hard) {
      const e = top(into.filter((x) => x.fromBar > bar && x.fromBar <= bar + NEXT_REACH_BARS));
      if (e) return mv("portal", id, e.toBar, e.fromBar, e.pair, e.score, e.offsetMs);
    }
    const landing = top(into)?.toBar ?? this.graph.get(id)!.entries[0];
    return mv("cut", id, landing, hard ? bar + 1 : this.nextPhrase(bar), "cut");
  }

  /** Previous: the song from its top, completions back to 0. */
  restart(): void {
    this.done = 0;
    this.land = 0;
    this.walk?.resetBans();
    this.walk?.reset(0);
  }

  /** Previous within 5 s: the previous slot's song (slot 1: a restart). The player then plays it. */
  back(): string {
    const c = this.cur!;
    if (this.slot <= 1) {
      this.restart();
      return c.id;
    }
    this.slot--;
    const prev = (this.plan && trackAt(this.plan, this.slot)) ?? this.history[this.slot - 1] ?? c.id;
    this.expectBack = prev;
    this.done = 0;
    return prev;
  }

  replanJob(pins: Pins): ReplanJob | null {
    const c = this.cur;
    if (!c) return null;
    const keep: Pins = new Map([...pins].filter(([s, t]) => s > this.slot || (s === this.slot && t === c.id)));
    return { keep, slot: this.slot, track: c.id, land: this.land, completions: this.completions, exclude: this.excluded() };
  }

  /** Installs `plan` if the walk is still where `job` found it; false: dropped (the slot moved). */
  applyPlan(job: ReplanJob, plan: JukeboxPlan): boolean {
    if (this.cur?.id !== job.track || this.slot !== job.slot) return false;
    this.plan = plan;
    this.blind = null;
    return true;
  }

  /** A pin moved: re-plan every slot after this one; the song playing stays. */
  replan(pins: Pins): void {
    const job = this.replanJob(pins);
    if (job) this.applyPlan(job, JukeboxWalk.planFor(this.graph, this.index, job));
  }

  /** The next hand-off, once the song is on its last pass (shown on Now Playing). */
  peek(bar: number): Move | null {
    if (!this.cur || !this.finalPass()) return null;
    const [id, h] = this.target();
    return h.at > bar ? mv(h.kind, id, h.toBar, h.at, h.pair, h.score, h.offsetMs) : null;
  }

  left(): void {}

  /** This song won't play on the PC: plan around it from the slot playing. */
  markBad(id: string): void {
    this.bad.add(id);
    this.blind = null;
    const p = this.plan;
    if (!p) return;
    if (!p.slots.some((s) => s.slot > this.slot && s.track === id)) return;
    const out = this.excluded(); // the planner refuses a pin it's told to leave out
    try {
      this.replan(new Map([...pinsOf(p)].filter(([, t]) => !out.has(t))));
    } catch {
      this.plan = null; // no order works any more: on without a plan, rather than stuck at this song
    }
  }

  /** The beam search for `job`. */
  static planFor(graph: PortalGraph, index: JukeboxIndex | null, job: ReplanJob): JukeboxPlan {
    return new JukeboxPlanner(graph, index, job.exclude).plan(job.keep, job.completions, [job.slot, job.track, job.land]);
  }
}

const mv = (kind: string, to: string, toBar: number, at: number, pair = "", score = 0, offsetMs = 0): Move => ({
  kind, to, toBar, at, pair, score, offsetMs,
});
