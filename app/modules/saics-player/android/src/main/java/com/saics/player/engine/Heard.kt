package com.saics.player.engine

/** Just played (Round 4 experiment; desktop core/history.ts): the last songs heard, newest first. */
object Heard {
  data class Entry(val uri: String, val at: Long) // the version heard, and when (epoch ms)

  private const val MAX = 20

  /** The list with `e` at the front: a song heard again moves up, and the list keeps the newest MAX. */
  fun add(list: List<Entry>, e: Entry): List<Entry> = (listOf(e) + list.filter { it.uri != e.uri }).take(MAX)

  /** A song counts as heard after 30 s, or half its length when that's shorter (desktop core/plays.ts). */
  fun counts(heardS: Double, durationS: Double): Boolean = heardS >= minOf(30.0, durationS / 2)
}
