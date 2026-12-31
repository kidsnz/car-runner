import * as THREE from 'three';
import { builder, paintMaterial } from '../builder.js';

// 「大食い・料理の動画」の障害物。どれも +Z 側（追いかける自分の側）が顔・見せ場。形は最初の1回だけ作り、あとは使い回す
const C = (c) => new THREE.Color(c), TAU = Math.PI * 2, { sin, cos, abs, max, min, sqrt } = Math;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** builder に、食べ物作りの道具を足したもの */
function kit() {
  const b = builder(), balls = {};
  return Object.assign(b, {
    /** 丸。col = 色か (x,y,z)→色（単位球の中の場所） */
    ball(col, at, size, d = 1, rot) {
      const g = balls[d] ??= new THREE.IcosahedronGeometry(1, d), p = g.attributes.position.array;
      const mid = (f, k) => (p[f * 9 + k] + p[f * 9 + 3 + k] + p[f * 9 + 6 + k]) / 3;
      b.add(g, typeof col === 'function' ? (f) => col(mid(f, 0), mid(f, 1), mid(f, 2)) : col, at, rot, size);
    },
    /** 太さの変わる管。rings = [x,y,z,横の半径,縦の半径]。col = 色か (面のまん中, 何番目の輪, 何番目の面)→色 */
    tube(rings, n, col, ref = V(1, 0, 0)) {
      const P = rings.map((r) => V(r[0], r[1], r[2]));
      const R = rings.map((r, i) => {
        const T = P[min(i + 1, P.length - 1)].clone().sub(P[max(i - 1, 0)]).normalize(), S = ref.clone().addScaledVector(T, -ref.dot(T)).normalize(), N = T.clone().cross(S);
        return Array.from({ length: n }, (_, k) => { const a = ((k + 0.5) / n) * TAU; return P[i].clone().addScaledVector(S, cos(a) * r[3]).addScaledVector(N, sin(a) * (r[4] ?? r[3])).toArray(); });
      });
      const tone = (i, k, ...q) => (typeof col === 'function' ? C(col([0, 1, 2].map((j) => q.reduce((s, v) => s + v[j], 0) / q.length), i, k)) : C(col));
      for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < n; k++) { const q = [R[i][k], R[i][(k + 1) % n], R[i + 1][(k + 1) % n], R[i + 1][k]]; b.quad(tone(i, k, ...q), ...q); }
      for (const i of [0, R.length - 1]) for (let k = 0; k < n; k++) b.tri(tone(i ? i - 1 : 0, k, R[i][k], R[i][(k + 1) % n], P[i].toArray()), R[i][k], R[i][(k + 1) % n], P[i].toArray());
    },
  });
}
/** だ円の球 [rx,ry,rz] の表面に、顔の絵を貼る。x・y で場所、lift で浮かせる高さ */
function sticker(b, [rx, ry, rz], [ox, oy, oz] = [0, 0, 0]) {
  const on = (x, y, lift) => [ox + x, oy + y, oz + rz * sqrt(max(0, 1 - (x / rx) ** 2 - (y / ry) ** 2)) + lift];
  return {
    /** 丸。cut・slope = まぶたの線（まん中からの高さ・傾き）。line を渡すと別の中心の線で切る */
    disc(col, x, y, w, h, lift, { cut = 9, slope = 0, cx = x, cy = y, n = 12 } = {}) {
      const lid = (px) => cy + cut + slope * (px - cx), p = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, px = x + cos(a) * w; return on(px, min(y + sin(a) * h, lid(px)), lift); }), m = on(x, min(y, lid(x) - 0.01), lift);
      for (let i = 0; i < n; i++) b.tri(C(col), m, p[i], p[(i + 1) % n]);
    },
    /** 折れ線の帯。pts = [x,y,幅] */
    line(col, pts, lift) {
      const e = pts.map(([x, y, w], i) => { const a = pts[max(0, i - 1)], c = pts[min(pts.length - 1, i + 1)], dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1, k = w / 2 / l; return [on(x - dy * k, y + dx * k, lift), on(x + dy * k, y - dx * k, lift)]; });
      for (let i = 0; i < e.length - 1; i++) b.quad(C(col), e[i][0], e[i][1], e[i + 1][1], e[i + 1][0]);
    },
  };
}
const INK = '#2a2030';

