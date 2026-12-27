package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Assert.fail
import org.junit.Test
import kotlin.random.Random

/** The Planned Jukebox; engine/tests/test_jukebox.py checks the same cases on jukebox.py. */
class JukeboxTest {
  private val n = 64
  private val secs = (0 until 4).map { Bundle.Section(it * 16, it * 16 + 16, it) }
  private val kinds = (0 until 4).map { if (it % 2 == 1) "chorus" else "verse" }
  private val barT = DoubleArray(n + 1) { it * 2.0 }
  private val back = Bundle.Jump(47, 15, 0.9, "repeat", "back")
  private val short = listOf(Bundle.Jump(47, 40, 0.9, "repeat", "short")) // too short to circle: the song still reaches its end

  private fun edge(from: Int, to: String, toBar: Int, score: Double) =
    PortalGraph.Edge(from, to, toBar, score, "chorus → chorus", false)

  private fun track(
    id: String, portals: List<PortalGraph.Edge> = emptyList(), group: String = id, bpm: Double = 120.0,
    camelot: String = "8A", walkable: Boolean = true,
  ) = PortalGraph.Track(id, group, bpm, camelot, kinds, n, listOf(0), emptySet(), portals, walkable = walkable)

  private fun graph(vararg t: PortalGraph.Track) = PortalGraph(t.associateBy { it.id })

  /** As jukebox.write_index computes them for the synthetic songs (back-jump at bar 47). */
  private fun index(g: PortalGraph) = JukeboxIndex(g.tracks.keys.associateWith { JukeboxIndex.Entry(48, 60, 2.0) })

  private fun plan(g: PortalGraph, pins: Map<Int, String>, completions: Int = 2, current: Triple<Int, String, Int>? = null) =
    JukeboxPlanner(g, index(g)).plan(pins, completions, current)

  private fun ids(p: JukeboxPlan) = p.slots.map { it.track }

  // ── the planner ──────────────────────────────────────────────────────────

  @Test fun exactLengthChain() {
    val g = graph(track("A", listOf(edge(50, "X", 8, 0.8))), track("X", listOf(edge(52, "B", 8, 0.8))), track("Y"), track("Z"), track("B"))
    val p = plan(g, mapOf(1 to "A", 3 to "B"))
    assertEquals(listOf("A", "X", "B"), ids(p))
    assertEquals(listOf("portal", "portal"), p.slots.take(2).map { it.handoff!!.kind })
    assertEquals(50, p.slots[0].handoff!!.at)
    assertEquals(8, p.slots[1].landBar)
    assertNull(p.slots[2].handoff)
    assertEquals(listOf(true, false, true), p.slots.map { it.pinned })
  }

  @Test fun bestScoringChainWins() {
    val g = graph(
      track("A", listOf(edge(50, "X", 8, 0.7), edge(51, "Y", 8, 0.9))), track("X", listOf(edge(52, "B", 8, 0.7))),
      track("Y", listOf(edge(52, "B", 8, 0.95))), track("B"),
    )
    assertEquals(listOf("A", "Y", "B"), ids(plan(g, mapOf(1 to "A", 3 to "B"))))
  }

  @Test fun portalBeatsCut() {
    val g = graph(track("A", listOf(edge(50, "X", 8, 0.65))), track("X", bpm = 126.0), track("Y"), track("B"))
    val p = plan(g, mapOf(1 to "A", 3 to "B"))
    assertEquals(listOf("A", "X", "B"), ids(p))
    assertEquals("cut", p.slots[1].handoff!!.kind)
  }

  @Test fun cutPrefersCloseTempoAndKey() {
    val g = graph(track("A"), track("P"), track("Q", bpm = 150.0, camelot = "3B"), track("B"))
    val p = plan(g, mapOf(1 to "A", 3 to "B"))
    assertEquals(listOf("A", "P", "B"), ids(p))
    assertEquals("cut", p.slots[0].handoff!!.kind)
    assertEquals(60, p.slots[0].handoff!!.at)
  }

