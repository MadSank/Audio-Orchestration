// Black liquid metal. The bass raises spikes, a finger is a magnet, and a jump throws them to the other side.
import { open, FULL, touch } from "./gl.js";
import { mix, smooth, clamp } from "./ride/ui.js";
const N = 110;
const BACK = `varying vec2 p; uniform float uTime,uBass; uniform vec2 uAt; uniform float uSize; uniform vec3 uAcc; float h(vec2 n){return fract(sin(dot(n,vec2(127.1,311.7)))*43758.5453);}
void main(){ vec3 c=vec3(.010,.011,.013); float d=length((p-uAt)*vec2(.8,.62)); c+=vec3(.050,.054,.062)*exp(-d*d*1.1); c+=uAcc*.035*exp(-pow(length((p-uAt-vec2(.55,-.35))*vec2(.9,.8)),2.)*1.8)*(1.+uBass); c=pow(1.-exp(-c*1.7),vec3(.82)); gl_FragColor=vec4(c+(h(p*713.+fract(uTime))-.5)*.012,1.); }`;
const VERT = `attribute vec2 a; uniform vec3 uDir[${N}]; uniform float uAmp[${N}]; uniform float uTime,uSize,uWob,uTurn; uniform vec2 uAt; uniform vec3 uMag; uniform float uPull; varying vec3 n,q; varying float tip;
float lift(vec3 d){ float h=0.; for(int i=0;i<${N};i++){ float c=1.-dot(d,uDir[i]); if(c<.09) h+=uAmp[i]*(exp(-sqrt(c)*9.5)-exp(-2.85)); } return h; }
vec3 skin(vec3 d){ float w=(sin(d.x*3.+uTime*.9)+sin(d.y*3.6-uTime*.7)+sin(d.z*3.2+uTime*.8))*.018*uWob; float m=max(0.,dot(d,uMag)); return d*(1.+w+lift(d)+uPull*.16*m*m*m); }
void main(){ float th=a.x*6.28318,ph=a.y*3.14159; vec3 d=vec3(sin(ph)*cos(th),cos(ph),sin(ph)*sin(th)); vec3 up=abs(d.y)>.9?vec3(1.,0.,0.):vec3(0.,1.,0.); vec3 t=normalize(cross(up,d)),b=cross(d,t); float e=.012; q=skin(d); tip=length(q)-1.; n=normalize(cross(skin(normalize(d+t*e))-q,skin(normalize(d+b*e))-q)); if(dot(n,d)<0.) n=-n;
  float z=3.6-q.z*uSize; vec2 s=uAt+q.xy*uSize*3.6/z; gl_Position=vec4(s.x,s.y/2.1641,-q.z*.4,1.); }`;
const FRAG = `varying vec3 n,q; varying float tip; uniform vec3 uAcc,uAcc2; uniform float uBass,uFlash;
float box(vec2 a,vec2 c,vec2 s,float e){ vec2 d=abs(a-c)-s; return smoothstep(e,-e,max(d.x,d.y)); }
vec3 room(vec3 r){ vec2 a=vec2(atan(r.x,r.z),asin(clamp(r.y,-1.,1.))); vec3 c=vec3(.004,.0045,.006)+vec3(.018,.020,.025)*smoothstep(-.1,1.,r.y); c+=vec3(1.,.985,.95)*3.4*box(a,vec2(-.85,.85),vec2(.5,.17),.05); c+=vec3(.72,.82,1.)*2.2*box(a,vec2(1.75,.15),vec2(.09,.95),.05); c+=vec3(.8,.86,1.)*1.5*box(a,vec2(-2.1,.0),vec2(.07,.9),.05); c+=uAcc*1.9*box(a,vec2(1.0,-.75),vec2(.75,.13),.22); c+=uAcc2*.5*box(a,vec2(-1.1,-.95),vec2(.6,.1),.25); return c; }
void main(){ vec3 N=normalize(n),V=normalize(vec3(0.,0.,3.6)-q); float nv=max(0.,dot(N,V)); float F=.34+.66*pow(1.-nv,4.); vec3 c=room(reflect(-V,N))*F*1.55; c+=mix(uAcc,uAcc2,smoothstep(.1,.6,nv))*pow(1.-nv,3.5)*.07; c+=mix(uAcc,vec3(1.),.4)*smoothstep(.22,.6,tip)*(.006+uBass*.03); c*=.55+.45*smoothstep(-.06,.12,tip); c+=vec3(1.)*uFlash*F*.6; c=pow(1.-exp(-c*1.6),vec3(.84)); gl_FragColor=vec4(c,1.); }`;
const LOOKS = [[[0.45, 0.55, 1.0], [0.75, 0.35, 0.95]], [[1.0, 0.62, 0.25], [0.95, 0.35, 0.3]]];
const DIRS = Array.from({ length: N }, (_, i) => { const y = 1 - ((i + 0.5) / N) * 2, r = Math.sqrt(1 - y * y), a = i * 2.399963; return [Math.cos(a) * r, y, Math.sin(a) * r]; });

