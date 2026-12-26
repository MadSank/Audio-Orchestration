package com.saics.player.engine

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

/**
 * How the unwinding record moves: winding and unwinding, the camera, a jump's light, a change of song.
 * Plain numbers in, uniforms out; UnwoundStage feeds it once a frame.
 */
class UnwoundRig {
  // ── what is so (set before each step) ───────────────────────────────────────
  var playing = false
  var mode = PLAY
  var idle = false // no song yet: the record turns slowly by itself
  var calm = false // the phone's animations are off
  var head = 0.0 // the place in the song, 0 to 1
  var rate = 1.0
  /** The jump coming: from, to (0 to 1) and how many bars are left; null when none is. */
  var ahead: DoubleArray? = null
  var beat = 0.0
  var width = 390.0
  var height = 844.0
  /** The record's place on the screen in the dial's look (width and height's own units). */
  var dialX = 0.0
  var dialY = 0.0
  var dialR = 200.0
  /** Turned by hand (the dial), in degrees; null: it turns by itself. */
  var turned: Double? = null
  /** 0 inside the strand, 1 beside it, 2 the whole song. */
  var zoom = 1.0
  var held = false
  var turnX = 0.0
  var turnY = 0.0
  /** How far up the screen the picture sits (the words below need the room). */
  var rise = 0.24

  /** The switches that are on (FOREVER, VINYL, SLOW, FAST, WORDS). */
  val wants = BooleanArray(5)

  val shapes = arrayOfNulls<Unwound.Shape>(2)
  var goal = 0

  // ── what to draw ────────────────────────────────────────────────────────────
  var open = 0.0
    private set
  var song = 0.0
    private set
  var spin = 0.0
    private set
  var time = 0.0
    private set
  var tube = 0.17
    private set
  var flash = 0.0
    private set
  var shockT = 9.0
    private set
  var shockS = 0.0
    private set
  var gain = 1.0
    private set
  /** How far each switch has come in along the strands, 0 to 1. */
  val lit = DoubleArray(5)
  private var arriving = false
  var light = DoubleArray(3) // where the song is, in space
    private set
  val eye get() = e
  val view = FloatArray(16)
  class Bridge(val from: DoubleArray, val to: DoubleArray, val reach: Double, val fade: Double)
  var bridge: Bridge? = null
    private set
  val settled get() = song == goal.toDouble()
  /** Nothing is moving fast: fewer frames will do. */
  val still get() = !playing && open == 0.0 && !held && settled && flash == 0.0 && !arriving

  private var e = doubleArrayOf(0.0, 3.6, 3.1)
  private var l = DoubleArray(3)
  private var u = doubleArrayOf(0.0, 1.0, 0.0)
  private var fov = 0.62
  private var up = 0.3
  private var across = 0.0
  private var near = 0.0
  private var drift = 0.0
  private var first = true
  private var hopFrom: DoubleArray? = null
  private var hopTo = DoubleArray(3)
  private var hopT = 0.0
  private var sized: Unwound.Shape? = null
  private var size = 0.0

  /** The next frame starts where it should be, with no travel (a screen that has just opened). */
  fun cut() { first = true }

  /** The song leapt from one place to another. */
  fun jumped(from: Double, to: Double) {
    flash = 1.0
    shockT = 0.0
    shockS = to
    hopFrom = at(from)
    hopTo = at(to)
    hopT = 0.0
  }

  /** Another song: its shape is in [goal]'s place, and the strands go over to it. */
  fun changed() {
    flash = 1.0
    shockT = 0.0
    shockS = head
    hopFrom = null
    if (calm) song = goal.toDouble()
  }

  fun at(s: Double): DoubleArray {
    val m = shapes[goal] ?: return DoubleArray(3)
    val x = s.coerceIn(0.0, 1.0) * (Unwound.N - 1)
    val a = min(Unwound.N - 2, x.toInt())
    val t = x - a
    return DoubleArray(3) { m.pos[a * 4 + it] + (m.pos[a * 4 + 4 + it] - m.pos[a * 4 + it]) * t }
  }

  private fun upAt(s: Double): DoubleArray {
    val m = shapes[goal] ?: return doubleArrayOf(0.0, 1.0, 0.0)
    val a = (s.coerceIn(0.0, 1.0) * (Unwound.N - 1)).toInt()
    return DoubleArray(3) { m.nrm[a * 4 + it].toDouble() }
  }