  @Test fun halfTimeCountsAsClose() {
    val g = graph(track("A"), track("H", bpm = 60.0), track("F", bpm = 100.0), track("B"))
    assertEquals("H", ids(plan(g, mapOf(1 to "A", 3 to "B")))[1])
  }

  @Test fun portalMustBeOnFinalStretch() {
    val g = graph(track("A", listOf(edge(20, "X", 8, 0.9))), track("X"), track("B"))
    assertEquals("cut", plan(g, mapOf(1 to "A", 3 to "B")).slots[0].handoff!!.kind)
  }

  @Test fun completionsOneRespectsLanding() {
    val x = track("X", listOf(edge(52, "B", 8, 0.9), edge(60, "B", 4, 0.9), edge(63, "B", 4, 0.9)))
    val g = graph(x, track("B"))
    val pl = JukeboxPlanner(g, index(g))
    assertEquals("cut", pl.handoff(x, 50, g.tracks.getValue("B"), 1).kind)
    assertEquals("portal", pl.handoff(x, 10, g.tracks.getValue("B"), 1).kind)
    assertEquals("portal", pl.handoff(x, 50, g.tracks.getValue("B"), 2).kind)
  }

  @Test fun noRepeatsAndPinsNotBridges() {
    val g = graph(
      track("A", listOf(edge(50, "X1", 8, 0.9), edge(51, "A2", 8, 0.99))), track("A2", listOf(edge(50, "Y", 8, 0.99)), group = "A"),
      track("X1", listOf(edge(50, "X2", 8, 0.9), edge(51, "Z", 8, 0.6)), group = "x"), track("X2", listOf(edge(50, "Y", 8, 0.9)), group = "x"),
      track("Z", listOf(edge(50, "Y", 8, 0.6))), track("Y", listOf(edge(50, "B", 8, 0.9))), track("B"),
    )
    val groups = ids(plan(g, mapOf(1 to "A", 5 to "B"))).map { g.tracks.getValue(it).key }
    assertEquals(groups.size, groups.toSet().size)
    assertTrue("A" !in groups.subList(1, groups.size - 1))
  }

  @Test fun poolTooSmallFlagsRepeats() {
    val p = plan(graph(track("A"), track("C"), track("B")), mapOf(1 to "A", 5 to "B"))
    assertEquals(5, p.slots.size)
    assertTrue(p.repeats)
  }

  @Test fun firstSlotPlannedWhenNotPinned() {
    val g = graph(track("X", listOf(edge(50, "B", 8, 0.9))), track("Y"), track("Z"), track("B"))
    val p = plan(g, mapOf(3 to "B"))
    assertEquals(listOf(1, 2, 3), p.slots.map { it.slot })
    assertEquals("X", ids(p)[1])
  }

  @Test fun replanKeepsCurrent() {
    val g = graph(track("X", listOf(edge(50, "Y", 8, 0.9))), track("Y"), track("Z"), track("W"), track("B"))
    val p = plan(g, mapOf(5 to "B"), current = Triple(2, "X", 50))
    assertEquals(Triple(2, "X", 50), p.slots[0].let { Triple(it.slot, it.track, it.landBar) })
    assertEquals(5 to "B", p.slots.last().let { it.slot to it.track })
    assertEquals("Y", ids(p)[1])
  }

  @Test fun badPinsAreRefused() {
    val g = graph(track("A"), track("X"), track("Y"), track("B"), track("V", walkable = false))
    for (pins in listOf(mapOf(1 to "A", 2 to "B"), mapOf(0 to "A", 2 to "B"), mapOf(1 to "A", 3 to "nope"), mapOf(1 to "A", 3 to "V"))) {
      try {
        plan(g, pins)
        fail("accepted $pins")
      } catch (_: IllegalArgumentException) {
      }
    }
    try {
      plan(g, mapOf(1 to "A", 4 to "B"), current = Triple(2, "X", 0))
      fail("accepted a pin that has played")
    } catch (_: IllegalArgumentException) {
    }
  }

