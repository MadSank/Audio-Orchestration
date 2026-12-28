package com.saics.player.engine

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.util.concurrent.atomic.AtomicReference
import kotlin.concurrent.thread

class LiteIndexTest {
  private fun file() = File.createTempFile("lite", ".json").apply { delete(); deleteOnExit() }

  @Test fun aSongThatFailedIsTriedOnceMoreTheNextTimeTheAppStarts() {
    val f = file()
    val first = LiteIndex(f)
    assertTrue(first.canTry("a.mp3"))
    first.begin("a.mp3")
    first.failed("a.mp3", "no decoder")
    val second = LiteIndex(f)
    assertEquals(mapOf("a.mp3" to "failed"), second.unreadable())
    assertTrue(second.canTry("a.mp3"))
    second.begin("a.mp3")
    second.failed("a.mp3", "no decoder")
    assertFalse(LiteIndex(f).canTry("a.mp3"))
  }

  @Test fun aFailureFromBeforeAttemptsWereKeptCountsAsOne() {
    val f = file().apply { writeText("""{"a.mp3":{"failed":"x"}}""") }
    val i = LiteIndex(f)
    assertTrue(i.canTry("a.mp3"))
    i.begin("a.mp3")
    i.failed("a.mp3", "x")
    assertFalse(i.canTry("a.mp3"))
  }

  @Test fun aSongThatTookTheAppDownTwiceIsLeftAlone() {
    val f = file()
    LiteIndex(f).begin("a.mp3")
    assertTrue(LiteIndex(f).canTry("a.mp3"))
    LiteIndex(f).begin("a.mp3")
    assertFalse(LiteIndex(f).canTry("a.mp3"))
  }

  @Test fun waitingForMemoryIsNotAnAttempt() {
    val i = LiteIndex(file())
    i.undo("a.mp3", i.begin("a.mp3"))
    assertNull(i["a.mp3"])
    i.failed("a.mp3", "x")
    val before = i["a.mp3"].toString()
    i.undo("a.mp3", i.begin("a.mp3"))
    assertEquals(before, i["a.mp3"].toString())
  }

  @Test fun skippedAndReadSongsAreDone() {
    val i = LiteIndex(file())
    i.put("long.mp3", JSONObject().put("skipped", "length 4000 s"))
    i.put("done.mp3", JSONObject().put("bundle", "x.json"))
    assertFalse(i.canTry("long.mp3"))
    assertFalse(i.canTry("done.mp3"))
    assertEquals(mapOf("long.mp3" to "length 4000 s"), i.unreadable())
  }

  @Test fun aSongReadBeforeThePhoneHeardSingingIsReadOnceMoreAndPlaysMeanwhile() {
    val f = file().apply { writeText("""{"old.mp3":{"bundle":"x.json","id":"phone-1"},"new.mp3":{"bundle":"y.json","heard":true},"bad.mp3":{"failed":"x"}}""") }
    val i = LiteIndex(f)
    assertEquals(listOf(true, false, false, false), listOf("old.mp3", "new.mp3", "bad.mp3", "unknown.mp3").map { i.unheard(it) })
    assertFalse(i.canTry("old.mp3")) // not among the songs still to be read
    i.begin("old.mp3")
    assertEquals("x.json", LiteIndex(f)["old.mp3"]!!.getString("bundle"))
    i.failed("old.mp3", "won't open")
    assertEquals("x.json", i["old.mp3"]!!.getString("bundle"))
    i.skipped("old.mp3", "length 900 s")
    assertEquals("x.json", i["old.mp3"]!!.getString("bundle"))
    assertTrue(i.unreadable().keys == setOf("bad.mp3"))
    assertTrue(i.unheard("old.mp3"))
    i.begin("old.mp3")
    assertFalse(i.unheard("old.mp3")) // twice is enough: it stays as it is
  }

  @Test fun progressCanBeAskedForWhileSongsAreAdded() {
    val i = LiteIndex(file())
    val wrong = AtomicReference<Throwable?>()
    val writer = thread { for (n in 0 until 400) i.put("$n.mp3", JSONObject().put("failed", "x")) }
    val reader = thread { try { while (writer.isAlive) i.unreadable() } catch (e: Throwable) { wrong.set(e) } }
    writer.join(); reader.join()
    assertNull(wrong.get())
    assertEquals(400, i.unreadable().size)
  }

  @Test fun twoSongsWithOneFileNameAreKeptApart() {
    val paths = listOf("Album A/01 Intro.mp3", "Album B/01 Intro.mp3", "Album B/02 Song.mp3")
    assertEquals(listOf("Album A/01 Intro.mp3", "Album B/01 Intro.mp3", "02 Song.mp3"), LiteIndex.keys(paths))
  }

  @Test fun aSongMovedOutOfDownloadKeepsItsName() {
    assertEquals(LiteIndex.keys(listOf("Download/a.mp3")), LiteIndex.keys(listOf("Songs/a.mp3")))
  }

  @Test fun theSecondTryIsTheLastOne() {
    val f = file()
    val i = LiteIndex(f)
    i.begin("a.mp3")
    assertFalse(i.lastTry("a.mp3"))
    i.failed("a.mp3", "cut off")
    i.begin("a.mp3")
    assertTrue(i.lastTry("a.mp3"))
  }

  @Test fun aSaveCutOffLeavesTheListAsItWas() {
    val f = file()
    LiteIndex(f).put("a.mp3", JSONObject().put("bundle", "x.json"))
    File(f.path + ".tmp").writeText("{\"a.mp3\":{\"bun") // the app was closed in the middle of a save
    assertTrue(LiteIndex(f)["a.mp3"]!!.has("bundle"))
    LiteIndex(f).put("b.mp3", JSONObject().put("bundle", "y.json"))
    assertEquals(2, LiteIndex(f).size)
    assertFalse(File(f.path + ".tmp").exists())
  }
}
