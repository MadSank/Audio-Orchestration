package com.saics.player

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ForeverSettingTest {
  @Test fun theJukeboxStartsWithForeverOffWhateverIsSaved() {
    val f = ForeverSetting(saved = true)
    assertTrue(f.now)
    f.enterJukebox()
    assertFalse(f.now)
    assertTrue(f.saved) // the other stations keep it
  }

  @Test fun foreverTurnedOnInTheJukeboxHoldsTheSongButIsNotSaved() {
    val f = ForeverSetting(saved = false)
    f.enterJukebox()
    assertTrue(f.toggle())
    assertTrue(f.now)
    assertFalse(f.saved)
  }

  @Test fun leavingTheJukeboxGivesBackTheSavedSetting() {
    val f = ForeverSetting(saved = true)
    f.enterJukebox()
    f.toggle()
    f.leaveJukebox()
    assertTrue(f.now)
    f.enterJukebox() // a new ride starts off again
    assertFalse(f.now)
  }

  @Test fun outsideTheJukeboxTheToggleChangesTheSavedSetting() {
    val f = ForeverSetting(saved = false)
    assertEquals(true, f.toggle())
    assertTrue(f.saved)
  }
}
