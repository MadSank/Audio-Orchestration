package com.saics.player.engine

import org.json.JSONObject
import java.io.File
import java.util.concurrent.ConcurrentHashMap

/**
 * Lyrics and covers the app looked up online (app/src/online.ts), by bundle id, in the app's own
 * storage: never in the music folder or its `.saics/`. It also remembers which songs had none, so
 * that they aren't asked about again; a look-up that failed isn't remembered.
 */
class OnlineFiles(private val dir: File) {
  private val indexFile = File(dir, "index.json")
  private val asked = ConcurrentHashMap<String, String>() // id -> "l", "c" or "lc"
  private val covers = ConcurrentHashMap.newKeySet<String>()

  init {
    try {
      val o = JSONObject(indexFile.readText())
      for (k in o.keys()) asked[k] = o.getString(k)
    } catch (e: Exception) {
      // none yet
    }
    dir.listFiles()?.filter { it.name.endsWith(".jpg") }?.forEach { covers.add(it.name.removeSuffix(".jpg")) }
  }

  private fun plain(id: String) = PLAIN.matches(id)

  fun lyricsAsked(id: String) = asked[id].orEmpty().contains('l')
  fun coverAsked(id: String) = asked[id].orEmpty().contains('c')

  fun lyrics(id: String): String? =
    if (plain(id)) File(dir, "$id.lrc").takeIf { it.exists() }?.readText() else null

  /** Called for every state the player reports, so it only looks in memory. */
  fun cover(id: String): File? = if (id in covers) File(dir, "$id.jpg") else null

  /** [text] null: looked up, and the song has none. */
  @Synchronized fun saveLyrics(id: String, text: String?) {
    if (!plain(id)) return
    dir.mkdirs()
    if (text != null) File(dir, "$id.lrc").writeText(text)
    mark(id, 'l')
  }

  @Synchronized fun saveCover(id: String, jpg: ByteArray?) {
    if (!plain(id)) return
    dir.mkdirs()
    if (jpg != null) {
      File(dir, "$id.jpg").writeBytes(jpg)
      covers.add(id)
    }
    mark(id, 'c')
  }

  private fun mark(id: String, what: Char) {
    val have = asked[id].orEmpty()
    if (what in have) return
    asked[id] = have + what
    indexFile.writeText(JSONObject(asked as Map<*, *>).toString())
  }

  private companion object {
    val PLAIN = Regex("[A-Za-z0-9_-]+")
  }
}
