package com.saics.player.engine

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

/** Lyrics and covers looked up on the phone, kept in the app's own storage. */
class OnlineFilesTest {
  @get:Rule val tmp = TemporaryFolder()

  @Test fun aFoundSongKeepsItsLyricsAndCoverAcrossARestart() {
    OnlineFiles(tmp.root).run {
      saveLyrics("phone-1a", "[00:01.00]la")
      saveCover("phone-1a", byteArrayOf(1, 2, 3))
    }
    val again = OnlineFiles(tmp.root)
    assertEquals("[00:01.00]la", again.lyrics("phone-1a"))
    assertArrayEquals(byteArrayOf(1, 2, 3), again.cover("phone-1a")!!.readBytes())
    assertTrue(again.lyricsAsked("phone-1a") && again.coverAsked("phone-1a"))
  }

  @Test fun aSongWithNoneIsNotAskedAboutAgain() {
    OnlineFiles(tmp.root).run {
      saveLyrics("phone-1a", null)
    }
    val again = OnlineFiles(tmp.root)
    assertTrue(again.lyricsAsked("phone-1a"))
    assertFalse(again.coverAsked("phone-1a")) // its look-up failed: ask again
    assertNull(again.lyrics("phone-1a"))
    assertNull(again.cover("phone-1a"))
  }

  @Test fun anIdThatIsNotAPlainNameIsNeverAFile() {
    val f = OnlineFiles(tmp.root)
    f.saveLyrics("../out", "x")
    f.saveCover("", byteArrayOf(1))
    assertNull(f.lyrics("../out"))
    assertFalse(java.io.File(tmp.root.parentFile, "out.lrc").exists())
    assertNull(f.cover(""))
  }
}
