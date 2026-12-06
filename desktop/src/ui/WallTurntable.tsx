import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { Player } from "../audio/player";
import { ARM_REST, armAngleFor, DECK, isTap, progressAtAngle } from "../core/deck";
import { barFrac, BARS_PER_TURN, secondsAt, totalBars } from "./Turntable";

/**
 * A vertical turntable hung on the room's wall, in real 3D (three.js via React Three Fiber), with the
 * playing song's sleeve hanging beside it. It is the player's controls: tap the record to pause, turn
 * it to scrub, drag the tonearm to a place on the record, press the buttons, flip the Forever switch.
 * Units: the sleeve is 1 × 1; the wall is z = 0 (core/deck.ts has the arm's geometry).
 */

/** The canvas's footprint around the sleeve, in sleeve sizes: left of it, its width and height. */
export const FOOTPRINT = { left: 0.15, width: 3.0, height: 1.7 };
const VIEW_CENTRE_X = -FOOTPRINT.left + FOOTPRINT.width / 2;
const FOV = 26;
const RPM = 100 / 3; // 33⅓
const PLATE = { x: 1.82, y: 0, w: 1.12, h: 1.12, depth: 0.05, stand: 0.03 };
const Z_PLATTER = PLATE.stand + PLATE.depth + 0.02; // the platter's centre (0.024 thick)
const Z_RECORD = Z_PLATTER + 0.014; // the record's face, just above the platter
const Z_ARM = Z_RECORD + 0.03;
const LIFT = 0.035;

export interface DeckSong {
  key: string; // changes when the song changes
  title: string;
  colour: string;
  coverUrl: string | null;
}

export function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") ?? c.getContext("webgl"));
  } catch {
    return false;
  }
}

// ── textures drawn once ───────────────────────────────────────────────────

function canvasTexture(size: number, draw: (g: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  draw(c.getContext("2d")!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Black vinyl with fine grooves, a smooth lead-in and run-out, cut round. */
function vinylTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, (g, s) => {
    const c = s / 2;
    g.fillStyle = "#0c0c0d";
    g.beginPath();
    g.arc(c, c, c, 0, Math.PI * 2);
    g.fill();
    const rr = (r: number) => (r / 0.45) * c;
    for (let r = 0.175; r < 0.438; r += 0.0016) {
      const v = 14 + Math.round(Math.random() * 10) + (Math.abs(((r * 37) % 1) - 0.5) < 0.04 ? 10 : 0);
      g.strokeStyle = `rgb(${v},${v},${v + 1})`;
      g.lineWidth = 1;
      g.beginPath();
      g.arc(c, c, rr(r), 0, Math.PI * 2);
      g.stroke();
    }
    for (const r of [0.26, 0.33, 0.39]) {
      // gaps between tracks: smooth bands that catch the light
      g.strokeStyle = "#1d1d20";
      g.lineWidth = 3;
      g.beginPath();
      g.arc(c, c, rr(r), 0, Math.PI * 2);
      g.stroke();
    }
  });
}

/** The label when a song has no cover: its sleeve colour with its name. */
function drawnLabel(title: string, colour: string): THREE.CanvasTexture {
  return canvasTexture(512, (g, s) => {
    g.fillStyle = colour;
    g.fillRect(0, 0, s, s);
    g.fillStyle = "rgba(255,255,255,0.92)";
    g.font = `700 ${s * 0.085}px "Archivo Narrow", sans-serif`;
    g.textAlign = "center";
    const words = title.toUpperCase().split(/\s+/);
    const lines: string[] = [];
    for (const w of words) {
      const last = lines[lines.length - 1];
      if (last && g.measureText(`${last} ${w}`).width < s * 0.62) lines[lines.length - 1] = `${last} ${w}`;
      else lines.push(w);
    }
    lines.slice(0, 4).forEach((l, i, a) => g.fillText(l, s / 2, s / 2 + (i - (a.length - 1) / 2) * s * 0.1 + s * 0.03, s * 0.7));
  });
}

/** Pale oak with a fine grain, and the plate's printing: the switch's word and the buttons' marks. */
function plateTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, (g, s) => {
    g.fillStyle = "#d8c3a0";
    g.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) {
      const y = Math.random() * s;
      g.strokeStyle = `rgba(120,86,50,${0.04 + Math.random() * 0.07})`;
      g.lineWidth = 0.6 + Math.random() * 1.6;
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= s; x += 64) g.lineTo(x, y + Math.sin(x / 140 + i) * 4);
      g.stroke();
    }
  });
}

