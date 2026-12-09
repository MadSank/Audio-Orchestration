package com.saics.player.engine

/**
 * Artist vs Artist: two artists' songs, never two by the same artist in a row. The app works out
 * each song's side from its name (desktop/src/core/versus.ts, app/src/versus.ts); the engine only
 * takes turns, finds its place in a queue that repeats songs, and keeps the walk to the rule.
 */
object Versus {
  /** A, B, A, B…, the shorter side going round again until both have played every song once. */
  fun <T> interleave(a: List<T>, b: List<T>): List<T> {
    if (a.isEmpty() || b.isEmpty()) return a + b
    val out = ArrayList<T>()
    var i = 0
    while (true) {
      out.add(a[i % a.size])
      if (i >= a.size - 1 && i >= b.size) break
      out.add(b[i % b.size])
      if (i >= a.size - 1 && i >= b.size - 1) break
      i++
    }
    return out
  }

  /** Where [match] comes next in a queue that loops, from [from] on (-1: nowhere). */
  fun <T> placeOf(queue: List<T>, from: Int, match: (T) -> Boolean): Int {
    val n = queue.size
    for (k in 0 until n) {
      val i = Math.floorMod(from + k, n)
      if (match(queue[i])) return i
    }
    return -1
  }

  /** For MixWalk.blocked: songs on neither side, and songs by the artist playing now. */
  fun blocked(sideOf: (String) -> Int?, current: () -> String?): (String) -> Boolean = { id ->
    val s = sideOf(id)
    if (s == null) true else current()?.let { sideOf(it) == s } ?: false
  }

  /** Shuffle off: one version per song, in library order, from the picked song's on (the picked version itself first). */
  fun <T> inOrder(library: List<T>, picked: T?, key: (T) -> String, main: (List<T>) -> T): List<T> {
    val groups = library.groupBy(key).values.toList() // groupBy keeps first-seen order
    val songs = groups.map(main)
    if (picked == null) return songs
    val at = groups.indexOfFirst { g -> g.any { key(it) == key(picked) } }
    val turned = if (at > 0) songs.drop(at) + songs.take(at) else songs
    return listOf(picked) + turned.filter { key(it) != key(picked) }
  }
}
