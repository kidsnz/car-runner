import * as THREE from 'three';
import { LOOP } from '../bend.js';
import { DIVE, WHIRL } from '../river-run.js';

// 海の中（川の近道）。潜水艦で s=0 から入り、END まで走って水面へ戻る
// 並びは「全体を 205」とした目盛りで書き、S() で実際の長さに合わせる（近道の長さが変わっても、出口の光が終わりに来る）
//     0〜 60  珊瑚の森。大きな二枚貝
//    60〜112  右に沈没船と宝箱、左に魚の群れの渦
//   120〜172  沈んだ神殿。柱とアーチをくぐる
//   172〜260  明るい砂地と海藻の林。205 で水面の光へ
//   260〜     遠くに見えるだけの珊瑚
// 景色は 40 m ごとに1つの形へまとめ、1つの材料で描く（光の網目・揺れ・霞はその材料の中）
const END = WHIRL.len / DIVE.ratio, S = (s) => (s * END) / 205;
const CHUNK = 40, BACK = 14, SEE = 158, TOP = 27; // TOP = 水面の高さ
const HAZE = '#0e659b';
const SKY = [[0, HAZE], [0.13, '#1b86b6'], [0.34, '#52bdd4'], [1, '#d8fff6']];
const P = {
  pink: ['#8f2a68', '#f2568f', '#ffc6d6'], orange: ['#a8401f', '#f5782f', '#ffd29a'], purple: ['#43308f', '#8f5ce0', '#dfbcff'],
  yellow: ['#9b6c18', '#efb631', '#fff0ac'], teal: ['#0f5f6c', '#25b7aa', '#b8fff0'], red: ['#7d1f38', '#e2404e', '#ffb09a'],
};
const REEF = [P.pink, P.orange, P.purple, P.yellow, P.pink, P.orange, P.purple, P.red, P.teal];
const ROCK = ['#355a6c', '#4a7482', '#6b959a'], STONE = ['#7fa6a4', '#a9c8bd', '#d3e5d2', '#5d8890'], WOOD = ['#4a3327', '#6b4a34', '#87603f', '#a07a50', '#2e2420', '#ffb84d', '#e9dfc4'];

const mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrap = (s) => ((s % LOOP) + LOOP) % LOOP;
const hash = (a, b) => { let h = Math.imul(a, 374761393) ^ Math.imul(b + 91, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, s, cell) { // 1周でつながる、なめらかなでこぼこ（-1〜1）
  const n = LOOP / cell, X = x / cell, S = wrap(s) / cell, ix = Math.floor(X), is = Math.floor(S), f = (t) => t * t * (3 - 2 * t), u = f(X - ix), v = f(S - is);
  const at = (a, b) => hash(ix + a, (is + b) % n);
  return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v) * 2 - 1;
}
const height = (x, s) => { // 海の底。走る所は平ら
  const a = Math.abs(x), bank = a - 6.5;
  return bank <= 0 ? 0 : noise(x, s, 12) * 0.8 * Math.min(1, bank / 7) + bank * 0.05 + ease(26, 62, a) * (11 + noise(x, s, 40) * 7);
};

// ---------- 形を作る道具。頂点ごとに tone（色の段 0〜1）・glow（自分で光る）・sway（揺れる幅） ----------
const val = (q, p, i) => (typeof q === 'function' ? q(p, i) : Array.isArray(q) ? q[i % 3] : q);
class Form {
  constructor() { this.p = []; this.a = []; }
  tri(a, b, c, t = 0.5, g = 0, w = 0) { [a, b, c].forEach((v, i) => { this.p.push(v[0], v[1], v[2]); this.a.push(val(t, v, i), val(g, v, i), val(w, v, i)); }); return this; }
  quad(a, b, c, d, t, g, w) { return this.tri(a, b, c, t, g, w).tri(a, c, d, t, g, w); }
  /** 輪をつないだ筒 */
  loft(rings, t, g, w, closed = true) {
    for (let j = 0; j < rings.length - 1; j++) { const n = rings[j].length; for (let i = 0; i < (closed ? n : n - 1); i++) { const k = (i + 1) % n, T = typeof t === 'function' && t.length > 1 ? t(null, j, i) : t; this.quad(rings[j][i], rings[j][k], rings[j + 1][k], rings[j + 1][i], T, g, w); } }
    return this;
  }
  tube(path, radius, n, t, g, w) { // 太さが変わる枝。向きは大まかでよい
    const up = new THREE.Vector3(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3();
    return this.loft(path.map((p, j) => {
      const a = path[Math.max(0, j - 1)], b = path[Math.min(path.length - 1, j + 1)]; q.setFromUnitVectors(Y, up.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize());
      const r = typeof radius === 'function' ? radius(j / (path.length - 1)) : radius;
      return Array.from({ length: n }, (_, i) => { const e = (i / n) * Math.PI * 2; v.set(Math.cos(e) * r, 0, Math.sin(e) * r).applyQuaternion(q); return [v.x + p[0], v.y + p[1], v.z + p[2]]; });
    }), t, g, w);
  }
  geo(g, t, { at = [0, 0, 0], rot = [0, 0, 0], size = [1, 1, 1] } = {}, glow = 0, w = 0) {
    const n = g.index ? g.toNonIndexed() : g.clone(); n.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...size)));
    const q = n.attributes.position, v = (i) => [q.getX(i), q.getY(i), q.getZ(i)];
    for (let i = 0; i < q.count; i += 3) this.tri(v(i), v(i + 1), v(i + 2), typeof t === 'function' && t.length > 1 ? t(null, i / 3) : t, glow, w);
    return this;
  }
}
const C = new THREE.Color(), D = new THREE.Color();
const shade = (list, t, out) => { const k = Math.min(0.9999, Math.max(0, t)) * (list.length - 1), i = Math.floor(k); return out.copy(list[i]).lerp(list[Math.min(list.length - 1, i + 1)], k - i); };
const cols = new Map(), paint = (list) => { const key = list.join(); if (!cols.has(key)) cols.set(key, list.map((c) => new THREE.Color(c))); return cols.get(key); };
class Heap { // 置いた形をまとめて1つの geometry にする
  constructor() { this.pos = []; this.col = []; this.fx = []; }
  add(form, m, colors, k = 1, dim = 1) {
    const v = new THREE.Vector3(), list = paint(colors);
    for (let i = 0, n = form.p.length / 3; i < n; i++) { v.fromArray(form.p, i * 3).applyMatrix4(m); this.pos.push(v.x, v.y, v.z); shade(list, form.a[i * 3], C).multiplyScalar(dim); this.col.push(C.r, C.g, C.b); this.fx.push(form.a[i * 3 + 1], form.a[i * 3 + 2] * k); }
  }
  done() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute('fx', new THREE.Float32BufferAttribute(this.fx, 2));
    g.computeVertexNormals(); g.computeBoundingSphere(); return g;
  }
}
const one = (form, colors) => { const h = new Heap(); h.add(form, new THREE.Matrix4(), colors); return h.done(); };

// ---------- 光の網目の絵（つなぎ目なし）。2枚を別々に流して重ね、暗いほうを取る ----------
function netTexture(size = 192, cells = 7) {
  const data = new Uint8Array(size * size * 4), px = (i, j) => [i + hash((i + cells) % cells + 300, (j + cells) % cells), j + hash((i + cells) % cells + 500, (j + cells) % cells)];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / size) * cells, v = (y / size) * cells, iu = Math.floor(u), iv = Math.floor(v); let a = 9, b = 9;
    for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const [p, q] = px(iu + i, iv + j), d = Math.hypot(p - u, q - v); if (d < a) { b = a; a = d; } else if (d < b) b = d; }
    const k = Math.max(0, 1 - (b - a) * 1.5) ** 2.2, o = (y * size + x) * 4; data[o] = data[o + 1] = data[o + 2] = k * 255; data[o + 3] = 255;
  }
  const t = new THREE.DataTexture(data, size, size); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const rgb = (c) => { const q = new THREE.Color(c); return `vec3(${q.r.toFixed(4)},${q.g.toFixed(4)},${q.b.toFixed(4)})`; };
const HAZE_GLSL = `vec3 seaHaze(float e){ vec3 c = ${rgb(SKY[0][1])}; ${SKY.slice(1).map(([h, c], i) => `c = mix(c, ${rgb(c)}, clamp((e - ${SKY[i][0].toFixed(3)}) / ${(h - SKY[i][0]).toFixed(3)}, 0., 1.));`).join(' ')} return c; }`;

