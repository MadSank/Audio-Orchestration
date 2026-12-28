package com.saics.player.engine

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import kotlin.math.PI
import kotlin.math.floor
import kotlin.math.sin

/** The phone's own portals against engine/saics/portals.py and structure.py (engine/tests/make_portals_golden.py),
 *  the same reference answers as the website's port (desktop/src/analysis/portals.test.ts). */
class PortalsTest {
  private val g: JSONObject by lazy {
    var dir: File? = File("").absoluteFile
    while (dir != null && !File(dir, "engine/tests/golden/portals_web.json").exists()) dir = dir.parentFile
    JSONObject(File(dir!!, "engine/tests/golden/portals_web.json").readText())
  }

  private fun doubles(a: JSONArray) = DoubleArray(a.length()) { a.getDouble(it) }
  private fun rows(a: JSONArray) = Array(a.length()) { doubles(a.getJSONArray(it)) }
  private fun plain(s: Bundle.Section) = Triple(s.startBar, s.endBar, s.group)
  private fun strings(a: JSONArray) = List(a.length()) { a.getString(it) }

  private fun walk(d: JSONObject, bpm: Double = 120.0, stable: Boolean = true, sung: (Int) -> Float = { 0f }) = Portals.Walk(
    bpm, "8B", 4, stable, doubles(d.getJSONArray("bar_t")),
    rows(d.getJSONArray("feats")).map { r -> FloatArray(r.size) { r[it].toFloat() } }.toTypedArray(),
    rows(d.getJSONArray("chroma")).map { r -> FloatArray(r.size) { r[it].toFloat() } }.toTypedArray(),
    doubles(d.getJSONArray("energy")),
    d.getJSONArray("sections").let { a -> List(a.length()) { i -> a.getJSONObject(i).let { Bundle.Section(it.getInt("start_bar"), it.getInt("end_bar"), it.getInt("group")) } } },
    FloatArray(d.getJSONArray("energy").length(), sung),
  )

  private fun song(id: String, w: Portals.Walk = walk(g.getJSONObject(id)), file: String = "$id.mp3") = Portals.Song(id, file, w)
  private val a by lazy { song("a") }
  private val b by lazy { song("b") }

  @Test fun namesSectionsAsThePcDoesWithoutVocalsOrBreaks() {
    assertEquals(strings(g.getJSONArray("kinds_a")), a.kinds)
    assertEquals(strings(g.getJSONArray("kinds_b")), b.kinds)
  }

  @Test fun findsTheSamePortalsWithTheSameScores() {
    val want = g.getJSONArray("match")
    val got = Portals.match(a, b)
    assertEquals(want.length(), got.size)
    for ((i, c) in got.withIndex()) {
      val w = want.getJSONArray(i)
      assertEquals(w.getInt(1) to w.getInt(2), c.fromBar to c.toBar)
      assertEquals(w.getDouble(0), c.score, 1e-5)
      assertEquals(w.getDouble(3), c.context, 1e-5)
      assertEquals(w.getDouble(4), c.harmony, 1e-5)
    }
  }

  /** A portal may not leave or land in the middle of a sung line. */
  @Test fun noPortalWhereSomebodySingsAcrossTheSeam() {
    val all = Portals.match(a, b)
    val out = all.first().fromBar
    val into = all.first().toBar
    val a2 = song("a", walk(g.getJSONObject("a"), sung = { if (it == out) 0.11f else 0.1f }))
    val b2 = song("b", walk(g.getJSONObject("b"), sung = { if (it == into) 0.9f else 0f }))
    assertEquals(all.filter { it.fromBar != out && it.toBar != into }, Portals.match(a2, b2))
    assertEquals(a.entries, a2.entries) // where a plain cut lands stays
  }

  @Test fun prunesPerSongAndPerTarget() {
    fun edges(x: JSONArray) = List(x.length()) { i -> x.getJSONObject(i).let { Portals.Edge(it.getInt("from_bar"), it.getString("to"), it.getInt("to_bar"), it.getDouble("score")) } }
    assertEquals(edges(g.getJSONArray("pruned")), Portals.prune(edges(g.getJSONArray("cands"))))
  }

  @Test fun checksKeysAndTempos() {
    val keys = g.getJSONArray("camelot")
    for (i in 0 until keys.length()) keys.getJSONArray(i).let { assertEquals(it.toString(), it.getBoolean(2), Portals.keysFit(it.getString(0), it.getString(1))) }
    val t = g.getJSONArray("tempo_close")
    for (i in 0 until t.length()) t.getJSONArray(i).let { assertEquals(it.toString(), it.getBoolean(2), Portals.tempoClose(it.getDouble(0), it.getDouble(1))) }
  }

