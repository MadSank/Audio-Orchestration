package com.saics.player.engine

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.ln
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * The live sounds (2026-12-27). Five are ports of versions.py and must give its samples (hard rule 5;
 * engine/tests/make_sounds_parity.py writes the reference); Concert hall and Old radio are the phone's own.
 */
class SoundsTest {
  private val golden: JSONObject by lazy {
    var dir: File? = File("").absoluteFile
    while (dir != null && !File(dir, "engine/tests/golden/sounds_parity.json").exists()) dir = dir.parentFile
    JSONObject(File(dir!!, "engine/tests/golden/sounds_parity.json").readText())
  }

  @Test fun slowedReverbIsThePcs() = check("slowed_reverb", 1e-3) { SlowedReverb(it) }
  @Test fun bassBoostIsThePcs() = check("bass_boost", 1e-3) { BassBoost(it) }
  @Test fun eightDIsThePcs() = check("8d_audio", 1e-3) { EightD(it) }
  @Test fun lofiIsThePcs() = check("lofi_vhs", 1e-3) { Lofi(it) }
  @Test fun underwaterIsThePcs() = check("underwater", 0.02) { Underwater(it) } // its filter changes every 50 ms

  /** The error against the PC's samples, as a share of their level, once the wobble has room to look back. */
  private fun check(name: String, most: Double, make: (Double) -> Sound) {
    for (sr in listOf(44100, 48000)) {
      val n = golden.getInt("seconds") * sr
      val stride = golden.getInt("stride")
      val want = golden.getJSONObject(sr.toString()).getJSONArray(name)
      val fx = make(sr.toDouble())
      val (l, r) = signal(sr, n)
      val out = Array(2) { DoubleArray(n + fx.delay) }
      for (i in 0 until n + fx.delay) {
        fx.process(if (i < n) l[i] else 0.0, if (i < n) r[i] else 0.0)
        out[0][i] = fx.l
        out[1][i] = fx.r
      }
      for (ch in 0..1) {
        val w = want.getJSONArray(ch)
        var err = 0.0
        var level = 0.0
        for (k in 0 until w.length()) {
          val i = k * stride
          if (i < sr / 50 || i > n - sr / 50) continue // the PC version can't read past the song's ends
          val d = out[ch][i + fx.delay] - w.getDouble(k)
          err += d * d
          level += w.getDouble(k) * w.getDouble(k)
        }
        val share = sqrt(err / level)
        assertTrue("$name $sr Hz, channel $ch: off by %.4f of its level".format(share), share < most)
      }
    }
  }

  /** golden_util's signal, as in VinylParityTest: L = log sweep, R = 120 BPM clicks. */
  private fun signal(sr: Int, n: Int): Pair<DoubleArray, DoubleArray> {
    val k = ln(12000.0 / 50.0) / 10.0
    val left = DoubleArray(n) { val t = it.toDouble() / sr; (0.4 * sin(2 * PI * 50.0 * (exp(k * t) - 1) / k)).toFloat().toDouble() }
    val right = DoubleArray(n)
    val len = (0.004 * sr).toInt()
    var start = 0
    while (start < n) {
      for (i in 0 until minOf(len, n - start)) right[start + i] += 0.8 * (0.5 - 0.5 * cos(2 * PI * i / (len - 1)))
      start += (0.5 * sr).toInt()
    }
    return left to DoubleArray(n) { right[it].toFloat().toDouble() }
  }

  private val all: List<Sound> get() = Sounds.make(44100.0)

  @Test fun everySoundOnTheListHasItsEffect() {
    val used = Speed.ALL.map { it.sound }.filter { it >= 0 }
    assertEquals(all.indices.toList(), used.sorted())
    assertEquals(
      listOf("Slowed + reverb", "Bass boost", "8D", "Lo-fi", "Underwater", "Concert hall", "Old radio"),
      Speed.ALL.drop(4).map { it.name },
    )
  }

