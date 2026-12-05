package com.saics.player

/** A song picked by hand starts an Infinite Ride: it plays first, then the ride without its other versions. */
fun pickedFirst(queue: List<Track>, picked: Track): List<Track> {
  fun key(x: Track) = x.group.ifEmpty { x.uri }
  return listOf(picked) + queue.filter { key(it) != key(picked) }
}
