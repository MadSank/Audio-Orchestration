package com.saics.player

import ai.onnxruntime.OnnxTensor
import ai.onnxruntime.OrtEnvironment
import ai.onnxruntime.OrtSession
import android.Manifest
import android.content.ContentUris
import android.content.Context
import android.content.pm.PackageManager
import android.database.ContentObserver
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.HandlerThread
import android.os.Looper
import android.os.Process
import android.os.SystemClock
import android.provider.MediaStore
import com.saics.player.engine.Bundle
import com.saics.player.engine.Decoder
import com.saics.player.engine.ENGINE_RATE
import com.saics.player.engine.Lite
import com.saics.player.engine.LiteIndex
import com.saics.player.engine.LiteRoom
import com.saics.player.engine.PortalGraph
import com.saics.player.engine.Portals
import com.saics.player.engine.Singing
import com.saics.player.engine.save
import org.json.JSONObject
import java.io.File
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * Songs the laptop hasn't analysed yet get a Forever bundle on the phone (engine/saics/lite.py).
 * It finds them in the music folder and in Download, one at a time on a background thread, and
 * keeps its bundles in the app's own storage: the audio and `.saics/` are never touched. A song
 * that later arrives with a laptop bundle uses that one instead.
 */
class LiteAnalyzer(private val context: Context, private val onPortals: () -> Unit, private val onChanged: () -> Unit) {
  private val dir = File(context.filesDir, "lite").apply { mkdirs() }
  private val main = Handler(Looper.getMainLooper())
  private val thread = HandlerThread("saics-lite", Process.THREAD_PRIORITY_BACKGROUND).apply { start() }
  private val work = Handler(thread.looper)
  private val index = LiteIndex(File(dir, "index.json"))
  private val queued = HashSet<String>()
  private val trace = ArrayDeque<String>()
  private var observer: ContentObserver? = null
  private val scan = Runnable { onChanged() }

  @Volatile var current: String? = null
    private set
  @Volatile var pending = 0
    private set

  // Progress for the app: the files waiting, in order, and how far the current one has got.
  private val waiting = ArrayList<String>()
  @Volatile private var stage = ""
  @Volatile private var decoding: com.saics.player.engine.Pcm? = null

  /** Where each song stands: waiting (in order), the one being read and how far (0..1), and
   *  the ones that couldn't be read, by file name. */
  fun status(): Map<String, Any?> {
    val queue = synchronized(waiting) { waiting.toList() }
    val pcm = decoding
    val progress = when (stage) {
      "decoding" -> 0.05 + 0.55 * (pcm?.let { it.frames.toDouble() / maxOf(1, it.capacity) } ?: 0.0).coerceIn(0.0, 1.0)
      "listening" -> 0.65
      "beats" -> 0.85
      else -> 0.0
    }
    return mapOf("queue" to queue, "current" to current, "progress" to progress, "unreadable" to index.unreadable())
  }

  private fun log(msg: String) = synchronized(trace) {
    trace.addLast(msg)
    while (trace.size > 40) trace.removeFirst()
  }

  fun dump(): String = "lite: queue=$pending current=$current index=${index.size}\n" + synchronized(trace) { trace.joinToString("\n") }

  /** Watches the media library, so that a finished download starts its analysis. */
  fun start() {
    if (observer != null) return
    observer = object : ContentObserver(main) {
      override fun onChange(selfChange: Boolean) {
        main.removeCallbacks(scan)
        main.postDelayed(scan, SETTLE_MS) // a download changes the entry many times
      }
    }.also { context.contentResolver.registerContentObserver(MediaStore.Audio.Media.EXTERNAL_CONTENT_URI, true, it) }
  }

  fun release() {
    observer?.let { context.contentResolver.unregisterContentObserver(it) }
    observer = null
    main.removeCallbacks(scan)
    thread.quitSafely()
  }

  private fun canReadMedia(): Boolean = Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
    context.checkSelfPermission(Manifest.permission.READ_MEDIA_AUDIO) == PackageManager.PERMISSION_GRANTED

