package com.saics.player.engine

/** The last line said before the voice was ready (it takes a second or two after a cold start). */
class HeldLine {
  private var text: String? = null
  private var at = 0L

  fun hold(line: String, now: Long) {
    text = line
    at = now
  }

  /** The line to say now, once; null when there's none or it's no longer news. */
  fun take(now: Long): String? = text.takeIf { now - at <= KEEP_MS }.also { text = null }

  companion object {
    const val KEEP_MS = 5000L
  }
}
