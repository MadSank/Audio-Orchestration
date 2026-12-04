import { expect, test } from "vitest";
import { ForeverSetting } from "./forever";

test("the Jukebox starts with Forever off whatever is saved", () => {
  const f = new ForeverSetting(true);
  f.enterJukebox();
  expect(f.now).toBe(false);
  expect(f.saved).toBe(true);
});

test("Forever turned on in the Jukebox holds the song but is not saved", () => {
  const f = new ForeverSetting(false);
  f.enterJukebox();
  expect(f.toggle()).toBe(true);
  expect(f.now).toBe(true);
  expect(f.saved).toBe(false);
});

test("leaving the Jukebox gives back the saved setting; a new ride starts off", () => {
  const f = new ForeverSetting(true);
  f.enterJukebox();
  f.toggle();
  f.leaveJukebox();
  expect(f.now).toBe(true);
  f.enterJukebox();
  expect(f.now).toBe(false);
});

test("outside the Jukebox the toggle changes the saved setting", () => {
  const f = new ForeverSetting(false);
  expect(f.toggle()).toBe(true);
  expect(f.saved).toBe(true);
});
