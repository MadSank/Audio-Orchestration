package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import kotlin.random.Random

/**
 * The Jukebox planner against thousands of random libraries and requests (pins, includes,
 * rerolls, mid-ride re-plans). Every plan must keep the rules below; a refusal must be an
 * IllegalArgumentException with a message, and a request that clearly fits must never be refused.
 * A failure prints the case's seed: rerun `case(seed)` to see it.
 */
class JukeboxFuzzTest {
  private val n = 64
  private val kinds = (0 until 4).map { if (it % 2 == 1) "chorus" else "verse" }
  private val camelots = listOf("8A", "9A", "8B", "3B", "5A", "12B")

  private class Case(
    val g: PortalGraph, val pins: Map<Int, String>, val asks: JukeboxAsks,
    val current: Triple<Int, String, Int>?, val completions: Int, val easy: Boolean,
  )

  private fun build(seed: Int): Case {
    val r = Random(seed)
    val easy = r.nextInt(4) == 0 // a request that must fit: no pins, distinct songs, room for every include
    val count = if (easy) 14 + r.nextInt(8) else 3 + r.nextInt(12)
    val ids = (0 until count).map { "t$it" }
    val group = ids.associateWith { id -> if (!easy && r.nextInt(5) == 0) "g${r.nextInt(3)}" else id }
    val tracks = ids.map { id ->
      val portals = (0 until r.nextInt(4)).mapNotNull {
        val to = ids[r.nextInt(count)]
        if (to == id) null else PortalGraph.Edge(48 + r.nextInt(16), to, r.nextInt(16), 0.5 + r.nextDouble() * 0.5, "verse → chorus", group[to] == group[id])
      }
      PortalGraph.Track(
        id, group.getValue(id), 80.0 + r.nextInt(90), camelots[r.nextInt(camelots.size)], kinds, n, listOf(0), emptySet(),
        portals, walkable = easy || r.nextInt(10) != 0,
      )
    }
    val g = PortalGraph(tracks.associateBy { it.id })
    val pins = if (easy) emptyMap() else (0 until r.nextInt(4)).associate { 1 + r.nextInt(12) to ids[r.nextInt(count)] }
    val incN = r.nextInt(if (easy) 5 else 4)
    val incIds = ids.shuffled(r).take(incN)
    val includes = incIds.map { id ->
      val from = 1 + r.nextInt(8)
      JukeboxAsks.Include(id, from, from + r.nextInt(6))
    }
    val avoid = (0 until r.nextInt(3)).associate { 1 + r.nextInt(10) to setOf(ids[r.nextInt(count)]) }
    val current = if (!easy && r.nextInt(3) == 0) Triple(1 + r.nextInt(4), ids[r.nextInt(count)], 0) else null
    val asks = JukeboxAsks(includes, avoid)
    return Case(g, pins, asks, current, 1 + r.nextInt(3), easy && fits(includes) && avoid.isEmpty())
  }

  /** Every include can get its own slot inside its range (earliest deadline first). */
  private fun fits(inc: List<JukeboxAsks.Include>): Boolean {
    val taken = HashSet<Int>()
    for (i in inc.sortedBy { it.to }) {
      val s = (i.from..i.to).firstOrNull { it !in taken } ?: return false
      taken.add(s)
    }
    return true
  }

  private fun check(seed: Int, midRide: Boolean = false) {
    val raw = build(seed)
    val c = if (!midRide || raw.current == null) raw else Case(
      raw.g, raw.pins, raw.asks.after(raw.current.first, setOf(raw.current.second), raw.pins.keys),
      raw.current, raw.completions, raw.easy,
    )
    val plan = try {
      JukeboxPlanner(c.g, null).plan(c.pins, c.completions, c.current, asks = c.asks)
    } catch (e: IllegalArgumentException) {
      assertTrue("seed $seed: a refusal needs a message", !e.message.isNullOrBlank())
      if (c.easy) fail("seed $seed: refused a request that fits: ${e.message}")
      return
    } catch (e: Exception) {
      throw AssertionError("seed $seed: ${e::class.simpleName}: ${e.message}", e)
    }
    val key = { id: String -> c.g.tracks.getValue(id).key }
    val start = c.current?.first ?: 1
    // an include whose song (any version) is playing now has had its turn
    val live = c.asks.includes.filter { c.current == null || key(it.track) != key(c.current.second) }
    val slots = plan.slots
    assertEquals("seed $seed: slots run on from the start", (start until start + slots.size).toList(), slots.map { it.slot })
    val last = (c.pins.keys + start + live.map { it.to }).max()
    assertTrue("seed $seed: the plan reaches every pin and include", slots.last().slot >= last)
    c.current?.let { assertEquals("seed $seed: the song playing stays", it.second, slots.first().track) }
    for ((s, t) in c.pins) {
      val row = slots.firstOrNull { it.slot == s } ?: continue
      assertEquals("seed $seed: pin in slot $s", t, row.track)
      assertTrue("seed $seed: slot $s flagged pinned", row.pinned)
    }
    for (inc in live) {
      val rows = slots.filter { it.track == inc.track && it.included }
      assertEquals("seed $seed: ${inc.track} included once", 1, rows.size)
      assertTrue("seed $seed: ${inc.track} in ${inc.from}..${inc.to}, got ${rows[0].slot}", rows[0].slot in inc.from..inc.to)
    }
    for (row in slots) {
      val bridge = !row.pinned && !row.included && row.slot != start
      if (bridge) {
        assertTrue("seed $seed: bridge ${row.track} walkable", c.g.tracks.getValue(row.track).walkable)
        assertTrue("seed $seed: reroll kept ${row.track} out of slot ${row.slot}", row.track !in c.asks.avoid[row.slot].orEmpty())
      }
    }
    for ((a, b) in slots.zipWithNext()) {
      assertTrue("seed $seed: ${a.track} then ${b.track} are one song", key(a.track) != key(b.track))
      assertNotNull("seed $seed: slot ${a.slot} hands off", a.handoff)
    }
    assertNull("seed $seed: the last slot has no hand-off", slots.last().handoff)
    if (!plan.repeats) {
      // a pin may bring back the song playing now: the owner asked for it there
      val ks = slots.filterNot { it.pinned && c.current != null && key(it.track) == key(c.current.second) }.map { key(it.track) }
      assertEquals("seed $seed: no song twice without the repeat flag", ks.size, ks.toSet().size)
    }
  }

  @Test fun randomPlansKeepTheRules() {
    for (seed in 0 until 3000) check(seed)
  }

  /** As the app re-plans mid-ride: includes already played or past move on first (JukeboxAsks.after). */
  @Test fun randomMidRideReplansKeepTheRules() {
    for (seed in 0 until 3000) check(seed, midRide = true)
  }
}
