package com.saics.player.engine

/** Speed (Round 3; desktop core/speed.ts): made from the song itself by playing it faster or slower. */
object Speed {
  class Choice(val name: String, val rate: Float)

  /** The factors versions.py uses (sped_up 1.25, slowed_reverb 0.8, nightcore 1.3). */
  val ALL = listOf(Choice("Normal", 1f), Choice("Slowed", 0.8f), Choice("Sped up", 1.25f), Choice("Nightcore", 1.3f))

  fun next(i: Int): Int = (i + 1) % ALL.size
}
