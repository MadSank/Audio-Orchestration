package com.saics.player.engine

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.sqrt
import kotlin.math.tanh

/**
 * A sound made live from the song (2026-12-27), after Speed and before Vinyl. SlowedReverb, BassBoost,
 * EightD, Lofi and Underwater are streaming ports of versions.py, parameters copied exactly (hard rule 5);
 * their speed change is [Speed]'s. ConcertHall and OldRadio exist only here.
 *
 * Real-time safe: all state is made up front, [process] allocates nothing and leaves its frame in [l], [r].
 */
abstract class Sound {
  var l = 0.0
    protected set
  var r = 0.0
    protected set

  /** Frames it plays behind the song: versions.py's wobble reads a little ahead, which live audio can't. */
  open val delay: Int get() = 0

  abstract fun process(inL: Double, inR: Double)
  abstract fun reset()
}

object Sounds {
  /** In the order [Speed.Choice.sound] counts them. */
  fun make(sr: Double): List<Sound> =
    listOf(SlowedReverb(sr), BassBoost(sr), EightD(sr), Lofi(sr), Underwater(sr), ConcertHall(sr), OldRadio(sr))
}

/** The K-weighting of LUFS (ITU-R BS.1770): a 4 dB shelf above 1.5 kHz, and the deep bass taken off. */
class KWeight(sr: Double) {
  private val f = Sos(arrayOf(shelf(sr), highPass(sr)))
  fun process(x: Double): Double = f.process(x)
  fun reset() = f.reset()

  private fun shelf(sr: Double): DoubleArray {
    val a = 10.0.pow(4.0 / 40)
    val w = 2 * PI * 1500.0 / sr
    val al = sin(w) / 2 / sqrt(0.5)
    val c = cos(w)
    val q = 2 * sqrt(a) * al
    val a0 = (a + 1) - (a - 1) * c + q
    return doubleArrayOf(a * ((a + 1) + (a - 1) * c + q) / a0, -2 * a * ((a - 1) + (a + 1) * c) / a0, a * ((a + 1) + (a - 1) * c - q) / a0,
      1.0, 2 * ((a - 1) - (a + 1) * c) / a0, ((a + 1) - (a - 1) * c - q) / a0)
  }

  private fun highPass(sr: Double): DoubleArray {
    val w = 2 * PI * 38.0 / sr
    val al = sin(w) / 2 / 0.5
    val c = cos(w)
    val a0 = 1 + al
    return doubleArrayOf((1 + c) / 2 / a0, -(1 + c) / a0, (1 + c) / 2 / a0, 1.0, -2 * c / a0, (1 - al) / a0)
  }
}

/**
 * Keeps a sound as loud as the song it is made from (hard rule 10). One gain per sound won't do: Bass boost
 * adds 0 to 7 dB depending on the song. So each song's own gain is measured before it plays ([SoundGain]) and
 * taken up at the seam ([song]); from there it follows the music over [SLOW_S] seconds. [averageDb], the
 * average over the library, stands in for a song not measured yet.
 */
class Level(private val sr: Double, private val averageDb: Double) {
  private val ears = Array(4) { KWeight(sr) }
  private var start = 10.0.pow(averageDb / 20)
  private var song = 0.0
  private var made = 0.0
  private var heard = 0.0 // frames of music so far
  private var target = start
  private var now = start
  private var tick = 0
  private val glide = 1 - exp(-1 / (0.05 * sr))

  fun gain(inL: Double, inR: Double, outL: Double, outR: Double): Double {
    val a = ears[0].process(inL)
    val b = ears[1].process(inR)
    val c = ears[2].process(outL)
    val d = ears[3].process(outR)
    val e = a * a + b * b
    if (e > QUIET || song * 1e-3 < e) { // not in the gaps: there only the sound's own tail is left
      heard += 1
      val k = 1 / min(heard, SLOW_S * sr)
      song += (e - song) * k
      made += (c * c + d * d - made) * k
    }
    if (++tick >= 64) {
      tick = 0
      if (made > 0 && song > 0) {
        val sure = min(1.0, heard / (SLOW_S * sr)) // the first moments say little
        target = start * (sqrt(song / made) / start).pow(sure).coerceIn(1 / FAR, FAR)
      }
    }
    now += (target - now) * glide
    return now
  }

