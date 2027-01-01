import * as THREE from 'three';
import { builder, paintMaterial } from '../builder.js';

// 川へ飛んでくる魚の絵：予兆の的・水の下の影・泡、サケ・トビウオ・川のヌシ、水しぶき。ルールは river-run.js
// 動きは run.t と障害物の番号だけで決まる。同じ物は1回の描画にまとめ、数は最初に決めて使い回す。魚の頭は +Z（こちら）向き。
const { sin, cos, abs, min, max, PI } = Math, TAU = PI * 2;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), smooth = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
const hash = (a, b = 0) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul((b | 0) + 91, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const C = (c) => new THREE.Color(c);
const AFTER = 0.95, CARRY = 0.9; // しぶきが続く秒数・船の速さにどれだけ付いてくるか（付いてこないと、一瞬で後ろへ消える）
const MAX = { fish: 8, flyer: 48, boss: 3, mark: 10, drop: 640, crown: 40, ring: 40, pillar: 4, bubble: 150 };
const PART = { body: 0, pupil: 1, dizzy: 2, wing: 3, feeler: 4 };

// ---- 形 ----
/** part(種類, 描く)。種類は頂点の計算で使う（目を回す・はばたく・ひげがゆれる） */
function parts(define) {
  const pos = [], col = [], tag = [];
  define((kind, draw) => { const b = builder(); draw(b); const g = b.done(); for (const v of g.attributes.position.array) pos.push(v); for (const v of g.attributes.color.array) col.push(v); for (let i = 0; i < g.attributes.position.count; i++) tag.push(PART[kind]); });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('tag', new THREE.Float32BufferAttribute(tag, 1));
  g.computeVertexNormals();
  return g;
}
/** 輪切りをつないだ胴。rings = [[z, 横, 縦, 中心の高さ, 口の切れこみ], …]、paint(段, 面の向き 上=1・下=-1, 面) → 色 */
function hull(b, n, rings, paint) {
  const P = ([z, rx, ry, y = 0, cut = 0], k) => { const a = (k + 0.5) / n * TAU, c = cos(a), s = sin(a); return [c * rx, y + s * ry, z - cut * abs(c)]; };
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < n; k++) b.quad(C(paint(i, sin((k + 1) / n * TAU), k)), P(rings[i], k), P(rings[i], k + 1), P(rings[i + 1], k + 1), P(rings[i + 1], k));
}
const fin = (b, c, ...p) => { for (let i = 1; i < p.length - 1; i++) b.tri(C(Array.isArray(c) ? c[i % c.length] : c), p[0], p[i], p[i + 1]); };
const mirror = (f) => { f(1); f(-1); };
/** 横を向いた目。s = 左右 */
function eye(part, x, y, z, r, yaw, pupil = 0.45, lid = null) { // lid = ねむそうな、まぶたの色
  const geo = new THREE.CylinderGeometry(1, 1, 1, 9).rotateX(PI / 2), put = (b, s, c, k, out, dx = 0, dy = 0) => { const a = s * yaw, nx = sin(a), nz = cos(a); b.add(geo, c, [s * x + nx * out + nz * dx * s, y + dy, z + nz * out - nx * dx * s], [0, a, 0], [r * k, r * k, 0.05]); };
  part('body', (b) => mirror((s) => { put(b, s, '#20303a', 1.2, 0); put(b, s, '#ffffff', 1, 0.04); if (lid) { const a = s * yaw, half = new THREE.CylinderGeometry(1, 1, 1, 7, 1, false, -PI / 2, PI).rotateX(-PI / 2); b.add(half, lid, [s * x + sin(a) * 0.12, y + r * 0.08, z + cos(a) * 0.12], [0, a, 0], [r * 1.12, r * 1.12, 0.06]); } }));
  part('pupil', (b) => mirror((s) => put(b, s, '#14181d', pupil, 0.08, -r * 0.2, lid ? -r * 0.3 : -r * 0.05)));
  part('dizzy', (b) => mirror((s) => { const a = s * yaw, nx = sin(a), nz = cos(a), Q = (t, d) => { const u = cos(t) * d * r * 0.9, v = sin(t) * d * r * 0.9; return [s * x + nx * 0.085 + nz * u, y + v, z + nz * 0.085 - nx * u]; }; // ぐるぐる目
    for (let i = 0; i < 14; i++) { const t0 = i * 0.8, t1 = t0 + 0.8, d0 = i / 14, d1 = (i + 1) / 14; b.quad(C('#14181d'), Q(t0, d0), Q(t1, d1), Q(t1, max(0, d1 - 0.16)), Q(t0, max(0, d0 - 0.16))); } }));
}
const salmonShape = () => parts((part) => {
  const red = '#ff4a26', back = '#3f6a86', silver = '#e8f3f7', belly = '#fff4ea';
  part('body', (b) => {
    hull(b, 10, [[-1.02, 0.05, 0.16], [-0.62, 0.15, 0.24], [-0.1, 0.29, 0.42], [0.42, 0.34, 0.48], [0.8, 0.32, 0.44]], (i, up, k) => (up > 0.75 ? back : up > 0.35 ? (k + i) % 2 ? '#5b8aa5' : back : up > -0.25 ? red : up > -0.7 ? silver : belly));
    hull(b, 10, [[0.8, 0.32, 0.44], [1.1, 0.31, 0.43, 0, 0.1], [1.34, 0.27, 0.42, 0, 0.3]], (i, up) => (up > 0.5 ? back : up > -0.3 ? '#c9dde6' : silver)); // 頭
    hull(b, 10, [[1.34, 0.27, 0.42, 0, 0.3], [1.37, 0.21, 0.34, 0, 0.3], [0.9, 0.12, 0.16, 0, 0]], (i) => (i ? '#8f1430' : '#ffb199')); // くちびると、大きく開いた口の中
    b.tri(C('#8f1430'), [-0.14, -0.1, 0.9], [0.14, -0.1, 0.9], [0, 0.16, 0.9]);
    b.quad(C('#ff7f93'), [-0.09, -0.2, 0.95], [0.09, -0.2, 0.95], [0.07, -0.24, 1.26], [-0.07, -0.24, 1.26]); // 舌
    fin(b, silver, [0, 0.46, 1.5], [-0.1, 0.36, 1.33], [0, 0.26, 1.42], [0.1, 0.36, 1.33]); fin(b, silver, [0, -0.2, 1.46], [-0.1, -0.38, 1.3], [0, -0.44, 1.42], [0.1, -0.38, 1.3]); // かぎ鼻・しゃくれ
    for (const x of [-0.1, 0.1]) fin(b, '#ffffff', [x - 0.04, 0.3, 1.34], [x + 0.04, 0.3, 1.34], [x, 0.18, 1.36]);
    for (const [x, z] of [[0.04, -0.4], [-0.07, 0], [0.09, 0.3], [-0.05, 0.6]]) b.add(new THREE.OctahedronGeometry(0.06), '#21404f', [x, 0.28 + (z + 0.5) * 0.19, z]); // 背の点
    fin(b, [red, '#ff8a4a'], [0, 0.34, -0.1], [0, 0.78, -0.2], [0, 0.72, 0.12], [0, 0.42, 0.44]); fin(b, red, [0, 0.2, -0.64], [0, 0.42, -0.84], [0, 0.18, -0.84]); fin(b, red, [0, -0.3, -0.3], [0, -0.66, -0.62], [0, -0.2, -0.62]);
    fin(b, [red, '#ff8a4a'], [0, 0, -0.92], [0, 0.58, -1.46], [0, 0.2, -1.26], [0, -0.2, -1.26], [0, -0.58, -1.46]); // 尾
    mirror((s) => { fin(b, '#1f3c4c', [s * 0.15, 0.4, 1.12], [s * 0.34, 0.3, 0.92], [s * 0.34, 0.37, 0.88], [s * 0.17, 0.48, 1.08]); }); // 必死なまゆ
  });
  part('wing', (b) => mirror((s) => fin(b, [red, '#ff8a4a'], [s * 0.28, -0.16, 0.66], [s * 0.86, -0.3, 0.3], [s * 0.74, -0.34, 0.02], [s * 0.27, -0.2, 0.36])));
  eye(part, 0.3, 0.17, 0.99, 0.15, 1.0, 0.4);
});
const flyerShape = () => parts((part) => {
  const back = '#1f5fe0';
  part('body', (b) => {
    hull(b, 8, [[-0.5, 0.02, 0.06], [-0.2, 0.09, 0.11], [0.18, 0.13, 0.15], [0.42, 0.1, 0.12], [0.56, 0.03, 0.03]], (i, up, k) => (up > 0.8 ? '#143fa8' : up > 0.1 ? back : up > -0.5 ? '#bfe6ff' : '#ffffff'));
    fin(b, '#3d83f5', [0, 0, -0.44], [0, 0.22, -0.72], [0, 0, -0.56], [0, -0.3, -0.78]);
  });
  part('pupil', (b) => mirror((s) => b.add(new THREE.OctahedronGeometry(0.03), '#14181d', [s * 0.135, 0.035, 0.4])));
  part('body', (b) => mirror((s) => b.add(new THREE.SphereGeometry(0.055, 6, 4), '#ffffff', [s * 0.095, 0.035, 0.38])));
  part('dizzy', (b) => mirror((s) => { b.add(new THREE.BoxGeometry(0.02, 0.09, 0.02), '#14181d', [s * 0.155, 0.035, 0.38], [0.8, 0, 0]); b.add(new THREE.BoxGeometry(0.02, 0.09, 0.02), '#14181d', [s * 0.155, 0.035, 0.38], [-0.8, 0, 0]); }));
});
/** 透ける大きなひれ。すじと縁は白い */
const wingShape = () => parts((part) => part('wing', (b) => mirror((s) => {
  const root = [s * 0.1, 0.04, 0.22], tip = [[0.62, 0.3, 0.16], [0.74, 0.28, 0], [0.66, 0.22, -0.16], [0.46, 0.14, -0.27], [0.12, 0.03, -0.12]].map(([x, y, z]) => [s * x, y, z]);
  for (let i = 0; i < 4; i++) { const k = (p) => p.map((v, j) => mix(root[j], v, 0.88)); b.tri(C(i % 2 ? '#5cc8ff' : '#a5e6ff'), root, k(tip[i]), k(tip[i + 1])); b.quad(C('#ffffff'), k(tip[i]), tip[i], tip[i + 1], k(tip[i + 1])); }
  const a = [s * 0.05, -0.04, -0.2]; b.tri(C('#a5e6ff'), a, [s * 0.34, 0.03, -0.36], [s * 0.06, -0.03, -0.38]);
})));
const bossShape = () => parts((part) => {
  const dark = ['#3b4a5c', '#465869', '#33414f'], belly = '#ffe9b8', side = '#7d8f86';
  const skin = (i, up, k) => (up > 0.3 ? dark[(i * 2 + k) % 3] : up > -0.25 ? side : up > -0.6 ? '#e9cf95' : belly);
  part('body', (b) => {
    hull(b, 14, [[-1.75, 0.16, 0.4, 0.1], [-1.1, 0.72, 0.62, 0.05], [-0.2, 1.55, 0.98], [0.8, 2.2, 1.2], [1.6, 2.5, 1.24], [2.05, 2.42, 1.12, 0, 0.3], [2.35, 2.2, 0.78, -0.24, 0.42]], skin);
    hull(b, 14, [[2.35, 2.2, 0.78, -0.24, 0.42], [2.58, 2.16, 0.78, -0.26, 0.46], [2.54, 1.86, 0.58, -0.26, 0.46]], (i, up) => (i ? '#d9776f' : up > 0 ? '#f0a08e' : '#ffc0a4')); // 厚いくちびる
    hull(b, 14, [[2.54, 1.86, 0.58, -0.26, 0.46], [1.6, 1.5, 0.5, -0.2], [0.9, 0.5, 0.2, -0.2], [0.85, 0, 0, -0.2]], (i) => (i ? '#3a0c1e' : '#8a1f3a'));
    b.add(new THREE.SphereGeometry(1, 8, 4), '#ff8095', [0, -0.64, 1.7], [0, 0, 0], [0.95, 0.16, 0.7]); // 舌
    for (let k = -3; k <= 3; k++) if (k) { const y = 0.3 - abs(k) * 0.045; fin(b, '#fffbe8', [k * 0.42 - 0.1, y, 2.42], [k * 0.42 + 0.1, y, 2.42], [k * 0.42, y - 0.22, 2.44]); }
    fin(b, ['#46586a', '#5d7285'], [0, 0.1, -1.6], [0, 1.0, -2.1], [0, 0.75, -2.5], [0, -0.1, -2.4], [0, -0.6, -2.0]); // 尾
    fin(b, '#5d7285', [0, 0.9, -0.5], [0, 1.6, -0.75], [0, 1.0, 0.25]);
    // 水草の冠と、睡蓮の花
    for (let i = 0; i < 11; i++) { const a = i / 11 * TAU, X = (q, d) => [cos(a + q) * d * 0.85, 0, 1.3 + sin(a + q) * d * 0.5], h = i % 2 ? 0.5 : 0.82, p = X(-0.27, 1), q = X(0.27, 1), t = X(0.06, 1.25); p[1] = q[1] = 1.1; t[1] = 1.1 + h; b.tri(C(i % 2 ? '#2fb457' : '#7ede4a'), p, q, t); const u = X(-0.1, 1.05), v = X(0.1, 1.05), w = X(0, 1.5); u[1] = v[1] = 1.2; w[1] = 0.84; b.tri(C('#1f9a4c'), u, v, w); }
    for (let i = 0; i < 7; i++) { const a = i / 7 * TAU; fin(b, i % 2 ? '#ff8fc4' : '#ffd0e6', [0.5, 1.3, 1.86], [0.5 + cos(a - 0.4) * 0.17, 1.3 + sin(a - 0.4) * 0.17, 1.92], [0.5 + cos(a) * 0.3, 1.3 + sin(a) * 0.3, 1.98], [0.5 + cos(a + 0.4) * 0.17, 1.3 + sin(a + 0.4) * 0.17, 1.92]); }
    b.add(new THREE.OctahedronGeometry(0.1), '#ffd838', [0.5, 1.3, 1.98]);
  });
  part('wing', (b) => mirror((s) => fin(b, ['#5d7285', '#46586a'], [s * 2.1, -0.2, 1.1], [s * 2.95, 0.1, 0.75], [s * 3, -0.1, 0.2], [s * 2.5, -0.3, -0.1], [s * 1.6, -0.3, 0.2])));
  part('feeler', (b) => mirror((s) => { // 長いひげ
    for (const line of [[[1.9, 0.5, 2.1], [2.5, 1.0, 2.6], [2.95, 1.15, 2.4], [3.15, 0.8, 1.9], [3.1, 0.5, 1.4]], [[0.95, -0.95, 2.45], [1.25, -1.2, 2.9], [1.7, -1.1, 3.1], [2.0, -0.8, 3.05]]])
      for (let i = 0; i < line.length - 1; i++) { const r = 0.1 * (1 - i / line.length), q = 0.1 * (1 - (i + 1) / line.length), [x, y, z] = line[i], [X, Y, Z] = line[i + 1]; b.quad(C('#ffcf8a'), [s * x, y + r, z], [s * X, Y + q, Z], [s * X, Y - q, Z], [s * x, y - r, z]); b.quad(C('#e8a763'), [s * x, y, z + r], [s * X, Y, Z + q], [s * X, Y, Z - q], [s * x, y, z - r]); }
  }));
  eye(part, 1.2, 0.84, 2.16, 0.27, 0.2, 0.32, '#5d7285');
});
const flat = (draw) => parts((part) => part('body', draw));
const arcs = (n, f) => { for (let i = 0; i < n; i++) f(i, (a, r, y) => [cos(a) * r, y, sin(a) * r], i / n * TAU, (i + 1) / n * TAU); };
/** 的：白と朱の、厚みのある輪と、まん中の丸。半径1 */
const targetShape = () => flat((b) => {
  arcs(24, (i, P, a, c) => { const col = C((i >> 1) % 2 ? '#ffffff' : '#ff3d1f'), dim = C((i >> 1) % 2 ? '#d7f2f4' : '#c9260f'); b.quad(col, P(a, 0.8, 0.14), P(c, 0.8, 0.14), P(c, 0.96, 0.16), P(a, 0.96, 0.16)); b.quad(dim, P(a, 0.96, 0.16), P(c, 0.96, 0.16), P(c, 1.02, 0), P(a, 1.02, 0)); b.quad(dim, P(a, 0.8, 0.14), P(c, 0.8, 0.14), P(c, 0.74, 0), P(a, 0.74, 0)); });
  arcs(12, (i, P, a, c) => { b.quad(C('#ffffff'), P(a, 0.42, 0.06), P(c, 0.42, 0.06), P(c, 0.56, 0.06), P(a, 0.56, 0.06)); b.tri(C('#ff3d1f'), [0, 0.1, 0], P(a, 0.27, 0.07), P(c, 0.27, 0.07)); });
});
const shadowShape = () => flat((b) => fin(b, '#06343c', [0, 0, 0.1], [0, 0, 1], [0.26, 0, 0.72], [0.34, 0, 0.3], [0.24, 0, -0.2], [0.07, 0, -0.6], [0.34, 0, -1], [0, 0, -0.8], [-0.34, 0, -1], [-0.07, 0, -0.6], [-0.24, 0, -0.2], [-0.34, 0, 0.3], [-0.26, 0, 0.72], [0, 0, 1]));
/** 王冠の形の水しぶき。半径1・高さ1 */
const crownShape = () => flat((b) => arcs(13, (i, P, a, c) => {
  const m = (a + c) / 2, h = 0.72 + 0.28 * hash(i, 3), lo = 0.42; b.quad(C(i % 2 ? '#39c7cf' : '#56d6da'), P(a, 0.72, 0), P(c, 0.72, 0), P(c, 0.94, lo), P(a, 0.94, lo)); b.tri(C(i % 2 ? '#c9fbf8' : '#ffffff'), P(a, 0.94, lo), P(c, 0.94, lo), P(m, 1.32, h));
  b.add(new THREE.OctahedronGeometry(0.07), '#ffffff', P(m, 1.42, h + 0.1));
}));
const rippleShape = () => flat((b) => arcs(18, (i, P, a, c) => { const r = (k) => 0.84 + 0.08 * (k % 2), j = i + 1; b.quad(C(i % 3 ? '#ffffff' : '#c4f6f2'), P(a, r(i), 0), P(c, r(j), 0), P(c, 1, 0), P(a, 1, 0)); }));
/** 特大の水柱。高さ1 */
const pillarShape = () => flat((b) => { const R = [[0, 1], [0.3, 0.62], [0.62, 0.5], [0.86, 0.62]], at = (P, a, k, i) => P(a, R[k][1] * (0.86 + 0.28 * hash(i % 11, k)), R[k][0]); arcs(11, (i, P, a, c) => { for (let k = 0; k < 3; k++) b.quad(C(['#35bfc9', '#7fe6e6', '#d2fbf8'][k + (i % 2 && k < 2 ? 1 : 0)]), at(P, a, k, i), at(P, c, k, i + 1), at(P, c, k + 1, i + 1), at(P, a, k + 1, i)); b.tri(C('#ffffff'), at(P, a, 3, i), at(P, c, 3, i + 1), P((a + c) / 2, 0.9 + 0.3 * hash(i, 9), 0.95 + 0.2 * hash(i, 7))); }); });
/** もり上がる水面。半径1・高さ1 */
const swellShape = () => flat((b) => { const R = [[1, 0], [0.8, 0.42], [0.45, 0.84], [0, 1]]; arcs(14, (i, P, a, c) => { for (let k = 0; k < 3; k++) b.quad(C(k === 0 && i % 2 ? '#e9fffb' : ['#2fc4bb', '#62dccd', '#a4f0e4', '#e9fffb'][k + (i % 2)]), P(a, ...R[k]), P(c, ...R[k]), P(c, ...R[k + 1]), P(a, ...R[k + 1])); }); });
const streakShape = () => flat((b) => { b.quad(C('#ffffff'), [-0.5, 0, 0], [0.5, 0, 0], [0.16, 0, -0.45], [-0.16, 0, -0.45]); b.tri(C('#d9fffb'), [-0.16, 0, -0.45], [0.16, 0, -0.45], [0, 0, -1]); });

