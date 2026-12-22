package com.saics.player.engine

/**
 * "Learn the buttons": while it is on, a press says what it does instead of doing it. It ends by
 * itself (all nine heard, or [IDLE_MS] without a press), so nobody rides off with dead buttons.
 */
class HelmetTour {
  private var until = 0L
  /** The presses heard so far, as "NEXT 2", for the screen. */
  var tried = listOf<String>()
    private set

  fun start(now: Long) {
    until = now + IDLE_MS
    tried = emptyList()
  }

  fun stop() {
    until = 0
  }

  fun on(now: Long) = now < until

  /** What to say for this press; null when the press should do its job. */
  fun heard(button: String, count: Int, now: Long): String? {
    if (!on(now)) return null
    until = now + IDLE_MS
    val key = "$button $count"
    if (key !in tried) tried = tried + key
    val name = when (button) { "PLAY_PAUSE" -> "Play"; "NEXT" -> "Next"; else -> "Previous" }
    val times = when (count) { 1 -> "once"; 2 -> "twice"; else -> "three times" }
    val said = "$name, $times: ${line(HelmetMap.action(button, count))}."
    if (tried.size < HelmetMap.Action.entries.size) return said
    stop()
    return "$said That was all nine. The buttons work again."
  }

  companion object {
    const val IDLE_MS = 30_000L

    /** In step with MAP in app/src/screens/Helmet.tsx. */
    fun line(a: HelmetMap.Action): String = when (a) {
      HelmetMap.Action.PLAY_PAUSE -> "pause or resume"
      HelmetMap.Action.VINYL -> "vinyl on or off"
      HelmetMap.Action.STATION -> "next station"
      HelmetMap.Action.NEXT -> "next portal"
      HelmetMap.Action.CUT -> "a new song now"
      HelmetMap.Action.SPEED -> "slower or faster"
      HelmetMap.Action.PREVIOUS -> "restart or go back"
      HelmetMap.Action.FOREVER -> "forever on or off"
      HelmetMap.Action.SHUFFLE -> "shuffle on or off"
    }
  }
}
