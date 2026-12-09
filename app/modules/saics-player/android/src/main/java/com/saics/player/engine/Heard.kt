package com.saics.player.engine

/** Just played (Round 4 experiment; desktop core/history.ts): the last songs heard, newest first. */
object Heard {
  data class Entry(val uri: String, val at: Long) // the version heard, and when (epoch ms)

  private const val MAX = 20

  /** The list with `e` at the front: a song heard again moves up, and the list keeps the newest MAX. */
  fun add(list: List<Entry>, e: Entry): List<Entry> = (listOf(e) + list.filter { it.uri != e.uri }).take(MAX)

  /** A song counts as heard after 30 s, or half its length when that's shorter (desktop core/plays.ts). */
  fun counts(heardS: Double, durationS: Double): Boolean = heardS >= minOf(30.0, durationS / 2)

  /** Most played: the `n` songs played most, most first, ties by key; none played 0 times (desktop core/plays.ts). */
  fun most(plays: Map<String, Int>, n: Int): List<Pair<String, Int>> =
    plays.entries.filter { it.value > 0 }.sortedWith(compareByDescending<Map.Entry<String, Int>> { it.value }.thenBy { it.key }).take(n).map { it.key to it.value }

  /** Rarely played (Round 4 experiment; desktop rarelyPlayed): the least played `share` of `keys` (never played first, ties in the order given), at least `min`. */
  fun rare(keys: List<String>, plays: Map<String, Int>, share: Double, min: Int): Set<String> {
    val n = minOf(keys.size, maxOf(min, Math.round(keys.size * share).toInt()))
    return keys.sortedBy { plays[it] ?: 0 }.take(n).toSet()
  }
}
