package com.saics.player.engine

import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.floor
import kotlin.math.hypot
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * The record that comes apart into the song: a song's own shape and strands, from its own data.
 * One point a bar, matching bars (the real jumps) pulled together and the rest pushed apart, with the
 * song's spectrum as the threads round that line. Drawn by UnwoundScene; the maths is here so that it
 * can be tested without a phone. Everything runs on background threads, never on the audio thread.
 */
object Unwound {
  const val N = 3072 // moments along the song
  const val STRANDS = 72
  const val BANDS = STRANDS / 2
  private const val MATCH = 0.62 // a jump this good is a matching bar
  private const val PRETEND_BAR_S = 2.0

  fun interface Samples { fun at(frame: Int): Float }

  /** Bar starts in frames, from the song's first frame to its last. [shift]: bars added before the first downbeat. */
  class Grid(val starts: IntArray, val shift: Int) {
    val bars get() = starts.size - 1

    /** The place of [frame] in bars, 0 to [bars]. */
    fun at(frame: Int): Double {
      if (frame <= starts[0]) return 0.0
      if (frame >= starts[bars]) return bars.toDouble()
      var lo = 0
      var hi = bars
      while (hi - lo > 1) {
        val mid = (lo + hi) / 2
        if (starts[mid] <= frame) lo = mid else hi = mid
      }
      return lo + (frame - starts[lo]).toDouble() / max(1, starts[lo + 1] - starts[lo])
    }

    fun frame(bar: Double): Int {
      val x = bar.coerceIn(0.0, bars.toDouble())
      val i = min(bars - 1, x.toInt())
      return (starts[i] + (x - i) * (starts[i + 1] - starts[i])).toInt()
    }
  }

  /** [barFrames]: downbeats and the end of the song (Engine), or null for a song with no analysis. */
  fun grid(barFrames: IntArray?, frames: Int): Grid {
    val known = barFrames?.takeIf { it.size >= 5 }
    if (known == null) {
      val total = max(frames, 4)
      val n = max(4, Math.round(total / (PRETEND_BAR_S * ENGINE_RATE)).toInt())
      return Grid(IntArray(n + 1) { (it.toLong() * total / n).toInt() }, 0)
    }
    val bar = max(1, known[1] - known[0])
    val before = ArrayList<Int>()
    var f = known[0]
    while (f > 0) {
      f = if (f < bar * 1.25) 0 else f - bar
      before.add(0, f)
    }
    return Grid(before.toIntArray() + known, before.size)
  }

  /** The matching bars to pull together: each bar's two best jumps, as places in the grid. */
  fun mates(jumps: List<Bundle.Jump>, shift: Int, bars: Int): List<Pair<Int, Int>> =
    jumps.filter { it.score > MATCH }.groupBy { it.fromBar }.values
      .flatMap { l -> l.sortedByDescending { it.score }.take(2) }
      .map { (it.fromBar + shift).coerceIn(0, bars - 1) to (it.toBar + shift).coerceIn(0, bars - 1) }

  /** N points along the song (x, y, z, unused) and which way is up at each. */
  class Shape(val pos: FloatArray, val nrm: FloatArray)

