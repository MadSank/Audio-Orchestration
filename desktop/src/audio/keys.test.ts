import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { bindKeys, bindRoadKey } from "./keys";
import type { Player } from "./player";

let handlers: ((e: unknown) => void)[] = [];
const did: string[] = [];
const player = new Proxy({}, { get: (_t, name) => (name === "currentTrack" ? null : () => void did.push(String(name))) }) as Player;
const press = (key: string, more: object = {}) => {
  const e = { key, code: key === " " ? "Space" : "", target: { tagName: "BODY" }, preventDefault: vi.fn(), ...more };
  handlers.forEach((h) => h(e));
  return e;
};

beforeEach(() => {
  vi.useFakeTimers();
  handlers = [];
  did.length = 0;
  vi.stubGlobal("window", { addEventListener: (_: string, f: (e: unknown) => void) => handlers.push(f), removeEventListener: () => {}, setTimeout });
  bindKeys(player);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("the letters work, with Caps Lock too", () => {
  for (const k of ["f", "F", "s", "S", "v", "V"]) press(k);
  expect(did).toEqual(["toggleForever", "toggleForever", "toggleShuffle", "toggleShuffle", "cycleSpeed", "cycleSpeed"]);
});

it("the browser's own shortcuts stay the browser's (Ctrl+F finds, Alt+Left goes back)", () => {
  for (const k of ["f", "s", "v", " ", "ArrowLeft", "ArrowRight"])
    for (const m of ["ctrlKey", "metaKey", "altKey"]) expect(press(k, { [m]: true }).preventDefault).not.toHaveBeenCalled();
  vi.advanceTimersByTime(2000);
  expect(did).toEqual([]);
});

it("a key held down counts once", () => {
  for (const k of [" ", "f", "ArrowRight"]) {
    press(k);
    for (let i = 0; i < 20; i++) press(k, { repeat: true });
  }
  vi.advanceTimersByTime(2000);
  expect(did).toEqual(["togglePlay", "toggleForever", "next"]);
});

it("R is the road, with Caps Lock too, once however long it's held", () => {
  const toggle = vi.fn();
  bindRoadKey(toggle);
  press("R");
  press("R", { repeat: true });
  press("r", { ctrlKey: true });
  expect(toggle).toHaveBeenCalledTimes(1);
});
