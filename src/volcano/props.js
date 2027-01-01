import * as THREE from 'three';
import { SIDES, box, ball, clamp, cyl, ease, eye, hash, hot, model, rings, tone } from '../tube/lab.js';

// 「火山の中」の、道を走る・ふさぐ障害物。色で見分ける：カメ＝青緑、トロッコ＝錆びた赤茶と黄、火の玉＝赤い炎、結晶＝紫と水色、巨人＝黒と赤

const TAU = Math.PI * 2, C = (c) => new THREE.Color(c), V = (x, y, z) => new THREE.Vector3(x, y, z), wave = (x) => Math.sin(x);
const place = (at, rot = [0, 0, 0], s = [1, 1, 1]) => new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(...s));
const seedOf = (x, y, z) => Math.round(x * 53) + Math.round(y * 97) * 3 + Math.round(z * 71) * 7;
/** ごつごつの岩。shade(面の向き, 番号) → 色 */
function rock(b, shade, at, size, { seed = 1, rot, detail = 1, rough = 0.22 } = {}) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, m = place(at, rot, size), pts = [];
  for (let i = 0; i < p.count; i++) { const v = V().fromBufferAttribute(p, i); pts.push(v.multiplyScalar(1 - rough * hash(seedOf(v.x, v.y, v.z) + seed)).applyMatrix4(m)); }
  for (let i = 0; i < pts.length; i += 3) { const n = V().crossVectors(V().subVectors(pts[i + 1], pts[i]), V().subVectors(pts[i + 2], pts[i])).normalize(); b.tri(C(shade(n, i / 3)), pts[i].toArray(), pts[i + 1].toArray(), pts[i + 2].toArray()); }
}
/** 五角・六角の板を球にはりつけた形（甲羅・岩の体）。すき間から中の色が見える。warp(向き) → 表面の位置 */
const cells = {};
function cellsOf(detail) {
  if (cells[detail]) return cells[detail];
  const p = new THREE.IcosahedronGeometry(1, detail).attributes.position, at = new Map();
  for (let i = 0; i < p.count; i += 3) { const t = [0, 1, 2].map((k) => V().fromBufferAttribute(p, i + k)), mid = V().add(t[0]).add(t[1]).add(t[2]).normalize(); for (const v of t) { const key = v.toArray().map((q) => Math.round(q * 1e3)).join(); if (!at.has(key)) at.set(key, { v, ring: [] }); at.get(key).ring.push(mid); } }
  return cells[detail] = [...at.values()].map(({ v, ring }) => { const u = V().crossVectors(v, Math.abs(v.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)).normalize(), w = V().crossVectors(v, u), a = (q) => Math.atan2(q.dot(w), q.dot(u)); return { v, ring: [...ring].sort((x, y) => a(x) - a(y)) }; });
}
function plates(b, { detail = 1, warp, gap = 0.12, thick = 0.12, shade, side, skip, seed = 0, jitter = 0.16, at = [0, 0, 0] }) {
  const put = (c, ...p) => b.tri(c, ...p.map((q) => [q.x + at[0], q.y + at[1], q.z + at[2]]));
  cellsOf(detail).forEach(({ v, ring }, i) => {
    if (skip?.(v)) return;
    const c = warp(v), lift = 1 + thick * (0.6 + 0.8 * hash(i + seed)), mid = c.clone().multiplyScalar(lift + thick * 0.25);
    const dirs = ring.map((q) => { const k = seedOf(q.x, q.y, q.z) + seed; return V(q.x + (hash(k) - 0.5) * jitter, q.y + (hash(k + 5) - 0.5) * jitter, q.z + (hash(k + 9) - 0.5) * jitter).normalize().lerp(v, gap); });
    const low = dirs.map((q) => warp(q.normalize())), top = low.map((q) => q.clone().multiplyScalar(lift)), n = top.length;
    for (let k = 0; k < n; k++) { const j = (k + 1) % n; put(C(shade(v, i, k)), mid, top[k], top[j]); const e = C(side(v, i)); put(e, top[k], low[k], low[j]); put(e, top[k], low[j], top[j]); }
  });
}
const oval = (x, y, z) => (d) => V(d.x * x, d.y * y, d.z * z);
/** とがった結晶。面のふちだけ明るい色 */
function crystal(b, at, rot, r, h, tip, [face, face2, edge], n = 6, rim = 0.16) {
  const m = place(at, rot), P = (k, y, q = 1) => { const a = (k / n) * TAU + 0.3, s = q * r * (1 + 0.18 * hash(k % n + r * 30)); return V(Math.cos(a) * s, y, Math.sin(a) * s).applyMatrix4(m); }, top = V(r * 0.25, h + tip, 0).applyMatrix4(m), mix = (p, q, k) => p.clone().lerp(q, k).toArray();
  for (let k = 0; k < n; k++) {
    const a = P(k, 0, 0.8), z = P(k + 1, 0, 0.8), A = P(k, h), Z = P(k + 1, h), f = C(k % 2 ? face : face2), e = C(edge);
    b.quad(e, a.toArray(), mix(a, z, rim), mix(A, Z, rim), A.toArray()); b.quad(f, mix(a, z, rim), z.toArray(), Z.toArray(), mix(A, Z, rim));
    const M = A.clone().lerp(Z, 0.5), I = (p) => p.clone().lerp(M.clone().lerp(top, 0.35), rim * 1.3), i = [I(A), I(Z), I(top)], o = [A, Z, top];
    b.tri(C(k % 2 ? face2 : tone(face, 0.18)), ...i.map((q) => q.toArray())); for (let s = 0; s < 3; s++) { const t = (s + 1) % 3; b.quad(e, o[s].toArray(), o[t].toArray(), i[t].toArray(), i[s].toArray()); }
  }
}
/** 炎の舌。根もと p から先 q へ、とちゅうがふくらむ */
function tongue(b, col, p, q, w, bend = 0.2) {
  const a = V(...p), z = V(...q), d = z.clone().sub(a), u = V().crossVectors(d, V(0.2, 1, 0.1)).normalize().multiplyScalar(w), v = V().crossVectors(d, u).normalize().multiplyScalar(w), mid = a.clone().addScaledVector(d, 0.35); mid.y += bend;
  const R = [u, v, u.clone().negate(), v.clone().negate()];
  for (let k = 0; k < 4; k++) { const j = (k + 1) % 4, x = mid.clone().add(R[k]).toArray(), y = mid.clone().add(R[j]).toArray(), c = C(col); b.tri(c, a.clone().addScaledVector(R[k], 0.6).toArray(), y, x); b.tri(c, x, y, z.toArray()); }
}
/** 道の割れ目。点の列にそった、先の細い帯 */
function crack(b, col, pts, w, y) { for (let i = 0; i < pts.length - 1; i++) { const q = (k) => { const a = pts[Math.max(0, k - 1)], z = pts[Math.min(pts.length - 1, k + 1)], l = Math.hypot(z[0] - a[0], z[1] - a[1]), s = w * (1 - k / (pts.length - 1)); return [-(z[1] - a[1]) / l * s, (z[0] - a[0]) / l * s]; }, [ax, az] = q(i), [bx, bz] = q(i + 1), [x, z] = pts[i], [X, Z] = pts[i + 1]; b.quad(C(col), [x + ax, y, z + az], [x - ax, y, z - az], [X - bx, y, Z - bz], [X + bx, y, Z + bz]); } }
const SMOKE = ['#a593a6', '#857488', '#95839a'];
const puff = (r, name, k) => r.part(name, null, [0, 1, 0], (b) => [[0, 0, 0, 0.85], [0.6, 0.3, 0.2, 0.6], [-0.55, 0.35, -0.1, 0.62]].forEach(([x, y, z, q], j) => rock(b, (n) => (n.y < -0.3 ? '#d8683c' : n.y > 0.5 ? tone(SMOKE[(k + j) % 3], 0.2) : SMOKE[(k + j) % 3]), [x, y, z], [q, q * 0.9, q], { seed: k + j, rough: 0.12, detail: 0, rot: [j, k, 0] })));