  /** Audio in Download of a song's length. Not the music folder (the scan has it) nor recordings. */
  private fun downloads(): List<Track> {
    if (!canReadMedia()) return emptyList()
    val uri = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
    val cols = arrayOf(
      MediaStore.Audio.Media._ID, MediaStore.Audio.Media.DISPLAY_NAME,
      MediaStore.Audio.Media.RELATIVE_PATH, MediaStore.Audio.Media.DURATION,
    )
    val out = ArrayList<Track>()
    context.contentResolver.query(uri, cols, "${MediaStore.Audio.Media.RELATIVE_PATH} LIKE ?", arrayOf("Download/%"), null)?.use { c ->
      while (c.moveToNext()) {
        val name = c.getString(1) ?: continue
        val ms = c.getLong(3)
        if (ms < MIN_MS || ms > MAX_MS) continue
        val path = (c.getString(2) ?: "") + name
        out.add(Track(ContentUris.withAppendedId(uri, c.getLong(0)).toString(), name.substringBeforeLast('.'), path, "", "original", file = name))
      }
    }
    return out
  }

  private fun nameOf(t: Track) = t.path.substringAfterLast('/')

  /** The library plus Download, with what's been analysed here. Queues whatever has no bundle. */
  fun merge(base: List<Track>): List<Track> {
    // Download's songs come fresh from the media library, so that deleted ones go.
    val folder = base.filterNot { it.uri.startsWith(MEDIA_URI) }
    val names = folder.map { nameOf(it) }.toHashSet()
    val all = folder + downloads().filter { nameOf(it) !in names }
    val keys = LiteIndex.keys(all.map { it.path })
    for ((i, t) in all.withIndex()) { // whose beats these were can't be told any more
      if (keys[i] != nameOf(t) && index[nameOf(t)] != null) work.post { index.put(nameOf(t), null) }
    }
    val merged = all.mapIndexed { i, t ->
      val e = if (t.trackId.isEmpty()) index[keys[i]] else null
      if (e == null || !e.has("bundle")) t else t.copy(
        gainDb = e.getDouble("gain_db"), bundle = Uri.fromFile(File(dir, e.getString("bundle"))).toString(),
        trackId = e.getString("id"), bpm = e.getDouble("bpm"),
      )
    }
    fun queue(t: Track, name: String) {
      if (!queued.add(name)) return
      pending++
      synchronized(waiting) { waiting.add(name) }
      work.post { analyse(t, name) }
    }
    for ((i, t) in merged.withIndex()) if (t.trackId.isEmpty() && index.canTry(keys[i])) queue(t, keys[i])
    // After the new songs: those an earlier version read, once more, for where they are sung.
    for ((i, t) in merged.withIndex()) if (t.trackId.startsWith(ID) && index.unheard(keys[i])) queue(t, keys[i])
    mine = merged.filter { it.trackId.startsWith(ID) }.associate { it.trackId to it.path }
    // Behind the songs waiting, so once they are all read; and now and then on the way in a big folder.
    val build = Runnable { buildPortals() }
    if (mine.size >= built + PORTALS_EVERY) work.postAtFrontOfQueue(build) else work.post(build)
    return merged
  }

  // ── portals between the songs read here ────────────────────────────────────

  @Volatile private var mine: Map<String, String> = emptyMap() // track id -> path
  @Volatile private var built = 0 // how many songs the last portals were for
  private val portalsFile = File(dir, "portals.json")
  private val jukeboxFile = File(dir, "jukebox.json")
  private val madeOf = File(dir, "portals.songs") // the songs they were made of

  /** The portals and Jukebox index made here, or null. The PC's come first: see PlaybackService.usePortals. */
  fun portals(): Uri? = portalsFile.takeIf { it.exists() }?.let { Uri.fromFile(it) }
  fun jukeboxIndex(): Uri? = jukeboxFile.takeIf { it.exists() }?.let { Uri.fromFile(it) }

