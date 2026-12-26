package com.saics.player

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.SurfaceTexture
import android.graphics.Typeface
import android.hardware.display.DisplayManager
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLSurface
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.Process
import android.provider.Settings
import android.util.Log
import android.view.Choreographer
import android.view.Display
import com.saics.player.engine.ENGINE_RATE
import com.saics.player.engine.Engine
import com.saics.player.engine.Pace
import com.saics.player.engine.Pcm
import com.saics.player.engine.Pulse
import com.saics.player.engine.Unwound
import com.saics.player.engine.UnwoundRig
import java.lang.ref.WeakReference
import java.util.concurrent.Executors
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.exp
import kotlin.math.roundToInt
import kotlin.math.sqrt

/**
 * One drawing thread and one record for the whole app: the screens' views (UnwoundView) are windows onto
 * it, and only the one in front is drawn. So the record keeps turning from one screen to the next, and
 * the phone holds one copy of it. It only reads the player: nothing here runs on, or waits for, the
 * audio thread.
 */
object UnwoundStage {
  /** What a screen asks for. Immutable: a view hands over a new one when something changes. */
  data class Ask(
    val dial: Boolean = false, val x: Float = 0f, val y: Float = 0f, val r: Float = 200f, val turn: Float? = null,
    val rise: Float = 0.24f, val black: Boolean = false, val title: String = "", val line: String = "",
    val words: Boolean = false,
  )

  class Window(val onFirst: () -> Unit, val onFail: () -> Unit) {
    var texture: SurfaceTexture? = null
    var surface: EGLSurface? = null
    var w = 0
    var h = 0
    var density = 1f
    @Volatile var ask = Ask()
    var drawn = false
  }

