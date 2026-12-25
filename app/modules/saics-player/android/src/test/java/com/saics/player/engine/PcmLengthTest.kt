package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PcmLengthTest {
  @Test fun theLengthExpectedIsTheSongsNotItsRoomToSpare() {
    val p = Pcm.forSeconds(100.0)
    assertEquals(100 * ENGINE_RATE, p.length)
    assertTrue(p.capacity > p.length)
  }

  @Test fun onceDecodedItIsWhatWasDecoded() {
    val p = Pcm.forSeconds(1.0)
    repeat(500) { p.put(0f, 0f) }
    p.complete = true
    assertEquals(500, p.length)
  }
}