  /** On the reading thread. Skipped when the songs are the ones it was last made of. */
  private fun buildPortals() {
    val songs = mine
    built = songs.size
    val key = songs.keys.filter { File(dir, "$it.walk").exists() }.sorted().joinToString("\n")
    if (songs.isEmpty() || (portalsFile.exists() && runCatching { madeOf.readText() }.getOrNull() == key)) return
    try {
      val t0 = SystemClock.elapsedRealtime()
      val ready = songs.mapNotNull { (id, path) ->
        val walk = runCatching { Portals.Walk.parse(File(dir, "$id.walk").readBytes()) }.getOrNull() ?: return@mapNotNull null
        val bundle = runCatching { Bundle.parse(File(dir, "$id.json").readText()) }.getOrNull() ?: return@mapNotNull null
        Portals.Song(id, path, walk) to bundle
      }
      val list = ready.map { it.first }
      jukeboxFile.save(Portals.jukebox(list, ready.map { it.second.jumps }, ready.map { it.second.outroBar }))
      val graph = Portals.graph(list)
      portalsFile.save(graph)
      madeOf.save(key)
      log("${PortalGraph.parse(graph)?.tracks?.values?.sumOf { it.portals.size }} portals between ${list.size} songs in ${(SystemClock.elapsedRealtime() - t0) / 1000.0} s")
      main.post(onPortals)
    } catch (e: Exception) {
      log("portals failed: $e")
    } catch (e: OutOfMemoryError) {
      log("portals: out of memory; tries again when the songs change")
    }
  }

  private fun analyse(t: Track, name: String) {
    current = name
    stage = "opening"
    synchronized(waiting) { waiting.remove(name) }
    val t0 = SystemClock.elapsedRealtime()
    val before = index.begin(name)
    try {
      // Before decoding: a whole hour-long file would take the memory the music needs.
      val known = MediaMetadataRetriever().run {
        try {
          setDataSource(context, Uri.parse(t.uri))
          extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()
        } finally {
          release()
        }
      }
      // Before the memory check: such a file would wait for room it can never have.
      val seconds = (known ?: MAX_MS) / 1000.0
      val rt = Runtime.getRuntime()
      val room = LiteRoom.of(seconds, rt.maxMemory(), rt.totalMemory() - rt.freeMemory())
      if (room == LiteRoom.NEVER || (known != null && known > MAX_MS)) {
        val long = known?.let { "${it / 1000} s" } ?: "unknown"
        index.skipped(name, "length $long")
        log("$name: skipped, $long ($room)")
        stage = ""
        current = null
        pending--
        if (pending <= 0) closeModel()
        return
      }
      // The whole song decoded, then as floats: about 12 bytes a frame on the heap the music shares.
      // Without that much free, wait: an out-of-memory crash takes the music down with it.
      if (room != LiteRoom.FITS) {
        index.undo(name, before)
        closeModel() // it may be a long wait
        log("$name: waiting for memory (needs ${(LiteRoom.bytes(seconds) / 1e6).toInt()} MB)")
        stage = ""
        current = null
        work.postDelayed({ analyse(t, name) }, MEMORY_RETRY_MS)
        return
      }
      val opened = Decoder.open(context, Uri.parse(t.uri)) ?: throw IllegalStateException("won't open")
      val (pcm, job) = opened
      stage = "decoding"
      decoding = pcm
      job()
      decoding = null
      // Android can take the decoder away in the middle: half a song's beats would be kept for good.
      if (pcm.failed || (pcm.error != null && !index.lastTry(name))) throw IllegalStateException(pcm.error ?: "no audio came out")
      stage = "listening"
      val frames = pcm.frames
      val duration = frames.toDouble() / ENGINE_RATE
      if (duration * 1000 < MIN_MS || duration * 1000 > MAX_MS) {
        index.skipped(name, "length ${duration.toInt()} s")
        log("$name: skipped, ${duration.toInt()} s")
      } else {
        val mono = FloatArray(frames) { (pcm.left(it) + pcm.right(it)) / 2 }
        val y22 = Lite.halve(mono)
        val spect = Lite.logMel(y22)
        val t1 = SystemClock.elapsedRealtime()
        val (bl, dl) = withModel { run -> Lite.framesToLogits(spect, run) }
        val voice = withVoice { run -> Singing.singing(spect, run) }
        val t2 = SystemClock.elapsedRealtime()
        stage = "beats"
        val (beats, raw) = Lite.beatsFromLogits(bl, dl)
        val result = Lite.analyse(y22, duration, beats, raw, voice)
        val lufs = Lite.integratedLufs(frames, { pcm.left(it) }, { pcm.right(it) })
        val id = ID + Integer.toHexString(name.hashCode())
        result.walk?.let { File(dir, "$id.walk").save(it.toBytes()) }
        File(dir, "$id.json").save(Lite.toJson(result, lufs, duration))
        val bpm = JSONObject(Lite.toJson(result, lufs, duration)).getJSONObject("tempo").getDouble("bpm")
        index.put(name, JSONObject().put("bundle", "$id.json").put("id", id).put("gain_db", -14.0 - lufs).put("bpm", bpm).put("heard", true))
        log(
          "$name: ${duration.toInt()} s of audio in ${(SystemClock.elapsedRealtime() - t0) / 1000.0} s " +
            "(mel ${(t1 - t0) / 1000.0}, model ${(t2 - t1) / 1000.0}): ${beats.size} beats, " +
            "${result.downbeats.size} bars, ${result.sections.size} sections, ${result.jumps.size} jumps, %.1f LUFS, %.2f sung".format(lufs, voice.count { it > 0.5 } / maxOf(1.0, voice.size.toDouble())),
        )
        main.post(onChanged)
      }
    } catch (e: Exception) {
      index.failed(name, e.toString())
      log("$name: failed: $e")
    } catch (e: OutOfMemoryError) {
      log("$name: out of memory; tries again next time")
    }
    decoding = null
    stage = ""
    current = null
    pending--
    if (pending <= 0) closeModel()
  }

