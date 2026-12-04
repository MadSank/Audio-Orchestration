/**
 * Forever, as the player uses it. The saved setting belongs to the other stations; the Jukebox has
 * its own, off at the start of every ride, so a song plays its set number of times and moves on
 * unless Forever is turned on during the ride (Previous x2: hold this song). Mirrors the phone's
 * ForeverSetting.kt.
 */
export class ForeverSetting {
  private jukebox = false;
  private inJukebox = false;

  constructor(public saved: boolean) {}

  get now(): boolean {
    return this.inJukebox ? this.jukebox : this.saved;
  }

  /** Flips the setting in force; returns the new value. */
  toggle(): boolean {
    if (this.inJukebox) this.jukebox = !this.jukebox;
    else this.saved = !this.saved;
    return this.now;
  }

  enterJukebox(): void {
    this.inJukebox = true;
    this.jukebox = false;
  }

  leaveJukebox(): void {
    this.inJukebox = false;
  }
}
