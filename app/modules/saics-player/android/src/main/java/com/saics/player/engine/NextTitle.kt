package com.saics.player.engine

/** "Announce the next song": Next was pressed, and the title is said once another song starts (a mix can be many bars away). */
class NextTitle {
  private var from: String? = null
  private var at = 0L

  /** [song]: the one playing at the press (a group's versions are one song). */
  fun pressed(song: String, now: Long) {
    from = song
    at = now
  }

  fun forget() {
    from = null
  }

  /** True when [song] is the one to announce. */
  fun started(song: String, now: Long): Boolean {
    val f = from ?: return false
    if (now - at > KEEP_MS) forget()
    if (from == null || song == f) return false
    forget()
    return true
  }

  companion object {
    const val KEEP_MS = 60_000L
  }
}