// ---- 背中が火山のカメ ----
const SKIN = '#a6dc5a', SHELL = ['#12a58c', '#1fbf9c', '#0f8f84'];
const LEGS = [['l0', -0.72, 1.18, 0], ['l1', 0.72, 1.18, 0.5], ['l2', -0.7, -1.0, 0.5], ['l3', 0.7, -1.0, 0]];
const HOP = 4, PUFFS = 4;
const slow = model((r) => {
  r.part('body', null, [0, 0, 0], (b) => {
    const dome = (d) => { const k = Math.max(0, d.y); return V(d.x * 0.98, 0.42 + k * 0.5 - (d.y < 0 ? 0.1 * -d.y : 0), d.z * 1.62); };
    ball(b, '#7dffcf', 0, 0.47, 0, 0.94, 0.45, 1.56, 1); ball(b, '#d9e08a', 0, 0.36, 0, 0.98, 0.17, 1.64, 1);
    plates(b, { at: [0, 0.35, 0], warp: (d) => dome(d).sub(V(0, 0.35, 0)), thick: 0.1, gap: 0.1, jitter: 0.08, skip: (v) => v.y < -0.3, shade: (v, i, k) => (v.y < 0.12 ? (k % 2 ? '#0c7a78' : '#0f8a84') : k % 3 ? SHELL[i % 3] : tone(SHELL[i % 3], 0.16)), side: () => '#075a5c' });
    rings(b, [[[0, 0.72, 0.1], 0.72, 0.82], [[0, 0.98, 0.1], 0.47, 0.52], [[0, 1.26, 0.1], 0.31, 0.33], [[0, 1.3, 0.1], 0.24, 0.25], [[0, 1.16, 0.1], 0.2, 0.2]], 10, (i, k) => (i === 3 ? hot('#ff7a1a', 1.2) : i === 2 ? '#ffb04a' : i === 1 ? (k % 2 ? '#4d3b46' : '#614a56') : k % 2 ? '#2f6e6a' : '#3a7f74'));
    b.add(new THREE.CircleGeometry(0.22, 8).rotateX(-Math.PI / 2), hot('#ffe27a', 1.3), [0, 1.18, 0.1]);
    for (const [a, l] of [[1.2, 0.62], [2.0, 0.42], [0.35, 0.5], [3.6, 0.5]]) { const on = (y, w) => { const k = clamp((1.27 - y) / 0.55), q = 0.33 + 0.4 * k * (0.7 + 0.3 * k) + 0.035, z = q * 1.12; return [Math.cos(a + w) * q, y, 0.1 + Math.sin(a + w) * z]; }; for (const [y0, y1, w0, w1] of [[1.29, 1.29 - l * 0.55, 0.2, 0.15], [1.29 - l * 0.55, 1.29 - l, 0.15, 0.2]]) b.quad(hot('#ff8a1c', 1.25), on(y0, -w0), on(y0, w0), on(y1, w1), on(y1, -w1)); }
    b.add(new THREE.ConeGeometry(0.17, 0.62, 5), SKIN, [0, 0.36, 1.86], [1.9, 0, 0]);
  });
  for (const [n, x, z] of LEGS) r.part(n, null, [x, 0.55, z], (b) => { cyl(b, '#86c24a', 0, -0.23, 0.04, 0.2, 0.31, 0.42, 7); cyl(b, SKIN, 0, -0.45, 0.02, 0.3, 0.34, 0.17, 7); for (const q of [-1, 0, 1]) ball(b, '#fff6d8', q * 0.17, -0.47, 0.3, 0.08, 0.075, 0.07, 0); });
  r.part('head', 'body', [-0.6, 1.2, -1.1], (b) => {
    rock(b, (n, i) => (n.y > 0.55 ? '#c4ee78' : i % 5 ? SKIN : '#96cf50'), [0, 0.06, 0], [0.5, 0.44, 0.45], { rough: 0.07, seed: 3 });
    ball(b, '#b9e86c', 0, -0.1, 0.32, 0.34, 0.2, 0.25); ball(b, '#3a2440', 0, -0.17, 0.51, 0.17, 0.09, 0.07); ball(b, '#ff7f9a', 0.03, -0.23, 0.55, 0.1, 0.1, 0.05); for (const s of SIDES) { box(b, '#2f5a2c', s * 0.2, -0.145, 0.5, 0.09, 0.035, 0.08, [0, 0, s * 0.7]); ball(b, '#2f5a2c', s * 0.07, 0, 0.54, 0.025, 0.02, 0.03, 0); ball(b, '#ff9a7a', s * 0.36, -0.08, 0.32, 0.08, 0.06, 0.05, 0); }
    for (const s of SIDES) { eye(b, s * 0.26, 0.27, 0.3, 0.235, { dx: s * 0.3, dy: s * 0.1 - 0.12, pupil: 0.34 }); ball(b, '#7fb83e', s * 0.26, 0.43, 0.3, 0.25, 0.1, 0.17, 1, [0.1, 0, s * 0.14]); }
  });
  r.tube([['body', [-0.12, 0.55, -1.35], 0.3, 0.26], ['body', [-0.36, 0.82, -1.5], 0.25, 0.23], ['head', [0, -0.08, -0.08], 0.24, 0.22]], 7, (i, k) => (k % 2 ? '#96cf50' : '#86c24a'));
  for (let i = 0; i < PUFFS; i++) puff(r, 'p' + i, i);
  for (let i = 0; i < HOP; i++) r.part('m' + i, null, [0, 1.2, 0.1], (b) => ball(b, hot(i % 2 ? '#ffd35a' : '#ff8a1c', 1.25), 0, 0, 0, 0.1, 0.1, 0.1, 0));
}, (o, t, { slide = 0 }) => {
  const w = t * 4.2;
  o.body.position.y = 0.04 * Math.abs(wave(w)); o.body.rotation.set(0.02 * wave(w * 2), 0.05 * wave(w), 0.07 * wave(w) - slide * 0.14);
  o.head.rotation.set(0.06 * wave(t * 2.1), 0.12 + 0.16 * wave(t * 1.3), 0.13 * wave(w - 0.7));
  LEGS.forEach(([n, , , lag]) => { const a = w + lag * TAU; o[n].rotation.x = 0.42 * wave(a); o[n].position.y = 0.55 + 0.1 * Math.max(0, Math.cos(a)); });
  for (let i = 0; i < PUFFS; i++) { const p = (t * 0.55 + i / PUFFS) % 1, s = o['p' + i]; s.position.set(0.08 * wave(p * 5 + i) + 0.55 * p * p, 1.3 + 0.8 * p, 0.1 + 0.75 * p); s.scale.setScalar(0.05 + 0.24 * wave(p ** 1.5 * Math.PI)); s.rotation.set(p * 2, i, 0); }
  for (let i = 0; i < HOP; i++) { const p = (t * 0.95 + i / HOP) % 1, a = Math.floor(t * 0.95 + i / HOP) * 2.4 + i * 1.6, m = o['m' + i]; m.position.set(Math.cos(a) * 0.8 * p, 1.2 + 2.3 * p - 2.9 * p * p, 0.1 + Math.sin(a) * 0.9 * p); m.scale.setScalar(p > 0.92 ? 0.001 : 1.15 - p * 0.5); }
});

