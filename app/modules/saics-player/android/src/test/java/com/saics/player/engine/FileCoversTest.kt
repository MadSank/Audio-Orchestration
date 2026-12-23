package com.saics.player.engine

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import java.io.File
import java.util.concurrent.Executor

/** The covers inside the music files, for the notification and the lock screen. */
class FileCoversTest {
  @get:Rule val tmp = TemporaryFolder()
  private val waiting = ArrayDeque<Runnable>()
  private var arrived = 0
  private val later = Executor { waiting.add(it) }

  private fun covers(read: (String) -> ByteArray?) = FileCovers(tmp.root, later, read) { arrived++ }
  private fun work() { while (waiting.isNotEmpty()) waiting.removeFirst().run() }

  @Test fun aCoverIsReadInTheBackgroundOnceAndThenShown() {
    var reads = 0
    val c = covers { reads++; byteArrayOf(1, 2, 3) }
    assertNull(c.cover("a")) // asked for in every state the player reports: never waits for the file
    assertNull(c.cover("a"))
    work()
    assertEquals(1, arrived)
    assertArrayEquals(byteArrayOf(1, 2, 3), c.cover("a")!!.readBytes())
    work()
    assertEquals(1, reads)
  }

  @Test fun aCoverTooBigForTheMemoryLeftIsNoCoverAndNotACrash() {
    val c = covers { throw OutOfMemoryError("a big picture") }
    c.cover("big"); work()
    assertNull(c.cover("big"))
    assertEquals(0, arrived)
  }

  @Test fun aFileWithNoCoverOrThatCannotBeReadShowsNoneAndIsNotReadAgain() {
    var reads = 0
    val c = covers { reads++; if (it == "odd") throw IllegalArgumentException("unreadable") else null }
    c.cover("none"); c.cover("odd"); work()
    assertNull(c.cover("none"))
    assertNull(c.cover("odd"))
    work()
    assertEquals(2, reads)
    assertEquals(0, arrived)
  }

  @Test fun eachSongKeepsItsOwnAndLastTimesAreClearedAway() {
    val old = File(tmp.root, "9.jpg").apply { writeText("old") }
    val c = covers { it.toByteArray() }
    assertFalse(old.exists())
    c.cover("content://x/a"); c.cover("content://x/b"); work()
    assertEquals("content://x/a", c.cover("content://x/a")!!.readText())
    assertEquals("content://x/b", c.cover("content://x/b")!!.readText())
  }
}
