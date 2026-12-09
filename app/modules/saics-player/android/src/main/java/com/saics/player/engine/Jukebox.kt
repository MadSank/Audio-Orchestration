package com.saics.player.engine

import org.json.JSONObject
import kotlin.math.abs
import kotlin.math.max
import kotlin.math.min
import kotlin.random.Random

/**
 * The Planned Jukebox on the phone: engine/saics/jukebox.py (same rules and constants; keep the
 * two in step). Design: docs/superpowers/specs/2026-12-03-planned-jukebox-design.md.
 */

/** `.saics/jukebox.json` (engine/saics/schema.py JukeboxIndex): per-song facts for the planner. */
class JukeboxIndex(val tracks: Map<String, Entry>) {
  class Entry(val finalFrom: Int, val cutAt: Int, val barS: Double)

  companion object {
    const val SCHEMA = "saics.jukebox/1"

    /** Null when missing, unreadable or another schema: the planner uses the whole song. */
    fun parse(text: String): JukeboxIndex? = try {
      val o = JSONObject(text)
      if (o.optString("schema") != SCHEMA) {
        null
      } else {
        val ts = o.getJSONObject("tracks")
        val out = HashMap<String, Entry>()
        for (id in ts.keys()) {
          val t = ts.getJSONObject(id)
          out[id] = Entry(t.getInt("final_from"), t.getInt("cut_at"), t.getDouble("bar_s"))
        }
        JukeboxIndex(out)
      }
    } catch (e: Exception) {
      null
    }
  }
}

/** How the song in one slot hands off into the next slot's file. */
data class Handoff(
  val kind: String, // portal | cut
  val at: Int, // exit bar in the outgoing song
  val toBar: Int, // landing bar in the next one
  val score: Double,
  val pair: String,
  val offsetMs: Double,
  val value: Double, // portal: 1 + score; cut: [0, 1) from tempo, key and exits
)

data class JukeboxSlot(val slot: Int, val track: String, val pinned: Boolean, val landBar: Int, val handoff: Handoff?)

data class JukeboxPlan(val slots: List<JukeboxSlot>, val repeats: Boolean, val completions: Int) {
  fun at(slot: Int): JukeboxSlot? = slots.firstOrNull { it.slot == slot }
  fun trackAt(slot: Int): String? = at(slot)?.track
  val pins: Map<Int, String> get() = slots.filter { it.pinned }.associate { it.slot to it.track }
}

object Camelot {
  /** portals.camelot_compatible: same key, a neighbour on the wheel, or the relative key. */
  fun compatible(a: String, b: String): Boolean {
    if (a.length < 2 || b.length < 2) return false
    val na = a.dropLast(1).toIntOrNull() ?: return false
    val nb = b.dropLast(1).toIntOrNull() ?: return false
    if (a.last() == b.last()) return Math.floorMod(na - nb, 12) in setOf(0, 1, 11)
    return na == nb
  }
}

/** jukebox.plan_queue / handoff. [exclude]: songs the phone can't play (never planned). */
class JukeboxPlanner(private val graph: PortalGraph, private val index: JukeboxIndex?, private val exclude: Set<String> = emptySet()) {
  fun finalFrom(t: PortalGraph.Track): Int = index?.tracks?.get(t.id)?.finalFrom ?: 0
  fun cutAt(t: PortalGraph.Track): Int = index?.tracks?.get(t.id)?.cutAt ?: t.bars
  fun barS(t: PortalGraph.Track): Double = index?.tracks?.get(t.id)?.barS ?: if (t.bpm > 0) 240.0 / t.bpm else 2.0

