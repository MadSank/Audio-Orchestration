package com.saics.player

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadataRetriever
import android.net.Uri
import java.io.ByteArrayOutputStream

/** The picture inside a music file, made small enough for a notification. */
object CoverReader {
  private const val SIDE = 600

  fun jpeg(context: Context, uri: Uri): ByteArray? {
    val file = MediaMetadataRetriever()
    val picture = try {
      file.setDataSource(context, uri)
      file.embeddedPicture
    } finally {
      try { file.release() } catch (e: Exception) { /* nothing left to release */ }
    } ?: return null
    val size = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(picture, 0, picture.size, size)
    var by = 1
    while (maxOf(size.outWidth, size.outHeight) / (by * 2) >= SIDE) by *= 2
    val image = BitmapFactory.decodeByteArray(picture, 0, picture.size, BitmapFactory.Options().apply { inSampleSize = by }) ?: return null
    return ByteArrayOutputStream().also { image.compress(Bitmap.CompressFormat.JPEG, 85, it); image.recycle() }.toByteArray()
  }
}
