// The little bit of WebGL the three looks share.
export function open(cv, k = 1.5) {
  cv.width = 390 * k; cv.height = 844 * k; const gl = cv.getContext("webgl", { antialias: true, alpha: false, preserveDrawingBuffer: true }); if (!gl) return null;
  gl.getExtension("OES_element_index_uint");
  const prog = (vert, frag) => {
    const p = gl.createProgram(), at = {}, un = {};
    for (const [t, s] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) { const h = gl.createShader(t); gl.shaderSource(h, "precision highp float;" + s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.linkProgram(p);
    return { use(values) { gl.useProgram(p); for (const [n, v] of Object.entries(values)) { const l = (un[n] ??= gl.getUniformLocation(p, n)); if (typeof v === "number") gl.uniform1f(l, v); else gl[`uniform${v.length}fv`](l, v); } },
      arrays({ uDir, uAmp }) { gl.uniform3fv((un.d ??= gl.getUniformLocation(p, "uDir[0]")), uDir); gl.uniform1fv((un.m ??= gl.getUniformLocation(p, "uAmp[0]")), uAmp); },
      draw(m, mode = gl.TRIANGLES) { gl.bindBuffer(gl.ARRAY_BUFFER, m.v); const a = (at.a ??= gl.getAttribLocation(p, "a")); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, m.size, gl.FLOAT, false, 0, 0); if (m.i) { gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.i); gl.drawElements(mode, m.n, gl.UNSIGNED_INT, 0); } else gl.drawArrays(mode, 0, m.n); } };
  };
  const mesh = (data, size, index) => { const v = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, v); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); let i = null; if (index) { i = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(index), gl.STATIC_DRAW); } return { v, i, size, n: index ? index.length : data.length / size }; };
  const grid = (U, V) => { const d = [], x = []; for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) d.push(i / U, j / V); for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const a = j * (U + 1) + i; x.push(a, a + 1, a + U + 1, a + 1, a + U + 2, a + U + 1); } return mesh(d, 2, x); };
  return { gl, prog, mesh, grid, full: mesh([-1, -1, 3, -1, -1, 3], 2) };
}
export const FULL = "attribute vec2 a;varying vec2 p;void main(){p=vec2(a.x,a.y*2.1641);gl_Position=vec4(a,0.,1.);}";
/** Where a finger is on the phone: x -1 to 1, y -2.16 to 2.16. */
export function touch(el) {
  const t = { x: 0, y: 0, on: 0, down: false, move: null };
  const at = (e) => { const b = el.getBoundingClientRect(); t.x = ((e.clientX - b.left) / b.width) * 2 - 1; t.y = (1 - ((e.clientY - b.top) / b.height) * 2) * 2.1641; t.on = 1; t.move?.(t, e); };
  el.addEventListener("pointerdown", (e) => { t.down = true; t.fresh = true; at(e); }); el.addEventListener("pointermove", at); addEventListener("pointerup", () => (t.down = false)); el.addEventListener("pointerleave", () => { t.on = 0; t.fresh = true; });
  return t;
}
