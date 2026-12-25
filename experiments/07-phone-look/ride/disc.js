// The record, drawn in 3D: its grooves, its label, and the way down between its walls.
export const W = 1.2;               // radians a second
export const PITCH = 0.0157;        // from one turn of the groove to the next
export const R0 = 0.96, NEEDLE = 0.5, TAU = Math.PI * 2, TWO = 4; // TWO: where the second record lies
/** How far from the middle a bar is. */
export const rOf = (bar, barS) => R0 - PITCH * ((bar * barS * W) / TAU + 0.5);

const VS = `#version 300 es
in vec2 p; void main(){ gl_Position=vec4(p,0.,1.); }`;
const FS = `#version 300 es
precision highp float; out vec4 o;
uniform vec2 uRes, uShift; uniform float uBlack; uniform vec3 uCam, uRight, uUp, uFwd; uniform float uFov, uAng, uAng2, uDive, uPlay, uDark, uShock, uLive, uTime, uBass;
uniform sampler2D uLabel, uWave; uniform vec4 uMark; uniform vec2 uLight;
const float PITCH=${PITCH}, R0=${R0}, TAU=6.2831853, IN=.355;
const vec3 RED=vec3(.82,.06,.022), PAPER=vec3(.85,.78,.65), NIGHT=vec3(.0044,.0037,.003);
float turn(vec2 q,float a){ float r=length(q), th=atan(q.y,q.x)-a; return (R0-r)/PITCH-th/TAU; }
float wall(vec2 q,float a){
  float f=fract(turn(q,a));
  float th=atan(q.y,q.x);
  float w=texture(uWave,vec2(fract(th*3.2+.25),.5)).r-.5;
  f+=w*.42*uDive*smoothstep(0.,.25,f)*smoothstep(1.,.75,f);
  float v=abs(f-.5)*2.;
  return smoothstep(.12,.92,v);
}
uniform vec2 uNear; uniform float uDive0; // the camera's own direction from the middle
float ditch(vec2 q,float a){
  float r=length(q); if(r>R0||r<IN) return 0.;
  float th=dot(q,vec2(-uNear.y,uNear.x))/max(.05,dot(q,uNear)); th-=th*th*th*.333;
  float f=fract((R0-r)/PITCH-(th+uDive0)/TAU);
  float w=texture(uWave,vec2(fract((th+0.5)*3.2+.25),.5)).r-.5;
  f+=w*.42*uDive*smoothstep(0.,.25,f)*smoothstep(1.,.75,f);
  return (smoothstep(.12,.92,abs(f-.5)*2.)-1.)*PITCH*mix(.12,.8,uDive);
}
float height(vec2 q,float a){ float r=length(q); if(r>R0||r<IN) return 0.; return (wall(q,a)-1.)*PITCH*mix(.12,.8,uDive); }
vec3 shade(vec3 p,vec3 c,float a,vec3 rd,float dist,float which){
  vec2 q=p.xz-c.xz; float r=length(q); vec3 v=-rd;
  float px=dist*uFov/uRes.y*2./mix(1.,clamp(-rd.y,.2,1.),1.-uDive);
  vec3 rad=vec3(q.x/r,0.,q.y/r), tan=vec3(-rad.z,0.,rad.x);
  float soft=px*.75, paper=1.-smoothstep(.335-soft,.335+soft,r); vec3 lab=vec3(0.);
  if(paper>0.){
    float ca=cos(a), sa=sin(a); vec2 u=clamp(vec2(q.x*ca+q.y*sa,q.y*ca-q.x*sa)/.335*.5+.5,.002,.998);
    // how far one pixel reaches along the label and up it, so letters stay crisp seen from the side
    vec2 side=normalize(vec2(-v.z,v.x)+1e-5), up=vec2(-side.y,side.x); float one=dist*uFov/uRes.y*2., tall=one/clamp(-rd.y,.12,1.);
    vec2 gx=vec2(side.x*ca+side.y*sa,side.y*ca-side.x*sa)*one/.67, gy=vec2(up.x*ca+up.y*sa,up.y*ca-up.x*sa)*tall/.67;
    vec3 t=textureGrad(uLabel,vec2(u.x*.5+which*.5,u.y),gx*vec2(.5,1.),gy*vec2(.5,1.)).rgb; t*=t;
    vec3 l=normalize(vec3(uLight.x,1.4,uLight.y)-p); lab=mix(NIGHT,t*(.35+.75*max(l.y,0.))*(1.-uDark*.93),smoothstep(.022-soft,.022+soft,r));
    if(paper>=1.) return lab;
  }
  float e=max(PITCH*.02,px*.6);
  float fade=clamp(PITCH*.55/px,0.,1.);
  float s0=turn(q,a), up1=smoothstep(.12,.92,abs(fract(s0-e/PITCH)-.5)*2.), dn1=smoothstep(.12,.92,abs(fract(s0+e/PITCH)-.5)*2.);
  float hr=r>R0||r<IN?0.:(up1-dn1)*PITCH*mix(.12,.8,uDive); // the slope runs out from the middle, so two looks do
  vec3 n=normalize(vec3(-rad.x*hr*fade,2.*e,-rad.z*hr*fade));
  float grooved=smoothstep(IN,IN+.004,r)*smoothstep(R0,R0-.004,r);
  float song=s0;
  float bands=.72+.28*sin(floor(song/3.7)*2.4);
  vec3 col=vec3(.0075,.0062,.0048);
  vec3 L[3]; L[0]=normalize(vec3(uLight.x,1.1,uLight.y)-p); L[1]=normalize(vec3(-1.9,.7,-1.6)-p); L[2]=normalize(vec3(2.6,.5,-1.)-p);
  vec3 K[3]; K[0]=PAPER*1.05; K[1]=RED*1.7; K[2]=PAPER*.5; float in_=uDive*grooved; 
  for(int i=0;i<3;i++){
    vec3 h=normalize(L[i]+v); float th=dot(tan,h);
    float an=pow(max(0.,1.-th*th),mix(260.,90.,uDive));
    float sp=pow(max(0.,dot(n,h)),46.);
    float d=max(0.,dot(n,L[i]));
    col+=K[i]*(an*.2*bands*grooved*max(L[i].y,.15)+sp*mix(.38,.9,in_)+d*.016)*(1.-uDark*(i==1?.55:.97));
  }
  col*=mix(1.,.55+.9*wall(q,a),grooved*fade*.8);
  // where the needle is, and the two bars that match
  float w=mix(1.2,.45,uDive);
  float mine=1.-abs(which-uMark.w); float now=exp(-pow((r-uMark.x)/(PITCH*w),2.))*mine;
  if(uDive<.5) col+=RED*now*(.25+uBass*1.1)*uPlay*(1.-uDark);
  float g=exp(-pow((r-uMark.y)/(PITCH*1.5),2.))+exp(-pow((r-uMark.z)/(PITCH*1.5),2.));
  col+=PAPER*g*.42*uLive*mine;
  float sh=exp(-pow((r-uShock)/.05,2.))*smoothstep(1.3,.2,uShock); col+=RED*sh*1.4*(1.-uDark)*mine;
  // inside the groove, a beat runs away down the walls
  if(uDive>.01){ float f=dist/PITCH; float run=exp(-pow((fract(f*.05-uTime*.9)-.5)*7.,2.)); col+=RED*run*uBass*.3*uDive*wall(q,a)*exp(-f*.05); 
    float hh=wall(q,a), aw=.016+dist*uFov/uRes.y*2./(PITCH*.42); float ln=abs(fract(hh*7.)-.5)/7.; float band=1.-smoothstep(aw*.5,aw*1.5,ln);
    vec3 ink=mix(RED*1.5,PAPER,smoothstep(.25,.9,hh)); col=col*.55+ink*band*(.28+uBass*.75)*uDive*exp(-f*.055);
    col+=RED*.9*uDive*smoothstep(.88,1.,hh)*exp(-f*.04)*(.3+uBass*.5);}
  return mix(col,lab,paper);
}
void main(){
  vec2 u=(gl_FragCoord.xy*2.-uRes)/uRes.y; u-=uShift*vec2(uRes.x/uRes.y,1.);
  vec3 rd=normalize(uFwd+uFov*(u.x*uRight+u.y*uUp)); vec3 ro=uCam;
  vec3 col=NIGHT+RED*.02*exp(-abs(rd.y+.02)*7.)*(1.-uDark)*(1.-uDive*.8);
  float t=-ro.y/rd.y; bool inside=ro.y<0.;
  if(rd.y<0.||inside){
    if(inside) t=0.;
    vec3 p=ro+rd*t; vec3 c=vec3(0.); float a=uAng, which=0.;
    if(length(p.xz)>.985&&length(p.xz-vec2(${TWO},0.))<.985){ c=vec3(${TWO},0.,0.); a=uAng2; which=1.; }
    vec2 q=p.xz-c.xz; float r=length(q);
    if(r<.985){
      bool hit=true;
      if(uDive>.02&&r<R0&&r>IN&&t<.55){
        hit=false; float s=t; float st=PITCH*.06;
        for(int i=0;i<64;i++){ vec3 k=ro+rd*s; if(k.y>0.002) break; float h=ditch(k.xz-c.xz,a);
          if(k.y<h+.00002){ float b=s-st, e=s; for(int j=0;j<6;j++){ float m=(b+e)*.5; vec3 km=ro+rd*m; if(km.y<ditch(km.xz-c.xz,a)) e=m; else b=m; } s=e; hit=true; break; }
          st=max(PITCH*.012,(k.y-h)*.42)*(1.+float(i)*.03); s+=st; }
        t=s; p=ro+rd*s;
        if(!hit) col=NIGHT;
      }
      if(hit){ vec3 s=shade(p,c,a,rd,t,which); float far=exp(-max(0.,t-.02)*mix(0.,3.4,uDive)); 
        float edge=smoothstep(.985,.985-max(.003,t*uFov/uRes.y*2./max(-rd.y,.2)*1.5),r); col=mix(col,s,edge*mix(1.,far,uDive)); }
    } else {
      float d=min(length(p.xz),length(p.xz-vec2(${TWO},0.)))-.985; col*=1.-.7*exp(-d*9.);
      col+=PAPER*.045*exp(-pow((d-.004)/.005,2.))*(1.-uDark*.6);
    }
  }
  col=col/(1.+col*.55); col=pow(col,vec3(1./2.2));
  col+=(fract(sin(dot(gl_FragCoord.xy+fract(uTime)*61.,vec2(12.9898,78.233)))*43758.5453)-.5)*.022;
  o=vec4(max(vec3(0.),col-uBlack*.08),1.);
}`;

