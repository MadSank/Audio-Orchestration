package com.saics.player.engine

import kotlin.math.exp
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

/**
 * Is somebody singing? The port of engine/saics/singing.py (and the website's singing.ts; keep the three
 * in step): a small network over the picture the beat model already uses ([Lite.logMel]), so that
 * [Portals] don't leave or land in the middle of a sung line.
 */
object Singing {
  private const val HOP = 10 // mel frames (50 a second) per answer: one each 0.2 s
  private const val CHUNK = 1000 // mel frames answered for at a time
  private const val BORDER = 100 // frames heard on either side: more than the network can look, so no seams
  private const val SPREAD = 1.5

  /** How likely singing is, 0 to 1, for each [HOP] frames. [run]: (t x 128 flattened, t) -> t / HOP logits. */
  fun singing(spect: FloatArray, run: (FloatArray, Int) -> FloatArray): DoubleArray {
    val d = Lite.N_MELS
    val n = spect.size / d / HOP * HOP
    val mean = DoubleArray(d)
    for (i in 0 until n) for (k in 0 until d) mean[k] += spect[i * d + k].toDouble() / n
    val out = DoubleArray(n / HOP)
    for (start in 0 until n step CHUNK) {
      val a = max(0, start - BORDER)
      val b = min(n, start + CHUNK + BORDER)
      val x = FloatArray((b - a) * d) { ((spect[a * d + it] - mean[it % d]) / SPREAD).toFloat() }
      val y = run(x, b - a)
      for (i in start / HOP until min(n, start + CHUNK) / HOP) out[i] = 1 / (1 + exp(-y[i - a / HOP].toDouble()))
    }
    return out
  }

  /** The mean of [p] over each beat (the last one: half a second). */
  fun perBeat(p: DoubleArray, beats: DoubleArray): DoubleArray {
    if (p.isEmpty()) return DoubleArray(beats.size)
    val step = HOP / 50.0
    return DoubleArray(beats.size) { i ->
      val end = if (i + 1 < beats.size) beats[i + 1] else beats[i] + 0.5
      val lo = floor(beats[i] / step + 0.5).toInt().coerceIn(0, p.size - 1)
      val hi = max(lo + 1, min(p.size, floor(end / step + 0.5).toInt()))
      var sum = 0.0
      for (k in lo until hi) sum += p[k]
      sum / (hi - lo)
    }
  }
}