// ---- 鉱石を積んだ3両のトロッコ ----
const CARTS = [['c0', 2.85], ['c1', 0], ['c2', -2.85]], RUST = ['#b34a26', '#9c3d20', '#c25a30'], ORE = ['#ff0826', '#a80020', '#f01028', '#80001c'], SPARK = 8;
const truck = model((r) => {
  for (const [n, z] of CARTS) {
    const last = n === 'c0';
    r.part(n, null, [0, 0, z], (b) => {
      const T = (x, y, q) => { const k = (y - 0.5) / 0.9; return [x * (0.74 + 0.22 * k), y, q * (1.08 + 0.2 * k)]; };
      for (const s of SIDES) {
        for (let i = 0; i < 4; i++) { const a = -1 + i / 2, e = a + 0.5; b.quad(C(RUST[(i + (s > 0 ? 1 : 0)) % 3]), T(s, 0.5, a), T(s, 0.5, e), T(s, 1.4, e), T(s, 1.4, a)); }
        for (const q of [-0.95, 0, 0.95]) box(b, '#5b2a22', s * 0.88, 0.95, q * 1.15, 0.08, 0.98, 0.16, [0, 0, -s * 0.24]);
        b.quad(C(RUST[0]), T(-1, 0.5, s), T(1, 0.5, s), T(1, 1.4, s), T(-1, 1.4, s));
        box(b, '#e08a4e', s * 0.98, 1.42, 0, 0.13, 0.12, 2.66); box(b, '#e08a4e', 0, 1.42, s * 1.29, 2.0, 0.12, 0.13);
      }
      box(b, '#4a2a2a', 0, 0.46, 0, 1.35, 0.16, 2.4); b.quad(C('#5a0c20'), [-0.92, 1.36, -1.24], [0.92, 1.36, -1.24], [0.92, 1.36, 1.24], [-0.92, 1.36, 1.24]);
      for (let i = 0; i < 15; i++) { // 赤く光る鉱石の山
        const a = i * 2.4, q = Math.sqrt(i / 15), h = 1 - q, s = 0.24 + 0.16 * hash(i + z); const c = ORE[(i + (z > 0 ? 1 : 0)) % 4];
        b.add(new THREE.OctahedronGeometry(1, 0), (f) => (f % 4 ? hot(c, 1.1) : hot(i % 3 ? '#ff4a34' : '#ff9a6a', 1.1)), [Math.cos(a) * q * 0.72, 1.46 + h * 0.42, Math.sin(a) * q * 1.0], [hash(i) * 3, hash(i + 3) * 3, hash(i + 6) * 3], [s, s * 1.45, s]);
      }
      if (!last) box(b, '#3a2a32', 0, 0.5, 1.42, 0.14, 0.12, 0.6);
      if (last) {
        for (let i = 0; i < 3; i++) box(b, ['#ffc81e', '#ffd84a', '#ffbe12'][i], (i === 1 ? 0.03 : -0.02), 0.62 + i * 0.4, 1.36, 1.96, 0.375, 0.09, [0, 0, (i - 1) * 0.02]);
        for (const s of SIDES) for (const y of [0.5, 0.86, 1.22]) b.quad(C('#2a1420'), [0, y + 0.2, 1.425], [0, y + 0.37, 1.425], [s * 0.6, y + 0.15, 1.425], [s * 0.6, y - 0.02, 1.425]); // 山形のしるし
        for (const s of SIDES) { cyl(b, '#5b2a22', s * 0.8, 1.0, 1.44, 0.19, 0.19, 0.07, 8, [Math.PI / 2, 0, 0]); cyl(b, hot('#ff3040', 1.5), s * 0.8, 1.0, 1.48, 0.13, 0.13, 0.07, 8, [Math.PI / 2, 0, 0]); }
        cyl(b, '#5b3a34', -0.86, 1.85, 1.38, 0.05, 0.06, 1.1, 5); box(b, '#5b3a34', -0.6, 2.36, 1.42, 0.62, 0.08, 0.08);
      }
    });
    for (const [w, q] of [['a', 0.72], ['z', -0.72]]) r.part(n + w, n, [0, 0.33, q], (b) => { for (const s of SIDES) { cyl(b, '#3b3040', s * 0.8, 0, 0, 0.33, 0.33, 0.16, 9, [0, 0, Math.PI / 2]); for (const [c, q, x] of [['#a8928e', 0.25, 0.885], ['#5a4650', 0.17, 0.9]]) b.add(new THREE.CircleGeometry(q, 9), c, [s * x, 0, 0], [0, Math.PI / 2, 0]); for (let i = 0; i < 2; i++) box(b, '#c9b0a6', s * 0.91, 0, 0, 0.03, 0.42, 0.07, [i * Math.PI / 2, 0, 0]); } cyl(b, '#4a2a2a', 0, 0, 0, 0.07, 0.07, 1.5, 5, [0, 0, Math.PI / 2]); });
  }
  r.part('lamp', 'c0', [-0.36, 2.33, 1.44], (b) => { cyl(b, '#3a2a32', 0, -0.07, 0, 0.02, 0.02, 0.16, 4); cyl(b, '#ffc81e', 0, -0.18, 0, 0.06, 0.2, 0.12, 6); cyl(b, hot('#fff0b0', 1.4), 0, -0.38, 0, 0.17, 0.15, 0.3, 6); cyl(b, '#ffc81e', 0, -0.56, 0, 0.19, 0.19, 0.07, 6); });
  for (let i = 0; i < SPARK; i++) r.part('s' + i, null, [0, 0, 0], (b) => { for (let k = 0; k < 3; k++) tongue(b, hot(k % 2 ? '#fff0a0' : '#ffb52a', 1.3), [0, 0, 0], [(hash(i * 4 + k) - 0.5) * 0.3, 0.1 + hash(i + k * 7) * 0.5, 0.35 + hash(k + i * 3) * 0.45], 0.028, 0.03); });
}, (o, t, { slide = 0 }) => {
  CARTS.forEach(([n], i) => {
    const q = t * 9 + i * 1.9, c = o[n]; c.position.y = 0.035 * Math.abs(wave(q)); c.position.x = 0.03 * wave(t * 5 - i); c.rotation.set(0.018 * wave(q * 1.3), 0.025 * wave(t * 3.1 - i * 1.1), 0.03 * wave(t * 4.3 - i * 0.9) - slide * 0.1);
    o[n + 'a'].rotation.x = o[n + 'z'].rotation.x = -t * 11;
  });
  o.lamp.rotation.set(0.3 * wave(t * 5.1), 0, 0.5 * wave(t * 3.7) - slide * 0.4);
  for (let i = 0; i < SPARK; i++) { const p = (t * 3.1 + hash(i)) % 1, s = o['s' + i], x = i % 2 ? 1 : -1; s.position.set(x * (0.88 + 0.14 * p), 0.05 + 0.3 * p, [3.6, 2.2, 0.75, -2.1][i >> 1] + p * 0.55); s.scale.setScalar(1.25 * (1 - p * p) + 0.001); s.rotation.set(0, x * 0.25, x * hash(i + 9) * -0.8); }
});

