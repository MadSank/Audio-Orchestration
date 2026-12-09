package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

/** Tempo arc (desktop core/arc.ts): the same numbers as the website's tests. */
class ArcTest {
  @Test fun calmThenThePeakThenCalmAgain() {
    val at = { f: Double -> Arc.bpm(f * 3600, 3600.0, 80.0, 140.0) }
    assertEquals(80.0, at(0.0), 1e-9)
    assertEquals(110.0, at(0.2), 1e-9)
    assertEquals(140.0, at(0.4), 1e-9)
    assertEquals(140.0, at(0.55), 1e-9)
    assertEquals(110.0, at(0.85), 1e-9)
    assertEquals(80.0, at(1.0), 1e-9)
    assertEquals(80.0, at(1.5), 1e-9)
  }

  private val songs = listOf("a" to 76.0, "b" to 90.0, "c" to 100.0, "d" to 120.0, "e" to 140.0, "x" to 0.0)

  @Test fun theNearestSongsAtLeastAFew() {
    assertEquals(setOf("b", "c", "d"), Arc.pool(songs, 100.0, 3))
    assertEquals(setOf("a", "e"), Arc.pool(songs, 140.0, 2)) // 76 in double time is 152
    assertFalse("x" in Arc.pool(songs, 100.0, 3))
    assertEquals(setOf("c", "c2", "c3"), Arc.pool(songs + listOf("c2" to 104.0, "c3" to 97.0), 100.0, 1))
  }

  @Test fun halfAndDoubleTimeCountAsTheSamePace() {
    assertEquals(setOf("slow"), Arc.pool(listOf("slow" to 70.0, "fast" to 175.0, "far" to 110.0), 140.0, 1))
  }

  @Test fun theRangeIsTheLibrarys20thTo80thPercentile() {
    val r = Arc.range((1..10).map { it * 10.0 } + 0.0)!!
    assertEquals(30.0, r.first, 1e-9)
    assertEquals(90.0, r.second, 1e-9)
    assertEquals(null, Arc.range(listOf(100.0, 120.0, 0.0)))
  }
}
