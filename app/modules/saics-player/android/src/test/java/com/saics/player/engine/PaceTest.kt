package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PaceTest {
  private fun run(ms: Double, hz: Double, slowly: Boolean = false, frames: Int = 600) =
    Pace().apply { repeat(frames) { frame(ms, Pace.period(hz, slowly)) } }

  @Test fun aFrameTakesAsManyRefreshesAsTheLimitAsksFor() {
    assertEquals(16.7, Pace.period(60.0, false), 0.05)
    assertEquals(33.3, Pace.period(60.0, true), 0.05)
    assertEquals(22.2, Pace.period(90.0, false), 0.05)
    assertEquals(16.7, Pace.period(120.0, false), 0.05)
    assertEquals(20.8, Pace.period(144.0, false), 0.05)
    assertEquals(16.7, Pace.period(0.0, false), 0.05) // a phone that doesn't say
  }

  @Test fun aPhoneThatKeepsUpKeepsAllOfThePictureOnAnyScreen() {
    for (hz in listOf(60.0, 90.0, 120.0, 144.0)) for (slowly in listOf(false, true))
      assertEquals("$hz $slowly", 1.0, run(Pace.period(hz, slowly), hz, slowly).detail, 0.0)
  }

  @Test fun aSlowPhoneDrawsLess() {
    assertTrue(run(34.0, 60.0).detail < 0.6)
    assertTrue(run(45.0, 90.0).detail < 0.6)
    assertTrue(run(34.0, 60.0).detail > 0.5)
  }

  @Test fun aPauseBetweenFramesIsNotASlowPhone() =
    assertEquals(1.0, run(400.0, 60.0).detail, 0.0)
}