// ---- 転がってくる火の玉 ----
const EMBER = 9;
const oncoming = model((r) => {
  const Z = 0.95, R = 0.9;
  r.part('ground', null, [0, 0, 0], (b) => { for (let i = 0; i < 9; i++) { const x = -0.88 + i * 0.22, l = 1.5 + hash(i) * 1.4; b.tri(C(i % 2 ? '#ff5a1a' : '#e01c10'), [x - 0.15, 0.03, 1.3 - Math.abs(x) * 0.5], [x + 0.15, 0.03, 1.3 - Math.abs(x) * 0.5], [x * 0.7, 0.03, 0.8 - l * 1.05]); } });
  for (const [n, N, base, rad, len, cols, w] of [['fa', 9, 1.05, 0.95, 2.7, ['#f0180e', '#ff3a12', '#d40f14'], 0.24], ['fb', 10, 0.85, 0.8, 2.3, ['#ff8a1a', '#ffb42a'], 0.3]]) r.part(n, null, [0, 1.0, Z], (b) => {
    for (let i = 0; i < N; i++) { const a = (i / N) * TAU + 0.2, l = len * (0.62 + 0.38 * hash(i + N)), up = Math.sin(a); tongue(b, hot(cols[i % cols.length], 1.15), [Math.cos(a) * rad * 0.9, up * rad * 0.86, base - 0.85], [Math.cos(a) * rad * 0.5, up * 0.4 + 0.25, -l], w, 0.12 * up); }
  });
  r.part('crown', null, [0, 1.0, Z - 0.1], (b) => { for (let i = 0; i < 11; i++) { const a = -0.45 + (i / 10) * (Math.PI + 0.9), l = 1.12 + 0.28 * hash(i + 2) * (0.6 + Math.max(0, Math.sin(a))); tongue(b, hot(i % 2 ? '#ff4a14' : '#ee1610', 1.15), [Math.cos(a) * 0.7, Math.sin(a) * 0.7, 0], [Math.cos(a) * Math.min(l, 1.12), Math.sin(a) * Math.min(l, 1.28), -0.55], 0.2, 0.03); } });
  r.part('ball', null, [0, R, Z], (b) => {
    ball(b, hot('#ff9a1c', 1.25), 0, 0, 0, R * 0.86); plates(b, { warp: oval(R * 0.85, R * 0.85, R * 0.85), gap: 0.13, thick: 0.13, jitter: 0.2, seed: 2, shade: (v, i, k) => { const q = hash(i * 3.3); return q > 0.72 ? hot(k % 2 ? '#ff5a1a' : '#ff6e22', 1.1) : k % 2 ? '#a81c18' : '#8c1418'; }, side: () => '#e0340e' });
  });
  for (let i = 0; i < EMBER; i++) r.part('e' + i, null, [0, 1, 0], (b) => tongue(b, hot(['#ffc23a', '#ff5a1a', '#f0180e'][i % 3], 1.2), [0, 0, 0.35], [0, 0.04, -0.6], 0.13, 0));
}, (o, t, { slide = 0 }) => {
  o.ball.rotation.x = t * 9; const hop = 0.06 * Math.abs(wave(t * 9)); o.ball.position.y = 0.9 + hop;
  for (const [n, f, k] of [['fa', 23, 0.1], ['fb', 31, 0.14]]) { o[n].scale.set(1 + 0.04 * wave(t * f + 1), 1 + 0.05 * wave(t * f * 0.8), 1 + k * wave(t * f)); o[n].rotation.set(0.04 * wave(t * 13), 0.05 * wave(t * 9 + f) + slide * 0.2, 0.16 * wave(t * 11 + f)); o[n].position.y = 1.0 + hop; }
  o.crown.scale.set(1, 1 + 0.08 * wave(t * 27), 1); o.crown.rotation.z = 0.09 * wave(t * 17); o.ground.scale.z = 1 + 0.12 * wave(t * 25);
  for (let i = 0; i < EMBER; i++) { const p = (t * 2.3 + i / EMBER) % 1, a = i * 2.4, e = o['e' + i]; e.position.set(Math.cos(a) * (0.98 - 0.35 * p), 1.05 + Math.sin(a) * 0.75 + 0.3 * p, 0.9 - 3.1 * p); e.scale.setScalar(1.15 - p * 0.95); }
});

