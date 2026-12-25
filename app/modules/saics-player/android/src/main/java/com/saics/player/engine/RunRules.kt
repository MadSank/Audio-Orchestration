package com.saics.player.engine

/**
 * Which jumps are used up. They all come back when the song has finished, never during it (owner,
 * 2026-12-25). With Forever on, each of a song's first [FIRST_RUNS] runs (top to end) has a jump, if
 * it has a good one; later runs may go without (2026-12-20). Same as engine/saics/jumps.py RunRules.
 */
class RunRules(private val barT: DoubleArray, jumps: List<Bundle.Jump>, private val lastBack: Int?, minTailS: Double) {
  private val n = barT.size - 1
  private val used = HashMap<String, Int>() // jump label -> times taken
  private var run = 1 // runs through the song since it came on
  private var taken = 0 // jumps in this run

  private val good = jumps.filter { it.score >= ForeverWalk.TAKE_MIN && it.fromBar < n }
  private val roomy = good.filter { barT[lastBack ?: n] - barT[it.toBar] >= minTailS }

  fun uses(j: Bundle.Jump): Int = used[j.label] ?: 0

  fun take(j: Bundle.Jump) {
    used[j.label] = uses(j) + 1
    taken++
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
  }

  /** The song came on (again): its first run. */
  fun newVisit() {
    fresh()
    run = 1
  }

  companion object {
    const val FIRST_RUNS = 3
  }
}
