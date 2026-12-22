package com.saics.player.engine

/**
 * May music start on the phone speaker? A helmet key, the end of a call or playback resumption never
 * may once a headset has been connected (hard rule 2): the phone is in a bag. Someone who has never
 * connected one has only the speaker, so Play on the lock screen or the notification works for them
 * (owner, 2026-12-22). [saved] is what [save] last stored; null means never stored, and then
 * [usedBefore] (songs already in the app: installed before this rule) keeps it strict.
 */
class SpeakerRule(saved: Boolean?, usedBefore: Boolean, private val save: (Boolean) -> Unit) {
  var headsetSeen = saved ?: usedBefore
    private set

  init {
    if (saved == null) save(headsetSeen)
  }

  fun headset() {
    if (headsetSeen) return
    headsetSeen = true
    save(true)
  }

  fun mayPlay(headsetNow: Boolean, fromScreen: Boolean): Boolean {
    if (headsetNow) headset()
    return headsetNow || fromScreen || !headsetSeen
  }
}
