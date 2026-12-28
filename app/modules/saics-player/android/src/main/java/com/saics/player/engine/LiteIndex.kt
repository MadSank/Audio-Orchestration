package com.saics.player.engine

import org.json.JSONObject
import java.io.File

/**
 * Where each song read on the phone stands, by file name, kept in [file]: its bundle, why it was
 * skipped, or how often it was tried. The reading thread writes it while the app asks how far things
 * are, so every look inside takes the lock.
 */
class LiteIndex(private val file: File) {
  private val index: JSONObject = try {
    JSONObject(file.readText())
  } catch (e: Exception) {
    JSONObject()
  }

  val size: Int @Synchronized get() = index.length()

  @Synchronized operator fun get(name: String): JSONObject? = index.optJSONObject(name)

  fun put(name: String, entry: JSONObject?) {
    val text = synchronized(this) {
      if (entry == null) index.remove(name) else index.put(name, entry)
      index.toString()
    }
    file.save(text) // outside the lock: only the reading thread writes
  }

  /** Counts a try before it starts (a native crash ends the app before any catch can run); returns what stood there. */
  fun begin(name: String): JSONObject? {
    val before = get(name)
    put(name, kept(name).put("attempts", tries(before) + 1))
    return before
  }

  /** The try didn't happen after all. */
  fun undo(name: String, before: JSONObject?) = put(name, before)

  fun failed(name: String, why: String) {
    if (get(name)?.has("bundle") != true) put(name, JSONObject().put("failed", why).put("attempts", maxOf(1, tries(get(name)))))
  }

  /** Not for this app: too long, or too short. */
  fun skipped(name: String, why: String) {
    if (get(name)?.has("bundle") != true) put(name, JSONObject().put("skipped", why))
  }

  /** What stays while a song is read again: one that was read before plays as it is until then. */
  private fun kept(name: String): JSONObject = get(name)?.takeIf { it.has("bundle") }?.let { JSONObject(it.toString()) } ?: JSONObject()

  /** Read by a version that couldn't hear singing, which portals need: worth reading again, [MAX_ATTEMPTS] times at most. */
  fun unheard(name: String): Boolean {
    val e = get(name) ?: return false
    return e.has("bundle") && !e.optBoolean("heard") && tries(e) < MAX_ATTEMPTS
  }

  /** Not read yet, and not tried [MAX_ATTEMPTS] times: a failure is often passing (short of memory
   *  or decoders), but music comes before analysis. */
  fun canTry(name: String): Boolean {
    val e = get(name) ?: return true
    return !e.has("bundle") && !e.has("skipped") && tries(e) < MAX_ATTEMPTS
  }

  /** The try that has begun is the last: half a song is better than none now. */
  fun lastTry(name: String): Boolean = tries(get(name)) >= MAX_ATTEMPTS

  /** The songs that couldn't be read, and why. */
  @Synchronized fun unreadable(): Map<String, String> {
    val out = HashMap<String, String>()
    for (k in index.keys()) {
      val e = index.optJSONObject(k) ?: continue
      if (e.has("failed")) out[k] = "failed" else if (e.has("skipped")) out[k] = e.getString("skipped")
    }
    return out
  }

  /** A failure from before tries were kept with it counts as one. */
  private fun tries(e: JSONObject?): Int = e?.optInt("attempts", if (e.has("failed")) 1 else 0) ?: 0

  companion object {
    private const val MAX_ATTEMPTS = 2

    /** What each file goes by here: its name, so that moving a song out of Download keeps its place. Songs that
     *  share a name (every album's "01 Intro.mp3") go by their whole path: one must not get the other's beats. */
    fun keys(paths: List<String>): List<String> {
      val names = paths.map { it.substringAfterLast('/') }
      val count = names.groupingBy { it }.eachCount()
      return paths.indices.map { if (count[names[it]] == 1) names[it] else paths[it] }
    }
  }
}
