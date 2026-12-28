package com.saics.player.engine

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class BansTest {
  private var now = 0L
  private val bans = Bans { now }

  @Test fun aFailureRunsOutAndTheSecondLastsLonger() {
    assertTrue(bans.strike("a"))
    assertTrue("a" in bans)
    assertFalse("already out: not a new ban", bans.strike("a"))
    now += Bans.FIRST_MS + 1
    assertFalse("back after the first ban", "a" in bans)
    bans.strike("a")
    now += Bans.FIRST_MS + 1
    assertTrue("the second ban is longer", "a" in bans)
    now += Bans.SECOND_MS
    assertFalse("a" in bans)
  }

  @Test fun theThirdFailureLastsTheSessionUnlessTheSongIsChosen() {
    repeat(3) {
      bans.strike("a")
      now += Bans.SECOND_MS + 1
    }
    assertTrue("a" in bans)
    bans.forgive("a")
    assertFalse("chosen again: forgiven", "a" in bans)
    assertFalse("other songs never banned", "b" in bans)
  }

  @Test fun playAfterEverythingFailedForgivesThemAll() {
    for (id in listOf("a", "b")) repeat(3) { bans.strike(id); now += Bans.SECOND_MS + 1 }
    bans.forgiveAll()
    assertFalse("a" in bans || "b" in bans)
  }

  /** The folder is gone: every song failed and the player said "loading" for ever. */
  @Test fun strandedIsSaidOnceAndOnlyWhenItLasts() {
    val s = Stranded { now }
    fun after(ms: Long, silent: Boolean): Boolean { now += ms; return s.check(silent) }
    assertFalse(after(0, true))
    assertFalse("a song was asked for in time", after(Stranded.WAIT_MS - 1, false))
    assertFalse(after(1, true))
    assertFalse(after(Stranded.WAIT_MS - 1, true))
    assertTrue(after(1, true))
    repeat(5) { assertFalse("said once", after(Stranded.WAIT_MS, true)) }
    assertFalse(after(1, false))
    assertFalse(after(1, true))
    assertTrue("and again the next time", after(Stranded.WAIT_MS, true))
  }
}
