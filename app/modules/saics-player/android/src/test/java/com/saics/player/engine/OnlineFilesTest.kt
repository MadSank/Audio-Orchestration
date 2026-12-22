package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/** Lyrics looked up on the phone, kept in the app's own storage. */
class OnlineFilesTest {
  @get:Rule val tmp = TemporaryFolder()

  @Test fun aFoundSongKeepsItsLyricsAcrossARestart() {
    OnlineFiles(tmp.root).run {
      saveLyrics("phone-1a", "[00:01.00]la")
    }
    val again = OnlineFiles(tmp.root)
    assertEquals("[00:01.00]la", again.lyrics("phone-1a"))
    assertTrue(again.lyricsAsked("phone-1a"))
    assertFalse(again.lyricsAsked("phone-2b"))
  }

  @Test fun aSongWithNoneIsNotAskedAboutAgain() {
    OnlineFiles(tmp.root).run {
      saveLyrics("phone-1a", null)
    }
    val again = OnlineFiles(tmp.root)
    assertTrue(again.lyricsAsked("phone-1a"))
    assertNull(again.lyrics("phone-1a"))
  }

  @Test fun anIdThatIsNotAPlainNameIsNeverAFile() {
    val f = OnlineFiles(tmp.root)
    f.saveLyrics("../out", "x")
    assertNull(f.lyrics("../out"))
    assertFalse(java.io.File(tmp.root.parentFile, "out.lrc").exists())
  }
}