  @Test fun deterministic() {
    val g = graph(*"AXYZWVB".mapIndexed { k, c -> track("$c", bpm = 120.0 + k) }.toTypedArray())
    assertEquals(plan(g, mapOf(1 to "A", 5 to "B")), plan(g, mapOf(1 to "A", 5 to "B")))
  }

  @Test fun plansWithoutSidecar() {
    val g = graph(track("A", listOf(edge(20, "X", 8, 0.9))), track("X"), track("B"))
    val p = JukeboxPlanner(g, null).plan(mapOf(1 to "A", 3 to "B"))
    assertEquals(listOf("A", "X", "B"), ids(p))
    assertEquals("portal", p.slots[0].handoff!!.kind) // no index: the whole song is the final stretch
    assertEquals(n, p.slots[1].handoff!!.at) // and a cut leaves at the end
  }

  @Test fun parsesIndexAndRejectsOtherSchema() {
    val idx = JukeboxIndex.parse("""{"schema":"saics.jukebox/1","generated":"x","tracks":{"a":{"final_from":48,"cut_at":60,"bar_s":2.0}}}""")
    assertNotNull(idx)
    assertEquals(48, idx!!.tracks.getValue("a").finalFrom)
    assertNull(JukeboxIndex.parse("""{"schema":"saics.jukebox/0","tracks":{}}"""))
    assertNull(JukeboxIndex.parse("not json"))
  }

  // ── the walk ─────────────────────────────────────────────────────────────

  private fun walk(g: PortalGraph, p: JukeboxPlan?, completions: Int = 2, pace: Pair<Double, Double> = 60.0 to 120.0, seed: Int = 0) =
    JukeboxWalk(g, index(g), p, completions, Random(seed), pace)

  private fun JukeboxWalk.go(id: String, bar: Int = 0, jumps: List<Bundle.Jump> = listOf(back)) =
    enter(tracks.getValue(id), barT, secs, jumps, null, true, bar, null, 0.0)

  private lateinit var tracks: Map<String, PortalGraph.Track>

  /** Steps until the walk leaves or loops; the move and the jumps taken (from, to). */
  private fun JukeboxWalk.play(from: Int = 0): Pair<Move, List<Pair<Int, Int>>> {
    var bar = from
    val jumps = ArrayList<Pair<Int, Int>>()
    repeat(5000) {
      when (val d = step(bar)) {
        MixWalk.Decision.Carry -> bar++
        is MixWalk.Decision.Jump -> { jumps.add(bar to d.jump.toBar); bar = d.jump.toBar + 1 }
        is MixWalk.Decision.Leave -> return d.move to jumps
      }
    }
    error("never left")
  }

  private fun three(aPortals: List<PortalGraph.Edge> = emptyList()): PortalGraph =
    graph(track("A", aPortals), track("X"), track("B")).also { tracks = it.tracks }

  @Test fun completionResetsBansAndLoops() {
    val g = three()
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.go("A")
    val (m, j1) = w.play()
    assertEquals("end", m.kind) // repeat-one in the engine
    assertEquals(1, w.slot)
    assertTrue(47 to 15 in j1)
    val (m2, j2) = w.play()
    assertTrue("the last-chance jump is allowed again", 47 to 15 in j2)
    assertEquals(Triple("cut", "X", 60), Triple(m2.kind, m2.to, m2.at))
  }

  @Test fun songOverAfterNCompletions() {
    val g = three()
    for (c in listOf(1, 3)) {
      val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B"), c), completions = c)
      w.go("A")
      val kinds = ArrayList<String>()
      while (true) {
        val (m, _) = w.play()
        kinds.add(m.kind)
        if (m.kind != "end") break
      }
      assertEquals(List(c - 1) { "end" } + "cut", kinds)
    }
  }