  fun step(dt: Double) {
    fun k(r: Double) = 1 - exp(-dt * r)
    if (!calm) time = (time + dt) % 1000
    val unwinding = playing && mode == PLAY
    open = if (calm) (if (unwinding) 1.0 else 0.0) else (open + if (unwinding) dt / 2.6 else -dt / 1.9).coerceIn(0.0, 1.0)
    val o = smooth(0.0, 1.0, open)
    val want = goal.toDouble()
    song = if (abs(want - song) <= dt / 1.8) want else song + Math.signum(want - song) * dt / 1.8
    val byHand = turned
    spin = when {
      byHand != null && mode == DIAL -> byHand * PI / 180
      calm -> spin
      mode == PLAY -> spin + (rate * 1.9 * (1 - o) + if (playing) 0.0 else 0.10) * dt
      else -> spin + (if (playing) rate * 1.2 else if (idle) 0.12 else 0.0) * dt
    }
    arriving = false
    for (i in lit.indices) {
      val to = if (wants[i]) 1.0 else 0.0
      lit[i] = if (first || calm || abs(to - lit[i]) <= dt / SWITCH_S) to else lit[i] + Math.signum(to - lit[i]) * dt / SWITCH_S
      if (lit[i] != to) arriving = true
    }
    flash = max(0.0, flash - dt * 1.5)
    shockT += dt
    val h = head.coerceIn(0.0, 1.0)
    val n = if (playing && mode == PLAY) ahead else null
    val left = n?.get(2) ?: 99.0
    near += ((if (hopFrom != null) 1.0 else smooth(3.0, 0.3, left)) - near) * k(5.0)

    light = at(h)
    val way = unit(sub(at(h + 0.006), at(h - 0.002)))
    val hf = hopFrom
    if (hf != null) {
      hopT += dt
      if (hopT < HOP_S) {
        val q = smooth(0.0, HOP_S, hopT)
        val mid = lerp(hf, hopTo, 0.5)
        mid[1] += 0.3
        light = add(lerp(hf, hopTo, q), unit(mid), sin(q * PI) * (0.30 + len(sub(hopTo, hf)) * 0.22))
      }
      if (hopT > 1.1) hopFrom = null
    }

    // where to stand
    if (!held) {
      val back = exp(-dt * if (zoom > 1.5) 0.12 else 0.7)
      turnX *= back
      turnY *= back
    }
    if (!calm) drift += dt * 0.11
    val go = smooth(0.15, 0.85, open)
    var te: DoubleArray
    var tl: DoubleArray
    var tu = Y
    var tf: Double
    var ty: Double
    var tx = 0.0
    if (mode == PLAY) {
      // beside the strand
      val out = unit(add(light, doubleArrayOf(0.001, 0.4, 0.0)))
      val side = unit(cross(way, out))
      val a = turnX + sin(time * 0.21) * 0.35
      val wide = 1 + near * 0.55
      var d = add(add(scale(out, 0.95 * cos(turnY)), way, -1.15 * cos(a)), side, 0.62 + 1.15 * sin(a))
      d = add(d, Y, 0.32 + sin(turnY))
      val target = n?.let { at(it[1]) } ?: light
      te = add(light, d, wide * 1.45)
      tl = lerp(add(light, way, 0.42), lerp(light, target, 0.5), near * 0.8)
      tf = 0.80
      ty = rise
      if (zoom > 1) { // the whole song
        val z = smooth(1.0, 2.0, zoom)
        val b = drift * 1.5 + turnX
        val c = 0.42 + turnY
        val far = farEnough()
        te = lerp(te, doubleArrayOf(sin(b) * far * cos(c), sin(c) * far, cos(b) * far * cos(c)), z)
        tl = lerp(tl, ZERO, z)
        tf += (WHOLE - tf) * z
      } else if (zoom < 1) { // inside it
        val z = smooth(1.0, 0.0, zoom)
        te = lerp(te, add(at(h - 0.0035), upAt(h), 0.02), z)
        tl = lerp(tl, at(h + 0.022), z)
        tu = unit(lerp(Y, upAt(h), z))
        tf += (1.02 - tf) * z
        ty += (0.12 - ty) * z
      }
      // the record, before and after
      te = lerp(doubleArrayOf(sin(turnX) * 2.7, 4.3 + turnY, cos(turnX) * 2.7), te, go)
      tl = lerp(ZERO, tl, go)
      tu = unit(lerp(Y, tu, go))
      tf = 0.80 + (tf - 0.80) * go
      ty = rise + 0.03 + (ty - rise - 0.03) * go
    } else {
      te = doubleArrayOf(0.0, OVER, 0.0)
      tl = ZERO
      tu = AWAY
      val focal = dialR / (height / 2) * OVER / RIM
      tf = 2 * (atan(1 / focal) - 0.12)
      tx = dialX / width * 2 - 1
      ty = 1 - dialY / height * 2
    }
    val inside = mode == PLAY && zoom < 0.5
    val r = if (inside && open > 0.9) 9.0 else 3.2
    if (first || calm) {
      e = te; l = tl; u = tu.copyOf(); fov = tf; up = ty; across = tx
      first = false
    } else {
      e = lerp(e, te, k(r))
      l = lerp(l, tl, k(r * 1.25))
      u = unit(lerp(u, tu, k(r)))
      fov += (tf + (if (mode == PLAY) beat * 0.012 else 0.0) - fov) * k(5.0)
      up += (ty - up) * k(3.0)
      across += (tx - across) * k(3.0)
    }
    tube += ((if (mode != PLAY) 0.17 else if (zoom < 1) mix(0.26, 0.17, zoom) else mix(0.17, 0.20, zoom - 1)) - tube) * k(3.0)
    val g = if (zoom < 1) mix(0.8, 1.15, zoom) else mix(1.15, 1.9, zoom - 1)
    gain = mix(1.0, g, go)
    project()

    val fadeIn = smooth(3.6, 2.6, left)
    bridge = when {
      hopFrom != null -> Bridge(hopFrom!!, hopTo, 1.3, (1 - smooth(0.35, 1.1, hopT)) * o)
      n != null && fadeIn > 0 -> Bridge(at(n[0]), at(n[1]), smooth(3.4, 0.3, left) * 1.2, fadeIn * o)
      else -> null
    }
  }