function printTexture(): THREE.CanvasTexture {
  return canvasTexture(1024, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.fillStyle = "rgba(40,30,20,0.72)";
    g.font = `600 ${s * 0.028}px "IBM Plex Mono", monospace`;
    g.textAlign = "center";
    // positions in plate fractions (0,0 top-left), matching BUTTONS and SWITCH below
    g.fillText("FOREVER", s * 0.135, s * 0.2);
    g.fillText("PREV", s * 0.64, s * 0.975);
    g.fillText("PLAY", s * 0.74, s * 0.975);
    g.fillText("NEXT", s * 0.84, s * 0.975);
    g.font = `700 ${s * 0.03}px "Archivo Narrow", sans-serif`;
    g.textAlign = "left";
    g.fillText("SAICS", s * 0.06, s * 0.955);
  });
}

function roundedPlate(): THREE.ExtrudeGeometry {
  const { w, h } = PLATE;
  const r = 0.05;
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2);
  s.lineTo(w / 2 - r, -h / 2);
  s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
  s.lineTo(w / 2, h / 2 - r);
  s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2);
  s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
  s.lineTo(-w / 2, -h / 2 + r);
  s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const geo = new THREE.ExtrudeGeometry(s, { depth: PLATE.depth, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 3, curveSegments: 8 });
  // map the front face's UVs to the plate (the default uses shape coordinates)
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + w / 2) / w, (uv.getY(i) + h / 2) / h);
  return geo;
}

/** The plate's buttons and switch, in plate fractions from the top-left (the printing matches). */
const BUTTONS = [
  { id: "prev", fx: 0.64 },
  { id: "play", fx: 0.74 },
  { id: "next", fx: 0.84 },
] as const;
const BUTTON_FY = 0.92;
const SWITCH = { fx: 0.135, fy: 0.12 };
const onPlate = (fx: number, fy: number): [number, number] => [PLATE.x - PLATE.w / 2 + fx * PLATE.w, PLATE.y + PLATE.h / 2 - fy * PLATE.h];

// ── the scene ─────────────────────────────────────────────────────────────

function useTexture(url: string | null): THREE.Texture | null {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    if (!url) return setTex(null);
    let live = true;
    new THREE.TextureLoader().load(url, (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = 8;
      if (live) setTex(t);
      else t.dispose();
    });
    return () => {
      live = false;
    };
  }, [url]);
  useEffect(() => () => tex?.dispose(), [tex]);
  return tex;
}

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const pointer = (on: boolean): void => void (document.body.style.cursor = on ? "pointer" : "");

interface SceneProps {
  player: Player;
  song: DeckSong;
  playing: boolean;
  forever: boolean;
  jump: number; // bumps on every Forever jump
}

/** Soft reflections of a lit room, so the vinyl's sheen and the metal read as real. */
function Reflections() {
  const { gl, scene } = useThree();
  useEffect(() => {
    const pmrem = new THREE.PMREMGenerator(gl);
    const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.55;
    return () => {
      scene.environment = null;
      env.dispose();
      pmrem.dispose();
    };
  }, [gl, scene]);
  return null;
}

