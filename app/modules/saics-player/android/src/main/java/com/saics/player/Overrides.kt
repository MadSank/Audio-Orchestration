package com.saics.player

import android.content.ContentResolver
import android.net.Uri
import android.provider.DocumentsContract
import com.saics.player.engine.OverrideRows
import java.io.IOException

/**
 * The owner's overrides in `.saics/` (the only place the app writes, hard rule 3), in the same
 * format the PC engine reads: `groups_overrides.csv` (saics.triage) and `forever_overrides.csv`
 * (saics.analysis). Copy them back to the PC with `adb pull` to keep both sides in step.
 */
class Overrides(
  val notLoopable: Set<String> = emptySet(),
  private val groups: List<List<String>> = emptyList(), // action, file, value
) {
  /** Replays merge/split rows over the scanned library. */
  fun applyGroups(tracks: List<Track>): List<Track> {
    var out = tracks
    for (row in groups) {
      val action = row.getOrNull(0) ?: continue
      val file = row.getOrNull(1) ?: continue
      when (action) {
        "split" -> out = out.map { if (it.file == file) it.copy(group = "split:$file", groupName = it.title) else it }
        "merge" -> {
          val target = out.firstOrNull { it.file == row.getOrNull(2) } ?: continue
          out = out.map { if (it.file == file) it.copy(group = target.group, groupName = target.groupName) else it }
        }
      }
    }
    return out
  }

  companion object {
    private const val GROUPS = "groups_overrides.csv"
    private const val FOREVER = "forever_overrides.csv"

    /** The document called [name] in `.saics`; null when it isn't there. Throws when the folder can't be read. */
    private fun child(cr: ContentResolver, tree: Uri, parent: String, name: String): Uri? {
      val uri = DocumentsContract.buildChildDocumentsUriUsingTree(tree, parent)
      val cols = arrayOf(DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME)
      val rows = cr.query(uri, cols, null, null, null) ?: throw IOException("can't list .saics")
      rows.use { c ->
        while (c.moveToNext()) {
          if (c.getString(1) == name) return DocumentsContract.buildDocumentUriUsingTree(tree, c.getString(0))
        }
      }
      return null
    }

    /** The file's text, "" when there is none yet. Throws when it can't be read: a save must never
     *  take that for an empty file and write over the owner's rows. */
    private fun text(cr: ContentResolver, tree: Uri, saics: String, name: String): String {
      val uri = child(cr, tree, saics, name) ?: return ""
      val input = cr.openInputStream(uri) ?: throw IOException("can't open $name")
      return input.bufferedReader().use { it.readText() }
    }

    private fun write(cr: ContentResolver, tree: Uri, saics: String, name: String, text: String, append: Boolean): Boolean {
      val parent = DocumentsContract.buildDocumentUriUsingTree(tree, saics)
      val target = child(cr, tree, saics, name) ?: DocumentsContract.createDocument(cr, parent, "text/csv", name)
      return target != null && cr.openOutputStream(target, if (append) "wa" else "wt")?.use { it.write(text.toByteArray()); true } == true
    }

    fun read(cr: ContentResolver, tree: Uri, saics: String): Overrides {
      fun orNone(name: String) = try { text(cr, tree, saics, name) } catch (e: Exception) { "" }
      return Overrides(OverrideRows.notLoopable(orNone(FOREVER)), OverrideRows.groups(orNone(GROUPS)))
    }

    /** False when it couldn't be saved. A file that can't be read is left alone. */
    fun setNotLoopable(cr: ContentResolver, tree: Uri, saics: String?, file: String, value: Boolean): Boolean {
      saics ?: return false
      return try {
        write(cr, tree, saics, FOREVER, OverrideRows.withNotLoopable(text(cr, tree, saics, FOREVER), file, value), append = false)
      } catch (e: Exception) {
        false
      }
    }

    fun appendGroups(cr: ContentResolver, tree: Uri, saics: String?, rows: List<List<String>>): Boolean {
      saics ?: return false
      return try {
        write(cr, tree, saics, GROUPS, OverrideRows.added(text(cr, tree, saics, GROUPS), rows), append = true)
      } catch (e: Exception) {
        false
      }
    }
  }
}
