package com.saics.player.engine

/** Speed (Round 3; desktop core/speed.ts): made from the song itself by playing it faster or slower. */
object Speed {
  class Choice(val name: String, val rate: Float, val low: Float, val high: Float)

  /** The factors versions.py uses (sped_up 1.25, slowed_reverb 0.8, nightcore 1.3), for a song at REF_BPM. */
  val ALL = listOf(
    Choice("Normal", 1f, 1f, 1f),
    Choice("Slowed", 0.8f, 0.7f, 0.9f),
    Choice("Sped up", 1.25f, 1.1f, 1.4f),
    Choice("Nightcore", 1.3f, 1.15f, 1.45f),
  )

  /** The tempo the factors above are right for; other songs aim at the same tempo instead (2026-12-09). */
  const val REF_BPM = 108.0

  fun next(i: Int): Int = (i + 1) % ALL.size

  /**
   * The rate for choice `i` on a song at `bpm`: it aims at the tempo the factor gives a song at REF_BPM,
   * so a fast song is slowed more and sped up less, within the choice's limits. No tempo: the plain factor.
   */
  fun rateFor(i: Int, bpm: Double): Float {
    val c = ALL.getOrNull(i) ?: return 1f
    if (!(bpm > 0.0) || c.rate == 1f) return c.rate
    val r = (c.rate * REF_BPM / bpm).toFloat().coerceIn(c.low, c.high)
    return Math.round(r * 100) / 100f
  }
}
