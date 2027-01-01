import * as THREE from 'three';
import { SIDES, ball, box, clamp, cyl, hash, model, rings, tone } from '../tube/lab.js';

// 「学校の廊下」の、道に出るふだんの障害物。色で見分ける：掃除用具入れ＝青、給食のワゴン＝銀と白い湯気、人体模型＝赤と肌色、机の山＝木の色と赤い三角コーンと黄色い札

const TAU = Math.PI * 2, C = (c) => new THREE.Color(c), V = (p) => new THREE.Vector3(...p), sin = Math.sin, UP = new THREE.Vector3(0, 1, 0);
/** 点 p から q への棒 */
function bar(b, c, p, q, r0, r1 = r0, n = 5) {
  const a = V(p), d = V(q).sub(a), l = d.length(), e = new THREE.Euler().setFromQuaternion(new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
  b.add(new THREE.CylinderGeometry(r1, r0, l, n), c, a.addScaledVector(d, l / 2).toArray(), [e.x, e.y, e.z]);
}
/** 角を落とした箱に近い塊。左右のまん中（x=0）に必ず辺が通る。col = 色か、(x, y, z) → 色（-1〜1） */
function pod(b, col, at, size, { p = 3.4, w = 8, h = 6, rot } = {}) {
  const g = new THREE.SphereGeometry(1, w, h).toNonIndexed(), q = g.attributes.position, c = [];
  for (let i = 0; i < q.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(q, i), k = (Math.abs(v.x) ** p + Math.abs(v.y) ** p + Math.abs(v.z) ** p) ** (-1 / p); q.setXYZ(i, v.x * k, v.y * k, v.z * k); }
  for (let i = 0; i < q.count; i += 3) { const m = [0, 0, 0]; for (let j = 0; j < 3; j++) { m[0] += q.getX(i + j) / 3; m[1] += q.getY(i + j) / 3; m[2] += q.getZ(i + j) / 3; } c.push(typeof col === 'function' ? col(...m) : col); }
  b.add(g, (f) => c[f], at, rot, size);
}

// ---- こそこそ歩く掃除用具入れ ----
const BLUE = '#3f8fe0', TILT = 0.36, LEG = [['l0', -0.74, 0.62, 0], ['l1', 0.74, 0.62, 0.5], ['l2', -0.68, -0.62, 0.5], ['l3', 0.68, -0.62, 0]];
const slow = model((r) => {
  r.part('body', null, [0, 0.8, 0], (b) => {
    const w = 0.63, h = 0.17, l = 1.14, c = (x, y, z) => [x * w, y * h, z * l];
    for (const s of SIDES) { b.quad(C('#2f74c4'), c(s, -1, -1), c(s, -1, 1), c(s, 1, 1), c(s, 1, -1)); b.quad(C(s > 0 ? '#4f9dec' : '#2f74c4'), c(-1, -1, s), c(1, -1, s), c(1, 1, s), c(-1, 1, s)); box(b, '#9ed0ff', s * w, h, 0, 0.1, 0.1, l * 2 + 0.1); box(b, '#9ed0ff', 0, h, s * l, w * 2, 0.1, 0.1); }
    b.quad(C('#2f74c4'), c(-1, -1, -1), c(1, -1, -1), c(1, -1, 1), c(-1, -1, 1)); b.quad(C('#1b1838'), [-w, 0.13, -l], [w, 0.13, -l], [w, 0.13, l], [-w, 0.13, l]);
    // 戸のすき間の上から飛び出したほうき（左）とモップ（右）
    bar(b, '#ffd23a', [0.0, 0.1, -0.5], [-0.38, 0.25, -1.08], 0.04, 0.04, 4); box(b, '#c9681c', -0.4, 0.26, -1.12, 0.36, 0.12, 0.13, [0, 0.62, 0]);
    for (let i = 0; i < 6; i++) { const k = i - 2.5; bar(b, i % 2 ? '#ffb81a' : '#ffe06a', [-0.42 + k * 0.05, 0.27, -1.14 - k * 0.035], [-0.6 + k * 0.105, 0.3 + 0.03 * (i % 2), -1.42 - k * 0.07], 0.05, 0.075, 4); }
    bar(b, '#ff4636', [0.02, 0.1, -0.5], [0.5, 0.27, -1.24], 0.04, 0.04, 4);
  });
  for (const [n, s] of [['dl', -1], ['dr', 1]]) r.part(n, 'body', [s * 0.62, 0.21, 1.08], (b) => { // 戸。下のかどを中心に、上がすこし開く
    const q = (x) => -s * x; box(b, BLUE, q(0.305), 0, -1.08, 0.6, 0.06, 2.16); box(b, '#62adfa', q(0.305), 0.035, -0.6, 0.42, 0.03, 0.84);
    for (let i = 0; i < 4; i++) box(b, '#1c4f96', q(0.285), 0.04, -2.0 + i * 0.16, 0.4, 0.03, 0.08);
    box(b, '#ffffff', q(0.52), 0.06, -0.92, 0.07, 0.08, 0.26); if (s > 0) { box(b, '#ffffff', q(0.305), 0.055, -0.5, 0.34, 0.02, 0.44); box(b, '#ff5a2a', q(0.305), 0.07, -0.58, 0.06, 0.02, 0.26); box(b, '#ffb52a', q(0.305), 0.07, -0.4, 0.2, 0.02, 0.12); } // 札（ほうきの絵）
    for (let i = 0; i < 3; i++) ball(b, i === 1 ? '#ffd23a' : '#ffc21f', q(0.6), 0.04, -1.45 + i * 0.115, 0.1, 0.075, 0.065, 0); // 戸をつかむ軍手
  });
  r.part('eyes', 'body', [0, 0.2, -0.6], (b) => { pod(b, '#1b1838', [0, 0.0, -0.08], [0.39, 0.27, 0.14], { h: 4 }); for (const s of SIDES) ball(b, '#ffffff', s * 0.185, 0.07, 0.06, 0.18, 0.2, 0.12); });
  r.part('iris', 'eyes', [0, 0.05, 0.16], (b) => { for (const s of SIDES) { ball(b, '#140f28', s * 0.185, 0, 0, 0.09, 0.105, 0.05); ball(b, '#ffffff', s * 0.185 + 0.03, 0.045, 0.045, 0.03, 0.03, 0.015, 0); } });
  r.part('pail', 'body', [-0.36, 0.08, 1.24], (b) => { cyl(b, '#f03a2e', 0, -0.2, 0.13, 0.18, 0.13, 0.25, 8); cyl(b, '#ff8a70', 0, -0.07, 0.13, 0.2, 0.2, 0.05, 8); for (const s of SIDES) bar(b, '#ffffff', [s * 0.18, -0.06, 0.13], [0, 0.07, 0.03], 0.018, 0.018, 3); });
  r.part('mop', 'body', [0.5, 0.29, -1.26], (b) => { box(b, '#ff4636', 0, 0.02, 0, 0.32, 0.1, 0.13); for (let i = 0; i < 7; i++) bar(b, i % 2 ? '#ffffff' : '#dce7f6', [(i - 3) * 0.045, 0.02, 0.02], [0.1 + (i - 3) * 0.1, -0.22 - 0.07 * (i % 3), 0.2 + 0.05 * (i % 2)], 0.045, 0.065, 4); });
  for (const [n, x, z] of LEG) r.part(n, null, [x, 0.62, z], (b) => { for (let i = 0; i < 4; i++) cyl(b, i % 2 ? '#ffffff' : '#f03a2e', 0, -0.06 - i * 0.11, 0, 0.1, 0.1, 0.11, 6); pod(b, '#ffffff', [0, -0.46, -0.06], [0.16, 0.12, 0.29], { h: 4 }); pod(b, '#f03a2e', [0, -0.47, -0.27], [0.165, 0.11, 0.12], { h: 4 }); });
}, (o, t) => {
  const w = t * 5, peek = 0.5 + 0.5 * sin(t * 1.9), look = clamp(0.5 + 1.6 * sin(t * 1.3)) * 2 - 1;
  o.body.position.y = 0.68 + 0.045 * Math.abs(sin(w)); o.body.rotation.set(TILT + 0.03 * sin(w * 2), 0.05 * sin(w), 0.06 * sin(w));
  for (const [d, s] of [[o.dl, -1], [o.dr, 1]]) { const k = 0.1 + 0.035 * peek; d.rotation.set(0.01 + 0.04 * peek, -s * k, 0); }
  o.eyes.position.y = 0.2 + 0.05 * peek; o.eyes.rotation.set(-TILT - 0.2, 0.2 * look, 0); o.eyes.scale.y = Math.abs(sin(t * 1.1)) < 0.04 ? 0.15 : 1; o.iris.position.x = 0.07 * look;
  o.pail.rotation.set(-TILT + 0.12 * sin(w * 2 + 1), 0, 0.3 * sin(w + 0.6)); o.mop.rotation.set(-TILT, 0, 0.22 * sin(w - 0.8));
  for (const [n, , z, lag] of LEG) { const a = w + lag * TAU, up = Math.max(0, Math.cos(a)); o[n].rotation.x = 0.5 * sin(a); o[n].position.y = 0.64 + 0.13 * up; o[n].position.z = z + 0.04 * sin(a); }
});

// ---- 給食のワゴン3台の列車 ----
const CARS = [['w0', 2.74], ['w1', 0], ['w2', -2.74]], BUN = ['#f0a040', '#e58a2c', '#f7b85a'], STEAM = 5;
const bun = (b, i, at, s = 0.25) => pod(b, (x, y) => (y > 0.45 ? tone(BUN[i % 3], 0.25) : y < -0.4 ? '#b9641c' : BUN[i % 3]), at, [s * 1.12, s * 0.72, s], { p: 2.4, w: 6, h: 4, rot: [0, i, 0.12 * (i % 3 - 1)] });
const truck = model((r) => {
  for (const [n, z] of CARS) {
    r.part(n, null, [0, 0, z], (b) => {
      for (const y of [0.42, 0.98]) { box(b, y > 0.9 ? '#e6eef8' : '#a9b8cc', 0, y, 0, 1.78, 0.07, 2.36); for (const s of SIDES) { box(b, '#ff5a2a', s * 0.88, y + 0.05, 0, 0.07, 0.15, 2.44); } box(b, '#ff5a2a', 0, y + 0.05, 1.19, 1.82, 0.15, 0.07); }
      for (const s of SIDES) for (const q of SIDES) box(b, '#c3cfdf', s * 0.84, 0.63, q * 1.1, 0.08, 0.78, 0.08);
      if (n !== 'w2') box(b, '#3a3550', 0, 0.42, -1.37, 0.16, 0.1, 0.44);
    });
    for (const q of SIDES) r.part(n + q, n, [0, 0.15, q * 1.0], (b) => { for (const s of SIDES) { cyl(b, '#33304a', s * 0.78, 0, 0, 0.15, 0.15, 0.11, 6, [0, 0, Math.PI / 2]); } });
  }
  // いちばん後ろ：牛乳びんの箱と食器かご
  r.part('milk', 'w0', [-0.42, 1.02, 0.3], (b) => {
    for (const s of SIDES) { box(b, '#ffc81e', 0, 0.15, s * 0.68, 0.94, 0.3, 0.05); box(b, '#ffb300', s * 0.46, 0.15, 0, 0.05, 0.3, 1.36); box(b, '#ff7a1a', 0, 0.15, s * 0.7, 0.4, 0.1, 0.05); }
  });
  for (let k = 0; k < 3; k++) r.part('b' + k, 'milk', [0, 0.02, 0.44 - k * 0.44], (b) => { for (let i = 0; i < 3; i++) { const x = (i - 1) * 0.29; rings(b, [[[x, 0, 0], 0.12], [[x, 0.32, 0], 0.125], [[x, 0.47, 0], 0.085], [[x, 0.55, 0], 0.095], [[x, 0.58, 0], 0.001]], 5, (j) => (j > 1 ? ['#3f7fff', '#ff4a5e', '#3f7fff'][(i + k) % 3] : j ? '#e6eefc' : '#ffffff')); } });
  r.part('dish', 'w0', [0.47, 1.02, 0.3], (b) => {
    for (const s of SIDES) { box(b, '#8d9db5', 0, 0.36, s * 0.62, 0.76, 0.05, 0.05); box(b, '#8d9db5', s * 0.37, 0.36, 0, 0.05, 0.05, 1.24); }
    for (let i = 0; i < 4; i++) box(b, '#8d9db5', -0.36 + i * 0.24, 0.18, 0.62, 0.035, 0.34, 0.035);
    for (const [j, z] of [0.32, -0.3].entries()) for (let i = 0; i < 4; i++) { const y = 0.05 + i * 0.1; rings(b, [[[0, y, z], 0.15], [[0, y + 0.13, z], 0.28 - 0.004 * i]], 7, (_, k) => (i % 2 ? '#ffffff' : ['#ffb7c8', '#a9dcff'][j])); if (i === 3) b.add(new THREE.CircleGeometry(0.24, 7).rotateX(-Math.PI / 2), '#f4f7ff', [0, y + 0.08, z]); }
  });
  r.part('tray', 'w0', [0, 0.46, 0.2], (b) => { for (let i = 0; i < 3; i++) box(b, i % 2 ? '#ffe9c0' : '#ff8a2e', 0.03 * (i % 2), 0.06 + i * 0.12, 0, 1.4, 0.08, 1.6); });
  // まん中：ずんどう
  r.part('pot', 'w1', [-0.16, 1.02, 0.1], (b) => {
    rings(b, [[[0, 0, 0], 0.72], [[0, 0.34, 0], 0.76], [[0, 0.42, 0], 0.76], [[0, 0.72, 0], 0.76], [[0, 0.76, 0], 0.83], [[0, 0.8, 0], 0.83], [[0, 0.78, 0], 0.7]], 11, (i, k) => (i === 1 ? '#ff5a2a' : i > 3 ? '#ffffff' : ['#93a6c2', '#c7d4e6', '#e9f1fb', '#aebdd3'][k % 4]));
    b.add(new THREE.CircleGeometry(0.72, 12).rotateX(-Math.PI / 2), '#ff9a1c', [0, 0.74, 0]);
    for (const s of SIDES) { box(b, '#5a6480', s * 0.82, 0.52, 0, 0.14, 0.08, 0.36); }
    for (const [x, z, c] of [[-0.3, 0.42, '#ff5a1a'], [0.1, 0.55, '#ffe08a'], [0.42, 0.3, '#ff5a1a'], [0.3, 0.52, '#fff0c0']]) box(b, c, x, 0.77, z, 0.17, 0.1, 0.17, [0.3, x * 5, 0.2]);
  });
  r.part('lid', 'w1', [-0.16, 1.78, 0], (b) => { rings(b, [[[0, 0, 0], 0.8], [[0, 0.05, 0], 0.8], [[0, 0.16, 0], 0.42], [[0, 0.19, 0], 0.01]], 10, (i, k) => (i === 0 ? '#ffffff' : k % 2 ? '#dbe6f4' : '#b5c5db')); cyl(b, '#ff5a2a', 0, 0.24, 0, 0.13, 0.1, 0.12, 6); });
  // 先頭：パンの山
  r.part('bread', 'w2', [0, 1.02, 0], (b) => {
    for (const s of SIDES) { box(b, '#ffffff', 0, 0.09, s * 1.0, 1.66, 0.2, 0.05); box(b, '#dfe8f5', s * 0.82, 0.09, 0, 0.05, 0.2, 2.0); }
    let i = 0; for (const [y, xs, zs] of [[0.19, [-0.5, 0, 0.5], [0.62, 0.02]], [0.19, [-0.3, 0.3], [-0.56]], [0.54, [-0.28, 0.28], [0.42]], [0.54, [0], [-0.1]]]) for (const x of xs) for (const z of zs) bun(b, i++, [x + (y > 0.3 ? 0.2 : 0), y, z], 0.34);
  });
  r.part('hop', 'w2', [0.26, 1.84, 0.24], (b) => bun(b, 0, [0, 0, 0], 0.34));
  for (let i = 0; i < STEAM; i++) r.part('s' + i, null, [0, 2, 0], (_, g) => { pod(g, '#e6f0ff', [0, 0, 0], [0.8, 0.75, 0.8], { p: 2.2, w: 6, h: 4 }); ball(g, '#d3e2f8', 0.6, 0.35, 0.1, 0.55, 0.5, 0.5, 0); });
}, (o, t) => {
  CARS.forEach(([n], i) => { const q = t * 13 + i * 1.7, c = o[n]; c.position.y = 0.04 * Math.abs(sin(q)); c.position.x = 0.035 * sin(t * 4.6 - i * 1.1); c.rotation.set(0.015 * sin(q * 1.3), 0.045 * sin(t * 3.7 - i * 1.2), 0.028 * sin(t * 8.1 - i)); for (const s of SIDES) o[n + s].rotation.x = -t * 16; });
  o.milk.position.y = 1.02 + 0.03 * Math.abs(sin(t * 17)); o.dish.position.y = 1.02 + 0.03 * Math.abs(sin(t * 15 + 1)); o.dish.rotation.z = 0.03 * sin(t * 19);
  for (let k = 0; k < 3; k++) { o['b' + k].position.y = 0.02 + 0.09 * Math.abs(sin(t * 12 + k * 1.1)); o['b' + k].rotation.z = 0.07 * sin(t * 14 + k * 2); }
  const pop = Math.abs(sin(t * 7)); o.pot.scale.set(0.86, 0.92, 0.86); o.lid.scale.setScalar(0.86); o.lid.position.y = 1.77 + 0.12 * pop; o.lid.rotation.set(-0.3 - 0.12 * pop, 0, 0.12 * sin(t * 11));
  const hop = Math.abs(sin(t * 5.2)); o.hop.position.y = 1.84 + 0.13 * hop; o.hop.rotation.z = 0.35 * sin(t * 5.2);
  for (let i = 0; i < STEAM; i++) { const p = (t * 0.75 + i / STEAM) % 1, s = o['s' + i]; s.position.set(-0.32 - 0.4 * p + 0.16 * sin(i * 2.4 + p * 3), 1.9 + 1.5 * p, 0.2 + 1.5 * p); s.scale.setScalar(0.12 + 0.46 * sin(p ** 0.8 * Math.PI)); s.rotation.set(0, i + p, 0); }
});

// ---- 全力で走ってくる人体模型 ----
const SKIN = '#ffb184', SHADE = '#e0885a', MEAT = '#ee2f3c', MEAT2 = '#c81a30', HAIR = '#2c2a33', DUST = 6, DROP = 6;
const half = (x) => (x < 0 ? SKIN : MEAT);
const oncoming = model((r) => {
  for (let i = 0; i < DROP; i++) r.part('w' + i, null, [0, 2, 0], (b) => b.add(new THREE.OctahedronGeometry(1, 0), '#4cc6ff', [0, 0, 0], [0.5, 0, 0], [0.055, 0.075, 0.14])); // 飛び散る汗
  r.part('hip', null, [0, 0.82, 0], (b) => {
    pod(b, (x, y) => (y < -0.55 ? (x < 0 ? SHADE : MEAT2) : half(x)), [0, 0.3, 0], [0.42, 0.42, 0.27]);
    box(b, '#fff1d6', 0, 0.31, 0.255, 0.64, 0.64, 0.06); box(b, '#8a1230', 0, 0.31, 0.27, 0.55, 0.55, 0.06); // 胸のふたが取れた所
    const B = (c, x, y, w, h, d = 0.12, rz = 0) => box(b, c, x, 0.31 + y, 0.29 + d / 2, w, h, d, [0, 0, rz]); // 内臓は積み木
    B('#ff9cc4', -0.165, 0.14, 0.18, 0.23); B('#ff9cc4', 0.165, 0.14, 0.18, 0.23); B('#9a5ae0', -0.13, -0.045, 0.25, 0.1); B('#ffd02e', 0.14, -0.045, 0.21, 0.1, 0.15);
    B('#36b8f0', -0.18, -0.19, 0.12, 0.14); B('#ff8a3a', 0.07, -0.15, 0.32, 0.06, 0.1); B('#ffc07a', 0.07, -0.225, 0.32, 0.06, 0.13);
    for (let i = 0; i < 2; i++) box(b, '#ffd9cf', 0.4, 0.42 - i * 0.2, 0.06, 0.06, 0.06, 0.34, [0.3, 0, 0]);
  });
  r.part('heart', 'hip', [0.02, 0.45, 0.4], (b) => { box(b, '#ff1f3a', 0, 0, 0, 0.17, 0.17, 0.13, [0, 0, Math.PI / 4]); for (const s of SIDES) ball(b, '#ff1f3a', s * 0.06, 0.06, 0, 0.09, 0.09, 0.075); });
  r.part('head', 'hip', [0, 0.72, 0.04], (b) => {
    pod(b, (x, y) => (y < -0.6 ? (x < 0 ? SHADE : MEAT2) : half(x)), [0, 0.34, 0], [0.42, 0.4, 0.37], { w: 12 });
    for (let i = 0; i < 3; i++) box(b, i % 2 ? '#ff7a78' : MEAT2, 0.375, 0.2 + i * 0.12, 0.2, 0.09, 0.045, 0.24, [0, 0, 0.3]); // 筋肉のすじ
    pod(b, (x) => (x < 0 ? HAIR : '#ffd9b0'), [0, 0.61, -0.06], [0.4, 0.14, 0.35], { w: 12, h: 4 }); // 半分は髪、半分は頭の骨
    box(b, HAIR, -0.24, 0.58, 0.29, 0.3, 0.12, 0.12, [0, 0, 0.25]); pod(b, SKIN, [-0.44, 0.3, 0], [0.07, 0.11, 0.08], { h: 4 });
    for (const s of SIDES) { ball(b, '#ffffff', s * 0.185, 0.39, 0.33, 0.165, 0.175, 0.1); ball(b, '#1c1030', s * 0.17, 0.375, 0.415, 0.065, 0.07, 0.03); }
    box(b, HAIR, -0.21, 0.61, 0.38, 0.24, 0.055, 0.07, [0, 0, 0.3]); box(b, MEAT2, 0.21, 0.61, 0.38, 0.24, 0.055, 0.07, [0, 0, -0.3]);
    pod(b, half, [0, 0.27, 0.39], [0.055, 0.06, 0.06], { w: 4, h: 4 });
  });
  r.part('mouth', 'head', [0, 0.12, 0.36], (b) => { pod(b, '#5a0a24', [0, 0, 0], [0.2, 0.12, 0.05], { h: 4 }); ball(b, '#ff7f9a', -0.06, -0.05, 0.03, 0.1, 0.05, 0.035, 0); for (let i = 0; i < 3; i++) box(b, '#ffffff', 0.035 + i * 0.06, 0.055, 0.04, 0.05, 0.075, 0.03); });
  for (const [n, s] of [['L', -1], ['R', 1]]) {
    const c = s < 0 ? SKIN : MEAT, d = s < 0 ? SHADE : MEAT2;
    r.part(n + 'u', 'hip', [s * 0.43, 0.56, 0], (b) => { ball(b, c, 0, 0, 0, 0.16); bar(b, c, [0, 0, 0], [0, -0.36, 0], 0.12, 0.1, 6); if (s > 0) box(b, '#ffd9cf', 0.02, -0.2, 0.1, 0.05, 0.24, 0.05); });
    r.part(n + 'f', n + 'u', [0, -0.36, 0], (b) => { ball(b, d, 0, 0, 0, 0.115, 0.115, 0.115, 0); bar(b, c, [0, 0, 0], [0, -0.3, 0], 0.11, 0.09, 6); ball(b, c, 0, -0.38, 0, 0.155); });
    r.part(n + 't', 'hip', [s * 0.21, -0.04, 0], (b) => { bar(b, c, [0, 0.04, 0], [0, -0.36, 0], 0.16, 0.125, 6); if (s > 0) box(b, '#ffd9cf', 0.0, -0.18, 0.13, 0.05, 0.26, 0.05); });
    r.part(n + 's', n + 't', [0, -0.36, 0], (b) => { ball(b, d, 0, 0, 0, 0.13, 0.13, 0.13, 0); bar(b, c, [0, 0, 0], [0, -0.27, 0], 0.12, 0.09, 6); pod(b, c, [0, -0.31, 0.09], [0.14, 0.09, 0.24], { h: 4 }); });
  }
  for (let i = 0; i < DUST; i++) r.part('p' + i, null, [0, 0, -0.5], (_, g) => { ball(g, i % 2 ? '#ffffff' : '#e9e2f2', 0, 0, 0, 0.9, 0.8, 0.9, 0); ball(g, '#ffffff', 0.6, 0.35, 0, 0.55, 0.55, 0.55, 0); });
}, (o, t) => {
  const w = t * 14, beat = Math.abs(sin(w)), h = o.hip;
  h.position.set(0.03 * sin(w), 0.78 + 0.09 * beat, 0.05); h.rotation.set(0.3, 0.2 * sin(w), 0.07 * sin(w));
  o.head.rotation.set(-0.3 + 0.05 * sin(w * 2), -0.16 * sin(w), 0.09 * sin(w + 0.8)); o.mouth.scale.y = 1 + 0.35 * sin(w * 0.5);
  const thump = Math.max(0, sin(t * 9)) ** 2; o.heart.position.z = 0.4 + 0.2 * thump; o.heart.scale.setScalar(1 + 0.35 * thump);
  SIDES.forEach((s) => {
    const n = s < 0 ? 'L' : 'R', a = sin(w) * s, k = Math.cos(w) * s;
    o[n + 'u'].rotation.set(-0.45 - 1.25 * a, 0, s * (0.5 + 0.25 * a)); o[n + 'f'].rotation.set(-1.35 - 0.35 * a, 0, s * 0.25);
    o[n + 't'].rotation.set(-0.55 + 1.05 * a, 0, s * 0.08); o[n + 's'].rotation.x = 0.45 + 0.75 * clamp(0.5 - k * 0.9) + 0.3 * a;
  });
  for (let i = 0; i < DROP; i++) { const p = (t * 2.1 + i / DROP) % 1, s = i % 2 ? 1 : -1, q = o['w' + i]; q.position.set(s * (0.42 + 0.35 * p), 1.95 - 0.12 * (i % 3) + 0.5 * p - 0.75 * p * p, 0.15 - 1.15 * p); q.scale.setScalar(p < 0.85 ? 1.15 - 0.4 * p : 0.001); }
  for (let i = 0; i < DUST; i++) { const p = (t * 2.4 + i / DUST) % 1, s = i % 2 ? 1 : -1, q = o['p' + i]; q.position.set(s * (0.25 + 0.5 * p), 0.12 + 0.35 * p, -0.25 - 0.85 * p); q.scale.setScalar(0.06 + 0.27 * sin(p * Math.PI)); q.rotation.set(p * 2, i, 0); }
});

// ---- 逆さに積んだ机といすの山 ----
const WOOD = '#e0862c', IRON = '#2f8f8a', RED = '#ff2f1c';
const desk = (b, k = 0) => { box(b, k ? '#f5a94a' : WOOD, 0, 0, 0, 1.06, 0.09, 0.68); box(b, '#a8581c', 0, -0.12, 0, 0.84, 0.13, 0.5); for (const s of SIDES) { for (const q of SIDES) box(b, IRON, s * 0.46, -0.32, q * 0.27, 0.075, 0.58, 0.075); box(b, IRON, s * 0.46, -0.58, 0, 0.075, 0.07, 0.58); } };
const chair = (b) => { box(b, WOOD, 0, 0, 0, 0.56, 0.07, 0.5); box(b, '#f5a94a', 0, 0.42, -0.23, 0.56, 0.27, 0.06); for (const s of SIDES) { box(b, IRON, s * 0.22, 0.24, -0.27, 0.06, 0.5, 0.05); for (const q of SIDES) box(b, IRON, s * 0.22, -0.22, q * 0.2, 0.06, 0.42, 0.06); } };
const cone = (b) => { box(b, '#c81a10', 0, 0.035, 0, 0.56, 0.07, 0.56); rings(b, [[[0, 0.07, 0], 0.24], [[0, 0.3, 0], 0.185], [[0, 0.5, 0], 0.137], [[0, 0.64, 0], 0.103], [[0, 0.76, 0], 0.075], [[0, 0.95, 0], 0.035], [[0, 0.95, 0], 0.001]], 8, (i, k) => (i === 1 || i === 3 ? '#ffffff' : k % 2 ? RED : '#ff5038')); };
const pile = [ // 名前・位置・向き・形。下の2台は立ち、その上に机といすが逆さ
  ['d0', [-0.6, 0.62, -0.2], [0.02, 0.08, 0.04], (b) => desk(b)], ['d1', [0.6, 0.6, -0.2], [0, -0.1, -0.05], (b) => desk(b, 1)],
  ['d2', [0.02, 0.72, -0.2], [-0.12, 0.12, Math.PI - 0.08], (b) => desk(b, 1)],
  ['c0', [-0.76, 0.74, 0.0], [0.1, 0.35, 0.26], chair], ['c1', [0.84, 0.86, -0.06], [Math.PI - 0.25, 0.3, -0.35], chair], ['c2', [0.0, 0.3, -0.1], [Math.PI / 2, 0.2, 0.3], chair]];
const heap = model((r) => {
  for (const [n, at, , draw] of pile) r.part(n, null, at, draw);
  for (const s of SIDES) r.part('k' + s, null, [s * 0.98, 0, 0.4], cone);
}, (o, t) => {
  for (let i = 0; i < pile.length; i++) { const [n, , e] = pile[i], q = i > 1 && i < 5 ? 0.05 : 0.008; o[n].rotation.set(e[0], e[1], e[2] + q * sin(t * 6.5 + i * 1.3)); }
  for (const s of SIDES) o['k' + s].rotation.set(0.03 * sin(t * 5 + s), 0, 0.05 * sin(t * 5.6 + s));
});
let sign = null;
function makeSign() { // 「ろうかは走らない!」の札
  const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = 1024; c.height = 512;
  g.fillStyle = '#e8210f'; g.fillRect(0, 0, 1024, 512); g.fillStyle = '#ffe22e'; g.fillRect(26, 26, 972, 460);
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#1d1838'; g.font = '900 190px "Hiragino Sans","Hiragino Maru Gothic ProN",sans-serif'; g.fillText('ろうかは', 512, 152, 900); g.fillStyle = '#e8210f'; g.font = '900 212px "Hiragino Sans","Hiragino Maru Gothic ProN",sans-serif'; g.fillText('走らない!', 512, 362, 920);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
  const face = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.42, roughness: 0.6 });
  return { geo: new THREE.BoxGeometry(1.4, 0.7, 0.04), mat: face };
}
const barrier = () => {
  sign ||= makeSign();
  const m = heap(), s = new THREE.Mesh(sign.geo, sign.mat); s.castShadow = true; s.position.set(0, 0.4, 0.55); m.group.add(s);
  const update = (t, o) => { m.update(t, o); s.rotation.set(-0.14, 0, -0.04 + 0.05 * sin(t * 3.1)); };
  update(0); return { group: m.group, update };
};

export const props = { slow, truck, oncoming, barrier };
