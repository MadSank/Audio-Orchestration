package com.saics.player.engine

import java.io.File
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executor

/**
 * The covers inside the music files, for the notification and the lock screen. Nothing is looked up
 * online: Apple's terms allow its covers only beside a link to its store (2026-12-22). [read] gives a
 * song's picture as a small JPEG, or null; [work] runs it off the main thread, once per song, and
 * [arrived] says that there is something new to show. The copies are in the app's cache, for this run.
 */
class FileCovers(private val dir: File, private val work: Executor, private val read: (String) -> ByteArray?, private val arrived: () -> Unit) {
  private val asked = ConcurrentHashMap.newKeySet<String>()
  private val found = ConcurrentHashMap<String, File>()

  init {
    dir.listFiles()?.filter { it.name.endsWith(".jpg") }?.forEach { it.delete() }
  }

  /** Called for every state the player reports, so it only looks in memory. */
  fun cover(song: String): File? {
    found[song]?.let { return it }
    if (asked.add(song)) {
      val file = File(dir, "${asked.size}.jpg")
      work.execute { load(song, file) }
    }
    return null
  }

  private fun load(song: String, file: File) {
    try {
      val jpg = read(song) ?: return
      dir.mkdirs()
      file.writeBytes(jpg)
      found[song] = file
    } catch (e: Exception) {
      return // unreadable, or no room: no cover
    } catch (e: OutOfMemoryError) {
      return // the songs come first: a picture must not take the music down
    }
    arrived()
  }
}
