package com.saics.player

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.PowerManager
import android.provider.DocumentsContract
import android.provider.Settings
import android.view.KeyEvent
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import com.saics.player.engine.MusicFiles
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

private const val PICK_FOLDER = 4711

/** JS bridge: folder access, library scan, playback controls, settings, Button test events. */
class SaicsPlayerModule : Module() {
  private val planExec = java.util.concurrent.Executors.newSingleThreadExecutor()
  private var controllerFuture: ListenableFuture<MediaController>? = null
  private var pickPromise: Promise? = null

  private val context: Context
    get() = appContext.reactContext ?: throw IllegalStateException("no React context")

  private val prefs
    get() = context.getSharedPreferences(PlaybackService.PREFS, Context.MODE_PRIVATE)

  /** Binding a MediaController starts the service (Media3 makes it foreground when playing).
   *  [then] always runs on the main thread: AsyncFunctions are called on Expo's queue thread,
   *  and ExoPlayer may only be touched on its own (main) thread. */
  private fun ensureService(then: (PlaybackService) -> Unit) {
    val ready = PlaybackService.instance
    if (ready != null && controllerFuture != null) {
      context.mainExecutor.execute {
        attach(ready)
        then(ready)
      }
      return
    }
    val token = SessionToken(context, ComponentName(context, PlaybackService::class.java))
    val future = MediaController.Builder(context, token).buildAsync()
    controllerFuture = future
    future.addListener({
      val svc = PlaybackService.instance
      if (svc != null) {
        attach(svc)
        then(svc)
      }
    }, context.mainExecutor)
  }

  private fun attach(svc: PlaybackService) {
    svc.listener = { name, body -> sendEvent(name, body) }
  }

  private fun onService(promise: Promise, block: (PlaybackService) -> Any?) {
    ensureService { svc ->
      try {
        promise.resolve(block(svc))
      } catch (e: Exception) {
        promise.reject("ERR_SAICS", e.message, e)
      }
    }
  }

  /** A playback action from the app screen: it may start the phone speaker (testing at home);
   *  helmet keys, call-end focus regain and resumption may only while no headset has ever been connected (SpeakerRule). */
  private fun onUiAction(promise: Promise, block: (PlaybackService) -> Any?) =
    onService(promise) { svc ->
      svc.allowSpeakerBriefly()
      block(svc)
    }

  private fun jukeboxPins(pins: List<Map<String, Any?>>): Map<Int, String> =
    pins.mapNotNull { p -> (p["slot"] as? Number)?.toInt()?.let { slot -> (p["uri"] as? String)?.let { slot to it } } }.toMap()

  /** {includes: [{uri, from, to}], avoid: {slot: [track ids]}} from JS. */
  private fun jukeboxIncludes(asks: Map<String, Any?>): List<Triple<String, Int, Int>> =
    (asks["includes"] as? List<*>).orEmpty().mapNotNull { i ->
      val m = i as? Map<*, *> ?: return@mapNotNull null
      val uri = m["uri"] as? String ?: return@mapNotNull null
      val from = (m["from"] as? Number)?.toInt() ?: return@mapNotNull null
      val to = (m["to"] as? Number)?.toInt() ?: return@mapNotNull null
      Triple(uri, from, to)
    }

  private fun jukeboxAvoid(asks: Map<String, Any?>): Map<Int, Set<String>> =
    (asks["avoid"] as? Map<*, *>).orEmpty().mapNotNull { (k, v) ->
      val slot = (k as? String)?.toIntOrNull() ?: return@mapNotNull null
      slot to (v as? List<*>).orEmpty().filterIsInstance<String>().toSet()
    }.toMap()

  private fun jukeboxSeed(asks: Map<String, Any?>): Int = (asks["seed"] as? Number)?.toInt() ?: 0

