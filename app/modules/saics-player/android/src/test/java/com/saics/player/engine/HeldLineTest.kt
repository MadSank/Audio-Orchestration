package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** A line said before the voice has started waits for it, for a moment. */
class HeldLineTest {
  @Test fun theNewestLineIsSaidWhenTheVoiceIsReady() {
    val h = HeldLine()
    h.hold("Vinyl on", 0)
    h.hold("Vinyl Ride", 900)
    assertEquals("Vinyl Ride", h.take(2000))
    assertNull(h.take(2001)) // once
  }

  @Test fun anOldLineIsDropped() {
    val h = HeldLine()
    h.hold("Vinyl on", 0)
    assertNull(h.take(HeldLine.KEEP_MS + 1))
  }

  @Test fun nothingHeld() = assertNull(HeldLine().take(0))
}