export function magnet(el, cv, stations, names, pick) {
  const s = open(cv, 1.5), t = touch(el); stations.innerHTML = '<div class="list"></div>'; names.forEach((n, i) => { const b = document.createElement("button"); b.textContent = n; b.onclick = () => pick(i); stations.firstChild.append(b); }); if (!s) return { frame() {} };
  const { gl } = s, back = s.prog(FULL, BACK), metal = s.prog(VERT, FRAG), ball = s.grid(240, 150), amp = new Float32Array(N), vel = new Float32Array(N); let view = 0, side = 0, look = 0, mag = [0.5, 0.6, 0.6], turn = 0, flash = 0, sign = 1, pull = 0;
  return { ink: "#FFFFFF", frame(st, v) {
    const { dt } = st, k = (r) => 1 - Math.exp(-dt * r); view = mix(view, v === "ride" ? 1 : 0, k(4)); side = mix(side, v === "stations" ? 1 : 0, k(4)); look = mix(look, st.i, k(2.5)); turn += dt * (st.playing ? 0.22 : 0.05); if (st.arc?.t < 0.03 && flash < 0.5) { flash = 1; sign = -sign; } flash = Math.max(0, flash - dt * 2.2);
    const near = st.arc ? 0 : smooth(2.2, 0, st.left), size = mix(0.42, 0.56, view), at = [side * 1.12, mix(0.84, 0.0, view) - side * 0.5];
    const to = t.on ? [(t.x - at[0]) * 1.1, (t.y - at[1]) * 1.1, 0.7] : [sign * 0.85, 0.35 + Math.sin(st.now * 0.5) * 0.3, 0.5], l = Math.hypot(...to); mag = mag.map((m, i) => mix(m, to[i] / l, k(st.arc ? 9 : 4))); const ml = Math.hypot(...mag), M = mag.map((m) => m / ml); pull = mix(pull, (t.on ? 0.7 : 0.15) + near * 0.9, k(5));
    const c = Math.cos(turn), z = Math.sin(turn), dirs = DIRS.map(([x, y, w]) => [x * c + w * z, y, w * c - x * z]);
    for (let i = 0; i < N; i++) { const d = dirs[i], face = Math.max(0, d[0] * M[0] + d[1] * M[1] + d[2] * M[2]), band = st.lv[i % 6], loud = st.playing ? 0.1 + st.beat * 0.5 + band * 0.62 : 0.02; let want = loud * (0.36 + face ** 2 * 0.85) + (t.on ? face ** 5 * 0.55 : 0) + near * face ** 3 * 0.75; if (st.arc) want += Math.max(0, Math.sin((st.arc.t * 5 - (1 + d[0] * sign) * 1.2))) * 0.6 * Math.exp(-st.arc.t * 2.5); if (st.calm) want = 0.25 * face; vel[i] += ((want - amp[i]) * 260 - vel[i] * 19) * dt; amp[i] = clamp(amp[i] + vel[i] * dt, 0, 1.15); }
    const mixed = (j) => LOOKS[0][j].map((q, i) => mix(q, LOOKS[1][j][i], look)), dim = 1 - side * 0.35;
    gl.viewport(0, 0, cv.width, cv.height); gl.clear(gl.DEPTH_BUFFER_BIT); gl.disable(gl.DEPTH_TEST); back.use({ uTime: st.now % 100, uBass: st.beat, uAt: at, uSize: size, uAcc: mixed(0) }); back.draw(s.full); gl.enable(gl.DEPTH_TEST);
    metal.use({ uTime: st.calm ? 0 : st.now % 1000, uSize: size, uWob: 1, uAt: at, uMag: M, uPull: pull, uAcc: mixed(0).map((q) => q * dim), uAcc2: mixed(1).map((q) => q * dim), uBass: st.beat, uFlash: flash * 0.5 }); metal.arrays({ uDir: dirs.flat(), uAmp: amp }); metal.draw(ball);
  } };
}
