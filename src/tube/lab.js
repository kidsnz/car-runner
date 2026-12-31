import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { builder, paintMaterial } from '../builder.js';

// 「やってみた・実験」の動画の障害物。前半は、部品を骨につないで1つの mesh で動かす道具（game.js・dance.js も使う）

export const SIDES = [-1, 1];
const C = (c) => new THREE.Color(c), TAU = Math.PI * 2;
export const clamp = (k) => Math.min(1, Math.max(0, k));
export const ease = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };
/** 明るく（k>0）・暗く（k<0）した色 */
export const tone = (c, k) => C(c).lerp(C(k > 0 ? '#ffffff' : '#160a2c'), Math.abs(k));
/** 自分で光って見える色 */
export const hot = (c, k = 1.8) => C(c).multiplyScalar(k);
/** 番号→いつも同じ 0〜1 */
export const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

const ONE = new THREE.Matrix4(), paint = paintMaterial(0.42), glass = paintMaterial(0.5, { transparent: true, opacity: 0.72, depthWrite: false, side: THREE.FrontSide, roughness: 0.15 });
const ringPoint = ([at, r1, r2 = r1], n, k, axis) => { const a = (k / n) * TAU, u = Math.cos(a) * r1, v = Math.sin(a) * r2; return axis === 'y' ? [at[0] + u, at[1], at[2] + v] : axis === 'z' ? [at[0] + u, at[1] + v, at[2]] : [at[0], at[1] + u, at[2] + v]; };
const colorOf = (col, i, k) => C(typeof col === 'function' ? col(i, k) : col);

function counted() { // 何も足さなかった builder は null を返す
  const b = builder(); let n = 0;
  return { ...b, tri(...a) { n++; b.tri(...a); }, add(...a) { n++; b.add(...a); }, done: () => (n ? b.done() : null) };
}
/** 部品と骨の集まりから、何度でも作れる factory を作る。
 *  build(r)：r.part(名前, 親, 位置, (b, g) => …)（b = ふつうの面、g = 透ける面）、r.tube(…) は骨をまたぐ管。形は最初の1回だけ作る */
