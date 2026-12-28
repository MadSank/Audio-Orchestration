package com.saics.player.engine

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFormat
import android.media.AudioTrack
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.Process
import android.util.Log
import java.util.concurrent.Executors
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.locks.LockSupport
import kotlin.math.roundToInt
import kotlin.random.Random

/**
 * The SAICS playback engine (P6). Three threads:
 * - **audio**: [Renderer] -> AudioTrack (float, 44.1 kHz), real-time, parks while paused;
 * - **scheduler** (this class's loop): loads songs into slots, runs the Forever walk one bar
 *   ahead, turns button intents into [Instruction]s;
 * - **decoder**: [Decoder] fills slots (one song at a time).
 * Public methods may be called from any thread; they enqueue work for the scheduler.
 */
class Engine(private val context: Context, private val listener: Listener) {
  interface Listener {
    /** The song now playing changed (main thread). */
    fun onSong(song: Song?)
    /** Something the engine did: "jump", "version", "track", "repeat", "end" (main thread). */
    fun onAction(kind: String, detail: String)
  }

  class Song(
    val id: String,
    val uri: Uri,
    val bundleUri: Uri?,
    val title: String,
    val group: String,
    val version: String,
    val gainDb: Double,
    val trackId: String = "",
    @Volatile var notLoopable: Boolean = false,
  )

  /** [full]: the analysis as read; [bundle]: the same without the jumps the listener stopped. */
  private class Loaded(val song: Song, val pcm: Pcm, val bundle: Bundle?, val full: Bundle?) {
    var asked = 0 // the sounds being or already measured, one bit each
    var barFrames: IntArray? = null // bar starts (frames); last entry = end of audio
    private var provisional = true
    var walk: ForeverWalk? = null
    var landBar = -1
    var came: Triple<String, Int, Int>? = null // the portal it arrived through
    var cameOffsetMs = 0.0
    var entered = false // the mix walk has this song
    /** Bar starts from the bundle. While the song is still decoding they are provisional (the
     *  last bar's end is unknown): good for finding bars, not for the walk or the song end. */
    fun bars(): IntArray? {
      val b = bundle ?: return null
      if (pcm.complete && provisional) {
        val t = b.barTimes(pcm.frames.toDouble() / ENGINE_RATE)
        barFrames = IntArray(t.size) { (t[it] * ENGINE_RATE).roundToInt().coerceIn(0, pcm.frames) }
        provisional = false
      } else if (barFrames == null && b.downbeats.size > 1) {
        barFrames = IntArray(b.downbeats.size) { (b.beats[b.downbeats[it]] * ENGINE_RATE).roundToInt() }
      }
      return barFrames
    }
    /** Index of the bar containing [frame]; -1 before the first downbeat. */
    fun barAt(frame: Int): Int {
      val b = bars() ?: return -1
      var lo = 0
      var hi = b.size - 1
      if (frame < b[0]) return -1
      while (hi - lo > 1) {
        val mid = (lo + hi) / 2
        if (b[mid] <= frame) lo = mid else hi = mid
      }
      return lo
    }
  }

  private enum class Kind { TRACK, NEXT, HARD_NEXT, PREVIOUS, RESTART, VERSION, MOVE, SEEK }
  private class Intent(val kind: Kind, val target: Song?, var issuedAt: Int = -1, val move: Move? = null, val frame: Int = 0)