const paint = paintMaterial(0.28), once = (f) => { let g; return () => (g ??= f()); };
const e4 = new THREE.Euler(), q4 = new THREE.Quaternion(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3(), m4 = new THREE.Matrix4();
const place = (m, i, x, y, z, rx, ry, rz, sx, sy = sx, sz = sx) => m.setMatrixAt(i, m4.compose(p4.set(x, y, z), q4.setFromEuler(e4.set(rx, ry, rz)), s4.set(sx, sy, sz)));
const part = (parent, geo, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, paint); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
const many = (parent, geo, n) => { const m = new THREE.InstancedMesh(geo, paint, n); m.castShadow = true; m.frustumCulled = false; parent.add(m); return m; };
const rig = () => { const group = new THREE.Group(), body = new THREE.Group(); group.add(body); return { group, body }; };

/** 上から見てだ円の輪の間に面を張る。prof = [半径, 高さ, 色か (輪の何番目)→色]。sx・sz = 横と奥の長さの倍率 */
function dish(b, prof, n, sx, sz, [ox, oy, oz] = [0, 0, 0], wave) {
  const p = ([r, y], k, i) => { const a = (k / n) * TAU, w = wave ? wave(i, k % n) : 0; return [ox + cos(a) * (r + w) * sx, oy + y, oz + sin(a) * (r + w) * sz]; };
  for (let i = 0; i < prof.length - 1; i++) for (let k = 0; k < n; k++) { const c = prof[i + 1][2]; b.quad(C(typeof c === 'function' ? c(k) : c), p(prof[i], k, i), p(prof[i], k + 1, i), p(prof[i + 1], k + 1, i + 1), p(prof[i + 1], k, i + 1)); }
}
const BUN = '#f2a03d', BUN2 = '#ffbe62', CRUMB = '#ffe9bd', KETCHUP = '#f0142b', MUSTARD = '#ffd21c';

// ── slow：車輪がドーナツのハンバーガー ──
const burgerGeo = once(() => {
  const b = kit(), X = 0.94, Z = 1.62, seed = new THREE.OctahedronGeometry(1);
  dish(b, [[0, 0.3], [0.8, 0.3, BUN], [0.94, 0.38, BUN], [0.95, 0.5, BUN2], [0.9, 0.54, CRUMB]], 18, X, Z);
  dish(b, [[0.7, 0.53], [1.07, 0.5, '#8ee63c'], [1.07, 0.55, '#5cc422'], [0.7, 0.62, '#8ee63c']], 30, X, Z, undefined, (i, k) => (i === 1 || i === 2 ? (k % 2 ? 0.07 : -0.05) : 0)); // レタス
  dish(b, [[0.8, 0.58], [0.99, 0.6, '#7a3517'], [1.0, 0.76, '#5e2610'], [0.8, 0.8, '#7a3517']], 18, X, Z); // 肉
  dish(b, [[0.6, 0.8], [1.02, 0.79, '#ffc414'], [1.0, 0.83, '#ffd84a'], [0.6, 0.85, '#ffd84a']], 16, X, Z);
  for (let i = 0; i < 9; i++) { const a = 0.35 + (i / 9) * TAU, d = 0.2, r = 1.03, p = (q, y) => [cos(q) * r * X, y, sin(q) * r * Z]; b.tri(C('#ffc414'), p(a - d, 0.82), p(a + d, 0.82), p(a, 0.6 - (i % 3) * 0.05)); } // たれたチーズ
  dish(b, [[0.6, 0.85], [0.97, 0.85, '#ff4336'], [0.97, 0.92, '#e5261d'], [0.6, 0.92, '#ff4336']], 16, X, Z);
  dish(b, [[0.7, 0.92, CRUMB], [0.98, 0.94, CRUMB], [1.0, 1.02, BUN], [0.93, 1.16, BUN], [0.74, 1.31, BUN2], [0.42, 1.41, BUN2], [0, 1.45, BUN2]], 18, X, Z);
  for (let i = 0; i < 24; i++) { const a = i * 2.4, r = 0.16 + 0.68 * sqrt((i + 0.5) / 24), y = 1.45 - 0.33 * r ** 2.6; b.add(seed, '#fff6da', [cos(a) * r * X, y, sin(a) * r * Z], [r * 0.5, i, 0], [0.04, 0.03, 0.08]); }
  // 後ろの顔：ようじに刺したオリーブの目と、はみ出したピクルス
  for (const k of [-1, 1]) {
    b.ball('#ffffff', [k * 0.33, 1.2, 1.36], [0.23, 0.23, 0.17], 1); b.ball('#1d1726', [k * 0.3, 1.18, 1.5], [0.105, 0.12, 0.06], 1); b.ball('#ffffff', [k * 0.3 - 0.04, 1.24, 1.555], [0.035, 0.035, 0.02], 0);
    b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.05, 9), (f) => (f % 2 ? '#7fae2c' : '#a7d146'), [k * 0.62, 0.86, 1.32], [0.25, 0, k * 0.1]);
  }
  return b.done();
});
const donut = once(() => { const b = kit(); // 車軸は x 向き
  b.add(new THREE.TorusGeometry(0.27, 0.145, 5, 12).rotateY(Math.PI / 2), '#e39a45', [0, 0, 0]);
  b.add(new THREE.TorusGeometry(0.27, 0.15, 4, 12).rotateY(Math.PI / 2), '#ff6fb1', [0.035, 0, 0], undefined, [0.95, 1.01, 1.01]);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU, r = i % 2 ? 0.24 : 0.3; const y = sin(a) * r, z = cos(a) * r, dy = sin(i * 2) * 0.06, dz = cos(i * 2) * 0.06, x = 0.183; b.quad(C(['#ffffff', '#4fe0ff', '#ffe14d', '#8b6bff'][i % 4]), [x, y - dy - dz * 0.4, z - dz + dy * 0.4], [x, y - dy + dz * 0.4, z - dz - dy * 0.4], [x, y + dy + dz * 0.4, z + dz - dy * 0.4], [x, y + dy - dz * 0.4, z + dz + dy * 0.4]); }
  return b.done(); });
