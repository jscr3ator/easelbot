// A small 3D engine for the Office and the Garden: soft daylight, real shadows, nothing to download.
// Everything is built from rounded shapes in code. Units are metres, y is up.

/* ----- numbers ----- */
const { sin, cos, tan, PI, hypot, max, min, sqrt } = Math
export const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o }
export const move = (x, y, z) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1])
export const size = (x, y = x, z = x) => new Float32Array([x, 0, 0, 0, 0, y, 0, 0, 0, 0, z, 0, 0, 0, 0, 1])
export const turnX = a => { const c = cos(a), s = sin(a); return new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]) }
export const turnY = a => { const c = cos(a), s = sin(a); return new Float32Array([c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]) }
export const turnZ = a => { const c = cos(a), s = sin(a); return new Float32Array([c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]) }
export const all = (...m) => m.reduce(mul)
const unit = v => { const l = hypot(...v) || 1; return v.map(x => x / l) }, cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
function lookAt(eye, at) { const z = unit(eye.map((e, i) => e - at[i])), x = unit(cross([0, 1, 0], z)), y = cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]) }
const lens = (fov, ratio, near, far) => { const f = 1 / tan(fov / 2); return new Float32Array([f / ratio, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]) }
const flat = (l, r, b, t, n, f) => new Float32Array([2 / (r - l), 0, 0, 0, 0, 2 / (t - b), 0, 0, 0, 0, -2 / (f - n), 0, -(r + l) / (r - l), -(t + b) / (t - b), -(f + n) / (f - n), 1])
export const point = (m, [x, y, z]) => { const w = m[3] * x + m[7] * y + m[11] * z + m[15]; return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w, w] }
const seen = new Map()
/** "#rrggbb" as light values. */
export const tint = hex => { if (Array.isArray(hex)) return hex; let c = seen.get(hex); if (!c) { const n = parseInt(hex.slice(1), 16); c = [n >> 16, n >> 8 & 255, n & 255].map(v => (v / 255) ** 2.2); seen.set(hex, c) } return c }
export const shade = (hex, k) => tint(hex).map(v => min(1, v * k))

