package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

/** The website's core/likeThis.test.ts cases. */
class LikeThisTest {
  private val songs = listOf(
    LikeThis.Song("near", "8A", 122.0), LikeThis.Song("nbr", "9A", 118.0), LikeThis.Song("rel", "8B", 240.0),
    LikeThis.Song("far", "8A", 150.0), LikeThis.Song("clash", "3B", 120.0), LikeThis.Song("none", "", 0.0),
  )
  private val seed = LikeThis.Song("seed", "8A", 120.0)

  @Test fun compatibleKeyAndNearTempo() {
    assertEquals(setOf("near", "nbr", "rel"), LikeThis.pool(seed, songs, 1))
  }

  @Test fun tooFewSoTheNearestFillUp() {
    assertEquals(setOf("near", "nbr", "rel", "far"), LikeThis.pool(seed, songs, 4))
    assertFalse("none" in LikeThis.pool(seed, songs, 9))
  }
}
