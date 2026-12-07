import type { Jump } from "./bundle";
import { planLength, type LengthPlan } from "./fit";

export type EndStep = { kind: "play" } | { kind: "jump"; toBar: number; label: string } | { kind: "end" } | { kind: "lost" };

/**
 * The plan for End on time: `remaining` seconds from bar `boundary` to the real ending. Within 3 %
 * (at least half a bar) when it can; a timer would rather end 6 % off on the music than not at all.
 */
export function endPlan(barT: number[], jumps: Jump[], remaining: number, boundary: number): LengthPlan | null {
  const halfBar = (barT[boundary + 1] - barT[boundary]) / 2;
  return planLength(barT, jumps, remaining, boundary, Math.max(0.03 * remaining, halfBar)) ?? planLength(barT, jumps, remaining, boundary, Math.max(0.06 * remaining, halfBar));
}

/**
 * End on time (docs/features/02): follows a LengthPlan made from the bar about to play, asked one
 * bar ahead like the Forever walk. "lost" when the song is not where the plan expects (a seek,
 * Previous): the player then replans or lets go.
 */
export class EndOnTime {
  private k = 0; // the next planned jump
  private expect: number; // the bar the plan expects next

  constructor(
    readonly plan: LengthPlan,
    private n: number,
    firstBar?: number,
  ) {
    this.expect = firstBar ?? -1;
  }

  step(bar: number): EndStep {
    if (this.expect >= 0 && bar !== this.expect) return { kind: "lost" };
    const j = this.plan.jumps[this.k];
    if (j && bar === j.fromBar) {
      this.k++;
      this.expect = j.toBar + 1;
      return { kind: "jump", toBar: j.toBar, label: j.label };
    }
    if (bar >= this.n) return { kind: "end" };
    this.expect = bar + 1;
    return { kind: "play" };
  }
}