const hamTongue = once(() => { const b = builder(), row = (i) => { const u = i / 5, w = 0.36 * (1 - 0.45 * u ** 3); return [w, -0.34 * u ** 2.2, 0.56 * u]; }; // ハムの舌
  for (let i = 0; i < 5; i++) { const [w, y, z] = row(i), [w2, y2, z2] = row(i + 1); for (const k of [-1, 1]) { b.quad(C('#ff7d8e'), [0, y - 0.03, z], [k * w, y, z], [k * w2, y2, z2], [0, y2 - 0.03, z2]); b.quad(C('#ffd0d3'), [k * w, y, z], [k * w * 1.16, y + 0.01, z], [k * w2 * 1.16, y2 + 0.01, z2], [k * w2, y2, z2]); } } return b.done(); });
function slow() {
  const { group, body } = rig(); part(body, burgerGeo()); const tongue = part(body, hamTongue(), 0, 0.84, 1.56), wheels = many(group, donut(), 4);
  return { group, update(t, { slide = 0 } = {}) {
    const j = sin(t * 9); body.position.y = abs(j) * 0.035; body.scale.set(1 - j * 0.012, 1 + j * 0.03, 1); body.rotation.z = sin(t * 4.5) * 0.025 - slide * 0.12;
    tongue.rotation.set(-0.12 + sin(t * 7) * 0.22, sin(t * 3.5) * 0.2, 0);
    for (let i = 0; i < 4; i++) { const k = i % 2 ? 1 : -1; place(wheels, i, k * 0.9, 0.415, i < 2 ? 1.0 : -1.0, -t * 8, k > 0 ? 0 : Math.PI, 0, 1); }
    wheels.instanceMatrix.needsUpdate = true;
  } };
}

