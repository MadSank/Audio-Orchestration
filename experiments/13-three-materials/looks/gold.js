import { open, NOISE } from "../gl.js";
import { smooth } from "../ride/ui.js";
const FRAG = `uniform vec2 uR; uniform float uT,uHead,uOn,uBeat,uSong,uFrom,uTo,uReach,uFade,uHit; uniform vec4 uLv; uniform sampler2D uSongs; const float TAU=6.2831853; ${NOISE}
vec2 h2(vec2 p){ return vec2(h13(vec3(p,1.7)),h13(vec3(p,9.2))); } vec4 snd(float s){ return mix(texture(uSongs,vec2(s,.25)),texture(uSongs,vec2(s,.75)),uSong); }
// a room to reflect: one tall window, one strip, a red floor
vec3 room(vec3 r){ float win=smoothstep(.17,.11,abs(r.x+.34))*smoothstep(.46,.36,abs(r.y-.42)); win*=.35+.65*smoothstep(.006,.016,abs(r.x+.34)); float strip=smoothstep(.05,.02,abs(r.x-.55+r.y*.2)); return vec3(1.,.84,.66)*(win*.62+strip*.34)+vec3(.50,.10,.035)*smoothstep(-.05,-.7,r.y)*.35+vec3(.020,.017,.015)*(1.+r.y); }
void main(){ vec2 p=(gl_FragCoord.xy-vec2(.5,.605)*uR)/uR.x; float r=length(p),R0=.545,px=1./uR.x; vec3 c=vec3(0.); float s=fract(atan(p.x,p.y)/TAU);
  vec2 q=p*4.6+3.; q+=(vec2(fbm(vec3(q*1.3,2.)),fbm(vec3(q*1.3,8.)))-.5)*.62; vec2 n0=floor(q),f=fract(q),mg,mr; float md=9.; for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(i,j),d=g+h2(n0+g)*.86+.07-f; float e=dot(d,d); if(e<md){ md=e; mr=d; mg=g; } }
  float ed=9.; vec2 en=vec2(1.,0.); for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 g=mg+vec2(i,j),d=g+h2(n0+g)*.86+.07-f; if(dot(mr-d,mr-d)>1e-5){ vec2 a=normalize(d-mr); float e=dot(.5*(mr+d),a); if(e<ed){ ed=e; en=a; } } }
  ed/=4.6; vec2 id=n0+mg; float k=h13(vec3(id,4.)); vec2 mid=((id+h2(id)*.86+.07)-3.)/4.6; float ms=fract(atan(mid.x,mid.y)/TAU); vec4 q4=snd(ms); float mine=k<.25?uLv.x:k<.5?uLv.y:k<.75?uLv.z:uLv.w; float lift=(mine*.9+uBeat*.5)*uOn*(.4+.6*h13(vec3(id,6.)));
  float done=smoothstep(uHead+.012,uHead-.012,s)*step(.0008,uHead); float ago=fract(uHead-s);
  float edge=R0-r+(noise(vec3(p*22.,1.))-.5)*.004; float label=smoothstep(.166,.1645,r), hole=smoothstep(.0125,.0135,r);
  vec2 tilt=(h2(id+7.)-.5)*.16*(1.+lift*1.5); float bev=smoothstep(.012,.0,ed); float ring=sin(r*820.); float quiet=smoothstep(.006,.0,abs(r-.27))+smoothstep(.005,.0,abs(r-.42)); vec2 rad=p/max(r,1e-4);
  vec3 n=normalize(vec3(p*.55+tilt+en*bev*.8+rad*(ring*.012*(1.-label)*(1.-quiet)+smoothstep(.035,0.,edge)*1.3),1.)); vec3 V=normalize(vec3(-p*.55,1.)); vec3 rf=reflect(-V,n); float fr=.05+.95*pow(1.-max(0.,dot(n,V)),5.);
  vec3 plate=vec3(.0055,.0048,.0044)+room(rf)*(.060+fr)*(1.+lift*.8); plate+=vec3(1.,.62,.30)*pow(max(0.,dot(n,normalize(vec3(sin(uHead*TAU)*.8,cos(uHead*TAU)*.8,.55)+V))),40.)*.10*uOn*(1.+uBeat);
  label*=1.; float ln=smoothstep(px*1.6,0.,abs(r-.152)); vec3 lab=mix(vec3(.52,.040,.012),vec3(.85,.62,.42),ln*.8)*(.30+.55*max(0.,dot(n,normalize(vec3(-.4,.6,.8)))))+room(rf)*.05; plate=mix(plate,lab,label); c=plate;
  // the cracks: dark and glowing faintly until the song has passed, then filled with gold
  float w=.0040+.0022*noise(vec3(p*30.,3.))+lift*.0008; float crack=smoothstep(w+px*1.4,w-px*.4,ed); float prof=clamp(ed/w,0.,1.); vec3 gn=normalize(vec3(-en*prof*1.15+(vec2(noise(vec3(p*90.,1.)),noise(vec3(p*90.,5.)))-.5)*.42,1.)); vec3 gr=reflect(-V,gn); float gl=pow(max(0.,dot(gn,normalize(vec3(-.45,.6,.7)+V))),14.);
  vec3 au=vec3(1.,.56,.17)*(.10+room(gr)*1.35+gl*1.35+.16*max(0.,gn.y)); vec3 gap=vec3(.35,.030,.006)*(.10+uLv.x*uOn*.35); vec3 hot=vec3(1.,.36,.09)*2.6; float fresh=exp(-ago*34.)*done*uOn; vec3 seam=mix(gap,au,done); seam=mix(seam,hot*(1.+uBeat*1.2),clamp(fresh*1.2,0.,1.)); c=mix(c,seam,crack*step(.0,edge));
  c+=vec3(1.,.36,.10)*exp(-ed*60.)*fresh*(.16+uBeat*.30); c+=vec3(1.,.60,.24)*exp(-ed*130.)*done*.020;
  // a jump: molten gold runs through the cracks to the matching part
  if(uFade>.001){ vec2 A=vec2(sin(uFrom*TAU),cos(uFrom*TAU))*.47,B=vec2(sin(uTo*TAU),cos(uTo*TAU))*.47,d=B-A; float L=max(length(d),.02); vec2 t=d/L; float u=dot(p-A,t)/L; float off=abs(dot(p-A,vec2(-t.y,t.x))-sin(clamp(u,0.,1.)*3.1416)*.10*min(1.,L*2.)); float nearby=smoothstep(.125,.03,off)*smoothstep(-.10,.0,u)*smoothstep(1.10,1.,u); float front=smoothstep(uReach,uReach-.12,u+(noise(vec3(p*14.,2.))-.5)*.22); float run=.6+.4*sin(u*30.-uT*14.); float m=nearby*front*uFade; c=mix(c,vec3(1.,.56,.20)*3.4*run,crack*m*step(0.,edge)); c+=vec3(1.,.34,.09)*(exp(-ed*48.)*.42+exp(-ed*12.)*.05)*m*step(0.,edge); }
  c+=vec3(1.,.55,.22)*exp(-pow((r-uHit*.75)*15.,2.))*exp(-uHit*3.)*(crack*2.+.05)*step(0.,edge);
  c*=hole; float rim=smoothstep(-px*1.2,px*1.2,edge); vec3 bg=vec3(.0040,.0034,.0030)+vec3(.030,.011,.006)*exp(-length(p-vec2(0.,-.1))*2.4)*(1.+uBeat*uOn*.8); vec2 sp=p-vec2(.02,-.055); bg*=smoothstep(-.02,.16,length(sp)-R0+.03); c=mix(bg,c,rim);
  o=vec4(film(c*1.28),1.); }`;
export function gold(cv) { const G = open(cv), P = G.prog(FRAG);
  return { learn: G.learn, draw(st) { const j = st.arc ?? st.jump, live = j && !j.crossed; P({ uSongs: G.songs, uR: [cv.width, cv.height], uT: st.T, uHead: st.at, uOn: st.on, uBeat: st.beat, uSong: st.mix, uHit: st.hit, uLv: [st.lv[0], st.lv[3], st.lv[6], st.lv[9]], uFrom: live ? j.fromBar / st.bars : 0, uTo: live ? j.toBar / st.bars : 0.5, uReach: st.arc ? 1.4 : smooth(3.6, 0.2, st.left) * 1.25, uFade: live ? (st.arc ? 1 - smooth(0.5, 1.6, st.arc.t) : smooth(3.8, 3, st.left)) : 0 }); } }; }
