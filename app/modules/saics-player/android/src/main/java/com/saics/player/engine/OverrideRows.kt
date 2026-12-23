package com.saics.player.engine

/**
 * The rows of the owner's override files, as the PC reads and writes them (saics.analysis
 * read_forever_overrides, saics.groups read_overrides): a byte order mark, `#` notes, blank lines and
 * Windows back slashes are all fine. Overrides.kt does the reading and writing.
 */
object OverrideRows {
  private const val NOT_LOOPABLE = "not_loopable"

  private fun lines(text: String) = text.removePrefix("\uFEFF").lines()

  /** The file a `not_loopable,<file>` line names (it may hold commas: only the first separates); null for any other line. */
  private fun notLoopableFile(line: String): String? {
    val i = line.indexOf(',')
    if (i <= 0 || line.substring(0, i).trim().lowercase() != NOT_LOOPABLE) return null
    return line.substring(i + 1).trim().replace('\\', '/')
  }

  fun notLoopable(text: String): Set<String> = lines(text).mapNotNull(::notLoopableFile).toSet()

  /** The file with [file] marked or unmarked; every other line stays. */
  fun withNotLoopable(text: String, file: String, value: Boolean): String {
    val kept = lines(text).dropLastWhile { it.isBlank() }.filter { notLoopableFile(it) != file }
    return (if (value) kept + "$NOT_LOOPABLE,$file" else kept).joinToString("") { "$it\n" }
  }

  /** Group rows: action, file, value. */
  fun groups(text: String): List<List<String>> = lines(text).filter { it.isNotBlank() && !it.trimStart().startsWith("#") }.map { line ->
    val row = csv(line).map { it.trim() }
    val action = row[0].lowercase()
    // both columns are files in these two; in the PC's own actions the last is a name
    if (action == "merge" || action == "split") listOf(action) + row.drop(1).map { it.replace('\\', '/') } else listOf(action) + row.drop(1)
  }

  /** What to add to a file holding [text] for these rows: a last line left open is closed first. */
  fun added(text: String, rows: List<List<String>>): String =
    (if (text.isEmpty() || text.endsWith("\n")) "" else "\n") + rows.joinToString("") { r -> r.joinToString(",") { quote(it) } + "\n" }

  private fun quote(v: String) = if (v.any { it == ',' || it == '"' }) "\"" + v.replace("\"", "\"\"") + "\"" else v

  private fun csv(line: String): List<String> {
    val out = mutableListOf<String>()
    val cur = StringBuilder()
    var q = false
    var i = 0
    while (i < line.length) {
      val c = line[i]
      when {
        q && c == '"' && i + 1 < line.length && line[i + 1] == '"' -> { cur.append('"'); i++ }
        c == '"' -> q = !q
        !q && c == ',' -> { out.add(cur.toString()); cur.clear() }
        else -> cur.append(c)
      }
      i++
    }
    out.add(cur.toString())
    return out
  }
}
