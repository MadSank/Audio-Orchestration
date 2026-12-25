package com.saics.player.engine

import kotlin.math.ceil

/** A phone that can't keep up draws a smaller picture with fewer strands, before it stutters (UnwoundStage). */
class Pace {
  /** 1: all of it, down to 0.55 on a slow phone. */
  var detail = 1.0
    private set
  /** How long a frame takes, beside what it's meant to. */
  var usual = 1.0
    private set
  private var steady = 0

  /** A frame came [ms] after the last one, where [wanted] was meant ([period]). */
  fun frame(ms: Double, wanted: Double) {
    if (ms <= 0 || ms > 90) return // not a slow phone: nothing was being drawn
    usual += (ms / wanted - usual) * 0.04
    if (++steady < 45 || usual <= SLOW || detail < 0.56) return
    detail -= 0.15
    steady = 0
    usual = 1.0
  }

  companion object {
    private const val SLOW = 1.26
    const val FAST_MS = 14.0 // about 60 a second, whatever the screen can do
    const val SLOWLY_MS = 30.0 // about 30, for a record that only turns

    /** How far apart frames come on a screen of [hz]: whole refreshes, no closer than the limit. */
    fun period(hz: Double, slowly: Boolean): Double {
      val one = 1000 / (if (hz >= 24) hz else 60.0)
      return ceil((if (slowly) SLOWLY_MS else FAST_MS) / one) * one
    }
  }
}
