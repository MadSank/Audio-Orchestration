package com.saics.player.engine

import kotlin.math.abs

/** Last ride: the songs, jumps and mixes heard since the last long break, oldest first. */
object RideLog {
  /** kind: "song", "jump" (from and to in seconds of the song) or "mix" (into this song, on the beat). */
  data class Entry(val at: Long, val kind: String, val uri: String, val from: Double = 0.0, val to: Double = 0.0)

  const val BREAK_MS = 30 * 60_000L
  const val MAX = 500

  /** [playedAt]: when music last played, so a long stretch without a jump or a new song isn't a break. */
  fun add(list: List<Entry>, e: Entry, playedAt: Long = 0): List<Entry> {
    val ride = if (list.isNotEmpty() && e.at - maxOf(list.last().at, playedAt) > BREAK_MS) emptyList() else list
    val sameSong = ride.lastOrNull { it.kind == "song" }?.uri == e.uri
    if (e.kind == "song" && sameSong) return ride
    val song = if (e.kind == "jump" && !sameSong) listOf(Entry(e.at, "song", e.uri)) else emptyList()
    return (ride + song + e).takeLast(MAX)
  }
}

/** Jumps never to take again, by song and seconds: bar numbers can change when a song is read again. */
class JumpBans(val list: List<Ban> = emptyList()) {
  data class Ban(val uri: String, val from: Double, val to: Double)

  private fun same(b: Ban, uri: String, from: Double, to: Double) =
    b.uri == uri && abs(b.from - from) < NEAR_S && abs(b.to - to) < NEAR_S

  fun has(uri: String, from: Double, to: Double) = list.any { same(it, uri, from, to) }

  fun with(uri: String, from: Double, to: Double, banned: Boolean): JumpBans {
    val others = list.filterNot { same(it, uri, from, to) }
    return JumpBans(if (banned) others + Ban(uri, from, to) else others)
  }

  fun has(uri: String, b: Bundle, j: Bundle.Jump) = list.isNotEmpty() && has(uri, b.barStart(j.fromBar), b.barStart(j.toBar))

  /** The song's analysis without its stopped jumps. */
  fun filter(uri: String, b: Bundle): Bundle {
    if (list.none { it.uri == uri }) return b
    return Bundle(b.beats, b.downbeats, b.sections, b.jumps.filterNot { has(uri, b, it) }, b.outroBar, b.loopable, b.gainDb, b.bpm, b.camelot)
  }

  companion object {
    private const val NEAR_S = 0.4 // under half a bar, even at 240 BPM in four
  }
}
