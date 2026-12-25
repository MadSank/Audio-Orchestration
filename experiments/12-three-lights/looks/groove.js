import { open, NOISE } from "../gl.js";
import { smooth } from "../ride/ui.js";
const FRAG = `uniform vec2 uR; uniform float uT,uOn,uBeat,uCell,uLift,uHit; uniform vec3 uA,uB; uniform sampler2D uSongs; const float P=2.7,U=2.6; ${NOISE}
vec3 at(float par){ return par<.5?uA:uB; }                                     // bar, bars, which song
float mid_,side_; float cut(vec2 q){ float i=floor(q.x/P+.5),lx=q.x-i*P; vec3 a=at(mod(i,2.)); float bar=a.x+q.y/U; vec4 s=texture(uSongs,vec2(bar/a.y,(a.z+.5)*.5)); float z=bar*U;
  float c=sin(z*1.45)*s.x*.30+sin(z*3.7+1.)*s.y*.13; float x=lx-c; mid_=x; side_=i; float w=.60+.16*sin(z*2.1+.7)*s.y+.10*s.x; float m=sqrt(x*x+.006); float hi=x<0.?s.z:s.w; m+=smoothstep(.02,.30,m)*(sin(z*23.)*.026*hi+sin(z*9.7+(x<0.?0.:2.))*.050*s.y);
  float h=m/w*1.10; float k=.10; float e=clamp(.5+.5*(h-1.)/k,0.,1.); return mix(h,1.,e)-k*e*(1.-e); }
void main(){ vec2 p=(gl_FragCoord.xy-vec2(.5,.63)*uR)/uR.x; vec3 a0=at(mod(floor(uCell+.5),2.)); vec4 s0=texture(uSongs,vec2((a0.x+.7)/a0.y,(a0.z+.5)*.5)); float zc=(a0.x+.5)*U; float cx=uCell*P+sin(zc*1.45)*s0.x*.12;
  vec3 ro=vec3(cx,1.16+uLift,0.),f=normalize(vec3(0.,-.235-uLift*.12,1.)),rr=vec3(1.,0.,0.),up=cross(f,rr); float roll=sin(zc*.35)*.05; p=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*p; vec3 rd=normalize(f*.92+rr*p.x+up*p.y);
  float zn=2.9; cut(vec2(uCell*P,zn)); vec3 np=vec3(uCell*P-mid_*(1.-min(1.,uLift*1.6)),.16+uLift*.95,zn);
  float t=.15; bool hit=false; for(int i=0;i<96;i++){ vec3 q=ro+rd*t; if(q.y>1.06&&rd.y>=0.) break; float d=q.y-cut(q.xz); if(d<.0015*t){ hit=true; break; } t+=max(.006,d*.42); if(t>26.) break; }
  vec3 c=vec3(0.); vec3 warm=vec3(1.,.20,.055),cream=vec3(1.,.87,.72);
  if(hit){ vec3 q=ro+rd*t; float e=.004+.0016*t; float h=cut(q.xz); float x=mid_; float cell=side_; vec3 n=normalize(vec3(h-cut(q.xz+vec2(e,0.)),e,h-cut(q.xz+vec2(0.,e))));
    vec3 V=-rd; float fres=pow(1.-max(0.,dot(n,V)),5.); vec3 L=normalize(vec3(-.45,.62,1.)),L2=normalize(vec3(.8,.35,.9)); float sp=pow(max(0.,dot(n,normalize(L+V))),70.),sp2=pow(max(0.,dot(n,normalize(L2+V))),34.);
    c=vec3(.0045,.0038,.0034)+cream*(sp*.75+sp2*.10+fres*.05)*(.55+.45*uOn)+cream*max(0.,dot(n,L))*.008;
    vec3 l=np-q; float dl=dot(l,l); l/=sqrt(dl); float fall=1./(.10+dl*1.1); float pw=(.25+uOn*(.55+uBeat*.9)); c+=warm*(max(0.,dot(n,l))*.42+pow(max(0.,dot(n,normalize(l+V))),26.)*2.4)*fall*pw;
    float mine=smoothstep(.6,.2,abs(q.x/P-uCell)); float gone=zn-q.z; float heat=step(0.,gone)*exp(-gone*.38); c+=mix(warm,vec3(1.,.55,.28),heat*heat)*exp(-x*x*220.)*heat*mine*(.35+uBeat*1.3)*(.3+.7*uOn)*1.6; c+=warm*exp(-x*x*9.)*heat*mine*.05*(1.+uBeat*3.);
    float ring=q.z-zn; c+=vec3(1.,.45,.2)*exp(-pow((length(q.xz-np.xz)-uHit*9.)*1.6,2.))*exp(-uHit*2.4)*(sp2*2.+.05);  c*=exp(-t*.10)*smoothstep(15.,5.,t); c=min(c,vec3(3.)); }
  float hz=exp(-pow(rd.y*5.5,2.)); c+=mix(warm,cream,.22)*hz*(hit?smoothstep(3.,17.,t):1.)*(.0050+uBeat*uOn*.010);
  vec3 w=np-ro; float along=dot(w,rd); float dd=dot(w,w)-along*along; float glow=.00042/(dd+.00012)+.0040/(dd+.05); c+=vec3(1.,.55,.28)*glow*(.35+uOn*(.35+uBeat*.75))*.30;
  vec3 arm=normalize(vec3(.05,.55,1.)); vec3 nrm=cross(rd,arm); float ld=abs(dot(w,nrm))/length(nrm); vec3 cr=cross(w,rd); float u=dot(cr,nrm)/dot(nrm,nrm); float body=smoothstep(.026+u*.020,.020+u*.018,ld)*step(.10,u)*step(u,40.); float edge=smoothstep(.004,.020+u*.018,ld); c=mix(c,mix(vec3(.05,.042,.036),vec3(.55,.42,.32)*(.25+.7*exp(-u*1.1)),edge),body*exp(-u*.34));
  c*=1.-.55*smoothstep(.35,1.1,length(v-vec2(.5,.62))); o=vec4(film(c*1.25),1.); }`;
export function groove(cv) { const G = open(cv), P = G.prog(FRAG); let cell = 0, want = 0, here = null, other = null, prev = null;
  // the groove beside this one already holds the part a jump goes to, so a jump only has to step across
  return { learn: G.learn, draw(st) { if (st.landed && prev) { want += 1; other = { d: st.landed.fromBar - st.landed.toBar, bars: prev.bars, song: prev.song }; } const jump = st.jump; if (jump && cell > want - 0.02) other = { d: jump.toBar - jump.fromBar, bars: jump.crossed ? st.otherBars : st.bars, song: jump.crossed ? 1 - st.song : st.song }; else if (!other) other = { d: 8, bars: st.bars, song: st.song };
    const gap = want - cell; cell = Math.abs(gap) < 0.002 ? want : Math.min(want, cell + st.dt * (0.35 + 3.4 * Math.sqrt(gap))); const x = cell - Math.floor(cell), lift = Math.sin(Math.PI * x) * 0.75; here = [st.bar, st.bars, st.song]; const o = [st.bar + other.d, other.bars, other.song], even = want % 2 === 0; prev = { bars: st.bars, song: st.song };
    P({ uSongs: G.songs, uR: [cv.width, cv.height], uT: st.T, uOn: st.on, uBeat: st.beat, uCell: cell % 64, uLift: lift, uHit: st.hit, uA: even ? here : o, uB: even ? o : here }); } }; }