  /** Back far enough for all of the song to fit the screen's width, whichever way it's turned. */
  private fun farEnough(): Double {
    val m = shapes[goal]
    if (m !== sized) {
      sized = m
      size = 0.0
      if (m != null) for (i in 0 until Unwound.N) {
        val x = m.pos[i * 4]; val y = m.pos[i * 4 + 1]; val z = m.pos[i * 4 + 2]
        size = max(size, sqrt((x * x + y * y + z * z).toDouble()))
      }
    }
    val side = atan(width / height * tan(WHOLE / 2 + 0.12)) // half the width, as an angle
    return max(5.9, size * 1.04 / sin(side))
  }

  private fun project() {
    val z = unit(sub(e, l))
    val x = unit(cross(u, z))
    val y = cross(z, x)
    val f = 1 / tan(fov / 2 + 0.12)
    val asp = width / height
    val v = doubleArrayOf(
      x[0], y[0], z[0], 0.0, x[1], y[1], z[1], 0.0, x[2], y[2], z[2], 0.0, -dot(x, e), -dot(y, e), -dot(z, e), 1.0,
    )
    val q = doubleArrayOf(
      f / asp, 0.0, 0.0, 0.0, 0.0, f, 0.0, 0.0, -across, -up, (FAR + NEAR) / (NEAR - FAR), -1.0, 0.0, 0.0, 2 * FAR * NEAR / (NEAR - FAR), 0.0,
    )
    for (c in 0..3) for (r in 0..3) {
      var s = 0.0
      for (j in 0..3) s += q[j * 4 + r] * v[c * 4 + j]
      view[c * 4 + r] = s.toFloat()
    }
  }

  companion object {
    const val PLAY = 0
    const val DIAL = 1 // a record seen from straight above, at an exact place on the screen
    const val FOREVER = 0
    const val VINYL = 1
    const val SLOW = 2
    const val FAST = 3
    const val WORDS = 4
    private const val SWITCH_S = 1.8
    const val RIM = 2.02 // the record's edge, in the scene's units (UnwoundScene's disc)
    private const val OVER = 9.0
    private const val WHOLE = 0.86
    private const val HOP_S = 0.42
    private const val NEAR = 0.02
    private const val FAR = 40.0
    private val ZERO = DoubleArray(3)
    private val Y = doubleArrayOf(0.0, 1.0, 0.0)
    private val AWAY = doubleArrayOf(0.0, 0.0, -1.0)

    fun mix(a: Double, b: Double, t: Double) = a + (b - a) * t
    fun smooth(a: Double, b: Double, x: Double): Double {
      val t = ((x - a) / (b - a)).coerceIn(0.0, 1.0)
      return t * t * (3 - 2 * t)
    }
    private fun add(a: DoubleArray, b: DoubleArray, k: Double = 1.0) = DoubleArray(3) { a[it] + b[it] * k }
    private fun sub(a: DoubleArray, b: DoubleArray) = DoubleArray(3) { a[it] - b[it] }
    private fun scale(a: DoubleArray, k: Double) = DoubleArray(3) { a[it] * k }
    private fun dot(a: DoubleArray, b: DoubleArray) = a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
    private fun len(a: DoubleArray) = sqrt(dot(a, a))
    private fun unit(a: DoubleArray): DoubleArray = len(a).let { n -> if (n < 1e-9) Y.copyOf() else scale(a, 1 / n) }
    private fun cross(a: DoubleArray, b: DoubleArray) =
      doubleArrayOf(a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])
    private fun lerp(a: DoubleArray, b: DoubleArray, t: Double) = DoubleArray(3) { a[it] + (b[it] - a[it]) * t }
  }
}
