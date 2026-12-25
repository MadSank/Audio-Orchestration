import { open, NOISE } from "../gl.js";
import { ahead, AHEAD } from "./ahead.js";
const FRAG = `uniform vec2 uR; uniform float uT,uOn,uBeat,uHit; ${AHEAD} ${NOISE} const int L=15; const float PER=2.;
// how far outside the hole of one sheet a point is
float hole(vec2 q,float id,vec4 s,float seed){ float a=atan(q.y,q.x),r=length(q); float k=.345+.040*sin(a*2.+seed*2.1)*(.4+s.x)+.075*s.x*sin(a*3.+seed*1.7)+.060*s.y*sin(a*5.+seed*2.9)+.034*s.z*sin(a*9.+seed*4.1)+.018*s.w*sin(a*17.+seed*1.3); return r-k; }
void main(){ vec2 p=(gl_FragCoord.xy-vec2(.5,.60)*uR)/uR.x; float at=uBar*PER,base=floor(at),fr=at-base; vec3 c=vec3(0.); float shade=1.; bool hit=false; float before=-1.; vec3 sun=mix(vec3(1.,.40,.13),vec3(1.,.86,.66),.88);
  for(int i=0;i<L;i++){ float fi=float(i),z=fi+1.-fr; float id=base+fi+1.; float b=id/PER; vec4 s=heard(b); vec3 w=where(b); float seed=floor(w.x*PER+.5)*.61+w.z*3.; float zoom=.42+z*.155; vec2 sway=vec2(sin(id*.50+uT*.10),cos(id*.37+uT*.08))*.022*z*.35; vec2 q=(p-sway)*zoom*1.55; float d=hole(q,id,s,seed)/(zoom*1.55);
    float gone=smoothstep(0.,.22,z); if(z<.02) continue; float px=1.2/uR.x;
    if(d>-px){ float depth=z/float(L); bool red=abs(b-uJump.x)<.26||abs(b-uBack.x)<.26; float loud=dot(s,vec4(.4,.3,.2,.1));
      vec3 stock=mix(vec3(.88,.78,.64),vec3(.80,.115,.040),red?1.:smoothstep(.60,.74,loud)*.92); if(z<2.4&&!red) stock=mix(stock,vec3(.10,.075,.060),smoothstep(2.4,.6,z)*.88);
      float fibre=fbm(vec3(q*46.,id)),tooth=noise(vec3(q*210.,id)); vec2 e=vec2(.004,0.); float g=noise(vec3((q+e.xy)*120.,id))-noise(vec3((q+e.yx)*120.,id)); float lit=.090+.030*g+.05*fibre+.012*tooth;
      // light comes from the far end and leaks round every edge
      float reach=exp(-max(d,0.)*mix(13.,5.,depth)); float lamp=(.09+depth*depth*2.0+depth*.34)*(.62+.38*uOn+uBeat*uOn*.55); vec3 k=stock*lit*(.35+depth*1.6)+stock*sun*reach*lamp*(.80+.28*fibre); k+=stock*vec3(1.,.40,.16)*exp(-max(d,0.)*42.)*lamp*.22;
      if(red) k+=vec3(1.,.13,.030)*(.05+.40*exp(-max(d,0.)*9.))*(.7+uBeat*uOn);
      // the sheet in front throws a soft shadow on this one
      if(i>0){ float zp=z-1.; if(zp>.02){ float pz=.42+zp*.155; vec2 sp=p-vec2(sin((id-1.)*.50+uT*.10),cos((id-1.)*.37+uT*.08))*.022*zp*.35; vec3 wp=where(b-1./PER); vec4 ss=heard(b-1./PER); float sd=hole((sp+vec2(-.014,.024))*pz*1.55,id-1.,ss,floor(wp.x*PER+.5)*.61+wp.z*3.)/(pz*1.55); k*=mix(.26,1.,smoothstep(.012,-.050,sd)); } }
      float cutedge=smoothstep(px*3.2,px*.6,abs(d-px*1.4)); k+=mix(vec3(1.,.86,.66),vec3(1.,.42,.24),red?1.:0.)*cutedge*lamp*.80;
      float cover=smoothstep(-px,px,d)*gone; c+=k*cover*shade; shade*=1.-cover; if(shade<.01) break; } }
  float r=length(p); vec3 end=sun*(.75+.55*uOn+uBeat*uOn*1.1)*(.75+.7*exp(-r*r*60.)); c+=end*shade; c+=vec3(1.,.48,.20)*exp(-r*7.)*(.035+uBeat*uOn*.085); c+=vec3(1.,.20,.06)*exp(-uHit*3.5)*.22*exp(-r*2.5);
  c*=1.-.62*smoothstep(.38,1.05,length((v-vec2(.5,.60))*vec2(.75,1.))); o=vec4(film(c*1.12),1.); }`;
export function paper(cv) { const G = open(cv), P = G.prog(FRAG), see = ahead(); return { learn: G.learn, draw(st) { P({ uSongs: G.songs, uR: [cv.width, cv.height], uT: st.T, uOn: st.on, uBeat: st.beat, uHit: st.hit, ...see(st) }); } }; }
