/**
 * The songs played, for Previous: a mix picks its songs from anywhere, so the one before in the queue
 * is not the one heard before. The phone's Trail.kt; keep the two in step.
 */
export class Trail<T> {
  static readonly KEPT = 100;
  private songs: T[] = [];

  /** `key`: the same for all versions of a song. */
  constructor(private key: (t: T) => string) {}

  /** A song has started. A restart or another version of the same song is no new one. */
  arrived(t: T): void {
    const last = this.songs[this.songs.length - 1];
    if (last !== undefined && this.key(last) === this.key(t)) this.songs.pop();
    this.songs.push(t);
    if (this.songs.length > Trail.KEPT) this.songs.shift();
  }

  /** The song played before the one playing, passing those that can't play; null: none. The way there is forgotten. */
  back(canPlay: (t: T) => boolean): T | null {
    for (let i = this.songs.length - 2; i >= 0; i--) {
      if (!canPlay(this.songs[i])) continue;
      this.songs.length = i + 1;
      return this.songs[i];
    }
    return null;
  }
}
