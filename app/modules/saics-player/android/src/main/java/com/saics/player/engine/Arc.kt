package com.saics.player.engine

import kotlin.math.abs
import kotlin.math.floor
import kotlin.math.min

/** Tempo arc (Round 4 experiment; desktop core/arc.ts): calm, a peak, calm again over a set length. */
object Arc {
  private const val RISE = 0.4 // the climb takes the first 40 % of the length
  private const val HOLD = 0.7 // the peak holds to 70 %
  private const val NEAR = 6.0 // BPM: everything this close joins the pool, past the minimum

  /** The target tempo `t` seconds into an arc of `total` seconds between `lo` and `hi` BPM. */
  fun bpm(t: Double, total: Double, lo: Double, hi: Double): Double {
    val f = if (total > 0) (t / total).coerceIn(0.0, 1.0) else 1.0
    return when {
      f <= RISE -> lo + (hi - lo) * f / RISE
      f <= HOLD -> hi
      else -> hi - (hi - lo) * (f - HOLD) / (1 - HOLD)
    }
  }

  /** Half and double time count as the same pace (the beat tracker reads some songs at half time). */
  private fun gap(bpm: Double, target: Double) = minOf(abs(bpm - target), abs(bpm * 2 - target), abs(bpm / 2 - target))

  /** The ids of the songs nearest `target`: at least `min` (when there are), and all within NEAR; no tempo, left out. */
  fun pool(songs: List<Pair<String, Double>>, target: Double, min: Int): Set<String> =
    songs.filter { it.second > 0 }.map { it.first to gap(it.second, target) }.sortedBy { it.second }
      .filterIndexed { i, s -> i < min || s.second <= NEAR }.map { it.first }.toSet()

  /** The arc's range: the library's 20th and 80th percentile tempo; null with fewer than 4 analysed tempos. */
  fun range(bpms: List<Double>): Pair<Double, Double>? {
    val s = bpms.filter { it > 0 }.sorted()
    if (s.size < 4) return null
    val at = { q: Double -> s[min(s.size - 1, floor(q * s.size).toInt())] }
    return at(0.2) to at(0.8)
  }
}