  fun shape(bars: Int, mates: List<Pair<Int, Int>>): Shape {
    val m = bars
    val p = DoubleArray(m * 3)
    val v = DoubleArray(m * 3)
    val f = DoubleArray(m * 3)
    for (i in 0 until m) {
      val a = i.toDouble() / m * PI * 6
      val r = 1.5 + 0.5 * cos(a * 0.5)
      p[i * 3] = cos(a) * r
      p[i * 3 + 1] = sin(a * 0.71 + 0.6) * 1.1
      p[i * 3 + 2] = sin(a) * r
    }
    val twin = HashSet<Long>()
    for ((a, b) in mates) {
      twin.add(a.toLong() * m + b)
      twin.add(b.toLong() * m + a)
    }
    // a bit per pair is quicker to ask than a set, and a long song asks a hundred million times
    val twinBits = java.util.BitSet(m * m).also { s -> twin.forEach { s.set(it.toInt()) } }
    fun pull(i: Int, j: Int, want: Double, k: Double) {
      val dx = p[j * 3] - p[i * 3]
      val dy = p[j * 3 + 1] - p[i * 3 + 1]
      val dz = p[j * 3 + 2] - p[i * 3 + 2]
      val l = max(1e-4, sqrt(dx * dx + dy * dy + dz * dz))
      val s = (l - want) / l * k
      f[i * 3] += dx * s; f[i * 3 + 1] += dy * s; f[i * 3 + 2] += dz * s
      f[j * 3] -= dx * s; f[j * 3 + 1] -= dy * s; f[j * 3 + 2] -= dz * s
    }
    val rounds = if (m <= 260) 900 else max(240, 900 * 260 / m)
    for (round in 0 until rounds) {
      val heat = 1 - round.toDouble() / rounds
      f.fill(0.0)
      for ((a, b) in mates) if (a != b) pull(a, b, 0.95, 0.05)
      for (i in 0 until m) {
        if (i + 1 < m) pull(i, i + 1, 0.36, 0.34)
        if (i + 2 < m) pull(i, i + 2, 0.70, 0.16)
        if (i + 5 < m) pull(i, i + 5, 1.55, 0.035)
        val x = p[i * 3]
        val y = p[i * 3 + 1]
        val z = p[i * 3 + 2]
        for (j in i + 3 until m) {
          val dx = p[j * 3] - x
          val dy = p[j * 3 + 1] - y
          val dz = p[j * 3 + 2] - z
          val l2 = dx * dx + dy * dy + dz * dz + 0.02
          if (l2 >= 9) continue
          val s = (if (twinBits.get(i * m + j)) 0.002 else 0.016) / l2
          f[i * 3] -= dx * s; f[i * 3 + 1] -= dy * s; f[i * 3 + 2] -= dz * s
          f[j * 3] += dx * s; f[j * 3 + 1] += dy * s; f[j * 3 + 2] += dz * s
        }
        f[i * 3] -= x * 0.004; f[i * 3 + 1] -= y * 0.004; f[i * 3 + 2] -= z * 0.004
      }
      for (q in 0 until m * 3) {
        v[q] = (v[q] + f[q]) * 0.72
        p[q] += v[q].coerceIn(-0.12, 0.12) * (0.35 + 0.65 * heat)
      }
    }
    repeat(2) {
      val c = p.copyOf()
      for (i in 1 until m - 1) for (q in 0..2) p[i * 3 + q] = c[i * 3 + q] * 0.5 + (c[i * 3 - 3 + q] + c[i * 3 + 3 + q]) * 0.25
    }
    var far = 1e-6
    for (q in 0..2) {
      var mid = 0.0
      for (i in 0 until m) mid += p[i * 3 + q]
      mid /= m
      for (i in 0 until m) p[i * 3 + q] -= mid
    }
    for (i in 0 until m) far = max(far, sqrt(p[i * 3] * p[i * 3] + p[i * 3 + 1] * p[i * 3 + 1] + p[i * 3 + 2] * p[i * 3 + 2]))
    for (q in p.indices) p[q] *= 2.5 / far

    // a smooth line through the points, and which way is up all along it
    val pos = FloatArray(N * 4)
    val nrm = FloatArray(N * 4)
    for (n in 0 until N) {
      val x = n.toDouble() / (N - 1) * (m - 1)
      val i = floor(x).toInt()
      val t = x - i
      for (q in 0..2) {
        val a = p[(i - 1).coerceIn(0, m - 1) * 3 + q]
        val b = p[i.coerceIn(0, m - 1) * 3 + q]
        val c = p[(i + 1).coerceIn(0, m - 1) * 3 + q]
        val d = p[(i + 2).coerceIn(0, m - 1) * 3 + q]
        pos[n * 4 + q] = (0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t)).toFloat()
      }
    }
    val u = doubleArrayOf(0.0, 1.0, 0.0)
    val t = DoubleArray(3)
    for (n in 0 until N) {
      val a = max(0, n - 1) * 4
      val b = min(N - 1, n + 1) * 4
      for (q in 0..2) t[q] = (pos[b + q] - pos[a + q]).toDouble()
      val l = sqrt(t[0] * t[0] + t[1] * t[1] + t[2] * t[2]).let { if (it == 0.0) 1.0 else it }
      val d = (u[0] * t[0] + u[1] * t[1] + u[2] * t[2]) / l
      for (q in 0..2) u[q] -= t[q] / l * d
      val w = sqrt(u[0] * u[0] + u[1] * u[1] + u[2] * u[2])
      if (w < 1e-6) { // the line turned straight into "up": any way across it will do
        val k = if (Math.abs(t[0]) < 0.9 * l) 0 else 1
        for (q in 0..2) u[q] = (if (q == k) 1.0 else 0.0) - t[q] / l * (t[k] / l)
        val w2 = sqrt(u[0] * u[0] + u[1] * u[1] + u[2] * u[2])
        for (q in 0..2) u[q] /= w2
      } else {
        for (q in 0..2) u[q] /= w
      }
      for (q in 0..2) nrm[n * 4 + q] = u[q].toFloat()
    }
    return Shape(pos, nrm)
  }

  private const val F = 1024

  /** How loud each band is at the N moments: BANDS rows of N, 0 to 255 (a texture's own layout). */
  fun spectrum(grid: Grid, samples: Samples): ByteArray {
    val rev = IntArray(F) { i -> Integer.reverse(i) ushr 22 }
    val win = FloatArray(F) { (0.5 - 0.5 * cos(it.toDouble() / F * 2 * PI)).toFloat() }
    val cs = FloatArray(F / 2) { cos(2 * PI * it / F).toFloat() }
    val sn = FloatArray(F / 2) { (-sin(2 * PI * it / F)).toFloat() }
    val edge = IntArray(BANDS + 1) { b -> (Math.round(1 + 340.0.pow(b.toDouble() / BANDS)) + b * 0.4).toInt() }
    val re = FloatArray(F)
    val im = FloatArray(F)
    val out = FloatArray(N * BANDS)
    for (n in 0 until N) {
      val at = grid.frame(n.toDouble() / N * grid.bars)
      for (i in 0 until F) {
        re[rev[i]] = samples.at(at + i) * win[i]
        im[i] = 0f
      }
      var size = 2
      while (size <= F) {
        val h = size / 2
        val step = F / size
        var i = 0
        while (i < F) {
          for (j in 0 until h) {
            val a = i + j
            val b = a + h
            val c = cs[j * step]
            val s = sn[j * step]
            val x = re[b] * c - im[b] * s
            val y = re[b] * s + im[b] * c
            re[b] = re[a] - x
            im[b] = im[a] - y
            re[a] += x
            im[a] += y
          }
          i += size
        }
        size *= 2
      }
      for (b in 0 until BANDS) {
        var top = 0f
        for (q in edge[b] until max(edge[b] + 1, edge[b + 1])) top = max(top, hypot(re[q], im[q]))
        out[b * N + n] = ln(1 + top * 3)
      }
    }
    val bytes = ByteArray(N * BANDS)
    val row = FloatArray(N)
    for (b in 0 until BANDS) {
      val o = b * N
      var top = 1e-6f
      for (n in 0 until N) top = max(top, out[o + n])
      if (top < 0.01f) continue // nothing in this band: a still strand
      var hold = 0f
      for (n in 0 until N) {
        hold = max((out[o + n] / top).pow(1.8f), hold * 0.72f)
        out[o + n] = hold
      }
      repeat(3) { // smooth along the song, so a strand swells and falls instead of bristling
        System.arraycopy(out, o, row, 0, N)
        for (n in 0 until N) {
          var sum = 0f
          for (q in -11..11) sum += row[(n + q).coerceIn(0, N - 1)]
          out[o + n] = sum / 23
        }
      }
      top = 1e-6f
      for (n in 0 until N) top = max(top, out[o + n])
      for (n in 0 until N) bytes[o + n] = (out[o + n] / top * 255).toInt().toByte()
    }
    return bytes
  }

  /** The strands of a record with no song on it yet. */
  fun idle(): ByteArray = ByteArray(N * BANDS) { k ->
    val b = k / N
    val x = (k % N).toDouble() / N
    ((0.5 + 0.5 * sin(x * (9 + b * 1.7) + b * 2.1)) * (0.5 + 0.5 * sin(x * 31 + b)) * 200).toInt().toByte()
  }
}

/** The beat, 0 to 1, from how loud the low notes are: a hit moves it, a held note doesn't. */
class Pulse {
  private var top = 0.02
  private var usual = 0.0
  private var beat = 0.0

  fun next(level: Double, dt: Double): Double {
    top = max(max(top * 0.12.pow(dt / 20), level), 0.02)
    usual += (level - usual) * (1 - Math.exp(-dt * 1.5))
    val hit = ((level - usual * 0.62) / top * 1.25).coerceIn(0.0, 1.0)
    beat = max(beat * 0.86.pow(dt * 60), hit)
    return beat
  }
}
