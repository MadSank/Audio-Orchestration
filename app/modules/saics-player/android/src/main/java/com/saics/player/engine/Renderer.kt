package com.saics.player.engine

import java.util.concurrent.atomic.AtomicReference
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tanh

/**
 * "At frame [at] of the song in slot [from], continue at frame [to] of slot [toSlot]", with a
 * crossfade centred on the seam as render.py `render_segments` does: the outgoing audio runs
 * on [half] frames past [at], the incoming starts [half] frames before [to]. [rho] is the
 * correlation of the two windows (1 = identical audio: amplitude-linear, no +3 dB bump).
 * [gap] frames of silence go before the incoming audio (repeat-one). [at] < 0 = right now.
 * [trim] is the output gain the crossfade ramps to, which then glides back to 1 over [glide]
 * frames (a landing's level match, saics.seams); 0 = leave a running glide alone (a jump).
 * Immutable; created by the scheduler, handed to the render thread through [Renderer.pending].
 */
class Instruction(
  val from: Int,
  val at: Int,
  val toSlot: Int,
  val to: Int,
  val half: Int,
  val rho: Double = 0.0,
  val gap: Int = 0,
  val tag: Int = 0, // what it is, for the scheduler's bookkeeping (jump, version, track, ...)
  val trim: Float = 1f,
  val glide: Int = 0,
)

/** A song loaded for playback; the scheduler fills slots, the renderer only reads them. */
class Slot {
  @Volatile var pcm: Pcm? = null
  @Volatile var gain = 1f // linear, from gain_db (may exceed 1; the output limiter catches peaks)
}

/**
 * The render core, run on the audio thread. It plays the current slot linearly and executes
 * the pending [Instruction] sample-accurately. No allocations, locks, logging or JNI here
 * (hard rule 9); all hand-over is through volatile fields and one [AtomicReference].
 * If no instruction arrives in time, playback simply continues: a late decision never gaps.
 */
class Renderer(val slots: Array<Slot>) {
  val pending = AtomicReference<Instruction?>(null)

  // Published for the scheduler / UI (written once per block).
  @Volatile var slot = -1
    private set
  @Volatile var frame = 0
    private set
  @Volatile var executed = 0 // instructions executed so far
    private set
  @Volatile var armedSlot = -1 // slot an armed/running instruction will use
    private set
  @Volatile var atEnd = false // the current song ran out with nothing to follow
    private set
  @Volatile var starved = 0 // frames of silence because decoding fell behind playback
    private set

  // Controls (written by other threads).
  @Volatile var playing = false
  @Volatile var duck = 1f
  @Volatile var hold = 1f // 0 while a hand is on the record (Now Playing)
  @Volatile var vinylOn = false
  @Volatile var vinylComp = 1f
  /** The [Sound] playing, by its place in [Sounds.make]; -1 for the song as it is. */
  @Volatile var sound = -1
  /** Speed (Round 3): song frames per output frame; plain varispeed, pitch and tempo together. */
  @Volatile var rate = 1f

  /** Effective output level after the pause/resume ramp (the play thread parks at 0). */
  var fade = 0f
    private set

  private var cur = -1
  private var pos = 0
  private var armed: Instruction? = null
  private var starvedFrames = 0
  // crossfade state
  private var xf: Instruction? = null
  private var xfK = 0
  private var xfFromPos = 0
  private var xfToPos = 0
  private var gapLeft = 0
  private var wet = 0f
  private var duckNow = 1f
  // landing trim
  private var trimNow = 1.0
  private var trimTarget = 1.0
  private var trimDelta = 0.0
  private var trimK = 0
  private var glideMul = 1.0
  private var glideLeft = 0
  private val sounds = Sounds.make(ENGINE_RATE.toDouble()).toTypedArray()
  private val soundLevel = Array(sounds.size) { i -> Level(ENGINE_RATE.toDouble(), Speed.ALL.first { it.sound == i }.levelDb) }
  private val soundWet = FloatArray(sounds.size) // how much of each is heard; what's left of 1 is the song
  private var soundsHeard = false
  private var levelFor: Pcm? = null // the song the levels are set for, and what was known of it
  private var levelDb: FloatArray? = null
  private val vinylL = Vinyl(ENGINE_RATE.toDouble(), 0x5A1C5L)
  private val vinylR = Vinyl(ENGINE_RATE.toDouble(), 0x7E57L)