export function model(build, move) {
  let made = null;
  const make = () => {
    const parts = [], index = {}, solid = [], clear = [];
    const bind = (geo, at) => { const n = geo.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = at(i); sw[i * 4] = 1; } geo.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); geo.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); return geo; };
    build({
      part(name, parent, at, draw) {
        const id = index[name] = parts.length; parts.push({ name, parent, at });
        const b = counted(), g = counted(); draw?.(b, g);
        const s = b.done(), c = g.done(); if (s) solid.push(bind(s, () => id)); if (c) clear.push(bind(c, () => id));
      },
      /** list = [[骨の名前, 位置, 半径1, 半径2], …]。となりの輪どうしを面でつなぐ */
      tube(list, n, col, axis = 'y') {
        const b = builder(), owner = [];
        for (let i = 0; i < list.length - 1; i++) for (let k = 0; k < n; k++) {
          const [A, B] = [list[i], list[i + 1]], a = index[A[0]], z = index[B[0]], p = (L, q) => ringPoint(L.slice(1), n, q, axis);
          b.quad(colorOf(col, i, k), p(A, k), p(A, k + 1), p(B, k + 1), p(B, k)); owner.push(a, a, z, a, z, z);
        }
        solid.push(bind(b.done(), (i) => owner[i]));
      },
    });
    return { parts, index, solid: mergeGeometries(solid), clear: clear.length ? mergeGeometries(clear) : null };
  };
  const ball = new THREE.Sphere(new THREE.Vector3(0, 1.6, 0), 6);
  return () => {
    made ||= make();
    const group = new THREE.Group(), bone = {};
    const bones = made.parts.map(({ name, parent, at }) => { const o = bone[name] = new THREE.Bone(); o.position.set(...at); o.home = o.position.clone(); (parent ? bone[parent] : group).add(o); return o; });
    const skeleton = new THREE.Skeleton(bones, bones.map(() => ONE));
    for (const [geo, mat] of [[made.solid, paint], [made.clear, glass]]) if (geo) {
      const m = new THREE.SkinnedMesh(geo, mat); m.bind(skeleton, ONE); m.boundingSphere = ball; m.castShadow = mat === paint; group.add(m);
    }
    const update = (t, o) => move(bone, t, o || {}); update(0);
    return { group, update };
  };
}
// 形の道具
export const box = (b, c, x, y, z, w, h, d, rot) => b.add(new THREE.BoxGeometry(1, 1, 1), c, [x, y, z], rot, [w, h, d]);
export const ball = (b, c, x, y, z, rx, ry = rx, rz = rx, detail = 1, rot) => b.add(new THREE.IcosahedronGeometry(1, detail), c, [x, y, z], rot, [rx, ry, rz]);
export const cyl = (b, c, x, y, z, top, bottom, h, n = 10, rot) => b.add(new THREE.CylinderGeometry(top, bottom, h, n), c, [x, y, z], rot);
/** 輪 [[位置], 半径1, 半径2] をつないだ形 */
export function rings(b, list, n, col, axis = 'y') { for (let i = 0; i < list.length - 1; i++) for (let k = 0; k < n; k++) b.quad(colorOf(col, i, k), ringPoint(list[i], n, k, axis), ringPoint(list[i], n, k + 1, axis), ringPoint(list[i + 1], n, k + 1, axis), ringPoint(list[i + 1], n, k, axis)); }
/** こちら（+Z）を見る目。dx, dy = 黒目の寄り */
export function eye(b, x, y, z, r, { dx = 0, dy = 0, white = '#ffffff', iris = '#1c1030', pupil = 0.5 } = {}) {
  ball(b, tone(white, white === '#ffffff' ? 0.2 : 0), x, y, z, r, r, r * 0.6);
  ball(b, iris, x + dx * r, y + dy * r, z + r * 0.45, r * pupil, r * pupil, r * 0.22);
  ball(b, '#ffffff', x + dx * r + r * 0.17, y + dy * r + r * 0.2, z + r * 0.68, r * 0.15, r * 0.15, r * 0.06, 0);
}
/** 黄色い面にかける黒いななめ縞（+Z 向き）。x0 = 左端 */
export function hazard(b, col, x0, y0, z, w, h, step = 0.7) {
  const u = (x) => x0 + Math.min(w, Math.max(0, x));
  for (let x = -h; x < w; x += step) b.quad(C(col), [u(x), y0, z], [u(x + step / 2), y0, z], [u(x + step / 2 + h), y0 + h, z], [u(x + h), y0 + h, z]);
}

