package com.saics.player.engine

/** More like this (Round 4 experiment; desktop core/likeThis.ts): songs in a compatible key near a song's tempo. */
object LikeThis {
  data class Song(val id: String, val camelot: String, val bpm: Double)

  private const val NEAR = 0.08 // relative tempo gap, half and double time folded in

  /** The ids like `seed`: compatible key and a tempo within 8 %; when fewer than `min`, the nearest fill up (compatible first). */
  fun pool(seed: Song, songs: List<Song>, min: Int): Set<String> =
    songs.filter { it.bpm > 0 }
      .map { Triple(it.id, Camelot.compatible(seed.camelot, it.camelot), JukeboxPlanner.tempoGap(seed.bpm, it.bpm)) }
      .sortedWith(compareBy({ !it.second }, { it.third }))
      .filterIndexed { i, x -> (x.second && x.third <= NEAR) || i < min }
      .map { it.first }.toSet()
}