  @Test fun finalPassTakesPlannedPortal() {
    val g = three(listOf(edge(50, "X", 8, 0.8)))
    val jumps = listOf(back, Bundle.Jump(49, 5, 0.9, "break", "late"))
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")), pace = 1.0 to 2.0)
    w.go("A", jumps = jumps)
    val (m, j1) = w.play()
    assertEquals("end", m.kind)
    assertTrue("pass 1 jumps freely", 49 to 5 in j1)
    val (m2, j2) = w.play()
    assertTrue(j2.all { it.first < 48 })
    assertEquals(listOf("portal", "X", 50, 8), listOf(m2.kind, m2.to, m2.at, m2.toBar))
  }

  @Test fun slotsCountSkips() {
    val g = graph(*"SCPQRAZB".mapIndexed { k, c -> track("$c", bpm = 120.0 + k) }.toTypedArray()).also { tracks = it.tracks }
    val p = plan(g, mapOf(2 to "C", 6 to "A", 8 to "B"))
    val w = walk(g, p)
    w.go(p.trackAt(1)!!)
    fun skipOnce() { val m = w.skip(3, false); assertEquals(p.trackAt(w.slot + 1), m.to); w.go(m.to, m.toBar) }
    skipOnce() // slot 1 -> C
    assertEquals(2 to "C", w.slot to w.current)
    while (true) { val (m, _) = w.play(); if (m.kind != "end") { w.go(m.to, m.toBar); break } } // C plays out
    skipOnce()
    skipOnce()
    assertEquals(5 to p.trackAt(5), w.slot to w.current)
  }

  @Test fun skipTakesClosePortalElseCutsOnPhrase() {
    val g = three(listOf(edge(20, "X", 12, 0.8)))
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.go("A")
    assertEquals(listOf("portal", "X", 20, 12), w.skip(19, false).let { listOf(it.kind, it.to, it.at, it.toBar) })
    assertEquals(listOf("cut", "X", 8, 12), w.skip(5, false).let { listOf(it.kind, it.to, it.at, it.toBar) })
    assertEquals(listOf("cut", "X", 11), w.skip(10, true).let { listOf(it.kind, it.to, it.at) })
  }

  @Test fun skipAfterPlannedExitStillLandsOnPlan() {
    val g = three(listOf(edge(50, "X", 8, 0.8)))
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.go("A")
    w.play() // pass 1
    val m = w.skip(55, false)
    assertEquals(Triple("cut", "X", 56), Triple(m.kind, m.to, m.at))
    w.go(m.to, m.toBar)
    assertEquals(2 to "X", w.slot to w.current)
  }

  @Test fun previousOnFirstSlotRestartsAndBackReplays() {
    val g = three()
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.go("A")
    assertEquals("A", w.back())
    assertEquals(1, w.slot)
    val m = w.skip(5, false)
    w.go(m.to, m.toBar)
    assertEquals(2, w.slot)
    assertEquals("A", w.back())
    w.go("A")
    assertEquals(1 to "A", w.slot to w.current)
    assertEquals(0, w.done)
  }

  @Test fun foreverHoldsTheSlot() {
    val g = three()
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.go("A", jumps = short)
    w.forever = true
    repeat(3) { assertEquals("end", w.play().first.kind) }
    assertEquals(1, w.slot)
  }

  @Test fun blindAfterLastPin() {
    val g = graph(track("A"), track("X"), track("B", listOf(edge(50, "X", 8, 0.99), edge(52, "Y", 8, 0.7))), track("Y")).also { tracks = it.tracks }
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.go("A")
    repeat(2) { val m = w.skip(5, false); w.go(m.to, m.toBar) }
    assertEquals(3 to "B", w.slot to w.current)
    assertEquals("Y", w.target().first)
  }

  @Test fun replanMidSong() {
    val g = graph(*"AXYZB".mapIndexed { k, c -> track("$c", bpm = 120.0 + k) }.toTypedArray()).also { tracks = it.tracks }
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.go("A")
    w.replan(mapOf(1 to "A", 4 to "B"))
    assertEquals("B", w.plan!!.trackAt(4))
    assertEquals(1 to "A", w.slot to w.current)
    assertEquals(w.plan!!.trackAt(2), w.target().first)
  }

