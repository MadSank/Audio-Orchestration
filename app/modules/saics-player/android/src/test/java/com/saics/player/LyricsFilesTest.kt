package com.saics.player

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class LyricsFilesTest {
  private val saics = mapOf("library.json" to "doc:lib", "lyrics" to "doc:lyrics", "tracks" to "doc:tracks")
  private val lyrics = mapOf("f3a79666c01ce962fc6d.lrc" to "doc:lrc1", "f3a79666c01ce962fc6d.en.lrc" to "doc:en1", "index.json" to "doc:idx")
  private val dirs = mapOf("doc:saics" to saics, "doc:lyrics" to lyrics)

  @Test fun findsTheTracksLrcInsideSaicsLyrics() {
    assertEquals("doc:lrc1", LyricsFiles.find("doc:saics", "f3a79666c01ce962fc6d") { dirs[it] ?: emptyMap() })
  }

  @Test fun missingFileOrFolderIsNull() {
    assertNull(LyricsFiles.find("doc:saics", "0000000000000000aaaa") { dirs[it] ?: emptyMap() })
    assertNull(LyricsFiles.find("doc:saics", "f3a79666c01ce962fc6d") { if (it == "doc:saics") mapOf("tracks" to "x") else emptyMap() })
    assertNull(LyricsFiles.find(null, "f3a79666c01ce962fc6d") { dirs[it] ?: emptyMap() })
  }

  @Test fun onlyPlainTrackIdsAreLookedUp() {
    assertNull(LyricsFiles.fileName(""))
    assertNull(LyricsFiles.fileName("../index"))
    assertNull(LyricsFiles.fileName("abc/def"))
    assertEquals("f3a79666c01ce962fc6d.lrc", LyricsFiles.fileName("f3a79666c01ce962fc6d"))
  }

  @Test fun eachFormHasItsOwnFile() {
    assertEquals("f3a79666c01ce962fc6d.lrc", LyricsFiles.fileName("f3a79666c01ce962fc6d", "orig"))
    assertEquals("f3a79666c01ce962fc6d.roman.lrc", LyricsFiles.fileName("f3a79666c01ce962fc6d", "roman"))
    assertEquals("f3a79666c01ce962fc6d.en.lrc", LyricsFiles.fileName("f3a79666c01ce962fc6d", "en"))
    assertNull(LyricsFiles.fileName("f3a79666c01ce962fc6d", "../x"))
    assertNull(LyricsFiles.fileName("f3a79666c01ce962fc6d", "fr"))
  }

  @Test fun findsAFormAndMissingFormsAreNull() {
    assertEquals("doc:en1", LyricsFiles.find("doc:saics", "f3a79666c01ce962fc6d", "en") { dirs[it] ?: emptyMap() })
    assertNull(LyricsFiles.find("doc:saics", "f3a79666c01ce962fc6d", "roman") { dirs[it] ?: emptyMap() })
  }
}