  /** Fills [out] (interleaved stereo) with [frames] frames. */
  fun render(out: FloatArray, frames: Int) {
    val speed = rate.toDouble().coerceIn(MIN_RATE, MAX_RATE)
    arm((frames * speed).toInt() + 2) // the song frames this block can read, and the read-head's one ahead
    val fadeStep = 1f / (FADE_S * ENGINE_RATE)
    val wetStep = 1f / (VINYL_XFADE_S * ENGINE_RATE)
    val target = if (playing) 1f else 0f
    val vinylTarget = if (vinylOn) 1f else 0f
    val soundNow = sound
    for (i in 0 until frames) {
      // Speed: the read-head moves [speed] song frames per output frame, between song frames
      // headL/R (heard last) and aheadL/R (read when needed). At 1 it reads each frame once.
      frac += speed
      while (frac >= 1.0) {
        if (!aheadRead) source()
        headL = srcL
        headR = srcR
        aheadRead = false
        frac -= 1.0
      }
      var l = headL
      var r = headR
      if (frac > 0.0) {
        if (!aheadRead) {
          source()
          aheadL = srcL
          aheadR = srcR
          aheadRead = true
        }
        val t = frac.toFloat()
        l += (aheadL - headL) * t
        r += (aheadR - headR) * t
      }
      // The sound: 200 ms from the song to it, back, or from one to another (each keeps its own share).
      if (soundsHeard || soundNow >= 0) {
        val song = if (cur >= 0) slots[cur].pcm else null
        val db = song?.soundDb
        if (db != null && (song !== levelFor || db !== levelDb)) { // another song, or it has just been measured
          for (k in sounds.indices) if (song !== levelFor) soundLevel[k].song(db[k]) else soundLevel[k].know(db[k])
          levelFor = song
          levelDb = db
        }
        var dry = 1f
        var wl = 0f
        var wr = 0f
        soundsHeard = false
        for (k in sounds.indices) {
          val had = soundWet[k]
          val share = if (k == soundNow) minOf(1f, had + wetStep) else maxOf(0f, had - wetStep)
          if (share == 0f) {
            if (had > 0f) {
              soundWet[k] = 0f
              sounds[k].reset()
              soundLevel[k].reset(db?.get(k) ?: Float.NaN)
            }
            continue
          }
          soundWet[k] = share
          soundsHeard = true
          val s = sounds[k]
          s.process(l.toDouble(), r.toDouble())
          val g = share * soundLevel[k].gain(l.toDouble(), r.toDouble(), s.l, s.r).toFloat()
          wl += s.l.toFloat() * g
          wr += s.r.toFloat() * g
          dry -= share
        }
        dry = maxOf(0f, dry)
        l = l * dry + wl
        r = r * dry + wr
      } else if (levelFor != null) { // no sound: let go of the song, it is most of the app's memory
        levelFor = null
        levelDb = null
      }
      // Vinyl (versions.py chain) with a 200 ms dry/wet crossfade.
      if (wet != vinylTarget) {
        wet = if (wet < vinylTarget) minOf(vinylTarget, wet + wetStep) else maxOf(vinylTarget, wet - wetStep)
        if (wet == 0f) {
          vinylL.reset(); vinylR.reset()
        }
      }
      if (wet > 0f) {
        val vl = vinylL.process(l.toDouble()).toFloat() * vinylComp
        val vr = vinylR.process(r.toDouble()).toFloat() * vinylComp
        l = l * (1 - wet) + vl * wet
        r = r * (1 - wet) + vr * wet
      }
      // Pause/resume ramp, ducking, and a soft limiter for boosted (quiet) songs.
      fade = if (fade < target) minOf(target, fade + fadeStep) else maxOf(target, fade - fadeStep)
      duckNow += (duck * hold - duckNow) * 0.0005f
      val g = fade * duckNow
      out[2 * i] = limit(l * g)
      out[2 * i + 1] = limit(r * g)
    }
    slot = cur
    frame = pos
    starved = starvedFrames
  }

  // The read-head (Speed). srcL/R: the song frame [source] produced last.
  private var frac = 0.0
  private var headL = 0f
  private var headR = 0f
  private var aheadL = 0f
  private var aheadR = 0f
  private var aheadRead = false
  private var srcL = 0f
  private var srcR = 0f

