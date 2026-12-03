/// <reference lib="webworker" />
import { JukeboxPlanner, PlanError, type JukeboxIndex } from "../core/jukebox";
import type { PortalGraph } from "../core/mixWalk";

/** The Jukebox's beam search, off the main thread (up to a second or two on a big library). */
let graph: PortalGraph = new Map();
let index: JukeboxIndex | null = null;

self.onmessage = (e: MessageEvent) => {
  const m = e.data;
  if (m.type === "library") {
    graph = m.graph;
    index = m.index;
    return;
  }
  try {
    const plan = new JukeboxPlanner(graph, index, m.exclude).plan(m.pins, m.completions, m.current ?? null);
    self.postMessage({ id: m.id, plan });
  } catch (err) {
    self.postMessage({ id: m.id, error: err instanceof PlanError ? err.message : String(err), bad: err instanceof PlanError });
  }
};
