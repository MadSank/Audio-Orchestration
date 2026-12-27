package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Speed scaled by the song's tempo (2026-12-09): each choice aims at a tempo, within limits. */
class SpeedTest {
  @Test fun aSongAtTheReferenceTempoGetsTheOldFactors() {
    assertEquals(1f, Speed.rateFor(0, 108.0), 0.001f)
    assertEquals(0.8f, Speed.rateFor(1, 108.0), 0.011f)
    assertEquals(1.25f, Speed.rateFor(2, 108.0), 0.011f)
    assertEquals(1.3f, Speed.rateFor(3, 108.0), 0.011f)
  }

  @Test fun aFastSongIsSlowedMoreAndSpedUpLess() {
    assertTrue(Speed.rateFor(1, 140.0) < Speed.rateFor(1, 108.0))
    assertTrue(Speed.rateFor(2, 140.0) < Speed.rateFor(2, 108.0))
    assertTrue(Speed.rateFor(3, 140.0) < Speed.rateFor(3, 108.0))
  }

  @Test fun aSlowSongIsSlowedLessAndSpedUpMore() {
    assertTrue(Speed.rateFor(1, 90.0) > Speed.rateFor(1, 108.0))
    assertTrue(Speed.rateFor(2, 90.0) > Speed.rateFor(2, 108.0))
  }

  @Test fun everyChoiceStaysWithinItsLimits() {
    for (bpm in listOf(50.0, 70.0, 174.0, 220.0)) {
      assertTrue(Speed.rateFor(1, bpm) in 0.7f..0.9f)
      assertTrue(Speed.rateFor(2, bpm) in 1.1f..1.4f)
      assertTrue(Speed.rateFor(3, bpm) in 1.15f..1.45f)
      assertTrue("Nightcore never slower than Sped up", Speed.rateFor(3, bpm) >= Speed.rateFor(2, bpm))
    }
  }

  @Test fun aSongWithoutATempoGetsTheOldFactors() {
    assertEquals(listOf(1f, 0.8f, 1.25f, 1.3f), (0..3).map { Speed.rateFor(it, 0.0) })
    assertEquals(0.8f, Speed.rateFor(1, Double.NaN), 0.0001f)
  }

  @Test fun theRateIsRoundedToAHundredth() {
    val r = Speed.rateFor(1, 97.0)
    assertEquals(Math.round(r * 100) / 100f, r, 0.00001f)
  }

  @Test fun theSoundsKeepTheSongsSpeedUnlessTheyAreSlowedOnes() {
    for ((i, c) in Speed.ALL.withIndex().drop(4)) for (bpm in listOf(0.0, 80.0, 170.0)) when (c.name) {
      "Slowed + reverb" -> assertEquals(Speed.rateFor(1, bpm), Speed.rateFor(i, bpm), 0f)
      "Lo-fi" -> assertEquals("versions.py's 0.92, whatever the tempo", 0.92f, Speed.rateFor(i, bpm), 0.0001f)
      else -> assertEquals(1f, Speed.rateFor(i, bpm), 0f)
    }
  }

  @Test fun aRingOnTheVersionsRecordNamesItsSound() {
    assertEquals(4, Speed.ofRing(Speed.ring(4)))
    assertEquals(null, Speed.ofRing("content://music/4"))
    assertEquals(null, Speed.ofRing("sound:99"))
    assertEquals("Normal has no ring: the file's own ring is it", null, Speed.ofRing("sound:0"))
  }

  @Test fun aFileAlreadySlowedIsNotSlowedAgain() {
    for (v in listOf("slowed", "slowed+reverb", "slowed+reverb+lyrics", "Slowed+Reverb")) for (c in listOf("Slowed", "Slowed + reverb", "Lo-fi")) {
      assertEquals("$c on $v", 1f, Speed.rateFor(at(c), 140.0, v), 0f)
    }
    for (v in listOf("nightcore", "sped up", "reverb+sped up")) for (c in listOf("Sped up", "Nightcore")) {
      assertEquals("$c on $v", 1f, Speed.rateFor(at(c), 90.0, v), 0f)
    }
    assertEquals("the other way still works", Speed.rateFor(1, 140.0), Speed.rateFor(1, 140.0, "nightcore"), 0f)
    assertEquals(Speed.rateFor(1, 140.0), Speed.rateFor(1, 140.0, "original"), 0f)
  }

  @Test fun aFileThatHasTheSoundDoesNotGetItTwice() {
    for ((c, v) in listOf("Slowed + reverb" to "slowed+reverb", "Bass boost" to "bass boosted+remix", "8D" to "8d+cover", "Lo-fi" to "slowed+reverb+lofi")) {
      assertEquals("$c on $v", -1, Speed.soundFor(at(c), v))
      assertEquals("$c on a plain file", Speed.ALL[at(c)].sound, Speed.soundFor(at(c), "original"))
    }
    assertEquals("slowed but dry: the reverb is still added", 0, Speed.soundFor(at("Slowed + reverb"), "slowed"))
    assertEquals(-1, Speed.soundFor(0, "original"))
  }

  @Test fun nextThreeTimesGoesHomeOnceASoundHasSettled() {
    assertEquals("still looking: on to the next", 6, Speed.step(5, 3_000))
    assertEquals("settled: back to Normal", 0, Speed.step(5, 10_000))
    assertEquals("from Normal it always steps on", 1, Speed.step(0, 60_000))
    assertEquals("past the last one", 0, Speed.step(Speed.ALL.size - 1, 1_000))
  }

  private fun at(name: String) = Speed.ALL.indexOfFirst { it.name == name }
}
