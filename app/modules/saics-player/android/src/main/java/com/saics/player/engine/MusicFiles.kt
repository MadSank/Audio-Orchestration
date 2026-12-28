package com.saics.player.engine

/**
 * Which files of the music folder are songs. A name that starts with one dot is hidden: Android's Files
 * app renames a deleted song to ".trashed-…" and keeps it 30 days, and a Mac leaves "._" twins. A title
 * may itself begin with dots ("...Baby One More Time").
 */
object MusicFiles {
  private val AUDIO = setOf("mp3", "m4a", "aac", "ogg", "oga", "opus", "flac", "wav", "mpeg", "mp4")

  private fun hidden(name: String) = name.startsWith(".") && !name.startsWith("..")

  fun song(name: String): Boolean = !hidden(name) && name.substringAfterLast('.', "").lowercase() in AUDIO

  /** Whether to look for songs inside a folder. */
  fun folder(name: String): Boolean = !hidden(name) && name != "_set_aside"

  /**
   * Whether the songs now in the folder [tree] aren't the ones the library knows there (songs from elsewhere
   * don't count). A folder that lists nothing may be a memory card taken out: that keeps the library.
   */
  fun changed(found: Set<String>, known: List<String>, tree: String): Boolean =
    found.isNotEmpty() && found != known.filterTo(HashSet()) { it.startsWith("$tree/document/") }
}
