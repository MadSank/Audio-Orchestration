package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The same checks as desktop/src/core/trail.test.ts. */
class TrailTest {
  private fun trail(vararg s: String) = Trail<String> { it.substringBefore('/') }.also { t -> s.forEach(t::arrived) }

  @Test fun previousGoesBackThroughTheSongsPlayedNotTheQueue() {
    val t = trail("a", "b", "c")
    assertEquals("b", t.back { true })
    t.arrived("b")
    assertEquals("a", t.back { true })
    t.arrived("a")
    assertNull(t.back { true }) // the first song: the caller restarts it
    t.arrived("d") // on from there: the way back is the new one
    assertEquals("a", t.back { true })
  }

  @Test fun aRestartOrAnotherVersionIsNotAnotherSong() {
    val t = trail("a", "b", "b", "b/vinyl")
    assertEquals("a", t.back { true })
    assertEquals("a/vinyl", trail("a", "a/vinyl", "b").back { true }) // as it was last heard
  }

  @Test fun songsThatCannotPlayArePassed() {
    val t = trail("a", "bad", "c")
    assertEquals("a", t.back { it != "bad" })
    assertNull(trail("bad", "c").back { it != "bad" })
    assertNull(trail().back { true })
  }

  @Test fun aBackThatNeverArrivesLosesOnlyThatStep() {
    val t = trail("a", "b", "c")
    assertEquals("b", t.back { true })
    assertEquals("a", t.back { it != "b" }) // b didn't open, c plays on
  }

  @Test fun aLongRideKeepsAShortTrail() {
    val t = trail(*Array(500) { "s$it" })
    for (i in 498 downTo 500 - Trail.KEPT) { assertEquals("s$i", t.back { true }); t.arrived("s$i") }
    assertNull(t.back { true })
  }
}