// ---- 材料：fx = くねりの調子・くねりの大きさ・目を回す(0/1)・透け具合 ----
function material(glow, more, len = 0) {
  const m = paintMaterial(glow, more), base = m.onBeforeCompile;
  const put = (s, k, t) => { if (!s.includes(k)) throw new Error(`three の ${k} が無い`); return s.replace(k, `${k}\n${t}`); };
  m.onBeforeCompile = (s) => {
    base(s);
    s.vertexShader = put(put(s.vertexShader, '#include <common>', 'attribute float tag; attribute vec4 fx; varying float vFade;'), '#include <begin_vertex>', `vFade = fx.w;
      ${len ? `if ( ( tag > 0.5 && tag < 1.5 && fx.z > 0.5 ) || ( tag > 1.5 && tag < 2.5 && fx.z < 0.5 ) ) transformed = vec3( 0.0 );
      if ( tag > 2.5 && tag < 3.5 ) transformed.y += abs( position.x ) * 0.28 * sin( fx.x * 2.0 );
      if ( tag > 3.5 ) transformed.y += ( abs( position.x ) - 0.9 ) * 0.22 * sin( fx.x * 1.3 + position.z * 2.0 );
      float back = clamp( 0.62 - position.z / ${len.toFixed(2)}, 0.0, 1.2 );
      transformed.x += fx.y * sin( fx.x + position.z * ${(4.2 / len).toFixed(3)} ) * ( 0.12 + back * back );` : ''}`);
    s.fragmentShader = put(put(s.fragmentShader, '#include <common>', 'varying float vFade;'), '#include <color_fragment>', 'diffuseColor.a *= vFade;');
  };
  m.customProgramCacheKey = () => `fish${len}`;
  return m;
}

