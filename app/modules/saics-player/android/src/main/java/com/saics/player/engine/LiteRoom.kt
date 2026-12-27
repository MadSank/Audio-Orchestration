package com.saics.player.engine

/**
 * Whether a song can be read now on the memory the music shares: decoded and then as floats, about 12
 * bytes a frame. An out-of-memory crash would take the music down with it.
 */
enum class LiteRoom {
  FITS, WAIT, NEVER;

  companion object {
    private const val BYTES_PER_FRAME = 12.0
    private const val SPARE = 1.3
    private const val OURS = 0.9 // the app itself needs the rest, even with nothing playing

    fun bytes(seconds: Double): Double = seconds * ENGINE_RATE * BYTES_PER_FRAME

    fun of(seconds: Double, max: Long, used: Long): LiteRoom {
      val need = bytes(seconds) * SPARE
      return if (need > max * OURS) NEVER else if (need > max - used) WAIT else FITS
    }
  }
}
