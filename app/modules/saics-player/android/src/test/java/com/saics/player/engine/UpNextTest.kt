package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Test

/** Play next (desktop core/upNext.ts): the same three cases. */
class UpNextTest {
  private val q = listOf("a", "b", "c", "d")
  private val key = { s: String -> s }

  @Test fun rightAfterTheSongPlaying() {
    assertEquals(listOf("a", "b", "x", "c", "d"), UpNext.insert(q, 1, "x", key))
  }

  @Test fun aQueuedSongMovesUpRatherThanPlayingTwice() {
    assertEquals(listOf("a", "d", "b", "c"), UpNext.insert(q, 0, "d", key))
    assertEquals(listOf("a", "c", "d", "b"), UpNext.insert(q, 3, "b", key))
  }

  @Test fun theSongPlayingItselfOrAnEmptyQueue() {
    assertEquals(q, UpNext.insert(q, 1, "b", key))
    assertEquals(listOf("x"), UpNext.insert(emptyList(), -1, "x", key))
  }

  @Test fun afterThePicksAlreadyWaiting() {
    assertEquals(listOf("a", "b", "c", "x", "d"), UpNext.insert(q, 1, "x", key, waiting = 1))
    assertEquals(listOf("a", "b", "c", "d", "x"), UpNext.insert(q, 1, "x", key, waiting = 9))
  }

  @Test fun songsReadWhileMusicPlaysJoinSomewhereAfterTheOnePlaying() {
    val places = HashSet<Int>()
    for (seed in 0..40) {
      val out = UpNext.join(q, 1, listOf("x", "y", "c"), key, kotlin.random.Random(seed))
      assertEquals(listOf("a", "b"), out.take(2)) // what has played, and the song playing
      assertEquals(q, out.filter { it in q }) // the rest keep their order, and "c" isn't doubled
      assertEquals(6, out.size)
      places.add(out.indexOf("x"))
    }
    assertEquals(setOf(2, 3, 4, 5), places)
  }

  /** Next and Previous waited for a song that can't play, and the music stopped at the song's end meanwhile. */
  @Test fun nextAndPreviousPassSongsThatCannotPlay() {
    val q = listOf("a", "bad", "hidden", "d")
    val ok = { s: String -> s != "bad" && s != "hidden" }
    assertEquals(3, UpNext.after(q, 0, ok))
    assertEquals(0, UpNext.after(q, 3, ok)) // round the end
    assertEquals(0, UpNext.after(q, -1, ok)) // a new order: its first song
    assertEquals(0, UpNext.before(q, 3, ok))
    assertEquals(-1, UpNext.before(q, 0, ok)) // nothing before the first: the caller restarts the song
    assertEquals(-1, UpNext.before(listOf("bad", "b"), 1, ok))
    assertEquals(-1, UpNext.after(listOf("bad"), 0, ok))
    assertEquals(-1, UpNext.after(emptyList<String>(), 0, ok))
  }

  @Test fun theQueueLeadsWheneverTheWalkCannot() {
    assertEquals(true, UpNext.queueLeads(walking = false, entered = false, decoded = false)) // no song map on this phone
    assertEquals(true, UpNext.queueLeads(walking = true, entered = false, decoded = true)) // a song the map doesn't know
    assertEquals(false, UpNext.queueLeads(walking = true, entered = false, decoded = false)) // not known yet
    assertEquals(false, UpNext.queueLeads(walking = true, entered = true, decoded = true)) // the walk picks what's next
  }

  @Test fun songsJoinAfterThePicksWaiting() {
    for (seed in 0..40) assertEquals("c", UpNext.join(q, 1, listOf("x"), key, kotlin.random.Random(seed), waiting = 1)[2])
    assertEquals(listOf("a", "b", "c", "d", "x"), UpNext.join(q, 3, listOf("x"), key, kotlin.random.Random(1)))
  }
}
