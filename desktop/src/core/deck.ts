/**
 * The wall turntable's geometry and its pure maths (WallTurntable.tsx draws it). Units are the
 * scene's: the song's sleeve is 1 × 1, the wall is z = 0, x to the right and y up. The tonearm
 * pivots at the plate's upper right; its needle runs from the record's rim (song start) to just
 * outside the label (song end).
 */
export const DECK = {
  centre: [1.8, -0.02] as [number, number],
  pivot: [2.28, 0.42] as [number, number],
  armLen: 0.62,
  rOuter: 0.43,
  rInner: 0.17,
};

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const [CX, CY] = DECK.centre;
const [PX, PY] = DECK.pivot;
const D = Math.hypot(CX - PX, CY - PY);
const TO_CENTRE = Math.atan2(CY - PY, CX - PX); // from the pivot towards the record's centre

/** The groove's distance from the centre at a place in the song (0..1). */
export function radiusFor(progress: number): number {
  return DECK.rOuter - (DECK.rOuter - DECK.rInner) * clamp01(progress);
}

/** The arm's angle (radians, from the pivot, counter-clockwise from +x) with the needle on radius r. */
function angleForRadius(r: number): number {
  const L = DECK.armLen;
  const cos = (D * D + L * L - r * r) / (2 * D * L);
  return TO_CENTRE + Math.acos(Math.max(-1, Math.min(1, cos)));
}

export function armAngleFor(progress: number): number {
  return angleForRadius(radiusFor(progress));
}

/** Where the needle is with the arm at `angle`. */
export function needleAt(angle: number): [number, number] {
  return [PX + DECK.armLen * Math.cos(angle), PY + DECK.armLen * Math.sin(angle)];
}

/** The place in the song (0..1) the needle points at with the arm at `angle`; off the record clamps. */
export function progressAtAngle(angle: number): number {
  const lo = Math.min(armAngleFor(0), armAngleFor(1));
  const hi = Math.max(armAngleFor(0), armAngleFor(1));
  const a = Math.max(lo, Math.min(hi, angle));
  const r = Math.hypot(needleAt(a)[0] - CX, needleAt(a)[1] - CY);
  return clamp01((DECK.rOuter - r) / (DECK.rOuter - DECK.rInner));
}

/** The arm parked off the record, to the right of its rim. */
export const ARM_REST = armAngleFor(0) + 0.2;

/** A press that barely moved and was let go quickly: a tap (play/pause), not a turn of the record. */
export function isTap(movedPx: number, heldMs: number): boolean {
  return movedPx < 6 && heldMs < 400;
}
