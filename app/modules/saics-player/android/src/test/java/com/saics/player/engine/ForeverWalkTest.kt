package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The walk follows forever_path's rules (engine/tests/test_jumps.py checks the Python side). */
class ForeverWalkTest {
  // 80 bars of 2 s: intro A(0-8) B1(8-24) C1(24-40) B2(40-56) C2(56-72) outro D(72-80).
  private val barT = DoubleArray(81) { it * 2.0 }
  private val sections = listOf(
    Bundle.Section(0, 8, 0), Bundle.Section(8, 24, 1), Bundle.Section(24, 40, 2),
    Bundle.Section(40, 56, 1), Bundle.Section(56, 72, 2), Bundle.Section(72, 80, 3),
  )
  private val jumps = listOf(
    Bundle.Jump(44, 12, 0.92, "repeat", "B2:5 → B1:5"),
    Bundle.Jump(14, 46, 0.90, "repeat", "B1:7 → B2:7"),
    Bundle.Jump(60, 28, 0.88, "repeat", "C2:5 → C1:5"),
    Bundle.Jump(30, 62, 0.86, "repeat", "C1:7 → C2:7"),
  )

  private data class Taken(val atS: Double, val from: Int, val to: Int, val why: String)

  /** Plays the walk for [seconds]; returns the jumps taken and whether the end was reached. */
  private fun walk(w: ForeverWalk, seconds: Double): Pair<List<Taken>, Boolean> {
    val taken = mutableListOf<Taken>()
    var t = 0.0
    var bar = -1
    while (t < seconds) {
      val next = bar + 1
      when (val s = w.step(next)) {
        is ForeverWalk.Step.Play -> {
          if (s.jump != null) taken.add(Taken(t, next, s.bar, s.why))
          bar = s.bar
          t += barT[bar + 1] - barT[bar]
        }
        ForeverWalk.Step.End -> return taken to true
      }
    }
    return taken to false
  }

  private fun forever(seed: Long, loopable: Boolean = true) =
    ForeverWalk(barT, sections, jumps, outroBar = 72, loopable = loopable, seed = seed)

  @Test fun theLastBackwardJumpBeforeTheOutroIsTheLastChance() {
    assertEquals(60, forever(1).lastBack)
  }

  @Test fun noJumpIsTakenTwiceInOneVisit() {
    repeat(20) { seed ->
      val (taken, _) = walk(forever(seed.toLong()), 3600.0)
      val pairs = taken.map { it.from to it.to }
      assertEquals("seed $seed: $pairs", pairs.size, pairs.toSet().size)
    }
  }

  @Test fun aNewVisitOrARestartGivesTheJumpsBack() {
    val w = forever(3)
    val (first, ended) = walk(w, 3600.0)
    assertTrue(first.isNotEmpty() && ended)
    w.repeatOne()
    val (again, _) = walk(w, 3600.0)
    assertTrue("from the top, the jumps are there again", again.isNotEmpty())
    val v = forever(4)
    walk(v, 3600.0)
    v.newVisit()
    assertTrue("back in the song, the jumps are there again", walk(v, 3600.0).first.isNotEmpty())
  }

  @Test fun theEndingIsAvoidedOnceThenArrives() {
    repeat(10) { seed ->
      val (taken, ended) = walk(forever(seed.toLong()), 3600.0)
      val avoid = taken.filter { it.why == "avoid the ending" }
      assertTrue("seed $seed: avoided at least once", avoid.isNotEmpty())
      assertTrue("seed $seed: each loop used at most once a visit", avoid.groupBy { it.from to it.to }.values.all { it.size <= ForeverWalk.AVOID_MAX_USES })
      assertTrue("seed $seed: the ending arrives once the loops are used up", ended)
    }
  }

  @Test fun pacedJumpsLandClearOfTheLastChance() {
    repeat(20) { seed ->
      val (taken, _) = walk(forever(seed.toLong()), 3600.0)
      for (j in taken.filter { it.why == "pacing" }) {
        assertTrue("seed $seed: landed at bar ${j.to}", barT[60] - barT[j.to] >= ForeverWalk.PACE.first)
      }
    }
  }

  @Test fun pacingWaitsBeforeTheFirstJump() {
    repeat(20) { seed ->
      val (taken, _) = walk(forever(seed.toLong()), 3600.0)
      taken.firstOrNull { it.why == "pacing" }?.let { assertTrue("seed $seed: first at ${it.atS} s", it.atS >= ForeverWalk.PACE.first) }
    }
  }