  /** Another song begins: nothing heard of the last one counts. [db]: its measured gain, NaN if not known. */
  fun song(db: Float) {
    song = 0.0
    made = 0.0
    heard = 0.0
    tick = 0
    know(db)
  }

  /** The playing song's gain is known now. */
  fun know(db: Float) {
    start = 10.0.pow((if (db.isNaN()) averageDb else db.toDouble()) / 20)
    if (heard == 0.0) target = start
  }

  /** From nothing: the sound is only now switched on. */
  fun reset(db: Float = Float.NaN) {
    for (f in ears) f.reset()
    song(db)
    now = start
  }

  private companion object {
    const val SLOW_S = 0.4
    const val QUIET = 1e-7
    const val FAR = 2.0 // at most 6 dB from the song's own: a passage a sound all but removes stays quiet
  }
}

/** versions.py `_schroeder_reverb`: four parallel combs, then two allpasses. */
class Schroeder(sr: Double, decay: Double, private val mix: Double) {
  private val combs = Array(COMB_MS.size) { DoubleArray((COMB_MS[it] * sr / 1000).toInt()) }
  private val gains = DoubleArray(COMB_MS.size) { decay.pow(COMB_MS[it] / 50.0) }
  private val passes = Array(PASS_MS.size) { DoubleArray(maxOf(1, (PASS_MS[it] * sr / 1000).toInt())) }
  private val combAt = IntArray(combs.size)
  private val passAt = IntArray(passes.size)

  fun process(x: Double): Double {
    var out = 0.0
    for (c in combs.indices) {
      val buf = combs[c]
      val delayed = buf[combAt[c]]
      out += delayed
      buf[combAt[c]] = x + delayed * gains[c]
      if (++combAt[c] == buf.size) combAt[c] = 0
    }
    out /= combs.size
    for (p in passes.indices) {
      val buf = passes[p]
      val delayed = buf[passAt[p]]
      buf[passAt[p]] = out + delayed * PASS_GAIN
      out = delayed - out * PASS_GAIN
      if (++passAt[p] == buf.size) passAt[p] = 0
    }
    return (1 - mix) * x + mix * out
  }

  fun reset() {
    for (b in combs) b.fill(0.0)
    for (b in passes) b.fill(0.0)
    combAt.fill(0)
    passAt.fill(0)
  }

  private companion object {
    val COMB_MS = doubleArrayOf(29.7, 37.1, 41.1, 43.7)
    val PASS_MS = doubleArrayOf(5.0, 1.7)
    const val PASS_GAIN = 0.7
  }
}

/** versions.py `_apply_vibrato`, [base] frames late so that its look ahead stays in the past. */
class Wobble(sr: Double, rateHz: Double, depthMs: Double) {
  private val depth = depthMs * sr / 1000
  val base = ceil(depth).toInt() + 2
  private val line = DoubleArray(Integer.highestOneBit(2 * base + 4) * 2)
  private val mask = line.size - 1
  private val dPhase = 2 * PI * rateHz / sr
  private val start = -dPhase * base // the frame coming out is [base] frames old: so is its place in the wobble
  private var phase = start
  private var w = 0

  /** The frame [base] ago without the wobble. */
  var plain = 0.0
    private set

  fun process(x: Double): Double {
    line[w] = x
    plain = line[(w - base) and mask]
    val at = w - base - depth * sin(phase)
    val i0 = floor(at)
    val frac = at - i0
    val a = line[i0.toInt() and mask]
    val b = line[(i0.toInt() + 1) and mask]
    phase += dPhase
    if (phase > 2 * PI) phase -= 2 * PI
    w = (w + 1) and mask
    return a * (1 - frac) + b * frac
  }

  fun reset() {
    line.fill(0.0)
    phase = start
    w = 0
  }
}