  /** The best hand-off from [x] (entered at [land]) into [y], on x's final stretch. */
  fun handoff(x: PortalGraph.Track, land: Int, y: PortalGraph.Track, completions: Int): Handoff {
    val ff = finalFrom(x)
    val late = completions == 1 && land >= ff
    var best: PortalGraph.Edge? = null
    for (e in x.portals) {
      if (e.to != y.id || e.sameGroup || e.score < MixWalk.PORTAL_SCORE_MIN || !y.walkable) continue
      if (e.fromBar < ff || e.fromBar >= x.bars) continue
      if (late && (e.fromBar - land) * barS(x) < MixWalk.MIN_DWELL_S) continue
      if (best == null || e.score > best.score) best = e
    }
    best?.let { return Handoff("portal", it.fromBar, it.toBar, it.score, it.pair, it.offsetMs, 1.0 + it.score) }
    var at = cutAt(x)
    if (late && at <= land) at = x.bars
    return Handoff("cut", at, y.entries.first(), 0.0, "cut", 0.0, cutValue(x, y))
  }

  private class St(
    val value: Double, val gap: Double, val path: List<String>, val lands: List<Int>, val hs: List<Handoff>,
    val used: Set<String>, val rep: Boolean,
  ) {
    val ids = path.joinToString("\u0000")
  }

  private val order = compareBy<St>({ -it.value }, { it.gap }, { it.ids })

  private fun key(id: String) = graph.tracks.getValue(id).key

  private fun check(pins: Map<Int, String>, current: Triple<Int, String, Int>?) {
    for ((slot, id) in pins) {
      require(slot >= 1) { "slot $slot: slots start at 1" }
      val t = graph.tracks[id]
      require(t != null) { "$id: not in the portal graph" }
      require(t.walkable && id !in exclude) { "$id: can't be pinned (it's on Not again, or has no way in or out)" }
    }
    val order = pins.keys.sorted()
    for ((a, b) in order.zipWithNext()) require(b - a >= 2) { "slots $a and $b: pinned songs need a song between them" }
    val groups = order.map { key(pins.getValue(it)) }
    require(groups.size == groups.toSet().size) { "two pinned songs are versions of the same song" }
    if (current != null) {
      for (s in order) require(s > current.first || (s == current.first && pins[s] == current.second)) { "slot $s has already played" }
    }
  }

  /** The pins' checks alone (no planning): cheap enough for the main thread. */
  fun validate(pins: Map<Int, String>) = check(pins, null)

  /** Fills the slots up to the last pin; [current] = (slot, track, landing bar) re-plans from the song playing. */
  fun plan(pins: Map<Int, String>, completions: Int = COMPLETIONS, current: Triple<Int, String, Int>? = null, beam: Int = BEAM): JukeboxPlan {
    check(pins, current)
    val start = current?.first ?: 1
    val last = (pins.keys + start).max()
    val pinnedGroups = pins.values.map { key(it) }.toSet()
    val walkable = graph.tracks.values.filter { it.walkable && it.id !in exclude }.map { it.id }.sorted()
    val cands = walkable.filter { key(it) !in pinnedGroups }
    val cache = HashMap<Triple<String, Int, String>, Handoff>()
    fun hand(x: String, land: Int, y: String) = cache.getOrPut(Triple(x, land, y)) {
      handoff(graph.tracks.getValue(x), land, graph.tracks.getValue(y), completions)
    }
    fun gapOf(x: String, y: String) = tempoGap(graph.tracks.getValue(x).bpm, graph.tracks.getValue(y).bpm)

    var states: List<St> = when {
      current != null -> listOf(St(0.0, 0.0, listOf(current.second), listOf(current.third), emptyList(), setOf(key(current.second)), false))
      1 in pins -> listOf(St(0.0, 0.0, listOf(pins.getValue(1)), listOf(0), emptyList(), setOf(key(pins.getValue(1))), false))
      else -> cands.map { St(0.0, 0.0, listOf(it), listOf(0), emptyList(), setOf(key(it)), false) }
    }
    for (slot in (start + 1)..last) {
      val nxt = ArrayList<St>()
      val pin = pins[slot]
      val options = if (pin != null) listOf(pin) else cands
      for (st in states) {
        val x = st.path.last()
        for (y in options) {
          if (pin == null && key(y) in st.used) continue
          val h = hand(x, st.lands.last(), y)
          nxt.add(St(st.value + h.value, st.gap + gapOf(x, y), st.path + y, st.lands + h.toBar, st.hs + h, st.used + key(y), st.rep))
        }
      }
      if (nxt.isEmpty()) { // the pool is too small: allow a repeat (never the song before or after)
        val after = pins[slot + 1]?.let { key(it) }
        for (st in states) {
          val x = st.path.last()
          for (y in walkable) {
            if (key(y) == key(x) || key(y) == after) continue
            val h = hand(x, st.lands.last(), y)
            nxt.add(St(st.value + h.value - 0.5, st.gap + gapOf(x, y), st.path + y, st.lands + h.toBar, st.hs + h, st.used + key(y), true))
          }
        }
      }
      nxt.sortWith(order)
      states = nxt.take(beam)
    }
    val best = states.minWithOrNull(order) ?: return JukeboxPlan(emptyList(), false, completions)
    val slots = best.path.mapIndexed { i, id -> JukeboxSlot(start + i, id, (start + i) in pins, best.lands[i], best.hs.getOrNull(i)) }
    return JukeboxPlan(slots, best.rep, completions)
  }

