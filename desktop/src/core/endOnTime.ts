import type { LengthPlan } from "./fit";

export type EndStep = { kind: "play" } | { kind: "jump"; toBar: number; label: string } | { kind: "end" } | { kind: "lost" };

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