const shared = { time: { value: 0 }, here: { value: 0 }, exit: { value: 0 }, net: { value: null }, px: { value: 500 } };
/** 海の中の材料。mode：sway = 海藻や珊瑚、swim = 魚（横にくねる）、flap = クジラ・カメ・エイ（上下） */
function seaMaterial(mode, rate = 1, wave = 0.2, glow = 0.16) {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide });
  const move = {
    sway: 'vec3 w0 = (modelMatrix * vec4(transformed, 1.)).xyz; float sk = w0.z - here; transformed.x += fx.y * (sin(time * 1.15 + sk * .3 + w0.y * .32) + .35 * sin(time * 2.1 + w0.x + w0.y * .6)); transformed.z += fx.y * .5 * sin(time * .9 + w0.x * .7 + w0.y * .3);',
    swim: `transformed.x += fx.y * sin(time * ${rate.toFixed(2)} + position.z * ${wave.toFixed(2)} + instanceMatrix[3].y * 3.);`,
    flap: `transformed.y += fx.y * sin(time * ${rate.toFixed(2)} - position.z * ${wave.toFixed(2)} + instanceMatrix[0].x * 3.);`,
  }[mode];
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 fx; varying float vGlow; varying vec3 vSea; uniform float time, here;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n vGlow = fx.x; ${move}`)
      .replace('#include <project_vertex>', '#include <project_vertex>\n vec4 sea = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n sea = instanceMatrix * sea;\n#endif\n vSea = (modelMatrix * sea).xyz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying float vGlow; varying vec3 vSea; uniform float time, here, exit; uniform sampler2D net; ${HAZE_GLSL}`)
      .replace('#include <opaque_fragment>', /* glsl */`
        vec3 up = inverseTransformDirection(normal, viewMatrix);
        vec2 q = vec2(vSea.x, vSea.z - here) + vSea.y * vec2(.35, .2);
        float n1 = texture2D(net, q * .052 + vec2(time * .021, time * .013)).r, n2 = texture2D(net, q * .067 + vec2(.37 - time * .017, time * .019)).r;
        float web = min(n1, n2) * 1.55 * smoothstep(-.15, .75, up.y) * (1. - smoothstep(45., 120., -vSea.z));
        float out1 = smoothstep(70., 0., abs(vSea.z - here + ${(END + 8).toFixed(1)})) * exit;
        outgoingLight += diffuseColor.rgb * (vGlow + ${glow.toFixed(2)} + web * vec3(.75, 1.15, 1.) * (1. + out1 * .6) + out1 * vec3(.2, .34, .28));
        float far = smoothstep(12., 158., length(vSea - cameraPosition));
        outgoingLight = mix(outgoingLight, seaHaze(normalize(vSea - cameraPosition).y), 1. - pow(1. - far, 1.25));
        #include <opaque_fragment>`).replace('#include <fog_fragment>', '');
  };
  m.customProgramCacheKey = () => `sea-${mode}-${rate}-${wave}-${glow}`;
  return m;
}

// ---------- 珊瑚・海藻・岩の型 ----------
function reefForms(rnd) {
  const r = (a, b) => a + (b - a) * rnd(), F = {};
  const tone = (top) => (p) => Math.min(1, Math.max(0, p[1] / top)), lit = (top, k = 0.35) => (p) => k * ease(0.55, 1, p[1] / top);
  const branch = () => { // 枝珊瑚
    const f = new Form();
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + r(-0.3, 0.3), l = r(0.3, 0.5), h = r(0.65, 1), c = Math.cos(a), s = Math.sin(a), mid = [c * l * 0.55, h * 0.45, s * l * 0.55];
      f.tube([[c * 0.06, -0.1, s * 0.06], mid, [c * l, h, s * l]], (k) => 0.085 - 0.06 * k, 4, tone(1), lit(1));
      for (const q of [-1, 1]) f.tube([mid, [mid[0] + Math.cos(a + q) * 0.22, h * 0.45 + r(0.22, 0.38), mid[2] + Math.sin(a + q) * 0.22]], (k) => 0.05 - 0.035 * k, 3, tone(1), lit(1)); }
    return f;
  };
  F.branch = [branch(), branch()];
  const tubes = () => { const f = new Form(); // 筒の海綿
    for (let i = 0; i < 5; i++) { const a = i * 1.57, l = i ? 0.25 : 0, h = i ? r(0.45, 0.85) : 1, x = Math.cos(a) * l, z = Math.sin(a) * l, ring = (R, y) => Array.from({ length: 6 }, (_, k) => [x * (1 + y * 0.3) + Math.cos(k * 1.0472) * R, y, z * (1 + y * 0.3) + Math.sin(k * 1.0472) * R]);
      f.loft([ring(0.09, -0.1), ring(0.13, h * 0.8), ring(0.17, h)], (p) => 0.15 + 0.85 * p[1]); f.loft([ring(0.17, h), ring(0.1, h - 0.12)], 0.05); }
    return f; };
  F.tubes = [tubes()];
  { const f = new Form(); // 皿珊瑚：三段
    for (const [y, R, x] of [[0.45, 0.62, 0], [0.72, 0.44, 0.12], [0.95, 0.28, -0.05]]) { const ring = (k, h) => Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * 6.283, q = R * k * (i % 2 ? 1 : 0.9); return [x + Math.cos(a) * q, h, Math.sin(a) * q]; });
      f.loft([ring(0.15, y - 0.16), ring(1, y), ring(0.1, y + 0.02)], (_, j) => [0.1, 0.72][j], 0.05); f.loft([ring(0.97, y + 0.005), ring(1.02, y - 0.03)], 1, 0.3); }
    f.tube([[0, -0.1, 0], [0.05, 0.9, 0]], 0.1, 5, 0.1); F.table = [f]; }
  { const g = new THREE.IcosahedronGeometry(0.5, 1), f = new Form(); // 丸い脳珊瑚
    f.geo(g, (_, i) => (hash(i, 5) < 0.42 ? 0.25 : 0.62), { at: [0, 0.14, 0], size: [1, 0.8, 1] }, 0.04); F.brain = [f]; }
  { const f = new Form(), N = 9, K = 4, at = (i, j) => { const a = mix(-1.15, 1.15, i / N), l = 0.14 + (j / K) * (0.86 - Math.abs(i / N - 0.5) * 0.25); return [Math.sin(a) * l, Math.cos(a) * l, 0.06 * Math.sin(i * 1.7 + j)]; }; // うちわ珊瑚（すき間のある網）
    for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) { const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), m = (p, q, k) => p.map((v, n) => mix(v, q[n], k)), T = (p) => Math.hypot(p[0], p[1]), W = (p) => 0.05 * p[1];
      f.quad(a, m(a, b, 0.28), m(d, c, 0.28), d, T, 0.1, W); f.quad(m(d, c, 0.1), m(d, c, 0.95), m(d, c, 0.95).map((v, n) => v * (n < 2 ? 0.94 : 1)), m(d, c, 0.1).map((v, n) => v * (n < 2 ? 0.94 : 1)), T, 0.15, W); }
    f.tube([[0, -0.15, 0], [0, 0.2, 0]], 0.05, 4, 0); F.fan = [f]; }
  { const f = new Form(); // いそぎんちゃく
    f.geo(new THREE.CylinderGeometry(0.34, 0.24, 0.4, 8, 1, true), 0.3, { at: [0, 0.18, 0] });
    for (let i = 0; i < 13; i++) { const a = i * 2.4, l = 0.1 + 0.05 * Math.sqrt(i), c = Math.cos(a), s = Math.sin(a), k = 1 + i * 0.07; f.tube([[c * l, 0.34, s * l], [c * l * 1.5 * k, 0.72, s * l * 1.5 * k], [c * l * 1.9 * k, 0.9, s * l * 1.9 * k]], (q) => 0.05 - 0.022 * q, 3, (p) => ease(0.3, 0.9, p[1]), (p) => 0.5 * ease(0.6, 0.9, p[1]), (p) => 0.12 * ease(0.34, 0.9, p[1])); }
    F.anemone = [f]; }
  const rock = (q, fine) => { const g = new THREE.IcosahedronGeometry(0.5, fine), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 0.78 + 0.42 * hash(Math.round(p.getX(i) * 90) + q, Math.round(p.getY(i) * 90 + p.getZ(i) * 700)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } return new Form().geo(g, (_, i) => hash(i, q), { at: [0, 0.3, 0] }); };
  F.rock = [rock(1, 0), rock(7, 1), rock(4, 0)];
  const kelp = () => { const f = new Form(), N = 7, a0 = r(0, 6), at = (k) => [Math.sin(k * 3 + a0) * 0.045, k, Math.cos(k * 2.4 + a0) * 0.04], T = (p) => 0.1 + 0.9 * p[1], W = (p) => 0.9 * p[1] ** 1.4; // 高さ1。幅は置くときに決める
    for (let i = 0; i < N; i++) { const a = at(i / N), b = at((i + 1) / N), w = 0.045 * (1 - i / N * 0.6), v = 0.045 * (1 - (i + 1) / N * 0.6); f.quad([a[0] - w, a[1], a[2]], [a[0] + w, a[1], a[2]], [b[0] + v, b[1], b[2]], [b[0] - v, b[1], b[2]], T, 0.08, W);
      for (const q of [-1, 1]) { const l = r(0.16, 0.3), y = b[1] - r(0, 0.06); f.tri([b[0], y, b[2]], [b[0] + q * l * 0.55, y + 0.075, b[2] + 0.05], [b[0] + q * l, y + 0.015, b[2] + 0.09], T, 0.1, W); f.tri([b[0], y, b[2]], [b[0] + q * l, y + 0.015, b[2] + 0.09], [b[0] + q * l * 0.5, y - 0.035, b[2] + 0.02], T, 0.02, W); } }
    return f; };
  F.kelp = [kelp(), kelp(), kelp()];
  { const f = new Form(); for (let i = 0; i < 7; i++) { const a = i * 0.9, x = Math.cos(a) * 0.2, z = Math.sin(a) * 0.2, h = r(0.55, 1); f.tri([x - 0.05, -0.05, z], [x + 0.05, -0.05, z + 0.03], [x * 2, h, z * 2], (p) => p[1], 0.08, (p) => 0.18 * p[1]); } F.grass = [f]; } // 草
  { const f = new Form(); for (let i = 0; i < 10; i++) { const a = (i * Math.PI) / 5, b = a + Math.PI / 5, p = (e, k) => [Math.cos(e) * k, 0, Math.sin(e) * k]; f.tri([0, 0.12, 0], p(a, i % 2 ? 0.2 : 0.5), p(b, i % 2 ? 0.5 : 0.2), [1, 0.4, 0.4], 0.25); } F.star = [f]; } // ひとで
  { const f = new Form(), N = 7; for (let i = 0; i < N; i++) { const a = mix(-1.2, 1.2, i / N), b = mix(-1.2, 1.2, (i + 1) / N), m = (a + b) / 2; f.tri([0, 0, 0.35], [Math.sin(a) * 0.5, 0, 0.35 - Math.cos(a) * 0.8], [Math.sin(m) * 0.56, 0.05, 0.35 - Math.cos(m) * 0.88], [0.2, 0.8, 1], 0.3); f.tri([0, 0, 0.35], [Math.sin(m) * 0.56, 0.05, 0.35 - Math.cos(m) * 0.88], [Math.sin(b) * 0.5, 0, 0.35 - Math.cos(b) * 0.8], [0.1, 0.7, 0.5], 0.3); } F.shell = [f]; } // 貝
  return F;
}

