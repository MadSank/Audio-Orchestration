package com.saics.player.engine

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.sin
import kotlin.math.sqrt
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class UnwoundTest {
  private val sec = ENGINE_RATE

  // ── the song's bars ─────────────────────────────────────────────────────────
  @Test fun theBarsBeforeTheFirstDownbeatAreCountedToo() {
    val g = Unwound.grid(intArrayOf(5 * sec, 7 * sec, 9 * sec, 11 * sec, 13 * sec), 13 * sec)
    assertEquals(3, g.shift) // 5 s before it: two whole bars and a short one
    assertEquals(0, g.starts[0])
    assertEquals(7, g.bars)
    assertEquals(3.0, g.at(5 * sec), 1e-9)
    assertEquals(4.5, g.at(8 * sec), 1e-9)
  }

  @Test fun aSongWithNoAnalysisCountsTwoSecondBars() {
    val g = Unwound.grid(null, 60 * sec)
    assertEquals(30, g.bars)
    assertEquals(0, g.shift)
    assertEquals(10.0, g.at(20 * sec), 1e-6)
  }

  @Test fun placesAndFramesAgreeAndStayInTheSong() {
    val g = Unwound.grid(intArrayOf(0, 2 * sec, 5 * sec, 6 * sec, 9 * sec, 10 * sec), 10 * sec)
    for (f in listOf(0, sec, 3 * sec, 8 * sec)) assertTrue(abs(g.frame(g.at(f)) - f) <= 1)
    assertEquals(0.0, g.at(-5), 0.0)
    assertEquals(5.0, g.at(99 * sec), 0.0)
  }

  @Test fun aVeryShortSongStillHasEnoughBarsToDraw() {
    assertTrue(Unwound.grid(intArrayOf(0, sec), sec).bars >= 4)
    assertTrue(Unwound.grid(null, 1000).bars >= 4)
    assertTrue(Unwound.grid(null, 0).bars >= 4)
  }

  // ── the shape ───────────────────────────────────────────────────────────────
  private fun dist(s: Unwound.Shape, a: Int, b: Int): Double {
    var d = 0.0
    for (q in 0..2) d += (s.pos[a * 4 + q] - s.pos[b * 4 + q]).toDouble().let { it * it }
    return sqrt(d)
  }

  private fun moment(bar: Int, bars: Int) = (bar.toDouble() / (bars - 1) * (Unwound.N - 1)).toInt()

  @Test fun matchingBarsComeTogether() {
    val again = (0 until 8).flatMap { listOf(8 + it to 34 + it, 34 + it to 8 + it) } // a chorus that comes back
    val a = moment(12, 48)
    val b = moment(38, 48)
    val apart = dist(Unwound.shape(48, emptyList()), a, b)
    val close = dist(Unwound.shape(48, again), a, b)
    assertTrue("$close should be well under $apart", close < apart * 0.75)
  }

  @Test fun theShapeFillsItsSpaceAndUpIsAcrossTheLine() {
    val s = Unwound.shape(32, listOf(4 to 20, 20 to 4))
    var far = 0.0
    for (n in 1 until Unwound.N - 1) {
      var r = 0.0
      var along = 0.0
      var up = 0.0
      for (q in 0..2) {
        val p = s.pos[n * 4 + q].toDouble()
        assertTrue(p.isFinite())
        r += p * p
        val t = (s.pos[(n + 1) * 4 + q] - s.pos[(n - 1) * 4 + q]).toDouble()
        along += t * s.nrm[n * 4 + q]
        up += s.nrm[n * 4 + q].toDouble() * s.nrm[n * 4 + q]
      }
      far = maxOf(far, sqrt(r))
      assertEquals(1.0, up, 1e-3)
      assertEquals(0.0, along, 1e-3)
    }
    assertEquals(2.5, far, 0.12)
  }

  @Test fun jumpsBecomeTheBestTwoMatchesOfEachBar() {
    fun j(a: Int, b: Int, s: Double) = Bundle.Jump(a, b, s, "loop", "")
    val m = Unwound.mates(listOf(j(4, 9, 0.9), j(4, 12, 0.7), j(4, 15, 0.8), j(6, 1, 0.3), j(10, 2, 0.9), j(20, 3, 0.95)), 2, 20)
    assertEquals(setOf(6 to 11, 6 to 17, 12 to 4, 19 to 5), m.toSet()) // moved on by 2; kept inside the song
  }

  // ── the strands ─────────────────────────────────────────────────────────────
  @Test fun eachStrandSwellsWhereItsNotesAre() {
    val frames = 40 * sec
    val g = Unwound.grid(null, frames)
    val s = Unwound.spectrum(g) { f ->
      if (f !in 0 until frames) 0f else (0.5 * sin(2 * PI * (if (f < frames / 2) 90.0 else 6000.0) * f / sec)).toFloat()
    }
    assertEquals(Unwound.N * Unwound.BANDS, s.size)
    fun level(band: Int, n: Int) = s[band * Unwound.N + n].toInt() and 255
    val early = Unwound.N / 4
    val late = Unwound.N * 3 / 4
    val low = (0 until Unwound.BANDS).maxByOrNull { level(it, early) - level(it, late) }!!
    val high = (0 until Unwound.BANDS).maxByOrNull { level(it, late) - level(it, early) }!!
    assertTrue("$low below $high", low < high)
    assertTrue(level(low, early) > 200 && level(high, late) > 200)
  }

  @Test fun silenceIsFlatNotNoise() {
    assertTrue(Unwound.spectrum(Unwound.grid(null, 20 * sec)) { 0f }.all { it.toInt() == 0 })
  }

  // ── the camera and the motion ───────────────────────────────────────────────
  private val shape = Unwound.shape(32, listOf(4 to 20, 20 to 4))
  private fun rig() = UnwoundRig().also { it.shapes[0] = shape }
  private fun UnwoundRig.run(seconds: Double, set: UnwoundRig.() -> Unit = {}) {
    set()
    repeat((seconds * 60).toInt()) { step(1 / 60.0) }
  }

  @Test fun playUnwindsItAndPauseWindsItUp() {
    val r = rig()
    r.run(0.5) { playing = false }
    assertEquals(0.0, r.open, 0.0)
    r.run(3.0) { playing = true }
    assertEquals(1.0, r.open, 0.0)
    r.run(2.5) { playing = false }
    assertEquals(0.0, r.open, 0.0)
  }

  // ── the switches (Forever, Vinyl, speed, lyrics) show in the strands ────────
  @Test fun aSwitchComesInAndGoesOut() {
    val r = rig()
    r.run(1.0) { playing = true }
    r.run(0.5) { wants[UnwoundRig.VINYL] = true }
    assertTrue(r.lit[UnwoundRig.VINYL] in 0.1..0.9)
    assertEquals(0.0, r.lit[UnwoundRig.FOREVER], 0.0)
    r.run(2.0)
    assertEquals(1.0, r.lit[UnwoundRig.VINYL], 0.0)
    r.run(2.5) { wants[UnwoundRig.VINYL] = false }
    assertEquals(0.0, r.lit[UnwoundRig.VINYL], 0.0)
  }

  @Test fun aScreenThatOpensShowsTheSwitchesAsTheyAre() {
    val r = rig()
    r.wants[UnwoundRig.FOREVER] = true
    r.step(1 / 60.0)
    assertEquals(1.0, r.lit[UnwoundRig.FOREVER], 0.0)
    r.wants[UnwoundRig.FOREVER] = false
    r.cut()
    r.step(1 / 60.0)
    assertEquals(0.0, r.lit[UnwoundRig.FOREVER], 0.0)
  }

  @Test fun aSwitchOnAPausedRecordKeepsItMovingUntilItHasArrived() {
    val r = rig()
    r.run(1.0)
    assertTrue(r.still)
    r.run(0.1) { wants[UnwoundRig.VINYL] = true }
    assertFalse(r.still)
    r.run(2.5)
    assertTrue(r.still)
  }

  @Test fun withAnimationsOffASwitchIsThereAtOnce() {
    val r = rig()
    r.run(0.1) { calm = true }
    r.run(0.05) { wants[UnwoundRig.SLOW] = true }
    assertEquals(1.0, r.lit[UnwoundRig.SLOW], 0.0)
  }

  @Test fun outsideThePlayerItStaysARecord() {
    val r = rig()
    r.run(3.0) { playing = true; mode = UnwoundRig.DIAL }
    assertEquals(0.0, r.open, 0.0)
  }

  @Test fun withAnimationsOffNothingMovesOnItsOwn() {
    val r = rig()
    r.calm = true
    r.run(0.05) { playing = true }
    assertEquals(1.0, r.open, 0.0)
    assertEquals(0.0, r.time, 0.0)
  }

  @Test fun aJumpCarriesTheLightAcrossToTheOtherBar() {
    val r = rig()
    r.run(3.0) { playing = true; head = 0.6 }
    val from = r.at(0.6)
    val to = r.at(0.1)
    r.jumped(0.6, 0.1)
    r.head = 0.1
    r.step(1 / 60.0)
    assertTrue(near(r.light, from) < 0.4) // it leaves from where it was
    assertTrue(r.flash > 0.9)
    r.run(1.5)
    assertTrue(near(r.light, to) < 1e-6)
    assertTrue(r.bridge == null)
  }

  private fun near(a: DoubleArray, b: DoubleArray) = sqrt((0..2).sumOf { (a[it] - b[it]) * (a[it] - b[it]) })

  @Test fun theDialSitsExactlyWhereTheScreenAsks() {
    val r = rig()
    r.mode = UnwoundRig.DIAL
    r.width = 390.0
    r.height = 844.0
    r.dialX = -120.0
    r.dialY = 430.0
    r.dialR = 300.0
    r.run(4.0)
    fun px(x: Double, z: Double): Pair<Double, Double> {
      val m = r.view
      val cx = m[0] * x + m[8] * z + m[12]
      val cy = m[1] * x + m[9] * z + m[13]
      val w = m[3] * x + m[11] * z + m[15]
      return Pair((cx / w + 1) / 2 * 390, (1 - cy / w) / 2 * 844)
    }
    val (x0, y0) = px(0.0, 0.0)
    assertEquals(-120.0, x0, 0.5)
    assertEquals(430.0, y0, 0.5)
    val (x1, y1) = px(UnwoundRig.RIM, 0.0)
    assertEquals(180.0, x1, 1.0)
    assertEquals(430.0, y1, 1.0)
  }

  private fun UnwoundRig.onScreen(p: DoubleArray): Pair<Double, Double> {
    fun row(r: Int) = view[r] * p[0] + view[4 + r] * p[1] + view[8 + r] * p[2] + view[12 + r]
    return Pair(row(0) / row(3), row(1) / row(3))
  }

  @Test fun onATallScreenTheWholeSongFitsAboveItsTitle() {
    val r = rig()
    r.width = 390.0; r.height = 844.0; r.rise = 0.3; r.head = 0.3; r.rate = 1.0
    r.run(6.0) { playing = true; zoom = 2.0 }
    repeat(8) { // as it turns
      r.run(4.0)
      for (i in 0..200) {
        val (x, y) = r.onScreen(r.at(i / 200.0))
        assertTrue("$i: $x $y", x > -1 && x < 1 && y > -0.35 && y < 1)
      }
    }
  }

  @Test fun openedFromTheDialItSoonShowsThePlaceBeingPlayed() {
    for (start in listOf(0.0, 0.3, 0.7, 0.93)) {
      val r = rig()
      r.width = 390.0; r.height = 844.0; r.rise = 0.3; r.rate = 1.0
      r.dialX = -120.0; r.dialY = 430.0; r.dialR = 300.0; r.turned = 40.0
      r.head = start
      r.run(2.0) { mode = UnwoundRig.DIAL; playing = true }
      r.mode = UnwoundRig.PLAY
      repeat(6 * 60) { i ->
        r.head = start + i / (86.0 * 60)
        r.step(1 / 60.0)
        val (x, y) = r.onScreen(r.light)
        if (i > 200) assertTrue("from $start, ${i / 60.0} s: $x $y", Math.abs(x) < 0.85 && y > -0.35 && y < 0.95)
      }
    }
  }

  @Test fun onATallScreenThePlaceBeingPlayedStaysInView() {
    val r = rig()
    r.width = 390.0; r.height = 844.0; r.rise = 0.3; r.rate = 1.0
    r.run(5.0) { playing = true; zoom = 1.0 }
    var most = 0.0
    repeat(200 * 60) { i ->
      r.head = i / (200.0 * 60)
      r.step(1 / 60.0)
      val (x, y) = r.onScreen(r.light)
      most = maxOf(most, Math.abs(x))
      assertTrue("at ${i / 60} s: $x $y", Math.abs(x) < 0.8 && y > -0.35 && y < 0.9)
    }
  }

  @Test fun aDrumMovesItAndAHeldNoteDoesNot() {
    val hold = Pulse()
    var last = 0.0
    repeat(300) { last = hold.next(0.4, 1 / 60.0) }
    assertTrue("a steady level settles, was $last", last < 0.6)
    val drum = Pulse()
    var top = 0.0
    var low = 1.0
    for (i in 0 until 300) {
      val v = drum.next(if (i % 30 < 4) 0.5 else 0.02, 1 / 60.0)
      if (i > 120) { top = maxOf(top, v); low = minOf(low, v) }
    }
    assertTrue("$top", top > 0.7)
    assertTrue("$low", low < 0.15)
  }
}
