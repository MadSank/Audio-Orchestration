import type { Jump } from "./bundle";
import { TAKE_MIN } from "./foreverWalk";

/**
 * Fit to length and End on time (docs/features/01, 02): a run of bars and jumps that lasts a
 * target time and ends on the song's real ending. Searched breadth-first over the jump graph:
 * a plan is scored by how far off it is plus JUMP_COST a jump; ties go to the one whose weakest
 * jump is best. Jumps follow ForeverWalk's rules: repeat and break jumps scored at least
 * TAKE_MIN, and at least MIN_RUN bars between landing and the next jump (no stutters).
 */
export interface LengthPlan {
  segments: [number, number][]; // song seconds, played in order
  jumps: Jump[];
  seconds: number;
  off: number; // seconds against the target (negative: short)
}

export const MIN_RUN = 4;
const MAX_JUMPS = 40;
const STEP_S = 0.25;
export const JUMP_COST = 0.25; // seconds of closeness one more jump must buy // states closer than this in elapsed time are the same state

interface Node {
  land: number; // bar landed on (or the start bar)
  at: number; // song seconds where this run starts
  elapsed: number;
  parent: Node | null;
  jump: Jump | null;
  late?: boolean; // starts at a later section, the intro cut (costs JUMP_COST, like a jump)
}

/**
 * Plan `target` seconds from `startBar` (0: the very start of the audio, pickup included) to the
 * end. Each extra jump costs JUMP_COST seconds of closeness. `slack`: how far off the plan may be
 * (default half a bar); null when nothing comes that close.
 */
export function planLength(barT: number[], jumps: Jump[], target: number, startBar = 0, slack?: number, laterStarts: number[] = []): LengthPlan | null {
  const n = barT.length - 1;
  if (n < 1 || !(target > 0) || startBar < 0 || startBar >= n) return null;
  const end = barT[n];
  const bars = barT.slice(1).map((t, i) => t - barT[i]).sort((a, b) => a - b);
  const allow = slack ?? bars[bars.length >> 1] / 2;
  const usable = jumps.filter((j) => (j.kind === "repeat" || j.kind === "break") && j.score >= TAKE_MIN && j.fromBar > 0 && j.fromBar < n && j.toBar >= 0 && j.toBar < n);

  let layer: Node[] = [{ land: startBar, at: startBar === 0 ? 0 : barT[startBar], elapsed: 0, parent: null, jump: null }];
  for (const b of laterStarts) if (b > startBar && b < n - MIN_RUN) layer.push({ land: b, at: barT[b], elapsed: 0, parent: null, jump: null, late: true });
  const seen = new Set<string>();
  let best: { node: Node; off: number; cost: number; weakest: number } | null = null;
  for (let depth = 0; depth <= MAX_JUMPS && layer.length; depth++) {
    if (best && depth * JUMP_COST >= best.cost) break; // nothing deeper can beat it
    for (const node of layer) {
      const off = node.elapsed + (end - node.at) - target;
      if (Math.abs(off) > allow + 1e-9) continue;
      const cost = Math.abs(off) + (depth + (root(node).late ? 1 : 0)) * JUMP_COST;
      const weakest = Math.min(1, ...chain(node).map((j) => j.score));
      if (!best || cost < best.cost - 1e-9 || (cost <= best.cost + 1e-9 && weakest > best.weakest)) best = { node, off, cost, weakest };
    }
    const next: Node[] = [];
    for (const node of layer) {
      for (const j of usable) {
        if (j.fromBar < node.land + MIN_RUN) continue;
        const elapsed = node.elapsed + barT[j.fromBar] - node.at;
        if (elapsed > target + allow) continue;
        const key = `${j.toBar}:${Math.round(elapsed / STEP_S)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        next.push({ land: j.toBar, at: barT[j.toBar], elapsed, parent: node, jump: j });
      }
    }
    layer = next;
  }
  return best ? finish(best.node, end, best.off) : null;
}

function root(node: Node): Node {
  let k = node;
  while (k.parent) k = k.parent;
  return k;
}

function chain(node: Node): Jump[] {
  const out: Jump[] = [];
  for (let k: Node | null = node; k; k = k.parent) if (k.jump) out.push(k.jump);
  return out.reverse();
}

function finish(last: Node, end: number, off: number): LengthPlan {
  const nodes: Node[] = [];
  for (let k: Node | null = last; k; k = k.parent) nodes.unshift(k);
  const segments: [number, number][] = [];
  const jumps: Jump[] = [];
  nodes.forEach((node, i) => {
    const nxt = nodes[i + 1];
    segments.push([node.at, nxt ? node.at + nxt.elapsed - node.elapsed : end]);
    if (nxt?.jump) jumps.push(nxt.jump);
  });
  const seconds = Math.round(segments.reduce((s, [a, b]) => s + b - a, 0) * 1000) / 1000;
  return { segments, jumps, seconds, off: Math.round(off * 1000) / 1000 };
}

/** One plan (or null) per target, for the menu that shows which lengths a song can reach. */
export function fitLength(barT: number[], jumps: Jump[], targets: number[]): (LengthPlan | null)[] {
  return targets.map((t) => planLength(barT, jumps, t));
}