  @Test fun readsTempoAndKey() {
    val want = g.getJSONArray("tempo")
    val (bpm, stable) = Portals.tempo(doubles(g.getJSONArray("beats")))
    assertEquals(want.getDouble(0), bpm, 0.005)
    assertEquals(want.getBoolean(1), stable)
    assertEquals(0.0 to false, Portals.tempo(doubleArrayOf(0.0, 0.5)))
    val c = rows(g.getJSONArray("chroma_beats")) // (12, n)
    val perBeat = Array(c[0].size) { i -> DoubleArray(12) { c[it][i] } }
    assertEquals(g.getJSONArray("key").getString(2), Portals.camelot(perBeat))
  }

  @Test fun writesAGraphAndAJukeboxIndexThePlayerReads() {
    val graph = PortalGraph.parse(Portals.graph(listOf(a, b)))!!
    assertEquals(setOf("a", "b"), graph.tracks.keys)
    assertTrue(graph.tracks["a"]!!.portals.isNotEmpty())
    assertTrue(graph.tracks["a"]!!.portals.all { it.to == "b" && !it.sameGroup })
    assertTrue(graph.covers(setOf("a")))
    val idx = JukeboxIndex.parse(Portals.jukebox(listOf(a, b), listOf(emptyList(), emptyList()), listOf(null, null)))!!
    assertEquals(2.0, idx.tracks["a"]!!.barS, 1e-6)
    assertEquals(a.n - 30, idx.tracks["a"]!!.finalFrom) // no jump back: the last minute (2 s bars)
  }

  @Test fun noPortalsToAnUnsteadyFarOrPickOnlySong() {
    val d = g.getJSONObject("b")
    for (other in listOf(song("b", walk(d, stable = false)), song("b", walk(d, bpm = 140.0)), song("b", file = "b LoFi VHS.mp3")))
      assertEquals(0, PortalGraph.parse(Portals.graph(listOf(a, other)))!!.tracks["a"]!!.portals.size)
  }

  @Test fun aWalkComesBackAsItWasSavedAndHalfAFileIsNone() {
    val w = walk(g.getJSONObject("a"), sung = { it / 100f })
    val bytes = w.toBytes()
    val r = Portals.Walk.parse(bytes)!!
    assertEquals(listOf(w.bpm, w.camelot, w.meter, w.stable, w.sections.map(::plain)), listOf(r.bpm, r.camelot, r.meter, r.stable, r.sections.map(::plain)))
    assertArrayEquals(w.barT, r.barT, 0.0)
    assertArrayEquals(w.energy, r.energy, 0.0)
    assertArrayEquals(w.sung, r.sung, 0f)
    for (i in w.bars.indices) {
      assertArrayEquals(w.bars[i], r.bars[i], 0f)
      assertArrayEquals(w.chroma[i], r.chroma[i], 0f)
    }
    assertNull(Portals.Walk.parse(bytes.copyOf(bytes.size / 2)))
    assertNull(Portals.Walk.parse(ByteArray(0)))
    assertNull(Portals.Walk.parse(ByteArray(64) { 0x7f }))
  }

  @Test fun theAnalysisKeepsWhatPortalsNeed() {
    val beats = DoubleArray(160) { it * 0.5 }
    val y = FloatArray(80 * Lite.BEAT_SR) { i ->
      val t = i.toDouble() / Lite.BEAT_SR
      (0.3 * sin(2 * PI * (if (floor(t / 16).toInt() % 2 == 0) 220.0 else 277.18) * t)).toFloat()
    }
    val r = Lite.analyse(y, 80.0, beats, IntArray(40) { it * 4 }, DoubleArray(400) { if (it in 35..39) 0.8 else 0.0 })
    val w = r.walk!!
    // sung from 7 s to 8 s: the beat before the bar at 8 s
    assertEquals(listOf(4), w.sung.indices.filter { w.sung[it] > 0 })
    assertEquals(0.8f, w.sung[4], 1e-6f)
    assertEquals(4, w.meter)
    assertEquals(120.0, w.bpm, 0.01)
    assertTrue(w.stable)
    assertEquals(r.downbeats.size - 1, w.bars.size)
    assertEquals(w.bars.size + 1, w.barT.size)
    assertEquals(r.sections.map(::plain), w.sections.map(::plain))
    for (c in w.chroma) assertEquals(1.0, c.sumOf { (it * it).toDouble() }, 1e-3)
  }
}
