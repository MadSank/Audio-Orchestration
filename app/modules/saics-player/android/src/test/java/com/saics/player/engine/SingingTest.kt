package com.saics.player.engine

import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Test
import kotlin.math.exp
import kotlin.random.Random

/** The same checks as engine/tests/test_singing.py. */
class SingingTest {
  @Test fun eachAnswerBelongsToItsOwnFramesWhateverTheLength() {
    val rng = Random(1)
    for (n in listOf(7, 10, 995, 1000, 1010, 2357, 4000)) {
      val x = FloatArray(n * 128) { rng.nextFloat() }
      // a network that answers with the mean of its ten frames, first band
      val p = Singing.singing(x) { y, t -> FloatArray(t / 10) { i -> (0 until 10).map { y[(i * 10 + it) * 128] }.average().toFloat() } }
      val m = n / 10 * 10
      val mean = if (m == 0) 0.0 else (0 until m).map { x[it * 128].toDouble() }.average()
      val want = DoubleArray(m / 10) { i -> 1 / (1 + exp(-(0 until 10).map { (x[(i * 10 + it) * 128] - mean) / 1.5 }.average())) }
      assertArrayEquals("$n", want, p, 1e-5)
    }
  }

  @Test fun aBeatGetsTheMeanOfItsStretch() {
    val p = doubleArrayOf(0.0, 1.0, 1.0, 0.0, 0.5)
    assertArrayEquals(doubleArrayOf(0.0, 1.0, 0.25, 0.5), Singing.perBeat(p, doubleArrayOf(0.0, 0.2, 0.6, 5.0)), 1e-9)
    assertEquals(0.0, Singing.perBeat(DoubleArray(0), doubleArrayOf(1.0, 2.0)).sum(), 0.0)
  }
}