// ── truck：スニーカーで走る長いホットドッグ ──
const SAUSAGE = '#d4502a', L = 3.55;
const sausageGeo = once(() => {
  const b = kit(), r = [], N = 12, y = 1.38;
  r.push([0, y, L + 0.62, 0.2], [0, y, L + 0.52, 0.42], [0, y, L + 0.28, 0.6], [0, y, L - 0.05, 0.68]);
  for (let i = 1; i < N; i++) r.push([0, y, L - 0.05 - (i / N) * (2 * L - 0.1), 0.68]);
  r.push([0, y, -L + 0.05, 0.68], [0, y, -L - 0.28, 0.6], [0, y, -L - 0.5, 0.42], [0, y, -L - 0.6, 0.2]);
  b.tube(r, 14, (p, i) => (i % 4 === 0 && i ? '#b23a1b' : SAUSAGE));
  // ケチャップとマスタードの波
  const wave = (col, ph, w, h, amp) => { const M = 48, at = (i) => { const u = i / M, z = L + 0.1 - u * (2 * L + 0.2), x = sin(u * TAU * 5 + ph) * amp; return [x, y + sqrt(0.68 ** 2 - x * x), z]; }; const q = []; for (let i = 0; i <= M; i++) { const [x, yy, z] = at(i); q.push([x, yy + h * 0.4, z, w, h]); } b.tube(q, 4, col); };
  wave(MUSTARD, 0, 0.1, 0.08, 0.4); wave(KETCHUP, Math.PI, 0.13, 0.12, 0.4);
  // 後ろの端の、うれしそうな顔
  const s = sticker(b, [0.72, 0.72, 0.72], [0, y, L - 0.06]);
  for (const k of [-1, 1]) { s.disc('#ffffff', k * 0.24, 0.12, 0.17, 0.2, 0.05); s.disc('#1d1726', k * 0.21, 0.1, 0.095, 0.13, 0.08); s.disc('#ffffff', k * 0.21 - 0.03, 0.16, 0.035, 0.04, 0.1, { n: 6 }); s.disc('#ff9a8a', k * 0.45, -0.12, 0.09, 0.06, 0.06, { n: 8 }); s.line(INK, [[k * 0.12, 0.4, 0.04], [k * 0.26, 0.43, 0.06], [k * 0.38, 0.36, 0.04]], 0.05); }
  s.disc('#6b0f1c', 0, -0.13, 0.2, 0.24, 0.06, { cut: 0 }); s.disc('#ff7f8c', 0, -0.27, 0.11, 0.08, 0.08, { n: 8 });
  return b.done();
});
const halfBun = once(() => { // 右半分のパン。左は裏返して使う
  const b = kit(), sec = [[-0.05, 0.5, CRUMB], [0.3, 0.42, BUN], [0.66, 0.5, BUN], [0.9, 0.78, BUN], [0.97, 1.14, BUN2], [0.9, 1.48, BUN2], [0.76, 1.6, BUN2], [0.66, 1.52, CRUMB], [0.62, 1.1, CRUMB], [0.4, 0.75, CRUMB]], cx = 0.6, cy = 0.95;
  const zs = [[L - 0.02, 0.45], [L - 0.14, 0.78], [L - 0.5, 0.97], [L * 0.6, 1], [L * 0.2, 0.98], [-L * 0.2, 1], [-L * 0.6, 0.98], [-L + 0.5, 0.97], [-L + 0.14, 0.78], [-L + 0.02, 0.45]], P = zs.map(([z, k]) => sec.map(([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k, z]));
  for (let i = 0; i < P.length - 1; i++) for (let k = 0; k < sec.length; k++) { const q = (k + 1) % sec.length; b.quad(C(sec[q][2]), P[i][k], P[i][q], P[i + 1][q], P[i + 1][k]); }
  for (const i of [0, P.length - 1]) for (let k = 0; k < sec.length; k++) b.tri(C(BUN2), P[i][k], P[i][(k + 1) % sec.length], [cx, cy, zs[i][0]]);
  return b.done();
});
const sneaker = once(() => { const b = kit(); b.tube([[0, 0.12, 0, 0.09], [0, -0.38, 0, 0.08]], 6, '#ffcf9a'); b.tube([[0, -0.22, 0, 0.11], [0, -0.36, 0, 0.11]], 6, '#ffffff'); b.ball('#2f8dff', [0, -0.42, -0.07], [0.19, 0.15, 0.29], 0); b.add(new THREE.BoxGeometry(0.32, 0.07, 0.5), '#ffffff', [0, -0.52, -0.07]); return b.done(); });
function truck() {
  const { group, body } = rig(), dog = part(body, sausageGeo()), buns = [1, -1].map((k) => { const m = part(body, halfBun()); m.scale.x = k; return m; }), feet = many(group, sneaker(), 8);
  return { group, update(t, { slide = 0 } = {}) {
    const g = t * 8, h = abs(sin(g)); body.position.y = h * 0.05; body.rotation.z = -slide * 0.08;
    dog.position.y = h * 0.1; dog.rotation.x = sin(g * 0.5) * 0.012;
    buns.forEach((m, i) => { const k = i ? -1 : 1; m.rotation.z = -k * (0.02 + h * 0.07); m.scale.y = 1 - h * 0.05; }); // パンがぱふぱふ
    for (let i = 0; i < 8; i++) { const a = t * 13 + (i >> 1) * 1.57 + (i % 2) * Math.PI; place(feet, i, (i % 2 ? 1 : -1) * 0.5, 0.57 + max(0, sin(a)) * 0.14, 2.9 - (i >> 1) * 1.93 + cos(a) * 0.22, cos(a) * 0.5, 0, 0, 1); }
    feet.instanceMatrix.needsUpdate = true;
  } };
}

// ── oncoming：必死で走ってくる、えび天の寿司 ──
const sushiGeo = once(() => {
  const b = kit(), rice = ['#ffffff', '#f3efe6', '#fffdf6'], r = [];
  for (const [z, k] of [[1.42, 0.55], [1.3, 0.82], [1.0, 0.98], [0.5, 1], [0, 1], [-0.5, 1], [-1.0, 0.98], [-1.3, 0.8], [-1.42, 0.5]]) r.push([0, 0.78, z, 0.86 * k, 0.44 * k]);
  b.tube(r, 14, (p, i, k) => rice[(i * 5 + k * 3) % 3]);
  // えびの天ぷら。ざくざくの衣
  const e = [], N = 11; for (let i = 0; i <= N; i++) { const u = i / N, w = (i === 0 ? 0.35 : 1 - 0.3 * u) * (i % 2 ? 1.06 : 0.92); e.push([0, 1.3 + u * u * 0.12 + (i ? 0 : -0.08), 1.62 - u * 2.75, 0.7 * w, 0.3 * w]); }
  const gold = ['#ffb52e', '#f59a1c', '#ffcb57']; b.tube(e, 12, (p, i, k) => gold[(i * 7 + k * 4) % 3]);
  for (let i = 0; i < 26; i++) { const u = ((i * 0.7549) % 1) * 0.9 + 0.04, a = (0.06 + ((i * 0.5698) % 1) * 0.88) * Math.PI, w = 1 - 0.3 * u; b.ball(gold[i % 3], [cos(a) * 0.68 * w, 1.3 + u * u * 0.12 + sin(a) * 0.3 * w, 1.55 - u * 2.6], [0.1, 0.08, 0.1], 0, [i, i, 0]); }
  // 赤いしっぽは扇のように立てる
  b.tube([[0, 1.42, -1.05, 0.34, 0.2], [0, 1.52, -1.35, 0.2, 0.16]], 8, '#ff5a3c');
  for (const [a, l, c] of [[-0.75, 0.5, '#ff3b2a'], [-0.28, 0.6, '#ff6b45'], [0.28, 0.6, '#ff6b45'], [0.75, 0.5, '#ff3b2a']]) { const p = (w, k) => [sin(a + w) * l * k, 1.5 + cos(a + w) * l * k * 0.85, -1.32 - k * 0.32]; b.tri(C(c), p(0, 0.05), p(-0.24, 0.85), p(0, 1)); b.tri(C(c), p(0, 0.05), p(0, 1), p(0.24, 0.85)); }
  // のりの帯
  const n = 14, q = (k, z) => { const a = (k / n) * TAU, up = sin(a) > 0; return [cos(a) * 0.9, up ? 0.8 + sin(a) * 0.93 : 0.78 + sin(a) * 0.47, z]; }; for (let k = 0; k < n; k++) b.quad(C(k % 2 ? '#17402f' : '#1d4f3a'), q(k, -0.35), q(k + 1, -0.35), q(k + 1, 0.2), q(k, 0.2));
  // 必死な顔
  const s = sticker(b, [0.92, 0.5, 0.62], [0, 0.78, 0.92]);
  for (const k of [-1, 1]) { s.disc(INK, k * 0.36, 0.12, 0.215, 0.235, 0.05); s.disc('#ffffff', k * 0.36, 0.12, 0.185, 0.205, 0.07); s.disc('#1d1726', k * 0.33, 0.1, 0.07, 0.08, 0.09, { n: 8 }); s.line(INK, [[k * 0.14, 0.4, 0.07], [k * 0.36, 0.34, 0.08], [k * 0.58, 0.2, 0.05]], 0.1); s.disc('#ff9fae', k * 0.62, -0.1, 0.1, 0.06, 0.05, { n: 8 }); }
  s.disc('#7a1230', 0, -0.2, 0.25, 0.2, 0.06); s.disc('#ff6f8b', 0, -0.31, 0.15, 0.08, 0.08, { n: 8 }); s.line('#ffffff', [[-0.17, -0.09, 0.07], [0.17, -0.09, 0.07]], 0.085);
  return b.done();
});
const runLeg = once(() => { const b = kit(); b.tube([[0, 0, 0, 0.07], [0, -0.3, 0, 0.065]], 6, '#ffb38a'); b.ball('#ff3b2a', [0, -0.34, 0.08], [0.13, 0.1, 0.21], 1); return b.done(); });
const fist = once(() => { const b = kit(); b.tube([[0, 0, 0, 0.07], [0, 0.05, 0.28, 0.065], [0, 0.3, 0.42, 0.065]], 6, '#ffb38a'); b.ball('#ffb38a', [0, 0.38, 0.44], [0.13, 0.13, 0.13], 1); return b.done(); });
const drop = once(() => { const b = kit(); b.ball('#4fc8ff', [0, 0, 0], [1, 1, 1], 0); b.add(new THREE.ConeGeometry(0.8, 1.6, 4), '#8fe0ff', [0, 1, 0]); return b.done(); });
function oncoming() {
  const { group, body } = rig(); part(body, sushiGeo()); const legs = many(group, runLeg(), 6), arms = many(body, fist(), 2), sweat = many(body, drop(), 6);
  return { group, update(t) {
    const g = t * 13; body.position.y = 0.06 + abs(sin(g)) * 0.12; body.rotation.set(0.05 + sin(g * 2) * 0.03, sin(g) * 0.06, sin(g) * 0.09);
    for (let i = 0; i < 6; i++) { const k = i % 2 ? 1 : -1, a = g + (k > 0 ? Math.PI : 0) + (i >> 1) * 2.1; place(legs, i, k * 0.4, 0.45 + max(0, cos(a)) * 0.12, 0.95 - (i >> 1) * 0.95, sin(a) * 0.95, 0, 0, 1); }
    for (let i = 0; i < 2; i++) { const k = i ? 1 : -1; place(arms, i, k * 0.84, 0.75, 0.75, sin(g + i * Math.PI) * 0.8, k * 0.15, 0, 1); }
    for (let i = 0; i < 6; i++) { const u = (t * 1.7 + i / 6) % 1, k = i % 2 ? 1 : -1; place(sweat, i, k * (0.62 + u * 0.35), 1.15 + sin(u * 2.6) * 0.5, 1.1 - u * 1.5, -0.9 - u, 0, 0, 0.13 * sin(u * Math.PI) + 0.001); }
    legs.instanceMatrix.needsUpdate = arms.instanceMatrix.needsUpdate = sweat.instanceMatrix.needsUpdate = true;
  } };
}

// ── barrier：ぷるぷるのプリン ──
const plateGeo = once(() => { const b = builder(); dish(b, [[0, 0.03], [0.8, 0.03, '#dfe9ff'], [1.02, 0.15, '#ffffff'], [1.0, 0.19, '#5aa9ff'], [0.8, 0.09, '#ffffff'], [0, 0.09, '#ffffff']], 24, 1.29, 0.62); return b.done(); });
const pudding = once(() => { // 原点は底。ゆれは update が斜めにずらして作る
  const b = kit(), X = 1.08, Z = 0.55, F = (k) => (k % 2 ? '#ffd23a' : '#ffdc5c');
  dish(b, [[0, 0], [1.0, 0, F], [1.0, 0.08, F], [0.95, 0.4, F], [0.87, 0.78, F], [0.83, 0.96, F]], 22, X, Z);
  dish(b, [[0.86, 0.94], [0.855, 1.0, '#7c3210'], [0.79, 1.08, '#8f3f16'], [0.5, 1.11, '#a34c1c'], [0, 1.11, '#a34c1c']], 22, X, Z);
  for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU + 0.2, d = 0.2, l = [0.3, 0.14, 0.4, 0.2][i % 4], p = (q, y) => { const r = 0.875 + (0.96 - y) * 0.17 + 0.012; return [cos(q) * r * X, y, sin(q) * r * Z]; }; for (let j = 0; j < 4; j++) { const u = j / 2 - 1, v = u + 0.5, low = (w) => 0.97 - l * (1 - w * w) ** 0.6; b.quad(C('#7c3210'), p(a + d * u, 0.99), p(a + d * v, 0.99), p(a + d * v, low(v)), p(a + d * u, low(u))); } } // たれるカラメル
  b.ball('#ffffff', [0, 1.16, 0], [0.36, 0.13, 0.28], 1); b.ball('#ffffff', [0, 1.27, 0], [0.23, 0.11, 0.19], 1); b.ball('#ff1f3d', [0, 1.44, 0], [0.17, 0.16, 0.16], 1); b.tube([[0.02, 1.56, 0, 0.022], [0.09, 1.7, 0, 0.018], [0.2, 1.78, 0, 0.02]], 4, '#3f9b3a');
  // とろんとした顔
  const face = (y) => { const r = 0.97 - y * 0.12; return [X * r, 9, Z * r]; }, up = sticker(b, face(0.5), [0, 0, 0]);
  for (const k of [-1, 1]) { up.disc('#3a1a10', k * 0.36, 0.42, 0.115, 0.14, 0.05); up.disc('#ffffff', k * 0.36 - 0.035, 0.475, 0.04, 0.045, 0.07, { n: 6 }); up.disc('#ff8f6b', k * 0.62, 0.27, 0.12, 0.07, 0.05, { n: 8 }); }
  up.disc('#8f1f2a', 0, 0.33, 0.11, 0.13, 0.05, { cut: 0 }); up.disc('#ff8b95', 0, 0.25, 0.06, 0.035, 0.07, { n: 7 });
  return b.done();
});
function barrier() {
  const { group, body } = rig(); part(body, plateGeo()); const jelly = part(body, pudding(), 0, 0.09, 0); jelly.matrixAutoUpdate = false;
  return { group, update(t) {
    const u = (t * 0.8) % 1, w = (1 - u) ** 1.5, x = sin(u * 34) * w * 0.2 + sin(t * 9) * 0.03, y = 1 + cos(u * 40) * w * 0.07, s = 1 / sqrt(y); // ときどき、ぷるんっ
    jelly.matrix.set(s, x, 0, 0, 0, y, 0, 0.09, 0, sin(t * 7) * 0.03, s, 0, 0, 0, 0, 1); jelly.matrixWorldNeedsUpdate = true;
  } };
}