// ---- 実験の動画 ----
const YELLOW = '#ffd319', ORANGE = '#ff7414';
const slow = model((r) => { // 巨大アヒル。後ろ姿なのに顔だけこちら
  r.part('sea', null, [0, 0, 0], (b) => {
    const N = 22, p = (k, s, y) => { const a = (k / N) * TAU; return [Math.cos(a) * 1.02 * s, y, Math.sin(a) * 2.0 * s]; };
    for (let k = 0; k < N; k++) { const h = (q) => (q % 2 ? 0.34 : 0.2); b.quad(C(k % 2 ? '#8fe9ff' : '#5fd2ff'), p(k, 1.1, 0.02), p(k + 1, 1.1, 0.02), p(k + 1, 0.98, h(k + 1)), p(k, 0.98, h(k))); b.quad(C('#f4fdff'), p(k, 0.98, h(k)), p(k + 1, 0.98, h(k + 1)), p(k + 1, 0.8, 0.12), p(k, 0.8, 0.12)); b.tri(C(k % 2 ? '#4cc4fb' : '#6dd8ff'), [0, 0.1, 0], p(k, 0.82, 0.13), p(k + 1, 0.82, 0.13)); }
  });
  r.part('body', null, [0, 0, 0], (b) => {
    const col = (i, k) => (k >= 7 ? '#f5a800' : i === 0 ? '#ffe566' : k % 3 === 1 ? '#ffdf45' : YELLOW);
    rings(b, [[[0, 1.3, 2.0], 0.02, 0.02], [[0, 1.0, 1.82], 0.2, 0.16], [[0, 0.72, 1.45], 0.56, 0.38], [[0, 0.5, 0.6], 0.92, 0.48], [[0, 0.48, -0.5], 0.94, 0.5], [[0, 0.5, -1.4], 0.74, 0.46], [[0, 0.54, -1.9], 0.34, 0.26], [[0, 0.56, -2.05], 0.01, 0.01]], 12, col, 'z');
    for (const s of SIDES) { ball(b, '#ffb800', s * 0.86, 0.66, 0.35, 0.14, 0.27, 0.85, 1, [0.18, s * -0.08, 0]); ball(b, '#ffdf45', s * 0.9, 0.74, 0.15, 0.13, 0.2, 0.55, 1, [0.18, s * -0.08, 0]); }
  });
  r.part('head', 'body', [0, 0.8, -0.45], (b) => {
    ball(b, (f) => (f % 7 ? YELLOW : '#ffe04a'), 0, 0.36, 0, 0.62, 0.55, 0.6, 2);
    ball(b, ORANGE, 0, 0.27, 0.66, 0.36, 0.09, 0.32); ball(b, '#e2500b', 0, 0.17, 0.6, 0.27, 0.07, 0.24); // くちばし
    for (const s of SIDES) { eye(b, s * 0.27, 0.55, 0.46, 0.19, { dx: -s * 0.12, dy: -0.1, pupil: 0.55 }); box(b, '#f5a800', s * 0.27, 0.68, 0.53, 0.42, 0.1, 0.24, [0.2, 0, s * 0.16]); ball(b, '#ff8a5c', s * 0.46, 0.33, 0.44, 0.1, 0.07, 0.05); }
    for (const [x, y, z, q] of [[0, 0.93, 0, 0.2], [-0.2, 0.88, 0.08, 0.15], [0.21, 0.87, -0.02, 0.17], [0.05, 0.9, 0.18, 0.12]]) ball(b, '#f2fbff', x, y, z, q); // お風呂の泡
  });
}, (o, t, { slide = 0 }) => {
  o.body.position.y = 0.07 * Math.sin(t * 3.4); o.body.rotation.set(0.06 * Math.sin(t * 3.4 + 1), 0, 0.12 * Math.sin(t * 2.5) - slide * 0.15);
  o.head.rotation.set(0.05 * Math.sin(t * 5), 0.22 * Math.sin(t * 1.7), -0.16 * Math.sin(t * 2.5 + 0.6));
  const k = 1 + 0.035 * Math.sin(t * 6.8); o.sea.scale.set(k, 1 + 0.35 * Math.sin(t * 6.8), k);
});

