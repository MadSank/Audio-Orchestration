package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Test

/** PLAN.md's helmet map plus Round 3's free gesture (Previous x3: Shuffle). */
class HelmetMapTest {
  @Test fun everyGestureHasItsAction() {
    assertEquals(HelmetMap.Action.PLAY_PAUSE, HelmetMap.action("PLAY_PAUSE", 1))
    assertEquals(HelmetMap.Action.VINYL, HelmetMap.action("PLAY_PAUSE", 2))
    assertEquals(HelmetMap.Action.STATION, HelmetMap.action("PLAY_PAUSE", 3))
    assertEquals(HelmetMap.Action.NEXT, HelmetMap.action("NEXT", 1))
    assertEquals(HelmetMap.Action.CUT, HelmetMap.action("NEXT", 2))
    assertEquals(HelmetMap.Action.SPEED, HelmetMap.action("NEXT", 3))
    assertEquals(HelmetMap.Action.PREVIOUS, HelmetMap.action("PREVIOUS", 1))
    assertEquals(HelmetMap.Action.FOREVER, HelmetMap.action("PREVIOUS", 2))
    assertEquals(HelmetMap.Action.SHUFFLE, HelmetMap.action("PREVIOUS", 3))
  }

  @Test fun everyButtonWaitsForAThirdPress() {
    assertEquals(3, HelmetMap.maxPresses("PLAY_PAUSE"))
    assertEquals(3, HelmetMap.maxPresses("PREVIOUS"))
    assertEquals(3, HelmetMap.maxPresses("NEXT"))
  }

  @Test fun theStationRingSkipsArtistVsArtistUntilAPairIsPicked() {
    assertEquals(1, HelmetMap.nextStation(0, 6, setOf(5)))
    assertEquals(0, HelmetMap.nextStation(4, 6, setOf(5))) // Jukebox -> round to Infinite Ride
    assertEquals(5, HelmetMap.nextStation(4, 6, emptySet()))
    assertEquals(0, HelmetMap.nextStation(5, 6, emptySet()))
  }

  /** Speed (desktop core/speed.ts): the factors versions.py uses (for a song at REF_BPM), round and round. */
  @Test fun speedsGoRoundFromNormal() {
    assertEquals(listOf("Normal", "Slowed", "Sped up", "Nightcore"), Speed.ALL.take(4).map { it.name })
    assertEquals(listOf(1f, 0.8f, 1.25f, 1.3f), Speed.ALL.take(4).map { it.rate })
    assertEquals(1, Speed.next(0))
    assertEquals(4, Speed.next(3))
    assertEquals("after the last sound, Normal again", 0, Speed.next(Speed.ALL.lastIndex))
  }
}
