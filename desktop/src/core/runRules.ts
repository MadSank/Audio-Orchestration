import type { Jump } from "./bundle";

export const FIRST_RUNS = 3;
/** A jump taken this recently doesn't come back yet (no circling a short loop). */
export const JUMP_REST_S = 60;
/** After this long without an ending, each time the jumps run out the song may end, with this chance. */
export const END_AFTER_S = 600;
export const END_CHANCE = 1 / 3;

/**
 * Port of RunRules.kt (itself engine/saics/jumps.py RunRules; keep all three in step). Which jumps
 * are used up, and the owner's rules for Forever (2026-12-20): a song that runs out of jumps gets
 * them all back; a run through it (top to end) may go without a jump, but never because they ran
 * out, and never in its first FIRST_RUNS runs; now and then a looping song ends (END_AFTER_S).
 */
export class RunRules {
  private used = new Map<string, number>();
  private at = new Map<string, number>();
  private run = 1;
  private taken = 0;
  private since: number | null = null; // when this run began
  private rolled = false; // this time the jumps ran out: asked whether to end
  private ending = false; // ... and it ends
  private good: Jump[];
  private roomy: Jump[];
  /** Jumps the walk can ever take: none before a minute is up, unless a jump lands before it. */
  private reach: Set<string>;

  constructor(barT: number[], jumps: Jump[], private lastBack: number | null, minTailS: number, takeMin: number) {
    const n = barT.length - 1;
    this.good = jumps.filter((j) => j.score >= takeMin && j.fromBar < n);
    this.roomy = this.good.filter((j) => barT[lastBack ?? n] - barT[j.toBar] >= minTailS);
    const can = [...this.roomy, ...jumps.filter((j) => j.fromBar === lastBack && j.toBar < j.fromBar && !this.roomy.includes(j))];
    const first = barT.findIndex((t, i) => i < n && t - barT[0] >= minTailS);
    let low = first < 0 ? n : first;
    let here: Jump[];
    for (;;) {
      here = can.filter((j) => j.fromBar >= low);
      const down = Math.min(low, ...here.map((j) => j.toBar));
      if (down === low) break;
      low = down;
    }
    this.reach = new Set(here.map((j) => j.label));
  }

  uses(j: Jump): number {
    return this.used.get(j.label) ?? 0;
  }

  take(j: Jump, t: number): void {
    this.used.set(j.label, this.uses(j) + 1);
    this.at.set(j.label, t);
    this.taken++;
    this.rolled = false;
  }

  /** Every jump was used: all of them are new again, but for one only just taken; or, now and then,
   *  the song is left to end. `rnd` gives a random number from 0 to 1. */
  giveBack(t: number, rnd: () => number): void {
    this.since ??= t;
    if (!this.reach.size || ![...this.reach].every((k) => this.used.has(k))) return;
    if (!this.rolled && t - this.since >= END_AFTER_S) {
      this.rolled = true;
      this.ending = rnd() < END_CHANCE;
    }
    if (this.ending) return;
    for (const k of [...this.used.keys()]) if (t - this.at.get(k)! >= JUMP_REST_S) this.used.delete(k);
  }

  /** The jump to take at `bar` because this early run would otherwise have none. */
  must(bar: number): Jump | null {
    if (this.run > FIRST_RUNS || this.taken > 0) return null;
    if (this.lastBack != null && bar <= this.lastBack) return null; // the jump before the ending is still to come
    for (const pool of [this.roomy, this.good]) {
      const ahead = pool.filter((j) => j.fromBar >= bar && !this.used.has(j.label));
      if (!ahead.length) continue;
      if (Math.max(...ahead.map((j) => j.fromBar)) !== bar) return null; // a later one can still come by itself
      return ahead.filter((j) => j.fromBar === bar).reduce((a, b) => (b.score > a.score ? b : a));
    }
    return null;
  }

  /** From the top, by itself: a new run, every jump new again. */
  again(): void {
    this.fresh();
    this.run++;
  }

  /** Every jump is new again, in the same run. */
  fresh(): void {
    this.used.clear();
    this.taken = 0;
    this.since = null;
    this.rolled = this.ending = false;
  }

  /** The song came on (again): its first run. */
  newVisit(): void {
    this.fresh();
    this.run = 1;
  }
}
