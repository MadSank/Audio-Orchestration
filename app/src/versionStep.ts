/** The version one along from the one playing, for TalkBack's swipe up or down; null at the ends. */
export function versionBeside(list: { uri: string }[], current: string | undefined, by: 1 | -1): string | null {
  const i = list.findIndex((v) => v.uri === current);
  return i < 0 ? null : list[i + by]?.uri ?? null;
}

/** The page of versions to show: the one turned to, or the last there is. */
export const pageShown = (turned: number, versions: number, perPage: number): number =>
  Math.min(turned, Math.max(0, Math.ceil(versions / perPage) - 1));

/** The line under the record: with nothing playing there are no rings to tap. */
export const ringsNote = (count: number): string =>
  count ? "Tap a ring to change. The music never stops." : "Play a song to see its versions and sounds here.";

interface Ring { uri: string; version: string }

/** The record's rings: the song's own files, then the sounds the phone makes from it; [current] is the one lit. */
export function rings<T extends Ring>(files: T[], sounds: T[] | undefined, fileIndex: number, sound: number | undefined): { list: T[]; current?: string } {
  if (!files.length) return { list: [], current: undefined };
  return { list: [...files, ...(sounds ?? [])], current: sound ? sounds?.[sound - 1]?.uri : files[fileIndex - 1]?.uri };
}
