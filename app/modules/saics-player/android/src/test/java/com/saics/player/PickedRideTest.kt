package com.saics.player

import org.junit.Assert.assertEquals
import org.junit.Test

class PickedRideTest {
  private fun t(uri: String, group: String = "") = Track(uri, uri, "", group, "original")

  @Test fun thePickedSongPlaysFirstThenTheRide() {
    val q = pickedFirst(listOf(t("a"), t("b"), t("c")), t("b"))
    assertEquals(listOf("b", "a", "c"), q.map { it.uri })
  }

  @Test fun otherVersionsOfThePickedSongLeaveTheRide() {
    val q = pickedFirst(listOf(t("a1", "A"), t("b", "B"), t("c")), t("a2", "A"))
    assertEquals(listOf("a2", "b", "c"), q.map { it.uri })
  }
}
