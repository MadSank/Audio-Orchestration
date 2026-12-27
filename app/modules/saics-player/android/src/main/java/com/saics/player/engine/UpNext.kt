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

  /**
   * Whether the queue decides what follows the song playing. A walk leads only through songs its map knows
   * (`entered`), and a phone that never met the PC has no map: the music stopped at the song's end there.
   */
  fun queueLeads(walking: Boolean, entered: Boolean, decoded: Boolean): Boolean = !walking || (decoded && !entered)

  /** Where the song after `index` is in a queue that loops, passing those that can't play (-1: none can). Asked every tick: no list is built. */
  inline fun <T> after(queue: List<T>, index: Int, canPlay: (T) -> Boolean): Int {
    for (k in 1..queue.size) {
      val i = (index + k) % queue.size
      if (canPlay(queue[i])) return i
    }
    return -1
  }

  /** Where the song before `index` is, passing those that can't play (-1: none; Previous doesn't go round). */
  inline fun <T> before(queue: List<T>, index: Int, canPlay: (T) -> Boolean): Int {
    for (i in minOf(index, queue.size) - 1 downTo 0) if (canPlay(queue[i])) return i
    return -1
  }

  /** The queue with `songs` shuffled in after `index` (the song playing) and the `waiting` picks; ones already queued stay put. */
  fun <T> join(queue: List<T>, index: Int, songs: List<T>, key: (T) -> String, rng: kotlin.random.Random, waiting: Int = 0): List<T> {
    val out = queue.toMutableList()
    val from = minOf(queue.size, index + 1 + waiting)
    val here = queue.mapTo(HashSet(), key)
    for (t in songs) if (here.add(key(t))) out.add(rng.nextInt(from, out.size + 1), t)
    return out
  }
}
