package com.saics.player

/**
 * Synced lyrics live beside the analysis, in `.saics/lyrics/<track id>.lrc` (written on the PC by
 * `saics lyrics`, copied over by `saics sync-phone`), with `<id>.roman.lrc` (in Latin letters) and
 * `<id>.en.lrc` (in English) beside it for some songs. Only shown on Now Playing, never in Ride mode.
 */
object LyricsFiles {
  private val ID = Regex("^[0-9a-f]{8,64}$")
  private val KINDS = setOf("orig", "roman", "en")

  /** `<id>.lrc` (or `<id>.<kind>.lrc`) for a plain analysis id and a known form; null for anything
   *  else (no paths). */
  fun fileName(trackId: String, kind: String = "orig"): String? = when {
    !ID.matches(trackId) || kind !in KINDS -> null
    kind == "orig" -> "$trackId.lrc"
    else -> "$trackId.$kind.lrc"
  }

  /** Document id of the track's .lrc in one form, given `.saics`'s document id and a lister of a folder's
   *  children (name -> document id); null when the folder or the file isn't there. */
  fun find(saicsDoc: String?, trackId: String, kind: String = "orig", children: (String) -> Map<String, String>): String? {
    val name = fileName(trackId, kind) ?: return null
    val lyricsDoc = saicsDoc?.let { children(it)["lyrics"] } ?: return null
    return children(lyricsDoc)[name]
  }
}
