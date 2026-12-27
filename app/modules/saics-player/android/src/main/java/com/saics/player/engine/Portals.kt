package com.saics.player.engine

import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.DataInputStream
import java.io.DataOutputStream
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Portals between the songs this phone read itself, for a folder without the PC's analysis: the port
 * of engine/saics/portals.py that the website uses (desktop/src/analysis/portals.ts; keep the three in
 * step). The phone has no vocal stem, no break detector and no seam measurements, so the rules run
 * without them, and sections are never "verse". Where somebody sings it hears by itself ([Singing]).
 * Slow (seconds for a big library): never on the main, scheduler or audio thread.
 */
object Portals {
  private const val TEMPO_TOL = 0.05
  private const val CTX = 4
  private const val HARM_MIN = 0.72
  private const val SIM_MIN = 0.12
  private const val SCORE_MIN = 0.6
  private const val MIN_EXIT_S = 30.0
  private const val MIN_LAND_LEFT_S = 60.0
  private const val PER_SONG = 16
  private const val PER_TARGET = 3
  private const val EXIT_SPACING = 4
  private const val NO_BACK_TAIL_S = 60.0
  private const val SING_MAX = 0.1f // singing.SING_MAX: likelier than this to be sung across the seam, and no portal there
  private const val FILE_VERSION = 0x53570002 // "SW", 2

  private val PAIR_PREF = mapOf(
    "chorus,chorus" to 1.0, "break,intro" to 1.0, "break,break" to 1.0, "break,chorus" to 0.8, "verse,verse" to 0.7,
    "inst,inst" to 0.7, "intro,intro" to 0.6, "verse,chorus" to 0.5, "chorus,verse" to 0.3,
  )

  /** What portals compare in a song, kept beside its bundle. [barT] has one more entry than [bars]: the end. */
  class Walk(
    val bpm: Double, val camelot: String, val meter: Int, val stable: Boolean, val barT: DoubleArray,
    val bars: Array<FloatArray>, val chroma: Array<FloatArray>, val energy: DoubleArray, val sections: List<Bundle.Section>,
    val sung: FloatArray, // how likely the beat before each bar is sung, 0 to 1
  ) {
    fun toBytes(): ByteArray {
      val out = ByteArrayOutputStream()
      DataOutputStream(out).run {
        writeInt(FILE_VERSION)
        writeDouble(bpm)
        writeUTF(camelot)
        writeInt(meter)
        writeBoolean(stable)
        writeInt(bars.size)
        writeInt(bars.firstOrNull()?.size ?: 0)
        barT.forEach { writeDouble(it) }
        energy.forEach { writeDouble(it) }
        sung.forEach { writeFloat(it) }
        for (r in bars) r.forEach { writeFloat(it) }
        for (r in chroma) r.forEach { writeFloat(it) }
        writeInt(sections.size)
        for (s in sections) {
          writeInt(s.startBar)
          writeInt(s.endBar)
          writeInt(s.group)
        }
      }
      return out.toByteArray()
    }

    companion object {
      /** Null for a file that is cut short, foreign or of another version. */
      fun parse(bytes: ByteArray): Walk? = try {
        DataInputStream(ByteArrayInputStream(bytes)).run {
          require(readInt() == FILE_VERSION)
          val bpm = readDouble()
          val camelot = readUTF()
          val meter = readInt()
          val stable = readBoolean()
          val n = readInt()
          val d = readInt()
          require(n >= 0 && d >= 0 && n.toLong() * (d + 12) * 4 <= bytes.size)
          val barT = DoubleArray(n + 1) { readDouble() }
          val energy = DoubleArray(n) { readDouble() }
          val sung = FloatArray(n) { readFloat() }
          val bars = Array(n) { FloatArray(d) { readFloat() } }
          val chroma = Array(n) { FloatArray(12) { readFloat() } }
          Walk(bpm, camelot, meter, stable, barT, bars, chroma, energy, List(readInt()) { Bundle.Section(readInt(), readInt(), readInt()) }, sung)
        }
      } catch (e: Exception) {
        null
      }
    }
  }

  /** A song ready to be compared (portals.load_song). */
  class Song(val id: String, val file: String, val walk: Walk) {
    val n = walk.bars.size
    val x: Array<FloatArray> = standardize(walk.bars)
    val kinds: List<String> = sectionKinds(walk.sections, walk.energy)
    val barKind = Array(n) { "inst" }
    val exits: IntArray
    val lands: IntArray
    val entries: List<Int>

