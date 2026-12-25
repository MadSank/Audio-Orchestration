// The two skies: the record in front of the sun, and the inside of its groove.
const NOISE = `float h13(vec3 p){ p=fract(p*.1031); p+=dot(p,p.zyx+31.32); return fract((p.x+p.y)*p.z); }
float noise(vec3 x){ vec3 i=floor(x),f=fract(x); f=f*f*(3.-2.*f); return mix(mix(mix(h13(i),h13(i+vec3(1,0,0)),f.x),mix(h13(i+vec3(0,1,0)),h13(i+vec3(1,1,0)),f.x),f.y),mix(mix(h13(i+vec3(0,0,1)),h13(i+vec3(1,0,1)),f.x),mix(h13(i+vec3(0,1,1)),h13(i+vec3(1,1,1)),f.x),f.y),f.z); }
float fbm(vec3 p){ float a=.5,s=0.; for(int i=0;i<4;i++){ s+=a*noise(p); p=p*2.03+7.1; a*=.5; } return s; }
`;
export const SUN = `in vec2 v; out vec4 o; uniform vec2 uR,uGem; uniform float uShow,uDive,uZoom,uSquash,uSize,uCent; uniform float uT,uHead,uOn,uBeat,uSong,uFrom,uTo,uReach,uFade,uHit,uSpin,uLabel; uniform sampler2D uBandTex,uCoverTex; const float TAU=6.2831853; ${NOISE}
vec4 snd(float s){ return mix(texture(uBandTex,vec2(s,.25)),texture(uBandTex,vec2(s,.75)),uSong); }
void main(){ vec2 p=(gl_FragCoord.xy-vec2(.5,uCent)*uR)/uR.x; p/=vec2(uSize,uSize*uSquash);
  { float a=uHead*TAU; vec2 h0=.335*vec2(sin(a),cos(a)); float w=(a>3.14159?a-TAU:a)*uDive; vec2 at=mix(h0,uGem,uDive),q=(p-at)/uZoom; vec2 up=vec2(sin(w),cos(w)); p=h0+vec2(up.y,-up.x)*q.x+up*q.y; }
   float r=length(p),th=atan(p.x,p.y),s=fract(th/TAU),R0=.335,d=r-R0; vec2 dir=p/max(r,1e-4); vec3 c=vec3(0.);
  vec4 q=vec4(0.); for(int i=-3;i<=3;i++) q+=snd(fract(s+float(i)*.0035)); q/=7.; float loud=dot(q,vec4(.40,.30,.18,.12));
  float ago=max(0.,fract(uHead-s+.12)-.12), soft=.007+uDive*.016+max(0.,d)*.75, played=smoothstep(uHead+soft,uHead-soft*.4,s)*smoothstep(-.001,soft*1.3+.012,s), fresh=exp(-ago*9.)*played;
  if(d>0.){
    float curl=fbm(vec3(dir*3.,d*3.-uT*.10))-.5; vec2 dr=normalize(dir+vec2(-dir.y,dir.x)*curl*d*2.6);
    float ray=fbm(vec3(dr*9.,d*1.3-uT*.16)), fine=fbm(vec3(dr*34.,d*2.2-uT*.30)); float streak=pow(clamp(ray*1.5-.18,0.,1.),2.)*1.5+pow(clamp(fine*1.45-.25,0.,1.),2.5)*1.3;
    float len=.018+(.022+.092*loud)*(.30+.70*uOn)+fresh*uBeat*.07; float cor=exp(-d/len)*(.10+streak*1.35)+exp(-d/(len*1.7))*streak*.10; cor*=smoothstep(.62,.10,d);
    vec3 warm=mix(vec3(1.,.72,.46),vec3(1.,.16,.045),smoothstep(0.,.11,d)), pale=mix(vec3(.62,.54,.45),vec3(.30,.24,.20),smoothstep(0.,.14,d));
    c+=mix(pale*.50,warm*(.62+fresh*1.5),played*(.25+.75*uOn))*cor;
    c+=mix(vec3(.55,.48,.40)*.6,vec3(1.,.50,.25)*1.7,played)*exp(-d*230.); c+=vec3(1.,.20,.06)*exp(-d*9.)*.035*(1.+uBeat*uOn);
    vec2 g=floor(gl_FragCoord.xy/uR.x*150.); float st=h13(vec3(g,3.)); vec2 gp=fract(gl_FragCoord.xy/uR.x*150.)-.5; c+=vec3(.9,.8,.7)*step(.9965,st)*exp(-dot(gp,gp)*26.)*.35*smoothstep(.0,.2,d);
  } else {
    float groove=.5+.5*sin(r*640.); float a=th+uSpin*.0; float sh=pow(abs(cos(a-.75)),46.)+.5*pow(abs(cos(a+.62)),80.); float rim=smoothstep(-.10,0.,d);
    c+=vec3(1.,.86,.72)*(sh*.030+.0022)*(.30+.70*groove)*(.6+.8*noise(vec3(r*90.,1.,1.)))*smoothstep(.128,.136,r);
    { float cs=cos(uSpin),sn=sin(uSpin); vec2 w=vec2(p.x,-p.y)/.116; w=vec2(cs*w.x+sn*w.y,-sn*w.x+cs*w.y); float lr=length(w); vec3 k=texture(uCoverTex,w*.5+.5).rgb; c+=k*k*k*uLabel*(.75+.25*smoothstep(1.,.2,lr))*smoothstep(1.,.985,lr)*smoothstep(.05,.06,lr); } c+=vec3(1.,.24,.08)*pow(rim,3.)*(.03+.05*uBeat*uOn)*(played*.9+.1)*(.5+.5*groove);
  }
  // a jump: a flare that leaves the rim here and lands on the matching part
  if(uFade>.001){ float dl=uTo-uFrom; dl-=floor(dl+.5); float rel=s-uFrom; rel-=floor(rel+.5); float u=rel/dl; if(u>-.06&&u<1.06){ float H=.055+.17*min(abs(dl)*2.,1.); float on=smoothstep(uReach,uReach-.10,u); for(int i=0;i<7;i++){ float fi=float(i); float wob=(noise(vec3(u*5.+fi*3.1,fi*9.,uT*.9))-.5); float top=H*(.72+.09*fi)+wob*.030; float y=top*pow(max(0.,sin(clamp(u,0.,1.)*3.14159)),.62); float sl=length(vec2(1.,dFdx(y)*uR.x)); float e=abs(d-y)/max(1.,sl*.8); float run=.55+.45*sin(u*26.-uT*11.+fi*2.); c+=mix(vec3(1.,.17,.05),vec3(1.,.72,.44),run*run)*(exp(-e*520.)*.75+exp(-e*70.)*.07)*on*uFade*step(0.,d); } } }
  c+=vec3(1.,.42,.18)*exp(-pow((d-uHit*.62)*16.,2.))*exp(-uHit*3.2)*.18*step(0.,d);
  // the diamond: where the song is now
  vec2 hp=R0*vec2(sin(uHead*TAU),cos(uHead*TAU)); vec2 e=(p-hp)*pow(uZoom,.86); float dd=dot(e,e); vec2 t=vec2(cos(uHead*TAU),-sin(uHead*TAU)),nn=vec2(-t.y,t.x); vec2 l=vec2(dot(e,t),dot(e,nn)); float live=.35+uOn*(.45+uBeat*.8); float gem=.00016/(dd+.000035)+.0011/(dd+.004); float flare=.000050/(abs(l.y)*.10+l.x*l.x*.30+.00006)*exp(-abs(l.y)*9.)+.00005/(abs(l.x)*.10+l.y*l.y*.6+.00008)*exp(-abs(l.x)*13.); float shade=mix(.25,1.,smoothstep(-.035,.004,d)); shade*=1.;
  c+=(vec3(1.,.80,.58)*gem*.42+vec3(1.,.45,.2)*flare*.55)*live*shade;
  c*=smoothstep(1.25,.35,length((v-vec2(.5,.6))*vec2(.8,1.))); o=vec4(min(c*1.05,vec3(5.))*uShow*mix(1.,.62,uDive),1.); }`;
