package com.saics.player.engine

/**
 * A Play press while SAICS isn't running makes Media3's receiver start the service as a foreground one,
 * and Android crashes the app if it isn't in the foreground within five seconds. Media3 gets there only
 * once music plays. Play x2 (Vinyl) or a press with no songs yet plays nothing, so the service then
 * keeps the promise itself (PlaybackService.keepStartPromise).
 */
object StartPromise {
  const val WAIT_MS = 3000L

  /** [inForeground]: null when this Android can't say (before 10); then only a fresh start counts. */
  fun owed(inForeground: Boolean?, firstStart: Boolean): Boolean = if (inForeground == null) firstStart else !inForeground
}