    init {
      val phrase = sortedSetOf<Int>()
      walk.sections.forEachIndexed { i, s ->
        for (b in s.startBar until min(s.endBar, n)) {
          barKind[b] = kinds[i]
          if ((b - s.startBar) % 4 == 0) phrase.add(b)
        }
      }
      val end = walk.barT.last()
      val inner = phrase.filter { it >= CTX && it < n - CTX && walk.sung[it] <= SING_MAX }
      exits = inner.filter { walk.barT[it] >= MIN_EXIT_S }.toIntArray()
      lands = inner.filter { end - walk.barT[it] >= MIN_LAND_LEFT_S }.toIntArray()
      val chorus = walk.sections.filterIndexed { i, s -> kinds[i] == "chorus" && end - walk.barT[s.startBar] >= MIN_LAND_LEFT_S }
      entries = (chorus.map { it.startBar }.distinct() + 0).take(6)
    }
  }

  data class Cand(val score: Double, val fromBar: Int, val toBar: Int, val context: Double, val harmony: Double)
  data class Edge(val fromBar: Int, val to: String, val toBar: Int, val score: Double, val pair: String = "", val context: Double = 0.0, val harmony: Double = 0.0)

  fun walkable(file: String) = "lofi vhs" !in file.lowercase()

  /** Same key, a neighbour on the wheel (one step, same letter), or the relative major or minor. */
  fun keysFit(a: String, b: String): Boolean {
    if (a.isEmpty() || b.isEmpty()) return false
    val na = a.dropLast(1).toInt()
    val nb = b.dropLast(1).toInt()
    return if (a.last() == b.last()) Math.floorMod(na - nb, 12) in setOf(0, 1, 11) else na == nb
  }

  fun tempoClose(a: Double, b: Double) = a > 0 && b > 0 && abs(a - b) / min(a, b) <= TEMPO_TOL

  private fun fits(a: Song, b: Song) = a.id != b.id && a.walk.stable && b.walk.stable && a.walk.meter == b.walk.meter &&
    tempoClose(a.walk.bpm, b.walk.bpm) && keysFit(a.walk.camelot, b.walk.camelot)

  private fun median(x: DoubleArray): Double {
    if (x.isEmpty()) return 0.0
    val s = x.sortedArray()
    val m = s.size / 2
    return if (s.size % 2 == 1) s[m] else (s[m - 1] + s[m]) / 2
  }

  private fun round(x: Double, digits: Int): Double {
    var p = 1.0
    repeat(digits) { p *= 10 }
    return Math.round(x * p) / p
  }

  /** What each section is, from repeats and energy (portals.section_kinds, no vocals or breaks). */
  private fun sectionKinds(sections: List<Bundle.Section>, energy: DoubleArray): List<String> {
    val groups = sections.groupBy { it.group }
    fun mean(s: Bundle.Section): Double {
      val end = min(s.endBar, energy.size)
      return if (end <= s.startBar) 0.0 else (s.startBar until end).sumOf { energy[it] } / (end - s.startBar)
    }
    val typical = median(energy)
    val rep = groups.filterValues { it.size >= 2 }.mapValues { (_, ss) -> ss.sumOf { mean(it) } / ss.size }
    val top = max(0.0, rep.values.maxOrNull() ?: 0.0)
    val chorus = rep.filterValues { it >= 0.92 * top && it >= typical * 0.95 }.keys
    return sections.mapIndexed { k, s ->
      val e = mean(s)
      val repeats = groups.getValue(s.group).size >= 2
      when {
        k == 0 && !repeats && s.endBar - s.startBar <= 16 && e < typical * 1.1 -> "intro"
        k == sections.size - 1 && !repeats -> "outro"
        e < 0.55 * typical -> "break"
        s.group in chorus -> "chorus"
        else -> "inst"
      }
    }
  }

