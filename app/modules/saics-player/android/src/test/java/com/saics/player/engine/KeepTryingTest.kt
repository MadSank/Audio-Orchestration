package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The audio output is refused for a moment right after the app is installed: that must not crash it. */
class KeepTryingTest {
  @Test fun `refused at first, it is asked for again until it is given`() {
    val waits = ArrayList<Long>()
    var asked = 0
    val got = keepTrying({ true }, { waits.add(it) }) {
      asked++
      if (asked < 4) throw UnsupportedOperationException("Cannot create AudioTrack")
      "track"
    }
    assertEquals("track", got)
    assertEquals(listOf(100L, 200L, 400L), waits)
  }

  @Test fun `given at once, nothing waits`() {
    val waits = ArrayList<Long>()
    assertEquals("track", keepTrying({ true }, { waits.add(it) }) { "track" })
    assertEquals(emptyList<Long>(), waits)
  }

  @Test fun `the wait stops growing at two seconds, and closing the app ends it`() {
    val waits = ArrayList<Long>()
    val got = keepTrying<String>({ waits.size < 8 }, { waits.add(it) }) { throw IllegalStateException("no") }
    assertNull(got)
    assertEquals(listOf(100L, 200L, 400L, 800L, 1600L, 2000L, 2000L, 2000L), waits)
  }
}
