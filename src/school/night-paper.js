import * as THREE from 'three';
import { builder, paintMaterial } from '../builder.js';
import { arc, box, disc, loft, stroke } from './kid.js';

// 七不思議「赤い紙、青い紙」：床に古い便器のふたが開き、真っ黒な穴から、とぼけた顔の長い手が、くしゃくしゃの紙を握って突き出る。
// ルールは school-run.js（kind が paper）。mark ふたがガタつく → open 紙がひらひら・指先がふちをトントン → ひゅっと引っ込む → land ドン! → 「どっちにする?」
// 手は、骨組み1つ（画面に出さない Object3D）に1本ずつ姿勢を付けて、部品ごとの InstancedMesh へ写す。
const { sin, cos, abs, max, min, PI } = Math, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), smooth = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const pop = (v, o = 1.7) => { const k = clamp(v) - 1; return 1 + (o + 1) * k * k * k + o * k * k; }; // 行きすぎて戻る
const mix = (a, b, k) => a + (b - a) * k;
const hash = (a, b) => { let h = Math.imul(a, 374761393) ^ Math.imul(b + 91, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const RED = new THREE.Color('#ff3b46'), BLUE = new THREE.Color('#3b8bff'), WHITE = new THREE.Color('#ffffff'), MOUTH = new THREE.Color('#3c1d5c');
const MAX = 20, BITS = 46, S = 0.72; // 同時に出る数・1回で散る紙・手の大きさ
const LID = 0.66;                    // 立てたふたの縮み

// ---- 形 ----
/** 光る物の塗り：濃さ・白さ（0 = その車線の色、1 = 白）・ひらひらする度合い */
const T = (shade, white = 0, flap = 0) => new THREE.Color().setRGB(shade, white, flap);
const ringOf = (n, r, y, wob = 0) => (k) => { const a = (k % n) / n * TAU, q = r * (1 + wob * (hash(k % n, 3) - 0.5)); return [sin(a) * q, y, cos(a) * q]; };
function band(b, col, n, P, Q) { for (let k = 0; k < n; k++) b.quad(typeof col === 'function' ? col(k) : col, P(k), P(k + 1), Q(k + 1), Q(k)); }

/** 指と腕の1節。長さ1・+Y へ伸びる。根もとが節くれだっている */
function bone(tip) {
  const b = builder(), n = 6, A = new THREE.Color('#e2f1fa'), B = new THREE.Color('#a9c2e2'), J = new THREE.Color('#8ba6d2');
  const rings = tip ? [[-0.1, 0.1], [0.05, 0.165], [0.24, 0.115], [0.72, 0.125], [0.92, 0.09], [1, 0.03]] : [[-0.1, 0.1], [0.05, 0.175], [0.24, 0.12], [1, 0.115]];
  for (let i = 0; i < rings.length - 1; i++) band(b, (k) => (i === 0 ? J : k % 2 ? A : B), n, ringOf(n, rings[i][1], rings[i][0]), ringOf(n, rings[i + 1][1], rings[i + 1][0]));
  if (tip) { const c = new THREE.Color('#8d7fc4'), d = new THREE.Color('#b9aee6'); b.quad(c, [-0.085, 0.66, -0.125], [0.085, 0.66, -0.125], [0.085, 1.0, -0.08], [-0.085, 1.0, -0.08]); b.tri(d, [-0.085, 1.0, -0.08], [0.085, 1.0, -0.08], [0, 1.36, 0.03]); } // 長い爪（手の甲の側）
  return b.done();
}
function palmShape() {
  const b = builder(), A = '#e6f3fa', B = '#bcd2ea', C = '#98b2d8', line = '#7f99c8';
  loft(b, (i, k) => (k === 3 ? (i < 1 ? B : A) : k % 2 ? B : C), [[-0.1, 0.32, 0.3], [0.08, 0.56, 0.44], [0.34, 1.12, 0.5], [0.8, 1.26, 0.5], [1.02, 1.2, 0.42], [1.12, 1.0, 0.28]], 0.24);
  stroke(b, line, [[-0.3, 1.0], [0, 1.03], [0.32, 1.0]], 0.035, 0.235); // 手のしわが、おでこのしわに見える
  stroke(b, line, [[-0.22, 0.93], [0.02, 0.955], [0.24, 0.93]], 0.03, 0.25);
  for (const s of [-1, 1]) disc(b, '#b7a6e0', s * 0.46, 0.5, 0.235, 0.1, 0.065, 0.02, 1, 7); // ほお
  return b.done();
}
const eyeShape = () => { const b = builder(); disc(b, T(0.16, 1), 0, 0, 0, 0.235, 0.255, 0.02, 1, 10); disc(b, T(1, 1), 0, 0, 0.012, 0.2, 0.22, 0.03, 1, 10); return b.done(); };
const pupilShape = () => { const b = builder(); disc(b, T(0.01, 1), 0, 0, 0, 0.1, 0.115, 0.01, 1, 8); disc(b, T(1, 1), 0.035, 0.045, 0.012, 0.034, 0.034, 0.004, 1, 5); return b.done(); };
/** 上まぶた。ねむそうに半分かぶさる（びっくりすると上がる） */
function lidShape() {
  const b = builder(), A = new THREE.Color('#c3d6e6'), B = new THREE.Color('#8fa6c8'), n = 6, p = (k, r, z) => { const a = k / n * PI; return [cos(a) * 0.245 * r, sin(a) * 0.265 * r, z]; };
  for (let k = 0; k < n; k++) { b.quad(A, p(k, 1, 0), p(k + 1, 1, 0), p(k + 1, 0.8, 0.075), p(k, 0.8, 0.075)); b.tri(A, [0, 0, 0.08], p(k, 0.8, 0.075), p(k + 1, 0.8, 0.075)); }
  b.quad(B, [-0.25, -0.03, 0.07], [0.25, -0.03, 0.07], [0.25, 0.02, 0.085], [-0.25, 0.02, 0.085]);
  return b.done();
}
function grinShape() { // にへら、と笑った口。歯が2本と、べろ
  const b = builder(), top = arc(0, 0, 0.27, 0.05, PI, TAU, 6), low = arc(0, 0, 0.27, 0.19, PI, TAU, 6);
  for (let i = 0; i < 6; i++) b.quad(T(1), [...top[i], 0], [...top[i + 1], 0], [...low[i + 1], 0], [...low[i], 0]);
  for (const x of [-0.075, 0.06]) b.quad(T(1, 1), [x - 0.055, -0.035, 0.01], [x + 0.055, -0.035, 0.01], [x + 0.05, -0.115, 0.01], [x - 0.05, -0.115, 0.01]);
  disc(b, T(0.8, 0.35), 0.03, -0.155, 0.004, 0.1, 0.035, 0.008, 1, 7);
  return b.done();
}
const gaspShape = () => { const b = builder(); disc(b, T(1), 0, 0, 0, 0.15, 0.2, 0.012, 1, 9); disc(b, T(0.9, 0.35), 0, -0.1, 0.012, 0.085, 0.06, 0.006, 1, 7); return b.done(); };
/** くしゃくしゃの紙。まん中を握られて、左右へ扇のように開く。折り目・白いふち・「?」の字 */
function paperShape() {
  const b = builder(), N = 6, M = 6, W = 1.84;
  const p = (s, i, j, lift = 0) => {
    const u = i / N, v = j / M * 2 - 1, id = (s > 0 ? 100 : 300) + i * 11 + j, h = 0.13 + 0.54 * u ** 0.85, r = (k) => hash(id, k) - 0.5;
    return [s * (u * W - (i === N ? 0.16 * hash(id, 4) + 0.1 * v * v : 0) + r(1) * 0.1 * u), v * h + r(2) * 0.15 * u + 0.26 * u, (j % 2 ? 0.15 : -0.05) * (0.5 + u * 0.7) + r(3) * 0.13 * u + lift - u * u * 0.12];
  };
  for (const s of [-1, 1]) {
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
      const a = p(s, i, j), c = p(s, i + 1, j), d = p(s, i + 1, j + 1), e = p(s, i, j + 1), f = (i + 0.5) / N, n = hash(i * 7 + j, s + 5), up = j % 2 ? 1 : 0.66;
      const G = (k) => T(up * (0.82 + 0.24 * hash(i * 13 + j * 5 + k, s + 8)), n > 0.84 ? 0.3 : up > 0.9 ? 0.09 : 0, f);
      if ((i + j) % 2) { b.tri(G(1), a, c, d); b.tri(G(2), a, d, e); } else { b.tri(G(1), a, c, e); b.tri(G(2), c, d, e); }
    }
    const edge = (A, B, w, f) => { const dx = B[0] - A[0], dy = B[1] - A[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l * w, ny = dx / l * w; b.quad(T(1, 0.72, f), [A[0] - nx, A[1] - ny, A[2] + 0.015], [B[0] - nx, B[1] - ny, B[2] + 0.015], [B[0] + nx, B[1] + ny, B[2] + 0.015], [A[0] + nx, A[1] + ny, A[2] + 0.015]); };
    for (let j = 0; j < M; j++) edge(p(s, N, j), p(s, N, j + 1), 0.035, 1);
    for (const j of [0, M]) for (let i = 1; i < N; i++) edge(p(s, i, j), p(s, i + 1, j), 0.026, (i + 0.5) / N);
    for (const j of [1, 3, 5]) for (let i = 1; i < N; i += 1) if (hash(i, j + s) > 0.25) edge(p(s, i, j), p(s, i + 1, j), 0.011, (i + 0.5) / N); // 折り目
    // 「?」
    const X = s * 1.2, pts = [...arc(X, 0.4, 0.17, 0.17, PI * 0.95, -PI * 0.25, 6), [X + 0.01, 0.13], [X, 0.03]], c = T(1, 0.95, 0.62);
    stroke(b, c, pts, 0.1, 0.27); b.quad(c, [X - 0.06, -0.17, 0.27], [X + 0.06, -0.17, 0.27], [X + 0.06, -0.05, 0.27], [X - 0.06, -0.05, 0.27]);
  }
  return b.done();
}
/** 真っ黒な穴。ふちが光り、中で水のように渦がまわる */
function holeShape() {
  const b = builder(), n = 24, rr = [0, 0.3, 0.52, 0.72, 0.88, 0.97];
  for (let i = 0; i < rr.length - 1; i++) { const P = ringOf(n, rr[i], 0), Q = ringOf(n, rr[i + 1], 0); band(b, (k) => { const arm = ((k + i * 3) % 8) < 2; return T(i > 3 ? 0.06 : arm && i > 1 ? 0.008 * i : 0); }, n, P, Q); }
  band(b, (k) => T(k % 2 ? 1 : 0.86, 0.18), n, ringOf(n, 0.95, 0.03), ringOf(n, 1.06, 0.06));
  return b.done();
}
/** 古い焼き物のふち（白地に藍の模様）。手前にふくらんだ金かくし風の返し */
function rimShape() {
  const b = builder(), n = 24, W = new THREE.Color('#dfe8f4'), I = new THREE.Color('#3f5fae'), D = new THREE.Color('#8fa0c0');
  band(b, (k) => (k % 3 === 0 ? I : W), n, ringOf(n, 1.05, 0.05), ringOf(n, 1.1, 0.15)); band(b, (k) => (k % 3 === 1 ? I : W), n, ringOf(n, 1.1, 0.15), ringOf(n, 1.22, 0.14)); band(b, D, n, ringOf(n, 1.22, 0.14), ringOf(n, 1.29, 0));
  for (const s of [-1, 1]) box(b, '#8a93a8', 0.16, 0.16, 0.2, s * 0.42, 0.14, -1.2); // ちょうつがい
  return b.done();
}
/** 木のふた。奥のちょうつがいを原点に、手前（+Z）へ寝ている。下の面が、立ったときに見える */
function lidBoard() {
  const b = builder(), n = 20, P = (k, r, y) => { const a = k / n * TAU; return [sin(a) * r, y, 1.24 + cos(a) * r]; }, wood = ['#5b4038', '#6b4b3e', '#4f3732', '#644639', '#573d35'];
  const strips = 5; for (let i = 0; i < strips; i++) { // 板を5枚、横に並べる
    const x0 = -1.2 + i * 0.48 + 0.012, x1 = x0 + 0.456, z = (x) => Math.sqrt(max(0, 1.2 * 1.2 - x * x)), xm = (x0 + x1) / 2;
    for (const y of [0, 0.09]) for (const [a, c] of [[x0, xm], [xm, x1]]) b.quad(new THREE.Color(wood[i]), [a, y, 1.24 - z(a)], [c, y, 1.24 - z(c)], [c, y, 1.24 + z(c)], [a, y, 1.24 + z(a)]);
  }
  for (const z of [0.72, 1.76]) box(b, '#3f2c2a', 1.9, 0.06, 0.16, 0, -0.03, z); // 桟
  for (let k = 0; k < n; k++) b.quad(new THREE.Color('#3a2827'), P(k, 1.2, 0), P(k + 1, 1.2, 0), P(k + 1, 1.2, 0.09), P(k, 1.2, 0.09));
  box(b, '#c9b48a', 0.5, 0.08, 0.1, 0, 0.16, 1.9); // 取っ手
  return b.done();
}
function lidGlow() { const b = builder(), n = 24, P = (r, y) => (k) => { const a = k / n * TAU; return [sin(a) * r, y, 1.24 + cos(a) * r]; }; band(b, T(1, 0.12), n, P(1.19, -0.02), P(1.29, -0.02)); band(b, T(0.8), n, P(1.29, -0.02), P(1.27, 0.1)); return b.done(); }
/** 穴から上がる淡い光と、床ににじむ光。足し算で描く */
function beamShape() {
  const n = 16, pos = [], col = [];
  const face = (P, Q, p, q) => { for (let k = 0; k < n; k++) { pos.push(...P(k), ...P(k + 1), ...Q(k + 1), ...P(k), ...Q(k + 1), ...Q(k)); for (const v of [p, p, q, p, q, q]) col.push(v, 0, 0); } };
  face(ringOf(n, 1, 0.05), ringOf(n, 1.12, 0.5), 0.24, 0.12); face(ringOf(n, 1.12, 0.5), ringOf(n, 1.2, 1.5), 0.12, 0); face(ringOf(n, 1.22, 0.03), ringOf(n, 1.62, 0.03), 0.5, 0);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return geo;
}
const bitShape = () => { const b = builder(); b.quad(T(1, 0.12), [-0.16, -0.11, 0], [0, -0.13, 0.05], [0.01, 0.12, 0.05], [-0.15, 0.13, 0]); b.quad(T(0.7), [0, -0.13, 0.05], [0.17, -0.1, -0.02], [0.14, 0.1, -0.02], [0.01, 0.12, 0.05]); return b.done(); };
function flagShape() {
  const b = builder(); box(b, T(0.7, 1), 0.06, 1.5, 0.06, 0, 0.35, 0);
  for (let i = 0; i < 4; i++) b.quad(T(i % 2 ? 1 : 0.84, 1), [0.03 + i * 0.24, 0.5, 0], [0.27 + i * 0.24, 0.5, 0], [0.27 + i * 0.24, 1.06, 0], [0.03 + i * 0.24, 1.06, 0]);
  return b.done();
}
/** 車線の色で自分で光る材料。頂点の色は T(濃さ, 白さ, ひらひら) */
function tintMaterial(time) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const put = (s, k, more) => { if (!s.includes(k)) throw new Error(`three の ${k} が無い`); return s.replace(k, `${k}\n${more}`); };
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = put(put(put(s.vertexShader, '#include <common>', 'uniform float uTime;'),
      '#include <color_vertex>', 'vColor.rgb = mix( instanceColor.rgb, vec3( 1.0 ), color.g ) * color.r;'),
    '#include <begin_vertex>', `float fw = uTime * 10.0 - abs( position.x ) * 2.6 + instanceColor.r * 2.0;
      transformed.z += sin( fw ) * 0.2 * color.b; transformed.y += cos( fw * 0.8 ) * 0.11 * color.b;`);
  };
  m.customProgramCacheKey = () => 'night-paper';
  return m;
}