  /** structure.standardize: each feature to mean 0 and deviation 1, then each bar to length 1. */
  private fun standardize(x: Array<FloatArray>): Array<FloatArray> {
    if (x.isEmpty()) return x
    val d = x[0].size
    val mean = DoubleArray(d)
    val dev = DoubleArray(d)
    for (r in x) for (j in 0 until d) mean[j] += r[j].toDouble() / x.size
    for (r in x) for (j in 0 until d) dev[j] += (r[j] - mean[j]) * (r[j] - mean[j]) / x.size
    return Array(x.size) { i ->
      val z = DoubleArray(d) { (x[i][it] - mean[it]) / (sqrt(dev[it]) + 1e-9) }
      val norm = sqrt(z.sumOf { it * it }) + 1e-9
      FloatArray(d) { (z[it] / norm).toFloat() }
    }
  }

  private fun dot(u: FloatArray, v: FloatArray): Double {
    var s = 0.0
    for (k in u.indices) s += u[k].toDouble() * v[k]
    return s
  }

  /** Scored portals a -> b, best first (portals.match_pair). */
  fun match(a: Song, b: Song): List<Cand> {
    val out = ArrayList<Cand>()
    for (from in a.exits) for (to in b.lands) {
      var sim = 0.0
      var harm = 0.0
      var low = Double.POSITIVE_INFINITY
      for (k in -CTX until CTX) {
        sim += dot(a.x[from + k], b.x[to + k])
        val h = dot(a.walk.chroma[from + k], b.walk.chroma[to + k])
        harm += h
        low = min(low, h)
      }
      sim /= 2 * CTX
      harm /= 2 * CTX
      val ka = a.barKind[from]
      val kb = b.barKind[to]
      val pref = PAIR_PREF["$ka,$kb"] ?: 0.0
      // The silence of a break carries the change: harmony and timbre matter less there.
      val relaxed = ka == "break" && (kb == "intro" || kb == "break" || kb == "chorus")
      if (!relaxed && (harm < HARM_MIN || sim < SIM_MIN)) continue
      val step = abs(a.walk.energy[from] - b.walk.energy[to])
      var score = 0.3 * min(1.0, max(0.0, sim) / 0.5) + 0.3 * max(0.0, harm) + 0.1 * max(0.0, low) + 0.2 * pref + 0.1 * (1 - min(1.0, 3 * step))
      if (relaxed) score = max(score, 0.62 + 0.2 * pref)
      if (score >= SCORE_MIN) out.add(Cand(score, from, to, sim, harm))
    }
    return out.sortedWith(compareByDescending<Cand> { it.score }.thenByDescending { it.fromBar }.thenByDescending { it.toBar })
  }

  /** PER_TARGET to one song, EXIT_SPACING between their exits, PER_SONG in all (portals.prune). */
  fun prune(cands: List<Edge>): List<Edge> {
    val kept = ArrayList<Edge>()
    for (c in cands.sortedByDescending { it.score }) {
      val same = kept.filter { it.to == c.to }
      if (same.size >= PER_TARGET || same.any { abs(it.fromBar - c.fromBar) < EXIT_SPACING }) continue
      kept.add(c)
      if (kept.size >= PER_SONG) break
    }
    return kept.sortedBy { it.fromBar }
  }

  /** The text of a `portals.json` that [PortalGraph.parse] reads. */
  fun graph(songs: List<Song>): String {
    val tracks = JSONObject()
    for (a in songs) {
      val edges = ArrayList<Edge>()
      for (b in songs) {
        if (!fits(a, b) || !walkable(b.file)) continue
        for (c in match(a, b)) {
          edges.add(Edge(c.fromBar, b.id, c.toBar, round(c.score, 4), "${a.barKind[c.fromBar]} → ${b.barKind[c.toBar]}", round(c.context, 3), round(c.harmony, 3)))
        }
      }
      tracks.put(
        a.id,
        JSONObject().put("file", a.file).put("group", "").put("bpm", round(a.walk.bpm, 2)).put("camelot", a.walk.camelot)
          .put("sections", JSONArray(a.kinds)).put("bars", a.n).put("entries", JSONArray(a.entries)).put("break_exits", JSONArray())
          .put("walkable", walkable(a.file))
          .put("portals", JSONArray(prune(edges).map { e ->
            JSONObject().put("from_bar", e.fromBar).put("to", e.to).put("to_bar", e.toBar).put("score", e.score).put("pair", e.pair)
              .put("context", e.context).put("harmony", e.harmony).put("same_group", false).put("offset_ms", 0.0)
          })),
      )
    }
    return JSONObject().put("schema", PortalGraph.SCHEMA).put("tracks", tracks).toString()
  }

