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

data class JukeboxSlot(
  val slot: Int, val track: String, val pinned: Boolean, val landBar: Int, val handoff: Handoff?,
  val included: Boolean = false, // an "include" the planner placed inside its range
)

/** The owner's softer asks, beside the pins: [includes] are songs to play somewhere in a range of
 *  slots (the planner picks where); [avoid] keeps rerolled songs out of a slot (slot -> track ids).
 *  [seed] picks one of the many good orders, the same one each time; 0: always the best-scoring one. */
data class JukeboxAsks(val includes: List<Include> = emptyList(), val avoid: Map<Int, Set<String>> = emptyMap(), val seed: Int = 0) {
  data class Include(val track: String, val from: Int, val to: Int)

  /** What still applies once [slot] is playing, with [played] tracks behind it and [pins] (slots)
   *  ahead. Includes not played yet start after [slot]; one whose range no longer has room (the
   *  ride got there first) ends later instead, so it still plays as soon as it can. Several late
   *  ones share the slots they need, so they may come in any order. */
  fun after(slot: Int, played: Set<String>, pins: Set<Int> = emptySet()): JukeboxAsks {
    var next = slot + 1
    var lateEnd = 0
    val left = includes.filter { it.track !in played }.sortedBy { it.to }.map { inc ->
      val from = max(inc.from, slot + 1)
      var at = max(next, from)
      while (at in pins) at++
      next = at + 1
      val late = at > inc.to
      if (late) lateEnd = at
      late to inc.copy(from = from)
    }.map { (late, inc) -> if (late) inc.copy(to = lateEnd) else inc }
    return JukeboxAsks(left, avoid.filterKeys { it > slot }, seed)
  }