  companion object {
    const val COMPLETIONS = 2 // owner's default; a setting (1-5)
    const val BEAM = 256
    const val CUT_TEMPO_SPAN = 0.08

    /** Relative tempo difference with half and double time folded in. */
    fun tempoGap(a: Double, b: Double): Double {
      if (a <= 0 || b <= 0) return 1.0
      return listOf(1.0, 2.0, 0.5).minOf { r -> abs(a * r - b) / min(a * r, b) }
    }

    fun cutValue(x: PortalGraph.Track, y: PortalGraph.Track): Double {
      val tempo = max(0.0, 1.0 - tempoGap(x.bpm, y.bpm) / CUT_TEMPO_SPAN)
      val key = if (Camelot.compatible(x.camelot, y.camelot)) 1.0 else 0.0
      return 0.5 * tempo + 0.4 * key + 0.1 * (if (y.exits > 0) 1.0 else 0.0)
    }
  }
}

/**
 * jukebox.JukeboxWalk: plays a plan (or Blind), one bar ahead of the audio. The engine calls
 * [enter] when a song starts (or after a seek) and [step] once per bar. A song's end is a
 * completion: the walk answers a repeat-one ("end") until the last one, then the hand-off.
 */
class JukeboxWalk(
  private val graph: PortalGraph,
  private val index: JukeboxIndex?,
  plan: JukeboxPlan?,
  completions: Int = JukeboxPlanner.COMPLETIONS,
  private val rng: Random = Random(System.nanoTime()),
  private val pace: Pair<Double, Double> = 60.0 to 120.0,
  startTrack: String? = null,
) : SongWalk {
  /** Songs per pass; the owner may change it mid-ride (Re-plan). */
  var completions = completions
  var plan: JukeboxPlan? = plan
    private set
  var slot = plan?.slots?.firstOrNull()?.slot ?: 1
    private set
  var done = 0 // completions finished in this song
    private set
  override var forever = false
  override var pool: Set<String>? = null
  override var blocked: (String) -> Boolean = { false }
  val history = ArrayList<String?>() // track per slot played, slot 1 first

  private val bad = HashSet<String>()
  private var cur: PortalGraph.Track? = null
  val current: String? get() = cur?.id
  private var land = 0
  private var walk: ForeverWalk? = null
  private var finalFrom = 0
  private var n = 0
  private var expectBack: String? = null
  private var blind: Pair<String, Handoff>? = null
  private var sections: List<Bundle.Section> = emptyList()
  private var awaiting: String? = startTrack // the plan's first song; anything entered before it is the old station's

  private fun excluded(): Set<String> {
    val p = pool ?: return bad.toSet()
    return bad + graph.tracks.keys.filter { it !in p } // only songs the phone has
  }

  private fun planner() = JukeboxPlanner(graph, index, excluded())

  override val fallback: String? get() = if (cur == null) null else target().first

  override fun enter(
    track: PortalGraph.Track, times: DoubleArray, secs: List<Bundle.Section>, jumps: List<Bundle.Jump>,
    outro: Int?, loopable: Boolean, bar: Int, came: Triple<String, Int, Int>?, cameOffset: Double,
  ) {
    awaiting?.let { if (track.id != it) return else awaiting = null }
    val prev = cur
    if (prev != null && track.id != prev.id && track.key != prev.key) {
      if (expectBack != track.id) slot++ // a hand-off, a skip, or a replacement: the next slot
      done = 0
      blind = null
    } // another version of the same song (the Versions sheet): same slot, same completions
    expectBack = null
    cur = track
    land = max(0, bar)
    n = times.size - 1
    sections = secs
    val w = ForeverWalk(times, secs, jumps, outro, loopable, rng.nextLong(), pace)
    if (bar > 0) w.reset(bar)
    walk = w
    finalFrom = index?.tracks?.get(track.id)?.finalFrom ?: w.lastBack?.plus(1) ?: 0
    while (history.size < slot) history.add(null)
    history[slot - 1] = track.id
  }

  private fun finalPass() = !forever && done >= completions - 1

  /** (next slot's file, hand-off from here): from the plan, else Blind. */
  fun target(): Pair<String, Handoff> {
    val c = cur!!
    val p = plan
    val nxt = p?.at(slot + 1)
    if (nxt != null) {
      val here = p.at(slot)
      val h = here?.handoff?.takeIf { here.track == c.id && here.landBar == land }
        ?: planner().handoff(c, land, graph.tracks.getValue(nxt.track), completions)
      return nxt.track to h
    }
    blind?.let { return it }
    val recent = history.takeLast(MixWalk.NO_REPEAT_COUNT).filterNotNull().mapNotNull { graph.tracks[it]?.key }.toSet()
    var best: Triple<Double, String, Handoff>? = null
    for (id in graph.tracks.keys.sorted()) {
      val t = graph.tracks.getValue(id)
      if (!t.walkable || id in bad || blocked(id) || pool?.contains(id) == false || t.key in recent || t.key == c.key) continue
      val h = planner().handoff(c, land, t, completions)
      val v = h.value + rng.nextDouble() * 0.02
      if (best == null || v > best.first) best = Triple(v, id, h)
    }
    val pick = best?.let { it.second to it.third } ?: run {
      val other = graph.tracks.values.filter { it.walkable && it.key != c.key && it.id !in bad }.minByOrNull { it.id }?.id ?: c.id
      other to planner().handoff(c, land, graph.tracks.getValue(other), completions)
    }
    blind = pick
    return pick
  }

  override fun step(bar: Int): MixWalk.Decision {
    val c = cur ?: return MixWalk.Decision.Carry
    val w = walk ?: return MixWalk.Decision.Carry
    if (bar >= n) {
      if (!forever) done++ // Forever holds the song without using up its completions
      if (forever || done < completions) {
        w.repeatOne()
        land = 0
        return MixWalk.Decision.Leave(Move("end", c.id, 0, bar, "repeat"))
      }
      val (id, h) = target() // the planned exit didn't happen: cut at the end
      return MixWalk.Decision.Leave(Move("cut", id, h.toBar, bar, "cut"))
    }
    val fin = finalPass()
    w.stopAt = if (fin) finalFrom else Int.MAX_VALUE
    if (fin) {
      val (id, h) = target()
      if (bar == h.at) return MixWalk.Decision.Leave(Move(h.kind, id, h.toBar, bar, h.pair, h.score, h.offsetMs))
    }
    return when (val r = w.step(bar)) {
      is ForeverWalk.Step.Play -> r.jump?.let { MixWalk.Decision.Jump(it, r.why) } ?: MixWalk.Decision.Carry
      ForeverWalk.Step.End -> MixWalk.Decision.Carry
    }
  }

  private fun isPhrase(bar: Int): Boolean {
    if (bar == 0) return true
    val s = sections.firstOrNull { bar >= it.startBar && bar < it.endBar } ?: return false
    return (bar - s.startBar) % 4 == 0
  }

  private fun nextPhrase(bar: Int): Int {
    for (b in (bar + 1) until n) if (isPhrase(b)) return b
    return n
  }

  /** Next: into the next slot's file. A portal within NEXT_REACH_BARS, else a cut on the next
   *  phrase (hard: the next downbeat), landing where a portal into it would. */
  fun skip(bar: Int, hard: Boolean): Move {
    val (id, _) = target()
    val c = cur!!
    val into = c.portals.filter { it.to == id && !it.sameGroup && it.score >= MixWalk.PORTAL_SCORE_MIN }
    if (!hard) {
      into.filter { it.fromBar > bar && it.fromBar <= bar + MixWalk.NEXT_REACH_BARS }.maxByOrNull { it.score }?.let {
        return Move("portal", id, it.toBar, it.fromBar, it.pair, it.score, it.offsetMs)
      }
    }
    val landing = into.maxByOrNull { it.score }?.toBar ?: graph.tracks.getValue(id).entries.first()
    return Move("cut", id, landing, if (hard) bar + 1 else nextPhrase(bar), "cut")
  }

  /** Previous: the song from its top, completions back to 0. */
  fun restart() {
    done = 0
    land = 0
    walk?.resetBans()
    walk?.reset(0)
  }

  /** Previous within 5 s: the previous slot's song (slot 1: a restart). The engine then plays it. */
  fun back(): String {
    val c = cur!!
    if (slot <= 1) {
      restart()
      return c.id
    }
    slot--
    val prev = plan?.trackAt(slot) ?: history.getOrNull(slot - 1) ?: c.id
    expectBack = prev
    done = 0
    return prev
  }

  /** What a re-plan needs, taken on the walk's thread; the planning itself may run elsewhere ([planFor]). */
  class ReplanJob(val keep: Map<Int, String>, val slot: Int, val track: String, val land: Int, val completions: Int, val exclude: Set<String>)

  fun replanJob(pins: Map<Int, String>): ReplanJob? {
    val c = cur ?: return null
    val keep = pins.filter { (s, t) -> s > slot || (s == slot && t == c.id) }
    return ReplanJob(keep, slot, c.id, land, completions, excluded())
  }

  /** Installs [plan] if the walk is still where [job] found it; false: dropped (the slot moved). */
  fun applyPlan(job: ReplanJob, plan: JukeboxPlan): Boolean {
    if (cur?.id != job.track || slot != job.slot) return false
    this.plan = plan
    blind = null
    return true
  }

  /** A pin moved: re-plan every slot after this one; the song playing stays. */
  fun replan(pins: Map<Int, String>) {
    val job = replanJob(pins) ?: return
    applyPlan(job, planFor(graph, index, job))
  }

  /** The next hand-off, once the song is on its last pass (shown on Now Playing). */
  override fun peek(bar: Int): Move? {
    if (cur == null || !finalPass()) return null
    val (id, h) = target()
    return if (h.at > bar) Move(h.kind, id, h.toBar, h.at, h.pair, h.score, h.offsetMs) else null
  }

  override fun left() {}

  override fun stay(m: Move?) {}

  /** This song won't play on the phone: plan around it from the slot playing. */
  override fun markBad(id: String) {
    bad.add(id)
    blind = null
    val p = plan ?: return
    if (p.slots.any { it.slot > slot && it.track == id }) replan(p.pins.filterValues { it != id })
  }

  companion object {
    /** The beam search for [job]; any thread. */
    fun planFor(graph: PortalGraph, index: JukeboxIndex?, job: ReplanJob): JukeboxPlan =
      JukeboxPlanner(graph, index, job.exclude).plan(job.keep, job.completions, Triple(job.slot, job.track, job.land))
  }
}
