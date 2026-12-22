package com.saics.player.engine

/**
 * The audio output. Android's audio service can restart on its own; every write to the old output then
 * fails at once, so the song would race on in silence. A failed output is closed and made again.
 * [open] gives null only when the app is closing.
 */
internal class Outlet<T : Any>(
  private val open: () -> T?, private val play: (T) -> Unit, private val write: (T) -> Int, private val close: (T) -> Unit,
) {
  var now: T? = null
    private set

  fun open(): Boolean {
    now = open.invoke()
    return now != null
  }

  /** One block; false when the app is closing. */
  fun write(): Boolean {
    val t = now ?: return false
    if (write.invoke(t) >= 0) return true
    close(t)
    if (!open()) return false
    play(now!!)
    return true
  }
}
