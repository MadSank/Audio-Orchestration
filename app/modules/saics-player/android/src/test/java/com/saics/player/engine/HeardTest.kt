package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Test

/** Just played (desktop core/history.ts): newest first, a song heard again moves up, at most 20. */
class HeardTest {
  @Test fun newestFirstNoRepeatsAtMostTwenty() {
    var h = Heard.add(emptyList(), Heard.Entry("a", 1))
    h = Heard.add(h, Heard.Entry("b", 2))
    h = Heard.add(h, Heard.Entry("a", 3))
    assertEquals(listOf(Heard.Entry("a", 3), Heard.Entry("b", 2)), h)
    repeat(30) { h = Heard.add(h, Heard.Entry("$it", 10L + it)) }
    assertEquals(20, h.size)
    assertEquals("29", h[0].uri)
  }

  @Test fun aSongCountsAfterThirtySecondsOrHalfAShortOne() {
    assertEquals(false, Heard.counts(29.0, 200.0))
    assertEquals(true, Heard.counts(30.0, 200.0))
    assertEquals(true, Heard.counts(10.0, 20.0))
  }

  @Test fun mostPlayedMostFirstTiesByKeyNoneAtZero() {
    val plays = mapOf("b" to 3, "a" to 3, "c" to 5, "d" to 1, "z" to 0)
    assertEquals(listOf("c" to 5, "a" to 3, "b" to 3), Heard.most(plays, 3))
    assertEquals(listOf("c", "a", "b", "d"), Heard.most(plays, 10).map { it.first })
  }

  @Test fun rareIsTheLeastPlayedShareAtLeastAMinimum() {
    val keys = listOf("a", "b", "c", "d", "e", "f")
    val plays = mapOf("a" to 5, "b" to 0, "c" to 2, "d" to 9, "e" to 1) // f never played
    assertEquals(setOf("b", "f"), Heard.rare(keys, plays, 0.34, 1))
    assertEquals(setOf("b", "c", "e", "f"), Heard.rare(keys, plays, 0.34, 4))
    assertEquals(emptySet<String>(), Heard.rare(emptyList(), plays, 0.3, 12))
  }
}