// 大きな二枚貝。口は +x（置くときに道へ向ける）
function clamForm() {
  const f = new Form(), N = 20, K = 5, lip = (i) => (i % 2 ? 1 : 0.88);
  const at = (i, j, side, open) => { const a = mix(-1.45, 1.45, i / N), k = j / K, R = 2.3 * k * lip(i) * (1 - 0.12 * Math.abs(a)), dome = Math.sin(k * Math.PI * 0.62) * 0.95 + (i % 2 ? 0.16 * k : 0), x = Math.cos(a) * R, z = Math.sin(a) * R * 1.25, y = side * dome, c = Math.cos(open), s = Math.sin(open); return [x * c - y * s - 1.1, x * s + y * c + 1.0, z]; };
  for (const [side, open] of [[-1, 0.12], [1, 0.98]]) for (let i = 0; i < N; i++) for (let j = 0; j < K; j++) {
    const q = [at(i, j, side, open), at(i + 1, j, side, open), at(i + 1, j + 1, side, open), at(i, j + 1, side, open)];
    f.quad(...q, j === K - 1 ? 0.42 : (i >> 1) % 2 ? 0.2 : 0.3, 0.06);
    if (j) f.quad(...q.map((p) => [p[0], p[1] - side * 0.13, p[2]]), j === K - 1 ? 0.62 : j === 1 ? 0.95 : 0.78, j === K - 1 ? 0.55 : 0.25);
  }
  return f.geo(new THREE.IcosahedronGeometry(0.62, 1), 1, { at: [-0.05, 1.3, 0] }, 0.12); // 真珠
}
const CLAM = ['#6c5f7d', '#a596ad', '#d8c8cf', '#2f6fe0', '#5a46d8', '#e88fd0', '#f6d9e6'];