/* ----- shapes ----- */
/** Collects shapes into one list the graphics card draws at once. `at` places what is made inside it. */
export class Shape {
  constructor() { this.v = []; this.i = []; this.m = move(0, 0, 0); this.glow = 0 }
  at(x, y, z, make, { ry = 0, rx = 0, rz = 0, s = 1 } = {}) { const was = this.m; this.m = all(was, move(x, y, z), turnY(ry), turnX(rx), turnZ(rz), Array.isArray(s) ? size(...s) : size(s)); make(this); this.m = was; return this }
  lit(k, make) { const was = this.glow; this.glow = k; make(this); this.glow = was; return this }
  add(points, faces, color) {
    const c = tint(color), m = this.m, from = this.v.length / 12
    // Directions need the inverse of the stretch, or squashed shapes are lit wrong.
    const n = [m[5] * m[10] - m[6] * m[9], m[6] * m[8] - m[4] * m[10], m[4] * m[9] - m[5] * m[8], m[9] * m[2] - m[10] * m[1], m[10] * m[0] - m[8] * m[2], m[8] * m[1] - m[9] * m[0], m[1] * m[6] - m[2] * m[5], m[2] * m[4] - m[0] * m[6], m[0] * m[5] - m[1] * m[4]]
    for (const [x, y, z, a, b, d, u = 0, w = 0] of points) { const q = unit([n[0] * a + n[3] * b + n[6] * d, n[1] * a + n[4] * b + n[7] * d, n[2] * a + n[5] * b + n[8] * d]); this.v.push(m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14], q[0], q[1], q[2], c[0], c[1], c[2], this.glow, u, w) }
    for (const f of faces) this.i.push(from + f); return this
  }
  /** A box with soft edges, standing on y = 0. */
  box(w, h, d, color, r = .03, n = 2) {
    r = min(r, w / 2, h / 2, d / 2); const H = [w / 2, h / 2, d / 2], p = [], f = [], line = []; for (const s of [-1, 1]) for (let k = 0; k <= n; k++) line.push([s, tan((s < 0 ? k / n - 1 : k / n) * PI / 4)])
    for (let a = 0; a < 3; a++) for (const s of [-1, 1]) { const b = (a + 1) % 3, c = (a + 2) % 3, from = p.length, N = line.length; for (const [su, u] of line) for (const [sv, v] of line) { const q = [0, 0, 0]; q[a] = s; q[b] = u; q[c] = v; const o = unit(q), at = [0, 0, 0]; at[a] = s * (H[a] - r); at[b] = su * (H[b] - r); at[c] = sv * (H[c] - r); p.push([at[0] + o[0] * r, at[1] + o[1] * r + H[1], at[2] + o[2] * r, ...o]) } for (let i = 0; i < N - 1; i++) for (let j = 0; j < N - 1; j++) { const k = from + i * N + j; f.push(k, k + 1, k + N, k + 1, k + N + 1, k + N) } }
    return this.add(p, f, color)
  }
  /** Turned on a lathe: `side` is a list of [radius, height]. Neighbouring pieces that bend a little look smooth. */
  turn(side, color, seg = 28) {
    const p = [], f = [], dirs = side.slice(1).map(([r, y], i) => unit([y - side[i][1], side[i][0] - r]))
    for (let k = 0; k < side.length - 1; k++) { const from = p.length, soft = (a, b) => b && a[0] * b[0] + a[1] * b[1] > .55 ? unit([a[0] + b[0], a[1] + b[1]]) : a, n = [soft(dirs[k], dirs[k - 1]), soft(dirs[k], dirs[k + 1])]; for (let s = 0; s <= seg; s++) for (const e of [0, 1]) { const t = s / seg * 2 * PI, [r, y] = side[k + e]; p.push([r * cos(t), y, r * sin(t), n[e][0] * cos(t), n[e][1], n[e][0] * sin(t)]) } for (let s = 0; s < seg; s++) { const a = from + s * 2; f.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) } }
    return this.add(p, f, color)
  }
  can(r, h, color, { top = r, edge = .015, seg = 28 } = {}) { const e = min(edge, h / 2, r, top); return this.turn([[0, 0], [r - e, 0], [r - e * .3, e * .3], [r, e], [top, h - e], [top - e * .3, h - e * .3], [top - e, h], [0, h]], color, seg) }
  ball(r, color, seg = 24) { const s = []; for (let k = 0; k <= 14; k++) { const a = -PI / 2 + k / 14 * PI; s.push([max(0, r * cos(a)), r * sin(a)]) } return this.turn(s, color, seg) }
  /** A pill standing on y = 0, narrower on one end if you like. */
  pill(r, h, color, top = r, seg = 20) { const s = []; for (let k = 0; k <= 6; k++) { const a = -PI / 2 + k / 6 * PI / 2; s.push([max(0, r * cos(a)), r + r * sin(a)]) } for (let k = 0; k <= 6; k++) { const a = k / 6 * PI / 2; s.push([max(0, top * cos(a)), h - top + top * sin(a)]) } return this.turn(s, color, seg) }
  /** A flat plate with round corners, seen from above. */
  plate(w, d, h, R, color, edge = .02) { const l = [], n = 8; R = min(R, w / 2, d / 2); for (const [sx, sz, a0] of [[1, 1, 0], [-1, 1, 1], [-1, -1, 2], [1, -1, 3]]) for (let k = 0; k <= n; k++) { const a = (a0 + k / n) * PI / 2; l.push([sx * (w / 2 - R), sz * (d / 2 - R), R, cos(a), sin(a)]) } return this.sheet(l.map(([x, z, r, c, s]) => [x + r * c, z + r * s, c, s]), h, color, edge) }
  /** Any round-ish outline pulled up. Points are [x, z, outward x, outward z]. */
  sheet(l, h, color, edge = .02) {
    const p = [], f = [], N = l.length, e = min(edge, h / 2), ring = (out, y, ny) => { const from = p.length; for (const [x, z, a, b] of l) { const q = unit([a * (1 - Math.abs(ny)), ny, b * (1 - Math.abs(ny))]); p.push([x - a * out, y, z - b * out, ...q]) } return from }
    const rows = [ring(0, 0, 0), ring(0, h - e, 0), ring(e * .3, h - e * .3, .5), ring(e, h, 1)]; for (let k = 0; k < rows.length - 1; k++) for (let i = 0; i < N; i++) { const j = (i + 1) % N, a = rows[k], b = rows[k + 1]; f.push(a + i, a + j, b + i, a + j, b + j, b + i) }
    const c = p.length; p.push([l.reduce((s, q) => s + q[0], 0) / N, h, l.reduce((s, q) => s + q[1], 0) / N, 0, 1, 0]); for (let i = 0; i < N; i++) f.push(c, rows[3] + i, rows[3] + (i + 1) % N); return this.add(p, f, color)
  }
  /** A flat picture facing +z, middle of its lower edge at the origin. */
  picture(w, h, color = '#ffffff') { return this.add([[-w / 2, 0, 0, 0, 0, 1, 0, 1], [w / 2, 0, 0, 0, 0, 1, 1, 1], [w / 2, h, 0, 0, 0, 1, 1, 0], [-w / 2, h, 0, 0, 0, 1, 0, 0]], [0, 1, 2, 0, 2, 3], color) }
}