// ── monster：激辛ラーメンどんぶり ──
const bowlGeo = once(() => {
  const b = kit(), X = 1, Z = 1.18, n = 28, BAND = '#fff3dc', red = (k) => (k % 2 ? '#e0182b' : '#cf1024');
  dish(b, [[0, 0.02], [1.15, 0.02, '#8f0a1c'], [1.2, 0.3, '#fff3dc'], [1.5, 0.42, red], [2.05, 0.85, red], [2.36, 1.35, red], [2.5, 1.78, red], [2.56, 1.84, '#ffc62e'], [2.62, 2.22, BAND], [2.68, 2.3, '#ffc62e'], [2.6, 2.36, '#ffc62e'], [2.46, 2.2, '#8f0a1c'], [2.4, 2.1, '#ff5a1c'], [1.5, 2.16, (k) => (k % 3 ? '#f2350f' : '#ff6a1c')], [0, 2.2, '#f2350f']], n, X, Z);
  // ふちの、うずまき模様
  for (let i = 0; i < 22; i++) { const a0 = (i / 22) * TAU, w = TAU / 22, p = (u, v) => { const a = a0 + (u - 0.5) * w * 0.8, r = 2.575 + v * 0.055 + 0.025; return [cos(a) * r * X, 1.87 + v * 0.32, sin(a) * r * Z]; }, bar = (u0, v0, u1, v1) => b.quad(C('#d3122a'), p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1));
    bar(0, 0, 0.14, 1); bar(0, 0.82, 1, 1); bar(0.86, 0.22, 1, 1); bar(0.36, 0.22, 1, 0.4); bar(0.36, 0.22, 0.5, 0.64); }
  // めんの山と具
  for (let j = 0; j < 7; j++) { const q = [], a0 = j * 0.9, r = 0.75 + (j % 3) * 0.42; for (let i = 0; i <= 8; i++) { const u = i / 8, a = a0 + u * 2.6; q.push([cos(a) * r, 2.28 + sin(u * Math.PI) * (0.42 - (j % 3) * 0.1) + 0.05 * sin(u * 20), sin(a) * r * 1.1 - 0.1, 0.105]); } b.tube(q, 5, j % 2 ? '#ffe27a' : '#ffd24d', V(0, 1, 0)); }
  const egg = (x, z, r) => { b.ball('#ffffff', [x, 2.36, z], [0.52, 0.42, 0.4], 2, [0.75, r, 0]); b.ball('#ffa312', [x + sin(r) * 0.18, 2.55, z + 0.27], [0.27, 0.23, 0.16], 1, [0.5, r, 0]); }; egg(-1.35, 1.15, -0.2); 
  b.add(new THREE.CylinderGeometry(0.52, 0.52, 0.13, 14), '#ffffff', [1.35, 2.5, 1.15], [1.0, 0, -0.15]); // なると
  { const q = []; for (let i = 0; i <= 12; i++) { const a = i * 0.72, r = 0.06 + i * 0.027; q.push([1.35 + cos(a) * r, 2.5 + sin(a) * r * 0.84 + 0.045, 1.15 - sin(a) * r * 0.54 + 0.07, 0.045]); } b.tube(q, 4, '#ff4f9a', V(0, 0.5, 0.86)); }
  for (const [x, z, r] of [[-1.5, -1.0, 0.25], [-0.95, -1.35, 0.1]]) b.add(new THREE.BoxGeometry(0.85, 1.25, 0.06), '#1d4f3a', [x, 2.65, z], [-0.15, r, 0.12]); // のり
  // とうがらしの角
  for (const k of [-1, 1]) { b.tube([[k * 1.12, 2.85, 2.3, 0.23], [k * 1.38, 3.1, 2.26, 0.22], [k * 1.52, 3.38, 2.22, 0.15], [k * 1.48, 3.66, 2.2, 0.03]], 8, (p, i) => (i % 2 ? '#ff2a1c' : '#ff4a2c')); b.tube([[k * 1.0, 2.76, 2.32, 0.27], [k * 1.16, 2.9, 2.3, 0.27]], 8, '#3fae3a'); }
  // どんぶりの怒った顔。壁は外へ反っているので、その形に沿わせて貼る
  const wall = (x, y, lift) => { const R = [[0.42, 1.5], [0.85, 2.05], [1.35, 2.36], [1.78, 2.5], [1.84, 2.56], [2.22, 2.62], [2.9, 2.72]]; let i = 0; while (i < R.length - 2 && y > R[i + 1][0]) i++; const r = R[i][1] + ((y - R[i][0]) / (R[i + 1][0] - R[i][0])) * (R[i + 1][1] - R[i][1]) + lift; return [x, y, sqrt(max(0, r * r - x * x)) * Z]; };
  const poly = (col, pts, lift) => { const m = pts.reduce((s, p) => [s[0] + p[0] / pts.length, s[1] + p[1] / pts.length], [0, 0]); pts.forEach((p, i) => { const q = pts[(i + 1) % pts.length]; b.tri(C(col), wall(...m, lift), wall(...p, lift), wall(...q, lift)); }); };
  for (const k of [-1, 1]) { // ふちから飛び出した目玉
    const E = [k * 0.92, 2.32, 2.66], R3 = [0.74, 0.68, 0.5], q = sticker(b, R3, E), lid = { cut: 0.12, slope: k * 0.55, cx: 0, cy: 0 };
    b.ball((x, y) => (y > 0.18 + k * x * 0.55 ? '#7d0a1c' : '#fff23d'), E, R3, 2);
    q.disc('#ff8a00', -k * 0.1, -0.12, 0.29, 0.34, 0.03, lid); q.disc('#2a0410', -k * 0.1, -0.12, 0.13, 0.27, 0.05, lid); q.disc('#ffffff', -k * 0.1 - 0.09, -0.02, 0.06, 0.07, 0.07, { n: 6 });
    q.line('#2a0410', [[-k * 0.6, -0.2, 0.16], [-k * 0.3, -0.03, 0.24], [0, 0.14, 0.26], [k * 0.3, 0.31, 0.22], [k * 0.52, 0.43, 0.1]], 0.1);
  }
  { const M = 14, x = (i) => (i / M - 0.5) * 3.1, y = (i, v) => { const q = x(i) / 1.55, top = 1.46 + q * q * 0.16; return top - (top - 0.6 - q * q * 0.25) * sqrt(max(0, 1 - q ** 4)) * v; }; // 口。壁の丸みに沿う細かい面で
    for (let i = 0; i < M; i++) for (let j = 0; j < 4; j++) b.quad(C('#3a0410'), wall(x(i), y(i, j / 4), 0.09), wall(x(i + 1), y(i + 1, j / 4), 0.09), wall(x(i + 1), y(i + 1, (j + 1) / 4), 0.09), wall(x(i), y(i, (j + 1) / 4), 0.09)); }
  poly('#ff7a4a', [[-0.55, 0.78], [0, 0.95], [0.55, 0.78], [0.4, 0.68], [0, 0.65], [-0.4, 0.68]], 0.15);
  for (let i = -3; i <= 3; i++) { const top = 1.47 + abs(i) * 0.035; poly('#ffffff', [[i * 0.4 - 0.19, top], [i * 0.4 + 0.19, top], [i * 0.4, top - (i % 2 ? 0.42 : 0.3)]], 0.16); }
  for (const k of [-1, 1]) poly('#ffffff', [[k * 0.55, 0.68], [k * 0.95, 0.8], [k * 0.72, 1.1]], 0.17);
  return b.done();
});
const noodleArm = once(() => { const b = kit(), q = []; for (let i = 0; i <= 12; i++) { const u = i / 12; q.push([sin(u * 7) * 0.24 * (0.3 + u), u * 1.05, cos(u * 7) * 0.16 * u, 0.125 - 0.05 * u]); } b.tube(q, 5, (p, i) => (i % 2 ? '#ffe27a' : '#ffc93d')); return b.done(); });
const chopstick = once(() => { const b = kit(); // 1本。にぎる所が原点、先は上
  b.add(new THREE.CylinderGeometry(0.085, 0.16, 2.6, 6), '#2673e6', [0, 0.55, 0]); for (const y of [-0.52, 0.5]) b.add(new THREE.CylinderGeometry(0.165, 0.165, 0.13, 6), '#ffd23f', [0, y, 0]);
  for (let j = 0; j < 2; j++) { const q = []; for (let i = 0; i <= 7; i++) { const a = (i / 7) * TAU; q.push([cos(a) * 0.25, -0.22 + j * 0.25 + sin(a) * 0.04, sin(a) * 0.24, 0.15]); } b.tube(q, 4, j % 2 ? '#ffe27a' : '#ffc93d', V(0, 1, 0)); } // にぎっているめん
  return b.done(); });