  @Test fun seekInTheSameSongKeepsTheSlot() {
    val g = three()
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.go("A")
    w.go("A", 30) // the record turned by hand
    assertEquals(1, w.slot)
  }

  @Test fun unplayablePlannedSongIsReplaced() {
    val g = graph(*"AXYB".mapIndexed { k, c -> track("$c", bpm = 120.0 + k) }.toTypedArray()).also { tracks = it.tracks }
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.go("A")
    val planned = w.target().first
    w.markBad(planned)
    val now = w.target().first
    assertTrue(now != planned && now in setOf("X", "Y"))
    assertEquals("B", w.plan!!.trackAt(3))
  }

  /** The planner refuses a song it's told to leave out: asking for it again kept the broken plan, and the ride stopped there. */
  @Test fun unplayableIncludedSongIsReplaced() {
    val g = graph(*"AXYSB".mapIndexed { k, c -> track("$c", bpm = 120.0 + k) }.toTypedArray()).also { tracks = it.tracks }
    val asks = JukeboxAsks(includes = listOf(JukeboxAsks.Include("S", 2, 2)))
    val w = walk(g, planAsks(g, mapOf(1 to "A", 4 to "B"), asks))
    w.asks = asks
    w.go("A")
    assertEquals("S", w.target().first)
    w.markBad("S")
    assertTrue(w.target().first in setOf("X", "Y"))
    assertEquals("B", w.plan!!.trackAt(4))
  }

  /** A pinned song hidden mid-ride (Not again) is left out too, not a reason to keep the broken plan. */
  @Test fun unplayableSongIsReplacedWhenAPinHasLeftThePool() {
    val g = graph(*"AXYZB".mapIndexed { k, c -> track("$c", bpm = 120.0 + k) }.toTypedArray()).also { tracks = it.tracks }
    val w = walk(g, plan(g, mapOf(1 to "A", 4 to "B")))
    w.go("A")
    val planned = w.target().first
    w.pool = setOf("A", "X", "Y", "Z")
    w.markBad(planned)
    assertTrue(w.target().first !in setOf(planned, "B"))
  }

  // ── review fixes ─────────────────────────────────────────────────────────

  @Test fun startIgnoresTheSongStillPlaying() { // C1: Start while another station's song is loaded
    val g = graph(track("S"), track("A"), track("X"), track("B")).also { tracks = it.tracks }
    val p = plan(g, mapOf(1 to "A", 3 to "B"))
    val w = JukeboxWalk(g, index(g), p, 2, Random(0), startTrack = "A")
    w.go("S") // the old station's song is entered before the planned one starts
    assertEquals(null, w.current)
    w.go("A")
    assertEquals(1 to "A", w.slot to w.current)
    assertEquals(p.trackAt(2), w.target().first) // slot 2's bridge, not slot 3's pin
  }

  @Test fun foreverDoesNotUseUpCompletions() { // I3
    val g = three()
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.go("A", jumps = short)
    w.forever = true
    repeat(3) { assertEquals("end", w.play().first.kind) }
    w.forever = false
    assertEquals(0, w.done)
    assertEquals("end", w.play().first.kind) // pass 1 of 2
    assertEquals("cut", w.play().first.kind)
  }

  @Test fun versionSwitchKeepsSlotAndCompletions() { // I6: the Versions sheet mid-song
    val g = graph(track("A"), track("A2", group = "A"), track("X"), track("B")).also { tracks = it.tracks }
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.go("A")
    w.play() // one completion
    w.go("A2", 10)
    assertEquals(Triple(1, "A2", 1), Triple(w.slot, w.current, w.done))
    assertEquals("X", w.target().first)
  }

