/** Coming back to the app looks at the folder at most this often (ms). */
export const LOOK_EVERY_MS = 60_000;

interface Player {
  getFolder(): string | null;
  folderChanged(): Promise<boolean>;
  scanLibrary(): Promise<unknown>;
}

let lookedAt = 0;

/** Rescans the music folder when songs came or went since the last scan. True when it did. */
export async function freshen(player: Player, now: number): Promise<boolean> {
  if (!player.getFolder() || now - lookedAt < LOOK_EVERY_MS) return false;
  lookedAt = now;
  try {
    if (!(await player.folderChanged())) return false;
    await player.scanLibrary();
    return true;
  } catch {
    return false; // the folder can't be read just now: the library stays as it was
  }
}
