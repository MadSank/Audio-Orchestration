package com.saics.player

/**
 * Synced lyrics live beside the analysis, in `.saics/lyrics/<track id>.lrc` (written on the PC by
 * `saics lyrics`, copied over by `saics sync-phone`). Only shown on Now Playing, never in Ride mode.
 */
object LyricsFiles {
  private val ID = Regex("^[0-9a-f]{8,64}$")

  /** `<id>.lrc` for a plain analysis id; null for anything else (no paths). */
  fun fileName(trackId: String): String? = if (ID.matches(trackId)) "$trackId.lrc" else null

  /** Document id of the track's .lrc, given `.saics`'s document id and a lister of a folder's
   *  children (name -> document id); null when the folder or the file isn't there. */
  fun find(saicsDoc: String?, trackId: String, children: (String) -> Map<String, String>): String? {
    val name = fileName(trackId) ?: return null
    val lyricsDoc = saicsDoc?.let { children(it)["lyrics"] } ?: return null
    return children(lyricsDoc)[name]
  }
}
