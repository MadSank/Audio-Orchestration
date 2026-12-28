package com.saics.player

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.KeyEvent
import android.widget.Toast
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.session.LibraryResult
import androidx.media3.session.MediaLibraryService
import androidx.media3.session.MediaLibraryService.LibraryParams
import androidx.media3.session.MediaLibraryService.MediaLibrarySession
import androidx.media3.session.MediaSession
import com.google.common.collect.ImmutableList
import com.saics.player.engine.Engine
import com.saics.player.engine.Arc
import com.saics.player.engine.FileCovers
import com.saics.player.engine.Heard
import com.saics.player.engine.HelmetMap
import com.saics.player.engine.HelmetTour
import com.saics.player.engine.JumpBans
import com.saics.player.engine.NotAgain
import com.saics.player.engine.RideLog
import com.saics.player.engine.OnlineFiles
import com.saics.player.engine.UpNext
import com.saics.player.engine.LikeThis
import com.saics.player.engine.Voice
import com.saics.player.engine.SpeakerRule
import com.saics.player.engine.Speed
import com.saics.player.engine.NextTitle
import com.saics.player.engine.StartPromise
import com.saics.player.engine.Versus
import com.saics.player.engine.JukeboxAsks
import com.saics.player.engine.SaicsPlayer
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit

/** One playable song from the music folder (plus its song group / version from .saics). */
data class Track(
  val uri: String,
  val title: String,
  val path: String,
  val group: String,
  val version: String,
  val gainDb: Double = 0.0, // to -14 LUFS, from the track's analysis bundle (0 when missing)
  val bundle: String = "", // document uri of its .saics/tracks/<id>.json ("" = none)
  val trackId: String = "", // bundle id ("" = not analysed)
  val file: String = "", // relative to the folder holding .saics (the key in override files)
  val groupName: String = "",
  val bpm: Double = 0.0,
  val camelot: String = "",
  val notLoopable: Boolean = false,
) {
  fun toSong() = Engine.Song(
    uri, Uri.parse(uri), bundle.takeIf { it.isNotEmpty() }?.let { Uri.parse(it) }, title, group, version, gainDb,
    trackId, notLoopable,
  )

  fun toJson(): JSONObject = JSONObject()
    .put("uri", uri).put("title", title).put("path", path).put("group", group).put("version", version)
    .put("gainDb", gainDb).put("bundle", bundle).put("trackId", trackId).put("file", file)
    .put("groupName", groupName).put("bpm", bpm).put("camelot", camelot).put("notLoopable", notLoopable)

  fun toMediaItem(): MediaItem = MediaItem.Builder()
    .setMediaId(uri)
    .setUri(Uri.parse(uri))
    .setRequestMetadata(MediaItem.RequestMetadata.Builder().setMediaUri(Uri.parse(uri)).build())
    .setMediaMetadata(
      MediaMetadata.Builder().setTitle(title).setSubtitle(version).setIsPlayable(true).build(),
    )
    .build()

  fun toMap(): Map<String, Any?> =
    mapOf("uri" to uri, "title" to title, "path" to path, "group" to group, "version" to version, "gainDb" to gainDb, "bundle" to bundle,
          "trackId" to trackId, "file" to file, "groupName" to groupName, "bpm" to bpm, "camelot" to camelot,
          "notLoopable" to notLoopable)

  companion object {
    fun fromJson(o: JSONObject) = Track(
      o.getString("uri"), o.optString("title"), o.optString("path"),
      o.optString("group"), o.optString("version", "original"), o.optDouble("gainDb", 0.0),
      o.optString("bundle", ""), o.optString("trackId", ""), o.optString("file", ""),
      o.optString("groupName", ""), o.optDouble("bpm", 0.0), o.optString("camelot", ""),
      o.optBoolean("notLoopable", false),
    )
  }
}

/**
 * The media service the Cardo talks to: the SAICS engine (P6: Forever jumps, live Vinyl,
 * version switches) behind a Media3 session, with the helmet button mapping, audio feedback,
 * audio focus (duck for navigation prompts, pause/resume for calls), pause on Bluetooth
 * disconnect, never the phone speaker, and playback resumption.
 */
class PlaybackService : MediaLibraryService() {
  lateinit var player: SaicsPlayer
  lateinit var buttons: HelmetButtons
  lateinit var feedback: Feedback
  private var session: MediaLibrarySession? = null
  private val main = Handler(Looper.getMainLooper())

  var library: List<Track> = emptyList()
    private set
  // Saved for the stations; the Jukebox keeps its own, off at the start of every ride.
  private val foreverSetting = ForeverSetting(false)
  val forever: Boolean get() = foreverSetting.now
  var vinyl = false
  var station = 0
  var announceTitles = false
  /** Round 4 experiments (Not again, Tempo arc): off until switched on in the app. */
  var experiments = false

  /** Look up lyrics for the songs played (their titles and artists go to LRCLIB;
   *  app/src/Lookups.tsx does it): off until the user switches it on. */
  var online = false
  val onlineFiles by lazy { OnlineFiles(File(filesDir, "online")) }
  /** The covers inside the music files, read one at a time in the background. */
  private val covers by lazy {
    val one = ThreadPoolExecutor(1, 1, 30, TimeUnit.SECONDS, LinkedBlockingQueue()).apply { allowCoreThreadTimeOut(true) }
    FileCovers(File(cacheDir, "covers"), one, { CoverReader.jpeg(this, Uri.parse(it)) }) { main.post { player.refresh() } }
  }
  val buttonLog = ArrayDeque<Map<String, Any?>>()
  var listener: ((String, Map<String, Any?>) -> Unit)? = null

  private val audio by lazy { getSystemService(Context.AUDIO_SERVICE) as AudioManager }
  private val live by lazy { LiveCard(this) }
  private val lite by lazy { LiteAnalyzer(this, { usePhonePortals(); emitState() }) { setLibrary(library) } }

  /** Playback started from the app screen may use the phone speaker; anything else (helmet keys,
   *  focus regain after a call, resumption) never may once a headset has been connected. */
  private val speakerRule by lazy {
    val saved = if (prefs.contains("headsetSeen")) prefs.getBoolean("headsetSeen", true) else null
    SpeakerRule(saved, usedBefore = prefs.contains("library")) { prefs.edit().putBoolean("headsetSeen", it).apply() }
  }
  private var uiPlayUntil = 0L
  fun allowSpeakerBriefly() {
    uiPlayUntil = SystemClock.elapsedRealtime() + 3000
  }
  private val prefs by lazy { getSharedPreferences(PREFS, MODE_PRIVATE) }