const FOAM = 8, foamAt = Array.from({ length: FOAM }, (_, i) => [hash(i) * 2 - 1, hash(i + 40), 0.8 + hash(i + 80) * 0.4]);
const truck = model((r) => { // コーラロケット。飲み口が口で、泡を噴いて進む
  const R = 0.92, Y = 1.08;
  r.part('body', null, [0, Y, 0], (b) => {
    const list = [[-4.1, 0.5], [-3.95, 0.78], [-3.6, 0.9], [-2.7, 0.88], [-2.6, R], [-2.4, R], [0.1, R], [0.3, R], [0.4, 0.87], [1.0, 0.86], [1.5, 0.74], [2.0, 0.5], [2.3, 0.38], [2.42, 0.36], [2.43, 0.5], [2.58, 0.5], [2.6, 0.4], [2.95, 0.4]].map(([z, q]) => [[0, 0, z], q]);
    list.unshift([[0, 0, -3.95], 0.01]);
    rings(b, list, 16, (i, k) => (i === 5 || i === 7 ? '#ffe14a' : i === 6 ? (k % 2 ? '#13cfc6' : '#1fdcd0') : i >= 14 ? '#fff3dc' : k === 3 || k === 2 ? '#d98a4e' : k === 6 ? '#a4572a' : k > 8 ? '#4d1c0d' : i < 3 && k % 2 ? '#5c2411' : '#7a3115'), 'z');
    b.add(new THREE.CircleGeometry(0.37, 12), '#3a1206', [0, 0, 2.93]);
    const on = (x, z) => [Math.sin(x / R) * (R + 0.03), Math.cos(x / R) * (R + 0.03), z], star = (k, q) => { const a = (k / 10) * TAU, s = k % 2 ? 0.4 : 0.9; return on(Math.sin(a) * s * q * 0.75, -1.15 - Math.cos(a) * s * q * 1.35); }, disc = (k) => { const a = (k / 14) * TAU, p = on(Math.sin(a) * 0.82, -1.15 - Math.cos(a) * 1.3); return [p[0] * 0.996, p[1] * 0.996, p[2]]; };
    for (let k = 0; k < 14; k++) b.tri(C('#ffffff'), [0, R + 0.02, -1.15], disc(k), disc(k + 1));
    for (let k = 0; k < 10; k++) { b.tri(C('#ff3f7f'), [0, R + 0.05, -1.15], star(k, 1), star(k + 1, 1)); }
    for (const s of SIDES) { // 目と、テープでとめた羽
      eye(b, s * 0.4, 0.8, 1.3, 0.4, { dx: -s * 0.18, dy: 0.05, pupil: 0.36 }); box(b, '#3a1206', s * 0.44, 1.24, 1.34, 0.5, 0.1, 0.12, [0, 0, -s * 0.38]);
      b.quad(C('#ff3b47'), [s * 0.8, -0.1, -0.2], [s * 0.8, -0.1, 1.25], [s * 1.16, -0.35, 1.75], [s * 1.16, -0.35, 0.95]); b.quad(C('#ffffff'), [s * 1.02, -0.22, 0.58], [s * 1.02, -0.22, 1.56], [s * 1.16, -0.33, 1.75], [s * 1.16, -0.33, 0.95]);
    }
  });
  r.part('ground', null, [0, 0, 0], (b) => { for (let i = 0; i < 5; i++) ball(b, i % 2 ? '#e7c08e' : '#f8e8cb', (hash(i + 7) * 2 - 1) * 0.7, 0.06, 2.7 + i * 0.2, 0.32, 0.12, 0.3, 0); });
  for (let i = 0; i < FOAM; i++) r.part('f' + i, null, [0, Y, 3], (b) => { ball(b, (f) => (f % 5 ? ['#dfa565', '#f0cf9c', '#c98a4c'][i % 3] : '#ecc48c'), 0, 0, 0, 0.52); ball(b, i % 3 === 1 ? '#c98a4c' : '#f3d9b0', (i % 2 ? 0.34 : -0.34), 0.26, 0.2, 0.36); if (i % 3 === 0) cyl(b, '#ffffff', -0.35, 0.42, 0.25, 0.2, 0.2, 0.12, 9, [0.7, 0, 0.5]); });
}, (o, t, { slide = 0 }) => {
  o.body.position.y = 1.08 + 0.035 * Math.sin(t * 31); o.body.rotation.set(0.02 * Math.sin(t * 13), 0.03 * Math.sin(t * 7), 0.12 * Math.sin(t * 5) - slide * 0.12); o.body.scale.set(1 + 0.02 * Math.sin(t * 24), 1 + 0.02 * Math.sin(t * 24 + 2), 1);
  for (let i = 0; i < FOAM; i++) { const p = (t * 1.9 + i / FOAM) % 1, [x, y, s] = foamAt[i], f = o['f' + i]; f.position.set(x * 0.6 * p, 1.08 - 0.75 * p * p + (y - 0.4) * 0.5 * p, 2.85 + p * 1.0); f.scale.setScalar(s * (0.45 + 0.6 * p) * (1 - ease((p - 0.8) / 0.2) * 0.75)); f.rotation.set(p * 3 + i, i, 0); }
});

