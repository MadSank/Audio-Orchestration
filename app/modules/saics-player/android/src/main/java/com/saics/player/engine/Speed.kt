package com.saics.player.engine

/**
 * Speed (Round 3; desktop core/speed.ts) and the sounds (2026-12-27, the phone only so far): versions made
 * from the song itself, by playing it faster or slower and, from the fifth on, through a [Sound].
 */
object Speed {
  /** [sound]: its place in [Sounds.make], -1 for none. [levelDb] brings it to the plain song's loudness on average (7 library songs, 2026-12-27); [Level] does the rest. */
  class Choice(val name: String, val rate: Float, val low: Float, val high: Float, val sound: Int = -1, val levelDb: Double = 0.0)

  /** The factors versions.py uses (sped_up 1.25, slowed_reverb 0.8, nightcore 1.3), for a song at REF_BPM. */
  val ALL = listOf(
    Choice("Normal", 1f, 1f, 1f),
    Choice("Slowed", 0.8f, 0.7f, 0.9f),
    Choice("Sped up", 1.25f, 1.1f, 1.4f),
    Choice("Nightcore", 1.3f, 1.15f, 1.45f),
    Choice("Slowed + reverb", 0.8f, 0.7f, 0.9f, 0, 3.1),
    Choice("Bass boost", 1f, 1f, 1f, 1, -2.3),
    Choice("8D", 1f, 1f, 1f, 2, 5.2),
    Choice("Lo-fi", 0.92f, 0.92f, 0.92f, 3, -4.3),
    Choice("Underwater", 1f, 1f, 1f, 4, 4.9),
    Choice("Concert hall", 1f, 1f, 1f, 5, -4.1),
    Choice("Old radio", 1f, 1f, 1f, 6, 4.7),
  )

  /** The tempo the factors above are right for; other songs aim at the same tempo instead (2026-12-09). */
  const val REF_BPM = 108.0

  /** A made version's ring on the Versions record, beside the files' own uris; and back (null: not one). */
  fun ring(i: Int): String = "sound:$i"
  fun ofRing(uri: String): Int? = if (uri.startsWith("sound:")) uri.substring(6).toIntOrNull()?.takeIf { it in 1 until ALL.size } else null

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
