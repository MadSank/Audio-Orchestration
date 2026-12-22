package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** "Learn the buttons": a press says what it does instead of doing it. */
class HelmetTourTest {
  private val all = listOf("PLAY_PAUSE", "NEXT", "PREVIOUS").flatMap { b -> (1..3).map { b to it } }

  @Test fun offItLeavesEveryPressAlone() {
    val t = HelmetTour()
    all.forEach { (b, n) -> assertNull(t.heard(b, n, 0)) }
  }

  @Test fun aPressSaysWhatItDoes() {
    val t = HelmetTour()
    t.start(0)
    assertEquals("Play, once: pause or resume.", t.heard("PLAY_PAUSE", 1, 1000))
    assertEquals("Next, twice: a new song now.", t.heard("NEXT", 2, 2000))
    assertEquals("Previous, three times: shuffle on or off.", t.heard("PREVIOUS", 3, 3000))
    assertEquals(listOf("PLAY_PAUSE 1", "NEXT 2", "PREVIOUS 3"), t.tried)
  }

  @Test fun everyActionIsDescribedOnce() {
    assertEquals(9, all.map { (b, n) -> HelmetTour.line(HelmetMap.action(b, n)) }.toSet().size)
  }

  @Test fun leftAloneItEndsSoTheButtonsNeverStayDead() {
    val t = HelmetTour()
    t.start(0)
    assertTrue(t.on(HelmetTour.IDLE_MS - 1))
    t.heard("NEXT", 1, HelmetTour.IDLE_MS - 1) // a press keeps it going
    assertTrue(t.on(2 * HelmetTour.IDLE_MS - 2))
    assertFalse(t.on(2 * HelmetTour.IDLE_MS))
    assertNull(t.heard("NEXT", 1, 2 * HelmetTour.IDLE_MS)) // this one is a real press
  }

  @Test fun afterAllNineItSaysSoAndEnds() {
    val t = HelmetTour()
    t.start(0)
    val said = all.map { (b, n) -> t.heard(b, n, 100) }
    assertTrue(said.dropLast(1).none { it!!.contains("nine") })
    assertTrue(said.last()!!.endsWith("That was all nine. The buttons work again."))
    assertFalse(t.on(100))
    assertNull(t.heard("NEXT", 1, 101))
    t.start(200) // started again, it begins afresh
    assertEquals(emptyList<String>(), t.tried)
  }

  @Test fun stoppedItLetsGoAtOnce() {
    val t = HelmetTour()
    t.start(0)
    t.stop()
    assertNull(t.heard("NEXT", 1, 1))
  }
}
