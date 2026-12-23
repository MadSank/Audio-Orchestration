/** The version one along from the one playing, for TalkBack's swipe up or down; null at the ends. */
export function versionBeside(list: { uri: string }[], current: string | undefined, by: 1 | -1): string | null {
  const i = list.findIndex((v) => v.uri === current);
  return i < 0 ? null : list[i + by]?.uri ?? null;
}

/** The page of versions to show: the one turned to, or the last there is. */
export const pageShown = (turned: number, versions: number, perPage: number): number =>
  Math.min(turned, Math.max(0, Math.ceil(versions / perPage) - 1));
