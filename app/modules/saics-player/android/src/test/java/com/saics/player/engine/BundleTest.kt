package com.saics.player.engine

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test

/** A bundle comes from outside the app (the PC, an old version, a hand edit): the same checks as the website's parseBundle. */
class BundleTest {
  private fun bundle(beats: String = "[0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5]", downbeats: String = "[0, 4, 8]",
                     jumps: String = "[]", gain: String = "-2.0") = """
    {"schema": "saics.analysis/9", "beats": $beats, "downbeats": $downbeats,
     "sections": [{"start_bar": 0, "end_bar": 2, "group": 0}], "jumps": $jumps,
     "loudness": {"gain_db": $gain}}
  """

  @Test fun readsAGoodBundle() {
    val b = Bundle.parse(bundle(jumps = """[{"from_bar": 2, "to_bar": 0, "score": 0.9, "kind": "repeat", "label": "x"}]"""))!!
    assertEquals(3, b.downbeats.size)
    assertEquals(1, b.jumps.size)
    assertEquals(-2.0, b.gainDb, 0.0)
  }

  @Test fun aDownbeatPastTheBeatsMeansPlainPlayback() {
    assertNull(Bundle.parse(bundle(downbeats = "[0, 4, 40]"))) // barTimes() would throw out of the parser's try
  }

  @Test fun downbeatsMustMoveForwardAndBeWholeBeats() {
    assertNull(Bundle.parse(bundle(downbeats = "[0, 8, 4]")))
    assertNull(Bundle.parse(bundle(downbeats = "[0, 4.5, 8]")))
    assertNull(Bundle.parse(bundle(downbeats = "[-1, 4, 8]")))
  }

  @Test fun beatsMustBeRealAndMoveForward() {
    assertNull(Bundle.parse(bundle(beats = "[0.5, 1.0, NaN, 2.0, 2.5, 3.0, 3.5, 4.0, 4.5]")))
    assertNull(Bundle.parse(bundle(beats = "[0.5, 1.0, 1.5, 2.0, 0.1, 3.0, 3.5, 4.0, 4.5]")))
  }

  @Test fun jumpsToBarsThatDontExistAreDropped() {
    val b = Bundle.parse(bundle(jumps = """[
      {"from_bar": 2, "to_bar": 0, "score": 0.9, "kind": "repeat", "label": "ok"},
      {"from_bar": 2, "to_bar": 7, "score": 0.9, "kind": "repeat", "label": "past the end"},
      {"from_bar": 9, "to_bar": 0, "score": 0.9, "kind": "repeat", "label": "from nowhere"},
      {"from_bar": 1, "to_bar": 0, "score": NaN, "kind": "repeat", "label": "no score"}]"""))
    assertNotNull(b)
    assertEquals(listOf("ok"), b!!.jumps.map { it.label })
  }

  @Test fun anEndlessGainPlaysAtUnityNotFullBlast() {
    // Python writes a silent file's gain as Infinity; org.json reads it as a number, unlike the browser.
    assertEquals(0.0, Bundle.parse(bundle(gain = "Infinity"))!!.gainDb, 0.0)
    assertEquals(0.0, Bundle.parse(bundle(gain = "NaN"))!!.gainDb, 0.0)
  }
}
