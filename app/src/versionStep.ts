/** The version one along from the one playing, for TalkBack's swipe up or down; null at the ends. */
export function versionBeside(list: { uri: string }[], current: string | undefined, by: 1 | -1): string | null {
  const i = list.findIndex((v) => v.uri === current);
  return i < 0 ? null : list[i + by]?.uri ?? null;
}
