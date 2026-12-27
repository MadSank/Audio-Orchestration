package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Test

class LiteRoomTest {
  private val mb = 1_000_000L

  @Test fun anOrdinarySongFitsBesideTheMusic() =
    assertEquals(LiteRoom.FITS, LiteRoom.of(seconds = 240.0, max = 512 * mb, used = 200 * mb))

  @Test fun aSongWaitsWhileTheMusicHasTheMemory() =
    assertEquals(LiteRoom.WAIT, LiteRoom.of(seconds = 240.0, max = 512 * mb, used = 450 * mb))

  /** It used to be tried again every minute for as long as the app was open. */
  @Test fun aSongThatCanNeverFitIsNotWaitedFor() {
    assertEquals(LiteRoom.NEVER, LiteRoom.of(seconds = 14 * 60.0, max = 512 * mb, used = 0))
    assertEquals(LiteRoom.NEVER, LiteRoom.of(seconds = 8 * 60.0, max = 256 * mb, used = 0))
  }
}
