package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** Artist vs Artist's engine side; desktop/src/core/versus.ts and picked.ts hold the same rules. */
class VersusTest {
  @Test fun interleaveTakesTurnsUntilBothSidesHavePlayed() {
    assertEquals(listOf("a1", "b1", "a2", "b1", "a3", "b1"), Versus.interleave(listOf("a1", "a2", "a3"), listOf("b1"))) // ends on B
    assertEquals(listOf("a1", "b1", "a1", "b2"), Versus.interleave(listOf("a1"), listOf("b1", "b2")))
    assertEquals(listOf("a1"), Versus.interleave(listOf("a1"), emptyList()))
  }

  @Test fun placeOfFindsTheNextTurnNotTheFirst() {
    val q = listOf("a1", "b1", "a2", "b1", "a3")
    assertEquals(3, Versus.placeOf(q, 2) { it == "b1" })
    assertEquals(1, Versus.placeOf(q, 4) { it == "b1" })
    assertEquals(0, Versus.placeOf(q, 0) { it == "a1" })
    assertEquals(-1, Versus.placeOf(q, 3) { it == "zz" })
    assertEquals(-1, Versus.placeOf(emptyList<String>(), 0) { true })
  }

  @Test fun blockedKeepsOutTheSameArtistAndSongsOnNeitherSide() {
    val side = mapOf("a1" to 0, "a2" to 0, "b1" to 1)
    val blocked = Versus.blocked({ side[it] }, { "a1" })
    assertTrue(blocked("a2"))
    assertTrue(blocked("x"))
    assertFalse(blocked("b1"))
    assertFalse(Versus.blocked({ side[it] }, { null })("a2")) // nothing playing yet: either side
  }

  /** Shuffle off (desktop core/picked.ts inOrder): one version per song in library order, the original first. */
  @Test fun inOrderTakesOneVersionPerSongFromThePickedOn() {
    data class V(val id: String, val group: String, val version: String)
    val lib = listOf(V("a-s", "A", "slowed"), V("a", "A", "original"), V("b", "B", "nightcore"), V("c", "", "original"))
    val key = { v: V -> v.group.ifEmpty { v.id } }
    val main = { vs: List<V> -> vs.firstOrNull { it.version == "original" } ?: vs.first() }
    assertEquals(listOf("a", "b", "c"), Versus.inOrder(lib, null, key, main).map { it.id })
    assertEquals(listOf("b", "c", "a"), Versus.inOrder(lib, lib[2], key, main).map { it.id })
    assertEquals(listOf("a-s", "b", "c"), Versus.inOrder(lib, lib[0], key, main).map { it.id }) // the picked version itself
  }

  @Test fun goingRoundTheEndNeverRepeatsAnArtist() {
    for ((na, nb) in listOf(2 to 1, 3 to 1, 1 to 3, 4 to 2, 3 to 3, 5 to 2)) {
      val q = Versus.interleave(List(na) { "a$it" }, List(nb) { "b$it" })
      for (i in q.indices) assertTrue("$na/$nb at $i", q[i][0] != q[(i + 1) % q.size][0])
    }
  }

  /** Shuffle on keeps analysed songs, side by side: an artist with none analysed yet keeps every song. */
  @Test fun perSideKeepsBothArtists() {
    val side = mapOf("a1+" to 0, "a2" to 0, "b1" to 1, "b2" to 1)
    val keep = { x: String -> x.endsWith("+") }
    assertEquals(listOf("a1+", "b1", "b2"), Versus.perSide(side.keys.toList(), { side[it] }, keep))
  }
}
