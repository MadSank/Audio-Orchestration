package com.saics.player.engine

import android.media.AudioDeviceInfo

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

  companion object {
    /** Bluetooth, a cable, or anything on the USB socket: many USB-C headphone adapters say "device", not "headset". */
    private val HEADSETS = setOf(
      AudioDeviceInfo.TYPE_BLUETOOTH_A2DP, AudioDeviceInfo.TYPE_BLUETOOTH_SCO, AudioDeviceInfo.TYPE_BLE_HEADSET,
      AudioDeviceInfo.TYPE_BLE_SPEAKER, AudioDeviceInfo.TYPE_WIRED_HEADPHONES, AudioDeviceInfo.TYPE_WIRED_HEADSET,
      AudioDeviceInfo.TYPE_USB_HEADSET, AudioDeviceInfo.TYPE_USB_DEVICE, AudioDeviceInfo.TYPE_USB_ACCESSORY,
      AudioDeviceInfo.TYPE_AUX_LINE, AudioDeviceInfo.TYPE_LINE_ANALOG, AudioDeviceInfo.TYPE_HEARING_AID,
    )

    /** [type]: an AudioDeviceInfo output type. */
    fun isHeadset(type: Int): Boolean = type in HEADSETS
  }
}