  @Test fun everySoundStaysInBoundsAndFallsSilentAfterTheMusic() {
    for ((i, fx) in all.withIndex()) {
      var peak = 0.0
      for (t in 0 until 5 * 44100) {
        val x = if (t % 11025 < 2000) sin(t * 0.05) else 0.0
        fx.process(x, 0.6 * x) // not opposites: 8D plays their sum
        peak = maxOf(peak, abs(fx.l), abs(fx.r))
      }
      assertTrue("sound $i peaks at $peak", peak in 0.05..6.0)
      var tail = 0.0
      for (t in 0 until 12 * 44100) {
        fx.process(0.0, 0.0)
        if (t > 11 * 44100) tail = maxOf(tail, abs(fx.l), abs(fx.r))
      }
      assertTrue("sound $i still at $tail after 11 s", tail < if (fx is OldRadio) 0.15 else 0.005) // its crackle goes on
    }
  }

  @Test fun aResetSoundRemembersNothing() {
    for ((i, fx) in all.withIndex()) {
      if (fx is OldRadio) continue // its crackle is random
      val fresh = all[i]
      for (t in 0 until 30000) fx.process(sin(t * 0.03), cos(t * 0.02))
      fx.reset()
      for (t in 0 until 30000) {
        val x = sin(t * 0.04)
        fx.process(x, x)
        fresh.process(x, x)
        assertEquals("sound $i at $t", fresh.l, fx.l, 1e-12)
      }
    }
  }

  @Test fun theHallRingsLongAndWide() {
    val hall = ConcertHall(44100.0)
    var late = 0.0
    var apart = 0.0
    for (t in 0 until 44100) {
      val x = if (t == 0) 1.0 else 0.0
      hall.process(x, x)
      if (t > 22050) {
        late += hall.l * hall.l
        apart += (hall.l - hall.r) * (hall.l - hall.r)
      }
    }
    assertTrue("still ringing after half a second: $late", late > 1e-6)
    assertTrue("the two ears differ", apart > late * 0.3)
  }

  @Test fun theRadioIsThin() {
    fun level(hz: Double): Double {
      val radio = OldRadio(44100.0)
      var e = 0.0
      for (t in 0 until 44100) {
        val x = 0.3 * sin(2 * PI * hz * t / 44100)
        radio.process(x, x)
        if (t > 4410) e += radio.l * radio.l
      }
      return sqrt(e / 39690)
    }
    val mid = level(1200.0)
    assertTrue(level(60.0) < mid * 0.1)
    assertTrue(level(9000.0) < mid * 0.15)
  }

  /** Hard rule 10: whatever the song's balance, a sound is as loud as the song (K-weighted, as LUFS is). */
  @Test fun everySoundIsAsLoudAsTheSong() {
    val songs = listOf(doubleArrayOf(0.35, 0.1, 0.05, 0.02), doubleArrayOf(0.05, 0.2, 0.2, 0.05), doubleArrayOf(0.02, 0.1, 0.15, 0.15))
    for (mix in songs) for (c in Speed.ALL.filter { it.sound >= 0 }) {
      val fx = all[c.sound]
      val level = Level(44100.0, c.levelDb)
      val ears = Array(4) { KWeight(44100.0) }
      var song = 0.0
      var heard = 0.0
      for (t in 0 until 12 * 44100) {
        val beat = if (t % 22050 < 15000) 1.0 else 0.3
        val x = beat * (mix[0] * sin(t * 0.0085) + mix[1] * sin(t * 0.057) + mix[2] * sin(t * 0.21) + mix[3] * sin(t * 0.7))
        val y = 0.8 * x
        fx.process(x, y)
        val g = level.gain(x, y, fx.l, fx.r)
        val a = ears[0].process(x); val b = ears[1].process(y); val p = ears[2].process(fx.l * g); val q = ears[3].process(fx.r * g)
        if (t >= 2 * 44100) { song += a * a + b * b; heard += p * p + q * q }
      }
      val db = 10 * kotlin.math.log10(heard / song)
      assertTrue("${c.name} is %.1f dB off".format(db), db in -2.0..1.5) // the unmeasured average; SoundGainTest has the rest
    }
  }

  @Test fun aPauseInTheMusicDoesNotTurnASoundUp() {
    val level = Level(44100.0, 3.0)
    for (t in 0 until 88200) { val x = 0.3 * sin(t * 0.06); level.gain(x, x, x / 2, x / 2) }
    val before = level.gain(0.0, 0.0, 0.0, 0.0)
    repeat(20 * 44100) { level.gain(0.0, 0.0, 0.0, 0.0) }
    assertEquals(before, level.gain(0.0, 0.0, 0.0, 0.0), before * 0.02)
    assertEquals("half as loud: twice the gain", 2.0, before, 0.1)
  }
}