  // Owner, 2026-12-22: usually only one jump a song was heard; aim for at least 4 or 5.
  @Test fun aSongWithJumpsToSpareHasFourOrMoreBeforeItEnds() {
    val three = DoubleArray(81) { it * 3.0 } // a four-minute song
    val secs = List(10) { Bundle.Section(it * 8, it * 8 + 8, it % 2) }
    val js = listOf(20 to 4, 28 to 12, 36 to 20, 52 to 36, 60 to 44, 72 to 56).map { (a, b) -> Bundle.Jump(a, b, 0.9, "repeat", "$a → $b") }
    val heard = List(20) { seed ->
      val w = ForeverWalk(three, secs, js, null, true, seed.toLong()).also { it.forever = true }
      var bar = -1
      var n = 0
      for (i in 0 until 600) {
        val s = w.step(bar + 1) as? ForeverWalk.Step.Play ?: break
        if (s.jump != null) n++
        bar = s.bar
      }
      n
    }.sorted()
    assertTrue("heard $heard", heard[10] >= 4 && heard[0] >= 3)
  }

  @Test fun notLoopableSongsGoStraightToTheEnding() {
    val w = forever(1, loopable = false)
    assertNull(w.lastBack)
    val (taken, ended) = walk(w, 3600.0)
    assertTrue(ended)
    assertTrue(taken.none { it.why == "avoid the ending" })
  }

  // Owner, 2026-12-20 (engine/tests/test_forever_runs.py checks the same on the Python side).
  private val bars = DoubleArray(65) { it * 4.0 }
  private val secs8 = listOf(0, 1, 0, 1, 2, 0, 1, 3).mapIndexed { k, g -> Bundle.Section(k * 8, k * 8 + 8, g) }
  private fun inForever(seed: Int, vararg j: Bundle.Jump) =
    ForeverWalk(bars, secs8, j.toList(), 56, true, seed.toLong()).also { it.forever = true }

  /** When each jump was taken, per run through the song. */
  private fun runs(w: ForeverWalk, count: Int, seconds: Double = 20000.0): List<List<Double>> {
    val out = mutableListOf(mutableListOf<Double>())
    var t = 0.0
    var bar = 0
    while (out.size <= count && t < seconds) {
      when (val s = w.step(bar)) {
        ForeverWalk.Step.End -> { w.repeatOne(); out.add(mutableListOf()); bar = 0 }
        is ForeverWalk.Step.Play -> {
          if (s.jump != null) out.last().add(t)
          t += bars[s.bar + 1] - bars[s.bar]
          bar = s.bar + 1
        }
      }
    }
    return out
  }

  @Test fun inForeverTheJumpsComeBackWhenTheyRunOut() {
    repeat(10) { seed ->
      val got = runs(inForever(seed, Bundle.Jump(52, 20, 0.9, "repeat", "long")), 1, RunRules.END_AFTER_S)
      assertEquals("one good jump: the song loops on", 1, got.size)
      assertTrue(got[0].size > 2)
    }
    assertEquals("a short loop isn't circled", listOf(1, 1, 1, 1),
      runs(inForever(0, Bundle.Jump(52, 46, 0.9, "repeat", "short")), 4).take(4).map { it.size })
  }

  @Test fun aLoopingSongEndsNowAndThen() {
    val lasted = (0 until 40).map { seed ->
      val got = runs(inForever(seed, Bundle.Jump(52, 20, 0.9, "repeat", "long")), 3)
      assertEquals("it ended, and again", 4, got.size)
      assertTrue(got.take(3).all { it.size > 1 })
      got[0].last()
    }
    assertTrue(lasted.min() > RunRules.END_AFTER_S - 300 && lasted.sorted()[20] in 600.0..1500.0)
  }

  @Test fun aSongMarkedNotLoopableReachesItsEndInForeverToo() {
    repeat(10) { seed ->
      val w = ForeverWalk(bars, secs8, listOf(Bundle.Jump(52, 20, 0.9, "repeat", "back")), 56, false, seed.toLong()).also { it.forever = true }
      val got = runs(w, 3)
      assertTrue("seed $seed: $got", got.size == 4 && got.all { it.size <= 1 })
    }
  }

  @Test fun theFirstThreeRunsHaveAJumpAndLaterOnesMayNot() {
    var without = 0
    repeat(30) { seed ->
      val got = runs(inForever(seed, Bundle.Jump(10, 34, 0.8, "repeat", "on")), 8)
      assertTrue("seed $seed: $got", got.take(3).all { it.isNotEmpty() })
      without += got.subList(3, 8).count { it.isEmpty() }
      assertTrue("a poor jump is never forced", runs(inForever(seed, Bundle.Jump(16, 40, 0.5, "repeat", "poor")), 3).all { it.isEmpty() })
    }
    assertTrue(without > 0)
  }

  @Test fun bundleBarTimesRunTheLastBarToTheEndOfTheAudio() {
    val b = Bundle(doubleArrayOf(0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5), intArrayOf(0, 4, 8),
      emptyList(), emptyList(), null, true, 0.0)
    assertEquals(listOf(0.5, 2.5, 5.2), b.barTimes(5.2).toList())
  }

  @Test fun olderSchemaBundlesAreIgnored() {
    assertNull(Bundle.parse("""{"schema": "saics.analysis/8", "beats": [], "downbeats": []}"""))
  }
}