  @Test fun replanStaysInsideThePool() { // I8: a song the phone doesn't have is never planned
    val g = graph(*"AXYB".mapIndexed { k, c -> track("$c", bpm = 120.0 + k) }.toTypedArray()).also { tracks = it.tracks }
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.pool = setOf("A", "Y", "B")
    w.go("A")
    w.replan(mapOf(3 to "B"))
    assertEquals(listOf("A", "Y", "B"), ids(w.plan!!))
  }

  @Test fun replanOffThreadIsDroppedWhenTheSlotMoved() { // I5: plan elsewhere, apply only if still current
    val g = graph(*"AXYZB".mapIndexed { k, c -> track("$c", bpm = 120.0 + k) }.toTypedArray()).also { tracks = it.tracks }
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.go("A")
    val job = w.replanJob(mapOf(4 to "B"))!!
    val fresh = JukeboxWalk.planFor(g, index(g), job)
    val m = w.skip(5, false)
    w.go(m.to, m.toBar) // the slot moved while planning
    assertEquals(false, w.applyPlan(job, fresh))
    val job2 = w.replanJob(mapOf(4 to "B"))!!
    assertEquals(true, w.applyPlan(job2, JukeboxWalk.planFor(g, index(g), job2)))
    assertEquals("B", w.plan!!.trackAt(4))
  }

  @Test fun validateRefusesWithoutPlanning() { // I5: the Start pre-check is cheap
    val g = three()
    JukeboxPlanner(g, index(g)).validate(mapOf(1 to "A", 3 to "B"))
    assertThrows(IllegalArgumentException::class.java) { JukeboxPlanner(g, index(g)).validate(mapOf(1 to "A", 2 to "B")) }
  }

  @Test fun completionsChangeMidRide() { // I4: Re-plan with a new setting keeps the song
    val g = three()
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")), completions = 2)
    w.go("A")
    w.completions = 3
    repeat(2) { assertEquals("end", w.play().first.kind) }
    assertEquals("cut", w.play().first.kind)
  }

  // ── reroll, include, one more pass (2026-12-15) ─────────────────────────

  private fun planAsks(g: PortalGraph, pins: Map<Int, String>, asks: JukeboxAsks, current: Triple<Int, String, Int>? = null) =
    JukeboxPlanner(g, index(g)).plan(pins, 2, current, asks = asks)

  @Test fun rerollKeepsTheOldSongOutOfThatSlot() {
    val g = graph(track("A", listOf(edge(50, "X", 8, 0.8))), track("X"), track("Y"), track("B"))
    assertEquals("X", ids(plan(g, mapOf(1 to "A", 3 to "B")))[1])
    val p = planAsks(g, mapOf(1 to "A", 3 to "B"), JukeboxAsks(avoid = mapOf(2 to setOf("X"))))
    assertEquals(listOf("A", "Y", "B"), ids(p))
  }

  @Test fun anIncludedSongLandsInsideItsRange() {
    val g = graph(track("A"), track("P"), track("Q"), track("R"), track("S"), track("B"))
    val p = planAsks(g, mapOf(1 to "A", 6 to "B"), JukeboxAsks(includes = listOf(JukeboxAsks.Include("S", 2, 3))))
    val at = p.slots.single { it.track == "S" }
    assertTrue(at.slot in 2..3)
    assertTrue(at.included)
    assertTrue(p.slots.filter { it.track != "S" }.none { it.included })
  }

  @Test fun anIncludeStretchesThePlanToReachIt() {
    val g = graph(track("A"), track("P"), track("Q"), track("R"), track("S"))
    val p = planAsks(g, mapOf(1 to "A"), JukeboxAsks(includes = listOf(JukeboxAsks.Include("S", 3, 4))))
    assertTrue(p.slots.single { it.track == "S" }.slot in 3..4)
  }

  @Test fun anIncludeWithNoRoomIsRefused() {
    val g = graph(track("A"), track("P"), track("S"), track("T"), track("B"))
    val two = JukeboxAsks(includes = listOf(JukeboxAsks.Include("S", 2, 2), JukeboxAsks.Include("T", 2, 2)))
    assertThrows(IllegalArgumentException::class.java) { planAsks(g, mapOf(1 to "A", 3 to "B"), two) }
    val onPin = JukeboxAsks(includes = listOf(JukeboxAsks.Include("S", 3, 3)))
    assertThrows(IllegalArgumentException::class.java) { planAsks(g, mapOf(1 to "A", 3 to "B"), onPin) }
  }

