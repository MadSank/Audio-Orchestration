import { open, NOISE } from "../gl.js";
import { smooth } from "../ride/ui.js";
const FRAG = `uniform vec2 uR; uniform float uT,uHead,uOn,uBeat,uSong,uFrom,uTo,uReach,uFade,uHit,uSpin; uniform sampler2D uSongs; const float TAU=6.2831853; ${NOISE}
vec4 snd(float s){ return mix(texture(uSongs,vec2(s,.25)),texture(uSongs,vec2(s,.75)),uSong); }
void main(){ vec2 p=(gl_FragCoord.xy-vec2(.5,.605)*uR)/uR.x; float r=length(p),th=atan(p.x,p.y),s=fract(th/TAU),R0=.335,d=r-R0; vec2 dir=p/max(r,1e-4); vec3 c=vec3(0.);
  vec4 q=vec4(0.); for(int i=-3;i<=3;i++) q+=snd(fract(s+float(i)*.0035)); q/=7.; float loud=dot(q,vec4(.40,.30,.18,.12));
  float ago=fract(uHead-s), soft=.004+max(0.,d)*.55, played=smoothstep(uHead+soft,uHead-soft*.4,s)*smoothstep(-.001,soft*1.3+.012,s), fresh=exp(-ago*9.)*played;
  if(d>0.){
    float curl=fbm(vec3(dir*3.,d*3.-uT*.10))-.5; vec2 dr=normalize(dir+vec2(-dir.y,dir.x)*curl*d*2.6);
    float ray=fbm(vec3(dr*9.,d*1.3-uT*.16)), fine=fbm(vec3(dr*34.,d*2.2-uT*.30)); float streak=pow(clamp(ray*1.5-.18,0.,1.),2.)*1.5+pow(clamp(fine*1.45-.25,0.,1.),2.5)*1.3;
    float len=.018+(.030+.150*loud)*(.30+.70*uOn)+fresh*uBeat*.10; float cor=exp(-d/len)*(.10+streak*1.35)+exp(-d/(len*1.7))*streak*.10; cor*=smoothstep(.62,.10,d);
    vec3 warm=mix(vec3(1.,.72,.46),vec3(1.,.16,.045),smoothstep(0.,.11,d)), pale=mix(vec3(.62,.54,.45),vec3(.30,.24,.20),smoothstep(0.,.14,d));
    c+=mix(pale*.50,warm*(1.05+fresh*1.5),played*(.25+.75*uOn))*cor;
    c+=mix(vec3(.55,.48,.40)*.6,vec3(1.,.50,.25)*1.7,played)*exp(-d*230.); c+=vec3(1.,.20,.06)*exp(-d*9.)*.035*(1.+uBeat*uOn);
    vec2 g=floor(gl_FragCoord.xy/uR.x*150.); float st=h13(vec3(g,3.)); vec2 gp=fract(gl_FragCoord.xy/uR.x*150.)-.5; c+=vec3(.9,.8,.7)*step(.9965,st)*exp(-dot(gp,gp)*26.)*.35*smoothstep(.0,.2,d);
  } else {
    float groove=.5+.5*sin(r*640.); float a=th+uSpin*.0; float sh=pow(abs(cos(a-.75)),46.)+.5*pow(abs(cos(a+.62)),80.); float rim=smoothstep(-.10,0.,d);
    c+=vec3(1.,.86,.72)*sh*(.35+.65*groove)*.020*smoothstep(-R0,-.16,d); c+=vec3(1.,.24,.08)*pow(rim,3.)*(.03+.05*uBeat*uOn)*(played*.9+.1)*(.5+.5*groove);
  }
  // a jump: a flare that leaves the rim here and lands on the matching part
  if(uFade>.001){ float dl=uTo-uFrom; dl-=floor(dl+.5); float rel=s-uFrom; rel-=floor(rel+.5); float u=rel/dl; if(u>-.06&&u<1.06){ float H=.055+.17*min(abs(dl)*2.,1.); float on=smoothstep(uReach,uReach-.10,u); for(int i=0;i<7;i++){ float fi=float(i); float wob=(noise(vec3(u*5.+fi*3.1,fi*9.,uT*.9))-.5); float top=H*(.72+.09*fi)+wob*.030; float y=top*pow(max(0.,sin(clamp(u,0.,1.)*3.14159)),.62); float sl=length(vec2(1.,dFdx(y)*uR.x)); float e=abs(d-y)/max(1.,sl*.8); float run=.55+.45*sin(u*26.-uT*11.+fi*2.); c+=mix(vec3(1.,.17,.05),vec3(1.,.72,.44),run*run)*(exp(-e*520.)*1.5+exp(-e*70.)*.16)*on*uFade*step(0.,d); } } }
  c+=vec3(1.,.42,.18)*exp(-pow((d-uHit*.62)*16.,2.))*exp(-uHit*3.2)*.55*step(0.,d);
  // the diamond: where the song is now
  vec2 hp=R0*vec2(sin(uHead*TAU),cos(uHead*TAU)); vec2 e=p-hp; float dd=dot(e,e); vec2 t=vec2(cos(uHead*TAU),-sin(uHead*TAU)),nn=vec2(-t.y,t.x); vec2 l=vec2(dot(e,t),dot(e,nn)); float live=.35+uOn*(.45+uBeat*.8); float gem=.00016/(dd+.000035)+.0011/(dd+.004); float flare=.000050/(abs(l.y)*.10+l.x*l.x*.30+.00006)*exp(-abs(l.y)*9.)+.00005/(abs(l.x)*.10+l.y*l.y*.6+.00008)*exp(-abs(l.x)*13.); float shade=mix(.25,1.,smoothstep(-.035,.004,d)); shade*=1.;
  c+=(vec3(1.,.80,.58)*gem*.42+vec3(1.,.45,.2)*flare*.55)*live*shade;
  c*=smoothstep(1.25,.35,length((v-vec2(.5,.6))*vec2(.8,1.))); o=vec4(film(c*1.12),1.); }`;
export function eclipse(cv) { const G = open(cv), P = G.prog(FRAG);
  return { learn: G.learn, draw(st) { const j = st.arc ?? st.jump, live = j && !j.crossed; P({ uSongs: G.songs, uR: [cv.width, cv.height], uT: st.T, uHead: st.at, uOn: st.on, uBeat: st.beat, uSong: st.mix, uSpin: st.flow, uHit: st.hit, uFrom: live ? j.fromBar / st.bars : 0, uTo: live ? j.toBar / st.bars : 0.5, uReach: st.arc ? 1.2 : smooth(3.6, 0.2, st.left) * 1.15, uFade: live ? (st.arc ? 1 - smooth(0.4, 1.5, st.arc.t) : smooth(3.8, 3, st.left)) : 0 }); } }; }
