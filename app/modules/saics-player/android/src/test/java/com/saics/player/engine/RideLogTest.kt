package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Last ride: what was heard, and the jumps the owner never wants again. */
class RideLogTest {
  private val min = 60_000L
  private fun song(at: Long, uri: String = "a") = RideLog.Entry(at, "song", uri)
  private fun jump(at: Long, from: Double = 56.0, to: Double = 104.0) = RideLog.Entry(at, "jump", "a", from, to)

  @Test fun aRideIsWhatFollowsWithoutALongBreak() {
    var l = RideLog.add(emptyList(), song(0))
    l = RideLog.add(l, jump(20 * min)) // twenty minutes in one long song
    assertEquals(2, l.size)
    l = RideLog.add(l, song(20 * min + RideLog.BREAK_MS + 1, "b"))
    assertEquals(listOf("b"), l.map { it.uri }) // parked for longer: a new ride
  }

  @Test fun aJumpAlwaysHasItsSongAboveIt() {
    val l = RideLog.add(listOf(song(0)), jump(40 * min)) // paused for long, then the same song goes on
    assertEquals(listOf("song", "jump"), l.map { it.kind })
    assertEquals(40 * min, l.first().at)
    assertEquals(3, RideLog.add(listOf(song(0, "b")), jump(min)).size) // the song's own line came late
  }

  @Test fun aLongStretchWithNothingToListIsNotABreak() {
    val l = RideLog.add(listOf(song(0)), jump(50 * min), playedAt = 49 * min)
    assertEquals(0L, l.first().at)
    assertEquals(2, l.size)
  }

  @Test fun theSameSongPlayingOnIsNotListedAgain() {
    var l = RideLog.add(emptyList(), song(0))
    l = RideLog.add(l, jump(min))
    l = RideLog.add(l, song(2 * min)) // paused and resumed
    assertEquals(listOf("song", "jump"), l.map { it.kind })
    l = RideLog.add(l, song(3 * min, "b"))
    l = RideLog.add(l, song(4 * min))
    assertEquals(4, l.size) // back to it after another song
  }

  @Test fun aVeryLongRideKeepsItsNewest() {
    var l = emptyList<RideLog.Entry>()
    repeat(RideLog.MAX + 50) { l = RideLog.add(l, jump(it * 1000L)) }
    assertEquals(RideLog.MAX, l.size)
    assertEquals((RideLog.MAX + 49) * 1000L, l.last().at)
  }

  @Test fun aStoppedJumpStaysStoppedWhenTheSongIsReadAgain() {
    val b = JumpBans().with("a", 56.0, 104.0, true)
    assertTrue(b.has("a", 56.12, 103.95)) // a new reading moves the bar line a little
    assertFalse(b.has("a", 58.0, 104.0)) // another bar
    assertFalse(b.has("a", 104.0, 56.0)) // the other way round
    assertFalse(b.has("b", 56.0, 104.0))
    assertEquals(1, b.with("a", 56.1, 104.0, true).list.size) // not twice
    assertFalse(b.with("a", 56.1, 104.0, false).has("a", 56.0, 104.0)) // taken back
  }

  @Test fun aSongPlaysWithoutItsStoppedJumps() {
    val beats = DoubleArray(40) { it * 0.5 }
    val jumps = listOf(Bundle.Jump(6, 2, 0.9, "repeat", "x"), Bundle.Jump(8, 1, 0.9, "repeat", "y"))
    val song = Bundle(beats, IntArray(10) { it * 4 }, emptyList(), jumps, null, true, -3.0, 120.0, "8A")
    val b = JumpBans().with("a", 12.0, 4.0, true).filter("a", song) // bar 6 is at 12 s, bar 2 at 4 s
    assertEquals(listOf("y"), b.jumps.map { it.label })
    assertEquals(-3.0, b.gainDb, 0.0)
    assertEquals("8A", b.camelot)
    assertTrue(JumpBans().filter("a", song) === song)
  }
}
