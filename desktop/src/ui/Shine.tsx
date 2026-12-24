import { useEffect, useRef } from "react";
import type { Player } from "../audio/player";
import { calm } from "./RoadView";

/**
 * Light on vinyl, seen from above: real grooves catch three lamps, so the shine fans out from the
 * middle and follows the pointer, and the groove under the needle glows with the bass. One WebGL
 * canvas is shared by every record on the page. Without WebGL the record stays as it was, flat.
 */
const VS = "#version 300 es\nin vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }";
const FS = `#version 300 es
precision highp float; out vec4 o;
uniform float uSize, uNeedle, uBass; uniform vec2 uLight;
const vec3 RED=vec3(.82,.06,.022), PAPER=vec3(.85,.78,.65);
void main(){
  vec2 q=(gl_FragCoord.xy*2.-uSize)/uSize; float r=length(q), px=2./uSize;
  float edge=1.-smoothstep(.994-px,.994,r); if(edge<=0.){ o=vec4(0.); return; }
  vec2 rad=q/max(r,.001); vec3 tang=vec3(-rad.y,rad.x,0.);
  float f=r*85., fade=clamp(.5/(px*85.),0.,1.);
  float grooved=smoothstep(.36,.37,r)*smoothstep(.985,.975,r);
  vec3 n=normalize(vec3(rad*cos(f*6.2832)*.55*fade*grooved,1.));
  float bands=.74+.26*sin(floor(r*17.)*2.4);
  vec3 p=vec3(q,0.), v=normalize(vec3(-.15,.5,2.4)-p), col=vec3(.0085,.007,.0055);
  vec3 L[3]; L[0]=vec3(uLight,1.); L[1]=vec3(-1.8,-1.3,.7); L[2]=vec3(1.7,-1.5,.8);
  vec3 K[3]; K[0]=PAPER*1.1; K[1]=RED*2.1; K[2]=PAPER*.45;
  for(int i=0;i<3;i++){
    vec3 l=normalize(L[i]-p), h=normalize(l+v); float t=dot(tang,h);
    col+=K[i]*(pow(max(0.,1.-t*t),190.)*.2*bands*grooved*(.35+.65*l.z)+pow(max(0.,dot(n,h)),40.)*.12*grooved+max(0.,dot(n,l))*.013);
  }
  col*=mix(1.,.62+.38*cos(f*6.2832),fade*grooved*.7);
  if(uNeedle>0.) col+=RED*exp(-pow((r-uNeedle)/.012,2.))*(.18+uBass*1.1);
  col+=PAPER*.05*exp(-pow((r-.986)/.004,2.));
  col=pow(col/(1.+col*.55),vec3(1./2.2));
  col+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)*.016;
  o=vec4(col*edge,edge);
}`;

type Draw = (size: number, light: [number, number], needle: number, bass: number) => HTMLCanvasElement;
let shared: Draw | null | undefined;
function vinyl(): Draw | null {
  if (shared !== undefined) return shared;
  shared = null;
  const cv = document.createElement("canvas");
  const gl = cv.getContext("webgl2", { antialias: false, powerPreference: "low-power" });
  if (!gl) return null;
  const prog = gl.createProgram()!;
  for (const [type, src] of [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]] as const) {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn("The record's light:", gl.getShaderInfoLog(s));
      return null;
    }
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  gl.useProgram(prog);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const p = gl.getAttribLocation(prog, "p");
  gl.enableVertexAttribArray(p);
  gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
  const at = Object.fromEntries(["uSize", "uLight", "uNeedle", "uBass"].map((k) => [k, gl.getUniformLocation(prog, k)]));
  shared = (size, light, needle, bass) => {
    if (cv.width !== size) cv.width = cv.height = size;
    gl.viewport(0, 0, size, size);
    gl.uniform1f(at.uSize, size);
    gl.uniform2f(at.uLight, ...light);
    gl.uniform1f(at.uNeedle, needle);
    gl.uniform1f(at.uBass, bass);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    return cv;
  };
  cv.addEventListener("webglcontextlost", () => void (shared = null));
  return shared;
}

/** The lit vinyl under a record's label and grooves. `needle`: where the arm is, 0 to 1 from the middle. */
export function Shine({ player, needle }: { player?: Player; needle?: () => number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const at = useRef(needle);
  at.current = needle;
  useEffect(() => {
    const cv = ref.current!;
    const host = cv.parentElement!;
    const g = cv.getContext("2d")!;
    const still = calm();
    const light = [0.7, 0.9];
    const aim = [0.7, 0.9];
    let raf = 0;
    let bass = 0;
    let was = "";
    const move = (e: PointerEvent) => {
      if (still) return;
      aim[0] = (e.clientX / innerWidth) * 2.6 - 1.1;
      aim[1] = 1.4 - (e.clientY / innerHeight) * 1.8;
    };
    const frame = () => {
      raf = requestAnimationFrame(frame);
      if (!cv.offsetWidth) return; // hidden: the road is up, and the record is its sun
      const draw = vinyl();
      host.classList.toggle("lit", !!draw);
      if (!draw) return;
      for (const i of [0, 1]) light[i] += (aim[i] - light[i]) * 0.08;
      const lv = player?.playing && !still ? player.levels(8) : null;
      bass = Math.max(bass * 0.86, lv ? Math.min(1, lv[0] * 0.7 + lv[1] * 0.5) : 0);
      const size = Math.min(1100, Math.round(cv.offsetWidth * Math.min(devicePixelRatio, 1.5)));
      const n = player?.timeline() ? (at.current?.() ?? 0) : 0;
      const now = [size, light[0].toFixed(3), light[1].toFixed(3), n.toFixed(3), bass.toFixed(2)].join();
      if (now === was) return; // nothing moved: nothing to draw
      was = now;
      if (cv.width !== size) cv.width = cv.height = size;
      g.clearRect(0, 0, size, size);
      g.drawImage(draw(size, light as [number, number], n, bass), 0, 0);
    };
    addEventListener("pointermove", move);
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      removeEventListener("pointermove", move);
    };
  }, [player]);
  return <canvas ref={ref} className="shine" aria-hidden="true" />;
}
