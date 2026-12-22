package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.nio.ByteBuffer
import java.nio.ByteOrder

/** What strangers' music folders hold: long mixes, and sound in every width a decoder may hand over. */
class PcmInTest {
  private fun bytes(n: Int, fill: ByteBuffer.() -> Unit) =
    ByteBuffer.allocate(n).order(ByteOrder.LITTLE_ENDIAN).apply(fill)

  @Test fun aSongFitsButAnHourLongMixIsRefusedBeforeItTakesTheMemory() {
    assertFalse(Pcm.tooLong(854.0)) // the longest song in a real library
    assertFalse(Pcm.tooLong(20 * 60.0))
    assertTrue(Pcm.tooLong(21 * 60.0))
    assertTrue(Pcm.tooLong(5 * 3600.0)) // more bytes than a buffer can count
  }

  @Test fun everyWidthReadsAsTheSameSound() {
    assertEquals(-0.5f, PcmIn.of(2)!!.read(bytes(2) { putShort(-16384) }, 0), 1e-6f)
    assertEquals(-0.5f, PcmIn.of(4)!!.read(bytes(4) { putFloat(-0.5f) }, 0), 1e-6f)
    assertEquals(-0.5f, PcmIn.of(21)!!.read(bytes(3) { put(0); put(0); put(0xC0.toByte()) }, 0), 1e-6f)
    assertEquals(-0.5f, PcmIn.of(22)!!.read(bytes(4) { putInt(-0x40000000) }, 0), 1e-6f)
    assertEquals(-0.5f, PcmIn.of(3)!!.read(bytes(1) { put(64) }, 0), 1e-6f) // 8 bit counts from 128
  }

  @Test fun itReadsAtThePlaceAskedFor() {
    val b = bytes(6) { put(1); put(2); put(3); put(0); put(0); put(0x40) }
    assertEquals(0.5f, PcmIn.of(21)!!.read(b, 3), 1e-6f)
    assertEquals(3, PcmIn.of(21)!!.bytes)
  }

  @Test fun anUnknownWidthIsRefusedRatherThanPlayedAsNoise() {
    assertNull(PcmIn.of(99))
  }
}