  private val slots = Array(SLOTS) { Slot() }
  private val loaded = arrayOfNulls<Loaded>(SLOTS)
  val renderer = Renderer(slots)
  private val main = Handler(Looper.getMainLooper())
  private val work = LinkedBlockingQueue<() -> Unit>()
  // One thread per song being decoded, so a requested version never waits behind a preload.
  private val decoder = Executors.newCachedThreadPool {
    Thread({ Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND); it.run() }, "saics-decode")
  }
  // One at a time: [SoundGain] is pure sums, and the songs it measures are not playing yet, bar one.
  private val measurer = Executors.newSingleThreadExecutor {
    Thread({ Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND); it.run() }, "saics-measure")
  }
  @Volatile private var running = true
  // The Jukebox's beam search takes seconds on a big library: never on the scheduler or main thread.
  private val planner = Executors.newSingleThreadExecutor {
    Thread({ Process.setThreadPriority(Process.THREAD_PRIORITY_BACKGROUND); it.run() }, "saics-plan")
  }

  // Scheduler-thread state.
  private var queue: List<Song> = emptyList()
  private var library: List<Song> = emptyList()
  @Volatile private var index = 0
  private val trail = Trail<Song> { it.group.ifEmpty { it.id } }
  /** The queue's place now (a queue may hold a song twice: Artist vs Artist), for the session and the saved queue. */
  val place get() = index
  /** Shuffle off: Next goes to the next song in the station's order, Forever or not. */
  private var ordered = false
  @Volatile var forever = false // read by UnwoundStage
    private set
  @Volatile var vinylWanted = false // read by UnwoundStage
    private set
  private var intent: Intent? = null
  private var alt: Song? = null // preloaded other version (Forever)
  private var lastSlot = -1
  private var lastKey = Long.MIN_VALUE
  private var landBar = -1 // where a version switch lands (walk.reset)
  private var endRetry = -1 // slot whose song end couldn't be handed over yet (next song loading)
  private var jumpPending: String? = null // the scheduled Forever jump, announced once executed
  private var jumpHeard: String? = null // the same jump for Last ride: "from s|to s|song"
  /** Jumps the listener stopped (Last ride). */
  @Volatile var jumpBans = JumpBans()
    private set

  /** Counts at once: a song already loaded gets its jumps, and its walk from here on, anew. */
  fun setJumpBans(bans: JumpBans) {
    jumpBans = bans
    post {
      for (s in loaded.indices) {
        val l = loaded[s] ?: continue
        val b = l.full?.let { bans.filter(l.song.id, it) } ?: continue
        if (b.jumps == l.bundle?.jumps) continue
        val n = Loaded(l.song, l.pcm, b, l.full)
        loaded[s] = n
        if (s == renderer.slot) {
          n.landBar = maxOf(0, n.barAt(renderer.frame))
          initWalk(n)
        }
      }
    }
  }
  private var executedSeen = 0
  private var starvedSeen = 0
  private val bad = Bans() // songs that wouldn't open or decode just now (the bans run out)
  private val stranded = Stranded()
  private var skipTo: String? = null // a skip's target: it arrives with the two hands, like a portal

  // Mix Web (P4a).
  @Volatile private var graph: PortalGraph? = null
  @Volatile private var graphLoading = false
  private var mix: MixWalk? = null
  // Planned Jukebox: on while its station plays (null otherwise); the walk the engine asks then.
  @Volatile private var jukeIndex: JukeboxIndex? = null
  private var juke: JukeboxWalk? = null
  private var jukeGen = 0 // the latest setJukebox call; an older plan finishing late is dropped
  private var jukeSkipQueued: Boolean? = null // Next (hard?) pressed before the song could be entered
  private var jukeAnnounced = "" // "slot|done" whose "Next: <pinned song>" was said
  private val walker: SongWalk? get() = juke ?: mix
  private var mixOn = false // a station is walking the graph (plain queue otherwise)
  @Volatile private var pool: Set<String>? = null
  private var byTrack: Map<String, Song> = emptyMap()
  /** Artist vs Artist: each song's side (song id → 0 or 1), or null (engine/Versus.kt). */
  private var versus: Map<String, Int>? = null
  /** Not again: song keys (NotAgain.key) kept out of the walk, Next's fallback and the queue. */
  @Volatile private var hidden: Set<String> = emptySet()
  private fun isHidden(s: Song) = hidden.isNotEmpty() && NotAgain.key(s.id, s.group) in hidden
  private var moveInFlight: Move? = null // issued, the song hasn't changed yet
  private var moveRetry: Move? = null // due at the song end, target still loading
  private var plan: Move? = null // the next move on offer (Now Playing)
  private var jumps = 0

  /** For the UI: rebuilt once per bar on the scheduler thread. */
  @Volatile private var snapshot: Map<String, Any?> = emptyMap()
  private val rng = Random(System.nanoTime())

  @Volatile var current: Song? = null
    private set

  private val audioThread = Thread({ audioLoop() }, "saics-audio")
  private val schedThread = Thread({ schedLoop() }, "saics-sched")

  init {
    audioThread.start()
    schedThread.start()
  }

  // ── public API (any thread) ────────────────────────────────────────────────

  fun setLibrary(songs: List<Song>) = post {
    library = songs
    byTrack = songs.filter { it.trackId.isNotEmpty() }.associateBy { it.trackId }
  }

  /** `.saics/portals.json`; null or unreadable: no portals, plain playback and Forever only. */
  fun setPortals(uri: Uri?) {
    graphLoading = uri != null
    post { loadPortals(uri) }
  }

  private fun loadPortals(uri: Uri?) {
    graph = try { uri?.let { readText(it) }?.let { PortalGraph.parse(it) } } finally { graphLoading = false }
    mix = graph?.let { g ->
      MixWalk(g).also { w ->
        w.forever = forever
        w.pool = pool
        w.blocked = { tid -> mixBlocked(tid) }
      }
    }
    loaded.forEach { it?.entered = false }
    log("portal graph: ${graph?.tracks?.size ?: 0} songs")
  }

  /** `.saics/jukebox.json`; null or unreadable: the Jukebox plans with the whole song. */
  fun setJukeboxIndex(uri: Uri?) = post {
    jukeIndex = uri?.let { readText(it) }?.let { JukeboxIndex.parse(it) }
    log("jukebox index: ${jukeIndex?.tracks?.size ?: 0} songs")
  }

  private fun outsidePool(g: PortalGraph, songs: Set<String>? = pool): Set<String> = songs?.let { p -> g.tracks.keys.filterTo(HashSet()) { it !in p } } ?: emptySet()

  /** The Jukebox walks the PC's portals: without one among these songs it would play a single song round and round. */
  fun canJukebox(ids: Set<String>): Boolean = graphLoading || graph?.covers(ids) == true

  /** A planner message with each track id swapped for the song's name (the screen shows it). */
  private fun readable(msg: String): String =
    Regex("phone-[0-9a-f]+|[0-9a-f]{16,}").replace(msg) { m -> byTrack[m.value]?.title ?: "A song" }

  private inline fun <T> named(block: () -> T): T =
    try { block() } catch (e: IllegalArgumentException) { throw IllegalArgumentException(readable(e.message ?: "Can't plan that"), e) }

  /** A plan for the Plan screen, among [songs]: the Jukebox's own, whatever station is playing. Any thread but the
   *  main one (it takes seconds). Throws IllegalArgumentException for bad pins. */
  fun planJukebox(songs: Set<String>, pins: Map<Int, String>, completions: Int, asks: JukeboxAsks = JukeboxAsks.NONE): JukeboxPlan {
    val g = graph ?: throw IllegalArgumentException(NO_JUKEBOX)
    return named { JukeboxPlanner(g, jukeIndex, outsidePool(g, songs)).plan(pins, completions, asks = asks) }
  }

  /** The pins' checks alone, for refusing a bad Start before anything changes (cheap). */
  fun validateJukebox(songs: Set<String>, pins: Map<Int, String>, asks: JukeboxAsks = JukeboxAsks.NONE) {
    val g = graph ?: throw IllegalArgumentException(NO_JUKEBOX)
    named { JukeboxPlanner(g, jukeIndex, outsidePool(g, songs)).validate(pins, asks) }
  }

  /**
   * Planned Jukebox on/off. [pins] (slot -> track id) are planned here, on the scheduler thread,
   * so a graph that is still loading is ready; empty pins: Blind. [from] = (slot, track id) resumes
   * a saved ride mid-plan. The caller then starts the plan's first song with [setQueue].
   */
  fun setJukebox(
    on: Boolean, pins: Map<Int, String> = emptyMap(), completions: Int = JukeboxPlanner.COMPLETIONS,
    from: Pair<Int, String>? = null, asks: JukeboxAsks = JukeboxAsks.NONE, onPlanned: ((String?) -> Unit)? = null,
  ) = post {
    val g = graph
    val gen = ++jukeGen
    jukeSkipQueued = null
    if (!on || g == null) {
      juke = null
      loaded.forEach { it?.entered = false }
      log("jukebox off")
      onPlanned?.let { cb -> main.post { cb(null) } }
      return@post
    }
    val keep = if (from == null) pins else pins.filter { (s, t) -> s > from.first || (s == from.first && t == from.second) }
    // Resuming mid-ride: includes before the saved slot are over (the history is gone with the restart).
    val ask = if (from == null) asks else asks.after(from.first, setOf(from.second), keep.keys)
    val exclude = badTracks() + outsidePool(g)
    val idx = jukeIndex
    planner.execute {
      var error: String? = null
      val plan = try {
        if (keep.isEmpty() && ask.includes.isEmpty() && from == null) null
        else JukeboxPlanner(g, idx, exclude).plan(keep, completions, from?.let { Triple(it.first, it.second, 0) }, asks = ask)
      } catch (e: IllegalArgumentException) {
        error = readable(e.message ?: "Can't plan that")
        null
      } catch (e: NoSuchElementException) { // a saved song that has left the graph
        error = "The saved Jukebox song is gone: starting fresh"
        null
      }
      post {
        if (gen != jukeGen) return@post // switched again while planning
        error?.let { event("error", it) }
        // The first song: the plan's (or the resumed one); Blind picks any song the phone has.
        val first = from?.second?.takeIf { g.tracks.containsKey(it) } ?: plan?.slots?.firstOrNull()?.track
          ?: g.tracks.values.filter { it.walkable && it.id !in exclude && byTrack.containsKey(it.id) }.randomOrNull(rng)?.id
        juke = JukeboxWalk(g, idx, plan, completions, rng, startTrack = first).also { w ->
          w.forever = forever
          w.asks = asks
          w.pool = pool
          w.blocked = { tid -> byTrack[tid]?.id?.let { it in bad } == true }
        }
        loaded.forEach { it?.entered = false }
        log("jukebox on: ${plan?.slots?.size ?: 0} planned slots, first $first")
        onPlanned?.let { cb -> main.post { cb(first) } } // the first slot's song, for the caller to start
      }
    }
  }

  /** Track ids of the songs that won't play just now (never planned). */
  private fun badTracks(): Set<String> = byTrack.filterValues { it.id in bad }.keys

    /** A pin moved while the Jukebox plays: re-plan after the song playing. */
  fun replanJukebox(pins: Map<Int, String>, completions: Int, asks: JukeboxAsks = JukeboxAsks.NONE) = post {
    val w = juke ?: return@post
    val g = graph ?: return@post
    w.completions = completions
    w.asks = asks
    val job = w.replanJob(pins) ?: return@post
    val idx = jukeIndex
    planner.execute {
      val r = runCatching { JukeboxWalk.planFor(g, idx, job) }
      post {
        r.onSuccess { if (juke === w && !w.applyPlan(job, it)) log("re-plan dropped: the slot moved while planning") }
          .onFailure { event("error", readable(it.message ?: "Can't plan that")) }
        lastKey = Long.MIN_VALUE // refresh the card
      }
    }
  }

  /** The station's walk may not go to a song that can't play, or (Artist vs Artist) by the artist playing now. */
  private fun mixBlocked(tid: String): Boolean {
    if (byTrack[tid]?.id?.let { it in bad } == true) return true
    if (byTrack[tid]?.let { isHidden(it) } == true) return true
    val v = versus ?: return false
    return Versus.blocked({ t -> byTrack[t]?.id?.let { v[it] } }, { current?.trackId })(tid)
  }

  /** Artist vs Artist: each song's side (song id → 0 or 1); null: off. The queue sets the order. */
  fun setVersus(sides: Map<String, Int>?) = post { versus = sides }

  /** Not again: the hidden song keys (NotAgain.key). */
  fun setHidden(keys: Set<String>) {
    hidden = keys
  }

  /** A station walks the graph; [songs] is its pool. Off: the queue plays in order. */
  fun setMix(on: Boolean, songs: Set<String>?, ordered: Boolean = false) = post {
    mixOn = on
    this.ordered = ordered
    pool = songs
    mix?.pool = songs
    juke?.pool = songs
  }

  fun stay() = post {
    val p = plan
    mix?.stay(p)
    if (p != null && moveInFlight?.at == p.at && moveInFlight?.to == p.to) {
      renderer.pending.get()?.let { if (it.tag == TAG_MOVE) renderer.pending.compareAndSet(it, null) }
      moveInFlight = null
    }
    log("stay ${p?.to}")
    plan = null
    lastKey = Long.MIN_VALUE // refresh the card
  }

  fun switchVersionTo(song: Song) = post { intent = Intent(Kind.VERSION, song) }

  fun setNotLoopable(id: String, value: Boolean) = post {
    (loaded.firstOrNull { it?.song?.id == id })?.let {
      it.song.notLoopable = value
      it.walk = null
      it.entered = false
    }
    library.firstOrNull { it.id == id }?.notLoopable = value
  }

  /** "Portals from" a song: one row per target, most portals first. */
  fun portalsFrom(trackId: String): List<Map<String, Any?>> {
    val g = graph ?: return emptyList()
    val songs = byTrack
    return g.tracks[trackId]?.portals.orEmpty().filter { !it.sameGroup && it.to in g.tracks }.groupBy { g.tracks.getValue(it.to).key }.map { (_, es) ->
      val best = es.maxByOrNull { it.score }!! // one row per song, whichever versions it lands in
      val t = g.tracks.getValue(best.to)
      mapOf(
        "trackId" to best.to, "title" to (songs[best.to]?.title ?: best.to), "count" to es.size,
        "pair" to best.pair, "bpm" to t.bpm, "camelot" to t.camelot,
      )
    }.sortedByDescending { it["count"] as Int }.take(6)
  }

  /** Song facts and the next move, for the app. */
  fun status(): Map<String, Any?> {
    val l = loaded.getOrNull(renderer.slot) ?: return emptyMap()
    return snapshot + ("bar" to l.barAt(renderer.frame))
  }

  private val mixActive get() = juke != null || (mix != null && (mixOn || forever))

  fun setQueue(songs: List<Song>, start: Int) = post {
    queue = songs
    index = start.coerceIn(0, maxOf(0, songs.size - 1))
    songs.getOrNull(index)?.let {
      bad.forgive(it.id) // chosen by hand: try it again, whatever happened before
      intent = Intent(Kind.TRACK, it)
    }
  }

  /** A new order for what comes after the song playing (Shuffle on or off): nothing is cut. */
  fun replaceQueue(songs: List<Song>) = post {
    queue = songs
    val c = current
    index = if (c == null) -1 else Versus.placeOf(songs, 0) { it.id == c.id } // -1: the next song is the first
  }

  fun play() {
    renderer.playing = true
    LockSupport.unpark(audioThread)
    post {
      if (nothingToPlay()) { // the folder may be back: try them all again
        bad.forgiveAll()
        queue.getOrNull(index)?.let { intent = Intent(Kind.TRACK, it) }
      }
    }
  }

  /** Nothing sounds, nothing is on its way, and no song in the queue will open. */
  private fun nothingToPlay(): Boolean {
    if (queue.isEmpty() || intent != null || moveRetry != null || renderer.pending.get() != null) return false
    val cur = loaded.getOrNull(renderer.slot)
    if (cur != null && (!cur.pcm.complete || renderer.frame < cur.pcm.frames)) return false
    return nextInQueue() == null
  }

  fun pause() {
    renderer.playing = false
  }

  val isPlaying get() = renderer.playing

  fun next(hard: Boolean) = post {
    log("next(hard=$hard) forever=$forever current=${current?.title} versions=${current?.let { versionsOf(it).size }} alt=${alt?.version}")
    val jw = juke
    val here = loaded.getOrNull(renderer.slot)
    if (jw != null) { // Jukebox: always the next slot's song, as planned
      if (here != null && here.entered && jw.current == here.song.trackId) jukeSkip(jw, here, hard)
      else { // still decoding (no bar grid yet): skip as soon as the song is entered
        jukeSkipQueued = hard
        log("next queued: the song is still loading")
      }
      return@post
    }
    if (ordered && queue.isNotEmpty()) { // Shuffle off: the next song in order, also in Forever (which then loops it)
      nextInQueue()?.let {
        renderer.pending.get()?.let { p -> if (p.tag == TAG_JUMP) renderer.pending.compareAndSet(p, null) }
        intent = Intent(if (hard) Kind.HARD_NEXT else Kind.NEXT, it)
      }
      return@post
    }
    val w = mix
    if (!(hard && forever) && w != null && mixActive && here != null && here.entered) {
      val move = w.nextNow(here.barAt(renderer.frame)) // x1: a close portal
      val song = move?.let { byTrack[it.to] }
      if (move != null && song != null) {
        renderer.pending.get()?.let { if (it.tag == TAG_JUMP) renderer.pending.compareAndSet(it, null) }
        intent = Intent(Kind.MOVE, song, move = if (hard) move.copy(kind = "cut", at = -1) else move)
        return@post
      }
    }
    // x2, or x1 with no portal close by: a completely different song, now. Forever stays on.
    // (x1 used to try another version of the song and do nothing when there was none.)
    if (forever || mixActive) {
      val m = if (w != null && here != null && here.entered) w.newSong(here.barAt(renderer.frame)) else null
      val song = m?.let { byTrack[it.to] }
      if (m != null && song != null) {
        renderer.pending.get()?.let { if (it.tag == TAG_JUMP) renderer.pending.compareAndSet(it, null) }
        intent = Intent(Kind.MOVE, song, move = m)
        return@post
      }
      val c = current
      val v = versus
      val other = library.filter { it.id !in bad && !isHidden(it) && (c == null || (it.id != c.id && (c.group.isEmpty() || it.group != c.group))) &&
        (v == null || (v[it.id] != null && v[it.id] != c?.let { cur -> v[cur.id] })) }.randomOrNull(rng)
      if (other != null) {
        renderer.pending.get()?.let { if (it.tag == TAG_JUMP) renderer.pending.compareAndSet(it, null) }
        intent = Intent(Kind.HARD_NEXT, other)
      }
      if (other == null) event("error", "No other song to play")
      return@post
    }
    nextInQueue()?.let { intent = Intent(if (hard) Kind.HARD_NEXT else Kind.NEXT, it) } ?: event("error", "No other song to play")
  }

  private fun jukeSkip(jw: JukeboxWalk, l: Loaded, hard: Boolean) {
    val m = jw.skip(maxOf(0, l.barAt(renderer.frame)), hard)
    val song = byTrack[m.to]
    if (song == null) { // planned but not on the phone: plan around it, then aim again
      jw.markBad(m.to)
      return
    }
    renderer.pending.get()?.let { if (it.tag == TAG_JUMP) renderer.pending.compareAndSet(it, null) }
    intent = Intent(Kind.MOVE, song, move = m)
  }

  /** What Previous means in the Jukebox (owner, 2026-12-15). */
  enum class JukePrev { ONE_MORE, FROM_TOP, FROM_TOP_UNDO }

  /** Previous. In the Jukebox: [juke] ONE_MORE plays this song once more (no seek); FROM_TOP
   *  takes it to its start, keeping the passes played (FROM_TOP_UNDO also takes back the pass a
   *  first tap just added). Elsewhere: restart, or within 5 s the song before (in a mix: the one heard before). */
  fun previous(juke: JukePrev = JukePrev.ONE_MORE) = post {
    val s = renderer.slot
    val sec = if (s >= 0) renderer.frame.toDouble() / ENGINE_RATE else 0.0
    val jw = this.juke
    if (jw != null && jw.current != null) {
      when (juke) {
        JukePrev.ONE_MORE -> jw.addPass()
        JukePrev.FROM_TOP, JukePrev.FROM_TOP_UNDO -> {
          if (juke == JukePrev.FROM_TOP_UNDO) jw.dropPass()
          jw.restartTop()
          intent = current?.let { Intent(Kind.RESTART, it) }
        }
      }
      lastKey = Long.MIN_VALUE // refresh the card (passes, next hand-off)
      return@post
    }
    if (sec < 5.0 && mixActive) trail.back { canPlay(it) }?.let {
      renderer.pending.get()?.let { p -> if (p.tag == TAG_JUMP) renderer.pending.compareAndSet(p, null) }
      intent = Intent(Kind.PREVIOUS, it)
      return@post
    }
    val before = if (sec < 5.0 && !mixActive) UpNext.before(queue, index) { canPlay(it) } else -1
    intent = if (before >= 0) {
      index = before // the song before, not an earlier turn of the same song (a queue may repeat one)
      Intent(Kind.PREVIOUS, queue[index])
    } else current?.let { Intent(Kind.RESTART, it) }
  }

  fun setForever(on: Boolean) = post {
    forever = on
    mix?.forever = on
    juke?.forever = on
    if (!on) renderer.pending.get()?.let { if (it.tag == TAG_JUMP) renderer.pending.compareAndSet(it, null) }
  }

  fun setVinyl(on: Boolean) = post { vinylWanted = on } // applied on the next bar

  // ── End on time (Round 4 experiment; desktop core/endOnTime.ts) ───────────
  // Scheduler thread only, like decide(): the follower is consulted one bar ahead, before any walk.

  private var ending: Fit.Follower? = null
  private var endingSlot = -1
  private var endingDone = false // the real ending is playing: say "done" when it runs out
  /** When the song will reach its real ending (wall-clock ms), or 0. */
  @Volatile var endsAtMs = 0L
    private set

  /**
   * End on time: `seconds` of listening from now, ending on the song's real ending (null: stop).
   * Answers with an "ending" event: "on", "no" (can't, or a song change is on its way), "off",
   * "lost" (a seek moved the song) or "done" (the ending has played out: the service pauses).
   */
  fun endOnTime(seconds: Double?) = post {
    letGoOfEnding(null)
    if (seconds == null) run { event("ending", "off"); return@post }
    val cs = renderer.slot
    val cur = loaded.getOrNull(cs)
    val bars = cur?.bars()
    val b = cur?.bundle
    val waiting = renderer.pending.get()
    if (cur == null || bars == null || b == null || !cur.pcm.complete || (waiting != null && waiting.tag != TAG_JUMP)) run { event("ending", "no"); return@post }
    val frame = renderer.frame
    val boundary = cur.barAt(frame) + 1
    val n = bars.size - 1
    if (boundary < 1 || boundary >= n) run { event("ending", "no"); return@post }
    val rate = renderer.rate.toDouble()
    val barT = DoubleArray(bars.size) { bars[it].toDouble() / ENGINE_RATE }
    val lead = barT[boundary] - frame.toDouble() / ENGINE_RATE
    val plan = Fit.endPlan(barT, b.jumps, seconds * rate - lead, boundary) ?: run { event("ending", "no"); return@post }
    if (waiting != null) renderer.pending.compareAndSet(waiting, null) // a Forever jump already set for that downbeat
    ending = Fit.Follower(plan, n, boundary)
    endingSlot = cs
    endsAtMs = System.currentTimeMillis() + ((lead + plan.seconds) / rate * 1000).toLong()
    decide(cs, cur, boundary - 1) // the bar about to play is the plan's first
    event("ending", "on")
  }

  /** End on time stops following (`why`: the event to send, or null for none). */
  private fun letGoOfEnding(why: String?) {
    if (ending == null && !endingDone && endsAtMs == 0L) return
    ending = null
    endingDone = false
    endingSlot = -1
    endsAtMs = 0L
    if (why != null) event("ending", why)
  }

  fun setVinylComp(db: Double) {
    renderer.vinylComp = Math.pow(10.0, db / 20).toFloat()
  }

  fun duck(level: Float) {
    renderer.duck = level
  }

  /** Play on from [sec] of the song playing, on the nearest downbeat (the record turned by hand). */
  fun seek(sec: Double) = post {
    val l = loaded.getOrNull(renderer.slot) ?: return@post
    var frame = (sec * ENGINE_RATE).roundToInt().coerceIn(0, maxOf(0, l.pcm.frames - ENGINE_RATE))
    val b = l.bars()
    if (b != null) {
      val i = l.barAt(frame)
      frame = if (i < 0) {
        if (frame < b[0] / 2) 0 else b[0]
      } else {
        b[if (i + 1 < b.size - 1 && frame - b[i] > b[i + 1] - frame) i + 1 else i]
      }
    }
    renderer.pending.get()?.let { if (it.tag == TAG_JUMP) renderer.pending.compareAndSet(it, null) }
    jumpPending = null
    intent = Intent(Kind.SEEK, l.song, frame = frame)
  }

  /** A hand on the record: the sound fades out and the walks decide nothing until it lets go. */
  fun hold(on: Boolean) {
    held = on
    renderer.hold = if (on) 0f else 1f
  }

  @Volatile private var held = false

  /** The playing song's downbeats (seconds; null: not analysed) and length, for the record. */
  fun timeline(): Map<String, Any?>? {
    val l = loaded.getOrNull(renderer.slot) ?: return null
    val b = l.bars()
    val frames = l.pcm.length
    return mapOf(
      "id" to l.song.id, "bars" to b?.map { it.toDouble() / ENGINE_RATE },
      "duration" to frames.toDouble() / ENGINE_RATE, "complete" to l.pcm.complete,
    )
  }

  /** What the unwinding record is drawn from (UnwoundStage): the song playing, only ever read. */
  class Look(val id: String, val pcm: Pcm, val bars: IntArray?, val jumps: List<Bundle.Jump>)

  fun look(): Look? = loaded.getOrNull(renderer.slot)?.let { Look(it.song.id, it.pcm, it.bars(), it.bundle?.jumps ?: emptyList()) }

  @Volatile private var jumpIssued: Instruction? = null

  /** The Forever jump about to be taken in the song playing, or null. */
  fun comingJump(): Instruction? = jumpIssued?.takeIf {
    it.from == renderer.slot && renderer.frame < it.at && (renderer.pending.get() === it || renderer.armedSlot >= 0)
  }

  /** Speed (Round 3): song frames per output frame, pitch and tempo together. Positions stay in song time. */
  /** Speed's choice (Speed.ALL); the scheduler sets each song's rate from it and the song's tempo. */
  @Volatile var speedChoice = 0
  private var rateTrack: String? = null
  private var rateChoice = 0

  /** The rate playing now (song frames per output frame). */
  fun rate(): Float = renderer.rate

  fun setRate(rate: Float) {
    renderer.rate = rate.coerceIn(Renderer.MIN_RATE.toFloat(), Renderer.MAX_RATE.toFloat())
  }

  fun positionMs(): Long = renderer.frame * 1000L / ENGINE_RATE
  fun durationMs(): Long = loaded.getOrNull(renderer.slot)?.pcm?.let { if (it.complete) it.frames * 1000L / ENGINE_RATE else null } ?: 0L

  fun release() {
    running = false
    renderer.playing = false
    LockSupport.unpark(audioThread)
    schedThread.interrupt()
    decoder.shutdownNow()
    measurer.shutdownNow()
    loaded.forEach { it?.pcm?.cancelled = true }
  }

  /** Recent scheduler decisions, for `adb shell dumpsys activity service ...PlaybackService`
   *  (this phone filters app logcat output). Never written from the audio thread. */
  private val trace = ArrayDeque<String>()

  private fun log(msg: String) {
    Log.i(TAG, msg)
    synchronized(trace) {
      trace.addLast("%.1f %s".format(android.os.SystemClock.elapsedRealtime() / 1000.0, msg))
      while (trace.size > 200) trace.removeFirst()
    }
  }

  fun dump(): String {
    val head = "slot=${renderer.slot} frame=${renderer.frame} executed=${renderer.executed} playing=${renderer.playing} " +
      "forever=$forever vinyl=$vinylWanted/${renderer.vinylOn} intent=${intent?.kind}->${intent?.target?.title} " +
      "pending=${renderer.pending.get()?.let { "${it.from}@${it.at}->${it.toSlot}:${it.to}" }} alt=${alt?.version}\n" +
      loaded.mapIndexed { i, l ->
        "  slot $i: ${l?.song?.title} [${l?.song?.version}] frames=${l?.pcm?.frames} complete=${l?.pcm?.complete} " +
          "failed=${l?.pcm?.failed} bundle=${l?.bundle != null} walk=${l?.walk != null}"
      }.joinToString("\n")
    return head + "\n" + synchronized(trace) { trace.joinToString("\n") }
  }

  private fun post(f: () -> Unit) {
    work.offer(f)
  }

  // ── audio thread ───────────────────────────────────────────────────────────

  private fun audioLoop() {
    Process.setThreadPriority(Process.THREAD_PRIORITY_URGENT_AUDIO)
    val min = AudioTrack.getMinBufferSize(ENGINE_RATE, AudioFormat.CHANNEL_OUT_STEREO, AudioFormat.ENCODING_PCM_FLOAT)
    val buf = FloatArray(BLOCK * 2)
    val make = { keepTrying({ running }, { ms ->
      log("audio output refused; asking again in $ms ms")
      LockSupport.parkNanos(ms * 1_000_000L)
    }) {
      AudioTrack.Builder()
        .setAudioAttributes(
          AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build(),
        )
        .setAudioFormat(
          AudioFormat.Builder().setEncoding(AudioFormat.ENCODING_PCM_FLOAT).setSampleRate(ENGINE_RATE)
            .setChannelMask(AudioFormat.CHANNEL_OUT_STEREO).build(),
        )
        .setBufferSizeInBytes(maxOf(min * 2, (ENGINE_RATE * 0.12).toInt() * 8))
        .setTransferMode(AudioTrack.MODE_STREAM)
        .build()
    } }
    val out = Outlet(make, { it.play() }, { it.write(buf, 0, BLOCK * 2, AudioTrack.WRITE_BLOCKING) }) {
      log("audio output lost; making another")
      it.release()
      LockSupport.parkNanos(100_000_000L) // a moment for the audio service to come back
    }
    if (!out.open()) return
    var started = false
    while (running) {
      if (!renderer.playing && renderer.fade == 0f) {
        if (started) {
          out.now?.pause()
          started = false
        }
        LockSupport.parkNanos(50_000_000L)
        continue
      }
      if (!started) {
        out.now?.play()
        started = true
      }
      renderer.render(buf, BLOCK)
      if (!out.write()) return
    }
    out.now?.stop()
    out.now?.release()
  }

  // ── scheduler thread ───────────────────────────────────────────────────────

  private fun schedLoop() {
    while (running) {
      try {
        val f = work.poll(TICK_MS, TimeUnit.MILLISECONDS)
        f?.invoke()
        while (true) (work.poll() ?: break).invoke()
        tick()
      } catch (e: InterruptedException) {
        return
      } catch (e: Exception) {
        log("scheduler error: $e") // keep the scheduler alive; a bad bundle must never stop the music
      }
    }
  }

  private fun tick() {
    val cs = renderer.slot
    if (cs != lastSlot) songStarted(cs)
    if (renderer.starved - starvedSeen > ENGINE_RATE / 20) {
      log("decoding behind playback: ${(renderer.starved - starvedSeen) * 1000 / ENGINE_RATE} ms silent, ${loaded.getOrNull(cs)?.song?.title}")
      starvedSeen = renderer.starved
    }
    if (renderer.executed != executedSeen) {
      executedSeen = renderer.executed
      jumpPending?.let { event("jump", it); jumpHeard?.let { h -> event("jumped", h) } }
      jumpPending = null
    } else if (jumpPending != null && renderer.pending.get() == null && renderer.armedSlot < 0) {
      jumpPending = null // dropped (Forever turned off, or a button replaced it)
    }
    resolveIntent()
    if (stranded.check(renderer.playing && nothingToPlay())) {
      renderer.playing = false // the service pauses too
      event("stranded", "None of these songs will open. Check the music folder, then press play.")
    }
    val cur = loaded.getOrNull(cs) ?: run { preload(); return }
    if (cur.song.id != rateTrack || speedChoice != rateChoice) { // Speed is set per song, from its tempo
      rateTrack = cur.song.id
      rateChoice = speedChoice
      setRate(Speed.rateFor(rateChoice, cur.bundle?.bpm ?: 0.0, cur.song.version))
      renderer.sound = Speed.soundFor(rateChoice, cur.song.version)
    }
    if (rateChoice != 0) for (l in loaded) if (l != null) measureSound(l)
    if (endingDone && (cs != endingSlot || renderer.frame >= cur.pcm.frames - ENGINE_RATE / 20)) {
      val done = cs == endingSlot
      if (done) { // stop at once (the service pauses too); Play then goes on to what follows, as at any song end
        renderer.playing = false
        endRetry = cs
      }
      letGoOfEnding(if (done) "done" else "off")
    }
    val bar = cur.barAt(renderer.frame)
    val key = (renderer.executed.toLong() shl 40) or ((cs.toLong() and 0xff) shl 32) or (bar.toLong() and 0xffffffffL)
    if (key != lastKey) {
      lastKey = key
      if (renderer.vinylOn != vinylWanted) renderer.vinylOn = vinylWanted // on the bar
      if (intent == null && !held) decide(cs, cur, bar)
      refreshStatus(cur, bar)
    } else if (intent == null && renderer.pending.get() == null) {
      val retry = moveRetry
      if (retry != null) issueMove(cs, cur, retry)
      else if (cur.bars() == null) decide(cs, cur, bar) // no bundle: only the song end needs handling
      else if (endRetry == cs) songEnd(cs, cur)
    }
    preload()
  }

  /** What follows the bar now playing (one bar ahead), as forever_path would choose. */
  private fun decide(cs: Int, cur: Loaded, bar: Int) {
    if (renderer.pending.get() != null || !cur.pcm.complete) return
    val bars = cur.bars()
    if (bars == null) {
      val p = cur.pcm
      if (p.complete && renderer.frame > p.frames - 5 * ENGINE_RATE) songEnd(cs, cur)
      return
    }
    val n = bars.size - 1
    val boundary = bar + 1
    if (boundary > n) return
    val e = ending
    if (e != null) { // End on time: its plan before any walk
      if (endingSlot != cs) letGoOfEnding("off") // another song is playing
      else {
        val step = e.step(boundary)
        when (step.kind) {
          "play" -> return
          "jump" -> return issueJump(cs, cur, bars, boundary, step.jump!!, "end on time")
          "end" -> { ending = null; endingDone = true; return } // the real ending plays out; tick() says when
          else -> letGoOfEnding("lost") // a seek moved the song: the walks take over again
        }
      }
    }
    if (endingDone) return // nothing follows the ending
    val w = walker
    if (w != null && mixActive && cur.entered) {
      when (val d = w.step(boundary)) {
        MixWalk.Decision.Carry -> {}
        is MixWalk.Decision.Jump -> issueJump(cs, cur, bars, boundary, d.jump, d.why)
        is MixWalk.Decision.Leave -> issueMove(cs, cur, d.move)
      }
      return
    }
    val walk = cur.walk
    if (forever && walk != null) {
      when (val step = walk.step(boundary)) {
        is ForeverWalk.Step.Play -> {
          val j = step.jump ?: return
          issueJump(cs, cur, bars, boundary, j, step.why)
        }
        ForeverWalk.Step.End -> songEnd(cs, cur)
      }
    } else if (boundary == n) {
      songEnd(cs, cur)
    }
  }

  private fun issueJump(cs: Int, cur: Loaded, bars: IntArray, boundary: Int, j: Bundle.Jump, why: String) {
    val b = cur.bundle
    if (b != null && jumpBans.has(cur.song.id, b, j)) return // stopped by the listener: carry on
    val at = bars[minOf(boundary, bars.size - 1)]
    val to = bars[j.toBar]
    if (to + XF_HALF > cur.pcm.frames) return // target not decoded yet: carry on
    val rho = correlation(cur.pcm, at, cur.pcm, to, XF_HALF)
    val ins = Instruction(cs, at, cs, to, XF_HALF, rho, tag = TAG_JUMP, trim = 0f)
    jumpIssued = ins
    renderer.pending.set(ins)
    log("jump ${j.label} ($why) at ${at / ENGINE_RATE.toDouble()}s rho=%.2f".format(rho))
    jumpPending = "${j.label} ($why)" // reported when it executes (see tick)
    jumpHeard = b?.let { "${it.barStart(j.fromBar)}|${it.barStart(j.toBar)}|${cur.song.id}" }
    // A bar ahead: the hand on Now Playing reaches for the record. "label|dir|ms": back (-1) or on
    // (1) in the song, and how long until the seam, so its push lands with the sound.
    event("jump-soon", "${j.label}|${if (j.toBar < boundary) -1 else 1}|${(maxOf(0, at - renderer.frame) * 1000.0 / ENGINE_RATE / renderer.rate).toLong()}") // wall ms: Speed reads song frames faster or slower
    jumps++
  }

  /** Hands a cross-song move to the renderer once the target is decoded far enough. */
  private fun issueMove(cs: Int, cur: Loaded, m: Move): Boolean {
    val bars = cur.bars() ?: return false
    if (m.kind == "end") { // a one-song pool, or Forever with no other version: repeat-one
      cur.pcm.frames.let { end ->
        renderer.pending.set(Instruction(cs, end, cs, 0, 0, gap = (ForeverWalk.REPEAT_ONE_GAP_S * ENGINE_RATE).toInt(), tag = TAG_REPEAT))
      }
      event("repeat", "repeat one")
      moveRetry = null
      return true
    }
    val atEnd = m.at >= bars.size - 1
    val song = byTrack[m.to]
    if (song == null) {
      moveRetry = null
      return false
    }
    if (song.id in bad || slotOf(song)?.let { loaded[it]?.pcm?.failed } == true) {
      unplayable(song)
      moveRetry = if (atEnd) walker?.fallback?.let { m.copy(to = it, toBar = 0) } else null // pick again
      return false
    }
    val s = slotOf(song) ?: load(song)
    val other = s?.let { loaded[it] }
    val ab = other?.bars()
    val to = landFrame(m, ab)
    if (s == null || other == null || !ready(s) || to + XF_HALF > other.pcm.frames) {
      moveRetry = if (atEnd) m else null // mid-song: the moment passes, carry on
      if (!atEnd) log("move to ${song.title} skipped: not decoded yet")
      return false
    }
    val at = if (atEnd) cur.pcm.frames else bars[m.at] + earlyFrames(m)
    val half = if (atEnd) 0 else XF_HALF
    val rho = if (m.kind == "portal" || m.kind == "back") correlation(cur.pcm, at, other.pcm, to, XF_HALF) else 0.0
    val trim = if (atEnd) 0.0 else seamTrimDb(cur, m.at, m)
    renderer.pending.set(Instruction(cs, at, s, to, half, rho, tag = TAG_MOVE, trim = dbToGain(trim), glide = glideFrames(m, ab)))
    moveInFlight = m
    moveRetry = null
    log("${m.kind} ${m.pair} -> ${song.title} bar ${m.toBar} at bar ${m.at} score=%.2f rho=%.2f shift=%.0fms trim=%.1fdB".format(m.score, rho, m.offsetMs, trim))
    return true
  }

  /** Where a move lands: its bar, plus the shift that puts its first beat on the outgoing grid. */
  private fun landFrame(m: Move, ab: IntArray?): Int {
    if (m.toBar <= 0 || ab == null) return 0
    val shift = (m.offsetMs / 1000 * ENGINE_RATE).roundToInt() + earlyFrames(m)
    return maxOf(0, ab[minOf(m.toBar, ab.size - 2)] + shift)
  }

  private fun earlyFrames(m: Move) = (Seams.earlyMs(m.kind, m.toBar) / 1000 * ENGINE_RATE).roundToInt()

  private fun seamTrimDb(cur: Loaded, atBar: Int, m: Move): Double {
    if (!Seams.LANDING_TRIM) return 0.0
    if (m.kind != "portal" && m.kind != "back" && m.kind != "cut" && m.kind != "break") return 0.0
    val a = graph?.tracks?.get(cur.song.trackId)?.levelOut ?: return 0.0
    val b = graph?.tracks?.get(m.to)?.levelIn ?: return 0.0
    return Seams.trimDb(a, atBar, b, m.toBar)
  }

  private fun dbToGain(db: Double) = Math.pow(10.0, db / 20).toFloat()

  private fun glideFrames(m: Move, ab: IntArray?): Int {
    if (ab == null || m.toBar <= 0 || m.toBar >= ab.size - 1) return 0
    return ab[minOf(m.toBar + Seams.GLIDE_BARS, ab.size - 1)] - ab[m.toBar]
  }

  private fun refreshStatus(cur: Loaded, bar: Int) {
    val w = walker
    val g = graph
    val info = g?.tracks?.get(cur.song.trackId)
    val b = cur.bundle
    plan = if (w != null && mixActive && cur.entered) moveInFlight ?: w.peek(bar) else null
    val p = plan
    p?.let { m -> byTrack[m.to]?.let { song -> if (slotOf(song) == null && intent == null) load(song) } }
    val kinds = info?.sections
    val sections = b?.sections.orEmpty()
    val sectionIndex = sections.indexOfFirst { bar >= it.startBar && bar < it.endBar }
    snapshot = mapOf(
      "trackId" to cur.song.trackId, "bpm" to (b?.bpm ?: 0.0), "camelot" to (b?.camelot ?: ""),
      "sections" to sections.mapIndexed { i, x -> mapOf("bars" to (x.endBar - x.startBar), "kind" to (kinds?.getOrNull(i) ?: "section")) },
      "sectionKind" to (kinds?.getOrNull(sectionIndex) ?: ""), "jumps" to jumps,
      "jumpPoints" to b?.jumps?.size, // null: the song hasn't been analysed
      "jukebox" to juke?.let { jukeboxStatus(it) },
      "nextPortal" to p?.let { m ->
        val t = g?.tracks?.get(m.to)
        val song = byTrack[m.to]
        if (t == null || song == null) {
          null
        } else {
          mapOf(
            "kind" to if (m.kind == "portal") "portal" else if (m.kind == "back") "back" else "cut",
            "title" to song.title, "inBars" to maxOf(1, m.at - bar), "pair" to m.pair,
            "bpm" to t.bpm, "camelot" to t.camelot, "landBar" to m.toBar,
          )
        }
      },
    )
  }

  /** The Jukebox for the app: slot, completions, the plan; says "Next: <pinned song>" once per pass. */
  private fun jukeboxStatus(jw: JukeboxWalk): Map<String, Any?> {
    val p = jw.plan
    val next = p?.at(jw.slot + 1)
    val key = "${jw.slot}|${jw.done}"
    if (next != null && next.pinned && !forever && jw.done >= jw.passes - 1 && key != jukeAnnounced) {
      jukeAnnounced = key
      event("jukebox-next", byTrack[next.track]?.title ?: next.track)
    }
    return mapOf(
      "slot" to jw.slot, "done" to jw.done, "completions" to jw.passes, "extra" to jw.extra, "repeats" to (p?.repeats ?: false),
      "plan" to p?.slots?.map { jukeboxRow(it) },
    )
  }

  fun jukeboxRow(s: JukeboxSlot): Map<String, Any?> {
    val song = byTrack[s.track]
    val t = graph?.tracks?.get(s.track)
    return mapOf(
      "slot" to s.slot, "trackId" to s.track, "uri" to song?.id, "title" to (song?.title ?: s.track),
      "pinned" to s.pinned, "included" to s.included, "bpm" to (t?.bpm ?: 0.0), "camelot" to (t?.camelot ?: ""),
      "handoff" to s.handoff?.kind, "score" to (s.handoff?.score ?: 0.0),
    )
  }

  /** The song reached its end: (c) another version / (d) repeat-one in Forever, else the next song. */
  private fun songEnd(cs: Int, cur: Loaded) {
    endRetry = cs
    if (!cur.pcm.complete) return
    val end = cur.pcm.frames
    if (forever) {
      val a = alt
      val s = a?.let { slotOf(it) }
      if (a != null && s != null && ready(s)) {
        renderer.pending.set(Instruction(cs, end, s, 0, 0, tag = TAG_VERSION))
        endRetry = -1
        event("version", a.version + " (song end)")
      } else {
        cur.walk?.repeatOne()
        renderer.pending.set(Instruction(cs, end, cs, 0, 0, gap = (ForeverWalk.REPEAT_ONE_GAP_S * ENGINE_RATE).toInt(), tag = TAG_REPEAT))
        endRetry = -1
        event("repeat", "repeat one")
      }
    } else {
      val nextSong = nextInQueue() ?: return
      val s = slotOf(nextSong) ?: load(nextSong) ?: return // endRetry asks again, for the song after a bad one
      if (!ready(s)) return
      renderer.pending.set(Instruction(cs, end, s, 0, 0, tag = TAG_TRACK))
      endRetry = -1
    }
  }

  /** Turns a button intent into an instruction once its target song is loaded enough. */
  private fun resolveIntent() {
    val it = intent ?: return
    val cs = renderer.slot
    val target = it.target ?: run { intent = null; return }
    val s = slotOf(target) ?: load(target) ?: run {
      // Out just now (a ban began after it was chosen): waiting for it would hold up everything, the song's end too.
      if (intent === it && target.id in bad) unplayable(target)
      return
    }
    if (it.issuedAt >= 0) {
      if (renderer.executed > it.issuedAt && renderer.slot == s) {
        intent = null // done
        if (it.kind == Kind.RESTART || it.kind == Kind.PREVIOUS || it.kind == Kind.TRACK) loaded[s]?.walk?.reset(0)
        if (it.kind == Kind.SEEK) loaded[s]?.let { l -> reenter(l, l.barAt(it.frame)) }
      } else if (renderer.pending.get() == null && renderer.armedSlot != s) {
        it.issuedAt = -1 // something else ran first: issue again
        log("reissue ${it.kind} -> ${target.title} (slot ${renderer.slot}, target $s, executed ${renderer.executed})")
      }
      return
    }
    if (loaded[s]?.pcm?.failed == true) {
      unplayable(target, loaded[s]?.pcm?.error)
      return
    }
    if (!ready(s)) return
    val cur = loaded.getOrNull(cs)
    val now = renderer.frame
    val ins = when (it.kind) {
      Kind.TRACK -> Instruction(cs, -1, s, 0, if (cs >= 0) SWITCH_HALF else 0, tag = TAG_TRACK)
      Kind.HARD_NEXT, Kind.PREVIOUS, Kind.RESTART ->
        Instruction(cs, now + 2048, s, 0, SWITCH_HALF, tag = TAG_TRACK)
      Kind.SEEK -> {
        if (it.frame + SWITCH_HALF > (loaded[s]?.pcm?.frames ?: 0)) return // not decoded that far yet
        Instruction(cs, now + 2048, s, it.frame, SWITCH_HALF, tag = TAG_TRACK)
      }
      Kind.NEXT -> Instruction(cs, nextBarFrame(cur, now), s, 0, SWITCH_HALF, tag = TAG_TRACK)
      Kind.MOVE -> {
        val m = it.move!!
        val other = loaded[s]!!
        val ab = other.bars()
        val to = landFrame(m, ab)
        if (to + XF_HALF > other.pcm.frames) return // not decoded that far yet (retried each tick)
        val bars = cur?.bars()
        var at = if (m.at < 0 || bars == null) now + 2048 else bars[minOf(m.at, bars.size - 1)]
        if (at + earlyFrames(m) - XF_HALF <= now + BLOCK * 2) at = nextBarFrame(cur, now) // decoding took too long
        moveInFlight = m.copy(at = if (cur != null) maxOf(0, cur.barAt(at)) else 0)
        val atBar = if (cur != null) cur.barAt(at) else 0
        at += earlyFrames(m)
        val rho = if (m.kind == "portal" && cur != null) correlation(cur.pcm, at, other.pcm, to, XF_HALF) else 0.0
        val trim = if (cur != null) seamTrimDb(cur, atBar, m) else 0.0
        log("${m.kind} ${m.pair} -> ${target.title} bar ${m.toBar} shift=%.0fms trim=%.1fdB".format(m.offsetMs, trim))
        Instruction(cs, at, s, to, XF_HALF, rho, tag = TAG_MOVE, trim = dbToGain(trim), glide = glideFrames(m, ab))
      }
      Kind.VERSION -> {
        val other = loaded[s]!!
        val cb = cur?.bars()
        val ab = other.bars()
        val at = nextBarFrame(cur, now)
        val land = if (cb != null && ab != null) {
          val b = (cur.barAt(at) * (ab.size - 1).toDouble() / (cb.size - 1)).roundToInt().coerceIn(0, ab.size - 2)
          landBar = b
          ab[b]
        } else {
          landBar = -1
          (now.toLong() * other.pcm.capacity / maxOf(1, cur?.pcm?.capacity ?: 1)).toInt()
        }
        if (land + SWITCH_HALF > other.pcm.frames) return // not decoded that far yet (retried each tick)
        Instruction(cs, at, s, land, SWITCH_HALF, tag = TAG_VERSION)
      }
    }
    // Nothing is playing: the position won't advance to any "at", so start right away.
    renderer.pending.set(if (cs < 0) Instruction(-1, -1, s, ins.to, 0, tag = ins.tag) else ins)
    log("${it.kind} -> ${target.title} [${target.version}] at ${ins.at} to ${ins.to} (now $now)")
    it.issuedAt = renderer.executed
    when (it.kind) {
      Kind.VERSION -> event("version", target.version)
      Kind.TRACK, Kind.MOVE, Kind.SEEK -> {}
      else -> event("track", target.title)
    }
    skipTo = if (it.kind == Kind.HARD_NEXT || it.kind == Kind.NEXT) target.id else null
  }

  /** A song that won't open or decode: never again this session, and whoever wanted it moves on. */
  private fun unplayable(song: Song, why: String? = null, tooLong: Boolean = false) {
    if (bad.strike(song.id)) {
      log("can't play ${song.title}: ${why ?: "no audio came out"}; skipping it for now")
      event("error", if (tooLong) "Skipping ${song.title}: it is over ${Pcm.MAX_MINUTES} minutes long" else "Skipping a song that won't play")
    }
    if (alt?.id == song.id) alt = null
    if (plan?.to == song.trackId) plan = null
    if (song.trackId.isNotEmpty()) juke?.markBad(song.trackId) // plan around it
    val i = slotOf(song)
    if (i != null && i != renderer.slot && i != renderer.armedSlot) {
      loaded[i]?.pcm?.cancelled = true
      loaded[i] = null
      slots[i].pcm = null
    }
    val it = intent
    if (it?.target?.id == song.id) {
      intent = null
      if (it.kind == Kind.TRACK || it.kind == Kind.NEXT || it.kind == Kind.HARD_NEXT) {
        val at = Versus.placeOf(queue, maxOf(index, 0)) { q -> q.id == song.id } // its next turn
        val next = (1..queue.size).map { k -> queue[(maxOf(at, 0) + k) % queue.size] }.firstOrNull { q -> q.id !in bad }
        if (next != null) intent = Intent(it.kind, next)
      } else if (it.kind == Kind.MOVE) next(false) // Next was pressed: the walk picks again, without this song
    }
  }

  /** The next song in the queue that can play. Runs every tick: no list is built. */
  private fun nextInQueue(): Song? = queue.getOrNull(UpNext.after(queue, index) { canPlay(it) })

  private fun canPlay(s: Song) = s.id !in bad && !isHidden(s)

  private fun nextBarFrame(cur: Loaded?, now: Int): Int {
    val b = cur?.bars() ?: return now + 2048
    val i = cur.barAt(now)
    val nb = if (i + 1 < b.size) b[i + 1] else now + 2048
    return if (nb - now < ENGINE_RATE / 4) (if (i + 2 < b.size) b[i + 2] else nb) else nb
  }

  private fun songStarted(cs: Int) {
    lastSlot = cs
    val l = loaded.getOrNull(cs)
    val prev = current
    current = l?.song
    jumps = 0
    moveRetry = null
    if (l != null) {
      val mv = moveInFlight
      moveInFlight = null
      walker?.let { if (prev != null) it.left() }
      l.entered = false
      l.came = null
      if (mv != null && mv.to == l.song.trackId) {
        landBar = mv.toBar
        if (mv.kind == "portal" && prev != null) {
          l.came = Triple(prev.trackId, mv.at, mv.toBar)
          l.cameOffsetMs = mv.offsetMs
        }
        event("portal", "${mv.kind}|${l.song.title}") // only a real portal lands on the beat
        if (mv.kind == "portal") event("mixed", l.song.id) // for Last ride: the song now, which the player hears of next
      } else if (skipTo == l.song.id) {
        event("portal", "cut|${l.song.title}") // a skip: the same two hands, without the beat match
      }
      skipTo = null
      trail.arrived(l.song)
      l.walk?.newVisit() // back in a song it played before: every jump is new again
      index = Versus.placeOf(queue, maxOf(index, 0)) { it.id == l.song.id }.let { if (it >= 0) it else index }
      log("playing ${l.song.title} [${l.song.version}] bundle=${l.bundle != null} decoded=${l.pcm.complete}")
      l.landBar = landBar // a version switch landed mid-song: the walk starts there
      landBar = -1
      initWalk(l)
      alt = null
    }
    main.post { listener.onSong(l?.song) }
  }

  /** After a seek: both walks carry on from [bar] of the same song, as if it had landed there. */
  private fun reenter(l: Loaded, bar: Int) {
    l.walk?.reset(maxOf(0, bar))
    val info = graph?.tracks?.get(l.song.trackId) ?: return
    val w = walker ?: return
    if (l.bundle == null || !l.pcm.complete) return
    val times = l.bundle.barTimes(l.pcm.frames.toDouble() / ENGINE_RATE)
    w.enter(info, times, l.bundle.sections, l.bundle.jumps, l.bundle.outroBar, l.bundle.loopable && !l.song.notLoopable, maxOf(0, bar), null, 0.0)
    l.entered = true
  }

  /** The Forever walk needs the final bar grid, i.e. the whole song decoded. */
  private fun initWalk(l: Loaded) {
    if (l.bundle == null || !l.pcm.complete || l.bars() == null) return
    val times = l.bundle.barTimes(l.pcm.frames.toDouble() / ENGINE_RATE)
    val loopable = l.bundle.loopable && !l.song.notLoopable
    if (l.walk == null) {
      l.walk = ForeverWalk(times, l.bundle.sections, l.bundle.jumps, l.bundle.outroBar, loopable, rng.nextLong()).also { it.forever = true } // only asked in Forever
      if (l.landBar >= 0) l.walk?.reset(l.landBar)
    }
    val info = graph?.tracks?.get(l.song.trackId)
    val w = walker
    if (w != null && info != null && !l.entered) {
      w.enter(info, times, l.bundle.sections, l.bundle.jumps, l.bundle.outroBar, loopable, maxOf(0, l.landBar), l.came, l.cameOffsetMs)
      l.entered = true
      val q = jukeSkipQueued
      val jw = juke
      if (q != null && jw != null && jw === w && jw.current == l.song.trackId && l === loaded.getOrNull(renderer.slot)) {
        jukeSkipQueued = null
        jukeSkip(jw, l, q)
      }
    }
  }

  // ── slots and preloading ───────────────────────────────────────────────────

  private fun versionsOf(s: Song): List<Song> =
    if (s.group.isEmpty()) emptyList() else library.filter { it.group == s.group && it.id != s.id }

  private fun queueLeads(): Boolean {
    val l = loaded.getOrNull(renderer.slot)
    return UpNext.queueLeads(mixActive, l?.entered == true, l?.pcm?.complete == true)
  }

  private fun preload() {
    val c = current
    if (forever && c != null) {
      if (alt == null) alt = versionsOf(c).filter { it.id !in bad }.randomOrNull(rng)
      alt?.let { slotOf(it) ?: load(it) }
    }
    // Near the end of a song on the walk: the fallback target must be ready.
    val here = loaded.getOrNull(renderer.slot)
    if (mixActive && here != null && here.pcm.complete && here.pcm.frames - renderer.frame < 40 * ENGINE_RATE) {
      walker?.fallback?.let { byTrack[it] }?.let { slotOf(it) ?: load(it) }
    }
    // The next song is only needed when this one can end into it.
    if (queueLeads() && (!forever || c == null || versionsOf(c).isEmpty())) nextInQueue()?.let { slotOf(it) ?: load(it) }
    // Bars become available once decoding completes; the walk needs them.
    val l = loaded.getOrNull(renderer.slot)
    if (l != null) initWalk(l)
  }

  /** The chosen sound's gain on a loaded song, once per sound and off this thread ([SoundGain]). */
  private fun measureSound(l: Loaded) {
    val k = Speed.soundFor(rateChoice, l.song.version)
    if (k < 0 || !l.pcm.complete || l.asked and (1 shl k) != 0) return
    l.asked = l.asked or (1 shl k)
    val rate = Speed.rateFor(rateChoice, l.bundle?.bpm ?: 0.0, l.song.version).toDouble()
    val gain = gainOf(l.song)
    measurer.execute { SoundGain.measure(l.pcm, gain, k, rate).let { if (!it.isNaN()) l.pcm.keepSoundDb(k, it) } }
  }

  private fun gainOf(song: Song) = Math.pow(10.0, song.gainDb.coerceIn(-30.0, MAX_BOOST_DB) / 20).toFloat()

  private fun slotOf(s: Song): Int? = loaded.indexOfFirst { it?.song?.id == s.id }.takeIf { it >= 0 }

  private fun ready(s: Int): Boolean {
    val p = loaded[s]?.pcm ?: return false
    return !p.failed && (p.complete || p.frames > 3 * ENGINE_RATE)
  }

  /** Decode [song] into a free slot (never one in use or about to be). */
  private fun load(song: Song): Int? {
    if (song.id in bad) return null
    val busy = setOf(renderer.slot, renderer.armedSlot, renderer.pending.get()?.toSlot ?: -1)
    val keep = setOfNotNull(
      alt?.id, nextInQueue()?.id.takeIf { queueLeads() }, intent?.target?.id,
      plan?.let { byTrack[it.to]?.id }, moveInFlight?.let { byTrack[it.to]?.id }, moveRetry?.let { byTrack[it.to]?.id },
    )
    val free = (0 until SLOTS).firstOrNull { loaded[it] == null }
      ?: (0 until SLOTS).firstOrNull { it !in busy && loaded[it]?.song?.id !in keep }
      ?: return null
    loaded[free]?.pcm?.cancelled = true
    log("load ${song.title} [${song.version}] into slot $free")
    val opened = Decoder.open(context, song.uri) ?: run {
      unplayable(song, Decoder.lastError, Decoder.lastTooLong)
      return null
    }
    val (pcm, job) = opened
    val bundle = song.bundleUri?.let { readText(it) }?.let { Bundle.parse(it) }
    loaded[free] = Loaded(song, pcm, bundle?.let { jumpBans.filter(song.id, it) }, bundle)
    slots[free].pcm = pcm
    slots[free].gain = gainOf(song)
    decoder.execute(job)
    return free
  }

  private fun readText(uri: Uri): String? = try {
    context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() }
  } catch (e: Exception) {
    null
  }

  private fun event(kind: String, detail: String) = main.post { listener.onAction(kind, detail) }

  companion object {
    private const val TAG = "SaicsEngine"
    const val NO_JUKEBOX = "The Jukebox needs songs that flow into each other, and has found none here yet. The other stations play these."
    const val SLOTS = 4
    const val BLOCK = 512
    const val TICK_MS = 10L
    const val XF_HALF = 662 // 15 ms: render.py uses a 30 ms seam crossfade
    const val SWITCH_HALF = 1102 // 25 ms: version / track cut on the downbeat
    const val MAX_BOOST_DB = 10.0
    const val TAG_JUMP = 1
    const val TAG_VERSION = 2
    const val TAG_TRACK = 3
    const val TAG_REPEAT = 4
    const val TAG_MOVE = 5

    /** Normalised correlation of two windows around the seam (render.py's rho). */
    fun correlation(a: Pcm, at: Int, b: Pcm, to: Int, half: Int): Double {
      var ab = 0.0
      var aa = 0.0
      var bb = 0.0
      for (k in -half until half) {
        val i = at + k
        val j = to + k
        if (i < 0 || j < 0 || i >= a.frames || j >= b.frames) continue
        val x = (a.left(i) + a.right(i)).toDouble()
        val y = (b.left(j) + b.right(j)).toDouble()
        ab += x * y; aa += x * x; bb += y * y
      }
      return (ab / (Math.sqrt(aa * bb) + 1e-12)).coerceIn(0.0, 1.0)
    }
  }
}
