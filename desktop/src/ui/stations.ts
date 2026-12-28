/** Liked and Late Night play every song when they have none of their own: a line that says so, or null. */
export function emptyStation(station: string | null, tracks: { file: string; version: string }[], liked: Set<string>): string | null {
  if (station === "Liked" && !tracks.some((t) => liked.has(t.file))) return "No liked songs yet, so Liked plays them all. The heart adds one.";
  if (station === "Late Night" && !tracks.some((t) => t.version.includes("slowed"))) return "No slowed versions in this folder, so Late Night plays every song.";
  return null;
}