const slimeShape = (b, g, k) => { // 透ける皮と、中のしん
  const list = [[0, 0.02, 0.9], [0, 0.0, 1.0], [0, 0.22, 1.02], [0, 0.62, 0.94], [0, 1.0, 0.76], [0, 1.26, 0.46], [0, 1.36, 0.14], [0, 1.38, 0.01]].map(([, y, q]) => [[0, y * k, 0], q * k * 0.94, q * k * 0.94]);
  rings(g, list.reverse(), 16, (i, q) => (i < 2 ? '#e4ff7a' : (i + q) % 5 === 0 ? '#c6ff45' : '#9bf01c'));
  ball(b, (f) => (f % 3 ? '#4fc414' : '#63d81c'), 0, 0.5 * k, -0.1 * k, 0.66 * k, 0.46 * k, 0.6 * k, 1);
};
const HOPS = [['a', 0, 0.62], ['c', 0.3, 0.8]]; // 名前・遅れ・高さ
const oncoming = model((r) => { // びよんびよんスライム。後ろに子どもがついてくる
  for (const [n, z, k, x] of [['a', 0.55, 1, 0], ['c', -1.35, 0.55, 0.25]]) {
    r.part(n + 'splat', null, [x, 0, z], (b) => { for (let i = 0; i < 16; i++) { const p = (q) => { const a = (q / 16) * TAU, s = (q % 2 ? 0.78 : 1.12) * k; return [Math.cos(a) * s, 0.03, Math.sin(a) * s]; }; b.tri(C('#78d615'), [0, 0.04, 0], p(i), p((i + 1) % 16)); } });
    r.part(n, null, [x, 0, z], (b, g) => {
      slimeShape(b, g, k);
      for (const s of SIDES) eye(b, s * 0.36 * k, 0.94 * k, 0.72 * k, 0.29 * k, { dx: s * (n === 'a' ? -0.2 : 0.1), dy: n === 'a' ? -0.1 : 0.15, pupil: 0.45 });
      if (n === 'a') { ball(b, '#3c0f3a', 0, 0.42, 0.93, 0.42, 0.22, 0.1); ball(b, '#ff5f93', 0.02, 0.33, 0.99, 0.25, 0.11, 0.09); for (const s of SIDES) box(b, '#ffffff', s * 0.18, 0.56, 1.0, 0.14, 0.12, 0.06); }
      ball(b, '#f2ffb8', -0.42 * k, 1.08 * k, 0.34 * k, 0.13 * k, 0.08 * k, 0.05 * k, 0, [0, -0.6, 0.6]);
    });
  }
}, (o, t, { slide = 0 }) => {
  for (const [n, lag, high] of HOPS) {
    const p = (t * 1.55 + 1 - lag) % 1, fly = clamp((p - 0.22) / 0.78), y = 4 * fly * (1 - fly), land = p < 0.22 ? Math.sin((p / 0.22) * Math.PI) : 0, jig = 0.05 * Math.sin(t * 22) * (1 - y);
    const sy = 1 - 0.42 * land + 0.2 * Math.sin(fly * TAU * 0.5) * (fly > 0 ? 1 : 0) * (1 - y * 0.6) + jig, q = 1 / Math.sqrt(Math.max(0.5, sy)), s = o[n];
    s.position.y = y * high; s.scale.set(q * 0.94, sy, q * 0.94); s.rotation.set(0.22 * (fly - 0.5) * (y > 0 ? 1 : 0), 0, 0.1 * Math.sin(t * 4.9 + lag) - slide * 0.15);
    o[n + 'splat'].scale.setScalar(0.55 + 0.45 * (1 - y));
  }
});

