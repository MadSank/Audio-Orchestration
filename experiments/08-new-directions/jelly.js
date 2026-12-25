// A soft character that listens. Before a jump its next self buds out; at the jump it flows across.
import { clamp, mix, smooth } from "./ride/ui.js";
const VERT = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";
const FRAG = `precision highp float;
uniform vec2 uRes; uniform vec4 uA,uB; uniform float uTime,uBass,uMid,uMany,uFlat; uniform vec3 uInk,uGlow,uFloor; uniform vec4 uP[6]; uniform vec3 uC[6];
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float one(vec2 p,vec4 c){ if(c.z<.004) return 9.; vec2 q=p-c.xy; q.y*=1.+c.w; q.x*=1.-c.w*.6; float a=atan(q.y,q.x);
  float w=sin(a*3.+uTime*1.3)*.022+sin(a*5.-uTime*1.9)*.012+sin(a*2.+uTime*.7)*.02+sin(a*7.+uTime*4.)*uMid*.028; return length(q)-c.z*(1.+w+uBass*.075); }
vec4 dome(vec2 p,vec4 c){ if(c.z<.004) return vec4(0.,0.,1.,0.); vec2 q=(p-c.xy)/c.z; q.y*=1.+c.w; q/=1.07; float m=min(dot(q,q),.995); return vec4(q*sqrt(m/max(dot(q,q),1e-5)),sqrt(1.-m),1.); }
float f(vec2 p){ return smin(one(p,uA),one(p,uB),.2); }
void main(){
  vec2 p=(gl_FragCoord.xy*2.-uRes)/uRes.x; vec3 bg=uFloor; float d; vec3 ink=uInk,glow=uGlow; vec2 n; float R=max(uA.z,uB.z); float e=.008;
  if(uMany>.5){ d=9.; vec4 best=uP[0]; for(int i=0;i<6;i++){ float k=one(p,uP[i]); if(k<d){d=k;best=uP[i];ink=uC[i];} } glow=mix(ink,vec3(1.),.55); R=best.z; n=vec2(one(p+vec2(e,0.),best)-one(p-vec2(e,0.),best),one(p+vec2(0.,e),best)-one(p-vec2(0.,e),best)); }
  else { d=f(p); n=vec2(f(p+vec2(e,0.))-f(p-vec2(e,0.)),f(p+vec2(0.,e))-f(p-vec2(0.,e))); }
  n=normalize(n+1e-5); vec4 best4=uP[0]; if(uMany>.5){ float dd=9.; for(int i=0;i<6;i++){ float k=one(p,uP[i]); if(k<dd){dd=k;best4=uP[i];} } } float px=2.2/uRes.x;
  vec4 g=uMany>.5?vec4(0.,-9.,0.,0.):(uB.z>uA.z?uB:uA); vec2 s=(p-vec2(g.x,g.y-g.z*1.06))*vec2(1.,5.5); bg=mix(bg,ink*.75+bg*.25,.42*smoothstep(1.05,.15,length(s)/max(g.z,.01))*(1.-uFlat));
  vec3 N; if(uMany>.5) N=dome(p,best4).xyz; else if(uB.z<.004) N=dome(p,uA).xyz; else if(uA.z<.004) N=dome(p,uB).xyz; else { float w=smoothstep(-.3,.3,one(p,uA)-one(p,uB)); N=mix(dome(p,uA).xyz,dome(p,uB).xyz,w); }
  float edge=1.-smoothstep(0.,R*.22,-d); N=normalize(mix(N,vec3(n,.12),edge*edge)); float z=N.z;
  vec3 l=normalize(vec3(-.45,.75,.6)); float lit=dot(N,l)*.5+.5; vec3 c=mix(ink*.72,ink*1.12,lit);
  c=mix(c,glow,smoothstep(.15,1.,dot(N,normalize(vec3(.35,-.8,.35))))*.85);        // light that came through it
  c=mix(c,glow,.35*pow(1.-z,2.));                                                      // thin at the rim
  c+=smoothstep(.955,.985,dot(N,l))*.75; c+=.22*smoothstep(.9,.97,dot(N,normalize(vec3(.5,.62,.6))));
  gl_FragColor=vec4(mix(c,bg,smoothstep(-px,px,d)),1.);
}`;
const hex = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255));
const LOOKS = [["#2456FF", "#7FE3FF", "#FFC4DB"], ["#FF6A13", "#FFE27A", "#BFE3FF"]].map((l) => l.map(hex));
const PALS = ["#2456FF", "#00A3B4", "#4B2FA8", "#FF3F7F", "#FF7A12", "#0B9A6B"].map(hex);
const SPOTS = PALS.map((_, i) => [i % 2 ? 0.45 : -0.45, 1.02 - Math.floor(i / 2) * 1.06]);

