package com.saics.player.engine

/**
 * Voice (Round 4 experiment): "play Liked on SAICS", "play We'll Meet Again". The assistant hands the
 * session a search query; this finds the station or song it names. A station whose name is the
 * query's words wins; else the song whose title holds all of them, the closest first.
 */
object Voice {
  data class Song(val uri: String, val title: String)

  sealed class Match {
    data class Station(val index: Int) : Match()
    data class Song(val uri: String) : Match()
    data object None : Match()
  }

  private val FILLER = setOf("play", "on", "saics", "station", "the", "by", "some", "music", "please", "app", "radio")

  private fun words(s: String): Set<String> =
    s.lowercase().split(Regex("""[^\p{L}\p{N}]+""")).filter { it.isNotEmpty() && it !in FILLER }.toSet()

  /** "Play some music": no song or station named. */
  fun anything(query: String?): Boolean = words(query ?: "").isEmpty()

  fun match(query: String, stations: List<String>, songs: List<Song>): Match {
    val q = words(query)
    if (q.isEmpty()) return Match.None
    stations.withIndex().filter { words(it.value) == q }.maxByOrNull { it.value.length }?.let { return Match.Station(it.index) }
    return songs.map { it to words(it.title) }.filter { (_, w) -> w.containsAll(q) }.minByOrNull { (_, w) -> w.size }
      ?.let { Match.Song(it.first.uri) } ?: Match.None
  }
}
