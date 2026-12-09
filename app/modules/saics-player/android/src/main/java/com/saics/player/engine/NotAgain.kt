package com.saics.player.engine

/** Not again (Round 4 experiment; desktop core/hidden.ts): songs kept out of every station and the walk, by song. */
object NotAgain {
  /** A song's key: its group, so hiding one version hides them all; the song's own id when it has none. */
  fun key(id: String, group: String): String = group.ifEmpty { id }

  /** The pool without hidden songs; when that would leave nothing, the pool as it is. */
  fun <T> filter(pool: List<T>, hidden: Set<String>, key: (T) -> String): List<T> {
    if (hidden.isEmpty()) return pool
    return pool.filter { key(it) !in hidden }.ifEmpty { pool }
  }

  /** The hidden songs, one track each (its original when it has one), in library order; songs gone left out. */
  fun <T> songs(tracks: List<T>, hidden: Set<String>, key: (T) -> String, original: (T) -> Boolean): List<T> {
    val pick = LinkedHashMap<String, T>()
    for (t in tracks) {
      val k = key(t)
      if (k !in hidden) continue
      val had = pick[k]
      if (had == null || (original(t) && !original(had))) pick[k] = t
    }
    return pick.values.sortedBy { tracks.indexOf(it) }
  }
}
