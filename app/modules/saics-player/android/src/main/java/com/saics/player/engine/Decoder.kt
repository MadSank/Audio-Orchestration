package com.saics.player.engine

import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.net.Uri
import java.nio.ByteOrder

/**
 * Decodes a whole song (MediaExtractor + MediaCodec) into a [Pcm] at [ENGINE_RATE], stereo.
 * Mono is duplicated, extra channels dropped, other rates resampled (D15), and the encoder
 * delay (MP3 LAME / AAC priming, when the extractor reports it) trimmed. The [Pcm] is
 * returned as soon as decoding starts; playback may begin while the rest is decoded.
 */
object Decoder {
  /** Why the last [open] returned null, for the log. */
  @Volatile var lastError: String? = null
    private set

  /** The last [open] returned null because the song is over [Pcm.MAX_MINUTES]. */
  @Volatile var lastTooLong = false
    private set

  fun open(context: Context, uri: Uri): Pair<Pcm, () -> Unit>? {
    lastError = null
    lastTooLong = false
    val ex = MediaExtractor()
    try {
      ex.setDataSource(context, uri, null)
    } catch (e: Exception) {
      ex.release()
      lastError = "won't open: $e"
      return null
    }
    val track = (0 until ex.trackCount).firstOrNull {
      ex.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith("audio/") == true
    }
    if (track == null) {
      ex.release()
      lastError = "no audio track"
      return null
    }
    ex.selectTrack(track)
    val format = ex.getTrackFormat(track)
    val durationS = if (format.containsKey(MediaFormat.KEY_DURATION)) format.getLong(MediaFormat.KEY_DURATION) / 1e6 else 600.0
    if (Pcm.tooLong(durationS)) {
      ex.release()
      lastError = "too long: ${(durationS / 60).toInt()} minutes"
      lastTooLong = true
      return null
    }
    val pcm = try {
      Pcm.forSeconds(durationS)
    } catch (e: OutOfMemoryError) {
      ex.release()
      lastError = "out of memory for ${durationS.toInt()} s of audio"
      return null
    }
    return pcm to { run(ex, format, pcm) }
  }

  private fun run(ex: MediaExtractor, format: MediaFormat, pcm: Pcm) {
    val mime = format.getString(MediaFormat.KEY_MIME)!!
    var codec: MediaCodec? = null
    try {
      codec = MediaCodec.createDecoderByType(mime)
      codec.configure(format, null, null, 0)
      codec.start()
      var skip = if (format.containsKey(MediaFormat.KEY_ENCODER_DELAY)) format.getInteger(MediaFormat.KEY_ENCODER_DELAY) else 0
      var channels = format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
      var rate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE)
      var width = PcmIn.S16
      var resampler: Resampler? = if (rate != ENGINE_RATE) Resampler(rate) else null
      val info = MediaCodec.BufferInfo()
      var inputDone = false
      var full = false
      while (!pcm.cancelled && !full) {
        if (!inputDone) {
          val i = codec.dequeueInputBuffer(5000)
          if (i >= 0) {
            val b = codec.getInputBuffer(i)!!
            val n = ex.readSampleData(b, 0)
            if (n < 0) {
              codec.queueInputBuffer(i, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM)
              inputDone = true
            } else {
              codec.queueInputBuffer(i, 0, n, ex.sampleTime, 0)
              ex.advance()
            }
          }
        }
        val o = codec.dequeueOutputBuffer(info, 5000)
        if (o == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
          val f = codec.outputFormat
          channels = f.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
          val newRate = f.getInteger(MediaFormat.KEY_SAMPLE_RATE)
          if (newRate != rate) {
            rate = newRate
            resampler = if (rate != ENGINE_RATE) Resampler(rate) else null
          }
          if (f.containsKey(MediaFormat.KEY_PCM_ENCODING)) {
            val encoding = f.getInteger(MediaFormat.KEY_PCM_ENCODING)
            width = PcmIn.of(encoding) ?: throw IllegalStateException("unknown sample format $encoding")
          }
        } else if (o >= 0) {
          val b = codec.getOutputBuffer(o)!!.order(ByteOrder.nativeOrder())
          b.position(info.offset)
          b.limit(info.offset + info.size)
          val step = width.bytes * channels
          val frames = info.size / step
          for (f in 0 until frames) {
            val base = info.offset + f * step
            val l = width.read(b, base)
            val r = if (channels > 1) width.read(b, base + width.bytes) else l
            if (skip > 0) {
              skip--
              continue
            }
            val ok = resampler?.push(l, r, pcm) ?: pcm.put(l, r)
            if (!ok) {
              full = true
              break
            }
          }
          codec.releaseOutputBuffer(o, false)
          if (info.flags and MediaCodec.BUFFER_FLAG_END_OF_STREAM != 0) break
        }
      }
      pcm.failed = pcm.frames == 0 && !pcm.cancelled // opened, but no audio came out
      pcm.complete = true
    } catch (e: Exception) {
      pcm.failed = pcm.frames == 0
      pcm.error = "decoder: $e" // also when it was cut off in the middle
      pcm.complete = true
    } finally {
      try {
        codec?.stop()
      } catch (_: Exception) {
      }
      codec?.release()
      ex.release()
    }
  }
}
