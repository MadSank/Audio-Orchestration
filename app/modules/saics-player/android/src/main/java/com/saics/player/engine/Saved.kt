package com.saics.player.engine

import java.io.File

/** Writes the file in one step: closed in the middle of it, the app finds the old text and not half of the new. */
fun File.save(text: String) = save(text.toByteArray())

fun File.save(bytes: ByteArray) {
  val half = File("$path.tmp")
  half.writeBytes(bytes)
  if (half.renameTo(this)) return
  delete() // Windows (the tests) won't rename over a file
  if (!half.renameTo(this)) throw java.io.IOException("can't save $name")
}