/** `_apply_slowed_reverb` after its speed: a large reverb (0.7, 40% wet) and a chorus (0.8 Hz, 4 ms, 25%). */
class SlowedReverb(sr: Double) : Sound() {
  private val verb = Array(2) { Schroeder(sr, 0.7, 0.4) }
  private val chorus = Array(2) { Wobble(sr, 0.8, 4.0) }
  override val delay = chorus[0].base

  override fun process(inL: Double, inR: Double) {
    l = one(0, inL)
    r = one(1, inR)
  }

  private fun one(ch: Int, x: Double): Double {
    val moved = chorus[ch].process(verb[ch].process(x))
    return 0.75 * chorus[ch].plain + 0.25 * moved
  }

  override fun reset() {
    for (v in verb) v.reset()
    for (c in chorus) c.reset()
  }
}

/** `_apply_bass_boost`: +12 dB below 80 Hz, more below 40 Hz, and a soft clip from 0.85. */
class BassBoost(sr: Double) : Sound() {
  private val lows = Array(2) { Sos(Butter.sos(4, doubleArrayOf(80.0), "low", sr)) }
  private val subs = Array(2) { Sos(Butter.sos(2, doubleArrayOf(40.0), "low", sr)) }

  override fun process(inL: Double, inR: Double) {
    l = one(0, inL)
    r = one(1, inR)
  }

  private fun one(ch: Int, x: Double): Double {
    val y = x + lows[ch].process(x) * BOOST + subs[ch].process(x) * 1.5
    val a = abs(y)
    if (a <= KNEE) return y
    val soft = KNEE + (1 - KNEE) * tanh((a - KNEE) / (1 - KNEE + 1e-8))
    return if (y < 0) -soft else soft
  }

  override fun reset() {
    for (f in lows) f.reset()
    for (f in subs) f.reset()
  }

  private companion object {
    val BOOST = 10.0.pow(12.0 / 20) - 1
    const val KNEE = 0.85
  }
}

/** `_apply_8d_audio`: the song in mono, round the head every 10 s, with a reverb (0.6, 35%) in each ear. */
class EightD(sr: Double) : Sound() {
  private val verb = Array(2) { Schroeder(sr, 0.6, 0.35) }
  private val step = 2 * PI * 0.1 / sr
  private var phase = 0.0

  override fun process(inL: Double, inR: Double) {
    val mono = (inL + inR) / 2
    val angle = (sin(phase) + 1) * 0.5 * (PI / 2)
    phase += step
    if (phase > 2 * PI) phase -= 2 * PI
    l = verb[0].process(mono * cos(angle))
    r = verb[1].process(mono * sin(angle))
  }

  override fun reset() {
    for (v in verb) v.reset()
    phase = 0.0
  }
}

/** `_apply_lofi_vhs` after its speed: a 3.5 kHz low-pass, tape saturation (drive 1.8), wow (2 Hz, 1 ms). */
class Lofi(sr: Double) : Sound() {
  private val low = Array(2) { Sos(Butter.sos(3, doubleArrayOf(3500.0), "low", sr)) }
  private val wow = Array(2) { Wobble(sr, 2.0, 1.0) }
  override val delay = wow[0].base

  override fun process(inL: Double, inR: Double) {
    l = one(0, inL)
    r = one(1, inR)
  }

  private fun one(ch: Int, x: Double): Double = wow[ch].process(tanh(low[ch].process(x) * DRIVE) / FULL)

  override fun reset() {
    for (f in low) f.reset()
    for (w in wow) w.reset()
  }

  private companion object {
    const val DRIVE = 1.8
    val FULL = tanh(DRIVE)
  }
}

/**
 * `_apply_underwater`: a 4th-order low-pass that drifts between 200 and 600 Hz (0.15 Hz, a step every
 * 50 ms), a reverb (0.75, 50%) and a slow wobble (0.3 Hz, 3 ms). The drift repeats every 400 steps, so
 * all its filters are worked out up front.
 */
