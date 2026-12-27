package com.saics.player.engine

import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MusicFilesTest {
  @Test fun audioFilesAreSongs() {
    for (n in listOf("a.mp3", "B.FLAC", "one.two.m4a")) assertTrue(n, MusicFiles.song(n))
    for (n in listOf("cover.jpg", "mp3", "notes.txt")) assertFalse(n, MusicFiles.song(n))
  }

  /** Android's Files app renames a deleted song and keeps it 30 days; a Mac leaves "._" twins. */
  @Test fun deletedAndHiddenFilesArent() {
    assertFalse(MusicFiles.song(".trashed-1767225600-My Song.mp3"))
    assertFalse(MusicFiles.song(".pending-1767225600-My Song.mp3"))
    assertFalse(MusicFiles.song("._My Song.mp3"))
  }

  /** A title can begin with dots; a leading dot alone doesn't make it hidden junk. */
  @Test fun aTitleThatStartsWithDotsIsASong() {
    assertTrue(MusicFiles.song("...Baby One More Time.mp3"))
  }

  @Test fun foldersSetAsideDeletedOrHiddenArentWalked() {
    for (n in listOf("_set_aside", ".saics", ".trashed-1767225600-Album", ".thumbnails")) assertFalse(n, MusicFiles.folder(n))
    for (n in listOf("Album", "...And Justice for All")) assertTrue(n, MusicFiles.folder(n))
  }
}