/* ----- the light ----- */
const VERT = `#version 300 es
layout(location=0) in vec3 p; layout(location=1) in vec3 n; layout(location=2) in vec4 c; layout(location=3) in vec2 t;
uniform mat4 model, view, sun; out vec3 P, N; out vec4 C, S; out vec2 T;
void main(){ vec4 w = model * vec4(p,1.); P = w.xyz; N = mat3(model) * n; C = c; T = t; S = sun * vec4(P + normalize(N) * .035, 1.); gl_Position = view * w; }`
const FRAG = `#version 300 es
precision highp float; precision highp sampler2DShadow;
in vec3 P, N; in vec4 C, S; in vec2 T; out vec4 o;
uniform sampler2DShadow dark; uniform sampler2D pic; uniform vec3 eye, toSun, sunColor, sky, earth, tone; uniform vec4 lamps[14]; uniform vec3 lampColor; uniform int lampCount; uniform float kind, texel, alpha;
float shadow(){ vec3 q = S.xyz * .5 + .5; if (q.x < 0. || q.y < 0. || q.x > 1. || q.y > 1. || q.z > 1.) return 1.;
  if (texel == 0.) return texture(dark, vec3(q.xy, q.z - .0009));
  float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853, s = 0.; for (int i = 0; i < 16; i++) { float r = sqrt((float(i) + .5) / 16.), g = float(i) * 2.399963 + a; s += texture(dark, vec3(q.xy + vec2(cos(g), sin(g)) * r * texel * 3.4, q.z - .0009)); } return s / 16.; }
vec3 film(vec3 c){ float x = min(c.r, min(c.g, c.b)), o = x < .08 ? x - 6.25 * x * x : .04; c -= o; float p = max(c.r, max(c.g, c.b)); if (p < .72) return c; float d = .28, q = 1. - d * d / (p + d - .72); c *= q / p; return mix(c, vec3(q), 1. - 1. / (.15 * (p - q) + 1.)); }
void main(){
  vec3 n = normalize(N), v = normalize(eye - P); float s = shadow();
  if (kind > 1.5) { float k = 1. - s; float far = smoothstep(1., .55, length(T * 2. - 1.)); o = vec4(0., 0., 0., k * alpha * far); return; }
  vec4 look = kind > .5 ? texture(pic, T) : vec4(1.); vec3 base = C.rgb * (kind > .5 ? pow(look.rgb, vec3(2.2)) : vec3(1.)) * tone;
  float l = dot(n, toSun), day = max(0., l * .92 + .08) * mix(s, 1., .0);
  vec3 light = sunColor * day * s + mix(earth, sky, n.y * .5 + .5);
  for (int i = 0; i < lampCount; i++) { vec3 d = lamps[i].xyz - P; float r = length(d), f = max(0., 1. - r / lamps[i].w); light += lampColor * f * f * (max(0., dot(n, d / r)) * .75 + .25); }
  vec3 h = normalize(toSun + v); float shine = pow(max(0., dot(n, h)), 38.) * .10 * s, rim = pow(1. - max(0., dot(n, v)), 4.) * .10;
  vec3 c = base * light + sunColor * shine + sky * rim; c = mix(c, base * 1.02, C.a); o = vec4(pow(film(c), vec3(1. / 2.2)), alpha);
}`
const SMALL = `#version 300 es
layout(location=0) in vec3 p; uniform mat4 model, sun; void main(){ gl_Position = sun * model * vec4(p, 1.); }`
const FULL = `#version 300 es
out vec2 T; void main(){ T = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(T * 2. - 1., 0., 1.); }`
// Corners and the places where things touch get a little darker, as they do in a real room.
const NOOK = `#version 300 es
precision highp float; in vec2 T; out vec4 o; uniform sampler2D depth; uniform vec4 lens; uniform vec2 px;
float far(vec2 t){ float z = texture(depth, t).r * 2. - 1.; return lens.w / (z + lens.z); }
vec3 at(vec2 t){ t = (floor(t / px + .25) + .5) * px; float z = far(t); return vec3((t * 2. - 1.) * lens.xy * z, -z); }
void main(){ float z0 = texture(depth, T).r; if (z0 >= 1.) { o = vec4(1.); return; } vec3 p = at(T), r = at(T + vec2(px.x, 0.)) - p, l = p - at(T - vec2(px.x, 0.)), u = at(T + vec2(0., px.y)) - p, d = p - at(T - vec2(0., px.y)); vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
  float a = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))) * 6.2831853, k = 0.; const float R = .55; vec2 scale = R / (-p.z * lens.xy) * .5;
  for (int i = 0; i < 18; i++) { float q = (float(i) + .5) / 18., g = float(i) * 2.399963 + a; vec3 w = at(T + vec2(cos(g), sin(g)) * q * scale) - p; float m = length(w); k += max(0., dot(n, w / (m + 1e-4)) - .32) * smoothstep(R, R * .25, m); }
  o = vec4(vec3(clamp(1. - k / 18. * 2.6, 0., 1.)), 1.); }`