export const GROOVE = `in vec2 v; out vec4 o; uniform vec2 uR; uniform float uIris; uniform float uT,uOn,uBeat,uCell,uLift,uHit; uniform vec3 uA,uB; uniform sampler2D uBandTex; const float P=2.7,U=2.6; ${NOISE}
vec3 at(float par){ return par<.5?uA:uB; }                                     // bar, bars, which song
float mid_,side_; float cut(vec2 q){ float i=floor(q.x/P+.5),lx=q.x-i*P; vec3 a=at(mod(i,2.)); float bar=a.x+q.y/U; vec4 s=texture(uBandTex,vec2(bar/a.y,(a.z+.5)*.5)); float z=bar*U;
  float c=sin(z*1.45)*s.x*.30+sin(z*3.7+1.)*s.y*.13; float x=lx-c; mid_=x; side_=i; float w=.60+.16*sin(z*2.1+.7)*s.y+.10*s.x; float m=sqrt(x*x+.006); float hi=x<0.?s.z:s.w; m+=smoothstep(.02,.30,m)*(sin(z*23.)*.026*hi+sin(z*9.7+(x<0.?0.:2.))*.050*s.y);
  float h=m/w*1.10; float k=.10; float e=clamp(.5+.5*(h-1.)/k,0.,1.); return mix(h,1.,e)-k*e*(1.-e); }
void main(){ vec2 p=(gl_FragCoord.xy-vec2(.5,.63)*uR)/uR.x; vec3 a0=at(mod(floor(uCell+.5),2.)); vec4 s0=texture(uBandTex,vec2((a0.x+.7)/a0.y,(a0.z+.5)*.5)); float zc=(a0.x+.5)*U; float cx=uCell*P+sin(zc*1.45)*s0.x*.12;
  vec3 ro=vec3(cx,1.16+uLift,0.),f=normalize(vec3(0.,-.235-uLift*.12,1.)),rr=vec3(1.,0.,0.),up=cross(f,rr); float roll=sin(zc*.35)*.05; vec2 p0=p; p=mat2(cos(roll),sin(roll),-sin(roll),cos(roll))*p; vec3 rd=normalize(f*.92+rr*p.x+up*p.y);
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
  c*=1.-.55*smoothstep(.35,1.1,length(v-vec2(.5,.62))); float far_=length(p0-vec2(0.,-.10))+(noise(vec3(p0*7.,uT*.8))-.5)*.05*(1.-uIris),R_=uIris*2.9-.10; float mask=smoothstep(R_+.04,R_-.60,far_)*smoothstep(0.,.30,uIris); o=vec4(min(c*.95,vec3(4.)),mask); }`;
