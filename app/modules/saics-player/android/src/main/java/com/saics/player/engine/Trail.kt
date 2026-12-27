package com.saics.player.engine

/**
 * The songs played, for Previous: a mix picks its songs from anywhere, so the one before in the queue
 * is not the one heard before. The website's core/trail.ts; keep the two in step.
 * [key]: the same for all versions of a song.
 */
class Trail<T>(private val key: (T) -> String) {
  private val songs = ArrayDeque<T>()

  /** A song has started. A restart or another version of the same song is no new one. */
  fun arrived(t: T) {
    if (songs.lastOrNull()?.let(key) == key(t)) songs.removeLast()
    songs.addLast(t)
    if (songs.size > KEPT) songs.removeFirst()
  }

  /** The song played before the one playing, passing those that can't play; null: none. The way there is forgotten. */
  fun back(canPlay: (T) -> Boolean): T? {
    for (i in songs.size - 2 downTo 0) {
      if (!canPlay(songs[i])) continue
      while (songs.size > i + 1) songs.removeLast()
      return songs[i]
    }
    return null
  }

  companion object {
    const val KEPT = 100
  }
}