class Underwater(private val sr: Double) : Sound() {
  private val block = (sr * 0.05).toInt()
  private val steps = Array(400) {
    Butter.sos(4, doubleArrayOf(400.0 + 200.0 * sin(2 * PI * 0.15 * it * block / sr)), "low", sr)
  }
  private val low = Array(2) { Sos(steps[0]) }
  private val verb = Array(2) { Schroeder(sr, 0.75, 0.5) }
  private val wobble = Array(2) { Wobble(sr, 0.3, 3.0) }
  private var at = 0
  private var step = 0
  override val delay = wobble[0].base

  override fun process(inL: Double, inR: Double) {
    if (at == block) {
      at = 0
      step = (step + 1) % steps.size
      low[0].use(steps[step])
      low[1].use(steps[step])
    }
    at++
    l = wobble[0].process(verb[0].process(low[0].process(inL)))
    r = wobble[1].process(verb[1].process(low[1].process(inR)))
  }

  override fun reset() {
    at = 0
    step = 0
    for (f in low) {
      f.use(steps[0])
      f.reset()
    }
    for (v in verb) v.reset()
    for (w in wobble) w.reset()
  }
}

/**
 * A big room at the song's own speed: eight damped combs and four allpasses per ear (the classic
 * Schroeder-Moorer layout), the right ear's a little longer so that the room is wide, 20 ms after the song.
 */
class ConcertHall(sr: Double) : Sound() {
  private val before = DoubleArray((0.020 * sr).toInt())
  private var beforeAt = 0
  private val rooms = Array(2) { Room(sr, it * 23) }

  override fun process(inL: Double, inR: Double) {
    val x = before[beforeAt]
    before[beforeAt] = (inL + inR) * 0.5
    if (++beforeAt == before.size) beforeAt = 0
    l = DRY * inL + WET * rooms[0].process(x)
    r = DRY * inR + WET * rooms[1].process(x)
  }

  override fun reset() {
    before.fill(0.0)
    beforeAt = 0
    for (room in rooms) room.reset()
  }

  private class Room(sr: Double, wider: Int) {
    private val combs = Array(COMBS.size) { DoubleArray(((COMBS[it] + wider) * sr / 44100).toInt()) }
    private val passes = Array(PASSES.size) { DoubleArray(((PASSES[it] + wider) * sr / 44100).toInt()) }
    private val soft = DoubleArray(COMBS.size)
    private val combAt = IntArray(COMBS.size)
    private val passAt = IntArray(PASSES.size)

    fun process(x: Double): Double {
      var out = 0.0
      for (c in combs.indices) {
        val buf = combs[c]
        val y = buf[combAt[c]]
        out += y
        soft[c] = y * (1 - DAMP) + soft[c] * DAMP // the far walls keep the bass and lose the treble
        buf[combAt[c]] = x + soft[c] * RING
        if (++combAt[c] == buf.size) combAt[c] = 0
      }
      out /= combs.size
      for (p in passes.indices) {
        val buf = passes[p]
        val y = buf[passAt[p]]
        buf[passAt[p]] = out + y * 0.5
        out = y - out * 0.5
        if (++passAt[p] == buf.size) passAt[p] = 0
      }
      return out
    }

    fun reset() {
      for (b in combs) b.fill(0.0)
      for (b in passes) b.fill(0.0)
      soft.fill(0.0)
      combAt.fill(0)
      passAt.fill(0)
    }
  }

  private companion object {
    val COMBS = intArrayOf(1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617) // frames at 44.1 kHz
    val PASSES = intArrayOf(556, 441, 341, 225)
    const val RING = 0.88 // about two seconds to fade away
    const val DAMP = 0.3
    const val DRY = 0.8
    const val WET = 0.9
  }
}

/** A small old set: one speaker, 350 Hz to 3.2 kHz, pushed a little hard, with Vinyl's crackle behind it. */
class OldRadio(sr: Double) : Sound() {
  private val band = Sos(Butter.sos(3, doubleArrayOf(350.0, 3200.0), "band", sr))
  private val noise = Vinyl(sr, 0x0AD10L)

  override fun process(inL: Double, inR: Double) {
    val y = tanh(band.process((inL + inR) / 2) * 2.5) / 2.5 + noise.crackle() * 0.03
    l = y
    r = y
  }

  override fun reset() {
    band.reset()
    noise.reset()
  }
}
