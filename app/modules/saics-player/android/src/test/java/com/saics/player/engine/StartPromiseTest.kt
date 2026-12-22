package com.saics.player.engine

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** A helmet press that starts SAICS promises Android a foreground service, music or not. */
class StartPromiseTest {
  @Test fun aPressThatPlaysNothingStillKeepsIt() {
    assertTrue(StartPromise.owed(inForeground = false, firstStart = true)) // Play x2 (Vinyl), or no songs yet
    assertTrue(StartPromise.owed(inForeground = false, firstStart = false))
  }

  @Test fun onceMusicPlaysNothingIsOwed() {
    assertFalse(StartPromise.owed(inForeground = true, firstStart = true))
    assertFalse(StartPromise.owed(inForeground = true, firstStart = false)) // paused: Media3's own stays
  }

  @Test fun anOldPhoneThatCannotTellAnswersOnlyTheFirstStart() {
    assertTrue(StartPromise.owed(inForeground = null, firstStart = true))
    assertFalse(StartPromise.owed(inForeground = null, firstStart = false))
  }

  @Test fun itWaitsForAMultiPressButNotForAndroidsLimit() {
    assertTrue(StartPromise.WAIT_MS > 2 * 700 + 500) // three presses, then a moment to start
    assertTrue(StartPromise.WAIT_MS < 5000)
  }
}
