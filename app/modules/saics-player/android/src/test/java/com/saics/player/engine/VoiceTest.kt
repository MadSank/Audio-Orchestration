package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class VoiceTest {
  private val stations = listOf("Infinite Ride", "Vinyl Ride", "Late Night", "Liked", "Jukebox", "Artist vs Artist", "Tempo arc", "More like this", "Rarely played")
  private val songs = listOf(
    Voice.Song("u1", "TheFatRat & Laura Brehm - We'll Meet Again"),
    Voice.Song("u2", "Adnan Sami - Bhar Do Jholi Meri"),
    Voice.Song("u3", "yama - Haru wo Tsugeru (Slowed)"),
  )

  @Test fun aStationByName() {
    assertEquals(Voice.Match.Station(3), Voice.match("liked", stations, songs))
    assertEquals(Voice.Match.Station(8), Voice.match("Rarely played on SAICS", stations, songs))
    assertEquals(Voice.Match.Station(2), Voice.match("the late night station", stations, songs))
  }

  @Test fun aSongByTheWordsOfItsTitle() {
    assertEquals(Voice.Match.Song("u1"), Voice.match("we'll meet again", stations, songs))
    assertEquals(Voice.Match.Song("u2"), Voice.match("bhar do jholi meri by adnan sami", stations, songs))
    assertEquals(Voice.Match.Song("u3"), Voice.match("Haru wo Tsugeru", stations, songs))
  }

  @Test fun nothingWhenNothingFits() {
    assertEquals(Voice.Match.None, Voice.match("something else entirely", stations, songs))
    assertEquals(Voice.Match.None, Voice.match("", stations, songs))
  }

  @Test fun playMusicNamesNothingInParticular() {
    for (q in listOf(null, "", "play some music on SAICS", "music")) assertTrue("$q", Voice.anything(q))
    assertFalse(Voice.anything("play Liked"))
  }
}
