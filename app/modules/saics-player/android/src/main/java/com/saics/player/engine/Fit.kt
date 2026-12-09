package com.saics.player.engine

import kotlin.math.abs
import kotlin.math.round

/**
 * End on time's planner (Round 4 experiment; desktop core/fit.ts planLength and core/endOnTime.ts
 * endPlan): a run of bars and jumps that lasts a target time and ends on the song's real ending.
 * Breadth-first over the jump graph; a plan is scored by how far off it is plus JUMP_COST a jump,
 * ties going to the one whose weakest jump is best. Jumps follow ForeverWalk's rules: repeat and
 * break jumps scored at least TAKE_MIN, and at least MIN_RUN bars between landing and the next jump.
 * Not here: the website's later starts (Fit to length cutting an intro), which End on time doesn't use.
 */
object Fit {
  /** Song seconds played in order, the jumps taken, the plan's length and how far off the target it is (negative: short). */
  class Plan(val segments: List<Pair<Double, Double>>, val jumps: List<Bundle.Jump>, val seconds: Double, val off: Double)

  const val MIN_RUN = 4
  private const val MAX_JUMPS = 40
  private const val STEP_S = 0.25 // states closer than this in elapsed time are the same state
  const val JUMP_COST = 0.25 // seconds of closeness one more jump must buy

  private class Node(val land: Int, val at: Double, val elapsed: Double, val parent: Node?, val jump: Bundle.Jump?)

  /** `target` seconds from `startBar` (0: the very start of the audio) to the end, within `slack` (default half a bar); null when nothing comes that close. */
  fun plan(barT: DoubleArray, jumps: List<Bundle.Jump>, target: Double, startBar: Int = 0, slack: Double? = null): Plan? {
    val n = barT.size - 1
    if (n < 1 || !(target > 0) || startBar < 0 || startBar >= n) return null
    val end = barT[n]
    val bars = (1..n).map { barT[it] - barT[it - 1] }.sorted()
    val allow = slack ?: (bars[bars.size shr 1] / 2)
    val usable = jumps.filter { (it.kind == "repeat" || it.kind == "break") && it.score >= ForeverWalk.TAKE_MIN && it.fromBar in 1 until n && it.toBar in 0 until n }

    var layer = listOf(Node(startBar, if (startBar == 0) 0.0 else barT[startBar], 0.0, null, null))
    val seen = HashSet<String>()
    var best: Node? = null
    var bestOff = 0.0
    var bestCost = 0.0
    var bestWeakest = 0.0
    var depth = 0
    while (depth <= MAX_JUMPS && layer.isNotEmpty()) {
      if (best != null && depth * JUMP_COST >= bestCost) break // nothing deeper can beat it
      for (node in layer) {
        val off = node.elapsed + (end - node.at) - target
        if (abs(off) > allow + 1e-9) continue
        val cost = abs(off) + depth * JUMP_COST
        val weakest = minOf(1.0, chain(node).minOfOrNull { it.score } ?: 1.0)
        if (best == null || cost < bestCost - 1e-9 || (cost <= bestCost + 1e-9 && weakest > bestWeakest)) {
          best = node; bestOff = off; bestCost = cost; bestWeakest = weakest
        }
      }
      val next = ArrayList<Node>()
      for (node in layer) for (j in usable) {
        if (j.fromBar < node.land + MIN_RUN) continue
        val elapsed = node.elapsed + barT[j.fromBar] - node.at
        if (elapsed > target + allow) continue
        if (!seen.add("${j.toBar}:${round(elapsed / STEP_S).toLong()}")) continue
        next.add(Node(j.toBar, barT[j.toBar], elapsed, node, j))
      }
      layer = next
      depth++
    }
    return best?.let { finish(it, end, bestOff) }
  }

  /**
   * End on time: `remaining` seconds from bar `boundary` to the real ending. Within 3 % (at least half
   * a bar) when it can; a timer would rather end 6 % off on the music than not at all.
   */
  fun endPlan(barT: DoubleArray, jumps: List<Bundle.Jump>, remaining: Double, boundary: Int): Plan? {
    if (boundary < 0 || boundary + 1 >= barT.size) return null
    val halfBar = (barT[boundary + 1] - barT[boundary]) / 2
    return plan(barT, jumps, remaining, boundary, maxOf(0.03 * remaining, halfBar))
      ?: plan(barT, jumps, remaining, boundary, maxOf(0.06 * remaining, halfBar))
  }

  /** What End on time does at a bar: "play" on, "jump" (to `jump`), "end" (the real ending has come) or "lost" (the song is not where the plan expects: a seek, Previous). */
  class Step(val kind: String, val jump: Bundle.Jump? = null)

  /** End on time (desktop core/endOnTime.ts EndOnTime): follows a plan made from the bar about to play, asked one bar ahead. */
  class Follower(val plan: Plan, private val n: Int, firstBar: Int = -1) {
    private var k = 0 // the next planned jump
    private var expect = firstBar // the bar the plan expects next

    fun step(bar: Int): Step {
      if (expect >= 0 && bar != expect) return Step("lost")
      val j = plan.jumps.getOrNull(k)
      if (j != null && bar == j.fromBar) {
        k++
        expect = j.toBar + 1
        return Step("jump", j)
      }
      if (bar >= n) return Step("end")
      expect = bar + 1
      return Step("play")
    }
  }

  private fun chain(node: Node): List<Bundle.Jump> {
    val out = ArrayList<Bundle.Jump>()
    var k: Node? = node
    while (k != null) { k.jump?.let { out.add(it) }; k = k.parent }
    return out.reversed()
  }

  private fun finish(last: Node, end: Double, off: Double): Plan {
    val nodes = ArrayList<Node>()
    var k: Node? = last
    while (k != null) { nodes.add(0, k); k = k.parent }
    val segments = ArrayList<Pair<Double, Double>>()
    val jumps = ArrayList<Bundle.Jump>()
    nodes.forEachIndexed { i, node ->
      val nxt = nodes.getOrNull(i + 1)
      segments.add(node.at to (if (nxt != null) node.at + nxt.elapsed - node.elapsed else end))
      nxt?.jump?.let { jumps.add(it) }
    }
    val seconds = round(segments.sumOf { it.second - it.first } * 1000) / 1000
    return Plan(segments, jumps, seconds, round(off * 1000) / 1000)
  }
}