// ---- 骨組み ----
// 指：[付け根 x, y, 開いたときの傾き, 節の長さ×3]
const FINGERS = [[-0.47, 1.02, 0.5, 0.46, 0.38, 0.4], [-0.13, 1.1, 0.13, 0.5, 0.42, 0.42], [0.22, 1.07, -0.24, 0.46, 0.4, 0.4], [0.54, 0.96, -0.55, 0.46, 0.42, 0.44]];
const ARM = 6, STRIP = 30; // 腕の節・長い紙のこま

export function createPaperView(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const time = { value: 0 }, skin = paintMaterial(0.72), ware = paintMaterial(0.34), tint = tintMaterial(time), all = [];
  const many = (geo, mat, n, order = 0) => {
    const mesh = new THREE.InstancedMesh(geo, mat, n); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); for (let i = 0; i < n; i++) mesh.setColorAt(i, WHITE); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = order; root.add(mesh); all.push(mesh); return mesh;
  };
  const M = {
    seg: many(bone(false), skin, MAX * (ARM + 9)), tip: many(bone(true), skin, MAX * 5), palm: many(palmShape(), skin, MAX), lids: many(lidShape(), skin, MAX * 2),
    rim: many(rimShape(), ware, MAX), board: many(lidBoard(), ware, MAX),
    eye: many(eyeShape(), tint, MAX * 2), pupil: many(pupilShape(), tint, MAX * 2), grin: many(grinShape(), tint, MAX), gasp: many(gaspShape(), tint, MAX),
    paper: many(paperShape(), tint, MAX), hole: many(holeShape(), tint, MAX), edge: many(lidGlow(), tint, MAX), bit: many(bitShape(), tint, BITS * 5), flag: many(flagShape(), tint, MAX),
    beam: many(beamShape(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, side: THREE.BackSide }), MAX, 3),
  };
  M.beam.material.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\n vColor.rgb = instanceColor.rgb * color.r;'); };
  // トイレットペーパーのような長い紙。毎コマ形が変わるので、全員分を1つの形にまとめて書きかえる。1こま = ふち・本体・ふち
  const QV = 12, strip = new THREE.BufferGeometry(), sp = new Float32Array(MAX * STRIP * QV * 3), sc = new Float32Array(MAX * STRIP * QV * 3), idx = [];
  for (let i = 0; i < MAX * STRIP * 3; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
  strip.setAttribute('position', new THREE.BufferAttribute(sp, 3).setUsage(THREE.DynamicDrawUsage)); strip.setAttribute('color', new THREE.BufferAttribute(sc, 3).setUsage(THREE.DynamicDrawUsage)); strip.setIndex(idx);
  const roll = new THREE.Mesh(strip, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide })); roll.frustumCulled = false; root.add(roll);
  let rolls = 0;

  // 骨組み（これは描かない）
  const node = (parent) => { const o = new THREE.Object3D(); parent?.add(o); return o; };
  const base = node(), body = node(base), hand = node(body), palm = node(hand), paper = node(hand), flag = node(hand), lidN = node(base), grin = node(palm), gasp = node(palm), tap = node(base);
  const eyes = [-1, 1].map((s) => { const e = node(palm); e.position.set(s * 0.27, 0.73, 0.25); const p = node(e), l = node(e); p.position.z = 0.045; l.position.z = 0.03; return { e, p, l, s }; });
  const fingers = FINGERS.map(([x, y, , a, b, c]) => { const j = [node(palm)]; j.push(node(j[0])); j.push(node(j[1])); j[0].position.set(x, y, 0.02); j[1].position.y = a; j[2].position.y = b; return { j, len: [a, b, c] }; });
  const thumb = (() => { const a = node(palm), b = node(a); a.position.set(-0.54, 0.2, 0.16); b.position.y = 0.5; return [a, b]; })();
  const taps = [-0.66, -0.26, 0.14, 0.52].map((x, i) => { const a = node(tap), b = node(a); a.position.set(x, 0, 1.0 - x * x * 0.35); b.position.y = 0.5 + (i === 1 ? 0.1 : i === 2 ? 0.06 : 0); return [a, b]; });
  grin.position.set(0.02, 0.47, 0.262); gasp.position.set(0, 0.42, 0.262);
  const m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), up = new THREE.Vector3(0, 1, 0), vs = new THREE.Vector3(), d3 = new THREE.Vector3(), a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), hue = new THREE.Color(), dim = new THREE.Color(), col = new THREE.Color();
  const P = [0, 1, 2, 3].map(() => new THREE.Vector3()); // 腕の線（ベジエ）
  const bez = (k, out) => { const i = 1 - k; return out.set(0, 0, 0).addScaledVector(P[0], i * i * i).addScaledVector(P[1], 3 * i * i * k).addScaledVector(P[2], 3 * i * k * k).addScaledVector(P[3], k * k * k); };
  const add = (mesh, matrix, color = WHITE) => { const n = mesh.count; if (n >= mesh.instanceMatrix.count) return; mesh.setMatrixAt(n, matrix); mesh.setColorAt(n, color); mesh.count++; };
  /** node の位置に、長さ len の節を置く */
  const limb = (mesh, o, len, thick = 1, color = WHITE) => add(mesh, m4.copy(o.matrixWorld).scale(vs.set(thick, len, thick)), color);

  const A0 = new THREE.Vector3(), A1 = new THREE.Vector3(), W0 = new THREE.Vector3(), W1 = new THREE.Vector3(), N0 = new THREE.Vector3();
  /** 長い紙を1本。line(u, 位置, 幅の向き) は base から見た場所 */
  function ribbon(color, line, width, shown = 1) {
    if (rolls >= MAX) return;
    const at = rolls++ * STRIP * QV * 3; line(0, A0, W0); A0.applyMatrix4(base.matrixWorld); W0.transformDirection(base.matrixWorld);
    for (let i = 0; i < STRIP; i++) {
      const u = (i + 1) / STRIP * shown; line(u, A1, W1); A1.applyMatrix4(base.matrixWorld); W1.transformDirection(base.matrixWorld);
      N0.copy(A1).sub(A0).cross(W1).normalize(); const light = 0.66 + 0.34 * abs(N0.z * 0.7 + N0.y * 0.5), hem = i % 4 === 3; // 4こまごとに、切り取り線
      let o = at + i * QV * 3;
      for (const [p, q, white] of LANES) {
        for (const [X, W, k] of [[A0, W0, p], [A0, W0, q], [A1, W1, q], [A1, W1, p]]) {
          sp[o] = X.x + W.x * k * width; sp[o + 1] = X.y + W.y * k * width; sp[o + 2] = X.z + W.z * k * width;
          const w = white || (hem && X === A1 ? 0.75 : 0.06); sc[o] = mix(color.r, 1, w) * light; sc[o + 1] = mix(color.g, 1, w) * light; sc[o + 2] = mix(color.b, 1, w) * light; o += 3;
        }
      }
      A0.copy(A1); W0.copy(W1);
    }
  }
  const LANES = [[-1, -0.84, 0.7], [-0.84, 0.84, 0], [0.84, 1, 0.7]];

  // ---- 1つ分の姿勢 ----
  // out 手の出ぐあい 0〜1 / peek 紙と指先ののぞきぐあい / open 穴 / lid ふたの角度 / grip 紙を握る / shock びっくり / white 白旗
  const Q = { x: 0, z: 0, turn: 0, mirror: 1, seed: 0, open: 0, lid: 0, glow: 1, out: 0, peek: 0, tap: 0, grip: 1, claw: 0, shock: 0, white: 0, cheer: 0, lunge: 0, squash: 0, look: 0, now: 0, color: RED, size: 1 };
  let curU = 0, curNow = 0, curSeed = 0;
  const coil = (u, X, W) => { // 腕に巻きついて上がり、先は手の横で大きく舞う
    const k = min(1, u / 0.7), a = u * 17 - curNow * 4 + curSeed, r = mix(0.36, 0.25, k); bez(k, X); W.set(0.15, 1, 0.1);
    if (u < 0.7) { X.x += cos(a) * r; X.z += sin(a) * r; X.y += body.position.y; return; }
    const v = (u - 0.7) / 0.3, c = smooth(v * 1.6); X.x += mix(cos(a) * r, -0.35 - v * 0.75 + 0.12 * sin(curNow * 6 - v * 5), c); X.z += mix(sin(a) * r, -0.35 + 0.22 * sin(curNow * 7 - v * 7), c); X.y += body.position.y + c * (0.1 + v * 1.0) + 0.16 * sin(curNow * 8 - v * 6) * v; W.set(0.55 * c, 1, 0.1 + 0.5 * sin(curNow * 7 - v * 6) * c);
  };
  const serpent = (u, X, W) => { // 穴から立ちのぼって、おいでおいで
    X.set(0.55 + sin(u * 6.5 - curNow * 7 + curSeed) * 0.42 * (0.25 + u), -0.25 + u * 1.9 * curU, -0.45 + cos(u * 5 - curNow * 5) * 0.2 * u); W.set(1, 0.15 * sin(curNow * 5 - u * 5), 0.55 * sin(u * 7 - curNow * 6));
  };
  function draw() {
    const { now, seed, color, open } = Q; hue.copy(color);
    base.position.set(Q.x, 0, Q.z); base.rotation.y = Q.turn; base.scale.set(Q.mirror * Q.size, Q.size, Q.size);
    // 穴とふた
    lidN.position.set(0, 0.1, -1.22); lidN.rotation.x = -Q.lid; lidN.scale.set(1, 1, mix(1, LID, smooth(Q.lid)));
    // 手
    const sink = -3.1 * (1 - Q.out), sway = sin(now * 5.2 + seed), L = Q.lunge, sq = Q.squash;
    body.position.y = sink;
    P[0].set(-0.25, -0.5, -0.15); P[1].set(1.25 + 0.15 * sway, 0.42, 0.3); P[2].set(0.75, 0.75 - sq * 0.3, -0.1); P[3].set(0.09 * sway - 0.05 + Q.cheer * 0.1 * sin(now * 14), 0.8 - 0.3 * sq - 0.06 * L + 0.05 * sin(now * 10.4) + Q.cheer * 0.06 * abs(sin(now * 9)), 0.1 + 0.3 * L - 0.35 * Q.shock);
    hand.position.copy(P[3]); hand.rotation.set(-0.16 - 0.2 * L - 0.34 * Q.shock + 0.05 * sin(now * 7), -0.1 * sway, 0.17 * sway * (1 - Q.shock) + Q.white * 0.25 * sin(now * 22)); hand.scale.set(S * (1 + sq * 0.16), S * (1 - sq * 0.3), S);
    fingers.forEach(({ j }, i) => {
      const pinky = i === 3, grip = pinky ? Q.grip : 0, wig = sin(now * 8.5 - i * 0.9 + seed), c = Q.claw, tight = pinky ? 0 : Q.white * (i === 2 ? 1 : 0), open = 1 - Q.claw;
      j[0].rotation.set(mix(mix(0.12 + 0.1 * wig, 0.55 + 0.1 * wig, c) - 0.35 * Q.shock * (1 - tight), 1.45, max(grip, tight)), 0, FINGERS[i][2] * (1 + 0.5 * Q.shock + 0.12 * wig) * (0.35 + 0.65 * open + 0.5 * c) * (1 - grip));
      j[1].rotation.x = mix(0.2 + 0.16 * wig + 0.75 * c - 0.2 * Q.shock, 1.35, max(grip, tight)); j[2].rotation.x = mix(0.22 + 0.16 * wig + 0.7 * c - 0.2 * Q.shock, 0.75, max(grip, tight));
    });
    thumb[0].rotation.set(mix(0.1, 1.5, Q.grip), 0, mix(0.95, -0.8, Q.grip)); thumb[1].rotation.set(0.25 * Q.grip, 0, mix(-0.2, -0.85, Q.grip));
    const blink = (now * 0.9 + seed * 0.37) % 1 < 0.06 && Q.shock < 0.2;
    for (const { e, p, l, s } of eyes) {
      e.scale.setScalar(1 + 0.42 * Q.shock + (s > 0 ? 0.1 : 0)); p.position.x = clamp(Q.look * Q.mirror) * 0.085 + 0.085 * clamp(Q.look * Q.mirror, -1, 0); p.position.y = -0.045 - 0.03 * L + 0.05 * Q.shock; p.scale.setScalar(mix(1, 0.5, Q.shock));
      l.position.y = blink ? -0.05 : mix(0.055 + (s > 0 ? 0.03 : 0) + 0.02 * sin(now * 3), 0.28, Q.shock); l.scale.set(1, mix(1, 0.2, Q.shock), 1); l.rotation.z = -s * 0.1 * (1 - Q.shock);
    }
    grin.scale.set(1 + 0.06 * sway, 1 + 0.3 * L + Q.cheer * 0.4 * abs(sin(now * 9)), 1); grin.rotation.z = 0.06 * sway; gasp.scale.setScalar(0.9 + 0.1 * sin(now * 30));
    const peeking = Q.out < 0.02;
    paper.position.set(0, 0.0, 0.34); paper.rotation.set(0.05 * sway, 0, 0.09 * sin(now * 6.4 + seed)); paper.scale.set(Q.mirror, 1, 1);
    flag.position.set(-1.0, 0.72, 0.3); flag.rotation.set(0, 0, 0.25 + 0.4 * sin(now * 20)); flag.scale.set(-1.15, 1.15, 1.15); // 親指の先で、外へ向けて振る
    base.updateMatrixWorld(true);

    if (open > 0.01) {
      m4.copy(base.matrixWorld).multiply(W4.compose(a3.set(0, 0.035, 0), q4.setFromEuler(e4.set(0, now * 2.2, 0)), vs.set(open, 1, open))); dim.copy(hue).multiplyScalar(Q.glow); add(M.hole, m4, dim);
      m4.copy(base.matrixWorld).scale(vs.set(open, 0.4 + 0.6 * open, open)); add(M.rim, m4);
      m4.copy(base.matrixWorld).scale(vs.set(open * Q.mirror, 1, open)); add(M.beam, m4, dim); // 内側の面だけ描く（穴の黒の上に光をかぶせない）。左右を裏返さない
      m4.copy(lidN.matrixWorld).scale(vs.set(open, 1, open)); add(M.board, m4); add(M.edge, m4, dim);
    }
    if (peeking) {
      if (Q.peek > 0.02) {
        curU = Q.peek; curNow = now; curSeed = seed; ribbon(hue, serpent, 0.15);
        m4.copy(base.matrixWorld).multiply(W4.compose(a3.set(-0.22, -0.75 + 1.0 * Q.peek, -0.1), q4.setFromEuler(e4.set(-0.15, 0.2 * sway, 0.32 * sin(now * 6 + seed) + 0.9)), vs.set(0.5 * Q.mirror, 0.72, 0.6))); add(M.paper, m4, hue);
      }
      if (Q.tap > 0.02) taps.forEach(([a, b], i) => {
        const hit = max(0, sin(now * 11 - i * 0.85)); a.position.y = -0.62 + 0.55 * clamp(Q.tap * 1.5 - i * 0.12); a.rotation.set(0.25 - 0.28 * hit, 0, -0.16 * (i - 1.5) * 0.6); b.rotation.x = 1.35 - 0.5 * hit; a.updateMatrixWorld(true);
        limb(M.seg, a, b.position.y, 0.82); limb(M.tip, b, 0.5, 0.82);
      });
      return;
    }
    for (let i = 0; i < ARM; i++) { // 腕。下ほど、穴の暗がりに沈む
      bez(i / ARM, a3); bez((i + 1) / ARM, b3); d3.copy(b3).sub(a3); const len = d3.length(); a3.y += sink;
      m4.copy(base.matrixWorld).multiply(W4.compose(a3, q4.setFromUnitVectors(up, d3.divideScalar(len)), vs.set(0.92 + (i === 2 ? 0.25 : 0), len, 0.92 + (i === 2 ? 0.25 : 0)))); add(M.seg, m4, col.setRGB(1, 1, 1).lerp(SHADOW, 0.75 * (1 - i / ARM) ** 1.5));
    }
    add(M.palm, palm.matrixWorld);
    for (const { j, len } of fingers) { limb(M.seg, j[0], len[0]); limb(M.seg, j[1], len[1], 0.92); limb(M.tip, j[2], len[2], 0.9); }
    limb(M.seg, thumb[0], 0.5, 1.12); limb(M.tip, thumb[1], 0.5, 1.05);
    for (const { e, p, l } of eyes) { add(M.eye, e.matrixWorld); add(M.pupil, p.matrixWorld); add(M.lids, l.matrixWorld); }
    if (Q.shock > 0.35) add(M.gasp, gasp.matrixWorld, MOUTH); else add(M.grin, grin.matrixWorld, MOUTH);
    if (Q.grip > 0.5) { add(M.paper, paper.matrixWorld, hue); curNow = now; curSeed = seed; ribbon(hue, coil, 0.12); }
    if (Q.white > 0.05) add(M.flag, m4.copy(flag.matrixWorld).scale(vs.setScalar(Q.white)));
  }
  const W4 = new THREE.Matrix4(), SHADOW = new THREE.Color('#3a3560');

  /** 破れた紙の花吹雪。主人公といっしょに少し進みながら散る */
  function burst(o, s, color, x, z) {
    for (let i = 0; i < BITS; i++) {
      const r = (k) => hash(o.id * 31 + i, k), a = r(1) * TAU, v = 1.5 + r(2) * 4.5, k = 1 - Math.exp(-3.2 * s), fade = smooth((1.05 - s) / 0.3);
      a3.set(clamp(x + cos(a) * v * k * 0.9, -6.2, 6.2), max(0.06, 1.1 + (1.5 + r(3) * 4.2) * s * 1.3 - 4.6 * s * s), z - k * (3 + r(4) * 9) + sin(a) * 0.8 * k); a3.x += sin(s * 9 + i) * 0.12;
      add(M.bit, m4.compose(a3, q4.setFromEuler(e4.set(s * (6 + r(5) * 9) + i, s * (4 + r(6) * 8), i)), vs.setScalar((0.8 + r(7) * 1.1) * fade)), r(8) < 0.2 ? WHITE : color);
    }
  }
  const begin = () => { for (const mesh of all) mesh.count = 0; rolls = 0; };
  function flush() {
    for (const mesh of all) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
    strip.setDrawRange(0, rolls * STRIP * 18); strip.attributes.position.needsUpdate = strip.attributes.color.needsUpdate = true;
  }

  function pose(run, b, o, i, now) {
    const { t } = run, s = o.smash ? t - o.smash.t : -1, gap = run.gapTo(o), red = (i + (hash(b.list[0].id, 2) < 0.5 ? 1 : 0)) % 2 === 0, color = red ? RED : BLUE, x = run.laneX(o.lane);
    if (t < b.mark || gap > 178 || (s < 0 && gap < -9) || s > 1.1) return;
    const a = t - b.mark, c = t - b.open, d = t - b.land, two = b.list.length > 1, seed = two ? i * PI + b.k : hash(o.id, 6) * 6; // 2つなら、左右の手がかわるがわる紙を振る
    const shut = smooth((t - b.end - 0.12) / 0.3) * (run.over || s >= 0 ? 0 : 1);
    Object.assign(Q, { x, z: -gap, turn: 0, size: 1, color, seed, now, mirror: o.lane === 0 ? -1 : o.lane === 2 ? 1 : two ? (b.list[1 - i].lane === 0 ? 1 : -1) : hash(o.id, 7) < 0.5 ? 1 : -1, grip: 1, shock: 0, white: 0, cheer: 0, squash: 0 });
    Q.open = clamp(pop(a / 0.42, 1.2), 0, 1.05) * (1 - shut); Q.glow = mix(0.45, 1, smooth(c / 0.12)) * (0.9 + 0.1 * sin(now * 13 + seed));
    const rattle = abs(sin(a * 30)) * 0.3 * smooth(a / 0.2); Q.lid = mix(0.06 + rattle, 1.5, pop(c / 0.26, 2.2)) * (1 - shut); // ガタガタ……パカッ
    const duck = smooth((d + 0.3) / 0.16); // 出る直前に、ひゅっと引っ込む
    Q.peek = pop((c - 0.06) / 0.35, 1.4) * (1 - duck); Q.tap = smooth((c - 0.3) / 0.25) * (1 - duck);
    Q.out = d < -0.1 ? 0 : clamp(pop((d + 0.1) / 0.17, 0.9), 0.021, 1.04) * (1 - shut); Q.squash = d < 0.05 ? -0.35 * clamp(-d / 0.1) : 0.5 * sin(clamp((d - 0.05) / 0.16) * PI) * (d < 0.21 ? 1 : 0);
    Q.lunge = smooth((15 - gap) / 11); Q.claw = clamp(mix(1, 0.05, pop((d - 0.02) / 0.16, 2.4)) + 0.2 * Q.lunge, -0.25, 1); Q.look = clamp((run.x - x) / 3.4, -1, 1);
    if (run.over && d > 0) { Q.cheer = 1; Q.claw = 0.1; Q.lunge = 0.5; }
    if (s >= 0) { // 紙がビリビリに散って、手はびっくり。穴ごと床をすべって逃げながら白旗、ふたがパタン
      const way = o.lane === 1 ? o.smash.side : o.lane - 1, k = 1 - (1 - clamp(s / 0.75)) ** 2, bye = smooth((s - 0.62) / 0.24);
      Object.assign(Q, { x: mix(x, way * 5.25, smooth(s / 0.45)), z: -1.6 - 9.5 * k, turn: way * -0.3 * k, grip: 0, claw: 0, lunge: 0, peek: 0, tap: 0, out: max(0.021, (1 - bye) * (1 + 0.1 * abs(sin(s * 14)) * (1 - k))), shock: 1 - 0.45 * smooth((s - 0.35) / 0.2), white: pop((s - 0.14) / 0.16, 2), squash: 0.6 * sin(clamp(s / 0.14) * PI), look: -way, lid: mix(1.5 + 0.2 * sin(s * 40), 0, smooth((s - 0.78) / 0.12)), open: 1 - smooth((s - 0.9) / 0.16), glow: 1 - smooth((s - 0.8) / 0.2), size: 1 });
      burst(o, s, color, x, -1.4);
    }
    draw();
  }
  return {
    hide() { root.visible = false; },
    sync(run, now) {
      const sets = run.inside ? [] : run.sets.filter((s) => s.kind === 'paper'); root.visible = !!sets.length; if (!sets.length) return;
      begin(); time.value = now;
      for (const set of sets) for (const b of set.beats) for (let i = 0; i < b.list.length; i++) pose(run, b, b.list[i], i, now);
      flush();
    },
    warm(render) { // 出た瞬間に止まらないよう、全部の部品を1回描いておく
      begin(); Object.assign(Q, { x: 0, z: -12, turn: 0, mirror: 1, size: 1, open: 1, lid: 1.4, glow: 1, peek: 1, tap: 1, out: 0, now: 0, color: RED }); draw();
      Object.assign(Q, { z: -18, out: 1, grip: 1, shock: 0, white: 1 }); draw(); Q.shock = 1; draw(); burst({ id: 1 }, 0.2, BLUE, 0, -10); flush();
      root.visible = true; render(); root.visible = false; begin();
    },
  };
}
