import type { Jump } from "./bundle";

export const FIRST_RUNS = 3;
/**
 * Port of RunRules.kt (itself engine/saics/jumps.py RunRules; keep all three in step). Which jumps
 * are used up. They all come back when the song has finished, never during it (owner, 2026-12-25).
 * With Forever on, each of a song's first FIRST_RUNS runs (top to end) has a jump, if it has a good
 * one; later runs may go without (2026-12-20).
 */
export class RunRules {
  private used = new Map<string, number>();
  private run = 1;
  private taken = 0;
  private good: Jump[];
  private roomy: Jump[];

  constructor(barT: number[], jumps: Jump[], private lastBack: number | null, minTailS: number, takeMin: number) {
    const n = barT.length - 1;
    this.good = jumps.filter((j) => j.score >= takeMin && j.fromBar < n);
    this.roomy = this.good.filter((j) => barT[lastBack ?? n] - barT[j.toBar] >= minTailS);
  }

  uses(j: Jump): number {
    return this.used.get(j.label) ?? 0;
  }

  take(j: Jump): void {
    this.used.set(j.label, this.uses(j) + 1);
    this.taken++;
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
  }

  /** The song came on (again): its first run. */
  newVisit(): void {
    this.fresh();
    this.run = 1;
  }
}
