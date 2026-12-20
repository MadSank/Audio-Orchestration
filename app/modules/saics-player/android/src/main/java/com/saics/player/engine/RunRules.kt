package com.saics.player.engine

/**
 * Which jumps are used up, and the owner's rules for Forever (2026-12-20): a song that runs out of
 * jumps gets them all back; a run through it (top to end) may go without a jump, but never because
 * they ran out, and never in its first [FIRST_RUNS] runs; now and then a looping song ends
 * ([END_AFTER_S]). Same as engine/saics/jumps.py RunRules.
 */
class RunRules(private val barT: DoubleArray, jumps: List<Bundle.Jump>, private val lastBack: Int?, minTailS: Double) {
  private val n = barT.size - 1
  private val used = HashMap<String, Int>() // jump label -> times taken
  private val at = HashMap<String, Double>() // jump label -> when last taken
  private var run = 1 // runs through the song since it came on
  private var taken = 0 // jumps in this run
  private var since: Double? = null // when this run began
  private var rolled = false // this time the jumps ran out: asked whether to end
  private var ending = false // ... and it ends

  private val good = jumps.filter { it.score >= ForeverWalk.TAKE_MIN && it.fromBar < n }
  private val roomy = good.filter { barT[lastBack ?: n] - barT[it.toBar] >= minTailS }
  /** Jumps the walk can ever take: none before a minute is up, unless a jump lands before it. */
  private val reach: Set<String>

  init {
    val can = roomy + jumps.filter { it.fromBar == lastBack && it.toBar < it.fromBar && it !in roomy }
    var low = (0 until n).firstOrNull { barT[it] - barT[0] >= minTailS } ?: n
    var here: List<Bundle.Jump>
    while (true) {
      here = can.filter { it.fromBar >= low }
      val down = minOf(low, here.minOfOrNull { it.toBar } ?: low)
      if (down == low) break
      low = down
    }
    reach = here.mapTo(HashSet()) { it.label }
  }

  fun uses(j: Bundle.Jump): Int = used[j.label] ?: 0

  fun take(j: Bundle.Jump, t: Double) {
    used[j.label] = uses(j) + 1
    at[j.label] = t
    taken++
    rolled = false
  }

  /** Every jump was used: all of them are new again, but for one only just taken; or, now and then,
   *  the song is left to end. [rnd] gives a random number from 0 to 1. */
  fun giveBack(t: Double, rnd: () -> Double) {
    val start = since ?: t.also { since = it }
    if (reach.isEmpty() || !reach.all { it in used }) return
    if (!rolled && t - start >= END_AFTER_S) {
      rolled = true
      ending = rnd() < END_CHANCE
    }
    if (!ending) used.keys.removeAll { t - at.getValue(it) >= JUMP_REST_S }
  }

  /** The jump to take at [bar] because this early run would otherwise have none. */
  fun must(bar: Int): Bundle.Jump? {
    if (run > FIRST_RUNS || taken > 0) return null
    if (lastBack != null && bar <= lastBack) return null // the jump before the ending is still to come
    for (pool in listOf(roomy, good)) {
      val ahead = pool.filter { it.fromBar >= bar && it.label !in used }
      if (ahead.isEmpty()) continue
      if (ahead.maxOf { it.fromBar } != bar) return null // a later one can still come by itself
      return ahead.filter { it.fromBar == bar }.maxByOrNull { it.score }
    }
    return null
  }

  /** From the top, by itself: a new run, every jump new again. */
  fun again() {
    fresh()
    run++
  }

  /** Every jump is new again, in the same run. */
  fun fresh() {
    used.clear()
    taken = 0
    since = null
    rolled = false
    ending = false
  }

  /** The song came on (again): its first run. */
  fun newVisit() {
    fresh()
    run = 1
  }

  companion object {
    const val FIRST_RUNS = 3
    const val JUMP_REST_S = 60.0 // a jump taken this recently doesn't come back yet (no circling a short loop)
    /** After this long without an ending, each time the jumps run out the song may end, with this chance. */
    const val END_AFTER_S = 600.0
    const val END_CHANCE = 1.0 / 3
  }
}