// ---- 黒曜石の結晶 ----
const DARK = ['#4a2a9c', '#6a3ccc', '#8ff4ff'], MID = ['#7a3fe0', '#9a62f4', '#c8fbff'], LITE = ['#22b8e8', '#5ad8f8', '#ffffff'];
const CHIP = 6;
const barrier = model((r) => {
  r.part('ground', null, [0, 0, 0], (b) => {
    const L = [[[0, 0], [0.5, 0.35], [0.75, 0.3], [1.25, 0.6]], [[0, 0], [-0.4, 0.4], [-0.8, 0.35], [-1.28, 0.62]], [[0, 0.1], [0.12, 0.5], [-0.08, 0.68], [0.08, 0.95]], [[0.2, 0], [0.7, -0.2], [1.28, -0.2]], [[-0.2, 0], [-0.7, -0.15], [-1.28, -0.25]]];
    for (const l of L) { crack(b, '#2a1450', l, 0.2, 0.02); crack(b, hot('#8ff4ff', 1.3), l, 0.1, 0.045); }
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; rock(b, (n) => (n.y > 0.4 ? '#a58ec4' : '#5d4880'), [Math.cos(a) * 1.08, 0.08, Math.sin(a) * 0.38], [0.2, 0.15 + 0.08 * hash(i), 0.18], { detail: 0, seed: i }); }
  });
  r.part('C', null, [0, 0, 0], (b) => { crystal(b, [0.02, 0, 0], [0.04, 0.4, 0.03], 0.33, 1.2, 0.6, MID); crystal(b, [-0.36, 0, -0.12], [-0.08, 1, 0.16], 0.25, 1.1, 0.45, DARK); crystal(b, [0.36, 0, -0.1], [-0.1, 2, -0.2], 0.24, 0.95, 0.45, LITE); crystal(b, [0.1, 0, 0.3], [0.3, 0, -0.1], 0.17, 0.45, 0.35, LITE, 5); });
  r.part('L', null, [-0.55, 0, 0], (b) => { crystal(b, [0, 0, 0.05], [0.08, 0.3, 0.42], 0.26, 0.85, 0.45, LITE); crystal(b, [-0.12, 0, -0.1], [-0.05, 1, 0.75], 0.2, 0.6, 0.35, MID); crystal(b, [0.12, 0, 0.27], [0.35, 0, 0.3], 0.17, 0.42, 0.35, DARK, 5); });
  r.part('R', null, [0.55, 0, 0], (b) => { crystal(b, [0, 0, 0.05], [0.08, 0.7, -0.45], 0.27, 0.9, 0.45, DARK); crystal(b, [0.12, 0, -0.1], [0, 1, -0.78], 0.2, 0.55, 0.35, LITE); crystal(b, [0, 0, 0.28], [0.35, 0, -0.42], 0.16, 0.4, 0.32, MID, 5); });
  for (let i = 0; i < CHIP; i++) r.part('d' + i, null, [0, 1, 0], (b) => b.add(new THREE.OctahedronGeometry(1, 0), i % 2 ? hot('#8ff4ff', 1.2) : '#b48aff', [0, 0, 0], [0, 0, 0], [0.06, 0.13, 0.06]));
}, (o, t) => {
  const beat = (t * 0.9) % 1, k = 0.35 + 0.9 * ease((beat - 0.3) / 0.6) * (beat < 0.95 ? 1 : 0);
  o.C.position.x = 0.014 * k * wave(t * 47); o.C.rotation.z = 0.014 * k * wave(t * 39); o.C.scale.y = 1 + 0.02 * k * wave(t * 31);
  o.L.rotation.z = 0.035 * k * wave(t * 43 + 1); o.R.rotation.z = 0.035 * k * wave(t * 41 + 2); o.L.position.y = 0.02 * k * wave(t * 37); o.R.position.y = 0.02 * k * wave(t * 35 + 1);
  for (let i = 0; i < CHIP; i++) { const p = (t * 0.9 + i * 0.17) % 1, s = i % 2 ? 1 : -1, d = o['d' + i]; d.position.set(s * (0.25 + 0.15 * (i >> 1) + 0.55 * p), 1.2 + 1.5 * p - 2.6 * p * p, 0.35 + 0.25 * p); d.rotation.set(t * 6 + i, t * 5, 0); d.scale.setScalar(p > 0.94 ? 0.001 : 1); }
});

