package com.saics.player.engine

import org.json.JSONObject
import java.io.File
import java.util.concurrent.ConcurrentHashMap

/**
 * Lyrics the app looked up online (app/src/online.ts), by bundle id, in the app's own storage: never in the music folder or its `.saics/`. It also remembers which songs had none, so
 * that they aren't asked about again; a look-up that failed isn't remembered.
 */
class OnlineFiles(private val dir: File) {
  private val indexFile = File(dir, "index.json")
  private val asked = ConcurrentHashMap<String, String>() // id -> "l": lyrics

  init {
    try {
      val o = JSONObject(indexFile.readText())
      for (k in o.keys()) asked[k] = o.getString(k)
    } catch (e: Exception) {
      // none yet
    }
  }

  private fun plain(id: String) = PLAIN.matches(id)

  fun lyricsAsked(id: String) = asked[id].orEmpty().contains('l')

  fun lyrics(id: String): String? =
    if (plain(id)) File(dir, "$id.lrc").takeIf { it.exists() }?.readText() else null

  /** [text] null: looked up, and the song has none. */
  @Synchronized fun saveLyrics(id: String, text: String?) {
    if (!plain(id)) return
    dir.mkdirs()
    if (text != null) File(dir, "$id.lrc").save(text) // in one step: half a file would count as the song's lyrics
    mark(id, 'l')
  }

  private fun mark(id: String, what: Char) {
    val have = asked[id].orEmpty()
    if (what in have) return
    asked[id] = have + what
    indexFile.save(JSONObject(asked as Map<*, *>).toString())
  }

  private companion object {
    val PLAIN = Regex("[A-Za-z0-9_-]+")
  }
}
