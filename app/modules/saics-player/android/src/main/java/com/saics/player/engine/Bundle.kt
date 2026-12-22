package com.saics.player.engine

import org.json.JSONObject

/** The parts of a `saics.analysis/9` bundle the engine plays from (engine/saics/schema.py). */
class Bundle(
  val beats: DoubleArray,
  val downbeats: IntArray,
  val sections: List<Section>,
  val jumps: List<Jump>,
  val outroBar: Int?,
  val loopable: Boolean,
  val gainDb: Double,
  val bpm: Double = 0.0,
  val camelot: String = "",
) {
  class Section(val startBar: Int, val endBar: Int, val group: Int)
  class Jump(val fromBar: Int, val toBar: Int, val score: Double, val kind: String, val label: String)

  /** Where bar [bar] starts (s). */
  fun barStart(bar: Int): Double = beats[downbeats[bar.coerceIn(0, downbeats.size - 1)]]

  /** Bar start times (s); the last bar runs to the end of the audio, as render.py `_bar_times`. */
  fun barTimes(audioSeconds: Double): DoubleArray {
    val n = downbeats.size - 1
    if (n < 1) return doubleArrayOf(0.0, audioSeconds)
    val t = DoubleArray(n + 1) { beats[downbeats[it]] }
    t[n] = maxOf(audioSeconds, t[n - 1] + 0.01)
    return t
  }

  companion object {
    const val SCHEMA = "saics.analysis/9"

    /** Null when the bundle is missing, unreadable or an older schema (plain playback). */
    fun parse(text: String): Bundle? = try {
      parseOrNull(text)
    } catch (e: Exception) {
      null
    }

    private fun parseOrNull(text: String): Bundle? {
      val o = JSONObject(text)
      if (o.optString("schema") != SCHEMA) {
        return null
      } else {
        val beats = o.getJSONArray("beats").let { a -> DoubleArray(a.length()) { a.getDouble(it) } }
        val downs = o.getJSONArray("downbeats").let { a -> DoubleArray(a.length()) { a.getDouble(it) } }
        // Outside data (the PC, an old version, a hand edit): bar times must be real and move forward,
        // downbeats whole beats in range, as the website's parseBundle. Else plain playback.
        if (beats.indices.any { !beats[it].isFinite() || (it > 0 && beats[it] < beats[it - 1]) }) return null
        if (downs.indices.any { val d = downs[it]; d != Math.floor(d) || d < 0 || d >= beats.size || (it > 0 && d <= downs[it - 1]) }) return null
        val down = IntArray(downs.size) { downs[it].toInt() }
        val n = down.size - 1
        val secs = o.getJSONArray("sections").let { a ->
          (0 until a.length()).map { a.getJSONObject(it) }
            .map { Section(it.getInt("start_bar"), it.getInt("end_bar"), it.getInt("group")) }
        }
        fun bar(x: Double, hi: Int) = x == Math.floor(x) && x >= 0 && x <= hi
        val jumps = o.optJSONArray("jumps")?.let { a ->
          (0 until a.length()).map { a.getJSONObject(it) }
            .filter { bar(it.optDouble("from_bar", -1.0), n) && bar(it.optDouble("to_bar", -1.0), n - 1) && it.optDouble("score", Double.NaN).isFinite() }
            .map { Jump(it.getInt("from_bar"), it.getInt("to_bar"), it.getDouble("score"), it.getString("kind"), it.getString("label")) }
        } ?: emptyList()
        val outro = if (o.isNull("outro_bar")) null else o.optInt("outro_bar", 0).takeIf { it > 0 }
        return Bundle(
          beats, down, secs, jumps, outro, o.optBoolean("loopable", true),
          // Android's org.json reads Python's "Infinity" (a silent file) as a number: never play that loud.
          (o.optJSONObject("loudness")?.optDouble("gain_db", 0.0) ?: 0.0).takeIf { it.isFinite() } ?: 0.0,
          o.optJSONObject("tempo")?.optDouble("bpm", 0.0) ?: 0.0,
          o.optJSONObject("key")?.optString("camelot", "") ?: "",
        )
      }
    }
  }
}
