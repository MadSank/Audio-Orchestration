import type { CSSProperties, KeyboardEvent, PointerEvent, RefObject } from "react";
import { Record } from "./Record";
import type { TurntableRefs } from "./Turntable";

/**
 * The record half out of its sleeve on the wall, with a slim silver tonearm resting on it.
 * The tonearm pivots above the record's right edge; at 0° the needle is on the outer groove and at
 * 22° by the label (core/room.ts armAngle). All in the record's own units: 600 across.
 */
export const PIVOT = { x: 640, y: 20 };
const ARM_LEN = 420;
const ARM_BASE_DEG = 102.6; // the needle on the outer groove (r ≈ 280) at armAngle 0

export interface WallRecordProps {
  title: string;
  label: string;
  playing: boolean;
  /** The live record: turned by the song and by hand. Absent for one leaving the wall. */
  turntable?: {
    refs: TurntableRefs;
    box: RefObject<HTMLDivElement | null>;
    handlers: {
      onPointerDown: (e: PointerEvent<HTMLDivElement>) => void;
      onPointerMove: (e: PointerEvent<HTMLDivElement>) => void;
      onPointerUp: (e: PointerEvent<HTMLDivElement>) => void;
      onPointerCancel: (e: PointerEvent<HTMLDivElement>) => void;
      onKeyDown: (e: KeyboardEvent<HTMLDivElement>) => void;
    };
  };
  style?: CSSProperties;
}

export function WallRecord({ title, label, playing, turntable, style }: WallRecordProps) {
  return turntable ? (
    <div className="wall-record" ref={turntable.box} style={style} role="slider" tabIndex={0}
      aria-label="Place in the song: turn the record" aria-valuemin={0} {...turntable.handlers}>
      <Record title={title} playing={playing} turntable={turntable.refs} label={label} />
    </div>
  ) : (
    <div className="wall-record" style={style} aria-hidden="true">
      <Record title={title} playing={false} label={label} />
    </div>
  );
}

/** The tonearm, drawn over the record (same box, overflowing up and to the right). */
export function Tonearm({ angle, tick, flash, style }: { angle: number; tick: number; flash: number; style: CSSProperties }) {
  return (
    <svg className="tonearm" viewBox="0 0 600 600" style={style} aria-hidden="true">
      {flash ? <circle key={flash} className="jump-ring" cx="300" cy="300" r="292" fill="none" stroke="var(--cyan)" strokeWidth="10" /> : null}
      <g className="tonearm-swing" style={{ transform: `rotate(${ARM_BASE_DEG + angle}deg)`, transformOrigin: `${PIVOT.x}px ${PIVOT.y}px` }}>
        <g key={tick} className={tick ? "tonearm-tick" : undefined} style={{ transformOrigin: `${PIVOT.x}px ${PIVOT.y}px` }}>
          <line x1={PIVOT.x} y1={PIVOT.y} x2={PIVOT.x + ARM_LEN - 34} y2={PIVOT.y} stroke="var(--steel)" strokeWidth="7" strokeLinecap="round" />
          <line x1={PIVOT.x} y1={PIVOT.y} x2={PIVOT.x + ARM_LEN - 34} y2={PIVOT.y} stroke="var(--steel-hi)" strokeWidth="2" strokeLinecap="round" transform="translate(0 -2)" />
          <rect x={PIVOT.x + ARM_LEN - 40} y={PIVOT.y - 13} width="48" height="26" rx="5" fill="var(--steel-dark)" />
          <rect x={PIVOT.x - 70} y={PIVOT.y - 10} width="52" height="20" rx="4" fill="var(--steel-dark)" />
        </g>
      </g>
      <circle cx={PIVOT.x} cy={PIVOT.y} r="34" fill="var(--steel-dark)" />
      <circle cx={PIVOT.x} cy={PIVOT.y} r="20" fill="var(--steel)" />
    </svg>
  );
}
