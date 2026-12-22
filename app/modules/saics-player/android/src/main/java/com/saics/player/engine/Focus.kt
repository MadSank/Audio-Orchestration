package com.saics.player.engine

/**
 * Whether Android lets SAICS play now (audio focus): paused by a call and back after it, stopped by
 * another music app. Play pressed during a call is asked for afresh, so it never plays over the call;
 * refused, it plays when the call ends.
 */
class Focus {
  private var ours = false
  private var away = false // lost for now: Android will say when it's back
  private var resume = false

  /** [ask] requests the focus; true when granted. */
  fun mayPlay(ask: () -> Boolean): Boolean {
    if (!ours) ours = ask()
    if (ours) away = false
    resume = !ours && away
    return ours
  }

  /** A call, or a spoken prompt that needs silence. */
  fun lostForNow(playing: Boolean) {
    ours = false
    away = true
    resume = resume || playing
  }

  /** Another app plays from here on. */
  fun lost() {
    ours = false
    away = false
    resume = false
  }

  /** True when the music should come back. */
  fun gained(): Boolean {
    val back = resume
    ours = true
    away = false
    resume = false
    return back
  }
}
