package com.saics.player.engine

/**
 * Makes something Android may refuse for a moment, asking again until it's given: 0.1 s later, then
 * twice as long each time, up to 2 s. Null when [alive] ends first (the app is closing).
 *
 * The audio output is refused while the audio service hasn't heard of the app yet, which is the case
 * for a moment after installing it: "Open" on the store page crashed the app (Android 17, 2026-12-22).
 */
internal fun <T : Any> keepTrying(alive: () -> Boolean, wait: (Long) -> Unit, make: () -> T): T? {
  var ms = 100L
  while (alive()) {
    try {
      return make()
    } catch (e: RuntimeException) {
      wait(ms)
      ms = minOf(ms * 2, 2000L)
    }
  }
  return null
}