  /** The next song frame into srcL/R: gap silence, a crossfade, or the current song, with the landing trim. */
  private fun source() {
    // 1. An armed instruction starts exactly half a crossfade before its seam.
    if (xf == null && gapLeft == 0) {
      val ins = armed
      if (ins != null && (ins.at < 0 || pos >= ins.at - ins.half)) start(ins)
    }
    // 2. Produce one frame.
    var l = 0f
    var r = 0f
    val x = xf
    if (gapLeft > 0) {
      if (--gapLeft == 0) finishGap()
    } else if (x != null) {
      val n = 2 * x.half
      val th = (xfK + 0.5) / n * (PI / 2)
      val norm = sqrt(1.0 + x.rho * sin(2 * th))
      val fo = (cos(th) / norm).toFloat()
      val fi = (sin(th) / norm).toFloat()
      val a = slots[x.from]
      val b = slots[x.toSlot]
      l = sampleL(a, xfFromPos) * a.gain * fo + sampleL(b, xfToPos) * b.gain * fi
      r = sampleR(a, xfFromPos) * a.gain * fo + sampleR(b, xfToPos) * b.gain * fi
      xfFromPos++
      xfToPos++
      if (++xfK >= n) {
        cur = x.toSlot
        pos = xfToPos
        xf = null
        finished()
      }
    } else if (cur >= 0) {
      val s = slots[cur]
      val p = s.pcm
      if (p != null && pos < p.frames) {
        l = p.left(pos) * s.gain
        r = p.right(pos) * s.gain
        pos++
      } else {
        atEnd = p != null && p.complete
        if (p != null && !p.complete) starvedFrames++
      }
    }
    // Landing trim: to its level across the crossfade, then home to the song's own level.
    if (trimK > 0) {
      trimNow += trimDelta
      if (--trimK == 0) trimNow = trimTarget
    } else if (glideLeft > 0) {
      trimNow *= glideMul
      if (--glideLeft == 0) trimNow = 1.0
    }
    val trimGain = trimNow.toFloat()
    srcL = l * trimGain
    srcR = r * trimGain
  }

  /** An instruction has taken effect. The scheduler reads these from another thread: it must
   *  never see it counted without the new position, nor "not armed" without it counted, or it
   *  takes the instruction for dropped and issues it again. */
  private fun finished() {
    frame = pos
    slot = cur
    executed++
    armedSlot = -1
  }

  private fun start(ins: Instruction) {
    armed = null
    if (ins.trim > 0f) {
      trimTarget = ins.trim.toDouble()
      trimK = maxOf(1, 2 * ins.half)
      trimDelta = (trimTarget - trimNow) / trimK
      glideLeft = ins.glide
      glideMul = if (ins.glide > 0) Math.pow(1.0 / trimTarget, 1.0 / ins.glide) else 1.0
    }
    val late = if (ins.at < 0) 0 else maxOf(0, pos - (ins.at - ins.half))
    if (ins.gap > 0) {
      gapLeft = ins.gap
      xf = null
      pendingAfterGap = ins
      return
    }
    if (ins.half <= 0 || cur < 0) {
      cur = ins.toSlot
      pos = ins.to + late
      finished()
      return
    }
    xf = ins
    xfK = 0
    xfFromPos = pos
    xfToPos = ins.to - ins.half + late
    if (xfToPos < 0) xfToPos = 0
  }

  private var pendingAfterGap: Instruction? = null

  private fun finishGap() {
    val ins = pendingAfterGap ?: return
    pendingAfterGap = null
    cur = ins.toSlot
    pos = ins.to
    finished()
  }

  /** Take the pending instruction once it is due within the next block (it can no longer change). */
  private fun arm(frames: Int) {
    val p = pending.get() ?: return
    if (armed != null || xf != null || gapLeft > 0) return
    if (p.from != cur && !(p.at < 0)) {
      pending.compareAndSet(p, null) // stale: written for a song that is no longer playing
      return
    }
    if (p.at < 0 || pos + frames + ARM_AHEAD >= p.at - p.half) {
      armedSlot = p.toSlot // before it leaves pending, so that it's never seen as neither
      if (pending.compareAndSet(p, null)) {
        armed = p
        atEnd = false
      } else {
        armedSlot = -1
      }
    }
  }

  private fun sampleL(s: Slot, f: Int): Float {
    val p = s.pcm ?: return 0f
    return if (f in 0 until p.frames) p.left(f) else 0f
  }

  private fun sampleR(s: Slot, f: Int): Float {
    val p = s.pcm ?: return 0f
    return if (f in 0 until p.frames) p.right(f) else 0f
  }

  private fun limit(x: Float): Float {
    val a = if (x < 0) -x else x
    if (a <= KNEE) return x
    val y = KNEE + (1 - KNEE) * tanh((a - KNEE) / (1 - KNEE)).toFloat()
    return if (x < 0) -y else y
  }

  companion object {
    const val FADE_S = 0.1f
    const val VINYL_XFADE_S = 0.2f
    const val ARM_AHEAD = 512
    const val MIN_RATE = 0.5
    const val MAX_RATE = 2.0
    private const val KNEE = 0.9f
  }
}