export function createDisc(cv) {
  const gl = cv.getContext("webgl2", { antialias: false, powerPreference: "low-power" });
  if (!gl) return null;
function shader(type, src) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; }
const prog = gl.createProgram();
gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
gl.enableVertexAttribArray(0); gl.bindAttribLocation(prog, 0, "p"); gl.vertexAttribPointer(gl.getAttribLocation(prog, "p"), 2, gl.FLOAT, false, 0, 0);
const loc = {}; const U = (n) => (loc[n] ??= gl.getUniformLocation(prog, n));

async function labels() {
  await Promise.all([document.fonts.load('800 60px "Shippori Mincho"'), document.fonts.load('600 40px "Archivo Narrow"')]);
  const c = document.createElement("canvas"); const fine2 = innerWidth < 700 ? 1 : 2; c.width = 2048 * fine2; c.height = 1024 * fine2; const g = c.getContext("2d"); g.scale(fine2, fine2);
  [["#E8452A", "#0E0C0A", "First demo song   116   8A   "], ["#EEE5D3", "#0E0C0A", "Second demo song   116   8B   "]].forEach(([bg, ink, words], i) => {
    g.fillStyle = bg; g.fillRect(i * 1024, 0, 1024, 1024); g.save(); g.translate(i * 1024 + 512, 512); g.fillStyle = ink;
    g.font = '600 62px "Archivo Narrow"'; g.textAlign = "center";
    const text = words + words; [...text].forEach((ch, k) => { g.save(); g.rotate((k / text.length) * TAU); g.fillText(ch, 0, -400); g.restore(); });
    g.font = '800 150px "Shippori Mincho"'; g.fillText("SAICS", 0, -130); g.restore();
  });
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  const fine = gl.getExtension("EXT_texture_filter_anisotropic"); if (fine) gl.texParameteri(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(fine.MAX_TEXTURE_MAX_ANISOTROPY_EXT)));
}
const wave = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, wave);
gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
const now8 = new Uint8Array(1024), soft = new Float32Array(256).fill(128), raw = new Float32Array(256), out = new Uint8Array(256);
labels();
  return {
    /** The groove's walls follow the sound, or drift when there isn't any. */
    listen(ears, t) {
      if (ears) {
        ears.getByteTimeDomainData(now8);
        for (let q = 0; q < 256; q++) raw[q] = (now8[q * 2] - 128) * 2.6;
        for (let n = 0; n < 5; n++) for (let q = 0; q < 256; q++) raw[q] = (raw[(q + 255) % 256] + raw[q] * 2 + raw[(q + 1) % 256]) / 4;
      } else for (let q = 0; q < 256; q++) raw[q] = 46 * Math.sin((q / 256) * TAU * 6 + t * 1.1) + 26 * Math.sin((q / 256) * TAU * 16 - t * 1.4);
      for (let q = 0; q < 256; q++) { soft[q] += (Math.min(127, Math.max(-128, raw[q])) + 128 - soft[q]) * (ears ? 0.3 : 0.1); out[q] = soft[q]; }
      gl.activeTexture(gl.TEXTURE1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, 256, 1, 0, gl.RED, gl.UNSIGNED_BYTE, out);
    },
    draw(w, h, u) {
      if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
      gl.viewport(0, 0, w, h); gl.uniform2f(U("uRes"), w, h); gl.uniform1i(U("uLabel"), 0); gl.uniform1i(U("uWave"), 1);
      for (const [k, v] of Object.entries(u)) Array.isArray(v) ? gl[`uniform${v.length}f`](U(k), ...v) : gl.uniform1f(U(k), v);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}