  override fun onCreate() {
    super.onCreate()
    if (hasPrivateOutput()) speakerRule.headset() else speakerRule.headsetSeen // decided before a library is saved
    player = SaicsPlayer(this).also { p ->
      p.resolve = { item ->
        library.firstOrNull { it.uri == item.mediaId }?.toSong()
          ?: Track(item.mediaId, item.mediaMetadata.title?.toString() ?: "", "", "", "").toSong()
      }
      p.itemFor = { song -> library.firstOrNull { it.uri == song.id }?.toMediaItem() }
      p.coverFor = { song -> covers.cover(song.uri.toString())?.let { Uri.fromFile(it) } }
      p.onEngineAction = ::onEngineAction
    }
    feedback = Feedback(this) { duck -> player.engine.duck(if (duck) 0.3f else 1f) }
    feedback.onError = { text ->
      main.post {
        lastError = text to System.currentTimeMillis()
        emitState()
      }
    }
    buttons = HelmetButtons(::onButton) { ev ->
      buttonLog.addFirst(ev)
      while (buttonLog.size > 100) buttonLog.removeLast()
      emit("onButton", ev)
    }
    loadSettings()
    loadArc()
    loadHeard()
    loadRide() // before anything plays: stopped jumps stay stopped
    main.postDelayed(arcTick, ARC_TICK_MS)
    library = lite.merge(library)
    lite.start()
    player.engine.setLibrary(library.map { it.toSong() })
    player.engine.setForever(forever)
    player.engine.setVinyl(vinyl)
    player.engine.setVinylComp(VINYL_COMP_DB)
    prefs.getString("portals", null)?.let { player.engine.setPortals(Uri.parse(it)) } ?: usePhonePortals()
    prefs.getString("jukeboxIndex", null)?.let { player.engine.setJukeboxIndex(Uri.parse(it)) }
    if (station == JUKEBOX && !prefs.contains("portals") && lite.portals() == null) station = 0 // a folder without the PC's analysis since
    if (station == JUKEBOX) resumeJukebox() else resumeStation()
    player.addListener(object : Player.Listener {
      override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
        currentTrack()?.let { if (nextTitle.started(it.group.ifEmpty { it.uri }, SystemClock.elapsedRealtime())) feedback.say("Next: ${it.title}") }
        saveState()
        emitState()
      }

      override fun onIsPlayingChanged(isPlaying: Boolean) {
        if (isPlaying) guardSpeaker()
        saveState()
        emitState()
      }
    })
    audio.registerAudioDeviceCallback(deviceCallback, main)
    val launch = packageManager.getLaunchIntentForPackage(packageName)
    val builder = MediaLibrarySession.Builder(this, player, Callback())
    if (launch != null) {
      builder.setSessionActivity(
        PendingIntent.getActivity(this, 0, launch, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT),
      )
    }
    session = builder.build()
    instance = this
  }

  override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaLibrarySession? = session

  /** `adb shell dumpsys activity service com.saics.app/com.saics.player.PlaybackService` */
  override fun dump(fd: java.io.FileDescriptor?, writer: java.io.PrintWriter, args: Array<out String>?) {
    writer.println(player.engine.dump())
    writer.println("live card: ${live.status}")
    writer.println("headset seen: ${speakerRule.headsetSeen}")
    writer.println(lite.dump())
    // Newest first: what the helmet buttons sent and what they did (for adb-driven button tests).
    buttonLog.take(12).forEach { e ->
      writer.println("button: ${e["type"]} ${e["button"]} x${e["count"]} ${e["keyName"] ?: ""} at ${e["at"]}")
    }
  }

  private var started = false

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (intent?.action == Intent.ACTION_MEDIA_BUTTON) {
      val first = !started
      main.postDelayed({ keepStartPromise(first) }, StartPromise.WAIT_MS)
    }
    started = true
    return super.onStartCommand(intent, flags, startId)
  }

  /** See [StartPromise]: in the foreground for a moment, unless music already put it there. */
  private fun keepStartPromise(first: Boolean) {
    if (instance !== this || Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val foreground = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) foregroundServiceType != 0 else null
    if (!StartPromise.owed(foreground, first)) return
    getSystemService(NotificationManager::class.java)
      .createNotificationChannel(NotificationChannel("saics.start", "Started by a button", NotificationManager.IMPORTANCE_MIN))
    val note = Notification.Builder(this, "saics.start")
      .setSmallIcon(androidx.media3.session.R.drawable.media3_notification_small_icon)
      .setContentTitle("SAICS is ready")
      .build()
    try {
      startForeground(START_NOTE, note)
      // Music on its way takes over with its own notification; otherwise there's nothing to show.
      @Suppress("DEPRECATION")
      if (!player.playWhenReady) stopForeground(true)
    } catch (e: IllegalStateException) {
      // Android no longer allows it: the service wasn't started as a foreground one, so nothing was promised.
    }
  }

  override fun onTaskRemoved(rootIntent: Intent?) {
    // Swiping SAICS away in Recents closes it, as with any music app: stop the music and the service.
    // (The helmet's play button can still start it again later through playback resumption.)
    // Media3 keeps the service in the foreground for 10 minutes after a pause, so pause() then
    // stopSelf() leaves it (and its notification) running: this is its way to really stop.
    saveState()
    prefs.edit().commit() // waits for the saved state to reach the disk before the process ends
    pauseAllPlayersAndStopSelf()
    // The app's own controller keeps the service bound, so Media3 would leave a paused notification
    // up: take it down and end the process, so nothing of SAICS is left running. The next launch
    // (or a helmet press, through playback resumption) starts it fresh from the saved state.
    // (Cancelled last, just before the end: Media3 posts it again when the pause lands.)
    val notes = getSystemService(NOTIFICATION_SERVICE) as android.app.NotificationManager
    android.os.Handler(mainLooper).postDelayed({
      notes.cancelAll()
      android.os.Process.killProcess(android.os.Process.myPid())
    }, 400)
  }

  override fun onDestroy() {
    main.removeCallbacks(arcTick)
    saveArc()
    saveState()
    audio.unregisterAudioDeviceCallback(deviceCallback)
    session?.run {
      player.release()
      release()
    }
    session = null
    live.cancel()
    lite.release()
    feedback.release()
    instance = null
    super.onDestroy()
  }

  // ── helmet actions (PLAN.md button mapping) ──────────────────────────────────

  private val tour = HelmetTour()
  private val tourEnd = Runnable {
    if (!tour.on(SystemClock.elapsedRealtime())) feedback.say("The buttons work again.", always = true)
    emitState()
  }

  /** "Learn the buttons" (the Helmet screen): presses say what they do until it ends. */
  fun setTour(on: Boolean) {
    main.removeCallbacks(tourEnd)
    if (on) {
      tour.start(SystemClock.elapsedRealtime())
      main.postDelayed(tourEnd, HelmetTour.IDLE_MS)
      feedback.say("Press a button, once, twice or three times.", always = true)
    } else {
      tour.stop()
    }
    emitState()
  }

  private fun onButton(button: HelmetButtons.Button, count: Int) {
    tour.heard(button.name, count, SystemClock.elapsedRealtime())?.let { said ->
      main.removeCallbacks(tourEnd)
      if (tour.on(SystemClock.elapsedRealtime())) main.postDelayed(tourEnd, HelmetTour.IDLE_MS)
      feedback.say(said, always = true)
      emitState()
      return
    }
    when (HelmetMap.action(button.name, count)) {
      HelmetMap.Action.PLAY_PAUSE -> togglePlay()
      HelmetMap.Action.VINYL -> toggleVinyl()
      HelmetMap.Action.STATION -> cycleStation()
      HelmetMap.Action.NEXT -> next(hardCut = false)
      HelmetMap.Action.CUT -> next(hardCut = true)
      HelmetMap.Action.SPEED -> stepSound()
      HelmetMap.Action.PREVIOUS -> previous()
      HelmetMap.Action.FOREVER -> toggleForever()
      HelmetMap.Action.SHUFFLE -> if (station == JUKEBOX) jukeboxFromTop(undo = false) else toggleShuffle()
    }
  }

  fun togglePlay() {
    if (player.playWhenReady) {
      player.pause() // the engine fades out over 100 ms
    } else {
      if (player.mediaItemCount == 0) restoreQueue()
      if (player.mediaItemCount == 0 && library.isNotEmpty()) startStation(station, announce = false)
      player.prepare()
      player.play()
    }
  }

  /** Next x1: in Forever another version of the song (on the next bar), else the next portal.
   *  Next x2: a completely different song, in Forever too (Forever stays on and loops it). */
  fun next(hardCut: Boolean) {
    player.engine.next(hardCut)
    feedback.earcon("step")
    if (hardCut) main.postDelayed({ feedback.earcon("step") }, 120) // the spec's double tick
    if (announceTitles && !forever) currentTrack()?.let { nextTitle.pressed(it.group.ifEmpty { it.uri }, SystemClock.elapsedRealtime()) }
    emit("onAction", mapOf("action" to if (hardCut) "cut" else "next"))
  }

  /** Previous (helmet x1, or the media controls): in the Jukebox one more pass of this song. */
  fun previous() {
    player.engine.previous(Engine.JukePrev.ONE_MORE)
    feedback.earcon("step")
    if (station == JUKEBOX) main.postDelayed({ feedback.say("Once more") }, 150)
    emit("onAction", mapOf("action" to "previous"))
  }

  private val nextTitle = NextTitle()
  private var lastPreviousTap = 0L

  /** The on-screen |<. In the Jukebox: one tap, one more pass; a second tap within
   *  [DOUBLE_TAP_MS], the song from its top instead (the pass the first tap added is taken back). */
  fun previousTap() {
    val now = SystemClock.elapsedRealtime()
    if (station == JUKEBOX && now - lastPreviousTap < DOUBLE_TAP_MS) {
      lastPreviousTap = 0L
      jukeboxFromTop(undo = true)
      return
    }
    lastPreviousTap = now
    previous()
  }

  /** The Jukebox song from its top; the passes it has played still count. */
  fun jukeboxFromTop(undo: Boolean) {
    player.engine.previous(if (undo) Engine.JukePrev.FROM_TOP_UNDO else Engine.JukePrev.FROM_TOP)
    feedback.earcon("step")
    main.postDelayed({ feedback.say("From the top") }, 150)
    emit("onAction", mapOf("action" to "previous"))
  }

  /** What the engine did, for spoken feedback and the app. */
  private fun onEngineAction(kind: String, detail: String) {
    when (kind) {
      "version" -> if (!detail.endsWith("(song end)")) feedback.say(detail.replace('_', ' '))
      "jukebox-next" -> feedback.say("Next: $detail")
      "ending" -> when (detail) { // End on time (experiment)
        "on" -> END_MINUTES.getOrNull(endStep)?.let { feedback.say("Ending in $it minutes") }
        "no" -> { endStep = -1; feedback.confirm("error", "This song can't end on time from here.") }
        "done" -> { endStep = -1; player.pause() }
        else -> endStep = -1 // off, or lost (a seek moved the song)
      }
      "error" -> feedback.confirm("error", detail)
      "stranded" -> { player.pause(); feedback.confirm("error", detail) }
      "jumped" -> detail.split("|", limit = 3).let { (from, to, uri) -> rode("jump", uri, from.toDouble(), to.toDouble()) }
      "mixed" -> rode("mix", detail)
    }
    emit("onAction", mapOf("action" to kind, "detail" to detail))
    ((player.engine.status()["jukebox"] as? Map<*, *>)?.get("slot") as? Int)?.let { prefs.edit().putInt("jukeboxSlot", it).apply() }
    saveState()
    emitState()
  }

  fun toggleForever() {
    foreverSetting.toggle()
    player.engine.setForever(forever)
    feedback.confirm(if (forever) "on" else "off", if (forever) "Forever on" else "Forever off")
    saveSettings()
    emitState()
  }

  fun toggleVinyl() {
    vinyl = !vinyl
    player.engine.setVinyl(vinyl) // switches on the next bar, 200 ms crossfade
    feedback.confirm(if (vinyl) "on" else "off", if (vinyl) "Vinyl on" else "Vinyl off")
    saveSettings()
    emitState()
  }

  fun cycleStation() {
    val off = buildSet {
      if (!canJukebox()) add(JUKEBOX) // no portals: the PC hasn't analysed these songs
      if (versusPool().isEmpty()) add(VERSUS)
      if (!experiments || arcRange() == null) add(ARC) // Tempo arc: an experiment, and it needs analysed tempos
      if (!experiments || likeSeedHere() == null) add(LIKE) // More like this: an experiment, from an analysed song playing
      if (!experiments) add(RARE) // Rarely played: an experiment
    }
    val next = HelmetMap.nextStation(station, STATIONS.size, off)
    when (next) {
      ARC -> startArc(ARC_RING_MINUTES, announce = true)
      LIKE -> startLike(announce = true)
      else -> startStation(next, announce = true)
    }
  }

  // ── Tempo arc (Round 4 experiment; desktop core/arc.ts) ────────────────────

  /** The arc being ridden: its length, the seconds heard, its tempo range and the target its pool was made for. */
  private class ArcRun(val minutes: Int, var played: Double, val lo: Double, val hi: Double, var poolAt: Double = 0.0) {
    fun target() = Arc.bpm(played, minutes * 60.0, lo, hi)
  }
  private var arc: ArcRun? = null

  /** The Tempo arc always walks: an arc has no order. */
  private fun walks(index: Int) = shuffle || index == ARC || index == LIKE // More like this walks too

  // ── More like this (Round 4 experiment; desktop core/likeThis.ts) ─────────

  /** The song More like this started from (its key and tempo). */
  private var likeSeed: Track? = null

  /** The song playing, when it is analysed (a key and a tempo) and not in the Jukebox. */
  private fun likeSeedHere(): Track? {
    if (station == JUKEBOX) return null
    val here = currentTrack()?.let { h -> library.firstOrNull { it.uri == h.uri } } ?: return null
    return here.takeIf { it.trackId.isNotEmpty() && it.bpm > 0 }
  }

  /**
   * From the song playing, a walk through songs in a compatible key near its tempo. The song
   * carries on; what follows is like it. False without an analysed song playing, or in the Jukebox.
   */
  fun startLike(announce: Boolean): Boolean {
    val seed = likeSeedHere() ?: run {
      feedback.confirm("error", "More like this needs an analysed song playing.")
      return false
    }
    upNext = null
    likeSeed = seed
    station = LIKE
    player.engine.setVersus(null)
    val pool = stationPool(LIKE)
    player.engine.setMix(true, pool.map { it.trackId }.filter { it.isNotEmpty() }.toSet(), ordered = false)
    player.replaceUpcoming(stationQueue(LIKE, pool, seed).map { it.toMediaItem() })
    if (announce) feedback.confirm("step", "More like ${seed.title}")
    saveSettings()
    saveState()
    emitState()
    return true
  }

  private fun likePool(): List<Track> {
    val seed = likeSeed ?: return emptyList()
    val songs = library.filter { it.trackId.isNotEmpty() && it.bpm > 0 }
    val ids = LikeThis.pool(LikeThis.Song(seed.trackId, seed.camelot, seed.bpm), songs.map { LikeThis.Song(it.trackId, it.camelot, it.bpm) }, LIKE_POOL)
    return songs.filter { it.trackId in ids }
  }

  private fun arcRange() = Arc.range(library.filter { it.trackId.isNotEmpty() }.map { it.bpm })

  /** Over `minutes`, from the library's calm end to its lively end and back. False without analysed tempos. */
  fun startArc(minutes: Int, announce: Boolean): Boolean {
    val (lo, hi) = arcRange() ?: run {
      feedback.confirm("error", "Tempo arc needs analysed songs.")
      return false
    }
    arc = ArcRun(minutes.coerceIn(10, 240), 0.0, lo, hi)
    saveArc()
    startStation(ARC, announce)
    return station == ARC
  }

  private fun arcPool(): List<Track> {
    val a = arc ?: return emptyList()
    val analysed = library.filter { it.trackId.isNotEmpty() && it.bpm > 0 }
    a.poolAt = a.target()
    val ids = Arc.pool(analysed.map { it.trackId to it.bpm }, a.poolAt, ARC_POOL)
    return analysed.filter { it.trackId in ids }.ifEmpty { analysed }
  }

  private fun saveArc() {
    val a = arc
    prefs.edit().apply {
      if (a == null) remove("arc") else putString("arc", JSONObject().put("minutes", a.minutes).put("played", a.played).put("lo", a.lo).put("hi", a.hi).toString())
    }.apply()
  }

  private fun loadArc() {
    arc = try {
      prefs.getString("arc", null)?.let { JSONObject(it) }?.let { ArcRun(it.getInt("minutes"), it.getDouble("played"), it.getDouble("lo"), it.getDouble("hi")) }
    } catch (e: Exception) {
      null
    }
  }

  // ── Play next (Round 4 experiment; desktop Player.playNext) ────────────────

  /** The songs picked to come next, in order, and whether the walk's pool is narrowed to the first (else they're queued). */
  private var upNext: Pair<List<String>, Boolean>? = null

  /**
   * `uri` comes right after the song playing. In a walk the walk's pool narrows to that one song
   * (a portal when there is one, else a cut, at the walk's usual time); in order it is queued next.
   * Not in the Jukebox or Artist vs Artist. False when it can't.
   */
  fun playNext(uri: String): Boolean {
    val t = library.firstOrNull { it.uri == uri } ?: return false
    val hereUri = currentTrack()?.uri ?: player.currentMediaItem?.mediaId // the song playing, or the one loading
    val here = library.firstOrNull { it.uri == hereUri }
    val why = when {
      here == null -> "Play next works once a song is playing."
      station == JUKEBOX || station == VERSUS || station < 0 -> "Play next works in the other stations."
      t.uri == here.uri -> "That song is playing."
      NotAgain.key(t.uri, t.group) in hidden -> "That song is hidden. Bring it back first."
      walks(station) && t.trackId.isEmpty() -> "Only an analysed song can come next in a walk." // the walk can't reach others
      upNext?.first?.contains(t.uri) == true -> "That song is already up next."
      else -> null
    }
    if (why != null) {
      feedback.confirm("error", why)
      return false
    }
    val walk = walks(station)
    if (upNext?.second?.let { it != walk } == true) letGoOfUpNext() // Shuffle changed since: start again
    val picks = (upNext?.first ?: emptyList()) + t.uri
    if (walk) {
      if (picks.size == 1) player.engine.setMix(true, setOf(t.trackId), ordered = false)
    } else {
      // From the song playing, in the station's order, with every pick in turn after it.
      var queue = stationQueue(station, stationPool(station), here)
      picks.forEachIndexed { i, u -> library.firstOrNull { it.uri == u }?.let { p -> queue = UpNext.insert(queue, 0, p, { it.uri }, waiting = i) } }
      player.replaceUpcoming(queue.map { it.toMediaItem() })
    }
    upNext = picks to walk
    feedback.confirm("step", (if (picks.size == 1) "Next: " else "Then: ") + t.title)
    emitState()
    return true
  }

  /** Not again on a song waiting to come next: it leaves the picks (the walk aims at the next, or gets its pool back). */
  private fun dropPicks(key: String) {
    val (picks, walk) = upNext ?: return
    val keyOf = { u: String -> library.firstOrNull { it.uri == u }?.let { NotAgain.key(it.uri, it.group) } ?: u }
    if (picks.none { keyOf(it) == key }) return
    val rest = picks.filter { keyOf(it) != key }
    if (rest.isEmpty()) return letGoOfUpNext()
    upNext = rest to walk
    if (walk && keyOf(picks[0]) == key) library.firstOrNull { it.uri == rest[0] }?.let { player.engine.setMix(true, setOf(it.trackId), ordered = false) }
  }

  /** A pick has come: the walk aims at the next one, or (the last) gets its station's pool back. */
  private fun upNextArrived() {
    val (picks, walk) = upNext ?: return
    val rest = picks.drop(1)
    if (rest.isEmpty()) return letGoOfUpNext()
    upNext = rest to walk
    if (walk) library.firstOrNull { it.uri == rest[0] }?.let { player.engine.setMix(true, setOf(it.trackId), ordered = false) }
    emitState()
  }

  /** The picks have all come, or the station changed: the walk gets its station's pool back. */
  private fun letGoOfUpNext() {
    val u = upNext ?: return
    upNext = null
    if (u.second && station >= 0 && station != JUKEBOX) {
      player.engine.setMix(walks(station), stationPool(station).map { it.trackId }.filter { it.isNotEmpty() }.toSet(), ordered = !walks(station))
    }
    emitState()
  }

  // ── Just played (Round 4 experiment; desktop core/history.ts) ─────────────

  var justPlayed: List<Heard.Entry> = emptyList()
    private set
  private var heardUri: String? = null
  private var heardS = 0.0
  private var heardDone = false

  /** Called every tick: the song playing joins the list once it counts as heard (30 s, or half a short one). */
  private fun countHeard() {
    if (!player.isPlaying) return
    val t = currentTrack() ?: return
    val now = System.currentTimeMillis()
    if (t.uri != heardUri || now - playedAt > RideLog.BREAK_MS) rode("song", t.uri)
    playedAt = now
    if (t.uri != heardUri) {
      if (upNext?.first?.firstOrNull() == t.uri) upNextArrived() // Play next: a pick has come
      heardUri = t.uri
      heardS = 0.0
      heardDone = false
    }
    heardS += ARC_TICK_MS / 1000.0 * player.engine.rate()
    val dur = player.duration.takeIf { it > 0 }?.div(1000.0) ?: Double.MAX_VALUE
    if (heardDone || !Heard.counts(heardS, dur)) return
    heardDone = true
    justPlayed = Heard.add(justPlayed, Heard.Entry(t.uri, System.currentTimeMillis()))
    val key = t.group.ifEmpty { t.uri } // Most played counts by song, as the website does
    plays = plays + (key to (plays[key] ?: 0) + 1)
    prefs.edit().putString("plays", JSONObject(plays as Map<*, *>).toString()).apply()
    prefs.edit().putString("heard", JSONArray(justPlayed.map { JSONObject().put("uri", it.uri).put("at", it.at) }).toString()).apply()
  }

  /** Most played: plays per song (group, or the song's own uri). */
  private var plays: Map<String, Int> = emptyMap()

  /** The 15 songs played most, as the song's original (or the version counted), with the count. */
  fun mostPlayedList(): List<Map<String, Any?>> = Heard.most(plays, 40).mapNotNull { (k, n) ->
    val vs = library.filter { it.group.ifEmpty { it.uri } == k }
    (vs.firstOrNull { it.version == "original" } ?: vs.firstOrNull())?.let { mapOf("uri" to it.uri, "title" to it.title, "version" to it.version, "plays" to n) }
  }.take(15)

  /** The list for the app: the songs still in the library, with their names. */
  fun justPlayedList(): List<Map<String, Any?>> = justPlayed.mapNotNull { e ->
    library.firstOrNull { it.uri == e.uri }?.let { mapOf("uri" to it.uri, "title" to it.title, "version" to it.version, "at" to e.at.toDouble()) }
  }

  // ── Last ride: what was heard, and jumps to stop ───────────────────────────

  private var ride: List<RideLog.Entry> = emptyList()
  private var playedAt = 0L // when music last played (epoch ms)

  private fun rode(kind: String, uri: String, from: Double = 0.0, to: Double = 0.0) {
    val was = ride
    ride = RideLog.add(ride, RideLog.Entry(System.currentTimeMillis(), kind, uri, from, to), playedAt)
    if (ride === was) return
    prefs.edit().putString("ride", JSONArray(ride.map {
      JSONObject().put("at", it.at).put("kind", it.kind).put("uri", it.uri).put("from", it.from).put("to", it.to)
    }).toString()).apply()
  }

  /** For the app, oldest first; songs no longer in the library are left out. */
  fun rideList(): List<Map<String, Any?>> = ride.mapNotNull { e ->
    library.firstOrNull { it.uri == e.uri }?.let {
      mapOf("at" to e.at.toDouble(), "kind" to e.kind, "uri" to e.uri, "title" to it.title, "version" to it.version,
        "from" to e.from, "to" to e.to, "stopped" to (e.kind == "jump" && player.engine.jumpBans.has(e.uri, e.from, e.to)))
    }
  }

  /** Every stopped jump, as [rideList]'s rows: the list alone forgets them after a break or Clear. */
  fun stoppedList(): List<Map<String, Any?>> = player.engine.jumpBans.list.mapNotNull { b ->
    library.firstOrNull { it.uri == b.uri }?.let {
      mapOf("at" to 0.0, "kind" to "jump", "uri" to b.uri, "title" to it.title, "version" to it.version, "from" to b.from, "to" to b.to, "stopped" to true)
    }
  }

  /** Forgets the list. Stopped jumps stay stopped. */
  fun clearRide() {
    ride = emptyList()
    prefs.edit().remove("ride").apply()
  }

  /** Never again (or once more) for one jump, on this phone. */
  fun stopJump(uri: String, from: Double, to: Double, stop: Boolean) {
    val bans = player.engine.jumpBans.with(uri, from, to, stop)
    player.engine.setJumpBans(bans)
    prefs.edit().putString("jumpBans", JSONArray(bans.list.map { JSONObject().put("uri", it.uri).put("from", it.from).put("to", it.to) }).toString()).apply()
  }

  private fun <T> saved(key: String, read: (JSONObject) -> T): List<T> = try {
    val a = JSONArray(prefs.getString(key, "[]") ?: "[]")
    (0 until a.length()).map { read(a.getJSONObject(it)) }
  } catch (e: Exception) {
    emptyList()
  }

  private fun loadRide() {
    ride = saved("ride") { RideLog.Entry(it.getLong("at"), it.getString("kind"), it.getString("uri"), it.getDouble("from"), it.getDouble("to")) }
    player.engine.setJumpBans(JumpBans(saved("jumpBans") { JumpBans.Ban(it.getString("uri"), it.getDouble("from"), it.getDouble("to")) }))
  }

  private fun loadHeard() {
    plays = try {
      val o = JSONObject(prefs.getString("plays", "{}") ?: "{}")
      o.keys().asSequence().associateWith { o.optInt(it) }
    } catch (e: Exception) {
      emptyMap()
    }
    justPlayed = try {
      val a = JSONArray(prefs.getString("heard", "[]") ?: "[]")
      (0 until a.length()).mapNotNull { i -> a.optJSONObject(i)?.let { o -> o.optString("uri").takeIf { it.isNotEmpty() }?.let { Heard.Entry(it, o.optLong("at")) } } }
    } catch (e: Exception) {
      emptyList()
    }
  }

  /** Every few seconds while the arc plays: its clock (listening time) and, when the target has moved 2 BPM, the walk's pool. */
  private val arcTick = object : Runnable {
    override fun run() {
      countHeard()
      val a = arc
      if (a != null && station == ARC && player.isPlaying) {
        a.played += ARC_TICK_MS / 1000.0
        if (Math.abs(a.target() - a.poolAt) >= 2 && upNext?.second != true) {
          val pool = stationPool(ARC) // Not again applies here too
          player.engine.setMix(true, pool.map { it.trackId }.toSet(), ordered = false)
          val here = currentTrack()?.let { h -> library.firstOrNull { it.uri == h.uri } }
          if (here != null) player.replaceUpcoming(stationQueue(ARC, pool, here).map { it.toMediaItem() }) // a song that ends unwalked stays on the arc
        }
        if ((a.played * 1000).toLong() % 30_000 < ARC_TICK_MS) saveArc() // about every 30 s
        emitState()
      }
      main.postDelayed(this, ARC_TICK_MS)
    }
  }

  // ── Speed, Shuffle and Artist vs Artist (Round 3) ──────────────────────────

  /** Speed and the sounds: one of Speed.ALL (Normal, Slowed, ... Old radio) for every song from now on. Not saved: a ride starts at Normal. */
  var speedIndex = 0
    private set
  private var speedSince = 0L

  fun setSpeed(i: Int) {
    if (i !in Speed.ALL.indices) return
    speedIndex = i
    speedSince = SystemClock.elapsedRealtime()
    player.engine.speedChoice = i // the engine sets each song's rate from its tempo
    feedback.confirm("step", Speed.ALL[i].name)
    emitState()
  }

  fun cycleSpeed() = setSpeed(Speed.next(speedIndex))

  /** Next x3: with the screen off, ten more triple presses to get back to Normal would be too many. */
  private fun stepSound() = setSpeed(Speed.step(speedIndex, SystemClock.elapsedRealtime() - speedSince))


  /** Shuffle on: the two-stage shuffle and the portal walk. Off: library order, each song whole. */
  var shuffle = true
    private set
  /** The last pair picked on the Stations screen, and each song's side (uri -> 0 or 1). */
  private var versusNames: Pair<String, String>? = null
  private var versusSides: Map<String, Int> = emptyMap()

  /** The pair's songs still in the library (empty: none picked, or one side has gone). */
  private fun versusPool(): List<Track> {
    val pool = library.filter { it.uri in versusSides }
    return if (pool.any { versusSides[it.uri] == 0 } && pool.any { versusSides[it.uri] == 1 }) pool else emptyList()
  }

  /** Artist vs Artist with these sides (the app works them out from the songs' names). */
  fun startVersus(a: String, b: String, sideA: List<String>, sideB: List<String>) {
    versusNames = a to b
    versusSides = sideA.associateWith { 0 } + sideB.associateWith { 1 }
    prefs.edit().putString("versusA", a).putString("versusB", b)
      .putString("versusSides", JSONObject(versusSides.mapValues { it.value }).toString()).apply()
    startStation(VERSUS, announce = false)
  }

  fun toggleShuffle() {
    upNext = null // the queue is rebuilt below
    shuffle = !shuffle
    feedback.confirm(if (shuffle) "on" else "off", if (shuffle) "Shuffle on" else "Shuffle off")
    saveSettings()
    val here = currentTrack()
    if (station != JUKEBOX && here != null && player.mediaItemCount > 0) {
      // The song playing carries on; what comes after it is the other mode's.
      val pool = stationPool(station)
      val queue = stationQueue(station, pool, library.firstOrNull { it.uri == here.uri } ?: here)
      player.engine.setMix(walks(station), pool.map { it.trackId }.filter { it.isNotEmpty() }.toSet(), ordered = !walks(station))
      player.replaceUpcoming(queue.map { it.toMediaItem() })
    }
    emitState()
  }

  /** The station's songs (analysed ones when there are any; never the lofi pick-only ones). */
  /** A station's songs without the ones marked Not again (unless that leaves none); Artist vs Artist side by side. */
  private fun stationPool(index: Int): List<Track> {
    if (index == VERSUS) {
      val sides = stationPoolAll(index).groupBy { versusSides[it.uri] }
      return sides.values.flatMap { notAgain(it) }
    }
    return notAgain(stationPoolAll(index))
  }

  private fun notAgain(pool: List<Track>) = NotAgain.filter(pool, hidden) { NotAgain.key(it.uri, it.group) }

  private fun stationPoolAll(index: Int): List<Track> {
    if (index == RARE) { // the least-played third of the songs (at least 12); ties (never played) fall at random
      val songs = library.filter { it.trackId.isNotEmpty() || !shuffle }.ifEmpty { library }.filterNot { "lofi vhs" in it.file.lowercase() }
      val key = { t: Track -> t.group.ifEmpty { t.uri } }
      val keys = songs.map(key).distinct()
      val drawn = rareOrder ?: keys.shuffled().also { rareOrder = it }
      val here = keys.toSet()
      val seen = drawn.toSet()
      val order = drawn.filter { it in here } + keys.filterNot { it in seen } // songs added since: last
      val rare = Heard.rare(order, plays, 0.34, 12)
      return songs.filter { key(it) in rare }
    }
    if (index == LIKE) return likePool().let { songs -> songs.filterNot { "lofi vhs" in it.file.lowercase() }.ifEmpty { songs } }
    if (index == ARC) return arcPool().let { songs -> songs.filterNot { "lofi vhs" in it.file.lowercase() }.ifEmpty { songs } } // pickable, never walked
    if (index == VERSUS) { // side by side: an artist with no analysed song yet keeps every song
      return Versus.perSide(versusPool(), { versusSides[it.uri] }) { it.trackId.isNotEmpty() || !shuffle }
        .filterNot { "lofi vhs" in it.file.lowercase() }
    }
    return when (index) {
      2 -> library.filter { "slowed" in it.version }.ifEmpty { library } // Late Night
      3 -> library.filter { it.uri in liked }.ifEmpty { library } // Liked
      else -> library
    }.let { songs -> songs.filter { it.trackId.isNotEmpty() || !shuffle }.ifEmpty { songs } } // in order: every song
      .let { songs -> songs.filterNot { "lofi vhs" in it.file.lowercase() }.ifEmpty { songs } } // pickable, never walked
  }

  /** The station's queue: shuffled (one version per song group) or in library order; Artist vs Artist takes turns. */
  private fun stationQueue(index: Int, pool: List<Track>, picked: Track?): List<Track> {
    val key = { t: Track -> t.group.ifEmpty { t.uri } }
    val main = { vs: List<Track> -> vs.firstOrNull { it.version == "original" } ?: vs.first() }
    fun order(songs: List<Track>, first: Track?): List<Track> = if (shuffle || index == ARC || index == LIKE) {
      val shuffled = songs.groupBy(key).values.shuffled().map { versions ->
        versions.firstOrNull { it.version == "original" && index != 2 }.takeIf { Math.random() < 0.5 } ?: versions.random()
      }
      first?.let { pickedFirst(shuffled, it) } ?: shuffled
    } else Versus.inOrder(songs, first, key, main)
    if (index != VERSUS) return order(pool, picked)
    val side = { t: Track -> versusSides[t.uri] }
    val pickedSide = picked?.let(side)
    val a = order(pool.filter { side(it) == 0 }, picked?.takeIf { pickedSide == 0 })
    val b = order(pool.filter { side(it) == 1 }, picked?.takeIf { pickedSide == 1 })
    return if (pickedSide == 1) Versus.interleave(b, a) else Versus.interleave(a, b)
  }

  // ── Planned Jukebox (docs/superpowers/specs/2026-12-03-planned-jukebox-design.md) ─────────

  /** Pins as the owner set them (slot -> song uri) and completions per song, kept in prefs. */
  var jukeboxPins: Map<Int, String> = emptyMap()
    private set
  var jukeboxCompletions = 2
    private set
  /** Songs to play somewhere in a range of slots (uri, first slot, last slot). */
  var jukeboxIncludes: List<Triple<String, Int, Int>> = emptyList()
    private set
  /** Rerolled songs kept out of a slot (slot -> track ids). */
  var jukeboxAvoid: Map<Int, Set<String>> = emptyMap()
    private set
  /** Which of the good orders this ride has (JukeboxAsks.seed): the Plan screen's, or a new one per start. */
  var jukeboxSeed = 0
    private set

  private fun trackAsks(includes: List<Triple<String, Int, Int>>, avoid: Map<Int, Set<String>>, seed: Int): JukeboxAsks {
    val byUri = library.associateBy { it.uri }
    return JukeboxAsks(
      includes.map { (uri, from, to) ->
        val tid = byUri[uri]?.trackId?.takeIf { it.isNotEmpty() } ?: throw IllegalArgumentException("${byUri[uri]?.title ?: uri}: not analysed yet")
        JukeboxAsks.Include(tid, from, to)
      },
      avoid,
      seed,
    )
  }

  private fun trackPins(pins: Map<Int, String>): Map<Int, String> {
    val byUri = library.associateBy { it.uri }
    return pins.mapNotNull { (slot, uri) ->
      val tid = byUri[uri]?.trackId?.takeIf { it.isNotEmpty() } ?: throw IllegalArgumentException("${byUri[uri]?.title ?: uri}: not analysed yet")
      slot to tid
    }.toMap()
  }

  /** The Plan screen's preview: one row per slot (throws for pins that can't be planned). */
  fun planJukebox(
    pins: Map<Int, String>, completions: Int, includes: List<Triple<String, Int, Int>> = emptyList(), avoid: Map<Int, Set<String>> = emptyMap(), seed: Int = 0,
  ): List<Map<String, Any?>> =
    player.engine.planJukebox(jukeboxSongs(), trackPins(pins), completions, trackAsks(includes, avoid, seed)).slots.map { player.engine.jukeboxRow(it) }

  /** The Jukebox's songs: analysed, and never the lofi pick-only ones. */
  private fun jukeboxPool() = library.filter { it.trackId.isNotEmpty() && "lofi vhs" !in it.file.lowercase() }

  private fun jukeboxSongs() = jukeboxPool().map { it.trackId }.toSet()

  private fun canJukebox() = player.engine.canJukebox(jukeboxSongs())

  /** Start the Jukebox with these pins (none: Blind); while it plays, re-plan after the song playing. */
  fun startJukebox(
    pins: Map<Int, String>, completions: Int, announce: Boolean,
    includes: List<Triple<String, Int, Int>> = jukeboxIncludes, avoid: Map<Int, Set<String>> = jukeboxAvoid,
    seed: Int = kotlin.random.Random.nextInt(1, Int.MAX_VALUE),
  ) {
    require(canJukebox()) { Engine.NO_JUKEBOX } // before anything changes
    val tp = trackPins(pins)
    val asks = trackAsks(includes, avoid, seed)
    if (tp.isNotEmpty() || asks.includes.isNotEmpty()) player.engine.validateJukebox(jukeboxSongs(), tp, asks) // refuse bad pins before anything changes
    upNext = null
    // Playing or paused, the ride carries on: re-plan after the song in hand (with any new completions).
    val replan = station == JUKEBOX && player.engine.current != null
    jukeboxPins = pins
    jukeboxCompletions = completions.coerceIn(1, 5)
    jukeboxIncludes = includes
    jukeboxAvoid = avoid
    jukeboxSeed = seed
    prefs.edit().putString("jukeboxPins", JSONObject(pins.mapKeys { it.key.toString() }).toString())
      .putInt("jukeboxCompletions", jukeboxCompletions).putInt("jukeboxSeed", seed)
      .putString("jukeboxIncludes", JSONArray(includes.map { (u, f, t) -> JSONObject().put("uri", u).put("from", f).put("to", t) }).toString())
      .putString("jukeboxAvoid", JSONObject(avoid.entries.associate { (k, v) -> k.toString() to JSONArray(v.toList()) }).toString())
      .apply()
    if (replan) {
      player.engine.replanJukebox(tp, jukeboxCompletions, asks)
      emitState()
      return
    }
    station = JUKEBOX
    player.engine.setVersus(null)
    foreverSetting.enterJukebox() // a new ride: the saved Forever doesn't hold its songs
    player.engine.setForever(forever)
    prefs.edit().putInt("jukeboxSlot", 1).apply()
    val pool = jukeboxPool()
    player.engine.setMix(true, pool.map { it.trackId }.toSet())
    // Planning can outlast the on-screen grace window: carry it to the moment playback starts.
    val fromScreen = SystemClock.elapsedRealtime() < uiPlayUntil
    player.engine.setJukebox(true, tp, jukeboxCompletions, asks = asks) { planned ->
      if (fromScreen) allowSpeakerBriefly()
      // Slot 1 is pinned, or the planner chose it (Blind: any song).
      val first = pool.firstOrNull { it.trackId == planned } ?: pool.random()
      player.setMediaItems(listOf(first.toMediaItem()))
      player.prepare()
      player.play()
      saveState()
      emitState()
    }
    if (announce) feedback.confirm("step", "Jukebox")
    saveSettings()
  }

  /** Voice (Round 4 experiment): "play Liked on SAICS", "play We'll Meet Again", or just "play SAICS". */
  private fun voicePlay(query: String) {
    val names = STATIONS.mapIndexed { i, n -> if (experiments || i !in EXPERIMENT_STATIONS) n else "" }
    when (val m = Voice.match(query, names, library.map { Voice.Song(it.uri, it.title) })) {
      is Voice.Match.Station -> when (m.index) {
        ARC -> startArc(ARC_RING_MINUTES, announce = true)
        LIKE -> startLike(announce = true)
        else -> startStation(m.index, announce = true)
      }
      is Voice.Match.Song -> {
        playPicked(m.uri)
        library.firstOrNull { it.uri == m.uri }?.let { feedback.say("Playing ${it.title}") }
      }
      Voice.Match.None -> feedback.confirm("error", "Nothing called $query.")
    }
  }

  /** A song picked by hand (in the Jukebox too): it plays, and an Infinite Ride carries on after it. */
  fun playPicked(uri: String) {
    val picked = library.firstOrNull { it.uri == uri } ?: return
    startStation(0, announce = false, picked = picked)
  }

  /** Rarely played: the random order its ties fall in, drawn once per start so the pool holds still while it plays. */
  private var rareOrder: List<String>? = null

  /** Builds the station's queue (two-stage shuffle: one version per song group) and plays. */
  fun startStation(index: Int, announce: Boolean, picked: Track? = null) {
    if (index == RARE) rareOrder = null // a new draw
    if (index == JUKEBOX) {
      if (!canJukebox()) {
        feedback.confirm("error", if (library.isEmpty()) "No songs. Pick your music folder in the app." else Engine.NO_JUKEBOX)
        return
      }
      nextTitle.forget()
      try {
        startJukebox(jukeboxPins, jukeboxCompletions, announce)
      } catch (e: IllegalArgumentException) { // a pinned song has gone: Blind
        startJukebox(emptyMap(), jukeboxCompletions, announce, emptyList(), emptyMap())
      }
      return
    }
    // Nothing changes when the station has no songs: what's playing carries on under its own rules.
    val pool = stationPool(index)
    val queue = stationQueue(index, pool, picked)
    if (queue.isEmpty()) {
      feedback.confirm("error", if (index == VERSUS) "Pick two artists in the app." else "No songs. Pick your music folder in the app.")
      return
    }
    upNext = null
    nextTitle.forget()
    player.engine.setJukebox(false)
    player.engine.setVersus(if (index == VERSUS) versusSides else null)
    foreverSetting.leaveJukebox()
    player.engine.setForever(forever)
    station = index
    if (index == 1) {
      vinyl = true
      player.engine.setVinyl(true)
    }
    player.engine.setMix(walks(station), pool.map { it.trackId }.filter { it.isNotEmpty() }.toSet(), ordered = !walks(station))
    player.setMediaItems(queue.map { it.toMediaItem() })
    player.prepare()
    player.play()
    if (announce) feedback.confirm("step", STATIONS[index])
    saveSettings()
    saveState()
    emitState()
  }

  fun currentTrack(): Track? {
    val s = player.engine.current ?: return null
    return library.firstOrNull { it.uri == s.id } ?: Track(s.id, s.title, "", s.group, s.version)
  }

  fun state(): Map<String, Any?> {
    val t = currentTrack()
    return mapOf(
      "isPlaying" to player.isPlaying, "title" to t?.title, "path" to t?.path, "version" to t?.version, "group" to t?.group,
      "forever" to forever, "vinyl" to vinyl, "station" to STATIONS[station], "stationIndex" to station,
      "queueLength" to player.mediaItemCount, "position" to player.engine.positionMs(), "duration" to player.engine.durationMs(),
      "libraryCount" to library.size, "analysing" to lite.pending, "analysingTitle" to lite.current,
      "analysis" to lite.status(),
      "liked" to (t != null && t.uri in liked),
      "error" to lastError?.let { mapOf("text" to it.first, "at" to it.second.toDouble()) },
      "notAgain" to (t != null && NotAgain.key(t.uri, t.group) in hidden), "experiments" to experiments, "online" to online, "upNext" to upNext?.first?.firstOrNull()?.let { u -> library.firstOrNull { it.uri == u }?.title }, "like" to likeSeed?.takeIf { station == LIKE }?.title, "endsAt" to player.engine.endsAtMs.takeIf { it > 0 }?.toDouble(), "upNextMore" to ((upNext?.first?.size ?: 1) - 1).coerceAtLeast(0),
      "versionIndex" to versions.indexOfFirst { it.uri == t?.uri } + 1, "versionCount" to versions.size,
      "versions" to versions.map { mapOf("uri" to it.uri, "title" to it.title, "version" to it.version) },
      "jukeboxPins" to jukeboxPins.mapKeys { it.key.toString() }, "jukeboxCompletions" to jukeboxCompletions,
      "jukeboxIncludes" to jukeboxIncludes.map { (u, f, t) -> mapOf("uri" to u, "from" to f, "to" to t) },
      "jukeboxSeed" to jukeboxSeed,
      "tour" to tour.tried.takeIf { tour.on(SystemClock.elapsedRealtime()) },
      "jukeboxAvoid" to jukeboxAvoid.entries.associate { (k, v) -> k.toString() to v.toList() },
      "shuffle" to shuffle, "sounds" to SOUND_RINGS, "speed" to mapOf("index" to speedIndex, "name" to Speed.ALL[speedIndex].name, "rate" to (if (speedIndex == 0) 1.0 else player.engine.rate().toDouble())), "versus" to versusNames?.let { mapOf("a" to it.first, "b" to it.second) },
      "arc" to arc?.takeIf { station == ARC }?.let { mapOf("bpm" to Math.round(it.target()).toInt(), "minutes" to it.minutes, "played" to it.played) },
    ) + player.engine.status()
  }

  /** Other versions of the playing song, in library order (itself included). */
  private val versions: List<Track>
    get() {
      val t = currentTrack() ?: return emptyList()
      return if (t.group.isEmpty()) listOf(t) else library.filter { it.group == t.group }.ifEmpty { listOf(t) }
    }

  // ── likes (helmet-free, app screen only for now) ────────────────────────────

  var liked: Set<String> = emptySet()
    private set

  /** Not again (Round 4 experiment): song keys (NotAgain.key) kept out of every station and the walk. */
  var hidden: Set<String> = emptySet()
    private set

  /** Not again's list: the hidden songs still in the library, one row each (its original). */
  fun hiddenList(): List<Map<String, Any?>> =
    NotAgain.songs(library, hidden, { NotAgain.key(it.uri, it.group) }) { it.version == "original" }
      .map { mapOf("uri" to it.uri, "title" to it.title, "version" to it.version) }

  /** Hide this song (every version) from stations and the walk and move on; again: bring it back. */
  // ── End on time (Round 4 experiment; desktop core/endOnTime.ts) ────────────

  /** Which of END_MINUTES End on time is set to, or -1. */
  private var endStep = -1

  /** End on time: 5, 10, 20, 30 minutes, then off. The song reaches its real ending then, and the player pauses. */
  fun cycleEndOnTime() {
    if (station == JUKEBOX) { // the plan would take over from the Jukebox's own walk
      feedback.confirm("error", "End on time works in the other stations.")
      return
    }
    endStep = if (endStep + 1 >= END_MINUTES.size) -1 else endStep + 1
    player.engine.endOnTime(END_MINUTES.getOrNull(endStep)?.times(60.0))
    if (endStep < 0) feedback.confirm("off", "End on time off")
  }

  fun toggleNotAgain(uri: String) {
    val t = library.firstOrNull { it.uri == uri } ?: return
    val k = NotAgain.key(t.uri, t.group)
    val hiding = k !in hidden
    hidden = if (hiding) hidden + k else hidden - k
    prefs.edit().putStringSet("notAgain", hidden).apply()
    player.engine.setHidden(hidden)
    if (hiding) dropPicks(k) // a hidden song can't come next: the walk would refuse it
    if (station >= 0 && station != JUKEBOX && upNext?.second != true) player.engine.setMix(walks(station), stationPool(station).map { it.trackId }.filter { it.isNotEmpty() }.toSet(), ordered = !walks(station))
    if (hiding && station != JUKEBOX && player.currentMediaItem?.mediaId?.let { id -> library.firstOrNull { it.uri == id } }?.let { NotAgain.key(it.uri, it.group) } == k) next(true)
    emitState()
  }

  fun toggleLike(uri: String) {
    liked = if (uri in liked) liked - uri else liked + uri
    prefs.edit().putStringSet("liked", liked).apply()
    emitState()
  }

  /** After a restart: the station's walk, Shuffle and (Artist vs Artist) rule for the saved queue. */
  private fun resumeStation() {
    if (station == VERSUS && versusPool().isEmpty()) station = 0 // a side has left the library
    if (station == ARC && (arc == null || !experiments)) station = 0 // no arc to resume, or experiments switched off
    if (station == RARE && !experiments) station = 0 // experiments switched off
    if (station == LIKE && (likeSeed == null || !experiments)) station = 0 // its song isn't kept across a restart
    player.engine.setVersus(if (station == VERSUS) versusSides else null)
    player.engine.setMix(walks(station), stationPool(station).map { it.trackId }.filter { it.isNotEmpty() }.toSet(), ordered = !walks(station))
  }

  /** After a restart: the saved plan, from the slot that was playing (playback resumption). */
  private fun resumeJukebox() {
    foreverSetting.enterJukebox()
    player.engine.setForever(forever)
    val slot = prefs.getInt("jukeboxSlot", 1)
    val uri = savedQueue().let { (items, i, _) -> items.getOrNull(i)?.mediaId }
    val tid = library.firstOrNull { it.uri == uri }?.trackId?.takeIf { it.isNotEmpty() }
    val tp = try { trackPins(jukeboxPins) } catch (e: IllegalArgumentException) { emptyMap() }
    val asks = try { trackAsks(jukeboxIncludes, jukeboxAvoid, jukeboxSeed) } catch (e: IllegalArgumentException) { JukeboxAsks.NONE }
    val pool = jukeboxPool()
    player.engine.setMix(true, pool.map { it.trackId }.toSet())
    player.engine.setJukebox(true, tp, jukeboxCompletions, from = tid?.let { slot to it }, asks = asks)
  }

  /** `.saics/jukebox.json`, found by the scan. */
  fun setJukeboxIndex(uri: Uri?) {
    prefs.edit().putString("jukeboxIndex", uri?.toString()).apply()
    player.engine.setJukeboxIndex(uri ?: lite.jukeboxIndex().takeIf { !prefs.contains("portals") })
  }

  /** `.saics/portals.json`, found by the scan. */
  fun setPortals(uri: Uri?) {
    prefs.edit().putString("portals", uri?.toString()).apply()
    player.engine.setPortals(uri ?: lite.portals())
  }

  /** The portals this phone found between the songs it read, for a folder without the PC's. */
  private fun usePhonePortals() {
    if (prefs.contains("portals")) return
    player.engine.setPortals(lite.portals())
    player.engine.setJukeboxIndex(lite.jukeboxIndex())
  }

  /** A ring on the Versions record: a sound made from the song, or one of its files as it is. */
  fun pickVersion(uri: String) {
    Speed.ofRing(uri)?.let { return setSpeed(it) }
    val t = library.firstOrNull { it.uri == uri } ?: return
    if (uri == currentTrack()?.uri) return setSpeed(0)
    speedIndex = 0
    player.engine.speedChoice = 0
    player.engine.switchVersionTo(t.toSong())
    emitState()
  }

  /** Group merge/split or a not-loopable change, in memory (the module writes the override file). */
  fun updateTracks(change: (List<Track>) -> List<Track>) = setLibrary(change(library))

  // ── never the phone speaker (Bluetooth drop, call end, resumption) ──────────

  private fun hasPrivateOutput(): Boolean = audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any {
    SpeakerRule.isHeadset(it.type)
  }

  private fun guardSpeaker() {
    if (speakerRule.mayPlay(hasPrivateOutput(), SystemClock.elapsedRealtime() < uiPlayUntil)) return
    player.pause()
    Toast.makeText(this, "SAICS: no headset connected. Press Play in the app to use the phone speaker.", Toast.LENGTH_LONG).show()
    emit("onAction", mapOf("action" to "speaker-blocked"))
  }

  private val deviceCallback = object : AudioDeviceCallback() {
    override fun onAudioDevicesAdded(added: Array<out AudioDeviceInfo>) {
      if (added.any { SpeakerRule.isHeadset(it.type) }) speakerRule.headset()
    }

    override fun onAudioDevicesRemoved(removed: Array<out AudioDeviceInfo>) {
      // Helmet off or out of range: pause (becoming-noisy also does this; belt and braces).
      if (removed.any { SpeakerRule.isHeadset(it.type) } && !hasPrivateOutput() && player.isPlaying) player.pause()
    }
  }

  // ── persistence (playback resumption) ───────────────────────────────────────

  fun setLibrary(tracks: List<Track>) {
    library = lite.merge(tracks)
    player.engine.setLibrary(library.map { it.toSong() })
    prefs.edit().putString("library", JSONArray(library.map { it.toJson() }).toString()).apply()
    welcomeNewSongs()
    emitState()
  }

  /**
   * A shuffled station holds the songs read when it started. On a new phone that is the first few, and
   * they went round for ever: songs read since (or found by a rescan) join what's still to come.
   */
  private fun welcomeNewSongs() {
    if (station !in 0..3 || !shuffle || player.mediaItemCount == 0) return
    val here = currentTrack()?.uri ?: return
    val key = { t: Track -> t.group.ifEmpty { t.uri } }
    val byUri = library.associateBy { it.uri }
    val queue = (0 until player.mediaItemCount).mapNotNull { byUri[player.getMediaItemAt(it).mediaId] }
    val at = queue.indexOfFirst { it.uri == here }
    if (at < 0) return
    val pool = stationPool(station)
    val grown = UpNext.join(queue, at, stationQueue(station, pool, null), key, kotlin.random.Random.Default, waiting = if (upNext?.second == false) upNext?.first?.size ?: 0 else 0)
    if (grown.size == queue.size) return
    if (upNext?.second != true) player.engine.setMix(walks(station), pool.map { it.trackId }.filter { it.isNotEmpty() }.toSet(), ordered = false)
    player.replaceUpcoming(grown.map { it.toMediaItem() })
  }

  private fun saveState() {
    val items = (0 until player.mediaItemCount).map { player.getMediaItemAt(it).mediaId }
    prefs.edit()
      .putString("queue", JSONArray(items).toString())
      .putInt("index", player.currentMediaItemIndex)
      .putLong("position", player.currentPosition)
      .apply()
  }

  private fun saveSettings() {
    prefs.edit()
      .putBoolean("forever", foreverSetting.saved).putBoolean("vinyl", vinyl).putInt("station", station).putBoolean("shuffle", shuffle)
      .putBoolean("tts", feedback.speech).putBoolean("earcons", feedback.earcons)
      .putBoolean("announceTitles", announceTitles).putBoolean("experiments", experiments).putBoolean("online", online)
      .putLong("multiWindowMs", buttons.multiWindowMs).putLong("tripleWindowMs", buttons.tripleWindowMs)
      .apply()
  }

  fun applySettings(map: Map<String, Any?>) {
    (map["tts"] as? Boolean)?.let { feedback.speech = it }
    (map["earcons"] as? Boolean)?.let { feedback.earcons = it }
    (map["announceTitles"] as? Boolean)?.let { announceTitles = it }
    (map["experiments"] as? Boolean)?.let { experiments = it; session?.notifyChildrenChanged("root", STATIONS.size, null); emitState() } // Android Auto: the station list changed
    (map["online"] as? Boolean)?.let { online = it; emitState() }
    (map["multiWindowMs"] as? Number)?.let { buttons.multiWindowMs = it.toLong().coerceIn(200, 2000) }
    (map["tripleWindowMs"] as? Number)?.let { buttons.tripleWindowMs = it.toLong().coerceIn(300, 3000) }
    saveSettings()
  }

  fun settings(): Map<String, Any?> = mapOf(
    "tts" to feedback.speech, "earcons" to feedback.earcons, "announceTitles" to announceTitles, "experiments" to experiments, "online" to online,
    "multiWindowMs" to buttons.multiWindowMs, "tripleWindowMs" to buttons.tripleWindowMs,
  )

  private fun loadSettings() {
    foreverSetting.saved = prefs.getBoolean("forever", false)
    vinyl = prefs.getBoolean("vinyl", false)
    station = prefs.getInt("station", 0).coerceIn(0, STATIONS.size - 1)
    shuffle = prefs.getBoolean("shuffle", true)
    versusNames = prefs.getString("versusA", null)?.let { a -> prefs.getString("versusB", null)?.let { b -> a to b } }
    versusSides = try {
      val o = JSONObject(prefs.getString("versusSides", "{}") ?: "{}")
      o.keys().asSequence().associateWith { o.getInt(it) }
    } catch (e: Exception) {
      emptyMap()
    }
    feedback.speech = prefs.getBoolean("tts", true)
    feedback.earcons = prefs.getBoolean("earcons", true)
    announceTitles = prefs.getBoolean("announceTitles", false)
    experiments = prefs.getBoolean("experiments", false)
    online = prefs.getBoolean("online", false)
    buttons.multiWindowMs = prefs.getLong("multiWindowMs", 700)
    buttons.tripleWindowMs = prefs.getLong("tripleWindowMs", 1000)
    liked = prefs.getStringSet("liked", emptySet())?.toSet() ?: emptySet()
    hidden = prefs.getStringSet("notAgain", emptySet())?.toSet() ?: emptySet()
    player.engine.setHidden(hidden)
    jukeboxCompletions = prefs.getInt("jukeboxCompletions", 2)
    jukeboxSeed = prefs.getInt("jukeboxSeed", 0)
    jukeboxPins = try {
      val o = JSONObject(prefs.getString("jukeboxPins", "{}") ?: "{}")
      o.keys().asSequence().associate { it.toInt() to o.getString(it) }
    } catch (e: Exception) {
      emptyMap()
    }
    jukeboxIncludes = try {
      val a = JSONArray(prefs.getString("jukeboxIncludes", "[]") ?: "[]")
      (0 until a.length()).map { a.getJSONObject(it).let { o -> Triple(o.getString("uri"), o.getInt("from"), o.getInt("to")) } }
    } catch (e: Exception) {
      emptyList()
    }
    jukeboxAvoid = try {
      val o = JSONObject(prefs.getString("jukeboxAvoid", "{}") ?: "{}")
      o.keys().asSequence().associate { k -> o.getJSONArray(k).let { a -> k.toInt() to (0 until a.length()).map { a.getString(it) }.toSet() } }
    } catch (e: Exception) {
      emptyMap()
    }
    library = try {
      val arr = JSONArray(prefs.getString("library", "[]"))
      (0 until arr.length()).map { Track.fromJson(arr.getJSONObject(it)) }
    } catch (e: Exception) {
      emptyList()
    }
  }

  private fun savedQueue(): Triple<List<MediaItem>, Int, Long> {
    val ids = try {
      val arr = JSONArray(prefs.getString("queue", "[]"))
      (0 until arr.length()).map { arr.getString(it) }
    } catch (e: Exception) {
      emptyList()
    }
    val byUri = library.associateBy { it.uri }
    val items = ids.map { id -> byUri[id]?.toMediaItem() ?: Track(id, id.substringAfterLast("%2F"), "", "", "").toMediaItem() }
    return Triple(items, prefs.getInt("index", 0).coerceIn(0, maxOf(0, items.size - 1)), prefs.getLong("position", 0))
  }

  private fun restoreQueue() {
    val (items, index, pos) = savedQueue()
    if (items.isEmpty()) return
    player.setMediaItems(items, index, pos)
    player.prepare()
  }

  // ── events to JS ─────────────────────────────────────────────────────────────

  fun emit(name: String, body: Map<String, Any?>) {
    main.post { listener?.invoke(name, body) }
  }

  /** The latest spoken error and when (epoch ms), shown on screen until dismissed or stale. */
  private var lastError: Pair<String, Long>? = null

  /** "Report a problem": what the engine and analyser did lately, as text the owner may share. */
  fun diagnostics(): String = buildString {
    appendLine("SAICS ${try { packageManager.getPackageInfo(packageName, 0).versionName } catch (e: Exception) { "?" }}" +
      " · Android ${android.os.Build.VERSION.RELEASE} · ${android.os.Build.MODEL}")
    appendLine("station=${STATIONS.getOrNull(station)} forever=$forever vinyl=$vinyl shuffle=$shuffle")
    lastError?.let { appendLine("last error: ${it.first}") }
    appendLine("record: ${UnwoundStage.note}")
    appendLine(player.engine.dump())
    append(lite.dump())
  }

  fun emitState() {
    val modes = listOfNotNull(STATIONS[station], "Forever".takeIf { forever }, "Vinyl".takeIf { vinyl })
    live.update(currentTrack()?.title, modes.joinToString(" · "), player.isPlaying)
    emit("onState", state())
  }

  inner class Callback : MediaLibrarySession.Callback {
    override fun onMediaButtonEvent(
      session: MediaSession,
      controllerInfo: MediaSession.ControllerInfo,
      intent: Intent,
    ): Boolean {
      @Suppress("DEPRECATION")
      val event = intent.getParcelableExtra<KeyEvent>(Intent.EXTRA_KEY_EVENT) ?: return false
      return buttons.onKeyEvent(event) // our mapping, not the framework default
    }

    override fun onGetLibraryRoot(
      session: MediaLibrarySession,
      browser: MediaSession.ControllerInfo,
      params: LibraryParams?,
    ): ListenableFuture<LibraryResult<MediaItem>> {
      val root = MediaItem.Builder().setMediaId("root")
        .setMediaMetadata(MediaMetadata.Builder().setTitle("SAICS").setIsBrowsable(true).setIsPlayable(false).build())
        .build()
      return Futures.immediateFuture(LibraryResult.ofItem(root, params))
    }

    override fun onGetChildren(
      session: MediaLibrarySession,
      browser: MediaSession.ControllerInfo,
      parentId: String,
      page: Int,
      pageSize: Int,
      params: LibraryParams?,
    ): ListenableFuture<LibraryResult<ImmutableList<MediaItem>>> {
      val stations = STATIONS.withIndex().filter { experiments || it.index !in EXPERIMENT_STATIONS }.map { (i, name) -> // the experiments only when switched on
        MediaItem.Builder().setMediaId("station:$i")
          .setMediaMetadata(MediaMetadata.Builder().setTitle(name).setIsBrowsable(false).setIsPlayable(true).build())
          .build()
      }
      val items = if (parentId == "root") stations else emptyList()
      return Futures.immediateFuture(LibraryResult.ofItemList(ImmutableList.copyOf(items), params))
    }

    /** Voice: "play some music" names no song, so the music carries on; a name is looked up (experiment). */
    override fun onSetMediaItems(
      mediaSession: MediaSession,
      controller: MediaSession.ControllerInfo,
      mediaItems: MutableList<MediaItem>,
      startIndex: Int,
      startPositionMs: Long,
    ): ListenableFuture<MediaSession.MediaItemsWithStartPosition> {
      val asked = mediaItems.firstOrNull()
      if (asked == null || asked.mediaId.isNotEmpty() || asked.requestMetadata.mediaUri != null || asked.localConfiguration != null) {
        return super.onSetMediaItems(mediaSession, controller, mediaItems, startIndex, startPositionMs)
      }
      val query = asked.requestMetadata.searchQuery
      main.post {
        if (experiments && query != null && !Voice.anything(query)) voicePlay(query)
        else if (!player.playWhenReady) togglePlay()
      }
      // Done here: a failed answer makes Media3 leave the queue as it is.
      return Futures.immediateFailedFuture(UnsupportedOperationException("answered by SAICS"))
    }

    override fun onAddMediaItems(
      mediaSession: MediaSession,
      controller: MediaSession.ControllerInfo,
      mediaItems: MutableList<MediaItem>,
    ): ListenableFuture<MutableList<MediaItem>> {
      val first = mediaItems.firstOrNull()?.mediaId
      if (first != null && first.startsWith("station:")) { // Android Auto / voice: a station
        main.post { // as the helmet's ring starts them
          when (val i = first.removePrefix("station:").toIntOrNull() ?: 0) {
            ARC -> startArc(ARC_RING_MINUTES, announce = true)
            LIKE -> startLike(announce = true)
            else -> startStation(i, announce = true)
          }
        }
        return Futures.immediateFuture(mutableListOf())
      }
      val resolved = mediaItems.map { item ->
        val uri = item.requestMetadata.mediaUri ?: item.localConfiguration?.uri ?: Uri.parse(item.mediaId)
        item.buildUpon().setUri(uri).build()
      }
      return Futures.immediateFuture(resolved.toMutableList())
    }

    override fun onPlaybackResumption(
      mediaSession: MediaSession,
      controller: MediaSession.ControllerInfo,
    ): ListenableFuture<MediaSession.MediaItemsWithStartPosition> {
      val (items, index, pos) = savedQueue()
      if (items.isEmpty() && library.isNotEmpty()) {
        val queue = library.shuffled().map { it.toMediaItem() }
        return Futures.immediateFuture(MediaSession.MediaItemsWithStartPosition(queue, 0, 0))
      }
      return Futures.immediateFuture(MediaSession.MediaItemsWithStartPosition(items, index, pos))
    }
  }

  companion object {
    const val PREFS = "saics-player"
    private const val START_NOTE = 7302 // LiveCard has 7301
    /** Vinyl chain loudness compensation (D18): measured offline against versions.py. */
    private val SOUND_RINGS = Speed.ALL.indices.drop(1).map { mapOf("uri" to Speed.ring(it), "title" to "", "version" to Speed.ALL[it].name) }
    const val VINYL_COMP_DB = 3.0 // vinyl is -3.0 LU on average (12 library songs, sd 1.0)
    val STATIONS = listOf("Infinite Ride", "Vinyl Ride", "Late Night", "Liked", "Jukebox", "Artist vs Artist", "Tempo arc", "More like this", "Rarely played")
    const val JUKEBOX = 4 // STATIONS index of the Planned Jukebox
    const val DOUBLE_TAP_MS = 600L // two taps of |< this close: the song from its top
    const val VERSUS = 5 // Artist vs Artist
    const val ARC = 6 // Tempo arc (Round 4 experiment)
    const val ARC_POOL = 12 // the walk's pool: at least this many songs near the target
    const val ARC_TICK_MS = 5_000L
    const val LIKE = 7 // More like this (Round 4 experiment)
    val END_MINUTES = listOf(5, 10, 20, 30) // End on time (Round 4 experiment)
    const val RARE = 8 // Rarely played (Round 4 experiment): the songs played least on this phone
    val EXPERIMENT_STATIONS = setOf(ARC, LIKE, RARE) // listed for Android Auto and voice only with experiments on
    const val LIKE_POOL = 12 // More like this: at least this many songs in the walk's pool
    const val ARC_RING_MINUTES = 60 // from the helmet's station ring

    @Volatile
    var instance: PlaybackService? = null
  }
}