// ---- 溶岩の巨人 ----
const golem = (n, i) => (n.y > 0.45 ? (i % 3 ? '#6b5963' : '#7d6a74') : n.y > -0.25 ? (i % 2 ? '#3d2f38' : '#4a3a44') : '#a02410'), WHITE = '#fff3c0', HOT = '#ff5a14', FUME = 8;
const body = (b, at, size, seed, opt = {}) => { ball(b, hot(opt.core || HOT, 1.2), ...at, ...size.map((q) => q * 0.98), 1); plates(b, { at, detail: opt.detail ?? 0, warp: oval(...size), gap: opt.gap ?? 0.13, thick: opt.thick ?? 0.2, seed, skip: opt.skip, shade: golem, side: (v) => (v.y < 0 ? '#c22c0c' : '#5a2018') }); };
const spike = (b, at, rot, r, h) => { const m = place(at, rot), p = (k, y, q) => V(Math.cos(k / 4 * TAU) * q, y, Math.sin(k / 4 * TAU) * q).applyMatrix4(m).toArray(), top = V(0, h, 0).applyMatrix4(m).toArray(); for (let k = 0; k < 4; k++) { b.quad(C(k % 2 ? '#4a3a44' : '#66545f'), p(k, 0, r), p(k + 1, 0, r), p(k + 1, h * 0.6, r * 0.5), p(k, h * 0.6, r * 0.5)); b.tri(hot('#ff4a14', 1.2), p(k, h * 0.6, r * 0.5), p(k + 1, h * 0.6, r * 0.5), top); } };
const monster = model((r) => {
  r.part('ground', null, [0, 0, 1.6], (b) => { // 割れて盛り上がった道と、溶岩の池
    const N = 14; for (let i = 0; i < N; i++) { const p = (k, q) => { const a = (k / N) * TAU; return [Math.cos(a) * q * 1.85, 0.05, Math.sin(a) * q * 1.7]; }; b.tri(hot('#ff7a1a', 1.1), [0, 0.06, 0], p(i, 1), p(i + 1, 1)); const a = ((i + 0.5) / N) * TAU; box(b, i % 2 ? '#7d7080' : '#92849a', Math.cos(a) * 1.95, 0.2, Math.sin(a) * 1.72, 0.3, 0.62, 0.72, [0, -a, 0.75 - 0.3 * hash(i)]); }
  });
  r.part('body', null, [0, 1.08, 0.6], (b) => {
    body(b, [0, 0.0, -0.5], [1.75, 1.0, 1.5], 4, { detail: 1, gap: 0.1, thick: 0.13 }); body(b, [0, -0.62, 1.2], [1.2, 0.8, 1.1], 8, { gap: 0.1 });
    for (const [x, y, z, a, h] of [[-0.42, 0.2, 1.45, 0.7, 0.55], [0.42, 0.2, 1.45, 0.7, 0.55], [-1.2, 0.6, 0.2, 0.6, 0.6], [1.2, 0.6, 0.2, 0.6, 0.6]]) spike(b, [x, y - 0.12, z], [a, 0, -x * 0.5], 0.24, h);
  });
  r.part('head', 'body', [0, 1.4, 0.25], (b) => {
    // 頭の岩
    rock(b, golem, [0, 0.28, -0.35], [1.35, 0.85, 0.9], { seed: 2, rough: 0.14 });
    box(b, hot('#ffb02a', 1.2), 0, -0.2, 0.2, 1.9, 0.8, 0.7); // 口の中
    box(b, hot(WHITE, 1.3), 0, -0.2, 0.52, 1.7, 0.5, 0.12);
    for (let i = 0; i < 5; i++) b.add(new THREE.ConeGeometry(0.19, 0.36, 4), i % 2 ? '#4a3a44' : '#3a2c34', [-0.76 + i * 0.38, -0.08, 0.62], [Math.PI, 0.78, 0]);
    for (const s of SIDES) {
      const q = (x, y, z = 0.62) => [s * x, y, z];
      b.quad(C('#1a0c12'), q(0.1, 0.06, 0.58), q(1.22, 0.1, 0.5), q(1.3, 0.92, 0.42), q(0.12, 0.42, 0.58)); b.quad(hot(WHITE, 1.4), q(0.2, 0.16), q(0.98, 0.2, 0.58), q(1.14, 0.74, 0.52), q(0.24, 0.34)); b.quad(hot('#ff3a10', 1.3), q(0.44, 0.19, 0.64), q(0.6, 0.2, 0.64), q(0.62, 0.45, 0.62), q(0.46, 0.39, 0.62));
      rock(b, golem, [s * 0.72, 0.72, 0.52], [0.78, 0.2, 0.32], { detail: 0, seed: 3, rot: [0, 0, s * 0.45], rough: 0.1 }); rock(b, golem, [s * 1.08, -0.1, 0.38], [0.32, 0.45, 0.4], { detail: 0, seed: 7 + s, rough: 0.12 });
      spike(b, [s * 1.0, 0.7, -0.2], [0, 0, -s * 0.95], 0.27, 0.85); spike(b, [s * 0.35, 0.92, -0.3], [0, 0, -s * 0.15], 0.2, 0.3);
    }
    rock(b, golem, [0, 0.42, 0.62], [0.2, 0.3, 0.2], { detail: 0, seed: 11 });
  });
  r.part('jaw', 'head', [0, -0.35, 0.05], (b) => { rock(b, golem, [0, -0.22, 0.3], [1.1, 0.3, 0.58], { seed: 6, rough: 0.12 }); for (let i = 0; i < 4; i++) b.add(new THREE.ConeGeometry(0.17, 0.34, 4), i % 2 ? '#3a2c34' : '#4a3a44', [-0.6 + i * 0.4, 0.06, 0.6], [0, 0.78, 0]); });
  for (const [n, s] of [['L', -1], ['R', 1]]) {
    r.part(n + 'u', 'body', [s * 1.6, 0.55, -0.75], (b) => { body(b, [0, 0, 0], [0.72, 0.68, 0.74], 3 + s); spike(b, [s * 0.25, 0.55, 0], [0, 0, -s * 0.5], 0.24, 0.65); });
    r.part(n + 'f', null, [s * 2.15, 0.5, -2], (b) => { body(b, [0, 0.02, 0], [0.54, 0.46, 0.62], 6 + s); for (let i = 0; i < 3; i++) rock(b, golem, [(i - 1) * 0.36, -0.2, -0.62], [0.2, 0.24, 0.36], { detail: 0, seed: i, rough: 0.1 }); });
    r.part(n + 'e', null, [s * 2.2, 1.2, -1.4], (b) => body(b, [0, 0, 0], [0.5, 0.56, 0.5], 12 + s));
    r.part(n + 'k', null, [s * 1.75, 0.5, 2.2], (b) => { body(b, [0, 0.1, -0.2], [0.55, 0.55, 0.65], 15 + s); rock(b, golem, [0, -0.25, 0.65], [0.42, 0.24, 0.5], { seed: 17 + s }); for (const q of [-1, 0, 1]) spike(b, [q * 0.25, -0.3, 1.02], [1.4, 0, 0], 0.12, 0.24); });
    r.tube([[n + 'u', [0, 0, 0], 0.34], [n + 'e', [0, 0, 0], 0.32], [n + 'f', [0, 0, 0], 0.3]], 6, () => hot(HOT, 1.2));
  }
  for (let i = 0; i < FUME; i++) puff(r, 'p' + i, i);
}, (o, t, { slide = 0 }) => {
  const w = t * 4.6, b = o.body;
  b.position.set(-slide * 0.1, 1.08 + 0.1 * Math.abs(wave(w)), 0.6); b.rotation.set(0.04 * wave(w * 2), 0.07 * wave(w), 0.06 * wave(w) - slide * 0.24);
  o.head.rotation.set(0.12 + 0.05 * wave(w * 2 + 1), 0.14 * wave(t * 1.7), 0.09 * wave(w - 0.8) - slide * 0.16); o.jaw.rotation.x = 0.16 + 0.16 * wave(t * 5.3); o.jaw.position.x = 0.02 * wave(t * 31);
  SIDES.forEach((s) => {
    const n = s < 0 ? 'L' : 'R', a = w + (s < 0 ? 0 : Math.PI), up = Math.max(0, Math.cos(a)), f = o[n + 'f'], e = o[n + 'e'], u = o[n + 'u'], k = o[n + 'k'];
    f.position.set(s * 2.08, 0.5 + 0.75 * up, -2.0 - 0.75 * wave(a)); f.rotation.x = 0.35 * up;
    e.position.set(s * 2.13, 1.18 + 0.35 * up, -1.05 - 0.42 * wave(a)); u.rotation.x = 0.25 * wave(a);
    k.position.set(s * 1.75, 0.5 + 0.3 * Math.max(0, -Math.cos(a)), 2.15 + 0.35 * wave(a));
  });
  for (let i = 0; i < FUME; i++) { const p = (t * 0.6 + i / FUME) % 1, s = i % 2 ? 1 : -1, q = o['p' + i]; q.position.set(s * (1.85 + 0.45 * p) + 0.12 * wave(i * 4 + p * 4), 1.95 + 1.35 * p, -0.3 + 1.2 * p); q.scale.setScalar(0.06 + 0.36 * wave(p ** 1.5 * Math.PI)); q.rotation.set(p * 2, i, 0); }
});

export const props = { slow, truck, oncoming, barrier, monster };