  override fun definition() = ModuleDefinition {
    Name("SaicsPlayer")
    Events("onButton", "onState", "onAction")

    OnCreate { ensureService {} }
    OnDestroy {
      PlaybackService.instance?.listener = null
      controllerFuture?.let { MediaController.releaseFuture(it) }
    }

    // ── the unwinding record (app/src/Unwound.tsx) ────────────────────────────
    View(UnwoundView::class) {
      Events("onFail", "onFirst")
      Prop("showing", true) { v: UnwoundView, on: Boolean -> v.showing = on }
      Prop("touch", false) { v: UnwoundView, on: Boolean -> v.touch = on }
      Prop("dial") { v: UnwoundView, d: List<Double>? -> // [x, y, radius] on this view, in points
        v.ask = if (d == null || d.size < 3) v.ask.copy(dial = false) else v.ask.copy(dial = true, x = d[0].toFloat(), y = d[1].toFloat(), r = d[2].toFloat())
      }
      Prop("turn") { v: UnwoundView, deg: Double? -> v.ask = v.ask.copy(turn = deg?.toFloat()) }
      Prop("rise", 0.24) { v: UnwoundView, y: Double -> v.ask = v.ask.copy(rise = y.toFloat()) }
      Prop("black", false) { v: UnwoundView, on: Boolean -> v.ask = v.ask.copy(black = on) }
      Prop("title", "") { v: UnwoundView, t: String -> v.ask = v.ask.copy(title = t) }
      Prop("words", false) { v: UnwoundView, on: Boolean -> v.ask = v.ask.copy(words = on) } // lyrics are on
      Prop("line", "") { v: UnwoundView, t: String -> v.ask = v.ask.copy(line = t) }
    }

    // ── music folder (Storage Access Framework, persisted permission) ─────────
    AsyncFunction("pickFolder") { promise: Promise ->
      val activity = appContext.currentActivity ?: return@AsyncFunction promise.reject("ERR_NO_ACTIVITY", "no activity", null)
      pickPromise = promise
      val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(
        Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION or
          Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION,
      )
      activity.startActivityForResult(intent, PICK_FOLDER)
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != PICK_FOLDER) return@OnActivityResult
      val p = pickPromise ?: return@OnActivityResult
      pickPromise = null
      val uri = payload.data?.data
      if (payload.resultCode != Activity.RESULT_OK || uri == null) {
        p.resolve(null)
        return@OnActivityResult
      }
      // Write access is only used for the override files in .saics/ (hard rule 3).
      context.contentResolver.takePersistableUriPermission(
        uri, Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION,
      )
      prefs.edit().putString("folder", uri.toString()).apply()
      p.resolve(uri.toString())
    }

    Function("getFolder") { prefs.getString("folder", null) }

