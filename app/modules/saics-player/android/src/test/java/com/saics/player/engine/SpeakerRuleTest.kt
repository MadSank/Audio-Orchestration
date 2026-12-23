package com.saics.player.engine

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Never the phone speaker for a rider; sound for someone who has never connected a headset (owner, 2026-12-22). */
class SpeakerRuleTest {
  private fun rule(saved: Boolean?, usedBefore: Boolean = false, log: MutableList<Boolean> = mutableListOf()) =
    SpeakerRule(saved, usedBefore) { log.add(it) }

  @Test fun someoneWhoNeverHadAHeadsetHearsMusicFromTheLockScreen() {
    assertTrue(rule(saved = null).mayPlay(headsetNow = false, fromScreen = false))
  }

  @Test fun onceAHeadsetWasConnectedOnlyTheAppsOwnScreenMayUseTheSpeaker() {
    val saved = mutableListOf<Boolean>()
    val r = rule(saved = null, log = saved)
    r.headset()
    assertTrue("remembered", saved == listOf(false, true))
    assertFalse(r.mayPlay(headsetNow = false, fromScreen = false))
    assertTrue(r.mayPlay(headsetNow = false, fromScreen = true))
    assertTrue(r.mayPlay(headsetNow = true, fromScreen = false))
    r.headset()
    assertTrue("saved once", saved.size == 2)
  }

  @Test fun playingWithOneConnectedCountsAsUsingIt() {
    val r = rule(saved = null)
    assertTrue(r.mayPlay(headsetNow = true, fromScreen = false))
    assertFalse("it dropped out", r.mayPlay(headsetNow = false, fromScreen = false))
  }

  @Test fun itStaysThatWayAfterARestart() {
    assertFalse(rule(saved = true).mayPlay(headsetNow = false, fromScreen = false))
  }

  @Test fun anAppAlreadyInUseBeforeThisRuleStaysStrict() {
    val saved = mutableListOf<Boolean>()
    assertFalse(rule(saved = null, usedBefore = true, log = saved).mayPlay(headsetNow = false, fromScreen = false))
    assertTrue(saved == listOf(true))
    assertTrue("a new install that has since been used stays open", rule(saved = false, usedBefore = true).mayPlay(headsetNow = false, fromScreen = false))
  }

  @Test fun aUsbCAdapterOrACableCountsAsAHeadsetAndThePhonesOwnSpeakerNever() {
    // AudioDeviceInfo's numbers: Bluetooth, wired, USB headset, USB device, USB accessory, aux and line out
    for (t in listOf(8, 7, 26, 3, 4, 22, 11, 12, 19, 5)) assertTrue("type $t", SpeakerRule.isHeadset(t))
    for (t in listOf(1, 2, 24, 18, 25)) assertFalse("type $t", SpeakerRule.isHeadset(t)) // earpiece, speaker, safe speaker, telephony, submix
  }
}