// 沈没船。へさきは -z、道（-x の側）の船腹が割れて、肋骨と中の光が見える
function shipForm() {
  const f = new Form(), N = 14, at = (i) => mix(-16, 15, i / N), W = (k) => (k + 0.01) / (WOOD.length - 1);
  const beam = (z) => (z < 0 ? 4.5 * (1 - (-z / 16.4) ** 2.4) ** 0.75 : 4.5 - 1.3 * (z / 15) ** 2), deck = (z) => 5.6 + (z < 0 ? 2.6 * (z / 16) ** 2 : 2.2 * (z / 15) ** 2), keel = (z) => (z < -9 ? 2.6 * ((-z - 9) / 7) ** 2 : 0);
  const sec = (z, side, k = 1) => { const b = beam(z) * k, d = deck(z), e = keel(z), h = d - e; return [[0, e], [b * 0.62, e + h * 0.13], [b * 0.93, e + h * 0.4], [b, e + h * 0.68], [b * 0.95, d]].map(([x, y]) => [side * x, y, z]); };
  const gone = (i, j) => (i >= 5 && i <= 8 && j >= 1 && j <= 2) || (i === 4 && j === 2) || (i === 9 && j === 1) || (i === 7 && j === 3);
  for (const side of [-1, 1]) for (let i = 0; i < N; i++) { const a = sec(at(i), side), b = sec(at(i + 1), side);
    for (let j = 0; j < 4; j++) { if (side < 0 && gone(i, j)) continue; for (let h = 0; h < 2; h++) { const m = (p, q, k) => p.map((v, n) => mix(v, q[n], k)), lo = h / 2, hi = (h + 1) / 2; f.quad(m(a[j], a[j + 1], lo), m(b[j], b[j + 1], lo), m(b[j], b[j + 1], hi), m(a[j], a[j + 1], hi), W(j === 3 && h ? 3 : Math.floor(hash(i * 2 + h, j + side * 9) * 3)), 0.04); } }
    const rail = (k) => [b[4], a[4]].map((p) => [p[0], p[1] + k, p[2]]); f.quad(a[4], b[4], ...rail(0.8), W(hash(i, 77) < 0.3 ? 4 : 2)); } // へり
  for (let i = 2; i <= 11; i++) for (const side of [-1, 1]) f.tube(sec(at(i), side, 0.96), 0.17, 4, W(side < 0 ? 3 : 1), 0.06); // 肋骨
  for (let i = 1; i < N; i++) if (i !== 6 && i !== 7) { const a = at(i), b = at(i + 1), q = (z, x) => [x * beam(z) * 0.94, deck(z) - 0.35, z]; for (let j = 0; j < 4; j++) if (hash(i, j + 40) > 0.12) f.quad(q(a, j / 2 - 1), q(a, j / 2 - 0.5), q(b, j / 2 - 0.5), q(b, j / 2 - 1), W(1 + Math.floor(hash(i, j) * 3)), 0.03); } // 甲板
  const box = (x, y, z, w, h, d, k, g = 0, rot) => f.geo(new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0), W(k), { at: [x, y, z], rot }, g);
  box(0, 7, 11.6, 6.6, 2.6, 6.4, 1); box(0, 9.6, 11.6, 7.2, 0.35, 7, 3); box(0, 9.9, 13.2, 5.4, 1.5, 3, 2); box(0, 11.4, 13.2, 6, 0.3, 3.5, 3); // 船尾のやぐら
  for (const z of [9.6, 11.6, 13.6]) for (const s of [-1, 1]) { box(s * 3.3, 7.7, z, 0.14, 1.2, 1, 3); box(s * 3.36, 7.85, z, 0.14, 0.9, 0.7, 5, 0.7); } // 窓の灯り
  f.geo(new THREE.IcosahedronGeometry(1.5, 1), W(5), { at: [-0.6, 1.5, 1], size: [1.3, 0.7, 1.8] }, 0.75); // 船の中の金
  const mast = (z, h, top, lean) => { const y0 = deck(z) - 1; f.tube([[0, y0, z], [lean * 0.5, y0 + h * 0.5, z], [lean, y0 + h, z]], (k) => 0.36 - 0.2 * k, 6, W(2)); for (const [k, w] of top) { const x = lean * k, y = y0 + h * k; f.tube([[x - w, y - 0.25, z - 0.3], [x, y, z - 0.3], [x + w, y + 0.3, z - 0.3]], 0.13, 4, W(3)); } return y0; };
  mast(-7, 12, [[0.55, 4], [0.84, 2.8]], -0.5); mast(2, 15, [[0.5, 4.8], [0.78, 3.4]], -0.9); mast(9, 5, [], 0.5);
  const sail = (z, y, w, h) => { const n = 5; for (let i = 0; i < n; i++) { const a = mix(-w, w, i / n), b = mix(-w, w, (i + 1) / n), q = (p) => 0.35 * ease(0, h, y - p[1]), l = h * (0.45 + 0.55 * hash(i, z + 60)), m = h * (0.45 + 0.55 * hash(i + 1, z + 60)); f.tri([a, y, z], [b, y, z], [b, y - m, z + 0.5], W(6), 0.05, q); if (hash(i, z + 90) > 0.25) f.tri([a, y, z], [b, y - m, z + 0.5], [a, y - l, z + 0.5], W(6), 0.0, q); } };
  sail(-7.3, 11.6, 3.7, 4.4); sail(1.7, 12.1, 4.4, 5);
  f.tube([[0, 7.4, -14.5], [0, 9.6, -21]], (k) => 0.3 - 0.18 * k, 5, W(3)); // へさきの棒
  for (const [a, b] of [[[-0.5, 17.5, -7], [0, 9.4, -20.5]], [[-0.9, 19, 2], [-0.5, 17.5, -7]], [[-0.9, 19, 2], [0, 11.6, 13]]]) f.tube([a, a.map((v, i) => mix(v, b[i], 0.5) - (i === 1 ? 0.8 : 0)), b], 0.05, 3, W(4)); // 綱
  return f;
}
function chestForm() { // 宝箱。ふたは開き、金貨があふれる。正面は +z
  const f = new Form(), K = 5, T = (k) => (k + 0.01) / K, box = (x, y, z, w, h, d, k, g = 0) => f.geo(new THREE.BoxGeometry(w, h, d), T(k), { at: [x, y, z] }, g);
  box(0, 0.6, 0, 2.6, 1.2, 1.6, 0); for (const x of [-1.1, 0, 1.1]) box(x, 0.6, 0, 0.22, 1.26, 1.68, 1); box(0, 1.16, 0, 2.68, 0.14, 1.68, 1); box(0, 0.85, 0.86, 0.5, 0.5, 0.1, 2, 0.4);
  f.geo(new THREE.CylinderGeometry(0.85, 0.85, 2.6, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), 0, { at: [0, 1.95, -0.75], rot: [-1.15, 0, 0] });
  for (const x of [-1.1, 0, 1.1]) f.geo(new THREE.CylinderGeometry(0.9, 0.9, 0.22, 8, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), T(1), { at: [x, 1.95, -0.75], rot: [-1.15, 0, 0] });
  f.geo(new THREE.IcosahedronGeometry(1, 1), (_, i) => T(i % 3 ? 2 : 3), { at: [0, 1.15, 0.05], size: [1.15, 0.55, 0.68] }, 0.55);
  const coin = new THREE.CylinderGeometry(0.17, 0.17, 0.06, 6); for (let i = 0; i < 20; i++) f.geo(coin, T(i % 2 ? 2 : 3), { at: [(hash(i, 1) - 0.5) * 3, i < 8 ? 1.5 + hash(i, 2) * 0.2 : 0.06, i < 8 ? (hash(i, 3) - 0.5) * 1 : 0.9 + hash(i, 3) * 1.1], rot: [hash(i, 4) - 0.5, 0, hash(i, 5) - 0.5] }, 0.55);
  for (const [x, z, k] of [[-0.6, 0.35, 4], [0.5, 0.2, 5], [0.1, 1.4, 4]]) f.geo(new THREE.OctahedronGeometry(0.24), T(k), { at: [x, z > 1 ? 0.2 : 1.72, z] }, 0.9);
  return f;
}
const CHEST = ['#7a4a2b', '#c9ccd0', '#ffc23e', '#ffe48a', '#ff5a8a', '#5ff0e0'];

// 神殿。柱は高さ1あたりで作らず、そのままの大きさ
function templeForms() {
  const F = {}, T = (k) => (k + 0.01) / 4;
  const column = (h, cap, seed) => { const f = new Form(), n = 10, ring = (y, R) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283; return [Math.cos(a) * R, y, Math.sin(a) * R]; });
    f.geo(new THREE.BoxGeometry(2.5, 0.5, 2.5), T(1), { at: [0, 0.2, 0] }); f.geo(new THREE.CylinderGeometry(1, 1.15, 0.4, n), T(2), { at: [0, 0.65, 0] });
    const m = Math.round(h / 1.7), rings = Array.from({ length: m + 1 }, (_, j) => ring(mix(0.8, h, j / m), 0.86 - 0.14 * (j / m)).map((p, i) => (cap || j < m ? p : [p[0], p[1] - 1.3 * hash(i, seed), p[2]])));
    f.loft(rings, (_, j, i) => T(i % 2 ? 2 : hash(j, seed + i) < 0.25 ? 0 : 1), 0.03);
    if (cap) { f.geo(new THREE.CylinderGeometry(1.15, 0.75, 0.55, n), T(2), { at: [0, h + 0.2, 0] }); f.geo(new THREE.BoxGeometry(2.5, 0.45, 2.5), T(1), { at: [0, h + 0.65, 0] }); } else f.loft([rings[m], ring(h - 1, 0.1)], T(0));
    for (const y of [h * 0.3, h * 0.36]) f.loft([ring(y, 0.9), ring(y + 0.14, 0.9)], T(3), 1); // 光る帯
    return f; };
  F.tall = column(7.5, true, 1); F.short = column(4.6, false, 4); F.stub = column(2.8, false, 9);
  { const f = new Form(); for (let i = 0; i < 4; i++) f.geo(new THREE.CylinderGeometry(0.82, 0.82, 1.5, 10), (_, k) => T(k % 3 ? 1 : 2), { at: [i * 1.75, 0.6, hash(i, 8) * 0.5], rot: [0.2, hash(i, 2) * 0.3, Math.PI / 2] }); F.fallen = f; }
  const arch = (broken) => { const f = new Form(), n = 13, A = 8.9, B = 3.5, y0 = 8.35, at = (e, k) => [-Math.cos(e) * (A + k), y0 + Math.sin(e) * (B + k * 1.1)]; // 迫り石を並べたアーチ
    for (let i = 0; i < n; i++) { if (broken && i > 6 && i < 10) continue; const a = (i / n) * Math.PI + 0.012, b = ((i + 1) / n) * Math.PI - 0.012, d = i === 6 ? 1.15 : 0.95, k = i === 6 ? 1.9 : 1.5, q = [at(a, 0), at(b, 0), at(b, k), at(a, k)], z = (p, s) => [p[0], p[1], s * d], t = T(i % 2 ? 1 : 2);
      f.quad(...q.map((p) => z(p, 1)), t, 0.03); f.quad(...q.map((p) => z(p, -1)), t); f.quad(z(q[0], 1), z(q[1], 1), z(q[1], -1), z(q[0], -1), T(0), 0.1); f.quad(z(q[2], 1), z(q[3], 1), z(q[3], -1), z(q[2], -1), T(2)); f.quad(z(q[1], 1), z(q[2], 1), z(q[2], -1), z(q[1], -1), T(0)); f.quad(z(q[3], 1), z(q[0], 1), z(q[0], -1), z(q[3], -1), T(0)); }
    return f; };
  F.arch = arch(false); F.broken = arch(true);
  { const f = new Form(), box = (x, y, w, h, d, k, g = 0) => f.geo(new THREE.BoxGeometry(w, h, d), T(k), { at: [x, y, 0] }, g); // 門の上：梁と三角の破風
    box(0, 9, 21.4, 1, 2.3, 1, 0.02); box(0, 9.65, 22.4, 0.4, 2.8, 2); for (let i = -5; i <= 5; i++) box(i * 1.85, 9, 0.9, 0.7, 2.44, i % 2 ? 2 : 0, 0);
    const z = (p, s) => [...p, s], tri = [[-11, 9.85], [11, 9.85], [0, 13.6]], inn = [[-8.3, 10.25], [8.3, 10.25], [0, 13]];
    for (const s of [1, -1]) f.tri(...inn.map((p) => z(p, s * 0.85)), T(0)); for (let i = 0; i < 3; i++) { const k = (i + 1) % 3; for (const s of [1, -1]) f.quad(z(tri[i], s * 1.2), z(tri[k], s * 1.2), z(inn[k], s * 1.2), z(inn[i], s * 1.2), T(2), 0.03); f.quad(z(tri[i], 1.2), z(tri[k], 1.2), z(tri[k], -1.2), z(tri[i], -1.2), T(1)); }
    for (const [R, k] of [[1, 3], [0.72, 0], [0.42, 3]]) f.geo(new THREE.CylinderGeometry(R, R, 0.1, 14).rotateX(Math.PI / 2), T(k), { at: [0, 11.3, 0.95 + (1 - R) * 0.2] }, k === 3 ? 1 : 0); F.gate = f; }
  return F;
}
const TEMPLE = [STONE[3], STONE[1], STONE[2], '#7dfff0', '#7dfff0'];

