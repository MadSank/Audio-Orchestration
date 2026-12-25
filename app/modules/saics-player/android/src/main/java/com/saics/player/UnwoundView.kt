package com.saics.player

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.SurfaceTexture
import android.view.GestureDetector
import android.view.MotionEvent
import android.view.ScaleGestureDetector
import android.view.TextureView
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

/** A window onto the unwinding record (UnwoundStage). Drawn only while [showing], on screen and awake. */
@SuppressLint("ViewConstructor")
class UnwoundView(context: Context, appContext: AppContext) : ExpoView(context, appContext), TextureView.SurfaceTextureListener {
  val onFail by EventDispatcher()
  val onFirst by EventDispatcher()

  private val texture = TextureView(context)
  private val window = UnwoundStage.Window(
    onFirst = { texture.animate().alpha(1f).setDuration(300).start(); onFirst(mapOf<String, Any>()) },
    onFail = { onFail(mapOf<String, Any>()) },
  )
  private var awake = false

  var showing = true
    set(v) { field = v; settle() }
  var touch = false
  var ask: UnwoundStage.Ask
    get() = window.ask
    set(v) { window.ask = v }

  init {
    texture.alpha = 0f
    texture.isOpaque = false
    texture.surfaceTextureListener = this
    addView(texture, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  private fun settle() = if (showing && awake && isAttachedToWindow) UnwoundStage.show(context, window) else UnwoundStage.hide(window)

  override fun onWindowVisibilityChanged(visibility: Int) {
    super.onWindowVisibilityChanged(visibility)
    awake = visibility == VISIBLE
    settle()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    settle()
  }

  override fun onDetachedFromWindow() {
    super.onDetachedFromWindow()
    UnwoundStage.hide(window)
  }

  override fun onSurfaceTextureAvailable(t: SurfaceTexture, w: Int, h: Int) = UnwoundStage.surface(window, t, w, h, resources.displayMetrics.density)
  override fun onSurfaceTextureSizeChanged(t: SurfaceTexture, w: Int, h: Int) = UnwoundStage.surface(window, t, w, h, resources.displayMetrics.density)
  override fun onSurfaceTextureUpdated(t: SurfaceTexture) {}
  override fun onSurfaceTextureDestroyed(t: SurfaceTexture): Boolean {
    UnwoundStage.gone(window, t) // it lets go of the texture itself, once it has stopped drawing on it
    return false
  }

  // ── drag to look round, pinch to go in or out, tap for the whole song ───────
  private val dp = resources.displayMetrics.density
  private val taps = GestureDetector(context, object : GestureDetector.SimpleOnGestureListener() {
    override fun onDown(e: MotionEvent) = true
    override fun onSingleTapUp(e: MotionEvent): Boolean {
      UnwoundStage.flip()
      return true
    }
    override fun onScroll(a: MotionEvent?, b: MotionEvent, dx: Float, dy: Float): Boolean {
      if (b.pointerCount == 1) UnwoundStage.turn(-dx / dp, -dy / dp)
      return true
    }
  }).apply { setIsLongpressEnabled(false) }
  private val pinch = ScaleGestureDetector(context, object : ScaleGestureDetector.SimpleOnScaleGestureListener() {
    override fun onScale(d: ScaleGestureDetector): Boolean {
      UnwoundStage.pinch(d.scaleFactor)
      return true
    }
  })

  @SuppressLint("ClickableViewAccessibility") // the screen's own buttons do all of this for TalkBack
  override fun onTouchEvent(e: MotionEvent): Boolean {
    if (!touch) return false
    when (e.actionMasked) {
      MotionEvent.ACTION_DOWN -> {
        parent?.requestDisallowInterceptTouchEvent(true)
        UnwoundStage.hold(true)
      }
      MotionEvent.ACTION_UP, MotionEvent.ACTION_CANCEL -> UnwoundStage.hold(false)
    }
    pinch.onTouchEvent(e)
    taps.onTouchEvent(e)
    return true
  }
}