  companion object {
    val NONE = JukeboxAsks()
  }
}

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

  private fun check(pins: Map<Int, String>, current: Triple<Int, String, Int>?, asks: JukeboxAsks = JukeboxAsks.NONE) {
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
      pins[current.first + 1]?.let { next ->
        require(key(next) != key(current.second)) { "$next is playing now, so it can't also be next: pin it at least two slots later" }
      }
    }
    val seen = groups.toMutableSet()
    for (inc in asks.includes) {
      val t = graph.tracks[inc.track]
      require(t != null) { "${inc.track}: not in the portal graph" }
      require(t.walkable && inc.track !in exclude) { "${inc.track}: can't be included (it's on Not again, or has no way in or out)" }
      require(inc.from >= 1 && inc.to >= inc.from) { "${inc.track}: the range ${inc.from} to ${inc.to} is empty" }
      require(seen.add(t.key)) { "${inc.track}: already pinned or included (or another version of it is)" }
      if (current != null && t.key != key(current.second)) {
        require(inc.to > current.first) { "${inc.track}: its slots (${inc.from} to ${inc.to}) have already played" }
      }
    }
  }

  /** The pins' checks alone (no planning): cheap enough for the main thread. */
  fun validate(pins: Map<Int, String>, asks: JukeboxAsks = JukeboxAsks.NONE) = check(pins, null, asks)

  /** Fills the slots up to the last pin (or the last include's range); [current] = (slot, track,
   *  landing bar) re-plans from the song playing. Includes land inside their range; avoided songs
   *  stay out of their slot. A rerolled include moves within its range; with nowhere else to go
   *  it stays (the ride matters more than the reroll). */
  fun plan(
    pins: Map<Int, String>, completions: Int = COMPLETIONS, current: Triple<Int, String, Int>? = null, beam: Int = BEAM,
    asks: JukeboxAsks = JukeboxAsks.NONE,
  ): JukeboxPlan {
    check(pins, current, asks)
    val included = asks.includes.map { it.track }.filter { current == null || key(it) != key(current.second) }.toSet()
    if (asks.avoid.values.none { a -> a.any { it in included } }) return search(pins, completions, current, beam, asks)
    return try {
      search(pins, completions, current, beam, asks)
    } catch (e: IllegalArgumentException) {
      search(pins, completions, current, beam, asks.copy(avoid = asks.avoid.mapValues { (_, a) -> a - included }))
    }
  }

  private fun search(
    pins: Map<Int, String>, completions: Int, current: Triple<Int, String, Int>?, beam: Int, asks: JukeboxAsks,
  ): JukeboxPlan {
    val start = current?.first ?: 1
    // A song playing now (any version of it) has had its include.
    val inc = asks.includes.filter { current == null || key(it.track) != key(current.second) }
    val last = (pins.keys + start + inc.map { it.to }).max()
    val heldGroups = pins.values.map { key(it) }.toSet() + inc.map { key(it.track) }
    val walkable = graph.tracks.values.filter { it.walkable && it.id !in exclude }.map { it.id }.sorted()
    val cands = walkable.filter { key(it) !in heldGroups }
    val cache = HashMap<Triple<String, Int, String>, Handoff>()
    fun hand(x: String, land: Int, y: String) = cache.getOrPut(Triple(x, land, y)) {
      handoff(graph.tracks.getValue(x), land, graph.tracks.getValue(y), completions)
    }
    fun worth(x: String, h: Handoff, y: String) = h.value + wobble(asks.seed, x, y)
    fun gapOf(x: String, y: String) = tempoGap(graph.tracks.getValue(x).bpm, graph.tracks.getValue(y).bpm)
    fun due(slot: Int, used: Set<String>) = inc.filter { it.to == slot && key(it.track) !in used }

    /** The songs that may take [slot] after [used] groups: a pin, an include that's due, else
     *  the bridges and any include whose range is open. */
    fun options(slot: Int, used: Set<String>): List<String> {
      // Look ahead: by each include deadline, the open (unpinned) slots from here must hold every
      // include still to place by then. Too few: this path can't work. Exactly enough: this slot
      // must take one of them (several includes sharing a range would otherwise all wait for the
      // last slot, and only one fits there).
      val left = inc.filter { key(it.track) !in used }
      var tight: Int? = null
      for (end in left.map { it.to }.distinct().sorted()) {
        val need = left.count { it.to <= end }
        val free = (slot..end).count { pins[it] == null }
        if (need > free) return emptyList()
        if (need == free && tight == null) tight = end
      }
      pins[slot]?.let { return listOf(it) }
      val avoid = asks.avoid[slot].orEmpty()
      tight?.let { end -> return left.filter { it.to <= end && slot >= it.from && it.track !in avoid }.map { it.track } }
      val open = left.filter { slot >= it.from && it.track !in avoid }.map { it.track }
      return cands.filter { key(it) !in used && it !in avoid } + open
    }

    fun stuck(slot: Int, used: Set<String>): Nothing {
      val d = due(slot, used).firstOrNull() ?: inc.firstOrNull { it.to >= slot && key(it.track) !in used }
      throw IllegalArgumentException(
        if (d != null) "${d.track}: no room between slots ${d.from} and ${d.to} (a pin or another included song is in the way)"
        else "slot $slot: nothing can play there",
      )
    }

    var states: List<St> = if (current != null) {
      listOf(St(0.0, 0.0, listOf(current.second), listOf(current.third), emptyList(), setOf(key(current.second)), false))
    } else {
      options(1, emptySet()).map { St(0.0, 0.0, listOf(it), listOf(0), emptyList(), setOf(key(it)), false) }
    }
    if (states.isEmpty()) stuck(1, emptySet())
    for (slot in (start + 1)..last) {
      val nxt = ArrayList<St>()
      for (st in states) {
        val x = st.path.last()
        for (y in options(slot, st.used)) {
          val h = hand(x, st.lands.last(), y)
          nxt.add(St(st.value + worth(x, h, y), st.gap + gapOf(x, y), st.path + y, st.lands + h.toBar, st.hs + h, st.used + key(y), st.rep))
        }
      }
      if (nxt.isEmpty() && pins[slot] == null && states.all { due(slot, it.used).isEmpty() }) {
        // the pool is too small: allow a repeat (never the song before or after)
        val after = pins[slot + 1]?.let { key(it) }
        val avoid = asks.avoid[slot].orEmpty()
        for (st in states) {
          val x = st.path.last()
          for (y in walkable) {
            if (key(y) == key(x) || key(y) == after || y in avoid || inc.any { key(it.track) == key(y) }) continue
            val h = hand(x, st.lands.last(), y)
            nxt.add(St(st.value + worth(x, h, y) - 0.5, st.gap + gapOf(x, y), st.path + y, st.lands + h.toBar, st.hs + h, st.used + key(y), true))
          }
        }
      }
      if (nxt.isEmpty()) stuck(slot, states.first().used)
      nxt.sortWith(order)
      states = nxt.take(beam)
    }
    val best = states.minWithOrNull(order) ?: return JukeboxPlan(emptyList(), false, completions)
    val incAt = inc.associateBy { it.track }
    val slots = best.path.mapIndexed { i, id ->
      val s = start + i
      val r = incAt[id]
      JukeboxSlot(s, id, s in pins, best.lands[i], best.hs.getOrNull(i), included = r != null && s in r.from..r.to && s !in pins)
    }
    return JukeboxPlan(slots, best.rep, completions)
  }

  companion object {
    const val COMPLETIONS = 2 // owner's default; a setting (1-5)
    const val BEAM = 256
    const val CUT_TEMPO_SPAN = 0.08
    const val WOBBLE = 0.35 // under the 0.5 between the best cut and the weakest portal

    /** A small, repeatable nudge on x into y, so another seed gives another good order. */
    fun wobble(seed: Int, x: String, y: String): Double {
      if (seed == 0) return 0.0
      var h = (seed * 31 + x.hashCode()) * 31 + y.hashCode() // then mixed well (murmur3's last step)
      h = (h xor (h ushr 16)) * -0x7a143595
      h = (h xor (h ushr 13)) * -0x3d4d51cb
      return WOBBLE * ((h xor (h ushr 16)) ushr 1) / Int.MAX_VALUE
    }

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
  private val pace: Pair<Double, Double> = ForeverWalk.PACE,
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
  var extra = 0 // passes added to this song with Previous (one more time); gone at the next slot
    private set
  /** Passes this song plays: the setting plus any added with Previous. */
  val passes: Int get() = completions + extra
  /** Includes and rerolls, kept for re-plans mid-ride. */
  var asks: JukeboxAsks = JukeboxAsks.NONE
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
      extra = 0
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

  private fun finalPass() = !forever && done >= passes - 1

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
      if (forever || done < passes) {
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
    w.forever = forever // only then: otherwise its completions must be able to come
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

  /** Previous: one more pass of this song, where it is (no seek). */
  fun addPass() {
    extra++
  }

  /** Undoes [addPass] (a second Previous tap: that one meant "from the top"). */
  fun dropPass() {
    if (extra > 0) extra--
  }

  /** Previous twice (helmet: three times): the song from its top; the passes played still count. */
  fun restartTop() {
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
    extra = 0
    return prev
  }

  /** What a re-plan needs, taken on the walk's thread; the planning itself may run elsewhere ([planFor]). */
  class ReplanJob(
    val keep: Map<Int, String>, val slot: Int, val track: String, val land: Int, val completions: Int, val exclude: Set<String>,
    val asks: JukeboxAsks = JukeboxAsks.NONE,
  )

  fun replanJob(pins: Map<Int, String>): ReplanJob? {
    val c = cur ?: return null
    val keep = pins.filter { (s, t) -> s > slot || (s == slot && t == c.id) }
    val played = history.filterNotNull().toSet() + c.id
    return ReplanJob(keep, slot, c.id, land, completions, excluded(), asks.after(slot, played, keep.keys))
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
    if (p.slots.none { it.slot > slot && it.track == id }) return
    val out = excluded() // the planner refuses a pin or an include it's told to leave out
    asks = asks.copy(includes = asks.includes.filter { it.track !in out })
    try {
      replan(p.pins.filterValues { it !in out })
    } catch (e: IllegalArgumentException) {
      plan = null // no order works any more: on without a plan, rather than stuck at this song
    }
  }

  companion object {
    /** The beam search for [job]; any thread. */
    fun planFor(graph: PortalGraph, index: JukeboxIndex?, job: ReplanJob): JukeboxPlan =
      JukeboxPlanner(graph, index, job.exclude).plan(job.keep, job.completions, Triple(job.slot, job.track, job.land), asks = job.asks)
  }
}
