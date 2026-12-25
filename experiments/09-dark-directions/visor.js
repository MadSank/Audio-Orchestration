// Rain on a helmet visor at night. A finger wipes the fog; a jump wipes it clean.
import { open, FULL, touch } from "./gl.js";
import { clamp, mix, smooth } from "./ride/ui.js";
const FRAG = `varying vec2 p; uniform float uTime,uRide,uRain,uBass,uMid,uHue,uDim; uniform sampler2D uWipe;
float h1(float n){return fract(sin(n*127.1)*43758.5453);} float h2(vec2 n){return fract(sin(dot(n,vec2(127.1,311.7)))*43758.5453);}
vec3 lamp(float r){ vec3 warm=mix(vec3(1.,.56,.2),vec3(1.,.42,.34),uHue), cool=mix(vec3(.38,.72,1.),vec3(.62,.55,1.),uHue); return r<.45?warm:r<.72?cool:r<.88?vec3(.95,.93,.86):mix(vec3(.12,.85,.7),vec3(1.,.3,.55),uHue); }
// the street: lamps that come up out of the distance and pass
vec3 city(vec2 q,float soft){
  float hor=.32; float wet=1.; if(q.y<hor){ float d=hor-q.y; q.x+=(sin(d*38.+uTime*1.4)+.6*sin(d*71.-uTime*2.1))*.007*(1.+d*1.6); q.y=hor+d*.62; wet=mix(1.,.5,smoothstep(0.,.3,d)); soft+=min(.05,d*.25)+d*.04; }
  vec3 c=vec3(.010,.016,.028)+vec3(.05,.045,.055)*exp(-abs(q.y-hor)*3.2);
  for(int i=0;i<24;i++){ float f=float(i); float a=h1(f+1.), b=h1(f+31.), z=fract(a-uRide*.045); float k=.05+1.25*pow(1.-z,2.3);
    float side=mod(f,2.)<.5?-1.:1.; vec2 at=vec2(side*(.5+b*1.5),.10+h1(f+71.)*1.5)*k+vec2(0.,hor); float r=.020+k*.085*(.6+.7*b); float d=length(q-at);
    float e=r*.28+soft; float disc=smoothstep(r+e,max(0.,r-e*.7),d); float on=smoothstep(1.,.86,z)*smoothstep(0.,.10,z); float beat=.62+uBass*1.1*step(.5,b)+uMid*1.1*step(b,.5);
    c+=lamp(h1(f+11.))*disc*on*beat*(.85*r/(r+soft*1.1)+.12)*(1.+.35*smoothstep(r*.72,r,d)*step(soft,.03)); }
  return c*wet; }
float bead(vec2 q,float s,float seed){ vec2 g=q*s,id=floor(g); vec2 f=fract(g)-.5; float a=h2(id+seed),b=h2(id+seed+9.); f-=(vec2(a,b)-.5)*.5; float life=smoothstep(0.,.1,fract(b+uTime*.02*(.4+a)))*smoothstep(1.,.75,fract(b+uTime*.02*(.4+a)));
  float r=(.07+.27*a*a*a)*life*step(.35,b); f.y*=.9; f.x+=sin(f.y*9.+a*20.)*.02; return sqrt(max(0.,1.-dot(f,f)/max(r*r,1e-5)))*r/s; }
vec2 runner(vec2 q,float n,float seed){ float X=q.x*n; float id=floor(X); float r=h1(id+seed); float f=fract(X)-.5; float t=fract(uRain*(.035+.05*r)+h1(id+seed+5.)); t=t+sin(t*25.)*.012; float y=2.7-t*5.4; float dy=q.y-y;
  float wob=(sin(q.y*2.7+r*40.)*.16+sin(q.y*7.3+r*20.)*.05); float dx=(f-wob)/n; float R=.03+.032*r; vec2 e=vec2(dx,dy*(dy>0.?.5:.95)); float h=sqrt(max(0.,1.-dot(e,e)/(R*R)))*R; float path=0.;
  if(dy>0.&&dy<1.5){ float w=R*.62*(1.-dy/1.5); path=smoothstep(w,w*.5,abs(dx)); float cy=dy*15.; float k=h2(vec2(floor(cy),id+seed)); vec2 b=vec2(dx+(k-.5)*w*.7,(fract(cy)-.5)/15.); float br=w*(.2+.5*k)*step(.35,k); h=max(h,sqrt(max(0.,1.-dot(b,b)/max(br*br,1e-6)))*br); }
  return vec2(h,path); }
vec2 rain(vec2 q){ vec2 a=runner(q,2.6,0.),b=runner(q+vec2(.37,0.),3.7,40.); float h=max(max(a.x,b.x),max(bead(q,6.5,3.),bead(q+.31,13.,17.))); return vec2(h,max(a.y,b.y)); }
void main(){
  float wipe=texture2D(uWipe,vec2(p.x*.5+.5,p.y/4.3282+.5)).r; float gone=smoothstep(.25,.8,wipe);
  vec2 R=rain(p); float e=.0035; vec2 g=vec2(rain(p+vec2(e,0.)).x-rain(p-vec2(e,0.)).x,rain(p+vec2(0.,e)).x-rain(p-vec2(0.,e)).x)/(2.*e); float in_=smoothstep(.0,.006,R.x)*(1.-gone); g*=in_;
  float clear=max(gone,R.y*.8*(1.-in_)); 
  vec3 c=vec3(0.); if(clear<.99) c+=(city(p,.075)*.92+vec3(.026,.036,.050)*(1.+.14*p.y))*(1.-clear); if(clear>.01) c+=city(p,.010)*1.15*clear;
  if(in_>.0){ float m=clamp(length(g),0.,1.6); vec3 d=city(vec2(p.x*.5-g.x*.75,.42+(p.y-.42)*.25-g.y*.5),.03)*1.7+vec3(.02,.028,.04); d*=1.-.6*smoothstep(.8,1.6,m); d+=vec3(.75,.85,1.)*pow(max(0.,dot(normalize(vec3(-g,1.)),normalize(vec3(-.45,.62,.55)))),26.)*.5; c=mix(c,d,in_); }
  float rim=smoothstep(.06,.4,wipe)*smoothstep(.75,.4,wipe); c+=vec3(.05,.065,.085)*rim;
  c*=1.-.42*dot(p*vec2(.55,.3),p*vec2(.55,.3)); c*=uDim; c=1.-exp(-c*1.75); c=pow(c,vec3(.86)); c+=(h2(p*917.+fract(uTime))-.5)*.014; gl_FragColor=vec4(c,1.); }`;

