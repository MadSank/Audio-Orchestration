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
}