const BANDS = ['#ff4f8b', '#ffe14a', '#35b6ff', '#ff8a2b', '#ffffff', '#b36bff', '#ffe14a', '#ff4f8b', '#35b6ff'];
const barrier = model((r) => { // 輪ゴムで破裂寸前のスイカ。横長で、まん中がくびれる。左右が別々にふくらむ
  const HALF = [[0, 0.46], [0.12, 0.5], [0.24, 0.7], [0.44, 0.88], [0.68, 0.9], [0.92, 0.78], [1.12, 0.52], [1.24, 0.24], [1.27, 0]], SZ = 0.86, N = 18;
  const on = (s, x, a, out = 0) => { let i = 0; while (i < HALF.length - 2 && HALF[i + 1][0] < x) i++; const [x0, q0] = HALF[i], [x1, q1] = HALF[i + 1], q = q0 + (q1 - q0) * ((x - x0) / (x1 - x0)) + out; return [s * x, Math.cos(a) * q, Math.sin(a) * q * SZ]; };
  for (const [n, s] of [['L', -1], ['R', 1]]) r.part(n, null, [0, 0.88, 0], (b) => {
    rings(b, HALF.map(([x, q]) => [[s * x, 0, 0], q, q * SZ]), N, (i, k) => (k % 3 === 0 ? '#0c5a2a' : (k * 5 + i) % 3 === 0 ? '#3fb544' : '#5fdc4e'), 'x');
    const zig = s < 0 ? [[0.26, 0, 0], [0.4, 0.17, 0.06], [0.56, 0.25, -0.08], [0.74, 0.2, 0.07], [0.92, 0.12, -0.04], [1.06, 0, 0.03]] : [[0.24, 0, 0], [0.36, 0.12, -0.06], [0.5, 0.2, 0.08], [0.66, 0.26, -0.05], [0.84, 0.16, 0.08], [1.0, 0, -0.02]];
    for (const [c, k, out] of [['#f3ffd4', 1.55, 0.03], ['#ff2442', 1, 0.06]]) for (let i = 0; i < 5; i++) { const [x0, q0, d0] = zig[i], [x1, q1, d1] = zig[i + 1], m = 0.42; b.quad(C(c), on(s, x0, m + d0 - q0 * k, out), on(s, x0, m + d0 + q0 * k, out), on(s, x1, m + d1 + q1 * k, out), on(s, x1, m + d1 - q1 * k, out)); } // 裂け目から赤い実
    for (const [x, q] of [[0.48, 0.42], [0.6, 0.28], [0.72, 0.5], [0.86, 0.42]]) ball(b, '#1c1030', ...on(s, x, q, 0.07), 0.035, 0.03, 0.05, 0);
    eye(b, s * 0.47, 0.14, 0.76, 0.29, { dx: -s * 0.2, dy: -0.05, pupil: 0.32 }); box(b, '#073c1b', s * 0.62, 0.47, 0.74, 0.44, 0.1, 0.12, [-0.3, 0, -s * 0.4]); ball(b, '#ff7d6b', s * 0.86, -0.08, 0.66, 0.15, 0.1, 0.06, 1, [0, s * 0.4, 0]);
  });
  r.part('bands', null, [0, 0.88, 0], (b) => BANDS.forEach((c, i) => { const q = 0.5 + Math.abs(i - 4) * 0.045 + (i % 2) * 0.03; b.add(new THREE.TorusGeometry(1, 0.085, 3, 16).rotateY(Math.PI / 2), c, [(i - 4) * 0.052, 0, 0], [0, (hash(i) - 0.5) * 0.12, (hash(i + 9) - 0.5) * 0.12], [0.62, q, q * SZ]); }));
  r.part('teeth', null, [0, 0.56, 0.72], (b) => { box(b, '#1c1030', 0, 0, 0, 0.74, 0.3, 0.12); for (let i = 0; i < 8; i++) box(b, '#ffffff', -0.255 + (i % 4) * 0.17, i < 4 ? 0.062 : -0.062, 0.05, 0.145, 0.105, 0.07); }); // 歯をくいしばる
  for (let i = 0; i < 4; i++) r.part('d' + i, null, [0, 1.4, 0], (b) => ball(b, i % 2 ? '#ff2442' : '#9fe8ff', 0, 0, 0, 0.1, 0.14, 0.08, 0));
}, (o, t) => {
  const beat = (t * 1.7) % 1, puff = Math.exp(-beat * 5) * Math.sin(beat * 26) * 0.6 + 0.5 * Math.sin(t * 40) * ease((beat - 0.55) / 0.45), tight = 1 - 0.03 * puff;
  o.L.scale.set(1 + 0.02 * puff, 1 + 0.06 * puff, 1 + 0.06 * puff); o.R.scale.set(1 + 0.02 * puff, 1 - 0.05 * puff, 1 - 0.05 * puff); o.L.rotation.z = 0.035 * Math.sin(t * 19); o.R.rotation.z = -o.L.rotation.z; o.bands.scale.set(1, tight, tight); o.teeth.position.x = 0.02 * Math.sin(t * 37);
  for (let i = 0; i < 4; i++) { const p = (t * 1.3 + i * 0.27) % 1, s = i < 2 ? -1 : 1, d = o['d' + i]; d.position.set(s * (0.6 + 0.6 * p), 1.6 + 0.8 * p - 1.5 * p * p, 0.45); d.scale.setScalar(1.2 * Math.sin(p * Math.PI)); d.rotation.z = s * -0.7; }
});

