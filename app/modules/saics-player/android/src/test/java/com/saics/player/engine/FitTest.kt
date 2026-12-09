package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

/** The website's core/fit.test.ts cases (End on time's planner, Round 4). */
class FitTest {
  // 32 bars of 2 s from 1 s (a 1 s pickup), audio ends at 66 s: the song is 66 s long.
  private val barT = DoubleArray(33) { 1.0 + 2 * it }.also { it[32] = 66.0 }
  private fun j(from: Int, to: Int, score: Double = 0.8) = Bundle.Jump(from, to, score, "repeat", "$from>$to")
  // Bar 24 sounds like bar 8 (16 bars, 32 s, apart), both ways.
  private val jumps = listOf(j(24, 8), j(8, 24))
  private fun total(p: Fit.Plan) = p.segments.sumOf { it.second - it.first }

  @Test fun straightWhenTheTargetIsItsOwnLength() {
    val p = Fit.plan(barT, jumps, 66.0)!!
    assertEquals(listOf(0.0 to 66.0), p.segments)
    assertEquals(0, p.jumps.size)
    assertEquals(66.0, p.seconds, 1e-9)
  }

  @Test fun lengthensWithABackJumpAndEndsAtTheRealEnding() {
    val p = Fit.plan(barT, jumps, 98.0)!!
    assertEquals(listOf("24>8"), p.jumps.map { it.label })
    assertEquals(listOf(0.0 to barT[24], barT[8] to 66.0), p.segments)
    assertEquals(98.0, total(p), 1e-6)
  }

  @Test fun repeatsAJumpToGoLongerStill() {
    assertEquals(listOf("24>8", "24>8"), Fit.plan(barT, jumps, 130.0)!!.jumps.map { it.label })
  }

  @Test fun shortensWithAForwardJump() {
    assertEquals(listOf("8>24"), Fit.plan(barT, jumps, 34.0)!!.jumps.map { it.label })
  }

  @Test fun asCloseAsTheBarsAllowAndSaysSo() {
    val p = Fit.plan(barT, jumps, 99.0)!!
    assertEquals(98.0, p.seconds, 1e-6)
    assertEquals(-1.0, p.off, 1e-6)
  }

  @Test fun nullWhenNothingComesClose() {
    assertNull(Fit.plan(barT, jumps, 50.0))
    assertNull(Fit.plan(barT, emptyList(), 98.0))
  }

  @Test fun ignoresWeakJumpsAndStutters() {
    assertNull(Fit.plan(barT, listOf(j(24, 8, 0.3)), 98.0))
    assertEquals(70.0, Fit.plan(barT, listOf(j(10, 8)), 70.0)!!.seconds, 1e-6) // once is fine
    assertNull(Fit.plan(barT, listOf(j(10, 8)), 74.0)) // twice back to back is a stutter
  }

  @Test fun plansFromABarInTheMiddle() {
    // From bar 20 (41 s in): straight to the end is 25 s; 57 s needs one trip back through 24>8.
    val p = Fit.plan(barT, jumps, 57.0, startBar = 20)!!
    assertEquals(listOf(barT[20] to barT[24], barT[8] to 66.0), p.segments)
  }

  @Test fun endPlanWidensTheSlackWhenItMustButStaysOnTheMusic() {
    // 3 % of 57 s is 1.7 s; from bar 20 a 60 s target is 3 s off: only the 6 % pass (3.6 s) finds it.
    assertEquals(57.0, Fit.endPlan(barT, jumps, 60.0, 20)!!.seconds, 1e-6)
    assertNull(Fit.endPlan(barT, jumps, 70.0, 20))
  }

  @Test fun followerTakesThePlansJumpsInOrderThenEnds() {
    val plan = Fit.plan(barT, listOf(j(24, 8)), 89.0, startBar = 20)!! // 8 s to bar 24, back to 8, then 49 s, twice
    assertEquals(2, plan.jumps.size)
    val e = Fit.Follower(plan, 32)
    assertEquals(listOf("play", "play", "play"), listOf(21, 22, 23).map { e.step(it).kind })
    val first = e.step(24)
    assertEquals("jump", first.kind)
    assertEquals(8, first.jump?.toBar)
    for (b in 9 until 24) assertEquals("play", e.step(b).kind)
    assertEquals("jump", e.step(24).kind)
    for (b in 9 until 32) assertEquals("play", e.step(b).kind)
    assertEquals("end", e.step(32).kind)
  }

  @Test fun followerIsLostWhenTheSongMovedElsewhere() {
    val e = Fit.Follower(Fit.plan(barT, listOf(j(24, 8)), 57.0, startBar = 20)!!, 32)
    assertEquals("play", e.step(21).kind)
    assertEquals("lost", e.step(5).kind) // a seek or Previous moved the song
  }
}