  @Test fun anIncludeThatIsAlsoPinnedIsRefused() {
    val g = graph(track("A"), track("P"), track("B"))
    val asks = JukeboxAsks(includes = listOf(JukeboxAsks.Include("B", 2, 4)))
    assertThrows(IllegalArgumentException::class.java) { planAsks(g, mapOf(1 to "A", 3 to "B"), asks) }
  }

  @Test fun replanDropsPlayedIncludesAndMovesLateOnes() {
    val g = graph(track("A"), track("P"), track("Q"), track("S"), track("T"), track("B")).also { tracks = it.tracks }
    val asks = JukeboxAsks(
      includes = listOf(JukeboxAsks.Include("A", 1, 3), JukeboxAsks.Include("S", 1, 1), JukeboxAsks.Include("T", 1, 5)),
      avoid = mapOf(1 to setOf("P"), 4 to setOf("Q")),
    )
    val w = walk(g, plan(g, mapOf(1 to "A", 6 to "B")))
    w.asks = asks
    w.go("A")
    val job = w.replanJob(mapOf(6 to "B"))!!
    // A is playing (dropped); S's range is over but it hasn't played: it comes next instead
    assertEquals(listOf(JukeboxAsks.Include("S", 2, 2), JukeboxAsks.Include("T", 2, 5)), job.asks.includes)
    assertEquals(mapOf(4 to setOf("Q")), job.asks.avoid)
  }

  @Test fun oneMorePassDelaysTheHandOff() {
    val g = three()
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.go("A")
    w.addPass()
    val kinds = ArrayList<String>()
    while (true) {
      val (m, _) = w.play()
      kinds.add(m.kind)
      if (m.kind != "end") break
    }
    assertEquals(listOf("end", "end", "cut"), kinds)
    assertEquals(3, w.passes)
  }

  @Test fun oneMorePassOnTheLastPassCancelsThePlannedExit() {
    val g = three(listOf(edge(50, "X", 8, 0.8)))
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.go("A")
    assertEquals("end", w.play().first.kind) // pass 1 of 2 done: now on the last pass
    assertNotNull(w.peek(10))
    w.addPass()
    assertNull(w.peek(10))
    assertEquals("end", w.play().first.kind)
  }

  @Test fun fromTheTopKeepsThePassesPlayed() {
    val g = three()
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.go("A")
    w.play() // one pass done
    w.addPass()
    w.dropPass()
    w.restartTop()
    assertEquals(1, w.done)
    assertEquals(2, w.passes)
    assertEquals(1 to "A", w.slot to w.current)
  }

  @Test fun extraPassesAreForThisSongOnly() {
    val g = three()
    val w = walk(g, plan(g, mapOf(1 to "A", 3 to "B")))
    w.go("A")
    w.addPass()
    val m = w.skip(5, false)
    w.go(m.to, m.toBar)
    assertEquals(2, w.passes)
  }

  @Test fun severalIncludesSharingARangeAllFit() { // owner, 2026-12-17: four songs in 1-8 made no plan
    val bridges = (1..8).map { track("P$it") }
    val inc = listOf("S", "T", "U", "V").map { track(it, bpm = 150.0, camelot = "3B") } // cuts score worse: placed late
    val g = graph(*(bridges + inc).toTypedArray())
    val asks = JukeboxAsks(includes = listOf("S", "T", "U", "V").map { JukeboxAsks.Include(it, 1, 8) })
    val p = JukeboxPlanner(g, index(g)).plan(emptyMap(), 2, asks = asks)
    for (id in listOf("S", "T", "U", "V")) assertTrue(id, p.slots.single { it.track == id }.slot in 1..8)
    // mid-ride, three slots left for three songs
    val mid = JukeboxPlanner(g, index(g)).plan(emptyMap(), 2, Triple(5, "P1", 0), asks = JukeboxAsks(
      includes = listOf("S", "T", "U").map { JukeboxAsks.Include(it, 6, 8) }))
    assertEquals(listOf("P1"), ids(mid).take(1))
    assertEquals(setOf("S", "T", "U"), ids(mid).drop(1).toSet())
  }

