package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Test

/** Not again (desktop core/hidden.ts): hidden by song (group), never an empty station. */
class NotAgainTest {
  private data class T(val uri: String, val group: String)
  private val key = { t: T -> NotAgain.key(t.uri, t.group) }

  @Test fun aHiddenSongLeavesWithEveryVersion() {
    val pool = listOf(T("a", "A"), T("a-slowed", "A"), T("b", ""), T("c", "C"))
    val hidden = setOf(NotAgain.key("a", "A"), NotAgain.key("b", ""))
    assertEquals(listOf("c"), NotAgain.filter(pool, hidden, key).map { it.uri })
  }

  @Test fun aStationNeverGoesSilent() {
    val pool = listOf(T("a", "A"))
    assertEquals(pool, NotAgain.filter(pool, setOf("A"), key))
    assertEquals(pool, NotAgain.filter(pool, emptySet(), key))
  }
}
