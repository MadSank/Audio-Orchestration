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
}
