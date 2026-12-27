package com.saics.player.engine

import kotlin.math.log10
import kotlin.math.max

/**
 * How much a sound must be turned up or down to be as loud as one song, measured from the decoded song
 * before it plays: five pieces of four seconds, spread over it. Not for the audio thread.
 */
object SoundGain {
  private const val PIECES = 5
  private const val PIECE_S = 4
  private const val SETTLE_S = 0.5 // the sound's own echoes fill up first
  private const val MOST_DB = 12.0

  /** In dB; NaN when it can't be told (silence, or the song was dropped). [gain], [rate]: as it will be played. */
  fun measure(pcm: Pcm, gain: Float, sound: Int, rate: Double): Float {
    val sr = ENGINE_RATE.toDouble()
    val fx = Sounds.make(sr)[sound]
    val ears = Array(4) { KWeight(sr) }
    val frames = pcm.frames
    val need = (PIECE_S * sr * rate).toInt()
    val pieces = if (frames < need * PIECES) 1 else PIECES
    val out = if (pieces == 1) ((frames - 2) / rate).toInt() else (PIECE_S * sr).toInt()
    val settle = if (out > 2 * SETTLE_S * sr) (SETTLE_S * sr).toInt() else 0
    var song = 0.0
    var made = 0.0
    for (p in 0 until pieces) {
      val from = if (pieces == 1) 0 else max(0, ((2 * p + 1) / (2.0 * pieces) * frames - need / 2.0).toInt())
      for (t in 0 until out) {
        if (t and 4095 == 0 && pcm.cancelled) return Float.NaN
        val at = t * rate
        val i = from + at.toInt()
        if (i + 1 >= frames) break
        val f = at - at.toInt()
        val x = (pcm.left(i) * (1 - f) + pcm.left(i + 1) * f) * gain
        val y = (pcm.right(i) * (1 - f) + pcm.right(i + 1) * f) * gain
        fx.process(x, y)
        val a = ears[0].process(x)
        val b = ears[1].process(y)
        val c = ears[2].process(fx.l)
        val d = ears[3].process(fx.r)
        if (t >= settle) {
          song += a * a + b * b
          made += c * c + d * d
        }
      }
    }
    if (song / max(1, pieces * out) < 1e-8 || made <= 0.0) return Float.NaN
    return (10 * log10(song / made)).coerceIn(-MOST_DB, MOST_DB).toFloat()
  }
}