// ---------- 生き物。前は -z ----------
function whaleForm() {
  const f = new Form(), n = 14, T = (k) => (k + 0.01) / 5, rows = [[-13, 0.3, 0.25, -0.5], [-12.4, 1.3, 0.8, -0.5], [-10.5, 2.2, 1.7, -0.3], [-7.5, 2.8, 2.5, -0.1], [-4, 3.05, 2.9, 0], [0, 2.9, 2.75, 0.1], [4, 2.1, 2.05, 0.3], [8, 1.1, 1.2, 0.5], [11, 0.42, 0.65, 0.65], [12.4, 0.3, 0.3, 0.7]];
  const w = (p) => 1.5 * ease(-6, 13, p[2]) ** 1.5 + (Math.abs(p[0]) > 3 && p[2] < 2 ? (Math.abs(p[0]) - 3) * 0.3 : 0);
  f.loft(rows.map(([z, rx, ry, cy]) => Array.from({ length: n }, (_, i) => { const a = (i / n) * 6.283; return [Math.cos(a) * rx, cy + Math.sin(a) * ry, z]; })), (_, j, i) => { const a = ((i + 0.5) / n) * 6.283, up = Math.sin(a); return T(up < -0.3 && j < 7 ? (i % 2 ? 3 : 4) : up < 0 ? 2 : hash(j, i) < 0.5 ? 0 : 1); }, 0.05, w);
  const fin = (s) => { const a = [s * 2.5, -0.9, -7.2], b = [s * 2.4, -1, -4.6], c = [s * 5.6, -2.1, -3.6], d = [s * 6, -2.0, -5.1], e = [s * 9, -2.5, -1.4]; f.quad(a, b, c, d, T(2), 0.06, w); f.tri(d, c, e, T(3), 0.06, w); f.quad(a, d, c, b, T(1), 0.03, w); }; fin(1); fin(-1);
  for (const s of [-1, 1]) { f.tri([0, 0.7, 11.2], [s * 2.6, 0.9, 13.1], [s * 0.3, 0.75, 13], T(1), 0.05, w); f.tri([s * 2.6, 0.9, 13.1], [s * 4.9, 1.1, 15], [s * 0.3, 0.75, 13], T(0), 0.05, w); f.geo(new THREE.IcosahedronGeometry(0.2, 0), T(0), { at: [s * 2.35, -0.55, -9.2] }); f.geo(new THREE.IcosahedronGeometry(0.1, 0), 1, { at: [s * 2.52, -0.5, -9.3] }, 0.8); }
  f.tri([0, 2.5, 3.4], [0, 3.5, 5.6], [0, 1.9, 6.2], T(0), 0, w);
  return f;
}
const WHALE = ['#245f94', '#3479ad', '#79b9d6', '#bfeaf0', '#f4fffb', '#ffffff'];
function turtleForm() {
  const f = new Form(), T = (k) => (k + 0.01) / 5, ring = (R, y, t = 0) => Array.from({ length: 10 }, (_, i) => { const a = (i / 10 + t) * 6.283; return [Math.cos(a) * R * 0.85, y, Math.sin(a) * R]; });
  f.loft([ring(1, 0), ring(0.9, 0.22), ring(0.55, 0.48), ring(0.12, 0.58)], (_, j, i) => T(j === 0 ? 2 : (i + j) % 2 ? 0 : 1), 0.08); f.loft([ring(1, 0), ring(0.7, -0.16), ring(0.05, -0.2)], T(4), 0.1);
  f.geo(new THREE.IcosahedronGeometry(0.27, 1), T(3), { at: [0, 0.12, -1.28], size: [0.85, 0.8, 1.15] }, 0.1); for (const s of [-1, 1]) f.geo(new THREE.IcosahedronGeometry(0.06, 0), 1, { at: [s * 0.2, 0.18, -1.42] });
  const w = (p) => Math.max(0, Math.abs(p[0]) - 0.6) * 0.45;
  for (const s of [-1, 1]) { f.quad([s * 0.6, 0.05, -0.85], [s * 1.25, 0.05, -1.05], [s * 2.1, 0, -0.25], [s * 0.75, 0.05, -0.35], T(3), 0.1, w); f.tri([s * 1.25, 0.05, -1.05], [s * 2, 0, -0.7], [s * 2.1, 0, -0.25], T(2), 0.1, w); f.tri([s * 0.5, 0, 0.75], [s * 1.05, -0.04, 1.35], [s * 0.3, 0, 1], T(3), 0.1, w); }
  return f;
}
const TURTLE = ['#2f6b45', '#57995a', '#c6d47a', '#6fb88a', '#f2e9bd', '#16262c'];
function mantaForm() {
  const f = new Form(), T = (k) => (k + 0.01) / 3, K = 5, w = (p) => (Math.abs(p[0]) / 3) ** 1.6 * 0.95, row = (s, i) => { const k = i / K, x = s * 3.1 * k; return [[x, 0.02, -1.15 + 1.35 * k ** 1.3 + (k < 0.1 ? 0.1 : 0)], [x, 0.24 * (1 - k), -0.3 + 0.75 * k], [x, 0.02, 1.05 - 0.55 * Math.sin(k * 3.14) - 0.35 * k]]; };
  for (const s of [-1, 1]) { for (let i = 0; i < K; i++) { const a = row(s, i), b = row(s, i + 1); for (let j = 0; j < 2; j++) { f.quad(a[j], b[j], b[j + 1], a[j + 1], T(j ? 0 : i === 1 || i === 2 ? 1 : 0), 0.04, w); f.quad(...[a[j], b[j], b[j + 1], a[j + 1]].map((p) => [p[0], -p[1] * 0.7 - 0.02, p[2]]), T(i < 3 ? 3 : 1), 0.12, w); } } f.tri([s * 0.3, 0, -1.05], [s * 0.55, 0, -1], [s * 0.42, -0.1, -1.65], T(1), 0.05); }
  return f.tube([[0, 0, 0.95], [0, 0.05, 2], [0, 0, 3.4]], (k) => 0.06 - 0.05 * k, 3, T(0));
}
const MANTA = ['#27407f', '#4b6fb8', '#8db6e0', '#e8fbff'];
function fishForm() {
  const f = new Form(), w = (p) => 0.13 * ease(-0.2, 0.75, p[2]) + 0, nose = [0, 0, -0.5], tail = [0, 0, 0.32], R = [[0.11, 0, -0.1], [0, 0.24, -0.06], [-0.11, 0, -0.1], [0, -0.22, -0.06]];
  R.forEach((a, i) => { const b = R[(i + 1) % 4], t = i === 0 || i === 1 ? 0.55 : 1; f.tri(nose, a, b, t, 0.1, w); f.tri(a, tail, b, t, 0.1, w); });
  return f.tri([0, 0, 0.25], [0, 0.24, 0.56], [0, 0.03, 0.46], 0.25, 0.1, w).tri([0, 0, 0.25], [0, -0.24, 0.56], [0, 0.03, 0.46], 0.25, 0.1, w).tri([0, 0.2, -0.1], [0, 0.36, 0.14], [0, 0.1, 0.14], 0.25, 0.1, w);
}

