package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Test

class OverrideRowsTest {
  @Test fun readsTheRowsThePcReads() {
    val text = "\uFEFFnot_loopable,A.mp3\r\n# not_loopable,no.mp3\r\nNot_Loopable, sub\\B, live.mp3\r\n\r\nother,C.mp3\r\n"
    assertEquals(setOf("A.mp3", "sub/B, live.mp3"), OverrideRows.notLoopable(text))
  }

  @Test fun aSongMarkedOnThePcCanBeLoopedAgainOnThePhone() {
    val text = "not_loopable,sub\\B.mp3\nnot_loopable,A.mp3\n"
    assertEquals("not_loopable,A.mp3\n", OverrideRows.withNotLoopable(text, "sub/B.mp3", false))
  }

  @Test fun markingASongKeepsEverythingElseAndNeverRepeatsIt() {
    val text = "# sub, mine\nnot_loopable,A.mp3"
    val once = OverrideRows.withNotLoopable(text, "B.mp3", true)
    assertEquals("# sub, mine\nnot_loopable,A.mp3\nnot_loopable,B.mp3\n", once)
    assertEquals(once, OverrideRows.withNotLoopable(once, "B.mp3", true))
    assertEquals("# a, B.mp3\n", OverrideRows.withNotLoopable("# a, B.mp3\n", "B.mp3", false)) // a note is not a row
  }

  @Test fun theLastRowLeavingLeavesAnEmptyFile() {
    assertEquals("", OverrideRows.withNotLoopable("not_loopable,A.mp3\n", "A.mp3", false))
  }

  @Test fun groupRowsReadAsThePcReadsThem() {
    val text = "\uFEFF# notes\nMerge, sub\\A.mp3 ,\"B, live.mp3\"\nsplit,C.mp3,\n"
    assertEquals(listOf(listOf("merge", "sub/A.mp3", "B, live.mp3"), listOf("split", "C.mp3", "")), OverrideRows.groups(text))
  }

  @Test fun addedGroupRowsStartOnALineOfTheirOwn() {
    val row = listOf(listOf("merge", "A, \"x\".mp3", "B.mp3"))
    val line = "merge,\"A, \"\"x\"\".mp3\",B.mp3\n"
    assertEquals(line, OverrideRows.added("", row))
    assertEquals(line, OverrideRows.added("split,C.mp3,\n", row))
    assertEquals("\n$line", OverrideRows.added("split,C.mp3,", row))
    assertEquals(row, OverrideRows.groups(line)) // and reads back the same
  }

  private fun song(file: String, group: String = "", name: String = "") = OverrideRows.Song(file, file.removeSuffix(".mp3"), group, name)

  @Test fun songsThePcNeverSawCanBeMerged() {
    val out = OverrideRows.regroup(listOf(song("A.mp3"), song("B.mp3"), song("C.mp3")), listOf(listOf("merge", "A.mp3", "B.mp3")))
    assertEquals(listOf("split:B.mp3", "split:B.mp3", ""), out.map { it.group })
    assertEquals(listOf("B", "B", ""), out.map { it.groupName })
  }

  @Test fun aMergeJoinsTheOtherSongsGroupAndASplitLeavesIt() {
    val songs = listOf(song("A.mp3", "a", "Song A"), song("B.mp3", "b", "Song B"))
    val merged = OverrideRows.regroup(songs, listOf(listOf("merge", "A.mp3", "B.mp3")))
    assertEquals(listOf("b" to "Song B", "b" to "Song B"), merged.map { it.group to it.groupName })
    val split = OverrideRows.regroup(merged, listOf(listOf("split", "A.mp3", "")))
    assertEquals(listOf("split:A.mp3" to "A", "b" to "Song B"), split.map { it.group to it.groupName })
  }

  @Test fun rowsForSongsThatAreGoneChangeNothing() {
    val songs = listOf(song("A.mp3"))
    assertEquals(songs, OverrideRows.regroup(songs, listOf(listOf("merge", "A.mp3", "gone.mp3"), listOf("merge", "gone.mp3", "gone.mp3"), listOf("odd"))))
  }
}
