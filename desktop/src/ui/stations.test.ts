import { expect, it } from "vitest";
import { emptyStation } from "./stations";

const songs = [{ file: "a.mp3", version: "original" }, { file: "b.mp3", version: "slowed" }];

it("says that a station with none of its own songs plays them all", () => {
  expect(emptyStation("Liked", songs, new Set())).toBe("No liked songs yet, so Liked plays them all. The heart adds one.");
  expect(emptyStation("Liked", songs, new Set(["gone.mp3"]))).not.toBeNull(); // liked in another folder
  expect(emptyStation("Liked", songs, new Set(["a.mp3"]))).toBeNull();
  expect(emptyStation("Late Night", songs.slice(0, 1), new Set())).toBe("No slowed versions in this folder, so Late Night plays every song.");
  expect(emptyStation("Late Night", songs, new Set())).toBeNull();
  expect(emptyStation("Infinite Ride", songs, new Set())).toBeNull();
  expect(emptyStation(null, songs, new Set())).toBeNull();
});
