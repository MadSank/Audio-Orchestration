/** What is heard ahead of now and behind it, with the jumps in it. Goes to the shaders as uniforms. */
export function ahead() { let past = null; return (st) => { if (st.landed) past = { at: st.landed.toBar, d: st.landed.fromBar - st.landed.toBar, bars: st.landed.crossed ? st.otherBars : st.bars, song: st.landed.crossed ? 1 - st.song : st.song }; else if (past && (st.bar < past.at || st.bar > past.at + 24)) past = null; const j = st.jump;
  return { uBar: st.bar, uNow: [st.bars, st.song], uJump: j ? [j.fromBar, j.toBar - j.fromBar] : [1e5, 0], uThen: j?.crossed ? [st.otherBars, 1 - st.song] : [st.bars, st.song], uBack: past ? [past.at, past.d] : [-1e5, 0], uWas: past ? [past.bars, past.song] : [st.bars, st.song] }; }; }
export const AHEAD = `uniform float uBar; uniform vec2 uNow,uJump,uThen,uBack,uWas; uniform sampler2D uSongs;
vec3 where(float b){ if(b>=uJump.x) return vec3(b+uJump.y,uThen); if(b<uBack.x) return vec3(b+uBack.y,uWas); return vec3(b,uNow); }
vec4 heard(float b){ vec3 w=where(b); return texture(uSongs,vec2(clamp(w.x/w.y,0.,1.),(w.z+.5)*.5))*step(0.,w.x)*step(w.x,w.y); }`;
