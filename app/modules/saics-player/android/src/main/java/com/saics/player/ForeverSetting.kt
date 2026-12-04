package com.saics.player

/**
 * Forever, as the service uses it. The saved setting belongs to the other stations; the Jukebox has
 * its own, off at the start of every ride, so a song plays its set number of times and moves on
 * unless Forever is turned on during the ride (Previous x2: hold this song). The PC's
 * desktop/src/core/forever.ts is the same.
 */
class ForeverSetting(var saved: Boolean) {
  private var jukebox = false
  private var inJukebox = false

  val now: Boolean get() = if (inJukebox) jukebox else saved

  /** Flips the setting in force; returns the new value. */
  fun toggle(): Boolean {
    if (inJukebox) jukebox = !jukebox else saved = !saved
    return now
  }

  fun enterJukebox() {
    inJukebox = true
    jukebox = false
  }

  fun leaveJukebox() {
    inJukebox = false
  }
}