const LAST = `#version 300 es
precision highp float; in vec2 T; out vec4 o; uniform sampler2D color, nook, depth; uniform vec2 px, full; uniform vec4 lens; uniform float amount; float far(vec2 t){ return lens.w / (texture(depth, (floor(t / full + .25) + .5) * full).r * 2. - 1. + lens.z); }
void main(){ vec4 c = texture(color, T); if (amount == 0.) { o = c; return; } float z = far(T), s = 0., w = 0.; for (int x = -3; x <= 3; x++) for (int y = -3; y <= 3; y++) { vec2 t = T + vec2(x, y) * px; float g = exp(-abs(far(t) - z) * 4.); s += texture(nook, t).r * g; w += g; }
  float a = mix(1., s / w, amount); vec3 rgb = c.a > 0. ? c.rgb / max(c.a, 1e-4) : vec3(0.); rgb *= mix(vec3(1.), vec3(a, a, a) * vec3(1.02, 1., .985) , 1.); o = vec4(rgb * c.a, c.a); }`

let able
export const canDraw = () => { if (able === undefined) try { const g = document.createElement('canvas').getContext('webgl2'); able = !!g; g?.getExtension('WEBGL_lose_context')?.loseContext() } catch { able = false } return able }
/** Opens a 3D view. If the graphics card gives up, it is built once more, and after that shown as a plain list. */
export function safely(root, x, View, simple) {
  let it, tries = 0, closed = false
  function make() {
    root.replaceChildren()
    if (canDraw() && tries++ < 2) {
      const v = new View()
      try {
        v.open(root, x)
        it = v
        v.canvas.addEventListener('webglcontextlost', () => { if (it === v && !v.over) lost() }, { once: true })
        v.failure = lost
        v.stage.ready = () => v.wake()
        return
      } catch {
        v.close()
        root.replaceChildren()
      }
    }
    it = simple(root, x)
  }
  function lost() {
    if (closed || !it.canvas) return
    it.close()
    make()
  }
  function visibility() {
    if (!it.canvas) return
    if (document.hidden) {
      cancelAnimationFrame(it.ask)
      it.going = false
    } else it.wake()
  }
  make()
  document.addEventListener('visibilitychange',visibility)
  return {
    update(y) { x = y; it.update(y) },
    close() {
      closed = true
      document.removeEventListener('visibilitychange',visibility)
      it.close()
    },
    get view() { return it }
  }
}