  /** The text of a `jukebox.json` (jukebox.write_index): where each song's final stretch starts. */
  fun jukebox(songs: List<Song>, jumps: List<List<Bundle.Jump>>, outros: List<Int?>): String {
    val tracks = JSONObject()
    songs.forEachIndexed { i, s ->
      val n = s.n
      if (n == 0) return@forEachIndexed
      val barT = s.walk.barT
      val out = outros[i]?.takeIf { it > 0 } ?: n
      val back = jumps[i].filter { it.toBar < it.fromBar && it.fromBar <= out }
      val last = back.filter { it.kind == "repeat" }.maxOfOrNull { it.fromBar } ?: back.filter { it.kind == "break" }.maxOfOrNull { it.fromBar }
      val finalFrom = if (last != null) min(last + 1, n) else max(0, (0 until n).firstOrNull { barT[it] >= barT[n] - NO_BACK_TAIL_S } ?: 0)
      val cutAt = (finalFrom until out).lastOrNull { b ->
        b == 0 || s.walk.sections.any { b >= it.startBar && b < it.endBar && (b - it.startBar) % 4 == 0 }
      } ?: n
      tracks.put(s.id, JSONObject().put("final_from", finalFrom).put("cut_at", cutAt).put("bar_s", round((barT[n] - barT[0]) / n, 4)))
    }
    return JSONObject().put("schema", JukeboxIndex.SCHEMA).put("tracks", tracks).toString()
  }

  // ── tempo and key (structure.py) ───────────────────────────────────────────

  /** The tempo, and whether it holds: 90% of 16-beat windows within 4% of the median (structure.tempo_from_beats). */
  fun tempo(beats: DoubleArray): Pair<Double, Boolean> {
    val gaps = DoubleArray(max(0, beats.size - 1)) { beats[it + 1] - beats[it] }
    if (gaps.size < 4) return 0.0 to false
    val mid = median(gaps)
    val win = min(16, gaps.size)
    val local = (0..gaps.size - win step win / 2).map { median(gaps.copyOfRange(it, it + win)) }
    return round(60 / mid, 2) to (local.count { abs(it / mid - 1) <= 0.04 } >= 0.9 * local.size)
  }

  private val KK_MAJOR = doubleArrayOf(6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88)
  private val KK_MINOR = doubleArrayOf(6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17)
  private val TP_MAJOR = doubleArrayOf(5.0, 2.0, 3.5, 2.0, 4.5, 4.0, 2.0, 4.5, 2.0, 3.5, 1.5, 4.0)
  private val TP_MINOR = doubleArrayOf(5.0, 2.0, 3.5, 4.5, 2.0, 4.0, 2.0, 4.5, 3.5, 2.0, 1.5, 4.0)
  private val CAMELOT_MAJOR = intArrayOf(8, 3, 10, 5, 12, 7, 2, 9, 4, 11, 6, 1)
  private val CAMELOT_MINOR = intArrayOf(5, 12, 7, 2, 9, 4, 11, 6, 1, 8, 3, 10)

  private fun z(x: DoubleArray): DoubleArray {
    val m = x.average()
    val sd = sqrt(x.sumOf { (it - m) * (it - m) } / x.size)
    return DoubleArray(x.size) { (x[it] - m) / (sd + 1e-9) }
  }

  /** The song's key on the Camelot wheel, from each beat's chroma (structure.key_from_chroma, no bass check). */
  fun camelot(perBeat: Array<DoubleArray>): String {
    if (perBeat.isEmpty()) return ""
    val prof = DoubleArray(12)
    for (c in perBeat) {
      val top = c.max() + 1e-9
      for (k in 0 until 12) prof[k] += c[k] / top / perBeat.size
    }
    val c = z(prof)
    var best = Double.NEGATIVE_INFINITY
    var name = ""
    for (major in listOf(false, true)) for (t in 0 until 12) {
      val r = (if (major) listOf(KK_MAJOR, TP_MAJOR) else listOf(KK_MINOR, TP_MINOR)).sumOf { p ->
        val v = z(DoubleArray(12) { p[Math.floorMod(it - t, 12)] })
        (0 until 12).sumOf { v[it] * c[it] } / 24
      }
      if (r > best) {
        best = r
        name = if (major) "${CAMELOT_MAJOR[t]}B" else "${CAMELOT_MINOR[t]}A"
      }
    }
    return name
  }
}