export function createFishView(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const pools = [], M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), at = new THREE.Vector3(), size = new THREE.Vector3();
  function pool(geo, mat, cap, order = 0) {
    const mesh = new THREE.InstancedMesh(geo, mat, cap), fx = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4).fill(1), 4);
    fx.setUsage(THREE.DynamicDrawUsage); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('fx', fx);
    for (let i = 0; i < cap; i++) mesh.setMatrixAt(i, M.identity());
    mesh.frustumCulled = false; mesh.renderOrder = order; root.add(mesh);
    const p = {
      mesh, n: 0,
      put(x, y, z, sx, sy, sz, rx = 0, ry = 0, rz = 0, a = 0, b = 0, c = 0, fade = 1) {
        if (p.n >= cap || z > 9 || z < -190) return; // カメラより後ろと、霧の向こうは描かない
        mesh.setMatrixAt(p.n, M.compose(at.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), size.set(sx, sy, sz))); fx.setXYZW(p.n++, a, b, c, fade);
      },
      done() { mesh.count = p.n; mesh.visible = p.n > 0; if (p.n) { mesh.instanceMatrix.needsUpdate = true; fx.needsUpdate = true; } },
    };
    pools.push(p); return p;
  }
  const solid = material(0.5, {}), clear = material(0.62, { transparent: true, depthWrite: false, roughness: 0.25 }), dark = material(0, { transparent: true, depthWrite: false, roughness: 1 });
  const shade = pool(shadowShape(), dark, 60, 2), streak = pool(streakShape(), clear, 60, 3), ripple = pool(rippleShape(), clear, MAX.ring, 3);
  const swell = pool(swellShape(), material(0.35, { transparent: true, roughness: 0.25 }), 4, 3), target = pool(targetShape(), solid, MAX.mark, 4);
  const salmon = pool(salmonShape(), material(0.5, {}, 2.8), MAX.fish), flyer = pool(flyerShape(), material(0.5, {}, 1.2), MAX.flyer), boss = pool(bossShape(), material(0.46, {}, 5), MAX.boss);
  const wing = pool(wingShape(), material(0.6, { transparent: true, opacity: 0.72, depthWrite: false }, 1.2), MAX.flyer, 5);
  const crown = pool(crownShape(), clear, MAX.crown, 6), pillar = pool(pillarShape(), clear, MAX.pillar, 6);
  const drop = pool(flat((b) => b.add(new THREE.OctahedronGeometry(1), (f) => ['#ffffff', '#b9f5f3', '#eafffd', '#6fdfe2'][f % 4], [0, 0, 0])), solid, MAX.drop);
  const bubble = pool(flat((b) => b.add(new THREE.IcosahedronGeometry(1, 0), (f) => (f % 3 ? '#c6faf5' : '#ffffff'), [0, 0, 0])), clear, MAX.bubble, 5);

  let last = null, overAt = 0, hit = null;
  const hide = () => { root.visible = false; };

  /** しぶき1つ。big = 大きさ、n = 粒の数、z は時刻 age=0 での位置、flow = 後ろへ流れる速さ、to = 船の横位置（船へも飛ぶとき） */
  function burst(id, age, x, z, big, n, flow, to = null, wide = 1) {
    if (age < 0 || age > AFTER) return;
    const k = age / AFTER, Z = z + flow * age, g = 9.8 + big * 3, grow = 1 - (1 - k) ** 3;
    const up = sin(PI * clamp(k * 1.35) ** 0.6); // 王冠は、ぱっと立って、ゆっくり沈む
    if (up > 0.02) { crown.put(x, -0.05, Z, big * wide * (0.5 + 0.75 * grow), big * 1.5 * up / wide ** 0.5, big * wide * (0.5 + 0.75 * grow), 0, id, 0, 0, 0, 0, 0.9); if (big > 0.7 && wide === 1) crown.put(x, -0.05, Z, big * (0.28 + 0.34 * grow), big * 2.3 * up, big * (0.28 + 0.34 * grow), 0, id + 1, 0, 0, 0, 0, 0.9); }
    for (const w of [0, 0.16]) { const r = clamp((age - w) / (AFTER - w)); if (r > 0) { const s = big * (0.6 + 2.1 * (1 - (1 - r) ** 2)); ripple.put(x, 0.06 + w * 0.1, Z, s, 1, s, 0, id, 0, 0, 0, 0, (1 - r) * 0.95); } }
    for (let i = 0; i < n; i++) {
      const a = hash(id, i) * TAU, f = hash(id + 7, i), v = (1.1 + 2.6 * hash(id + 3, i)) * big ** 0.7, vy = (3.2 + 5 * f) * big ** 0.55, y = 0.1 + vy * age - g * age * age / 2; if (y < -0.05) continue;
      const s = (0.05 + 0.1 * hash(id + 5, i) ** 2) * (0.75 + 0.5 * big) * (1 - 0.45 * k);
      drop.put(x + cos(a) * (big * 0.5 + v * age), y, Z + sin(a) * (big * 0.5 + v * age), s, s * 1.5, s, a + age * 7, f * 6, age * 5);
    }
    if (to !== null) for (let i = 0; i < 26; i++) { // 船の側へ、弧を描いてかぶさる水
      const f = hash(id + 11, i), T = 0.3 + 0.35 * f, r = age / T; if (r > 1.15) continue;
      const s = (0.05 + 0.07 * hash(id + 13, i)) * (0.75 + 0.25 * big); drop.put(mix(x, to + (hash(id + 17, i) - 0.5) * 1.6, r), 0.2 + 1.3 * r + (1.5 + 1.5 * f) * 4 * r * (1 - r) * 0.55, Z + (hash(id + 19, i) - 0.7) * 3.4 * r, s * 1.5, s, s, age * 9, f * 6, a0(i));
    }
  }
  const a0 = (i) => hash(i, 77) * 6;
  /** 弾かれて、目を回しながら横へ飛んでいく */
  const thrown = (o, s, z) => ({ x: o.smash.side * s * 11, y: 1 + 10 * s - 9 * s * s, z: min(z, -3) - s * 18, rx: -s * 7, ry: s * 6 * o.smash.side, rz: s * 9 });

  function oneSalmon(run, t, b, o, x, now, extra) {
    const z = -run.gapTo(o) + 9 * extra, life = b.end - b.land, k = (t - b.land) / life, id = o.id, lane = x;
    if (o.smash) { const s = t - o.smash.t; if (s < 1.2) { const p = thrown(o, s, z); salmon.put(x + p.x, p.y, p.z, 1, 1, 1, p.rx, p.ry, p.rz, now * 24, 0.5, 1); } return; }
    if (hit === b) { if (abs(run.laneX(o.lane) - run.x) < run.cfg.laneW * 0.6) { // 船の上で、ぴちぴち
      const f = abs(sin(now * 7)), w = Math.floor(now * 7 / PI) % 2 ? 1 : -1; salmon.put(run.x + 0.1 * w, run.y + 2 + f * 0.75, -0.3, 1, 1, 1, 0.12 * w, 1.15 + 0.3 * w * f, w * (0.35 + 0.5 * f) + 1.0, now * 26, 0.75, 1); return; } }
    if (k < 0) { // 水の下を走ってくる影
      const d = clamp((t - b.mark) / (b.land - b.mark)); shade.put(lane + sin(now * 6 + id) * 0.25 * (1 - d), 0.045, z, 1.35, 1, 1.6, 0, sin(now * 6 + id + 1) * 0.25, 0, 0, 0, 0, 0.6 * smooth(d * 5)); return;
    }
    if (k > 1.25) return;
    const H = 2.75, y = 4 * H * k * (1 - k), vy = 4 * H * (1 - 2 * k) / life, pitch = -clamp(Math.atan2(vy, 9), -1.05, 0.9);
    salmon.put(x + sin(k * 9 + id) * 0.12, y, z, 1, 1, 1, pitch, b.side * 0.42 * cos(k * 3), sin(k * 8) * 0.3, now * 17 + id, 0.34, 0);
    if (k < 1) { const s = 1.25 - 0.3 * k; shade.put(x, 0.045, z, s, 1, s * 1.1, 0, 0, 0, 0, 0, 0, 0.5); for (let i = 0; i < 9; i++) { const g = hash(id, i + 40), a = (k * life * 2.2 + g) % 1, yy = y - 0.3 - 1.9 * a * a; if (yy > 0) drop.put(x + (hash(id, i + 60) - 0.5) * 0.6, yy, z - 0.9 - a * 1.6, 0.07 * (1 - a * 0.5), 0.1, 0.07); } } // したたる水
  }
  function swarm(run, t, b, o, x, now, extra) {
    const z0 = -run.gapTo(o) + 16 * extra, n = 4 + Math.floor(hash(o.id, 1) * 3), d = clamp((t - b.mark) / (b.land - b.mark)), s = o.smash ? t - o.smash.t : 0;
    for (let i = 0; i < n; i++) {
      const h = hash(o.id, i + 10), X = x + ((i + 0.5) / n - 0.5) * 2.5 + (h - 0.5) * 0.3, back = [0, 0.9, 0.3, 1.5, 0.7, 1.9][i], z = z0 - back + 0.5, tt = t - b.land - back * 0.035, f = now * 22 + i * 2.1;
      if (o.smash) { if (s < 1.1) { const p = thrown(o, s, z), w = 0.7 + 0.6 * h; for (const m of [flyer, wing]) m.put(X + p.x * w, p.y * (0.6 + 0.6 * h), p.z - h * 3, 1.25, 1.25, 1.25, p.rx * w, p.ry + i, p.rz, f, 0.3, 1); } continue; }
      if (hit === b && abs(run.laneX(o.lane) - run.x) < run.cfg.laneW * 0.6) { const g = now * (7 + h * 2) + i, w = Math.floor(g / PI) % 2 ? 1 : -1, p = [[-0.5, 0.9], [0.45, -0.2], [-0.2, -1.1], [0.5, 1.2], [0, 0.3], [-0.5, -0.5]][i]; for (const m of [flyer, wing]) m.put(run.x + p[0], run.y + 1.9 + abs(sin(g)) * (0.5 + 0.4 * h), p[1], 1.2, 1.2, 1.2, 0.2 * w, h * 6, w * 0.9, f, 0.35, 1); continue; }
      if (tt < 0) { shade.put(X + sin(now * 8 + i) * 0.12, 0.045, z, 0.62, 1, 0.72, 0, 0, 0, 0, 0, 0, 0.58 * smooth(d * 5)); continue; }
      const over = t - b.end - 0.02 - back * 0.03; if (over > 0.2) continue;
      const y = mix(-0.25, 0.72 + 0.42 * h + 0.09 * sin(now * 9 + i * 2), 1 - (1 - clamp(tt / 0.22)) ** 2) - (over > 0 ? over * over * 50 : 0), rx = over > 0 ? 0.6 : -0.55 * (1 - clamp(tt / 0.25)), rz = 0.16 * sin(now * 6 + i * 1.7);
      for (const m of [flyer, wing]) m.put(X, y, z, 1.3, 1.3, 1.3, rx, 0, rz, f, 0.13, 0);
      if (y > 0) { streak.put(X, 0.07, z - 0.3, 0.24, 1, min(5.5, 0.6 + tt * 14), 0, 0, 0, 0, 0, 0, 0.9); shade.put(X, 0.045, z, 0.5, 1, 0.6, 0, 0, 0, 0, 0, 0, 0.42); for (const w of [0, 1]) { const a = (now * 3 + h + w * 0.5) % 1; drop.put(X + (w - 0.5) * (0.2 + a * 0.5), 0.1 + 1.6 * a * (1 - a), z - 0.5 - a * 2.4, 0.055, 0.07, 0.055); } }
    }
  }
  function bigOne(run, t, b, x, now, flow) {
    const o = b.list.find((w) => w.smash) || b.list[0], z = -run.gapTo(o), id = o.id, d = clamp((t - b.mark) / (b.land - b.mark)), k = (t - b.land) / (b.ta - b.land);
    if (o.smash) { const s = t - o.smash.t; if (s < 1.3) { const p = thrown(o, s, z); boss.put(x + p.x, p.y + 0.6, p.z - 2, 1, 1, 1, p.rx * 0.6, p.ry * 0.7, p.rz * 0.5, now * 14, 0.5, 1); } return; }
    if (hit === b) { const f = abs(sin(now * 5)), w = Math.floor(now * 5 / PI) % 2 ? 1 : -1; boss.put(mix(x, run.x, 0.6), run.y + 1.7 + f * 0.35, -3.4, 0.8, 0.8, 0.8, -0.12 - 0.1 * f, 0.12 * w, 0.1 * w * f, now * 15, 0.45, 1); return; }
    if (k < 0.3) { // 水の下の巨体と、もり上がる水
      const r = smooth(d * 1.1), shake = sin(now * 23) * 0.06 * d, out = k > 0 ? 1 - k / 0.3 : 1;
      shade.put(x + sin(now * 2.4) * 0.5 * (1 - d), 0.045, z, 5.2 * mix(0.45, 1, r), 1, 2.7 * mix(0.45, 1, r), 0, sin(now * 2) * 0.3 * (1 - d), 0, 0, 0, 0, 0.68 * smooth(d * 5) * out);
      if (d > 0.3) { const q = smooth((d - 0.3) / 0.7); swell.put(x + shake, 0.02, z, 1.3 + 1.05 * q, (0.15 + 1.45 * q * q + shake) * out, 1.1 + 0.85 * q, 0, 0, 0, 0, 0, 0, 0.6 + 0.35 * q); }
    }
    if (k < 0) return;
    const sink = max(0, t - b.end), up = smooth(k / 0.3), fall = clamp((k - 0.58) / 0.42), y = mix(-2.5, 0.85, up) + 0.15 * sin(PI * clamp((k - 0.2) / 0.5)) - 0.75 * fall * fall - sink * sink * 9 - sink * 2;
    if (sink < 0.5) boss.put(x, y, z, 1, 1 + 0.06 * sin(now * 20) * up, 1, mix(-0.7, -0.24, up) * (1 - fall * fall), 0.1 * b.side * cos(k * 5), 0.07 * sin(k * 8), now * 10 + id, 0.3, 0);
    if (k < 1) for (let i = 0; i < 46; i++) { const a = (k * 1.5 + hash(id, i)) % 1, w = hash(id, i + 50); drop.put(x + (w - 0.5) * 5.6, max(0.05, (y + 1.3) * (1 - a * a)), z + 1.2 - hash(id, i + 99) * 2.8, 0.09, 0.15, 0.09, i, a * 5); } // 背から流れ落ちる水
    for (const [t0, h] of [[b.land, 2.6], [b.end, 5.2]]) { const a = t - t0; if (a > 0 && a < AFTER) { const r = a / AFTER, big = h > 3; pillar.put(x, -0.1, (big ? -run.gapTo(o, t0) + flow * a - 0.6 : z - 1.9), (big ? 1.7 : 2.3) * (0.7 + 0.6 * r), h * sin(PI * clamp(r * 1.15) ** 0.55), (big ? 1.5 : 0.9) * (0.7 + 0.6 * r), 0, id, 0, 0, 0, 0, 0.72 * (1 - r)); } }
  }

  function sync(run, now) {
    if (!run?.sets || run.inside) { hide(); return; }
    root.visible = true;
    if (last !== run) { last = run; overAt = 0; hit = null; }
    let extra = 0;
    if (run.over) { // 止まったあとも、魚としぶきだけは動きつづける
      if (!overAt) { overAt = now; for (const s of run.sets) for (const b of s.beats) for (const o of b.list) if (!o.smash && run.t > o.tHit - 0.02 && run.t < o.tClear + 0.02 && abs(run.laneX(o.lane) - run.x) < run.cfg.laneW * 0.6) hit = b; }
      extra = now - overAt;
    }
    const t = run.t + extra, clock = now % 600, speed = run.over ? 0 : (run.dist(run.t + 0.05) - run.dist(run.t - 0.05)) * 10, flow = speed * (1 - CARRY);
    for (const p of pools) p.n = 0;
    for (const s of run.sets) for (const b of s.beats) {
      if (t < b.mark || (t > b.end + AFTER + 0.1 && hit !== b)) continue;
      const big = b.kind === 'namazu', D = -(b.D - run.dist()), list = big ? [b.list[0]] : b.list, cx = big ? b.list.reduce((a, o) => a + run.laneX(o.lane), 0) / b.list.length : 0;
      for (const o of list) {
        const x = big ? cx : run.laneX(o.lane), smashed = big ? b.list.find((w) => w.smash)?.smash : o.smash, R = big ? 3.3 : 1.5, to = big ? 0.84 : 0.72, d = clamp((t - b.mark) / (b.land - b.mark));
        if (t < (big ? b.land + 0.2 : b.end) && !smashed && hit !== b) { // 的：縮みながらゆれる。飛び出したあとは、速く脈を打つ
          const r = R * (t < b.land ? mix(1, to, d) * smooth(d * 7) : to + 0.06 * sin(t * 26)); if (r > 0.02) target.put(x, 0.1 + 0.05 * sin(clock * 5), D, r, 1.1 + 0.4 * (big ? 1 : 0), r * (big ? 0.85 : 1), 0.05 * sin(clock * 4.1), clock * 0.9, 0.05 * cos(clock * 3.3));
        }
        if (t < b.land + 0.15) for (let i = 0, n = big ? 34 : 13; i < n; i++) { // 泡
          const a = (clock * (0.9 + hash(o.id, i)) + hash(o.id, i + 30)) % 1, an = hash(o.id, i + 60 + Math.floor(clock * (0.9 + hash(o.id, i)) + hash(o.id, i + 30))) * TAU, r = R * 0.75 * Math.sqrt(hash(o.id, i + 90)), sc = (big ? 0.24 : 0.14) * (0.5 + hash(o.id, i + 120)) * sin(PI * a) * smooth(d * 4);
          if (sc > 0.01) bubble.put(x + cos(an) * r, 0.05 + a * (big ? 0.9 : 0.45), (i % 2 && b.kind === 'salmon' ? -run.gapTo(o) : D) + sin(an) * r, sc, sc, sc, 0, i, 0, 0, 0, 0, 0.85);
        }
        if (big) bigOne(run, t, b, x, clock, flow); else (b.kind === 'salmon' ? oneSalmon : swarm)(run, t, b, o, x, clock, extra);
        // しぶき：飛び出す瞬間（その場の水に残る）・落ちる瞬間（船にすこし付いてくる）・弾いた瞬間
        const size = { salmon: 1, flyer: 0.6, namazu: 2.3 }[b.kind], seed = o.id * 31;
        if (!(smashed && smashed.t < b.land)) { const a = t - b.land; if (a >= 0 && a < AFTER) burst(seed, a, x, -(run.dist(b.ta) + o.u * (b.land - b.ta) - run.dist()), size * 0.9, big ? 120 : b.kind === 'salmon' ? 44 : 30, 0, null, big ? 2 : 1); }
        if (smashed) { const a = t - smashed.t; if (a >= 0 && a < AFTER) burst(seed + 5, a, x, -2.2, size * 0.8, big ? 90 : 36, 0); } else {
          const a = t - (hit === b ? run.t : b.end), near = x - run.x; if (a >= 0 && a < AFTER) burst(seed + 9, a, x, hit === b ? -1.5 : run.over ? -run.gapTo(o) - o.u * (b.end - run.t) : -run.gapTo(o, b.end) - 2.6, size, big ? 190 : b.kind === 'salmon' ? 72 : 34, flow, abs(near) > 1 && abs(near) < run.cfg.laneW * (big ? 1.9 : 1.4) ? run.x : null);
        }
      }
    }
    for (const p of pools) p.done();
  }
  return {
    hide,
    /** 全部を1つずつ見える状態にして draw() を呼び、初めて出る瞬間に止まらないようにする */
    warm(draw) {
      root.visible = true; for (const p of pools) { p.n = 0; p.put(0, 1, -12, 1, 1, 1); p.done(); }
      draw(); for (const p of pools) { p.n = 0; p.done(); } hide();
    },
    sync,
  };
}