export function visor(el, cv, stations, names, pick) {
  const s = open(cv, 1.3), t = touch(el); stations.innerHTML = '<div class="list"></div>'; names.forEach((n, i) => { const b = document.createElement("button"); b.textContent = n; b.onclick = () => pick(i); stations.firstChild.append(b); });
  const m = document.createElement("canvas"); m.width = 195; m.height = 422; const w = m.getContext("2d", { willReadFrequently: true }); w.fillRect(0, 0, 195, 422); let was = null, ride = 0, rain = 20, hue = 0, sweep = 9, fade = 0;
  const px = () => [(t.x * 0.5 + 0.5) * 195, (0.5 - t.y / 4.3282) * 422]; w.lineCap = w.lineJoin = "round";
  t.move = () => { const q = px(); if (was && !t.fresh) { w.strokeStyle = "rgb(255 255 255 / 0.75)"; w.lineWidth = t.down ? 26 : 13; w.beginPath(); w.moveTo(...was); w.lineTo(...q); w.stroke(); } was = q; t.fresh = false; };
  if (!s) return { frame() {} }; const { gl } = s, pr = s.prog(FULL, FRAG), tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  return { ink: "#FFFFFF", frame(st, v) {
    const { dt } = st, slow = st.left < 1 ? mix(0.05, 1, smooth(0, 1, st.left)) : 1; ride += dt * (st.playing ? 1 : 0.06) * (0.8 + st.beat * 0.5); rain += dt * (st.calm ? 0 : slow); hue = mix(hue, st.i, 1 - Math.exp(-dt * 2)); if (st.arc?.t < 0.03) sweep = 0;
    if ((fade += dt) > 0.12) { w.fillStyle = `rgb(0 0 0 / ${v === "stations" ? 0.1 : 0.028})`; w.fillRect(0, 0, 195, 422); fade = 0; }
    if (sweep < 0.55) { const a = mix(-0.1, 1.75, smooth(0, 1, sweep / 0.5)); w.strokeStyle = "#FFFFFF"; w.lineWidth = 34; for (let k = 0; k < 3; k++) { const q = a - k * 0.06; w.beginPath(); w.moveTo(215 - Math.cos(q) * 40, 440 - Math.sin(q) * 40); w.lineTo(215 - Math.cos(q) * 520, 440 - Math.sin(q) * 520); w.stroke(); } sweep += dt; }
    if (v === "ride" && st.playing && st.left < 4) { w.fillStyle = "rgb(255 255 255 / 0.4)"; w.font = "600 250px Archivo"; w.textAlign = "center"; if (st.bars !== was?.n) { w.save(); w.globalAlpha = 1; w.fillStyle = "rgb(0 0 0 / 0.5)"; w.fillRect(0, 0, 195, 422); w.restore(); was = Object.assign([0, 0], { n: st.bars }); t.fresh = true; } w.fillText(st.bars, 97, 300); }
    gl.viewport(0, 0, cv.width, cv.height); gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, gl.LUMINANCE, gl.UNSIGNED_BYTE, m);
    pr.use({ uTime: st.calm ? 0 : st.now % 1000, uRide: ride, uRain: rain, uBass: st.beat, uMid: st.lv[4], uHue: hue, uDim: v === "stations" ? 0.3 : 1 }); pr.draw(s.full);
  } };
}
