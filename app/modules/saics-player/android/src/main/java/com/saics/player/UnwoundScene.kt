package com.saics.player

import android.graphics.Bitmap
import android.opengl.GLES30.*
import android.opengl.GLUtils
import com.saics.player.engine.Unwound
import com.saics.player.engine.UnwoundRig
import java.nio.ByteBuffer
import java.nio.ByteOrder

/**
 * The unwinding record in OpenGL ES 3 (from the preview the owner picked, experiments/11-unwound):
 * 72 strands of 3072 points each, light that adds up and glows, no library. All calls on
 * UnwoundStage's thread with its context current. Throws if the phone can't draw it.
 */
class UnwoundScene {
  private class Program(vertex: String, fragment: String) {
    private val id = glCreateProgram()
    private val at = HashMap<String, Int>()

    init {
      for ((type, src) in listOf(GL_VERTEX_SHADER to vertex, GL_FRAGMENT_SHADER to fragment)) {
        val s = glCreateShader(type)
        glShaderSource(s, HEAD + src)
        glCompileShader(s)
        val ok = IntArray(1)
        glGetShaderiv(s, GL_COMPILE_STATUS, ok, 0)
        check(ok[0] != 0) { "shader: " + glGetShaderInfoLog(s) }
        glAttachShader(id, s)
        glDeleteShader(s)
      }
      glLinkProgram(id)
      val ok = IntArray(1)
      glGetProgramiv(id, GL_LINK_STATUS, ok, 0)
      check(ok[0] != 0) { "program: " + glGetProgramInfoLog(id) }
    }

    private fun loc(n: String) = at.getOrPut(n) { glGetUniformLocation(id, n) }
    fun use() = glUseProgram(id)
    fun f(n: String, v: Double) = glUniform1f(loc(n), v.toFloat())
    fun i(n: String, v: Int) = glUniform1i(loc(n), v)
    fun v2(n: String, x: Float, y: Float) = glUniform2f(loc(n), x, y)
    fun v3(n: String, v: DoubleArray) = glUniform3f(loc(n), v[0].toFloat(), v[1].toFloat(), v[2].toFloat())
    fun m(n: String, v: FloatArray) = glUniformMatrix4fv(loc(n), 1, false, v, 0)
  }

  private class Target(val tex: Int, val fbo: Int, val w: Int, val h: Int)

  private val thread: Program
  private val bridge: Program
  private val spark: Program
  private val label: Program
  private val down: Program
  private val up: Program
  private val last: Program
  private val none = IntArray(1)
  private val pos: Int
  private val spec: Int
  private val past: Int
  private val labels: IntArray
  private var main: Target? = null
  private var chain: List<Target> = emptyList()
  private val ms = IntArray(1)
  private val msFbo = IntArray(1)
  private var width = 0
  private var height = 0
  private val pastBuf = ByteBuffer.allocateDirect(PAST).order(ByteOrder.nativeOrder())
  private val floats = ByteBuffer.allocateDirect(Unwound.N * 16).order(ByteOrder.nativeOrder())
  private val colour = intArrayOf(GL_COLOR_ATTACHMENT0)

  init {
    val ext = glGetString(GL_EXTENSIONS) ?: ""
    check("GL_EXT_color_buffer_float" in ext || "GL_EXT_color_buffer_half_float" in ext) { "no float colour buffers" }
    thread = Program(LIB + THREAD, LINE_F)
    bridge = Program(LIB + BRIDGE, LINE_F)
    spark = Program(LIB + SPARK, SPARK_F)
    label = Program(LIB + LABEL, LABEL_F)
    down = Program(QUAD, DOWN_F)
    up = Program(QUAD, UP_F)
    last = Program(QUAD, LAST_F)
    glGenVertexArrays(1, none, 0)
    glBindVertexArray(none[0])
    pos = texture(1, Unwound.N, 4, GL_RGBA32F, GL_RGBA, GL_FLOAT, GL_NEAREST)
    spec = texture(2, Unwound.N, Unwound.BANDS * 2, GL_R8, GL_RED, GL_UNSIGNED_BYTE, GL_NEAREST)
    past = texture(3, PAST, 1, GL_R8, GL_RED, GL_UNSIGNED_BYTE, GL_LINEAR)
    labels = IntArray(2) { texture(4, 1, 1, GL_RGBA, GL_RGBA, GL_UNSIGNED_BYTE, GL_LINEAR) }
    checkGl("setup")
  }

