package com.saics.player.engine

/** Play next (Round 4 experiment; desktop core/upNext.ts): a song picked to come right after the one playing. */
object UpNext {
  /** The queue with `t` right after `index` (the song playing) and the `waiting` picks after it; a song already queued moves up rather than playing twice. */
  fun <T> insert(queue: List<T>, index: Int, t: T, key: (T) -> String, waiting: Int = 0): List<T> {
    if (queue.getOrNull(index)?.let(key) == key(t)) return queue
    var at = index
    val rest = ArrayList<T>()
    queue.forEachIndexed { i, x -> if (key(x) == key(t)) { if (i < index) at-- } else rest.add(x) }
    val pos = minOf(rest.size, at + 1 + waiting)
    return rest.take(pos) + t + rest.drop(pos)
  }
}
