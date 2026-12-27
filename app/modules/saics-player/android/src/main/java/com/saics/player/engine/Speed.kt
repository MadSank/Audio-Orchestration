package com.saics.player.engine

/**
 * Speed (Round 3; desktop core/speed.ts) and the sounds (2026-12-27, the phone only so far): versions made
 * from the song itself, by playing it faster or slower and, from the fifth on, through a [Sound].
 */
object Speed {
  /**
   * [sound]: its place in [Sounds.make], -1 for none. [levelDb] brings it to the plain song's loudness on average
   * (7 library songs, 2026-12-27); [SoundGain] measures each song. [has]: the label of a file that already has the sound.
   */
  class Choice(val name: String, val rate: Float, val low: Float, val high: Float, val sound: Int = -1, val levelDb: Double = 0.0, val has: String = "")

  /** The factors versions.py uses (sped_up 1.25, slowed_reverb 0.8, nightcore 1.3), for a song at REF_BPM. */
  val ALL = listOf(
    Choice("Normal", 1f, 1f, 1f),
    Choice("Slowed", 0.8f, 0.7f, 0.9f),
    Choice("Sped up", 1.25f, 1.1f, 1.4f),
    Choice("Nightcore", 1.3f, 1.15f, 1.45f),
    Choice("Slowed + reverb", 0.8f, 0.7f, 0.9f, 0, 3.1, "reverb"),
    Choice("Bass boost", 1f, 1f, 1f, 1, -2.3, "bass boosted"),
    Choice("8D", 1f, 1f, 1f, 2, 5.2, "8d"),
    Choice("Lo-fi", 0.92f, 0.92f, 0.92f, 3, -4.3, "lofi"),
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

  /** Next x3 on the helmet: on to the next one, or back to Normal from one that has played for [HOME_MS]. */
  fun step(i: Int, playedMs: Long): Int = if (i != 0 && playedMs >= HOME_MS) 0 else next(i)
  const val HOME_MS = 10_000L

  /** The [Sound] for choice `i` on a file labelled [version] ("slowed+reverb"): none if the file already has it. */
  fun soundFor(i: Int, version: String): Int {
    val c = ALL.getOrNull(i) ?: return -1
    return if (c.has.isNotEmpty() && c.has in labels(version)) -1 else c.sound
  }

  private fun labels(version: String) = version.lowercase().split('+').map { it.trim() }

  /**
   * The rate for choice `i` on a song at `bpm`: it aims at the tempo the factor gives a song at REF_BPM,
   * so a fast song is slowed more and sped up less, within the choice's limits. No tempo: the plain factor.
   * A file already slowed ([version]) isn't slowed again, nor a fast one sped up.
   */
  fun rateFor(i: Int, bpm: Double, version: String = ""): Float {
    val c = ALL.getOrNull(i) ?: return 1f
    val has = labels(version)
    if (c.rate < 1f && ("slowed" in has || c.has == "lofi" && c.has in has)) return 1f
    if (c.rate > 1f && ("sped up" in has || "nightcore" in has)) return 1f
    if (!(bpm > 0.0) || c.rate == 1f) return c.rate
    val r = (c.rate * REF_BPM / bpm).toFloat().coerceIn(c.low, c.high)
    return Math.round(r * 100) / 100f
  }
}