export function jelly(el, cv, stations, names, pick) {
  const gl = cv.getContext("webgl", { antialias: false, preserveDrawingBuffer: true }); cv.width = 585; cv.height = 1266;
  const over = document.createElement("canvas"); over.width = 780; over.height = 1688; over.style.pointerEvents = "none"; cv.after(over); const g = over.getContext("2d");
  stations.innerHTML = '<div class="pals"></div>'; SPOTS.forEach(([x, y], i) => { const b = document.createElement("button"); b.textContent = names[i]; b.style.cssText = `left:${195 + x * 195 - 85}px;top:${422 - y * 195 - 80}px`; b.onclick = () => pick(i); stations.firstChild.append(b); });
  let u = null;
  if (gl) {
    const pr = gl.createProgram(); for (const [k, s] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) { const sh = gl.createShader(k); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(sh)); gl.attachShader(pr, sh); }
    gl.linkProgram(pr); gl.useProgram(pr); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, "a"); const at = gl.getAttribLocation(pr, "a"); gl.enableVertexAttribArray(at); gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
    u = (n) => gl.getUniformLocation(pr, n); const memo = {}; const raw = u; u = (n) => (memo[n] ??= raw(n));
  }
  let look = 0, big = 0, sleep = 1, eye = [0, 0], ptr = null, poke = 0, vy = 0, sq = 0;
  el.addEventListener("pointermove", (e) => { const b = el.getBoundingClientRect(); ptr = [((e.clientX - b.left) / b.width) * 2 - 1, (0.5 - (e.clientY - b.top) / b.height) * 2 * (844 / 390)]; }); el.addEventListener("pointerleave", () => (ptr = null)); el.addEventListener("pointerdown", () => (poke = 1));
  const face = (x, y, r, shut, wide) => { // two eyes and a small mouth
    const X = 195 + x * 195, Y = 422 - y * 195, R = r * 195; g.lineCap = "round"; g.strokeStyle = g.fillStyle = "#14205E";
    for (const s of [-1, 1]) { const ex = X + s * R * 0.27 + eye[0] * R * 0.14, ey = Y - R * 0.08 - eye[1] * R * 0.12;
      if (shut > 0.7) { g.lineWidth = R * 0.05; g.beginPath(); g.arc(ex, ey - R * 0.02, R * 0.1, 0.25, Math.PI - 0.25); g.stroke(); continue; }
      g.fillStyle = "#FFFFFF"; g.beginPath(); g.ellipse(ex, ey, R * 0.135, R * 0.17 * (1 - shut), 0, 0, 7); g.fill(); g.fillStyle = "#14205E"; g.beginPath(); g.ellipse(ex + eye[0] * R * 0.06, ey - eye[1] * R * 0.06, R * 0.078, R * 0.105 * (1 - shut), 0, 0, 7); g.fill(); g.fillStyle = "#FFFFFF"; g.beginPath(); g.arc(ex + eye[0] * R * 0.06 - R * 0.025, ey - eye[1] * R * 0.06 - R * 0.04, R * 0.024 * (1 - shut), 0, 7); g.fill(); }
    const mx = X + eye[0] * R * 0.17, my = Y + R * 0.2 - eye[1] * R * 0.12; g.fillStyle = "#14205E"; if (wide > 0.16 && shut < 0.5) { g.beginPath(); g.ellipse(mx, my, R * (0.05 + wide * 0.04), R * wide * 0.16, 0, 0, 7); g.fill(); } else { g.lineWidth = R * 0.04; g.beginPath(); g.arc(mx, my - R * 0.05, R * 0.075, 0.4, Math.PI - 0.4); g.stroke(); }
  };
  return { frame(st, v) {
    const { dt } = st, k = (r) => 1 - Math.exp(-dt * r); look = mix(look, st.i, k(5)); big = mix(big, v === "ride" ? 1 : 0, k(7)); sleep = mix(sleep, st.playing ? 0 : 1, k(8)); poke = Math.max(0, poke - dt * 3);
    vy += (-sq * 160 - vy * 9) * dt + poke * dt * 6 - (st.beat > 0.75 ? dt * 2 : 0); sq = clamp(sq + vy * dt, -0.2, 0.25); if (st.calm) sq = 0;
    const R = mix(0.62, 0.86, big), y = mix(0.12, -0.12, big), bud = st.arc ? 0 : smooth(1.6, 0, st.left), T = st.arc ? (st.calm ? 1 : smooth(0, 0.75, st.arc.t)) : 0;
    let A = [mix(-bud * 0.12, -0.9, T), y, R * (1 - T) * (1 - bud * 0.08), sq], B = [mix(0.35 + bud * 0.33, 0, st.arc ? T : 0), y + 0.3 * (st.arc ? 1 - T : bud), st.arc ? mix(0.27, R, T) : 0.27 * bud, -sq]; if (st.arc) B[0] = mix(0.68, 0, T);
    const to = st.left < 1.6 && !st.arc ? [1, 0.5] : ptr ? [clamp(ptr[0], -1, 1), clamp((ptr[1] - y) * 0.7, -1, 1)] : [Math.sin(st.now * 0.6) * 0.35, Math.sin(st.now * 0.43) * 0.2]; eye = [mix(eye[0], to[0], k(9)), mix(eye[1], to[1], k(9))];
    const blink = Math.max(sleep, st.now % 4.3 < 0.13 ? 0.9 : 0), three = (i) => LOOKS[0][i].map((a, j) => mix(a, LOOKS[1][i][j], look)), many = v === "stations";
    el.style.background = `rgb(${three(2).map((c) => Math.round(c * 255))})`;
    if (gl) {
      gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(u("uRes"), cv.width, cv.height); gl.uniform4fv(u("uA"), A); gl.uniform4fv(u("uB"), B); gl.uniform1f(u("uTime"), st.calm ? 0 : st.now % 1000); gl.uniform1f(u("uBass"), st.calm ? 0 : st.beat); gl.uniform1f(u("uMid"), st.calm ? 0 : st.lv[4]); gl.uniform1f(u("uMany"), many ? 1 : 0); gl.uniform1f(u("uFlat"), big);
      gl.uniform3fv(u("uInk"), three(0)); gl.uniform3fv(u("uGlow"), three(1)); gl.uniform3fv(u("uFloor"), three(2));
      gl.uniform4fv(u("uP[0]"), SPOTS.flatMap(([x, yy], i) => [x, yy + 0.05 * Math.abs(Math.sin(st.now * 2.2 + i)) * (st.calm ? 0 : 1), 0.31, sq + 0.06 * Math.sin(st.now * 4.4 + i * 2)])); gl.uniform3fv(u("uC[0]"), PALS.flat()); gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    g.setTransform(2, 0, 0, 2, 0, 0); g.clearRect(0, 0, 390, 844);
    if (many) SPOTS.forEach(([x, yy], i) => face(x, yy + 0.05 * Math.abs(Math.sin(st.now * 2.2 + i)), 0.31, i === 2 ? 1 : st.now % 4.3 < 0.13 ? 0.9 : 0, 0.05));
    else if (T > 0.45) face(B[0], B[1], B[2], blink, 0.8); else if (A[2] > 0.1) face(A[0], A[1], A[2], blink, clamp(st.beat * 0.9));
  } };
}
