package com.saics.player.engine

import kotlin.math.log10
import kotlin.math.sin
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/** Each sound as loud as the song from the first second of it (hard rule 10; found by the 2026-12-27 refine). */
class SoundGainTest {
  private val rate = ENGINE_RATE

  /** Bass, low middle, middle and top at these levels, with a beat. */
  private fun song(seconds: Int, vararg mix: Double) = Pcm(seconds * rate).apply {
    for (t in 0 until seconds * rate) {
      val beat = if (t % 22050 < 15000) 1.0 else 0.4
      val x = beat * (mix[0] * sin(t * 0.0085) + mix[1] * sin(t * 0.057) + mix[2] * sin(t * 0.21) + mix[3] * sin(t * 0.7))
      put(x.toFloat(), (0.8 * x).toFloat())
    }
    complete = true
  }

  private val bassy = song(16, 0.45, 0.05, 0.03, 0.01)
  private val thin = song(16, 0.01, 0.1, 0.2, 0.06)

  private fun play(first: Pcm, then: Pcm, sound: Int): FloatArray {
    val slots = Array(4) { Slot() }
    slots[0].pcm = first
    slots[1].pcm = then
    val r = Renderer(slots).apply { playing = true; pending.set(Instruction(-1, -1, 0, 0, 0)) }
    r.sound = sound
    val out = FloatArray(16 * rate * 2)
    val block = FloatArray(1024)
    for (b in 0 until out.size / 1024) {
      r.render(block, 512)
      if (b == 0) r.pending.set(Instruction(0, 8 * rate, 1, 4 * rate, 662))
      block.copyInto(out, b * 1024)
    }
    return out
  }

  private fun loud(x: FloatArray, from: Double, to: Double): Double {
    val a = KWeight(rate.toDouble()); val b = KWeight(rate.toDouble())
    var e = 0.0
    for (t in 0 until (to * rate).toInt()) {
      val p = a.process(x[2 * t].toDouble()); val q = b.process(x[2 * t + 1].toDouble())
      if (t >= from * rate) e += p * p + q * q
    }
    return 10 * log10(e)
  }

  private fun measured(p: Pcm): Pcm = p.apply { for (k in 0..6) if (soundDb[k].isNaN()) keepSoundDb(k, SoundGain.measure(this, 1f, k, 1.0)) }

  @Test fun aNewSongDoesNotJumpInLoudness() {
    measured(bassy); measured(thin)
    for ((a, b) in listOf(bassy to thin, thin to bassy)) {
      val plain = play(a, b, -1)
      for (c in Speed.ALL.filter { it.sound >= 0 }) {
        val heard = play(a, b, c.sound)
        for (from in listOf(8.1, 8.6, 9.6, 12.0)) {
          val db = loud(heard, from, from + 1) - loud(plain, from, from + 1)
          assertTrue("${c.name} at $from s: %.1f dB louder".format(db), db < 2.0)
          // Underwater all but removes a thin passage: that one may be quieter, never louder.
          if (c.name != "Underwater") assertTrue("${c.name} at $from s: %.1f dB".format(db), db > -2.0)
        }
      }
    }
  }

  @Test fun anUnmeasuredSongStartsAtTheSoundsOwnLevelNotTheLastSongs() {
    val level = Level(44100.0, 2.0)
    repeat(4 * rate) { val x = 0.3 * sin(it * 0.06); level.gain(x, x, x / 2, x / 2) }
    assertEquals("the last song's", 2.0, level.gain(0.0, 0.0, 0.0, 0.0), 0.1)
    level.song(Float.NaN)
    var g = 0.0
    repeat(rate / 3) { g = level.gain(0.0, 0.0, 0.0, 0.0) }
    assertEquals(1.259, g, 0.05)
  }

  @Test fun aLateMeasurementMovesTheLevelWithoutAStep() {
    val level = Level(44100.0, 0.0)
    level.song(6f)
    val first = level.gain(0.0, 0.0, 0.0, 0.0)
    level.know(0f)
    assertEquals(first, level.gain(0.0, 0.0, 0.0, 0.0), 0.01)
    var g = 0.0
    repeat(rate) { g = level.gain(0.0, 0.0, 0.0, 0.0) }
    assertEquals(1.0, g, 0.01)
  }

  @Test fun silenceAndACancelledSongMeasureAsUnknown() {
    val quiet = Pcm(rate * 6).apply { repeat(rate * 6) { put(0f, 0f) }; complete = true }
    assertTrue(SoundGain.measure(quiet, 1f, 1, 1.0).isNaN())
    val gone = song(6, 0.1, 0.1, 0.1, 0.1).apply { cancelled = true }
    assertTrue(SoundGain.measure(gone, 1f, 1, 1.0).isNaN())
  }

  /** A song is about 10 MB a minute: once the sound is off, the renderer must let go of it. */
  @Test fun aSoundSwitchedOffKeepsNoSongInMemory() {
    val slots = Array(4) { Slot() }
    slots[0].pcm = thin
    val r = Renderer(slots).apply { playing = true; pending.set(Instruction(-1, -1, 0, 0, 0)); sound = 1 }
    val block = FloatArray(1024)
    val held = Renderer::class.java.getDeclaredField("levelFor").apply { isAccessible = true }
    repeat(40) { r.render(block, 512) }
    assertEquals(thin, held.get(r))
    r.sound = -1
    repeat(40) { r.render(block, 512) }
    assertEquals(null, held.get(r))
  }
}