  private fun checkGl(what: String) {
    val e = glGetError()
    check(e == GL_NO_ERROR) { "$what: gl error $e" }
  }

  private fun texture(unit: Int, w: Int, h: Int, inner: Int, fmt: Int, type: Int, filter: Int): Int {
    val t = IntArray(1)
    glGenTextures(1, t, 0)
    glActiveTexture(GL_TEXTURE0 + unit)
    glBindTexture(GL_TEXTURE_2D, t[0])
    glTexImage2D(GL_TEXTURE_2D, 0, inner, w, h, 0, fmt, type, null)
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, filter)
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MAG_FILTER, filter)
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_S, GL_CLAMP_TO_EDGE)
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_WRAP_T, GL_CLAMP_TO_EDGE)
    return t[0]
  }

  private fun target(w: Int, h: Int): Target {
    val t = texture(0, w, h, GL_RGBA16F, GL_RGBA, GL_HALF_FLOAT, GL_LINEAR)
    val f = IntArray(1)
    glGenFramebuffers(1, f, 0)
    glBindFramebuffer(GL_FRAMEBUFFER, f[0])
    glFramebufferTexture2D(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_TEXTURE_2D, t, 0)
    check(glCheckFramebufferStatus(GL_FRAMEBUFFER) == GL_FRAMEBUFFER_COMPLETE) { "no float target" }
    return Target(t, f[0], w, h)
  }

  /** The size it is drawn at; the last pass stretches it over the window. */
  fun size(w: Int, h: Int) {
    if (w == width && h == height) return
    for (t in listOfNotNull(main) + chain) {
      glDeleteTextures(1, intArrayOf(t.tex), 0)
      glDeleteFramebuffers(1, intArrayOf(t.fbo), 0)
    }
    if (width > 0) {
      glDeleteRenderbuffers(1, ms, 0)
      glDeleteFramebuffers(1, msFbo, 0)
    }
    width = w
    height = h
    main = target(w, h)
    chain = (1..6).map { target(maxOf(2, w shr it), maxOf(2, h shr it)) }
    val samples = IntArray(1)
    glGetInternalformativ(GL_RENDERBUFFER, GL_RGBA16F, GL_SAMPLES, 1, samples, 0)
    glGenRenderbuffers(1, ms, 0)
    glBindRenderbuffer(GL_RENDERBUFFER, ms[0])
    glRenderbufferStorageMultisample(GL_RENDERBUFFER, minOf(4, samples[0]), GL_RGBA16F, w, h)
    glGenFramebuffers(1, msFbo, 0)
    glBindFramebuffer(GL_FRAMEBUFFER, msFbo[0])
    glFramebufferRenderbuffer(GL_FRAMEBUFFER, GL_COLOR_ATTACHMENT0, GL_RENDERBUFFER, ms[0])
    check(glCheckFramebufferStatus(GL_FRAMEBUFFER) == GL_FRAMEBUFFER_COMPLETE) { "no smooth target" }
    checkGl("size")
  }

  /** A song's shape and strands, in place [i] (0 or 1). */
  fun shape(i: Int, s: Unwound.Shape) {
    glActiveTexture(GL_TEXTURE1)
    glBindTexture(GL_TEXTURE_2D, pos)
    for ((row, data) in listOf(s.pos, s.nrm).withIndex()) {
      floats.clear()
      floats.asFloatBuffer().put(data)
      glTexSubImage2D(GL_TEXTURE_2D, 0, 0, i * 2 + row, Unwound.N, 1, GL_RGBA, GL_FLOAT, floats)
    }
  }

  fun strands(i: Int, levels: ByteArray) {
    glActiveTexture(GL_TEXTURE2)
    glBindTexture(GL_TEXTURE_2D, spec)
    glPixelStorei(GL_UNPACK_ALIGNMENT, 1)
    val b = ByteBuffer.allocateDirect(levels.size).put(levels)
    b.position(0)
    glTexSubImage2D(GL_TEXTURE_2D, 0, 0, i * Unwound.BANDS, Unwound.N, Unwound.BANDS, GL_RED, GL_UNSIGNED_BYTE, b)
  }

  fun label(i: Int, art: Bitmap) {
    glActiveTexture(GL_TEXTURE4)
    glBindTexture(GL_TEXTURE_2D, labels[i])
    GLUtils.texImage2D(GL_TEXTURE_2D, 0, art, 0)
    glGenerateMipmap(GL_TEXTURE_2D)
    glTexParameteri(GL_TEXTURE_2D, GL_TEXTURE_MIN_FILTER, GL_LINEAR_MIPMAP_LINEAR)
  }

  private fun shared(p: Program, r: UnwoundRig) {
    p.use()
    p.i("uPos", 1)
    p.i("uSpec", 2)
    p.i("uPast", 3)
    p.m("uView", r.view)
    p.f("uOpen", r.open)
    p.f("uSong", r.song)
    p.f("uSpin", r.spin)
    p.f("uHeadS", r.head)
    p.f("uTime", r.time)
    p.f("uTube", r.tube)
    p.f("uShockS", r.shockS)
    p.f("uShockT", r.shockT)
    for ((i, name) in SWITCHES.withIndex()) p.f(name, r.lit[i])
    p.f("uLive", (r.beat * 1.1).coerceAtMost(1.0))
  }

  /** [fill]: how far each song's strands have swelled, 0 to 1. [strands]: fewer on a slow phone. [black]: Ride mode. */
  fun draw(r: UnwoundRig, wave: ByteArray, fill: DoubleArray, strands: Int, windowW: Int, windowH: Int, black: Boolean) {
    val m = main ?: return
    pastBuf.clear()
    pastBuf.put(wave).position(0)
    glActiveTexture(GL_TEXTURE1); glBindTexture(GL_TEXTURE_2D, pos)
    glActiveTexture(GL_TEXTURE2); glBindTexture(GL_TEXTURE_2D, spec)
    glActiveTexture(GL_TEXTURE3); glBindTexture(GL_TEXTURE_2D, past)
    glPixelStorei(GL_UNPACK_ALIGNMENT, 1)
    glTexSubImage2D(GL_TEXTURE_2D, 0, 0, 0, PAST, 1, GL_RED, GL_UNSIGNED_BYTE, pastBuf)
    glActiveTexture(GL_TEXTURE4); glBindTexture(GL_TEXTURE_2D, labels[if (r.song > 0.5) 1 else 0])

    glBindVertexArray(none[0])
    glBindFramebuffer(GL_FRAMEBUFFER, msFbo[0])
    glViewport(0, 0, width, height)
    glClearColor(0f, 0f, 0f, 1f)
    glClear(GL_COLOR_BUFFER_BIT)
    glEnable(GL_BLEND)
    glBlendFunc(GL_ONE, GL_ONE)
    shared(thread, r)
    thread.i("uK", strands)
    thread.v2("uFill", fill[0].toFloat(), fill[1].toFloat())
    thread.v3("uEye", r.eye)
    thread.f("uGain", r.gain * Unwound.STRANDS / strands)
    val guests = if (r.lit[UnwoundRig.FOREVER] + r.lit[UnwoundRig.VINYL] > 0) 2 * GUESTS else 0
    glDrawArraysInstanced(GL_LINE_STRIP, 0, Unwound.N, strands + guests)
    r.bridge?.let { b ->
      shared(bridge, r)
      bridge.v3("uFrom", b.from)
      bridge.v3("uTo", b.to)
      bridge.f("uReach", b.reach)
      bridge.f("uFade", b.fade)
      glDrawArraysInstanced(GL_LINE_STRIP, 0, 80, 34)
    }
    if (r.open > 0) {
      shared(spark, r)
      spark.v3("uHead", r.light)
      spark.f("uPx", height.toDouble())
      glDrawArrays(GL_POINTS, 0, 1400)
    }
    glDisable(GL_BLEND)
    val size = 0.70 * (1 - UnwoundRig.smooth(0.05, 0.6, r.open))
    if (size > 0.004) {
      shared(label, r)
      label.i("uTex", 4)
      label.v3("uHead", r.light)
      label.f("uSize", size)
      label.f("uFade", 0.62)
      glDrawArrays(GL_TRIANGLE_STRIP, 0, 4)
    }

    glBindFramebuffer(GL_READ_FRAMEBUFFER, msFbo[0])
    glBindFramebuffer(GL_DRAW_FRAMEBUFFER, m.fbo)
    glBlitFramebuffer(0, 0, width, height, 0, 0, width, height, GL_COLOR_BUFFER_BIT, GL_NEAREST)
    glInvalidateFramebuffer(GL_READ_FRAMEBUFFER, 1, colour, 0)
    glActiveTexture(GL_TEXTURE0)
    var from = m
    for ((i, c) in chain.withIndex()) {
      glBindFramebuffer(GL_FRAMEBUFFER, c.fbo)
      glViewport(0, 0, c.w, c.h)
      glBindTexture(GL_TEXTURE_2D, from.tex)
      down.use()
      down.i("uTex", 0)
      down.v2("uStep", 1f / from.w, 1f / from.h)
      down.f("uFirst", if (i == 0) 1.0 else 0.0)
      glDrawArrays(GL_TRIANGLES, 0, 3)
      from = c
    }
    glEnable(GL_BLEND)
    for (i in chain.size - 1 downTo 1) {
      val a = chain[i]
      val b = chain[i - 1]
      glBindFramebuffer(GL_FRAMEBUFFER, b.fbo)
      glViewport(0, 0, b.w, b.h)
      glBindTexture(GL_TEXTURE_2D, a.tex)
      up.use()
      up.i("uTex", 0)
      up.v2("uStep", 1f / a.w, 1f / a.h)
      glDrawArrays(GL_TRIANGLES, 0, 3)
    }
    glDisable(GL_BLEND)

    glBindFramebuffer(GL_FRAMEBUFFER, 0)
    glViewport(0, 0, windowW, windowH)
    glBindTexture(GL_TEXTURE_2D, m.tex)
    glActiveTexture(GL_TEXTURE5)
    glBindTexture(GL_TEXTURE_2D, chain[0].tex)
    last.use()
    last.i("uTex", 0)
    last.i("uBloom", 5)
    last.f("uTime", r.time)
    last.f("uFlash", r.flash)
    last.f("uFloor", if (black) 0.0 else 1.0)
    glDrawArrays(GL_TRIANGLES, 0, 3)
  }

  companion object {
    const val PAST = 128 // the last two seconds of the beat, running out along the song

    private const val GUESTS = 7 // strands that join for Forever, and as many for Vinyl
    private val SWITCHES = arrayOf("uForever", "uVinyl", "uSlow", "uFast", "uWords") // as in UnwoundRig

    private const val HEAD = "#version 300 es\nprecision highp float;precision highp int;precision highp sampler2D;\n"

    private const val LIB = """
uniform sampler2D uPos,uSpec,uPast; uniform mat4 uView;
uniform float uOpen,uSong,uSpin,uHeadS,uTime,uTube,uShockS,uShockT,uLive;
const int N=${Unwound.N}; const int BANDS=${Unwound.BANDS}; const float TAU=6.2831853;
float opened(float s){ return smoothstep(0.,1.,clamp(uOpen*1.7-s*.7,0.,1.)); }
float turned(float s){ return smoothstep(0.,1.,clamp(uSong*1.6-s*.6,0.,1.)); }
vec3 disc(float s){ float r=mix(${UnwoundRig.RIM},.80,s),a=-TAU*26.*s+uSpin; return vec3(cos(a)*r,0.,sin(a)*r); }
vec3 knot(int i,float g){ return mix(texelFetch(uPos,ivec2(i,0),0).xyz,texelFetch(uPos,ivec2(i,2),0).xyz,g); }
vec3 place(int i){ i=clamp(i,0,N-1); float s=float(i)/float(N-1),o=opened(s);
  if(o<=0.) return disc(s);
  float g=turned(s); vec3 k=knot(i,g); k+=sin(g*3.14159)*normalize(k+.001)*(.5+.5*sin(s*60.));
  return mix(disc(s),k,o)+vec3(0.,sin(o*3.14159)*.55,0.); }
vec3 upward(int i){ float s=float(i)/float(N-1);
  return normalize(mix(vec3(0.,1.,0.),mix(texelFetch(uPos,ivec2(i,1),0).xyz,texelFetch(uPos,ivec2(i,3),0).xyz,turned(s)),opened(s))+1e-4); }
float hash(float n){ uint x=uint(n*64.+.5); x^=x>>16; x*=0x7feb352du; x^=x>>15; x*=0x846ca68bu; x^=x>>16; return float(x&0xffffffu)/16777216.; }
"""

    private const val THREAD = """
out vec4 vCol; uniform vec3 uEye; uniform float uGain; uniform int uK; uniform vec2 uFill;
uniform float uForever,uVinyl,uSlow,uFast,uWords;
float come(float m,float d){ return smoothstep(0.,1.,clamp((m*1.25-d)*5.,0.,1.))*step(.0001,m); }
void main(){
  int i=gl_VertexID,k=gl_InstanceID,g7=k-uK; float s=float(i)/float(N-1),o=opened(s);
  vec3 p=place(i),t=normalize(place(i+2)-place(i-2)+1e-5),n=upward(i); n=normalize(n-t*dot(n,t)); vec3 b=cross(t,n);
  int band=g7>=0?(g7*5)%BANDS:k<BANDS?k:2*BANDS-1-k; float g=turned(s);
  float lev=mix(texelFetch(uSpec,ivec2(i,band),0).r*uFill.x,texelFetch(uSpec,ivec2(i,band+BANDS),0).r*uFill.y,g);
  float away=s-uHeadS,d=abs(away); float past=texture(uPast,vec2(min(.99,d*2.6),.5)).r*exp(-d*7.)*uLive;
  float sd=abs(s-uShockS),sw=exp(-pow((sd-uShockT*.32)*34.,2.))*exp(-uShockT*1.7);
  float own=hash(float(k)+11.),a=TAU*hash(float(k)+31.)+s*(10.+34.*own)*(k%2==0?1.:-1.)+uTime*(.05+.12*own);
  float r=uTube*(.10+.62*own*own+lev*.62)*(1.+past*.75+sw*1.9)*(.72+.28*sin(s*70.+own*40.));
  float ev=come(uForever,d),vi=come(uVinyl,d),sl=come(uSlow,d),fa=come(uFast,d),wo=come(uWords,d);
  float edge=4.*(ev*(1.-ev)+vi*(1.-vi)+sl*(1.-sl)+fa*(1.-fa)+wo*(1.-wo)); // where a switch is just arriving
  r*=1.+.42*sl*(.7+.3*sin(s*22.+own*9.+uTime*.6))-.30*fa; a+=fa*s*40.;
  float here=1.;
  if(g7>=0){
    bool ring=g7<${GUESTS}; float j=float(ring?g7:g7-${GUESTS})/${GUESTS}.;
    here=(ring?ev:vi)*o;
    a=TAU*j+(ring?s*95.-uTime*.55:-s*42.+uTime*.22);
    r=uTube*(ring?1.02+.10*sin(s*60.+j*TAU):.80+.26*sin(s*34.-uTime*1.3+j*3.))*(1.+past*.5+(1.-here)*2.);
  }
  vec3 round_=(cos(a)*n+sin(a)*b)*r;
  vec3 rad=normalize(vec3(p.x,0.,p.z)+1e-5);
  vec3 flat_=rad*((float(k)+.5)/float(uK)-.5)*.0469+vec3(0.,lev*.018,0.);
  vec3 q=p+mix(flat_,round_,o);
  vec3 V=normalize(uEye-q),L1=normalize(vec3(-.6,1.,.35)),L2=normalize(vec3(.9,.55,-.5));
  float h1=dot(t,normalize(L1+V)),h2=dot(t,normalize(L2+V));
  float sheen=pow(max(0.,1.-h1*h1),mix(160.,28.,o))+.55*pow(max(0.,1.-h2*h2),mix(220.,40.,o));
  float dist=length(uEye-q),air=exp(-max(0.,dist-1.)*mix(0.,.34,o)),near=smoothstep(.04,.30,dist);
  float trail=away<0.?exp(away*16.):exp(-away*90.); float hot=clamp(trail*1.1+past*.55+sw*1.5,0.,2.5);
  vec3 cream=vec3(1.,.90,.76),red=vec3(1.,.16,.055),ember=vec3(1.,.42,.16); float low=1.-float(band)/float(BANDS);
  vec3 c=mix(cream,red,clamp(low*low*.55+hot*.8,0.,1.)); c=mix(c,ember,clamp(hot-.9,0.,.6));
  vec3 gold=vec3(1.,.50,.10);
  if(g7>=0) c=mix(g7<${GUESTS}?red:gold,ember,clamp(hot-.6,0.,.5));
  else { if(k%6==1) c=mix(c,gold,.85*vi); if(k%6==4) c=mix(c,red,.75*ev); c=mix(c,vec3(1.,.95,.90),.45*fa); c=mix(c,vec3(1.,.52,.34),.35*sl); if(k%8==3) c=mix(c,vec3(1.,.95,.86),wo*exp(-d*9.)); }
  float body=mix(.0010+sheen*(.0085+lev*.022),(.016+lev*.085)*(.30+sheen*2.1),o); body*=mix(1.,.35+.65*step(0.,away)+.25,o);
  float glow=hot*(.03+lev*.26)*o;
  c=mix(c,red,4.*ev*(1.-ev)*(1.-o)); c=mix(c,gold,4.*vi*(1.-vi)*(1.-o)); // on the record: a ring across the grooves
  body+=edge*mix(.012,.035+lev*.05,o)+(k%8==3&&g7<0?wo*exp(-d*7.)*.16*o:0.);
  if(g7>=0) body=(body*.8+.030+sheen*.03)*(g7<${GUESTS}?1.:1.7)*here;
  glow*=here;
  vCol=vec4(c*(body+glow)*air*near*uGain,1.); gl_Position=uView*vec4(q,1.);
}"""

    private const val BRIDGE = """
out vec4 vCol; uniform vec3 uFrom,uTo; uniform float uReach,uFade;
void main(){
  float t=float(gl_VertexID)/79.,k=float(gl_InstanceID),w=sin(t*3.14159); vec3 d=uTo-uFrom; float l=length(d);
  vec3 up=normalize(cross(d,vec3(.3,1.,.2))+1e-4),sd=normalize(cross(up,d)+1e-4);
  float a=k*2.4+uTime*1.2+t*5.*sin(k),r=w*(.02+.10*hash(k))*(.6+l*.35);
  vec3 q=uFrom+d*t+(up*cos(a)+sd*sin(a))*r+normalize((uFrom+uTo)*.5+vec3(0.,.3,0.))*w*(.30+l*.22);
  float on=1.-smoothstep(uReach-.12,uReach,t+hash(k+3.)*.14),run=pow(.5+.5*sin(t*22.-uTime*16.+k),6.);
  vCol=vec4(mix(vec3(1.,.2,.07),vec3(1.,.86,.68),run)*(.28+run)*on*uFade,1.); gl_Position=uView*vec4(q,1.);
}"""

    private const val SPARK = """
out vec4 vCol; uniform vec3 uHead; uniform float uPx;
void main(){
  float n=float(gl_VertexID),life=fract(uTime*(.18+.3*hash(n))+hash(n+7.)); vec3 q; float a;
  if(gl_VertexID==0){ q=uHead; gl_PointSize=uPx*(.16+uLive*.10); vCol=vec4(vec3(1.,.30,.11)*(.35+uLive*.75)*uOpen,2.); }
  else if(gl_VertexID<900){
    int i=clamp(int((uHeadS-life*.055)*float(N-1)),0,N-1); vec3 p=place(i),r=vec3(hash(n)-.5,hash(n+1.)-.5,hash(n+2.)-.5);
    q=p+normalize(r+1e-5)*(.03+life*(.12+.7*hash(n+3.)))+vec3(0.,life*life*.18,0.); a=(1.-life)*(1.-life)*uOpen*uLive;
    gl_PointSize=uPx*(.006+.016*hash(n+4.)); vCol=vec4(mix(vec3(1.,.62,.36),vec3(1.,.16,.05),life)*a*.9,1.); }
  else { q=(vec3(hash(n),hash(n+1.),hash(n+2.))-.5)*7.; q.y+=sin(uTime*.1+n)*.2; gl_PointSize=uPx*(.004+.012*hash(n+5.)); vCol=vec4(vec3(1.,.8,.62)*.10*uOpen,1.); }
  gl_Position=uView*vec4(q,1.); float w=max(.15,gl_Position.w);
  if(gl_VertexID>0){ vCol.rgb*=smoothstep(.12,.7,gl_Position.w); gl_PointSize=min(gl_PointSize/w,uPx*.018); } else gl_PointSize=min(gl_PointSize/w,uPx*.42);
}"""

    private const val LABEL = """
out vec2 uv; uniform vec3 uHead; uniform float uSize;
void main(){
  vec2 a=vec2(gl_VertexID%2==0?-1.:1.,gl_VertexID<2?-1.:1.); uv=a; float c=cos(uSpin),s=sin(uSpin); vec2 q=mat2(c,s,-s,c)*a*uSize;
  vec3 p=mix(vec3(0.,.012,0.),uHead,smoothstep(0.,.55,uOpen))+vec3(q.x,0.,q.y); gl_Position=uView*vec4(p,1.);
}"""

    private const val QUAD = "out vec2 v; void main(){ vec2 a=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.); v=a*.5+.5; gl_Position=vec4(a,0.,1.); }"
    private const val LINE_F = "in vec4 vCol; out vec4 o; void main(){ o=vec4(vCol.rgb,1.); }"
    private const val SPARK_F = "in vec4 vCol; out vec4 o; void main(){ float d=length(gl_PointCoord-.5)*2.; float g=vCol.a>1.5?exp(-d*d*9.)*.55+exp(-d*d*150.)*9.:1.-smoothstep(0.,1.,d); o=vec4(vCol.rgb*g*(1.-smoothstep(.8,1.,d)),1.); }"
    private const val LABEL_F = "in vec2 uv; out vec4 o; uniform sampler2D uTex; uniform float uFade; void main(){ float d=length(uv); if(d>1.||d<.055) discard; vec4 c=texture(uTex,uv*.5+.5); o=vec4(c.rgb*c.rgb*c.rgb*uFade*(1.-.25*smoothstep(.2,1.,d)),1.); }"
    private const val DOWN_F = "in vec2 v; out vec4 o; uniform sampler2D uTex; uniform vec2 uStep; uniform float uFirst; void main(){ vec3 c=texture(uTex,v).rgb*.25; for(int i=0;i<4;i++){ vec2 d=vec2(i<2?-1.:1.,i%2==0?-1.:1.); c+=texture(uTex,v+d*uStep).rgb*.125; c+=texture(uTex,v+vec2(i==0?-2.:i==1?2.:0.,i==2?-2.:i==3?2.:0.)*uStep).rgb*.0625; } if(uFirst>.5) c=min(c,vec3(12.)); o=vec4(c,1.); }"
    private const val UP_F = "in vec2 v; out vec4 o; uniform sampler2D uTex; uniform vec2 uStep; void main(){ vec3 c=texture(uTex,v).rgb*4.; for(int i=0;i<4;i++){ vec2 d=vec2(i<2?-1.:1.,i%2==0?-1.:1.); c+=texture(uTex,v+d*uStep).rgb; c+=texture(uTex,v+vec2(i==0?-1.:i==1?1.:0.,i==2?-1.:i==3?1.:0.)*uStep).rgb*2.; } o=vec4(c/16.,1.); }"
    private const val LAST_F = "in vec2 v; out vec4 o; uniform sampler2D uTex,uBloom; uniform float uTime,uFlash,uFloor; float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); } void main(){ vec2 q=v-.5; vec2 ca=q*dot(q,q)*.010*(1.+uFlash*5.); vec3 c=vec3(texture(uTex,v+ca).r,texture(uTex,v).g,texture(uTex,v-ca).b); vec3 b=texture(uBloom,v).rgb; c=c+b*.13*(1.+uFlash*1.4); c+=uFloor*vec3(.0055,.0042,.0036)*(1.-length(q)); c*=1.-.55*dot(q,q)*1.6; c*=1.15; c=(c*(2.51*c+.03))/(c*(2.43*c+.59)+.14); c=pow(clamp(c,0.,1.),vec3(.4545)); c+=(h(gl_FragCoord.xy+fract(uTime)*91.)-.5)*.018*uFloor; o=vec4(c,1.); }"
  }
}
