package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class RendererTest {
  /** A song whose sample values encode their own position (exact in 16 bits). */
  private fun ramp(frames: Int, offset: Int = 0) = Pcm(frames).apply {
    for (i in 0 until frames) {
      val v = (((i + offset) % 20000) - 10000) / 32768f
      put(v, -v)
    }
    complete = true
  }

  private fun const(frames: Int, l: Float, r: Float) = Pcm(frames).apply {
    repeat(frames) { put(l, r) }
    complete = true
  }

  private fun renderer(vararg pcms: Pcm): Renderer {
    val slots = Array(4) { Slot() }
    pcms.forEachIndexed { i, p -> slots[i].pcm = p }
    return Renderer(slots).apply {
      playing = true
      pending.set(Instruction(-1, -1, 0, 0, 0)) // start slot 0 at frame 0
    }
  }

  @Test fun aLandingTrimRampsAcrossTheCrossfadeThenGlidesHome() {
    val r = renderer(const(40000, 0.25f, 0.25f), const(40000, 0.25f, 0.25f))
    run(r, 6000) // past the fade-in
    r.pending.set(Instruction(0, 8000, 1, 0, 100, 1.0, trim = 2f, glide = 10000))
    val out = run(r, 20000)
    assertEquals(0.25f, out[1000], 1e-3f) // before the seam: untouched
    val seamEnd = 8000 + 100 - 6000
    assertEquals(0.5f, out[seamEnd + 1], 2e-2f) // at the trim right after the crossfade
    // Half way through the glide: half the dB (6 dB -> 3 dB).
    assertEquals(0.25f * Math.pow(2.0, 0.5).toFloat(), out[seamEnd + 5000], 2e-3f)
    assertEquals(0.25f, out[seamEnd + 10500], 1e-3f) // home
    for (i in 1 until out.size) assertTrue("no jump at $i", kotlin.math.abs(out[i] - out[i - 1]) < 0.01f)
  }

  @Test fun aJumpLeavesARunningGlideAloneAndAMoveReplacesIt() {
    val r = renderer(const(60000, 0.25f, 0.25f), const(60000, 0.25f, 0.25f))
    run(r, 1000)
    r.pending.set(Instruction(0, 2000, 1, 0, 100, 1.0, trim = 2f, glide = 20000))
    run(r, 3000) // just landed, near the trim
    r.pending.set(Instruction(1, 4000, 1, 0, 100, 1.0, trim = 0f))
    val during = run(r, 6000)
    assertTrue("still gliding after the jump", during.last() > 0.3f)
    r.pending.set(Instruction(1, 1000, 0, 0, 100, 1.0))
    val after = run(r, 8000)
    assertEquals(0.25f, after.last(), 1e-3f) // a plain switch ends it
  }

  /** Speed (Round 3): plain varispeed, read off the song at [Renderer.rate] song frames per output frame. */
  /** Two steps of a 16-bit sample: a stored ramp is truncated, so a step between frames can be 0 or 2. */
  private val LSB = 2.02f / 32767

  /** The ramp as Pcm stores it (16 bits, truncated), read at song position [t] with linear interpolation. */
  private fun rampAt(t: Double): Float {
    val q = { f: Int -> ((((f % 20000) - 10000) / 32768f) * 32767f).toInt() / 32768f }
    val f = kotlin.math.floor(t).toInt()
    return q(f) + (q(f + 1) - q(f)) * (t - f).toFloat()
  }

  @Test fun aFasterRateReadsTheSongFasterAndInterpolates() {
    val r = renderer(ramp(200000))
    run(r, 6000) // past the fade-in, at frame 6000
    r.rate = 1.25f
    val out = run(r, 8000)
    // Output frame i is the song at 5999 + 1.25 * (i + 1): a ramp interpolates exactly.
    for (i in listOf(0, 1, 2, 3, 100, 3333, 7999)) {
      val at = 5999 + 1.25 * (i + 1) // 5999: the last frame heard at normal speed
      assertEquals("frame $i", rampAt(at), out[i], 1e-6f)
    }
    assertEquals("the song's clock is the song's", 16000, r.frame)
  }

  @Test fun aSlowerRateAndBackToNormalStaySmooth() {
    val r = renderer(ramp(200000))
    run(r, 6000)
    r.rate = 0.8f
    val slow = run(r, 5000)
    assertTrue("at ${r.frame}", r.frame in 10000..10001) // +1: the read-head reads one frame ahead
    r.rate = 1f
    val back = run(r, 1000)
    assertTrue("at ${r.frame}", r.frame in 11000..11001)
    val step = 1f / 32768
    for (i in 1 until slow.size) assertEquals("slow step $i", 0.8f * step, slow[i] - slow[i - 1], LSB)
    for (i in 1 until back.size) assertEquals("normal step $i", step, back[i] - back[i - 1], LSB)
    assertEquals("no jump at the change", step, back[0] - slow.last(), LSB)
  }

  @Test fun aSeamLandsOnTheSameSongFrameAtAnySpeed() {
    val r = renderer(ramp(100000), ramp(100000, offset = 5000))
    run(r, 6000)
    r.rate = 1.3f
    r.pending.set(Instruction(0, 20000, 1, 0, 0)) // a cut at song frame 20000 of slot 0 to frame 0 of slot 1
    run(r, 20000)
    assertEquals(1, r.slot)
    // 20000 output frames read 26000 song frames: 14000 to the seam, then 12000 in slot 1.
    assertTrue("at ${r.frame}", kotlin.math.abs(r.frame - 12000) <= 2)
  }

  /** Renders [frames] frames in blocks; returns the left channel. */
  private fun run(r: Renderer, frames: Int, block: Int = 512, onBlock: (Int) -> Unit = {}): FloatArray {
    val out = FloatArray(frames)
    val buf = FloatArray(block * 2)
    var done = 0
    while (done < frames) {
      onBlock(done)
      val n = minOf(block, frames - done)
      r.render(buf, n)
      for (i in 0 until n) out[done + i] = buf[2 * i]
      done += n
    }
    return out
  }

  private val fadeFrames = (Renderer.FADE_S * ENGINE_RATE).toInt() + 1

  @Test fun jumpIsSampleExact() {
    val song = ramp(40000)
    val r = renderer(song)
    val out = run(r, 20000) { done -> if (done == 512) r.pending.set(Instruction(0, 12000, 0, 3000, 0)) }
    for (k in fadeFrames until 12000) assertEquals("before seam @$k", song.left(k), out[k], 1e-6f)
    for (j in 0 until 8000) assertEquals("after seam @$j", song.left(3000 + j), out[12000 + j], 1e-6f)
  }

  @Test fun crossfadeIsCentredOnTheSeam() {
    val song = ramp(40000)
    val r = renderer(song)
    val half = 300
    val out = run(r, 20000) { done -> if (done == 512) r.pending.set(Instruction(0, 12000, 0, 3000, half)) }
    for (k in fadeFrames until 12000 - half) assertEquals(song.left(k), out[k], 1e-6f)
    // After the crossfade the beat grid continues exactly as if the jump were a hard cut.
    for (j in half until 8000) assertEquals(song.left(3000 + j), out[12000 + j], 1e-6f)
  }

  @Test fun identicalAudioCrossfadesWithoutABump() {
    val r = renderer(const(30000, 0.5f, 0.5f))
    val half = 400
    val out = run(r, 20000) { done -> if (done == 512) r.pending.set(Instruction(0, 12000, 0, 3000, half, rho = 1.0)) }
    for (k in 12000 - half until 12000 + half) assertEquals("@$k", 0.5f, out[k], 1e-3f)
  }

  @Test fun uncorrelatedAudioCrossfadesAtConstantPower() {
    val r = renderer(const(30000, 0.5f, 0f), const(30000, 0f, 0.5f))
    val half = 400
    val buf = FloatArray(2)
    for (k in 0 until 20000) {
      if (k == 512) r.pending.set(Instruction(0, 12000, 1, 3000, half, rho = 0.0))
      r.render(buf, 1)
      if (k in 12000 - half until 12000 + half) {
        assertEquals("power @$k", 0.25f, buf[0] * buf[0] + buf[1] * buf[1], 2e-3f)
      }
    }
  }

  @Test fun gapThenRestart() {
    val song = ramp(40000)
    val r = renderer(song)
    val out = run(r, 20000) { done -> if (done == 512) r.pending.set(Instruction(0, 10000, 0, 0, 0, gap = 1000)) }
    for (k in 10000 until 11000) assertEquals(0f, out[k], 0f)
    for (j in 0 until 5000) assertEquals(song.left(j), out[11000 + j], 1e-6f)
  }

  @Test fun noInstructionMeansTheSongJustContinues() {
    val song = ramp(40000)
    val out = run(renderer(song), 30000)
    for (k in fadeFrames until 30000) assertEquals(song.left(k), out[k], 1e-6f)
  }

  @Test fun staleInstructionForAnotherSongIsDropped() {
    val song = ramp(40000)
    val r = renderer(song, ramp(40000, 5))
    val out = run(r, 20000) { done -> if (done == 1024) r.pending.set(Instruction(1, 8000, 1, 0, 0)) }
    for (k in fadeFrames until 20000) assertEquals(song.left(k), out[k], 1e-6f)
  }

  @Test fun renderLoopAllocatesNothing() {
    val r = renderer(ramp(200000), ramp(200000, 777))
    r.vinylOn = true
    r.sound = 0 // the first sound playing, and a change to another while it is measured
    val buf = FloatArray(1024)
    repeat(300) { r.render(buf, 512) } // warm up (JIT, class loading)
    r.pending.set(Instruction(0, r.frame + 2000, 1, 5000, 600, rho = 0.3)) // allocated before measuring
    // Unit tests compile against android.jar (no java.lang.management): reach the JDK's
    // per-thread allocation counter reflectively.
    val mx = Class.forName("java.lang.management.ManagementFactory").getMethod("getThreadMXBean").invoke(null)
    val allocated = Class.forName("com.sun.management.ThreadMXBean")
      .getMethod("getThreadAllocatedBytes", Long::class.javaPrimitiveType)
    val id = Thread.currentThread().id
    val start = allocated.invoke(mx, id) as Long
    r.sound = 5
    repeat(100) { r.render(buf, 512) }
    val used = (allocated.invoke(mx, id) as Long) - start
    assertEquals("the jump was executed", 2, r.executed)
    assertTrue("render loop allocated $used bytes", used < 256)
  }

  /** A steady tone through every change of sound: the level never drops out and nothing clicks. */
  @Test fun soundsHandOverWithoutAGapOrAClick() {
    val tone = Pcm(200000).also { p -> repeat(200000) { val v = (0.3 * Math.sin(it * 0.06)).toFloat(); p.put(v, v) }; p.complete = true }
    val r = renderer(tone)
    val out = run(r, 150000) { done ->
      when (done) { 20480 -> r.sound = 1; 40960 -> r.sound = 5; 43008 -> r.sound = 0; 81920 -> r.sound = -1 }
    }
    for (k in 20480 until 149000 step 512) {
      val loudest = (k until k + 512).maxOf { Math.abs(out[it]) }
      assertTrue("at $k: $loudest", loudest > 0.08f)
    }
    for (k in 20481 until 149000) assertTrue("click at $k", Math.abs(out[k] - out[k - 1]) < 0.08f)
    for (k in 120000 until 149000) assertEquals("Normal is the song itself again", tone.left(k), out[k], 1e-6f)
  }
}