const steamGeo = once(() => new THREE.IcosahedronGeometry(1, 1)), steamMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.25, roughness: 1, flatShading: true, transparent: true, opacity: 0.5, depthWrite: false });
function monster() {
  const { group, body } = rig(); part(body, bowlGeo()); const arms = many(body, chopstick(), 4), noodles = many(body, noodleArm(), 6), steam = many(group, steamGeo(), 6); steam.material = steamMat; steam.castShadow = false;
  return { group, update(t, { slide = 0 } = {}) {
    body.rotation.set(sin(t * 3) * 0.015, sin(t * 1.4) * 0.05 + slide * 0.12, sin(t * 6) * 0.018 - slide * 0.05); body.position.y = abs(sin(t * 6)) * 0.05;
    for (let i = 0; i < 4; i++) { const k = i > 1 ? 1 : -1, open = max(0, sin(t * 7 + (k > 0 ? 1.6 : 0))) * 0.2 + 0.05, o = i % 2 ? 1 : -1; place(arms, i, k * 2.18 + o * 0.12, 2.12 + sin(t * 3.5 + k) * 0.12, 1.75, 0.3 + sin(t * 3.5 + k) * 0.12, 0, k * 0.02 - o * open, 0.82); } // 箸の腕。かちかち
    for (let i = 0; i < 6; i++) { const a = i * 1.05 + 0.3, r = 0.55 + (i % 3) * 0.35; place(noodles, i, cos(a) * r, 2.3, sin(a) * r - 0.2, sin(t * 3.1 + i * 1.7) * 0.4, t * 2 + i, cos(t * 2.7 + i * 2.1) * 0.45, 0.85 + 0.15 * sin(t * 3 + i)); }
    for (let i = 0; i < 6; i++) { const u = (t * 0.4 + i / 6) % 1, r = 0.62 * sin(u * Math.PI) ** 0.7 + 0.001; place(steam, i, sin(i * 2.6) * 1.2 + sin(u * 5 + i) * 0.25, 2.55 + u * 1.2, cos(i * 2.6) * 0.9 - 1.0, i, u * 2, 0, r, r * 0.9, r); }
    arms.instanceMatrix.needsUpdate = noodles.instanceMatrix.needsUpdate = steam.instanceMatrix.needsUpdate = true;
  } };
}

export const props = { slow, truck, oncoming, barrier, monster };