// 置き場所。珊瑚をよける四角 [x から, x まで, s から, s まで]
const CLAMS = [[-9.6, 27, 1.15], [9.7, 47, 0.95], [-9.9, 110, 1.05], [10, 184, 1.25], [-10.4, 204, 1]].map(([x, s, k]) => [x, S(s), k]);
const GATES = [[122, 'gate'], [136, 'arch'], [150, 'broken'], [164, 'arch']].map(([s, k]) => [S(s), k]);
const CHESTS = [[8.9, 64, -0.55], [-9.2, 143, 0.6]].map(([x, s, a]) => [x, S(s), a]);
const VORTEX = [-16, S(84)];
const KEEP = [[9.5, 27, S(90) - 17, S(90) + 17], [-22, -10.5, VORTEX[1] - 6, VORTEX[1] + 6], ...CLAMS.map(([x, s, k]) => [x - 3 * k, x + 3 * k, s - 4 * k, s + 3.2 * k]), ...CHESTS.map(([x, s]) => [x - 2.4, x + 2.4, s - 3, s + 2.4]), ...GATES.flatMap(([s]) => [[-10.7, -6.5, s - 2, s + 2], [6.5, 10.7, s - 2, s + 2]])];

export const undersea = {
  id: 'undersea', name: '海の中', dark: true,
  sky: SKY,
  fog: [HAZE, 12, 158],
  road: { ground: null, asphalt: null, line: null, center: null },
  light: { hemi: ['#a9e6f7', '#3a86b0', 1.45], sun: ['#fff0c8', 1.7, [-9, 30, -6]] },
  traffic: '#ff8f6b',
  build() {}, // 形は全部 live で、1つの材料にまとめて置く

  live({ root, rnd, calm }) {
    const r = (a, b) => a + (b - a) * rnd(), pick = (l) => l[Math.floor(rnd() * l.length)];
    shared.net.value ||= netTexture();
    const still = seaMaterial('sway'), m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e3 = new THREE.Euler(), v3 = new THREE.Vector3(), s3 = new THREE.Vector3();
    const count = LOOP / CHUNK, heaps = Array.from({ length: count }, () => new Heap()), floors = Array.from({ length: count }, () => new Heap());
    const put = (form, x, y, s, size, colors, rot = [0, 0, 0], list = heaps) => { s = wrap(s); const n = Math.floor(s / CHUNK), k = Array.isArray(size) ? size : [size, size, size]; list[n].add(form, m4.compose(v3.set(x, y, n * CHUNK - s), q4.setFromEuler(e3.set(...rot)), s3.set(...k)), colors, 1, r(0.9, 1.08)); };

    // ---------- 砂の底。車線の境は、少し暗い筋と光る貝 ----------
    {
      const half = [0, 1.45, 1.95, 4.85, 5.35, 6.5, 8.5, 11, 14.5, 19, 25, 33, 44, 60, 84], xs = [...half.slice(1).reverse().map((x) => -x), ...half], ROW = 4, rows = LOOP / ROW;
      const grid = Array.from({ length: rows + 1 }, (_, j) => xs.map((x, i) => { const k = j % rows, loose = Math.abs(x) > 7 ? Math.min(2, Math.abs(x) * 0.12) : 0, px = x + (hash(i, k) - 0.5) * loose, ps = j * ROW + (k ? (hash(i + 60, k) - 0.5) * loose : 0); return [px, height(px, ps), ps]; }));
      const SAND = ['#b9c3a6', '#b2bda2', '#c1caac'], SEAM = ['#84a09a', '#7d9a95'], SIDE = ['#a3b096', '#93a493', '#afb99c', '#85998c'], DEEP = ['#3f7486', '#35667d', '#4b808a'];
      const form = new Form(); form.a = [0, 0, 0, 0, 0, 0, 0, 0, 0];
      for (let j = 0; j < rows; j++) for (let i = 0; i < xs.length - 1; i++) {
        const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i], n = Math.floor((j * ROW) / CHUNK), x = Math.abs(a[0] + b[0]) / 2, t = hash(i, j), seam = (x > 1.45 && x < 1.95) || (x > 4.85 && x < 5.35);
        for (const tri of (i + j) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]]) { form.p = tri.flatMap(([X, Y, S]) => [X, Y, n * CHUNK - S]); const u = hash(i * 3 + (tri[1] === c ? 1 : 0), j + 200), set = seam ? SEAM : x < 6.5 ? SAND : x < 27 ? SIDE : DEEP; floors[n].add(form, m4.identity(), [set[Math.floor((x < 6.5 ? t : u) * set.length)]]); }
      }
    }
    const F = reefForms(rnd), clam = clamForm(), ship = shipForm(), chest = chestForm(), T = templeForms();
    for (let s = 1.5; s < LOOP; s += 5) for (const x of [-1.7, 1.7]) { put(F.shell[0], x, 0.012, s, [0.62, 0.3, 0.5], x < 0 === (Math.round(s / 5) % 2 > 0) ? ['#f27fa6', '#ffd3df', '#ffffff'] : ['#3fbfc0', '#a8fff2', '#ffffff'], [0, r(-0.3, 0.3), 0], floors); } // 道しるべの貝（高さ 3 cm まで）
    for (let s = 0; s < LOOP; s += 2.5) for (const side of [-1, 1]) if (rnd() < 0.75) { const k = r(0.5, 0.95), x = side * r(6.95, 7.5); put(pick([F.star, F.shell, F.star])[0], x, height(x, s) + 0.02, s, k, pick([P.orange, P.pink, P.purple, ['#e8a5b8', '#ffd9e0', '#fff']]), [0, r(0, 6), 0]); }

    // ---------- 大物 ----------
    for (const [x, s, k] of CLAMS) put(clam, x, height(x, s) - 0.35, s, k, CLAM, [0, x < 0 ? -0.55 : Math.PI + 0.55, 0]);
    put(ship, 17.6, -0.9, S(90), 1, WOOD, [0.05, -0.2, 0.2]);
    for (const [x, s, a] of CHESTS) put(chest, x, height(x, s) - 0.1, s, 1.05, CHEST, [0.06, a, x > 0 ? -0.06 : 0.06]);
    for (const [s, kind] of GATES) { for (const side of [-1, 1]) put(T.tall, side * 9.4, -0.1, s, 1, TEMPLE, [0, side, 0]); put(T[kind], 0, 0, s, 1, TEMPLE); }
    for (const [x, s, kind] of [[-15, 126, 'short'], [15.5, 130, 'tall'], [-14.8, 138, 'tall'], [14.6, 145, 'short'], [-15.5, 151, 'stub'], [15, 158, 'tall'], [-14.6, 163, 'short'], [-9.3, 173, 'stub'], [9.6, 174, 'short'], [-22, 132, 'tall'], [-22, 142, 'tall'], [-22, 152, 'tall'], [22, 138, 'stub'], [22.5, 150, 'tall']]) put(T[kind], x, height(x, S(s)) - 0.35, S(s), 1, TEMPLE, [r(-0.04, 0.04), r(0, 6), r(-0.05, 0.05)]);
    put(T.fallen, -12.5, height(-12.5, S(156)) - 0.1, S(156), 1, TEMPLE, [0, 1.1, 0]); put(T.fallen, 12, height(13, S(138)) - 0.1, S(138), 1, TEMPLE, [0, -0.9, 0]); put(T.fallen, 10.6, height(12, S(193)), S(193), 1, TEMPLE, [0, 0.5, 0]);

    // ---------- 珊瑚の森：手前は低く、奥は高く ----------
    const free = (x, s, k) => !KEEP.some(([a, b, c, d]) => x > a - k && x < b + k && s > c - k && s < d + k);
    const coral = (x, s, k) => { const t = rnd(), c = pick(REEF), y = height(x, s) - 0.08 * k, turn = [r(-0.1, 0.1), r(0, 6), r(-0.1, 0.1)];
      if (t < 0.3) put(pick(F.branch), x, y, s, k, c, turn); else if (t < 0.45) put(F.fan[0], x, y, s, k * 1.05, c, [0, r(-0.7, 0.7), 0]); else if (t < 0.6) put(F.tubes[0], x, y, s, k, c, turn); else if (t < 0.75) put(F.table[0], x, y, s, [k * 1.3, k * 0.9, k * 1.3], c, turn); else if (t < 0.87) put(F.brain[0], x, y, s, [k * 0.95, k * 0.8, k * 0.95], c, turn); else put(F.anemone[0], x, y, s, [k * 0.9, k * 0.8, k * 0.9], c, turn); };
    const band = (from, to, per, near, far, f) => { from = S(from); to = S(to); const n = Math.round((to - from) * per); for (let i = 0; i < n; i++) for (const side of [-1, 1]) { const s = from + ((i + rnd()) / n) * (to - from), x = side * mix(near, far, rnd() ** 1.4); f(x, s); } };
    for (const [from, to, d] of [[-60, 0, 0.5], [0, 62, 1], [62, 118, 0.8], [118, 172, 0.55], [172, 250, 0.6], [250, 330, 0.3], [330, 420, 0.12]]) {
      band(from, to, 0.55 * d, 7.7, 10, (x, s) => { const k = r(0.8, 1.7); if (free(x, s, k * 0.3)) coral(x, s, k); });
      band(from, to, 0.42 * d, 10, 16, (x, s) => { const k = r(1.8, 3.6); if (free(x, s, k * 0.35)) coral(x, s, k); });
      band(from, to, 0.16 * d, 15, 27, (x, s) => { const k = r(3.6, 6.4); if (free(x, s, k * 0.4)) coral(x, s, k); });
      band(from, to, 0.2, 9, 30, (x, s) => { const k = r(0.9, 4.5) * (Math.abs(x) < 12 ? 0.5 : 1); if (free(x, s, k * 0.5)) put(pick(F.rock), x, height(x, s) - k * 0.25, s, [k * 1.3, k * r(0.6, 1.2), k * 1.3], ROCK, [0, r(0, 6), 0]); });
      band(from, to, 0.5, 7.2, 13, (x, s) => { if (free(x, s, 0)) put(F.grass[0], x, height(x, s), s, [r(0.8, 1.4), r(0.6, 1.5), r(0.8, 1.4)], pick([['#1c6b52', '#4fc07a'], ['#2a7a4a', '#a5d860'], ['#6a2f6a', '#d878b8']]), [0, r(0, 6), 0]); });
    }
    const grove = (from, to, per, near, far) => { from = S(from); to = S(to); const n = Math.round((to - from) * per); for (let i = 0; i < n; i++) for (const side of [-1, 1]) { const s0 = from + ((i + rnd()) / n) * (to - from), x0 = side * r(near, far); if (!free(x0, s0, 1)) continue; const c = pick([['#12503f', '#2fa066', '#b6e070'], ['#17584a', '#35ae86', '#a8f0b0'], ['#3f5a1e', '#8aa83a', '#eef08a']]); for (let j = 0; j < 3; j++) { const x = x0 + r(-1.3, 1.3), s = s0 + r(-1.3, 1.3), h = r(5, 12.5); put(pick(F.kelp), x, height(x, s) - 0.2, s, [r(2.3, 3.4), h, r(2.3, 3.4)], c, [0, r(-0.9, 0.9), 0]); } } };
    grove(-40, 60, 0.13, 12, 24); grove(60, 172, 0.08, 17, 27); grove(172, 262, 0.26, 10.5, 24); grove(262, 360, 0.1, 12, 26);

    const group = new THREE.Group(); root.add(group);
    const chunks = heaps.map((h, n) => { const a = new THREE.Mesh(floors[n].done(), still), b = new THREE.Mesh(h.done(), still); a.receiveShadow = true; a.frustumCulled = b.frustumCulled = false; group.add(a, b); return { start: n * CHUNK, a, b }; });
    const anchor = (s, here) => { let d = wrap(s - here); if (d > SEE + CHUNK) d -= LOOP; return -d; }; // 地点 s の、いまの z
    const mesh = (g, m, order = 0) => { const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = order; root.add(o); return o; };

    // ---------- 遠景：青くかすむ海底の山 ----------
    {
      const pos = [], col = [], low = new THREE.Color(HAZE);
      [[-335, '#2f9dc0', 34, 30, 3], [-290, '#1f86b0', 24, 22, 11], [-245, '#126a99', 15, 15, 23]].forEach(([z, c, base, amp, seed]) => { const N = 46, W = 300, y = (i) => { const x = Math.abs(i / N - 0.5) * 2; return (base + amp * (hash(i, seed) - 0.35) + (i % 5 === 2 ? amp * 0.7 : 0)) * (0.3 + 0.9 * ease(0.03, 0.4, x)); }; D.set(c);
        for (let i = 0; i < N; i++) { const x = (k) => (k / N - 0.5) * 2 * W, a = [x(i), y(i), z], b = [x(i + 1), y(i + 1), z]; for (const p of [[a[0], -6, z], [b[0], -6, z], b, [a[0], -6, z], b, a]) { pos.push(...p); C.copy(p[1] < 0 ? low : D); col.push(C.r, C.g, C.b); } } });
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, depthWrite: false, side: THREE.DoubleSide }); m.defines = { NO_BEND: '' }; mesh(g, m, -1);
    }

    // ---------- 光：水面・光の筋・出口 ----------
    const shader = (vertexShader, fragmentShader, more = {}) => new THREE.ShaderMaterial({ uniforms: shared, vertexShader, fragmentShader, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, ...more });
    mesh(new THREE.PlaneGeometry(420, 260).rotateX(-Math.PI / 2).translate(0, TOP, -110), shader('varying vec3 p; void main(){ p = position; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }', /* glsl */`
      uniform float time, here, exit; uniform sampler2D net; varying vec3 p;
      void main(){ vec2 q = vec2(p.x, p.z - here); float a = texture2D(net, q * .016 + vec2(time * .012, time * .02)).r, b = texture2D(net, q * .023 + vec2(.4 - time * .016, time * .009)).r, c = texture2D(net, q * .007 + .3).r;
        float d = length(p.xz), sun = smoothstep(90., 0., length(vec2(p.x + 10., p.z + 60.))), door = smoothstep(75., 0., length(vec2(p.x, p.z - here + ${(END + 14).toFixed(1)}))) * exit;
        gl_FragColor = vec4(vec3(.72, 1., .95) * (min(a, b) * (1.1 + sun * 1.5 + door * 2.) + c * .12 + sun * .35 + door * .8) * (1. - smoothstep(60., 205., d)), 1.); }`), 1);
    {
      const pos = [], uv = [], at = []; // 光の筋。1枚の形にまとめる
      const beam = (x, s, w, lean, k) => { const a = [x - lean - w * 0.35, TOP], b = [x - lean + w * 0.35, TOP], c = [x + w, 0], d = [x - w, 0], seed = rnd() * 10; for (const [p, u, v] of [[a, 0, 1], [b, 1, 1], [c, 1, 0], [a, 0, 1], [c, 1, 0], [d, 0, 0]]) { pos.push(p[0], p[1], 0); uv.push(u, v); at.push(s, seed, k); } };
      for (let s = 10; s < END + 40; s += 7) { const side = rnd() < 0.5 ? -1 : 1; beam(side * r(5, 13), s, r(1.6, 3.6), r(-7, -3), r(0.6, 1)); beam(-side * r(11, 24), s + r(0, 5), r(2.5, 5), r(-8, -3), r(0.5, 0.9)); }
      for (let i = -3; i <= 3; i++) beam(i * 5.5, END + 3 + Math.abs(i) * 3, 3.6, -i * 3.2, 1.7); // 出口は扇のように広がる
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('at', new THREE.Float32BufferAttribute(at, 3));
      mesh(g, shader(`attribute vec3 at; varying vec2 u; varying float k, seed; uniform float here, time, exit; void main(){ u = uv; seed = at.y; float z = here - at.x; k = at.z * smoothstep(3., 22., -z) * (1. - smoothstep(75., 135., -z)) * (.72 + .28 * sin(time * .8 + seed * 7.)) * (1. + exit * smoothstep(${(END - 45).toFixed(1)}, ${(END + 3).toFixed(1)}, at.x)); vec3 p = position; p.x += sin(time * .35 + seed) * .9 * (1. - uv.y); gl_Position = projectionMatrix * viewMatrix * vec4(p.xy, k > .002 ? z : 50., 1.); }`,
        'uniform float time; uniform sampler2D net; varying vec2 u; varying float k, seed; void main(){ float s = texture2D(net, vec2(u.x * .28 + seed * .37, time * .018 + seed)).r, e = sin(u.x * 3.1416); gl_FragColor = vec4(vec3(.62, 1., .9) * k * e * e * (.35 + s * .9) * mix(.07, .5, u.y * u.y), 1.); }'), 3);
    }
    const door = mesh(new THREE.PlaneGeometry(1, 1), shader('varying vec2 u; void main(){ u = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', // 出口の光
      'uniform float time, exit; varying vec2 u; void main(){ float d = length(u), a = atan(u.y, u.x), r = .8 + .2 * sin(a * 9. + time * .5) * sin(a * 5. - time * .3); gl_FragColor = vec4(vec3(.72, 1., .9) * exit * (pow(max(0., 1. - d), 2.4) * r + .75 * pow(max(0., 1. - d * 2.2), 2.)), 1.); }', { depthTest: true }), 2);

    // ---------- 泡とプランクトン（点。動きは全部 GPU） ----------
    {
      const N = calm ? 260 : 620, B = 230, pos = [], at = [];
      const vents = [[-8.2, 20], [8.6, 34], [-9.8, 27], [9.6, 47], [10, 76], [13, 92], [-8.4, 58], [8.5, 116], [-11, 110], [-8, 133], [12, 150], [-8, 168], [9.8, 184], [-10, 204], [8, 214], [-8, 226]].map(([x, s]) => [x, S(s)]);
      for (let i = 0; i < N; i++) { pos.push(r(-22, 22), r(0.3, 15), r(0, 72)); at.push(0, r(0.05, 0.13), rnd() * 6.3); }
      for (let i = 0; i < B; i++) { const [x, s] = vents[i % vents.length]; pos.push(x + r(-0.35, 0.35), r(0, 20), s + r(-0.5, 0.5)); at.push(1, r(0.16, 0.34) * (rnd() < 0.15 ? 2 : 1), rnd() * 6.3); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('at', new THREE.Float32BufferAttribute(at, 3));
      const o = new THREE.Points(g, shader(/* glsl */`
        attribute vec3 at; varying float kind, k; uniform float time, here, px;
        void main(){ vec3 p = position; kind = at.x; float t = time + at.z * 3.;
          if (kind < .5) { p.z = mod(p.z + here, 72.) - 66.; p += vec3(sin(t * .5), sin(t * .37 + 1.), 0.) * .5; k = .35 + .65 * pow(.5 + .5 * sin(t * 2.3), 3.); }
          else { float y = mod(p.y + time * (1.6 + at.y * 2.5), 20.); p = vec3(p.x + sin(t * 2. + y) * .18 * (1. + y * .12), y, here - p.z); k = smoothstep(0., .6, y) * (1. - smoothstep(16., 20., y)) * .9; }
          vec4 v = viewMatrix * vec4(p, 1.); k *= smoothstep(2., 7., -v.z) * (1. - smoothstep(60., 110., -v.z)); gl_Position = projectionMatrix * v; gl_PointSize = clamp(at.y * (1. + kind * .5) * projectionMatrix[1][1] * px / max(.5, -v.z), 1.6, 46.); if (k < .01) gl_Position.z = 9e9; }`,
        'varying float kind, k; void main(){ vec2 u = gl_PointCoord * 2. - 1.; float d = length(u); if (d > 1.) discard; float ring = smoothstep(.62, .9, d) * (1. - smoothstep(.92, 1., d)), a = kind < .5 ? pow(1. - d, 1.6) : ring * .75 + .1 + .9 * smoothstep(.3, .12, length(u - vec2(-.34, -.36))); gl_FragColor = vec4(mix(vec3(.75, 1., .8), vec3(.78, .97, 1.), kind) * a * k, 1.); }')); o.frustumCulled = false; o.renderOrder = 4; root.add(o);
    }

    // ---------- 生き物 ----------
    const many = (g, m, n) => { const o = new THREE.InstancedMesh(g, m, n); o.frustumCulled = false; root.add(o); return o; };
    const whale = many(one(whaleForm(), WHALE), seaMaterial('flap', 1.3, 0.16, 0.34), 2), turtle = many(one(turtleForm(), TURTLE), seaMaterial('flap', 2.1, 0.3), 4), manta = many(one(mantaForm(), MANTA), seaMaterial('flap', 2.2, 0.5), 5);
    const SWARM = calm ? 150 : 300, PARTY = 84, fish = many(one(fishForm(), ['#8fc4d8', '#e6fbff', '#ffffff']), seaMaterial('swim', 11, 5, 0.22), SWARM + PARTY), o = new THREE.Object3D();
    const swarm = Array.from({ length: SWARM }, (_, i) => { fish.setColorAt(i, C.set(pick(['#bfe9f2', '#9fd8ea', '#dff8ff', '#8fc8e6']))); const k = rnd(); return { a: rnd() * 6.283, y: 1.6 + k * 12.5, R: (2.1 + 2.9 * k) * r(0.72, 1.12), v: r(0.85, 1.15), k: r(0.75, 1.15) }; });
    const party = Array.from({ length: PARTY }, (_, i) => { const n = Math.floor(i / 12); fish.setColorAt(SWARM + i, C.set([['#ff7a3c', '#ffb07a'], ['#ff6fae', '#ffc2dc'], ['#8f7bff', '#c9bcff'], ['#39d6c8', '#b4fff0']][n % 4][i % 2])); return { n, x: r(-1.5, 1.5), y: r(-0.9, 0.9), z: r(-2.4, 2.4), p: rnd() * 6.3, k: r(0.75, 1.1) }; });
    const SHOALS = [[-9.5, 2.9, 14], [10, 3.2, 31], [-10, 3.6, 54], [9.4, 3.4, 99], [-12, 4.2, 122], [12, 3.6, 170], [-9.6, 3.2, 192]].map(([x, y, s]) => [x, y, S(s)]); // 珊瑚のそばの色つきの小魚
    const SEA = [[9.4, 5.6, 38, 0.95], [-9.8, 6.4, 70, 1.15], [12, 8.6, 128, 1.3], [-10.2, 6, 196, 1.1]].map(([x, y, s, k]) => [x, y, S(s), k]); // カメ [x, y, s, 大きさ]
    const RAYS = [[-13, 10.5, 52, 1.1], [4, 11.4, 66, 1.25], [12, 9.8, 60, 0.9], [-4, 13.5, 186, 1.3], [7, 12.4, 196, 1]].map(([x, y, s, k]) => [x, y, S(s), k]);
    const pose = (target, i, x, y, z, rx, ry, rz, k) => { o.position.set(x, y, z); o.rotation.set(rx, ry, rz, 'YXZ'); o.scale.setScalar(k); o.updateMatrix(); target.setMatrixAt(i, o.matrix); };

    return (time, dist) => {
      const t = calm ? time * 0.45 : time, here = wrap(dist);
      shared.time.value = t; shared.here.value = here > 420 ? here - LOOP : here; shared.exit.value = here > 420 ? 0 : ease(END * 0.3, END * 0.97, here); shared.px.value = innerHeight * 0.5 * Math.min(2, devicePixelRatio || 1);
      for (const { start, a, b } of chunks) { const z = anchor(start, here), on = z - CHUNK < BACK && z > -SEE; a.visible = b.visible = on && z - CHUNK < BACK; a.position.z = b.position.z = z; }
      const now = shared.here.value, ahead = END + 20 - now; door.position.set(0, 15, -Math.max(14, ahead)); door.scale.setScalar(64); door.visible = shared.exit.value > 0.01 && ahead > -5;
      // クジラの親子：前の高い所を左から右へ横切り、だんだん頭の上へ来る
      const w = now / END, sway = Math.sin(t * 0.5) * 0.5;
      pose(whale, 0, -17 + w * 33, 16.6 + w * 3.4 + sway, -66 + w * 34, 0.05 + 0.03 * Math.sin(t * 0.7), -0.98, 0.1, 0.92); pose(whale, 1, -24 + w * 37, 13.4 + w * 5 - sway, -52 + w * 30, 0.08, -0.9, -0.08, 0.36);
      SEA.forEach(([x, y, s, k], i) => pose(turtle, i, x + Math.sin(t * 0.3 + i) * 0.7, y + Math.sin(t * 0.8 + i * 2) * 0.35, now - s - (t * 0.9 + i * 3) % 14, -0.12 + 0.06 * Math.sin(t * 1.05 + i), x < 0 ? -0.35 : 0.35, (x < 0 ? -1 : 1) * 0.28, k));
      RAYS.forEach(([x, y, s, k], i) => pose(manta, i, x + Math.sin(t * 0.25 + i) * 2, y + Math.sin(t * 0.6 + i) * 0.5, now - s + Math.sin(t * 0.2 + i * 2) * 4, 0.12, -0.5 + i * 0.2, 0.22 * Math.sin(t * 0.25 + i + 1.6), k));
      swarm.forEach((f, i) => { const a = f.a - t * (4.6 / (f.R + 1.2)) * f.v, x = VORTEX[0] + Math.sin(f.y * 0.35 + t * 0.4) * 0.9 + Math.cos(a) * f.R; pose(fish, i, x, f.y + Math.sin(a * 2 + t) * 0.3, now - VORTEX[1] + Math.sin(a) * f.R, 0, -a, -0.35, f.k); });
      party.forEach((f, i) => { const [x, y, s] = SHOALS[f.n], a = t * 0.55 + f.n, X = x + Math.cos(a) * 1.1 + f.x, side = Math.sign(x); pose(fish, SWARM + i, side * Math.max(7.1, Math.abs(X)), y + f.y + Math.sin(t * 1.3 + f.p) * 0.2, now - s + Math.sin(a) * 2 + f.z, 0, -a + Math.PI, 0, f.k); });
      for (const m of [whale, turtle, manta, fish]) m.instanceMatrix.needsUpdate = true;
    };
  },
};