    /** Lists audio files under the folder (skips _set_aside/ and .saics/), with song groups
     *  and versions from .saics/library.json when present; hands them to the player. */
    AsyncFunction("scanLibrary") { promise: Promise ->
      val folder = prefs.getString("folder", null) ?: return@AsyncFunction promise.resolve(emptyList<Map<String, Any?>>())
      val tree = Uri.parse(folder)
      val files = mutableListOf<Pair<String, Uri>>() // relative path, document uri
      var libraryJson: Uri? = null
      var bundles: Map<String, String> = emptyMap() // "<id>.json" -> document id in .saics/tracks
      var saicsDoc: String? = null
      var portalsUri: Uri? = null
      var jukeboxUri: Uri? = null
      var saicsRoot = "" // library.json paths are relative to the folder that holds .saics/
      fun walk(docId: String, rel: String) {
        val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId)
        val cols = arrayOf(
          DocumentsContract.Document.COLUMN_DOCUMENT_ID,
          DocumentsContract.Document.COLUMN_DISPLAY_NAME,
          DocumentsContract.Document.COLUMN_MIME_TYPE,
        )
        context.contentResolver.query(children, cols, null, null, null)?.use { c ->
          while (c.moveToNext()) {
            val id = c.getString(0)
            val name = c.getString(1) ?: continue
            val mime = c.getString(2) ?: ""
            val path = if (rel.isEmpty()) name else "$rel/$name"
            if (mime == DocumentsContract.Document.MIME_TYPE_DIR) {
              if (name == ".saics") {
                saicsDoc = id
                val kids = children(tree, id)
                portalsUri = kids["portals.json"]?.let { DocumentsContract.buildDocumentUriUsingTree(tree, it) }
                jukeboxUri = kids["jukebox.json"]?.let { DocumentsContract.buildDocumentUriUsingTree(tree, it) }
                walkSaics(tree, id, { libraryJson = it; saicsRoot = rel }) { bundles = it }
                continue
              }
              if (MusicFiles.folder(name)) walk(id, path)
            } else if (MusicFiles.song(name)) {
              files.add(path to DocumentsContract.buildDocumentUriUsingTree(tree, id))
            }
          }
        }
      }
      walk(DocumentsContract.getTreeDocumentId(tree), "")
      val meta = libraryJson?.let { readLibrary(it) } ?: emptyMap()
      prefs.edit().putString("saicsDoc", saicsDoc).apply()
      val overrides = saicsDoc?.let { Overrides.read(context.contentResolver, tree, it) } ?: Overrides()
      val tracks = files.sortedBy { it.first.lowercase() }.map { (path, uri) ->
        val file = if (saicsRoot.isEmpty()) path else path.removePrefix("$saicsRoot/")
        val m = meta[file]
        val bundleDoc = m?.id?.let { bundles["$it.json"] }
        val facts = bundleDoc?.let { readFacts(tree, it) }
        val bundleUri = bundleDoc?.let { DocumentsContract.buildDocumentUriUsingTree(tree, it).toString() } ?: ""
        Track(uri.toString(), path.substringAfterLast('/').substringBeforeLast('.'), path,
              m?.group ?: "", m?.version ?: "original", facts?.gainDb ?: 0.0, bundleUri, m?.id ?: "", file,
              m?.groupName ?: "", facts?.bpm ?: 0.0, facts?.camelot ?: "", file in overrides.notLoopable)
      }.let { overrides.applyGroups(it) }
      // The walk runs off the main thread, but the player may only be touched on its own.
      onService(promise) { svc ->
        svc.setLibrary(tracks)
        svc.setPortals(portalsUri)
        svc.setJukeboxIndex(jukeboxUri)
        tracks.map { it.toMap() }
      }
    }

    /** Whether songs came or went since the last scan: names only, so it can be asked whenever the app opens. */
    AsyncFunction("folderChanged") { promise: Promise ->
      val folder = prefs.getString("folder", null) ?: return@AsyncFunction promise.resolve(false)
      val tree = Uri.parse(folder)
      val found = HashSet<String>()
      val cols = arrayOf(
        DocumentsContract.Document.COLUMN_DOCUMENT_ID,
        DocumentsContract.Document.COLUMN_DISPLAY_NAME,
        DocumentsContract.Document.COLUMN_MIME_TYPE,
      )
      fun walk(docId: String) {
        val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId)
        context.contentResolver.query(children, cols, null, null, null)?.use { c ->
          while (c.moveToNext()) {
            val name = c.getString(1) ?: continue
            if (c.getString(2) == DocumentsContract.Document.MIME_TYPE_DIR) {
              if (MusicFiles.folder(name)) walk(c.getString(0))
            } else if (MusicFiles.song(name)) {
              found.add(DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0)).toString())
            }
          }
        }
      }
      walk(DocumentsContract.getTreeDocumentId(tree))
      onService(promise) { svc -> MusicFiles.changed(found, svc.library.map { it.uri }, folder) }
    }

    AsyncFunction("getSetAside") { promise: Promise ->
      val folder = prefs.getString("folder", null)
      val doc = prefs.getString("saicsDoc", null)
      if (folder == null || doc == null) return@AsyncFunction promise.resolve(emptyList<Map<String, String>>())
      val tree = Uri.parse(folder)
      val out = ArrayList<Map<String, String>>()
      try {
        children(tree, doc)["set_aside_manifest.json"]?.let { id ->
          context.contentResolver.openInputStream(DocumentsContract.buildDocumentUriUsingTree(tree, id))?.bufferedReader()?.use { r ->
            val moves = org.json.JSONObject(r.readText()).getJSONArray("moves")
            for (i in 0 until moves.length()) {
              val m = moves.getJSONObject(i)
              out.add(mapOf("source" to m.getString("source"), "dest" to m.getString("dest")))
            }
          }
        }
      } catch (e: Exception) {
        // unreadable: nothing to list
      }
      promise.resolve(out)
    }

    /** The song's synced lyrics (.lrc text) from .saics/lyrics/, else the ones looked up online, or
     *  null when it has none. */
    AsyncFunction("getLyrics") { trackId: String, kind: String?, promise: Promise ->
      val folder = prefs.getString("folder", null)
      val doc = prefs.getString("saicsDoc", null)
      val text = if (folder == null || doc == null) null else try {
        val tree = Uri.parse(folder)
        LyricsFiles.find(doc, trackId, kind ?: "orig") { children(tree, it) }?.let { id ->
          context.contentResolver.openInputStream(DocumentsContract.buildDocumentUriUsingTree(tree, id))
            ?.bufferedReader()?.use { it.readText() }
        }
      } catch (e: Exception) {
        null // unreadable: no lyrics
      }
      if (text != null || (kind ?: "orig") != "orig") return@AsyncFunction promise.resolve(text)
      onService(promise) { it.onlineFiles.lyrics(trackId) }
    }

    // ── lyrics looked up online (app/src/Lookups.tsx), only when switched on ───
    AsyncFunction("lyricsWanted") { trackId: String, promise: Promise ->
      onService(promise) { !it.onlineFiles.lyricsAsked(trackId) }
    }
    AsyncFunction("saveOnlineLyrics") { trackId: String, text: String?, promise: Promise ->
      onService(promise) { it.onlineFiles.saveLyrics(trackId, text); null }
    }
    /** After the media permission is granted: look in Download now. */
    AsyncFunction("refreshAnalysis") { promise: Promise ->
      onService(promise) { it.setLibrary(it.library); null }
    }

    /** The library from the last scan (kept by the service), instantly; no folder walk. */
    AsyncFunction("getLibrary") { promise: Promise ->
      onService(promise) { svc -> svc.library.map { it.toMap() } }
    }

    // ── song groups review: override files in .saics/, applied here at once ───
    Function("canWriteOverrides") { canWrite() }
    AsyncFunction("setNotLoopable") { uri: String, value: Boolean, promise: Promise ->
      onService(promise) { svc ->
        val t = svc.library.firstOrNull { it.uri == uri } ?: return@onService false
        if (!Overrides.setNotLoopable(context.contentResolver, Uri.parse(prefs.getString("folder", null)), saicsToWrite(), t.file, value)) return@onService false
        svc.updateTracks { l -> l.map { if (it.uri == uri) it.copy(notLoopable = value) else it } }
        svc.player.engine.setNotLoopable(uri, value)
        true
      }
    }
    /** Every version of group [from] joins group [into]. */
    AsyncFunction("mergeGroups") { from: String, into: String, promise: Promise ->
      onService(promise) { svc ->
        fun song(t: Track) = t.group.ifEmpty { t.uri } // as the screens count songs (usePlayer.ts)
        val target = svc.library.firstOrNull { song(it) == into } ?: return@onService false
        val rows = svc.library.filter { song(it) == from }.map { listOf("merge", it.file, target.file) }
        if (!Overrides.appendGroups(context.contentResolver, Uri.parse(prefs.getString("folder", null)), saicsToWrite(), rows)) return@onService false
        svc.updateTracks { Overrides(groups = rows).applyGroups(it) } // as the next scan will
        true
      }
    }
    /** One version leaves its group and becomes a song of its own. */
    AsyncFunction("splitTrack") { uri: String, promise: Promise ->
      onService(promise) { svc ->
        val t = svc.library.firstOrNull { it.uri == uri } ?: return@onService false
        val rows = listOf(listOf("split", t.file, ""))
        if (!Overrides.appendGroups(context.contentResolver, Uri.parse(prefs.getString("folder", null)), saicsToWrite(), rows)) return@onService false
        svc.updateTracks { Overrides(groups = rows).applyGroups(it) }
        true
      }
    }
    AsyncFunction("stayPortal") { promise: Promise -> onService(promise) { it.player.engine.stay(); null } }
    AsyncFunction("getTimeline") { promise: Promise -> onService(promise) { it.player.engine.timeline() } }
    AsyncFunction("seek") { seconds: Double, promise: Promise -> onService(promise) { it.player.engine.seek(seconds); null } }
    AsyncFunction("hold") { on: Boolean, promise: Promise -> onService(promise) { it.player.engine.hold(on); null } }
    AsyncFunction("getPortalsFrom") { trackId: String, promise: Promise ->
      onService(promise) { it.player.engine.portalsFrom(trackId) }
    }
    AsyncFunction("toggleLike") { uri: String, promise: Promise -> onService(promise) { it.toggleLike(uri); null } }
    AsyncFunction("startArc") { minutes: Int, promise: Promise -> onService(promise) { it.startArc(minutes, announce = false) } }
    AsyncFunction("startLike") { promise: Promise -> onService(promise) { it.startLike(announce = false) } }
    AsyncFunction("getJustPlayed") { promise: Promise -> onService(promise) { it.justPlayedList() } }
    AsyncFunction("getRide") { promise: Promise -> onService(promise) { it.rideList() } }
    AsyncFunction("getStopped") { promise: Promise -> onService(promise) { it.stoppedList() } }
    AsyncFunction("clearRide") { promise: Promise -> onService(promise) { it.clearRide(); null } }
    AsyncFunction("stopJump") { uri: String, from: Double, to: Double, stop: Boolean, promise: Promise ->
      onService(promise) { it.stopJump(uri, from, to, stop); null }
    }
    AsyncFunction("getMostPlayed") { promise: Promise -> onService(promise) { it.mostPlayedList() } }
    AsyncFunction("getHidden") { promise: Promise -> onService(promise) { it.hiddenList() } }
    AsyncFunction("playNext") { uri: String, promise: Promise -> onService(promise) { it.playNext(uri) } }
    AsyncFunction("cycleEndOnTime") { promise: Promise -> onService(promise) { it.cycleEndOnTime(); null } }
    AsyncFunction("toggleNotAgain") { uri: String, promise: Promise -> onService(promise) { it.toggleNotAgain(uri); null } }
    AsyncFunction("pickVersion") { uri: String, promise: Promise -> onUiAction(promise) { it.pickVersion(uri); null } }

    // ── playback ──────────────────────────────────────────────────────────────
    // Planned Jukebox: pins are [{uri, slot}]. planJukebox previews; startJukebox starts or re-plans.
    AsyncFunction("planJukebox") { pins: List<Map<String, Any?>>, completions: Int, asks: Map<String, Any?>, promise: Promise ->
      ensureService { svc -> // seconds of beam search: off the main thread
        planExec.execute {
          try { promise.resolve(svc.planJukebox(jukeboxPins(pins), completions, jukeboxIncludes(asks), jukeboxAvoid(asks), jukeboxSeed(asks))) }
          catch (e: Exception) { promise.reject("ERR_SAICS", e.message, e) }
        }
      }
    }
    AsyncFunction("startJukebox") { pins: List<Map<String, Any?>>, completions: Int, asks: Map<String, Any?>, promise: Promise ->
      onUiAction(promise) { it.startJukebox(jukeboxPins(pins), completions, announce = false, jukeboxIncludes(asks), jukeboxAvoid(asks), jukeboxSeed(asks)); null }
    }
    AsyncFunction("startStation") { index: Int, promise: Promise ->
      onUiAction(promise) { it.startStation(index, announce = true); null }
    }
    AsyncFunction("startVersus") { a: String, b: String, sideA: List<String>, sideB: List<String>, promise: Promise ->
      onUiAction(promise) { it.startVersus(a, b, sideA, sideB); null }
    }
    AsyncFunction("cycleSpeed") { promise: Promise -> onService(promise) { it.cycleSpeed(); null } }
    AsyncFunction("toggleShuffle") { promise: Promise -> onService(promise) { it.toggleShuffle(); null } }
    AsyncFunction("playTrack") { uri: String, promise: Promise ->
      onUiAction(promise) { it.playPicked(uri); null }
    }
    AsyncFunction("togglePlay") { promise: Promise -> onUiAction(promise) { it.togglePlay(); null } }
    AsyncFunction("next") { promise: Promise -> onUiAction(promise) { it.next(hardCut = false); null } }
    AsyncFunction("previous") { promise: Promise -> onUiAction(promise) { it.previousTap(); null } }
    AsyncFunction("diagnostics") { promise: Promise -> onService(promise) { it.diagnostics() } }
    AsyncFunction("toggleForever") { promise: Promise -> onService(promise) { it.toggleForever(); null } }
    AsyncFunction("toggleVinyl") { promise: Promise -> onService(promise) { it.toggleVinyl(); null } }
    AsyncFunction("getState") { promise: Promise -> onService(promise) { it.state() } }

    // ── Button test + settings ────────────────────────────────────────────────
    /** Simulates a helmet press (same path as a real key): button = PLAY_PAUSE|NEXT|PREVIOUS. */
    AsyncFunction("simulatePress") { button: String, promise: Promise ->
      onUiAction(promise) { svc ->
        val keyCode = when (button) {
          "NEXT" -> KeyEvent.KEYCODE_MEDIA_NEXT
          "PREVIOUS" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
          else -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
        }
        svc.buttons.press(HelmetButtons.Button.valueOf(button), keyCode)
        null
      }
    }
    AsyncFunction("setButtonTour") { on: Boolean, promise: Promise -> onService(promise) { it.setTour(on); null } }
    AsyncFunction("getButtonLog") { promise: Promise -> onService(promise) { it.buttonLog.toList() } }
    AsyncFunction("getSettings") { promise: Promise -> onService(promise) { it.settings() } }
    AsyncFunction("setSettings") { values: Map<String, Any?>, promise: Promise ->
      onService(promise) { it.applySettings(values); it.settings() }
    }
    AsyncFunction("speak") { text: String, promise: Promise -> onService(promise) { it.feedback.say(text); null } }

    // ── battery optimisation (OEM savers kill background audio) ──────────────
    // Like Spotify: no exemption request (Play restricts REQUEST_IGNORE_BATTERY_OPTIMIZATIONS); the rider
    // sets SAICS to Unrestricted on its own settings page. Reading the state needs no permission.
    Function("isIgnoringBatteryOptimizations") {
      val pm = context.getSystemService(Context.POWER_SERVICE) as PowerManager
      pm.isIgnoringBatteryOptimizations(context.packageName)
    }
    Function("openBatterySettings") {
      val app = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      try {
        context.startActivity(app)
      } catch (e: android.content.ActivityNotFoundException) {
        context.startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }
  }

  private fun children(tree: Uri, docId: String): Map<String, String> {
    val uri = DocumentsContract.buildChildDocumentsUriUsingTree(tree, docId)
    val cols = arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME)
    val out = HashMap<String, String>()
    context.contentResolver.query(uri, cols, null, null, null)?.use { c ->
      while (c.moveToNext()) c.getString(1)?.let { out[it] = c.getString(0) }
    }
    return out
  }

  /** Finds .saics/library.json and the per-track bundles in .saics/tracks/. */
  private fun walkSaics(tree: Uri, saicsId: String, found: (Uri) -> Unit, tracks: (Map<String, String>) -> Unit) {
    val kids = children(tree, saicsId)
    kids["library.json"]?.let { found(DocumentsContract.buildDocumentUriUsingTree(tree, it)) }
    kids["tracks"]?.let { tracks(children(tree, it)) }
  }

  private data class Meta(val id: String, val group: String, val version: String, val groupName: String)
  private data class Facts(val gainDb: Double, val bpm: Double, val camelot: String)

  private fun canWrite(): Boolean {
    val folder = prefs.getString("folder", null) ?: return false
    return context.contentResolver.persistedUriPermissions.any { it.uri.toString() == folder && it.isWritePermission }
  }

  /** `.saics`'s document id, for the override files. Made on the first save when the PC never put one
   *  there; null when the folder can't be written to. */
  private fun saicsToWrite(): String? {
    prefs.getString("saicsDoc", null)?.let { return it }
    if (!canWrite()) return null
    return try {
      val tree = Uri.parse(prefs.getString("folder", null))
      val top = DocumentsContract.getTreeDocumentId(tree)
      val doc = children(tree, top)[".saics"] ?: DocumentsContract.createDocument(
        context.contentResolver, DocumentsContract.buildDocumentUriUsingTree(tree, top), DocumentsContract.Document.MIME_TYPE_DIR, ".saics",
      )?.let { DocumentsContract.getDocumentId(it) }
      doc?.also { prefs.edit().putString("saicsDoc", it).apply() }
    } catch (e: Exception) {
      null
    }
  }

  /** file (relative to the folder holding .saics) -> bundle id, group, version from library.json. */
  private fun readLibrary(uri: Uri): Map<String, Meta> = try {
    val text = context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() } ?: "{}"
    val lib = JSONObject(text)
    val tracks = lib.optJSONArray("tracks")
    val groups = lib.optJSONObject("groups")
    val out = HashMap<String, Meta>()
    if (tracks != null) {
      for (i in 0 until tracks.length()) {
        val t = tracks.getJSONObject(i)
        val g = t.optString("group")
        out[t.optString("file")] = Meta(t.optString("id"), g, t.optString("version", "original"), groups?.optJSONObject(g)?.optString("name") ?: "")
      }
    }
    out
  } catch (e: Exception) {
    emptyMap()
  }

  /** Loudness, tempo and key from a track's analysis bundle; null when unreadable. */
  private fun readFacts(tree: Uri, docId: String): Facts? = try {
    val uri = DocumentsContract.buildDocumentUriUsingTree(tree, docId)
    val text = context.contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() } ?: "{}"
    val o = JSONObject(text)
    Facts(o.optJSONObject("loudness")?.optDouble("gain_db", 0.0) ?: 0.0, o.optJSONObject("tempo")?.optDouble("bpm", 0.0) ?: 0.0,
      o.optJSONObject("key")?.optString("camelot", "") ?: "")
  } catch (e: Exception) {
    null
  }
}
