package com.saics.player.engine

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** "Announce the next song": said when the new song starts, which can be many bars after the press. */
class NextTitleTest {
  @Test fun saidOnceWhenTheSongChangesHoweverLongTheMixTakes() {
    val t = NextTitle()
    t.pressed("a", now = 0)
    assertFalse("still the old song", t.started("a", now = 2_500))
    assertTrue(t.started("b", now = 20_000))
    assertFalse("only once", t.started("c", now = 21_000))
  }

  @Test fun aSongThatChangesByItselfIsNotAnnounced() {
    assertFalse(NextTitle().started("b", now = 5))
  }

  @Test fun aPressThatLedNowhereIsForgotten() {
    val t = NextTitle()
    t.pressed("a", now = 0)
    assertFalse(t.started("b", now = NextTitle.KEEP_MS + 1))
    t.pressed("a", now = 0)
    t.forget() // another station: it says its own name
    assertFalse(t.started("b", now = 5))
  }
}
