package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Who may play: calls, other apps, and the helmet's Play in the middle of one. */
class FocusTest {
  private var asked = 0
  private fun answer(yes: Boolean) = { asked++; yes }

  @Test fun askedForOnceThenKept() {
    val f = Focus()
    assertTrue(f.mayPlay(answer(true)))
    assertTrue(f.mayPlay(answer(true)))
    assertEquals(1, asked)
  }

  @Test fun aCallPausesAndTheMusicComesBack() {
    val f = Focus()
    f.mayPlay(answer(true))
    f.lostForNow(playing = true)
    assertTrue(f.gained())
    assertFalse(f.gained()) // once
  }

  @Test fun pausedBeforeTheCallStaysPaused() {
    val f = Focus()
    f.mayPlay(answer(true))
    f.lostForNow(playing = false)
    assertFalse(f.gained())
  }

  @Test fun playDuringACallNeverPlaysOverIt() {
    val f = Focus()
    f.mayPlay(answer(true))
    f.lostForNow(playing = false)
    assertFalse(f.mayPlay(answer(false))) // Android says no while a call is on
    assertTrue(f.gained()) // and it plays once the call ends
  }

  @Test fun playDuringSomethingShorterTakesOver() {
    val f = Focus()
    f.mayPlay(answer(true))
    f.lostForNow(playing = true)
    assertTrue(f.mayPlay(answer(true)))
    assertFalse(f.gained()) // already playing
  }

  @Test fun anotherMusicAppEndsIt() {
    val f = Focus()
    f.mayPlay(answer(true))
    f.lostForNow(playing = true)
    f.lost()
    assertFalse(f.mayPlay(answer(false)))
    assertFalse(f.gained()) // refused outside a call: nothing is promised for later
  }
}