export class Stage {
  constructor(canvas) {
    const g = this.g = canvas.getContext('webgl2', { alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'low-power' }); if (!g) throw Error('no 3D here'); this.canvas = canvas; this.things = new Set(); this.pics = new Map()
    try { this.main = this.program(VERT, FRAG); this.small = this.program(SMALL, '#version 300 es\nprecision lowp float; void main(){}'); this.nook = this.program(FULL, NOOK); this.last = this.program(FULL, LAST) } catch (e) { this.close(); throw e }
    this.none = g.createTexture(); g.bindTexture(g.TEXTURE_2D, this.none); g.texImage2D(g.TEXTURE_2D, 0, g.RGBA, 1, 1, 0, g.RGBA, g.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]))
    // CPU rendering uses the depth map directly, without the two full-screen passes.
    const info = g.getExtension('WEBGL_debug_renderer_info')
    const software = info && /swiftshader|llvmpipe|software/i.test(g.getParameter(info.UNMASKED_RENDERER_WEBGL))
    this.software = software; this.sharp = software ? 1 : 2; this.slow = 0; this.rest = software ? 120 : 30; this.S = software ? 1024 : 2048; this.map = g.createTexture(); g.bindTexture(g.TEXTURE_2D, this.map); g.texStorage2D(g.TEXTURE_2D, 1, g.DEPTH_COMPONENT24, this.S, this.S); for (const [k, v] of [[g.TEXTURE_MIN_FILTER, g.LINEAR], [g.TEXTURE_MAG_FILTER, g.LINEAR], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE], [g.TEXTURE_COMPARE_MODE, g.COMPARE_REF_TO_TEXTURE], [g.TEXTURE_COMPARE_FUNC, g.LEQUAL]]) g.texParameteri(g.TEXTURE_2D, k, v)
    this.mapAt = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, this.mapAt); g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, this.map, 0); g.drawBuffers([g.NONE])
    this.light = { toSun: unit([-.45, .95, .6]), sunColor: [2.2, 2.05, 1.8], sky: [.62, .68, .76], earth: [.42, .38, .34], lampColor: [0, 0, 0], lamps: [], nook: software ? 0 : .9, floor: .2 }; this.cam = { yaw: .5, pitch: .6, at: [0, 0, 0], far: 20, fov: .36 }; this.reach = 10; this.centre = [0, 0, 0]
  }
  program(a, b) { const g = this.g, p = g.createProgram(); for (const [t, s] of [[g.VERTEX_SHADER, a], [g.FRAGMENT_SHADER, b]]) { const x = g.createShader(t); g.shaderSource(x, s); g.compileShader(x); if (!g.getShaderParameter(x, g.COMPILE_STATUS)) throw Error(g.getShaderInfoLog(x)); g.attachShader(p, x) } g.linkProgram(p); if (!g.getProgramParameter(p, g.LINK_STATUS)) throw Error(g.getProgramInfoLog(p)); const u = {}; for (let i = 0; i < g.getProgramParameter(p, g.ACTIVE_UNIFORMS); i++) { const n = g.getActiveUniform(p, i).name.replace('[0]', ''); u[n] = g.getUniformLocation(p, n) } return { p, u } }
  /** Puts a shape on the graphics card. `add` shows it; one shape can be shown many times. */
  mesh(shape) { const g = this.g, a = g.createVertexArray(); g.bindVertexArray(a); const v = g.createBuffer(), i = g.createBuffer(); g.bindBuffer(g.ARRAY_BUFFER, v); g.bufferData(g.ARRAY_BUFFER, new Float32Array(shape.v), g.STATIC_DRAW); g.bindBuffer(g.ELEMENT_ARRAY_BUFFER, i); g.bufferData(g.ELEMENT_ARRAY_BUFFER, new Uint32Array(shape.i), g.STATIC_DRAW); [[3, 0], [3, 12], [4, 24], [2, 40]].forEach(([n, o], k) => { g.enableVertexAttribArray(k); g.vertexAttribPointer(k, n, g.FLOAT, false, 48, o) }); g.bindVertexArray(null); return { a, n: shape.i.length, v, i } }
  add(mesh, m = move(0, 0, 0), more = {}) { const t = { mesh, m, kind: 0, shadow: true, show: true, tone: 1, ...more }; this.things.add(t); return t }
  drop(t, free) { this.things.delete(t); if (free) this.free(t.mesh) }
  free(m) { const g = this.g; g.deleteVertexArray(m.a); g.deleteBuffer(m.v); g.deleteBuffer(m.i) }
  /** A picture from Easelbot, or something drawn by hand on a canvas. Ready or not, it can be used at once. */
  image(from, ready) {
    const g = this.g, key = typeof from === 'string' ? from : null; if (key && this.pics.has(key)) { const t = this.pics.get(key); if (t.pending && ready) t.then.push(ready); return t } const t = { tex: null, then: ready ? [ready] : [] }
    const put = s => { if (this.over) return; t.tex ??= g.createTexture(); g.bindTexture(g.TEXTURE_2D, t.tex); g.texImage2D(g.TEXTURE_2D, 0, g.SRGB8_ALPHA8 && g.RGBA, g.RGBA, g.UNSIGNED_BYTE, s); g.generateMipmap(g.TEXTURE_2D); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_MIN_FILTER, g.LINEAR_MIPMAP_LINEAR); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE); g.texParameteri(g.TEXTURE_2D, g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE); const e = g.getExtension('EXT_texture_filter_anisotropic'); if (e) g.texParameteri(g.TEXTURE_2D, e.TEXTURE_MAX_ANISOTROPY_EXT, 8); for (const f of t.then.splice(0)) f(t); this.ready?.() }
    if (key) { this.pics.set(key, t); const i = t.pending = new Image()
      i.onerror = () => { t.pending = null; t.then.length = 0 }
      i.onload = () => { t.pending = null; if (this.over) return; const w = min(1024, max(2, i.naturalWidth)), h = Math.round(w * .625), c = Object.assign(document.createElement('canvas'), { width: w, height: h }), q = c.getContext('2d'), k = max(w / i.naturalWidth, h / i.naturalHeight); q.fillStyle = '#fff'; q.fillRect(0, 0, w, h); q.imageSmoothingQuality = 'high'; q.drawImage(i, (w - i.naturalWidth * k) / 2, 0, i.naturalWidth * k, i.naturalHeight * k); put(c) }; i.src = key } else put(from); t.put = put; return t
  }
  resize() {
    const g = this.g, c = this.canvas, k = min(this.sharp, devicePixelRatio || 1), w = max(2, Math.round(c.clientWidth * k)), h = max(2, Math.round(c.clientHeight * k)); if (c.width === w && c.height === h && this.soft) return; c.width = w; c.height = h
    for (const x of this.soft || []) x.t ? g.deleteTexture(x.t) : x.r ? g.deleteRenderbuffer(x.r) : g.deleteFramebuffer(x.f); const keep = this.soft = [], tex = (kind, w, h) => { const t = g.createTexture(); g.bindTexture(g.TEXTURE_2D, t); g.texStorage2D(g.TEXTURE_2D, 1, kind, w, h); const f = kind === g.DEPTH_COMPONENT24 ? g.NEAREST : g.LINEAR; for (const [a, b] of [[g.TEXTURE_MIN_FILTER, f], [g.TEXTURE_MAG_FILTER, f], [g.TEXTURE_WRAP_S, g.CLAMP_TO_EDGE], [g.TEXTURE_WRAP_T, g.CLAMP_TO_EDGE]]) g.texParameteri(g.TEXTURE_2D, a, b); keep.push({ t }); return t }, room = () => { const f = g.createFramebuffer(); g.bindFramebuffer(g.FRAMEBUFFER, f); keep.push({ f }); return f }
    const many = min(4, g.getParameter(g.MAX_SAMPLES)), part = (kind, at) => { const r = g.createRenderbuffer(); g.bindRenderbuffer(g.RENDERBUFFER, r); g.renderbufferStorageMultisample(g.RENDERBUFFER, many, kind, w, h); g.framebufferRenderbuffer(g.FRAMEBUFFER, at, g.RENDERBUFFER, r); keep.push({ r }) }
    this.raw = room(); part(g.RGBA8, g.COLOR_ATTACHMENT0); part(g.DEPTH_COMPONENT24, g.DEPTH_ATTACHMENT)
    if (this.software) return
    this.colorT = tex(g.RGBA8, w, h); this.depthT = tex(g.DEPTH_COMPONENT24, w, h); this.clean = room(); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.colorT, 0); g.framebufferTexture2D(g.FRAMEBUFFER, g.DEPTH_ATTACHMENT, g.TEXTURE_2D, this.depthT, 0)
    this.nw = Math.ceil(w / 2); this.nh = Math.ceil(h / 2); this.nookT = tex(g.RGBA8, this.nw, this.nh); this.nookAt = room(); g.framebufferTexture2D(g.FRAMEBUFFER, g.COLOR_ATTACHMENT0, g.TEXTURE_2D, this.nookT, 0)
  }
  /** Gives a slower computer less to draw: first fewer pixels, then no soft corners. `gap` is the time between two moving pictures. */
  feel(gap) { if (gap > 3000) return; this.slow = this.slow * .92 + (gap > 27 ? gap > 110 ? .4 : .08 : 0); if (this.slow < .7) return; this.slow = 0; if (this.sharp > 1) this.sharp = this.sharp > 1.5 && gap < 60 ? 1.5 : 1; else if (this.light.nook) this.light.nook = 0; else if (this.sharp > .7) this.sharp = .7; else this.rest = gap > 60 ? 500 : 60 }
  eye() { const c = this.cam; return [c.at[0] + sin(c.yaw) * cos(c.pitch) * c.far, c.at[1] + sin(c.pitch) * c.far, c.at[2] + cos(c.yaw) * cos(c.pitch) * c.far] }
  aim() { const c = this.cam, e = this.eye(), w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1; this.near = max(.5, c.far - this.reach * 1.7 - 4); this.end = c.far + this.reach * 1.9 + 6; this.view = mul(lens(c.fov, w / h, this.near, this.end), lookAt(e, c.at)); return e }
  /** Where something in the room is on the screen, in pixels of the canvas. */
  spot(p) { const q = point(this.view, p); return [(q[0] * .5 + .5) * this.canvas.clientWidth, (.5 - q[1] * .5) * this.canvas.clientHeight, q[3]] }
  /** How far away the camera has to be so all these places fit, with room left over at the edges (in pixels). */
  fit(points, pad = { l: 20, r: 20, t: 20, b: 20 }) {
    const c = this.cam, w = this.canvas.clientWidth || 1, h = this.canvas.clientHeight || 1; let near = 3, far = 400; const ok = d => { c.far = d; this.aim(); let l = 1e9, r = -1e9, t = 1e9, b = -1e9; for (const p of points) { const [x, y] = this.spot(p); l = min(l, x); r = max(r, x); t = min(t, y); b = max(b, y) } return { fits: r - l <= w - pad.l - pad.r && b - t <= h - pad.t - pad.b, dx: (l + r) / 2 - (pad.l + (w - pad.l - pad.r) / 2), dy: (t + b) / 2 - (pad.t + (h - pad.t - pad.b) / 2) } }
    for (let k = 0; k < 3; k++) { near = 3; far = 400; for (let i = 0; i < 24; i++) { const m = (near + far) / 2; ok(m).fits ? far = m : near = m } const { dx, dy } = ok(far), per = 2 * tan(c.fov / 2) * c.far / h; c.at = [c.at[0] + dx * per * cos(c.yaw), c.at[1] - dy * per * cos(c.pitch) * .9, c.at[2] - dx * per * sin(c.yaw)] } this.aim(); return { at: [...c.at], far: c.far }
  }
  draw() {
    const g = this.g, L = this.light; this.resize(); const e = this.aim(), k = L.toSun, R = this.reach, C = this.centre, sun = mul(flat(-R, R, -R, R, 1, 30 + R * 2.4), lookAt([C[0] + k[0] * (R * 1.2 + 15), C[1] + k[1] * (R * 1.2 + 15), C[2] + k[2] * (R * 1.2 + 15)], C)), list = [...this.things].filter(t => t.show), one = (t, u) => { g.uniformMatrix4fv(u.model, false, t.m); g.bindVertexArray(t.mesh.a); g.drawElements(g.TRIANGLES, t.mesh.n, g.UNSIGNED_INT, 0) }
    g.enable(g.DEPTH_TEST); g.depthMask(true); g.disable(g.BLEND); g.bindFramebuffer(g.FRAMEBUFFER, this.mapAt); g.viewport(0, 0, this.S, this.S); g.clear(g.DEPTH_BUFFER_BIT); g.enable(g.POLYGON_OFFSET_FILL); g.polygonOffset(1.5, 3); g.useProgram(this.small.p); g.uniformMatrix4fv(this.small.u.sun, false, sun); for (const t of list) if (t.shadow) one(t, this.small.u); g.disable(g.POLYGON_OFFSET_FILL)
    const { p, u } = this.main; g.bindFramebuffer(g.FRAMEBUFFER, this.raw); g.viewport(0, 0, this.canvas.width, this.canvas.height); g.clearColor(0, 0, 0, 0); g.clear(g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT); g.useProgram(p); g.uniformMatrix4fv(u.view, false, this.view); g.uniformMatrix4fv(u.sun, false, sun); g.uniform3fv(u.eye, e); for (const n of ['toSun', 'sunColor', 'sky', 'earth', 'lampColor']) g.uniform3fv(u[n], L[n]); const lamps = L.lamps.slice(0, 14); g.uniform1i(u.lampCount, lamps.length); if (lamps.length) g.uniform4fv(u.lamps, lamps.flat()); g.uniform1f(u.texel, this.software ? 0 : 1 / this.S); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, this.map); g.uniform1i(u.dark, 0); g.uniform1i(u.pic, 1); g.activeTexture(g.TEXTURE1)
    for (const t of list.sort((a, b) => (a.kind === 2 || a.alpha < 1 ? 1 : 0) - (b.kind === 2 || b.alpha < 1 ? 1 : 0))) { const clear = t.kind === 2 || t.alpha < 1; clear ? g.enable(g.BLEND) : g.disable(g.BLEND); if (clear) g.blendFuncSeparate(g.SRC_ALPHA, g.ONE_MINUS_SRC_ALPHA, g.ONE, g.ONE_MINUS_SRC_ALPHA); g.depthMask(!clear); g.uniform1f(u.kind, t.kind); g.uniform1f(u.alpha, t.kind === 2 ? L.floor : t.alpha ?? 1); const c = t.tone; typeof c === 'number' ? g.uniform3f(u.tone, c, c, c) : g.uniform3fv(u.tone, c); g.bindTexture(g.TEXTURE_2D, t.pic?.tex || this.none); one(t, u) } g.depthMask(true); g.disable(g.BLEND)
    const W = this.canvas.width, H = this.canvas.height; g.bindFramebuffer(g.READ_FRAMEBUFFER, this.raw); if (this.software) {
      g.bindFramebuffer(g.DRAW_FRAMEBUFFER, null)
      g.blitFramebuffer(0,0,W,H,0,0,W,H,g.COLOR_BUFFER_BIT,g.NEAREST)
      return
    }
    g.bindFramebuffer(g.DRAW_FRAMEBUFFER, this.clean); g.blitFramebuffer(0, 0, W, H, 0, 0, W, H, g.COLOR_BUFFER_BIT | g.DEPTH_BUFFER_BIT, g.NEAREST); g.disable(g.DEPTH_TEST); g.bindVertexArray(null)
    const n = this.near, f = this.end, a = (f + n) / (n - f), b = 2 * f * n / (n - f), v = tan(this.cam.fov / 2); if (L.nook) { g.bindFramebuffer(g.FRAMEBUFFER, this.nookAt); g.viewport(0, 0, this.nw, this.nh); g.useProgram(this.nook.p); g.activeTexture(g.TEXTURE0); g.bindTexture(g.TEXTURE_2D, this.depthT); g.uniform1i(this.nook.u.depth, 0); g.uniform4f(this.nook.u.lens, v * W / H, v, a, b); g.uniform2f(this.nook.u.px, 1 / W, 1 / H); g.drawArrays(g.TRIANGLES, 0, 3) }
    g.bindFramebuffer(g.FRAMEBUFFER, null); g.viewport(0, 0, W, H); g.clear(g.COLOR_BUFFER_BIT); g.useProgram(this.last.p); [[this.colorT, 'color'], [this.nookT, 'nook'], [this.depthT, 'depth']].forEach(([t, name], i) => { g.activeTexture(g.TEXTURE0 + i); g.bindTexture(g.TEXTURE_2D, t); g.uniform1i(this.last.u[name], i) }); g.uniform2f(this.last.u.px, 1 / this.nw, 1 / this.nh); g.uniform2f(this.last.u.full, 1 / W, 1 / H); g.uniform4f(this.last.u.lens, v * W / H, v, a, b); g.uniform1f(this.last.u.amount, L.nook); g.drawArrays(g.TRIANGLES, 0, 3)
  }
  // Screens change throughout a run. Keep only the textures still on display.
  retain(shots) {
    for (const [key, t] of this.pics) if (!shots.has(key)) {
      if (t.pending) { t.pending.onload = t.pending.onerror = null; t.pending.removeAttribute('src') }
      t.then.length = 0
      if (t.tex) this.g.deleteTexture(t.tex)
      this.pics.delete(key)
    }
  }
  close() {
    this.over = true
    this.ready = null
    this.retain(new Set())
    this.things.clear()
    if (!this.g.isContextLost()) this.g.getExtension('WEBGL_lose_context')?.loseContext()
  }
}
