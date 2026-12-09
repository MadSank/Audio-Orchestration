package com.saics.player.engine

/**
 * The helmet's button map (PLAN.md "Helmet / Bluetooth control spec"), kept free of Android so it
 * can be tested. Round 3 adds Previous x3 for Shuffle and Next x3 for Speed, the two triples left free.
 */
object HelmetMap {
  enum class Action { PLAY_PAUSE, VINYL, STATION, NEXT, CUT, SPEED, PREVIOUS, FOREVER, SHUFFLE }

  /** Presses after which the action fires at once, without waiting for the window to close. */
  fun maxPresses(@Suppress("UNUSED_PARAMETER") button: String): Int = 3

  fun action(button: String, count: Int): Action = when (button) {
    "PLAY_PAUSE" -> when (count) { 1 -> Action.PLAY_PAUSE; 2 -> Action.VINYL; else -> Action.STATION }
    "NEXT" -> when (count) { 1 -> Action.NEXT; 2 -> Action.CUT; else -> Action.SPEED }
    else -> when (count) { 1 -> Action.PREVIOUS; 2 -> Action.FOREVER; else -> Action.SHUFFLE }
  }

  /** The station after [from] on Play x3, skipping [unavailable] ones (Artist vs Artist with no pair yet). */
  fun nextStation(from: Int, count: Int, unavailable: Set<Int>): Int {
    var i = from
    repeat(count) {
      i = (i + 1) % count
      if (i !in unavailable) return i
    }
    return from
  }
}