  private val thread = HandlerThread("saics-unwound", Process.THREAD_PRIORITY_DISPLAY).apply { start() }
  private val on = Handler(thread.looper)
  private val main = Handler(Looper.getMainLooper())
  private val builder = Executors.newSingleThreadExecutor {
    Thread({ Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND); it.run() }, "saics-unwound-build")
  }

  private var display: EGLDisplay? = null
  private var context: EGLContext? = null
  private var config: EGLConfig? = null
  private var idle: EGLSurface? = null
  private var scene: UnwoundScene? = null
  @Volatile private var broken = false
  private var serif: Typeface? = null
  private var narrow: Typeface? = null

  private var app: Context? = null
  private var screen: Display? = null

  private var front: Window? = null
  private var rig = UnwoundRig()
  private val pulse = Pulse()

  // ── called from the views (main thread) ─────────────────────────────────────

  fun show(ctx: Context, w: Window) = post(w) {
    if (scene == null) start(ctx.applicationContext)
    if (front === w) return@post
    placed = false // the song went on meanwhile: that's no jump
    if (System.nanoTime() - lastFrame > 500_000_000L) rig.cut() // nobody was looking: no camera travel to watch
    front = w
    rig.calm = Settings.Global.getFloat(ctx.contentResolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f
    rig.held = false
    lastFrame = 0
    looked = 0
    Choreographer.getInstance().removeFrameCallback(tick)
    Choreographer.getInstance().postFrameCallback(tick)
  }

  fun hide(w: Window) = post(w) { if (front === w) rest() }

  fun surface(w: Window, t: SurfaceTexture, width: Int, height: Int, density: Float) = post(w) {
    drop(w)
    // Drawn at about two pixels a point: more can't be seen in lines of light, and costs heat.
    val k = minOf(1f, 2f / density)
    w.density = density * k
    w.w = maxOf(2, (width * k).roundToInt())
    w.h = maxOf(2, (height * k).roundToInt())
    t.setDefaultBufferSize(w.w, w.h)
    w.texture = t
    w.drawn = false
  }

  fun gone(w: Window, t: SurfaceTexture) {
    on.post {
      if (w.texture === t) {
        drop(w)
        w.texture = null
      }
      t.release()
    }
  }

  fun turn(dx: Float, dy: Float) { on.post { rig.turnX += dx * 0.009; rig.turnY = (rig.turnY + dy * 0.006).coerceIn(-1.3, 1.3) } }
  fun hold(yes: Boolean) { on.post { rig.held = yes; if (!yes) zoomTo = Math.round(rig.zoom).toDouble() } }
  fun pinch(by: Float) { on.post { rig.zoom = (rig.zoom - Math.log(by.toDouble()) * 1.6).coerceIn(0.0, 2.0); zoomTo = rig.zoom } }
  /** Beside the strand, or the whole song. */
  fun flip() { on.post { zoomTo = if (zoomTo > 1.5) 1.0 else 2.0 } }

  /** For "Report a problem": how it is drawing. */
  val note get() = listOf(state, trouble).filter { it.isNotEmpty() }.joinToString("; ")
  @Volatile private var state = "not used"
  @Volatile private var trouble = ""

  // ── the drawing thread ──────────────────────────────────────────────────────

  private fun post(w: Window, f: () -> Unit) {
    if (broken) {
      main.post(w.onFail)
      return
    }
    on.post {
      if (broken) return@post
      try {
        f()
      } catch (e: Throwable) {
        fail(w, e)
      }
    }
  }

  private fun fail(w: Window?, e: Throwable) {
    broken = true
    state = "can't draw: ${e.message?.take(120)}"
    Log.w("SaicsUnwound", "falling back to the plain record", e)
    rest()
    w?.let { main.post(it.onFail) }
  }

  private fun rest() {
    front = null
    placed = false
    look = null // don't keep a song's sound in memory
    Choreographer.getInstance().removeFrameCallback(tick)
  }

  private fun start(ctx: Context) {
    app = ctx
    screen = (ctx.getSystemService(Context.DISPLAY_SERVICE) as? DisplayManager)?.getDisplay(Display.DEFAULT_DISPLAY)
    val d = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
    check(EGL14.eglInitialize(d, null, 0, null, 0)) { "no EGL" }
    val found = arrayOfNulls<EGLConfig>(1)
    val n = IntArray(1)
    val want = intArrayOf(
      EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8, EGL14.EGL_ALPHA_SIZE, 8,
      EGL14.EGL_RENDERABLE_TYPE, 0x40, EGL14.EGL_SURFACE_TYPE, EGL14.EGL_WINDOW_BIT or EGL14.EGL_PBUFFER_BIT, EGL14.EGL_NONE,
    )
    check(EGL14.eglChooseConfig(d, want, 0, found, 0, 1, n, 0) && n[0] > 0) { "no OpenGL ES 3" }
    val c = EGL14.eglCreateContext(d, found[0], EGL14.EGL_NO_CONTEXT, intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 3, EGL14.EGL_NONE), 0)
    check(c != null && c != EGL14.EGL_NO_CONTEXT) { "no OpenGL ES 3 context" }
    val p = EGL14.eglCreatePbufferSurface(d, found[0], intArrayOf(EGL14.EGL_WIDTH, 1, EGL14.EGL_HEIGHT, 1, EGL14.EGL_NONE), 0)
    check(EGL14.eglMakeCurrent(d, p, p, c)) { "no current context" }
    display = d
    context = c
    config = found[0]
    idle = p
    serif = font(ctx, "ShipporiMincho-ExtraBold")
    narrow = font(ctx, "ArchivoNarrow-SemiBold")
    val s = UnwoundScene()
    val round = Unwound.shape(64, emptyList())
    rig.shapes[0] = round
    s.shape(0, round)
    s.shape(1, round)
    s.strands(0, Unwound.idle())
    fill[0] = 1.0
    s.label(0, labelArt("", ""))
    scene = s
  }

  private fun font(ctx: Context, name: String): Typeface =
    try { Typeface.createFromAsset(ctx.assets, "fonts/$name.ttf") } catch (e: RuntimeException) { Typeface.DEFAULT_BOLD }

  private fun drop(w: Window) {
    val s = w.surface ?: return
    val d = display ?: return
    EGL14.eglMakeCurrent(d, idle, idle, context)
    EGL14.eglDestroySurface(d, s)
    w.surface = null
  }

  private var missed = 0 // frames in a row that couldn't be drawn
  private var rebuilt = 0L

  /**
   * A frame that couldn't be drawn. One is a window on its way out; the graphics being lost (the
   * driver started again), or a second of misses, and everything on them is made anew. If that
   * doesn't last a minute, this phone gets the plain record.
   */
  private fun missed(w: Window) {
    val error = EGL14.eglGetError()
    if (error != EGL14.EGL_CONTEXT_LOST && ++missed < 60) {
      if (missed % 10 == 0) drop(w) // a fresh window surface may do
      return
    }
    val now = System.nanoTime()
    check(rebuilt == 0L || now - rebuilt > 60_000_000_000L) { "graphics lost again: 0x${error.toString(16)}" }
    rebuilt = now
    missed = 0
    trouble = "graphics rebuilt after 0x${error.toString(16)}"
    val d = display ?: return
    EGL14.eglMakeCurrent(d, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
    w.surface?.let { EGL14.eglDestroySurface(d, it) }
    w.surface = null
    idle?.let { EGL14.eglDestroySurface(d, it) }
    context?.let { EGL14.eglDestroyContext(d, it) }
    scene = null
    rig = UnwoundRig().also { it.calm = rig.calm; it.zoom = rig.zoom }
    fill.fill(0.0)
    filled[0] = true
    filled[1] = false
    shown = ""
    building = ""
    ready = null
    grid = null
    whole = false
    placed = false
    titled = "" to ""
    looked = 0
    start(app ?: return)
  }

  private val tick = object : Choreographer.FrameCallback {
    override fun doFrame(now: Long) {
      val w = front ?: return
      Choreographer.getInstance().postFrameCallback(this)
      val gap = if (lastFrame == 0L) 0L else now - lastFrame
      // 60 a second while something moves, whatever the screen can do; 30 for a record that only turns (Pace).
      val slowly = rig.still || (w.ask.dial && w.ask.turn == null)
      if (lastFrame != 0L && gap < (if (slowly) Pace.SLOWLY_MS else Pace.FAST_MS) * 1e6) return
      try {
        if (!rig.still) pace.frame(gap / 1e6, Pace.period(screen?.refreshRate?.toDouble() ?: 60.0, slowly))
        frame(w, now, gap / 1e9)
      } catch (e: Throwable) {
        fail(w, e)
      }
    }
  }

  private var lastFrame = 0L
  private var noted = 0L
  private val pace = Pace()
  private val detail get() = pace.detail
  private var zoomTo = 1.0
  private val wave = ByteArray(UnwoundScene.PAST)
  private val beats = DoubleArray(UnwoundScene.PAST)
  private var beatsDue = 0.0
  private val fill = DoubleArray(2)

  private fun frame(w: Window, now: Long, gap: Double) {
    val s = scene ?: return
    val d = display ?: return
    val t = w.texture ?: return
    // Back from the background, Android gives the view's buffer its full size again and tells nobody:
    // the picture, drawn smaller (surface), would then fill only a corner of it.
    t.setDefaultBufferSize(w.w, w.h)
    val surface = w.surface ?: EGL14.eglCreateWindowSurface(d, config, t, intArrayOf(EGL14.EGL_NONE), 0).also {
      check(it != null && it != EGL14.EGL_NO_SURFACE) { "no window" }
      w.surface = it
    }
    if (!EGL14.eglMakeCurrent(d, surface, surface, context)) return missed(w)
    lastFrame = now
    val dt = gap.coerceIn(0.0, 0.1)
    follow(dt)

    val a = w.ask
    rig.mode = if (a.dial) UnwoundRig.DIAL else UnwoundRig.PLAY
    rig.width = w.w.toDouble()
    rig.height = w.h.toDouble()
    rig.dialX = (a.x * w.density).toDouble()
    rig.dialY = (a.y * w.density).toDouble()
    rig.dialR = (a.r * w.density).toDouble()
    rig.turned = a.turn?.toDouble()
    rig.rise = a.rise.toDouble()
    if (!rig.held) rig.zoom += (zoomTo - rig.zoom) * (1 - exp(-dt * 4))
    if (a.title != titled.first || a.line != titled.second) {
      titled = a.title to a.line
      s.label(rig.goal, labelArt(a.title, a.line))
    }
    for (i in 0..1) if (filled[i]) fill[i] = (fill[i] + dt / 1.4).coerceAtMost(1.0)
    rig.step(dt)

    s.size(even(w.w * detail), even(w.h * detail))
    val strands = if (detail > 0.85) 72 else if (detail > 0.65) 54 else 36
    s.draw(rig, wave, fill, strands, w.w, w.h, a.black)
    if (!EGL14.eglSwapBuffers(d, surface)) return missed(w)
    missed = 0
    if (now - noted > 1_000_000_000L) {
      noted = now
      state = "%.2f of the time a frame should take, detail %.2f".format(pace.usual, detail)
    }
    if (!w.drawn) {
      w.drawn = true
      main.post(w.onFirst)
    }
  }

  private fun even(x: Double) = maxOf(2, (x / 2).roundToInt() * 2)

  // ── the song ────────────────────────────────────────────────────────────────

  private var look: Engine.Look? = null
  private var looked = 0L
  private var shown = "" // the song whose shape is up
  private var grid: Unwound.Grid? = null
  @Volatile private var building = ""
  private val filled = BooleanArray(2) { it == 0 }
  private var whole = false // its strands were made from all of it
  private var place = 0.0 // the song's frame, run on between the player's reports
  private var titled = "" to ""

  private class Built(val id: String, val grid: Unwound.Grid, val shape: Unwound.Shape?, val strands: ByteArray?)
  private var ready: Built? = null

  private fun follow(dt: Double) {
    val engine = PlaybackService.instance?.player?.engine
    val now = System.nanoTime()
    if (now - looked > 400_000_000L) {
      looked = now
      look = engine?.look()
      look?.let { ask(it) }
    }
    ready?.let { if (rig.settled) { take(it); ready = null } }
    val l = look
    val g = grid
    val r = engine?.renderer
    rig.playing = r?.playing == true
    rig.idle = l == null
    rig.rate = r?.rate?.toDouble() ?: 1.0
    rig.wants[UnwoundRig.FOREVER] = engine?.forever == true
    rig.wants[UnwoundRig.VINYL] = engine?.vinylWanted == true
    rig.wants[UnwoundRig.SLOW] = rig.rate < 0.98
    rig.wants[UnwoundRig.FAST] = rig.rate > 1.02
    rig.wants[UnwoundRig.WORDS] = front?.ask?.words == true
    rig.ahead = null
    if (r == null || l == null || g == null || l.id != shown) {
      beatsOn(0.0, dt)
      return
    }
    val f = r.frame.toDouble()
    if (rig.playing) place += dt * ENGINE_RATE * rig.rate
    val off = f - place
    if (abs(off) > LEAP_S * ENGINE_RATE) {
      if (placed) rig.jumped(rig.head, g.at(f.toInt()) / g.bars)
      place = f
    } else {
      place += off * (1 - exp(-dt * 6))
    }
    placed = true
    rig.head = g.at(place.toInt()) / g.bars
    engine.comingJump()?.let { j ->
      val from = g.at(j.at)
      rig.ahead = doubleArrayOf(from / g.bars, g.at(j.to) / g.bars, from - g.at(place.toInt()))
    }
    beatsOn(if (rig.playing && !rig.calm) lows(l.pcm, place.toInt()) else 0.0, dt)
  }

  private var placed = false

  /** The beat now, and the last two seconds of it running out along the song. */
  private fun beatsOn(level: Double, dt: Double) {
    rig.beat = pulse.next(level, dt)
    beatsDue += dt * 60
    while (beatsDue >= 1) {
      beatsDue--
      System.arraycopy(beats, 0, beats, 1, beats.size - 1)
      beats[0] = rig.beat
    }
    for (i in beats.indices) wave[i] = (beats[i] * 235).coerceAtMost(255.0).toInt().toByte()
  }

  /** How loud the low notes are here: a gentle low-pass over the last 46 ms. */
  private fun lows(p: Pcm, at: Int): Double {
    var y = 0.0
    var z = 0.0
    var sum = 0.0
    val from = at - 2048
    var f = from
    while (f < at) {
      val x = if (f in 0 until p.frames) (p.left(f) + p.right(f)) * 0.5 else 0.0
      y += (x - y) * LOW_K
      z += (y - z) * LOW_K
      sum += z * z
      f += 4
    }
    return sqrt(sum / 512)
  }

  /** Makes a new song's shape at once, and its strands when it has been decoded. */
  private fun ask(l: Engine.Look) {
    val done = l.pcm.complete
    if (l.id == shown && (whole || !done)) return
    val key = l.id + if (done) "|all" else ""
    if (building == key || ready?.id == l.id && !done) return
    building = key
    val fresh = l.id != shown
    // Only what it needs: a song waiting its turn here must not keep its sound in memory for nothing.
    val sound = if (done) WeakReference(l.pcm) else null
    val id = l.id
    val bars = l.bars
    val jumps = l.jumps
    val length = l.pcm.length
    builder.execute {
      if (building != key) return@execute // skipped already
      try {
        val g = Unwound.grid(bars, length)
        val shape = if (fresh) Unwound.shape(g.bars, Unwound.mates(jumps, g.shift, g.bars)) else null
        val strands = sound?.get()?.let { p -> Unwound.spectrum(g) { f -> if (f in 0 until p.frames) (p.left(f) + p.right(f)) * 0.5f else 0f } }
        on.post { if (building == key) ready = Built(id, g, shape, strands) }
      } catch (e: Throwable) { // out of memory, most likely: the shape before stays, the music plays on
        trouble = "no shape: $e".take(120)
        Log.w("SaicsUnwound", "no shape for this song", e)
      }
    }
  }

  private fun take(b: Built) {
    val s = scene ?: return
    val first = b.id != shown
    if (first) {
      val i = if (shown.isEmpty()) 0 else 1 - rig.goal
      rig.shapes[i] = b.shape
      b.shape?.let { s.shape(i, it) }
      fill[i] = 0.0
      filled[i] = false
      val was = shown
      shown = b.id
      whole = false
      placed = false
      rig.goal = i
      s.label(i, labelArt(titled.first, titled.second))
      if (was.isNotEmpty()) rig.changed()
    } // else the shape that is up stays: only its strands are new
    grid = b.grid
    b.strands?.let {
      s.strands(rig.goal, it)
      filled[rig.goal] = true
      whole = true
    }
  }

  /** The red label: the song's title and its tempo and key. */
  private fun labelArt(title: String, line: String): Bitmap {
    val size = 768
    val b = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
    val c = Canvas(b)
    c.drawColor(0xFFF0482A.toInt())
    val p = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG)
    p.color = 0xFFFFF3DF.toInt()
    p.textAlign = Paint.Align.CENTER
    fun write(text: String, face: Typeface?, big: Float, small: Float, y: Float) {
      if (text.isEmpty()) return
      p.typeface = face
      p.textSize = big
      val room = size * 0.80f
      val w = p.measureText(text)
      if (w > room) p.textSize = maxOf(small, big * room / w)
      var t = text
      while (t.length > 1 && p.measureText(t) > room) t = t.dropLast(2).trimEnd() + "…"
      c.drawText(t, size / 2f, y, p)
    }
    write("SAICS", serif, 126f, 126f, 296f)
    write(title, serif, 48f, 30f, 522f)
    write(line, narrow, 30f, 24f, 574f)
    p.style = Paint.Style.STROKE
    p.strokeWidth = 4f
    c.drawCircle(size / 2f, size / 2f, size * 0.474f, p)
    return b
  }

  private const val LEAP_S = 0.6 // further than this in one frame is a jump or a seek
  private val LOW_K = 1 - exp(-2 * PI * 110 * 4 / ENGINE_RATE)
}