  // ── included songs in any order, and rerolled (owner, 2026-12-22) ───────

  private val five = listOf("S", "T", "U", "V", "W")
  private fun fiveIncluded() = graph(*((1..8).map { track("P$it") } + five.map { track(it) }).toTypedArray())
  private fun asksFor(seed: Int, avoid: Map<Int, Set<String>> = emptyMap()) =
    JukeboxAsks(five.map { JukeboxAsks.Include(it, 1, 10) }, avoid, seed)

  @Test fun anotherSeedPlaysTheIncludedSongsInAnotherOrder() {
    val g = fiveIncluded()
    val orders = (1..12).map { seed ->
      val p = planAsks(g, emptyMap(), asksFor(seed))
      assertEquals(ids(p), ids(planAsks(g, emptyMap(), asksFor(seed)))) // what the screen shows is what plays
      ids(p).filter { it in five }.also { assertEquals(five.toSet(), it.toSet()) }
    }
    assertTrue("${orders.toSet().size} orders", orders.toSet().size >= 8)
  }

  @Test fun aPortalStillBeatsACutWhateverTheSeed() {
    val g = graph(track("A", listOf(edge(50, "X", 8, 0.8))), track("X"), track("Y"), track("Z"), track("B"))
    for (seed in 1..40) assertEquals("X", ids(planAsks(g, mapOf(1 to "A"), JukeboxAsks(listOf(JukeboxAsks.Include("B", 3, 3)), seed = seed)))[1])
  }

  @Test fun rerollingAnIncludedSongMovesItWithinItsRange() {
    val g = fiveIncluded()
    val row = planAsks(g, emptyMap(), asksFor(3)).slots.first { it.included }
    val p = planAsks(g, emptyMap(), asksFor(3, mapOf(row.slot to setOf(row.track))))
    assertTrue(p.trackAt(row.slot) != row.track)
    assertTrue(p.slots.single { it.track == row.track }.slot in 1..10)
    assertEquals(5, p.slots.count { it.included })
  }

  @Test fun anIncludedSongWithNowhereElseToGoStays() {
    val g = graph(track("A"), track("P"), track("Q"), track("S"))
    val asks = JukeboxAsks(listOf(JukeboxAsks.Include("S", 2, 2)), mapOf(2 to setOf("S")))
    assertEquals("S", planAsks(g, mapOf(1 to "A"), asks).trackAt(2))
  }

  @Test fun lateIncludesAreNotForcedIntoTheOrderTheyWereAdded() {
    val asks = JukeboxAsks(listOf("S", "T", "U").map { JukeboxAsks.Include(it, 1, 4) }, seed = 7)
    val a = asks.after(4, emptySet())
    assertEquals(listOf("S", "T", "U").map { JukeboxAsks.Include(it, 5, 7) }, a.includes)
    assertEquals(7, a.seed)
  }

  @Test fun midRideIncludesThatNoLongerFitMoveLater() { // at slot 5, four songs left for 6-8
    val asks = JukeboxAsks(includes = listOf("S", "T", "U", "V").map { JukeboxAsks.Include(it, 1, 8) })
    val got = asks.after(5, setOf("P1"), pins = setOf(7))
    assertEquals(listOf(6, 6, 6, 6), got.includes.map { it.from })
    // open slots from 6: 6, 8, 9, 10 (7 is pinned), so the last one may now land in 10
    assertEquals(10, got.includes.maxOf { it.to })
    assertTrue(got.includes.count { it.to == 8 } >= 2)
  }
}