const monster = model((r) => { // 油圧プレスの怪物。口がプレス
  const Y = '#ffc414', K = '#1d1930', STEEL = '#aab4d0', DARK = '#3a3a5c';
  r.part('base', null, [0, 0, 0], (b) => {
    for (const s of SIDES) { box(b, K, s * 2.25, 0.4, 0, 0.85, 0.8, 6.8); for (let i = 0; i < 9; i++) box(b, '#4c4a70', s * 2.25, 0.42, -3.1 + i * 0.78, 0.92, 0.84, 0.3); for (let i = 0; i < 4; i++) cyl(b, Y, s * 2.7, 0.4, -2.5 + i * 1.65, 0.28, 0.28, 0.08, 8, [0, 0, Math.PI / 2]); }
    box(b, Y, 0, 0.5, 1.45, 3.7, 0.7, 3.3); hazard(b, K, -1.85, 0.16, 3.12, 3.7, 0.55, 0.62); box(b, STEEL, 0, 0.92, 1.7, 3.5, 0.16, 2.3);
    for (let i = 0; i < 7; i++) cyl(b, '#ffffff', -1.5 + i * 0.5, 1.12, 2.85, 0.02, 0.22, 0.44, 4, [0, 0.78, 0]); // 下の歯
    for (const s of SIDES) { box(b, Y, s * 2.2, 2.0, 1.3, 0.8, 2.9, 1.5); hazard(b, K, s * 2.2 - 0.4, 0.6, 2.06, 0.8, 2.2, 0.8); cyl(b, STEEL, s * 1.68, 1.9, 1.9, 0.11, 0.11, 2.2, 8); }
    // うしろの油圧タンク
    box(b, DARK, 0, 1.35, -1.9, 4.2, 1.9, 2.8); box(b, '#ff5a3c', 0, 2.38, -1.9, 3.4, 0.2, 2.2); for (const s of SIDES) { cyl(b, '#ff5a3c', s * 1.15, 1.6, -3.0, 0.72, 0.72, 2.1, 10); cyl(b, Y, s * 1.15, 2.7, -3.0, 0.2, 0.2, 0.24, 8); }
    for (const s of SIDES) for (let i = 0; i < 5; i++) { const a = (i / 4) * Math.PI; cyl(b, i % 2 ? K : '#4c4a70', s * 0.8, 2.6 + Math.sin(a) * 0.6, -0.2 - Math.cos(a) * 0.9, 0.17, 0.17, 0.62, 7, [Math.PI / 2 + Math.PI / 2 - a + Math.PI / 2, 0, 0]); }
  });
  r.part('head', null, [0, 3.0, 1.35], (b) => {
    box(b, Y, 0, 0.05, 0, 5.3, 1.05, 1.9); box(b, tone(Y, 0.35), 0, 0.6, 0, 5.0, 0.1, 1.7); hazard(b, K, -2.65, -0.47, 0.97, 5.3, 0.2, 0.5);
    for (const s of SIDES) {
      box(b, K, s * 1.12, 0.1, 0.93, 1.5, 0.72, 0.12);
      const q = (x, y, z = 1.02) => [s * x, y, z]; b.quad(hot('#fff27a', 1.3), q(0.45, -0.08), q(1.7, -0.12), q(1.78, 0.42), q(0.5, 0.12)); // つり目
      ball(b, hot('#ff2a1f', 1.4), s * 1.02, 0.07, 1.03, 0.2, 0.2, 0.06); ball(b, K, s * 1.0, 0.06, 1.08, 0.08, 0.13, 0.05);
      box(b, K, s * 1.12, 0.42, 1.03, 1.65, 0.24, 0.34, [0, 0, s * 0.24]);
      cyl(b, STEEL, s * 2.35, 0.62, 0.2, 0.2, 0.26, 0.2, 6);
    }
  });
  r.part('lamp', 'head', [0, 0.68, 0.1], (b) => { cyl(b, K, 0, 0, 0, 0.34, 0.38, 0.16, 10); ball(b, (f) => hot(f % 4 < 2 ? '#ff2430' : '#ff6a5a', 1.15), 0, 0.14, 0, 0.28, 0.3, 0.28); });
  r.part('ram', null, [0, 2.1, 1.6], (b) => {
    cyl(b, '#dfe6f7', 0, 0.72, 0, 0.42, 0.42, 0.9, 12); cyl(b, STEEL, 0, 0.32, 0, 0.75, 0.75, 0.2, 12);
    box(b, Y, 0, 0.06, 0.1, 3.3, 0.4, 2.3); hazard(b, K, -1.65, -0.14, 1.27, 3.3, 0.4, 0.62);
    for (let i = 0; i < 6; i++) cyl(b, '#ffffff', -1.25 + i * 0.5, -0.34, 1.12, 0.22, 0.02, 0.44, 4, [0, 0.78, 0]);
  });
  r.part('jelly', null, [0, 1.0, 1.75], (b, g) => { // つぶされるゼリー
    rings(g, [[[0, 1.15, 0], 0.01], [[0, 1.12, 0], 0.62], [[0, 1.0, 0], 0.78], [[0, 0.1, 0], 0.98], [[0, 0, 0], 0.9]], 14, (i, k) => (i < 2 ? '#ff9ccf' : k % 2 ? '#ff4fa3' : '#ff69b4')); rings(b, [[[0, 0.9, -0.1], 0.01], [[0, 0.86, -0.1], 0.5], [[0, 0.06, -0.1], 0.7]], 10, '#e0207f');
    for (const s of SIDES) eye(b, s * 0.28, 0.72, 0.84, 0.2, { dy: 0.3, pupil: 0.42 }); ball(b, '#5a0a3a', 0, 0.36, 0.95, 0.16, 0.2, 0.06);
  });
  for (let i = 0; i < 6; i++) r.part('j' + i, null, [0, 1, 2], (b) => ball(b, i % 2 ? '#ff69b4' : '#ff9ccf', 0, 0, 0, 0.16, 0.16, 0.16, 0));
}, (o, t, { slide = 0 }) => {
  const p = (t * 0.75) % 1, down = p < 0.14 ? (p / 0.14) ** 3 : p < 0.4 ? 1 : 1 - ease((p - 0.4) / 0.42), hit = p > 0.14 ? Math.exp(-(p - 0.14) * 22) * Math.sin((p - 0.14) * 130) : 0;
  const y = 2.42 - 0.72 * down; o.ram.position.y = y;
  const room = Math.min(1, (y - 0.14 - 1.0) / 1.15), sy = down > 0.9 ? Math.min(room, 0.5) : room + 0.06 * Math.sin(t * 18) * (1 - down); o.jelly.scale.set(1 / Math.sqrt(sy), sy, 1 / Math.sqrt(sy)); o.jelly.position.y = 1.0;
  o.head.position.y = 3.0 + 0.09 * hit; o.head.rotation.z = 0.03 * Math.sin(t * 2.2) - slide * 0.05; o.base.position.y = 0.03 * hit; o.lamp.rotation.y = t * 7;
  for (let i = 0; i < 6; i++) { const q = clamp((p - 0.13) / 0.36), a = (i / 5) * Math.PI, j = o['j' + i]; j.position.set(Math.cos(a) * (0.9 + 1.2 * q), 1.2 + 2.6 * q - 3.6 * q * q, 2.3 + Math.sin(a) * 0.9 * q); j.scale.setScalar(q > 0 && q < 1 ? 1.3 - q * 0.6 : 0.001); }
});

export const props = { slow, truck, oncoming, barrier, monster };
