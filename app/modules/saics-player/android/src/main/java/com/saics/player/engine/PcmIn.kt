package com.saics.player.engine

import java.nio.ByteBuffer

/**
 * One sample from a decoder's output, whatever its width (Android's `AudioFormat.ENCODING_PCM_*`).
 * Most songs come out as 16 bit; a 24-bit WAV may not, and read as 16 bit it is loud noise.
 */
internal enum class PcmIn(private val encoding: Int, val bytes: Int) {
  S16(2, 2) { override fun read(b: ByteBuffer, at: Int) = b.getShort(at) / 32768f },
  U8(3, 1) { override fun read(b: ByteBuffer, at: Int) = ((b.get(at).toInt() and 0xFF) - 128) / 128f },
  FLOAT(4, 4) { override fun read(b: ByteBuffer, at: Int) = b.getFloat(at) },
  S24(21, 3) {
    override fun read(b: ByteBuffer, at: Int) =
      ((b.get(at).toInt() and 0xFF) or ((b.get(at + 1).toInt() and 0xFF) shl 8) or (b.get(at + 2).toInt() shl 16)) / 8388608f
  },
  S32(22, 4) { override fun read(b: ByteBuffer, at: Int) = b.getInt(at) / 2147483648f }, ;

  /** The sample at byte [at], -1..1. [b] must be in the machine's byte order (little-endian). */
  abstract fun read(b: ByteBuffer, at: Int): Float

  companion object {
    /** Null for a width Android has added since. */
    fun of(encoding: Int): PcmIn? = entries.firstOrNull { it.encoding == encoding }
  }
}
