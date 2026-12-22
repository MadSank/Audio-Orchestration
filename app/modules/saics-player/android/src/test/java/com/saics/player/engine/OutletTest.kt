package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** The audio output is made again when Android's audio service restarts, mid-ride. */
class OutletTest {
  private val log = mutableListOf<String>()
  private var made = 0
  private var result = 0

  private fun outlet(limit: Int = 99) = Outlet(
    open = { if (made < limit) "t${++made}".also { log += "open $it" } else null },
    play = { log += "play $it" }, write = { result }, close = { log += "close $it" },
  )

  @Test fun aWorkingOutputIsKept() {
    val o = outlet()
    assertTrue(o.open())
    result = 1024
    repeat(3) { assertTrue(o.write()) }
    assertEquals(listOf("open t1"), log)
  }

  @Test fun aDeadOneIsClosedAndAnotherPlaysOn() {
    val o = outlet()
    o.open()
    result = -6 // AudioTrack.ERROR_DEAD_OBJECT
    assertTrue(o.write())
    assertEquals(listOf("open t1", "close t1", "open t2", "play t2"), log)
    assertEquals("t2", o.now)
  }

  @Test fun closingTheAppMeanwhileEndsIt() {
    val o = outlet(limit = 1)
    o.open()
    result = -6
    assertFalse(o.write())
    assertEquals(null, o.now)
  }
}