  // ── the beat model, and the one that hears singing ─────────────────────────

  private var session: OrtSession? = null
  private var voiceSession: OrtSession? = null

  private fun <T> withModel(block: ((FloatArray, Int) -> Pair<FloatArray, FloatArray>) -> T): T {
    val s = session ?: open(MODEL).also { session = it }
    return block { x, frames -> ask(s, x, frames).let { it[0] to it[1] } }
  }

  private fun withVoice(block: ((FloatArray, Int) -> FloatArray) -> DoubleArray): DoubleArray {
    val s = voiceSession ?: open(VOICE_MODEL).also { voiceSession = it }
    return block { x, frames -> ask(s, x, frames)[0] }
  }

  private fun open(model: String): OrtSession = OrtEnvironment.getEnvironment().createSession(
    context.assets.open(model).use { it.readBytes() },
    OrtSession.SessionOptions().apply {
      setIntraOpNumThreads(MODEL_THREADS)
      // Its cache kept 1.4 GB for as long as songs were being read, and Android closes apps that big.
      setCPUArenaAllocator(false)
      setMemoryPatternOptimization(false)
    },
  )

  /** The model's answers to [frames] mel frames, one row per output. */
  private fun ask(s: OrtSession, x: FloatArray, frames: Int): List<FloatArray> {
    val buf = ByteBuffer.allocateDirect(x.size * 4).order(ByteOrder.nativeOrder()).asFloatBuffer()
    buf.put(x).rewind()
    OnnxTensor.createTensor(OrtEnvironment.getEnvironment(), buf, longArrayOf(1, frames.toLong(), Lite.N_MELS.toLong())).use { input ->
      s.run(mapOf("spect" to input)).use { out ->
        @Suppress("UNCHECKED_CAST")
        return List(out.size()) { (out.get(it).value as Array<FloatArray>)[0] }
      }
    }
  }

  private fun closeModel() {
    session?.close()
    session = null
    voiceSession?.close()
    voiceSession = null
  }

  companion object {
    private const val ID = "phone-"
    private const val PORTALS_EVERY = 25 // songs read before the portals are made again
    private const val MEDIA_URI = "content://media/"
    private const val MODEL = "beat_small.onnx"
    private const val VOICE_MODEL = "singing.onnx"
    private const val MODEL_THREADS = 2
    private const val MEMORY_RETRY_MS = 60_000L
    private const val SETTLE_MS = 5000L
    private const val MIN_MS = 45_000L // ringtones and clips
    private const val MAX_MS = 15 * 60_000L // triage's "long": compilations and hour-long loops
  }
}