function Scene({ player, song, playing, forever, jump }: SceneProps) {
  const vinyl = useMemo(vinylTexture, []);
  const wood = useMemo(plateTexture, []);
  const print = useMemo(printTexture, []);
  const plateGeo = useMemo(roundedPlate, []);
  const cover = useTexture(song.coverUrl);
  const drawn = useMemo(() => drawnLabel(song.title, song.colour), [song.title, song.colour]);
  const labelMap = cover ?? drawn;
  useEffect(() => () => drawn.dispose(), [drawn]);

  const disc = useRef<THREE.Group>(null);
  const arm = useRef<THREE.Group>(null);
  const glint = useRef<THREE.MeshBasicMaterial>(null);
  const lever = useRef<THREE.Group>(null);
  const st = useRef({
    spin: 0,
    armAngle: ARM_REST,
    lift: LIFT,
    kick: 0,
    glint: 0,
    swap: 1, // 0..1: the new record dropping onto the platter
    songKey: song.key,
    drag: null as null | { kind: "record" | "arm"; id: number; x: number; y: number; t: number; moved: boolean; a0: number; b0: number; turned: number; armTo: number },
  }).current;

  useEffect(() => {
    if (!jump || still()) return;
    st.kick = 0.07;
    st.glint = 1;
  }, [jump, st]);

  const plane = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 0, 1), -Z_RECORD), []);
  const hit = useMemo(() => new THREE.Vector3(), []);
  /** Where the pointer's ray meets the record's face, in wall units. */
  const onFace = (e: ThreeEvent<PointerEvent>): [number, number] | null => (e.ray.intersectPlane(plane, hit) ? [hit.x, hit.y] : null);
  const angleOnRecord = (p: [number, number]) => Math.atan2(p[1] - DECK.centre[1], p[0] - DECK.centre[0]);
  const angleFromPivot = (p: [number, number]) => Math.atan2(p[1] - DECK.pivot[1], p[0] - DECK.pivot[0]);

  const down = (kind: "record" | "arm") => (e: ThreeEvent<PointerEvent>) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    const tl = player.timeline();
    const p = onFace(e);
    st.drag = {
      kind, id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moved: false,
      a0: p ? angleOnRecord(p) : 0, b0: tl ? barFrac(tl.barT, player.position()) : 0, turned: 0, armTo: st.armAngle,
    };
  };
  const move = (e: ThreeEvent<PointerEvent>) => {
    const d = st.drag;
    if (!d || d.id !== e.pointerId) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) >= 6) {
      d.moved = true;
      if (d.kind === "record") player.hold(true); // a hand on the record stops it
    }
    if (!d.moved) return;
    const p = onFace(e);
    if (!p) return;
    if (d.kind === "record") {
      const a = angleOnRecord(p);
      let step = a - d.a0;
      if (step > Math.PI) step -= 2 * Math.PI;
      if (step < -Math.PI) step += 2 * Math.PI;
      d.a0 = a;
      d.turned -= step; // clockwise (negative angle) moves the song on
      st.spin += step;
    } else d.armTo = angleFromPivot(p);
  };
  const up = (e: ThreeEvent<PointerEvent>) => {
    const d = st.drag;
    if (!d || d.id !== e.pointerId) return;
    st.drag = null;
    (e.target as Element).releasePointerCapture(e.pointerId);
    const tl = player.timeline();
    if (!d.moved) {
      if (isTap(0, performance.now() - d.t)) void player.togglePlay();
      return;
    }
    if (!tl) return player.hold(false);
    if (d.kind === "record") {
      const total = totalBars(tl.barT, tl.duration);
      const to = Math.max(0, Math.min(total - 0.5, d.b0 + (d.turned / (2 * Math.PI)) * BARS_PER_TURN));
      player.seek(secondsAt(tl.barT, to));
      player.hold(false);
    } else player.seek(progressAtAngle(d.armTo) * tl.duration);
  };

  useFrame((_, dtRaw) => {
    const dt = Math.min(0.05, dtRaw);
    const calm = still();
    // a new song: the record drops onto the platter
    if (st.songKey !== song.key) {
      st.songKey = song.key;
      st.swap = calm ? 1 : 0;
    }
    st.swap = Math.min(1, st.swap + dt / 0.55);
    const dur = player.duration();
    const progress = dur > 0 ? player.position() / dur : 0;
    const onRecord = playing && st.swap >= 1;
    const dragArm = st.drag?.kind === "arm" && st.drag.moved;
    const target = dragArm ? st.drag!.armTo : dur > 0 && song.key ? armAngleFor(progress) : ARM_REST;
    st.armAngle += (target - st.armAngle) * (calm ? 1 : 1 - Math.exp(-dt * (dragArm ? 18 : 6)));
    st.lift += ((onRecord && !dragArm ? 0 : LIFT) - st.lift) * (calm ? 1 : 1 - Math.exp(-dt * 8));
    st.kick *= Math.exp(-dt * 10);
    st.glint = Math.max(0, st.glint - dt / 0.3);
    if (playing && !st.drag && !calm) st.spin -= dt * ((RPM / 60) * Math.PI * 2);

    if (disc.current) {
      disc.current.rotation.z = st.spin;
      const drop = 1 - st.swap;
      disc.current.position.z = drop * drop * 0.35;
      disc.current.scale.setScalar(1 - drop * 0.06);
    }
    if (arm.current) {
      arm.current.rotation.z = st.armAngle + st.kick;
      arm.current.position.z = Z_ARM + st.lift;
    }
    if (glint.current) glint.current.opacity = st.glint * 0.85;
    if (lever.current) lever.current.rotation.x += ((forever ? -0.5 : 0.5) - lever.current.rotation.x) * (calm ? 1 : 1 - Math.exp(-dt * 14));
  });

  useEffect(() => () => pointer(false), []);
  const [cx, cy] = DECK.centre;
  const [px, py] = DECK.pivot;
  const press = (id: (typeof BUTTONS)[number]["id"]) => () => (id === "prev" ? player.previous() : id === "next" ? player.next(false) : void player.togglePlay());

  return (
    <>
      <Reflections />
      <hemisphereLight args={["#fffaf0", "#b9b0a2", 0.8]} />
      <directionalLight position={[-2.2, 2.6, 3.2]} intensity={2.4} castShadow
        shadow-mapSize={[2048, 2048]} shadow-camera-left={-1.5} shadow-camera-right={3.5} shadow-camera-top={1.6} shadow-camera-bottom={-1.6} shadow-bias={-0.0004} shadow-radius={6} />
      <directionalLight position={[3, 0.5, 2]} intensity={0.5} />

      {/* the wall: only the shadows show, over the room picture */}
      <mesh receiveShadow position={[VIEW_CENTRE_X, 0, 0]}>
        <planeGeometry args={[8, 5]} />
        <shadowMaterial opacity={0.28} />
      </mesh>

      {/* the song's sleeve, hung beside the player */}
      <mesh castShadow position={[0.5, 0, 0.012]} rotation={[0, 0, -0.012]}>
        <boxGeometry args={[1, 1, 0.012]} />
        <meshStandardMaterial attach="material-0" color="#e8e3da" />
        <meshStandardMaterial attach="material-1" color="#e8e3da" />
        <meshStandardMaterial attach="material-2" color="#e8e3da" />
        <meshStandardMaterial attach="material-3" color="#e8e3da" />
        <meshStandardMaterial attach="material-4" map={labelMap} roughness={0.55} />
        <meshStandardMaterial attach="material-5" color="#d8d2c8" />
      </mesh>

      {/* the plate */}
      <mesh geometry={plateGeo} castShadow receiveShadow position={[PLATE.x, PLATE.y, PLATE.stand]}>
        <meshStandardMaterial map={wood} roughness={0.62} />
      </mesh>
      <mesh position={[PLATE.x, PLATE.y, PLATE.stand + PLATE.depth + 0.0085]}>
        <planeGeometry args={[PLATE.w, PLATE.h]} />
        <meshBasicMaterial map={print} transparent toneMapped={false} />
      </mesh>

      {/* the platter and the record */}
      <mesh castShadow receiveShadow position={[cx, cy, Z_PLATTER]} rotation={[Math.PI / 2, 0, 0]}>
        <cylinderGeometry args={[0.465, 0.465, 0.024, 96]} />
        <meshStandardMaterial color="#2a2a2c" metalness={0.6} roughness={0.35} />
      </mesh>
      <group ref={disc} position={[cx, cy, 0]}>
        <mesh castShadow receiveShadow position={[0, 0, Z_RECORD]}
          onPointerDown={down("record")} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          onPointerOver={() => pointer(true)} onPointerOut={() => pointer(false)}>
          <circleGeometry args={[0.45, 128]} />
          <meshPhysicalMaterial map={vinyl} roughness={0.42} metalness={0} clearcoat={0.35} clearcoatRoughness={0.3} envMapIntensity={0.18} />
        </mesh>
        <mesh position={[0, 0, Z_RECORD + 0.0008]}>
          <circleGeometry args={[0.15, 96]} />
          <meshStandardMaterial map={labelMap} roughness={0.7} />
        </mesh>
        <mesh position={[0, 0, Z_RECORD + 0.0012]}>
          <ringGeometry args={[0.43, 0.45, 128]} />
          <meshBasicMaterial ref={glint} color="#6FD3FF" transparent opacity={0} toneMapped={false} />
        </mesh>
      </group>
      <mesh position={[cx, cy, Z_RECORD + 0.012]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.012, 0.012, 0.03, 16]} />
        <meshStandardMaterial color="#c9ccd0" metalness={0.9} roughness={0.2} />
      </mesh>

      {/* the tonearm: base, arm, headshell, counterweight */}
      <mesh position={[px, py, PLATE.stand + PLATE.depth + 0.02]} rotation={[Math.PI / 2, 0, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.07, 0.04, 48]} />
        <meshStandardMaterial color="#8a8e94" metalness={0.85} roughness={0.3} />
      </mesh>
      <group ref={arm} position={[px, py, Z_ARM]}>
        <mesh position={[DECK.armLen / 2 - 0.04, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.009, 0.009, DECK.armLen - 0.02, 16]} />
          <meshStandardMaterial color="#d6d9dd" metalness={0.95} roughness={0.18} />
        </mesh>
        <mesh position={[DECK.armLen - 0.005, 0, -0.008]} castShadow>
          <boxGeometry args={[0.07, 0.036, 0.016]} />
          <meshStandardMaterial color="#3a3c40" metalness={0.5} roughness={0.4} />
        </mesh>
        <mesh position={[-0.1, 0, 0]} rotation={[0, 0, Math.PI / 2]} castShadow>
          <cylinderGeometry args={[0.03, 0.03, 0.06, 32]} />
          <meshStandardMaterial color="#9a9ea4" metalness={0.9} roughness={0.25} />
        </mesh>
        {/* a wide, unseen grip so the thin arm is easy to take hold of */}
        <mesh position={[DECK.armLen / 2, 0, 0]}
          onPointerDown={down("arm")} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          onPointerOver={() => pointer(true)} onPointerOut={() => pointer(false)}>
          <boxGeometry args={[DECK.armLen + 0.1, 0.13, 0.06]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} />
        </mesh>
      </group>

      {/* the buttons */}
      {BUTTONS.map((b) => {
        const [x, y] = onPlate(b.fx, BUTTON_FY);
        const on = b.id === "play" && playing;
        return (
          <mesh key={b.id} position={[x, y, PLATE.stand + PLATE.depth + 0.018]} rotation={[Math.PI / 2, 0, 0]} castShadow
            onClick={(e) => (e.stopPropagation(), press(b.id)())} onPointerOver={() => pointer(true)} onPointerOut={() => pointer(false)}>
            <cylinderGeometry args={[0.032, 0.034, 0.022, 40]} />
            <meshStandardMaterial color={on ? "#E8452A" : "#c9ccd0"} metalness={on ? 0.2 : 0.9} roughness={0.3} />
          </mesh>
        );
      })}

      {/* the Forever switch */}
      {(() => {
        const [x, y] = onPlate(SWITCH.fx, SWITCH.fy);
        return (
          <group position={[x, y, PLATE.stand + PLATE.depth + 0.01]} onClick={(e) => (e.stopPropagation(), player.toggleForever())}
            onPointerOver={() => pointer(true)} onPointerOut={() => pointer(false)}>
            <mesh castShadow>
              <boxGeometry args={[0.07, 0.12, 0.02]} />
              <meshStandardMaterial color="#3a3c40" metalness={0.5} roughness={0.4} />
            </mesh>
            <group ref={lever} position={[0, 0, 0.01]}>
              <mesh position={[0, 0, 0.035]} castShadow>
                <cylinderGeometry args={[0.009, 0.012, 0.07, 16]} />
                <meshStandardMaterial color={forever ? "#E8452A" : "#d6d9dd"} metalness={0.8} roughness={0.25} />
              </mesh>
            </group>
          </group>
        );
      })()}
    </>
  );
}

/** The canvas over the room, placed by the caller around the sleeve's box (FOOTPRINT). */
export function WallTurntable({ style, ...scene }: SceneProps & { style: CSSProperties }) {
  const h = FOOTPRINT.height;
  const d = h / 2 / Math.tan(((FOV / 2) * Math.PI) / 180);
  return (
    <div className="wall-deck" style={style} role="group" aria-label="The turntable: tap the record to pause, turn it to move through the song, drag the arm to jump">
      <Canvas shadows="soft" dpr={[1, 2]} gl={{ alpha: true, antialias: true }}
        camera={{ fov: FOV, position: [VIEW_CENTRE_X - 0.35, 0.12, d], near: 0.1, far: 20 }}
        onCreated={({ camera }) => camera.lookAt(VIEW_CENTRE_X, 0, 0)}>
        <Scene {...scene} />
      </Canvas>
    </div>
  );
}
