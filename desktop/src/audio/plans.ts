import { PlanError, type JukeboxIndex, type JukeboxPlan, type Pins } from "../core/jukebox";
import type { PortalGraph } from "../core/mixWalk";

/** Asks the planning worker for a plan; a refused pin rejects with PlanError (its message is for the owner). */
export class Plans {
  private worker = new Worker(new URL("./planWorker.ts", import.meta.url), { type: "module" });
  private waiting = new Map<number, [(p: JukeboxPlan) => void, (e: Error) => void]>();
  private next = 1;

  constructor() {
    this.worker.onmessage = (e: MessageEvent) => {
      const w = this.waiting.get(e.data.id);
      if (!w) return;
      this.waiting.delete(e.data.id);
      if (e.data.plan) w[0](e.data.plan);
      else w[1](e.data.bad ? new PlanError(e.data.error) : new Error(e.data.error));
    };
  }

  setLibrary(graph: PortalGraph, index: JukeboxIndex | null): void {
    this.worker.postMessage({ type: "library", graph, index });
  }

  plan(pins: Pins, completions: number, exclude: Set<string>, current: [number, string, number] | null = null): Promise<JukeboxPlan> {
    const id = this.next++;
    return new Promise((ok, fail) => {
      this.waiting.set(id, [ok, fail]);
      this.worker.postMessage({ type: "plan", id, pins, completions, exclude, current });
    });
  }
}
