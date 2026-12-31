import * as THREE from 'three';
import { model, SIDES, box, ball, cyl, rings, eye, hash, tone, hot, clamp, ease } from './lab.js';

// 「踊ってみた・音楽」の動画の障害物。みんな同じ拍で踊る
const K = '#1c1030', W = '#ffffff', BEAT = Math.PI * 4; // 1秒に2拍
const DISCO = ['#ff3f9e', '#22d3ff', '#ffe14a', '#9b5cff', '#36e58f', '#ff8a2b'];

// ---- バナナ3本。光るステージの上で腰をふる ----
const TROUPE = [['a', 0, 0.95, 1, '#ff2f7d'], ['b', -0.52, -0.85, 0.82, '#22b8ff'], ['c', 0.52, -0.85, 0.82, '#22b8ff']];
const CURVE = [0, 0.05, 0.22, 0.26, 0.2, 0.15]; // 骨ごとの曲がり
const slow = model((r) => {
  r.part('stage', null, [0, 0, 0], (b) => { box(b, '#3a2a6e', 0, 0.12, 0, 2.1, 0.16, 4.1); for (const s of SIDES) for (let i = 0; i < 9; i++) box(b, hot('#fff1a0', 1.2), s * 1.06, 0.13, -1.9 + i * 0.475, 0.06, 0.1, 0.14); for (let i = 0; i < 6; i++) box(b, hot('#fff1a0', 1.2), -0.9 + i * 0.36, 0.13, 2.06, 0.14, 0.1, 0.06); });
  for (const n of [0, 1]) r.part('tile' + n, null, [0, 0.2, 0], (b) => { for (let i = 0; i < 24; i++) if ((i + Math.floor(i / 4)) % 2 === n) box(b, hot(DISCO[(i * 5 + (i >> 2)) % 6], 0.95), -0.75 + (i % 4) * 0.5, 0, -1.67 + Math.floor(i / 4) * 0.667, 0.46, 0.08, 0.62); });
  for (const [n, x, z, k, shoe] of TROUPE) {
    const big = n === 'a', at = (y) => [0, y, 0];
    r.part(n, null, [x, 0.25, z]);
    const H = [0.34, 0.24, 0.24, 0.24, 0.24, 0.17]; let up = n; H.forEach((h, i) => { r.part(n + 's' + i, up, at(h), i === 5 ? (b) => cyl(b, '#6b3f14', 0, 0.06, 0, 0.06, 0.08, 0.16, 6) : i !== 4 ? undefined : (b) => { // 顔
      const f = 0.25;
      if (big) { for (const s of SIDES) { box(b, K, s * 0.15, 0.0, f + 0.02, 0.27, 0.17, 0.07, [0, 0, s * 0.08]); box(b, '#7ad7ff', s * 0.18, 0.035, f + 0.06, 0.09, 0.04, 0.02, [0, 0, 0.5]); } box(b, K, 0, 0.04, f + 0.03, 0.1, 0.05, 0.05); } else for (const s of SIDES) { ball(b, K, s * 0.11, 0, f, 0.055, 0.08, 0.04, 0); }
      box(b, '#7a1430', 0, -0.17, f + 0.045, 0.22, 0.1, 0.05); box(b, W, 0, -0.14, f + 0.07, 0.18, 0.04, 0.03);
    }); up = n + 's' + i; });
    const skin = (i, q) => (i === 0 ? '#8a5a1c' : i >= 6 ? '#d6c22a' : q % 6 === 1 ? '#ffee6b' : q % 2 ? '#ffd911' : '#f2b900');
    r.tube([[n + 's0', at(-0.16), 0.01], [n + 's0', at(-0.12), 0.11], [n + 's0', at(0.0), 0.24], [n + 's1', at(0), 0.31], [n + 's2', at(0), 0.33], [n + 's3', at(0), 0.32], [n + 's4', at(0), 0.27], [n + 's5', at(-0.04), 0.13], [n + 's5', at(0.03), 0.08]], 10, skin);
    for (const s of SIDES) {
      const f = n + 'f' + s, h = n + 'h' + s;
      r.part(f, n, [s * 0.19, 0, 0.02], (b) => { box(b, shoe, 0, 0.07, 0.06, 0.2, 0.13, 0.36); box(b, W, 0, 0.02, 0.06, 0.22, 0.05, 0.38); });
      r.part(h, n, [s * 0.6, 0.8, 0.1], (b) => { ball(b, W, 0, 0, 0, 0.13, 0.13, 0.11, big ? 1 : 0); box(b, W, -s * 0.07, 0.13, 0, 0.06, 0.12, 0.07); });
      r.tube([[f, [0, 0.1, 0], 0.055], [n + 's0', [s * 0.13, 0.0, 0], 0.055]], 5, '#4a3010'); r.tube([[n + 's2', [s * 0.26, 0.02, 0], 0.05], [h, [0, 0, 0], 0.05]], 5, '#4a3010', 'x');
    }
  }
}, (o, t, { slide = 0 }) => {
  const w = t * BEAT * 0.5; // 右・左で1拍ずつ
  o.tile0.position.y = 0.2 + 0.05 * Math.max(0, Math.sin(w * 2)); o.tile1.position.y = 0.2 + 0.05 * Math.max(0, -Math.sin(w * 2)); o.stage.rotation.z = -slide * 0.05;
  for (const [n, , , k] of TROUPE) {
    const q = w - (n === 'a' ? 0 : 0.35), side = Math.sin(q), hop = Math.abs(Math.cos(q)), g = o[n]; g.scale.setScalar(k * 1.08); g.rotation.y = 0.25 * Math.sin(q * 0.5);
    const hip = o[n + 's0']; hip.position.set(0.17 * side, 0.32 + 0.07 * hop, 0); hip.rotation.z = 0.42 * side; for (let i = 1; i < 6; i++) o[n + 's' + i].rotation.z = -side * CURVE[i];
    for (const s of SIDES) { const up = 0.5 + 0.5 * Math.sin(q + s * 1.57 + 1.57), h = o[n + 'h' + s], f = o[n + 'f' + s]; h.position.set(s * (0.56 + 0.1 * Math.cos(q * 2)), 0.5 + 0.85 * up, 0.16); h.rotation.z = -s * 0.5 * up; f.position.y = 0.16 * Math.max(0, s * side); f.rotation.set(0, s * 0.45, 0); }
  }
});

// ---- ペンギン4羽。一列で、順番に遅れてぐるぐる回る ----
const LINE = [['#ff3f7f', 3.05], ['#ffd21f', 1.05], ['#36e58f', -0.95], ['#ff8a2b', -2.95]];
const truck = model((r) => LINE.forEach(([color, z], i) => {
  const n = 'p' + i, N = 12, front = (q) => q >= 1 && q <= 4;
  r.part(n, null, [0, 0, z]);
  for (const s of SIDES) r.part(n + 'f' + s, n, [s * 0.3, 0, 0.1], (b) => { box(b, '#ff9414', 0, 0.06, 0.14, 0.36, 0.12, 0.5); box(b, '#ff9414', s * 0.03, 0.2, -0.02, 0.13, 0.25, 0.13); });
  r.part(n + 'b', n, [0, 0.22, 0], (b) => {
    rings(b, [[0, 0.3], [0.1, 0.55], [0.42, 0.66], [0.78, 0.6], [1.06, 0.44]].map(([y, q]) => [[0, y, 0], q, q * 0.88]), N, (j, q) => (front(q) ? (q === 2 || q === 3 ? '#ffffff' : '#eef3ff') : q % 2 ? '#2456e0' : '#1c45c4'));
    cyl(b, color, 0, 1.03, 0, 0.42, 0.52, 0.16, 10); // えりまき
    box(b, color, 0.16, 0.86, 0.46, 0.17, 0.32, 0.08, [-0.25, 0, 0.12]);
    if (i > 0) ball(b, '#1c45c4', 0, 0.18, -0.58, 0.16, 0.1, 0.18, 0);
  });
  r.part(n + 'h', n + 'b', [0, 1.1, 0], (b) => {
    ball(b, (f) => (f % 5 ? '#2456e0' : '#3a6cf2'), 0, 0.3, 0, 0.5, 0.42, 0.46, 1); for (const s of SIDES) ball(b, W, s * 0.17, 0.28, 0.27, 0.23, 0.25, 0.2, 0, [0, 0, s * 0.3]);
    for (const s of SIDES) { if (i === 0) { box(b, K, s * 0.2, 0.36, 0.47, 0.34, 0.2, 0.08, [0, 0, s * 0.08]); box(b, '#ff9ed0', s * 0.24, 0.4, 0.52, 0.12, 0.05, 0.02, [0, 0, 0.5]); } else { ball(b, K, s * 0.17, 0.36, 0.45, 0.07, 0.1, 0.05, 0); box(b, W, s * 0.17 + 0.02, 0.4, 0.5, 0.035, 0.04, 0.02); } }
    if (i === 0) box(b, K, 0, 0.4, 0.49, 0.12, 0.05, 0.05);
    b.add(new THREE.ConeGeometry(0.15, 0.34, 4), '#ff9414', [0, 0.18, 0.56], [Math.PI / 2, 0.78, 0], [1.2, 1, 0.8]);
    cyl(b, color, 0, 0.55, 0, 0.42, 0.47, 0.1, 10); // はちまき
    if (i === 0) { b.add(new THREE.ConeGeometry(0.2, 0.42, 8), color, [0, 0.86, 0]); ball(b, '#ffe14a', 0, 1.08, 0, 0.1, 0.1, 0.1, 0); }
  });
  for (const s of SIDES) r.part(n + 'w' + s, n + 'b', [s * 0.5, 0.86, 0], (b) => { ball(b, '#1c45c4', s * 0.06, -0.3, 0, 0.09, 0.38, 0.22, 1); });
}), (o, t, { slide = 0 }) => {
  const w = t * BEAT * 0.5;
  for (let i = 0; i < LINE.length; i++) {
    const n = 'p' + i, q = w - i * 0.78, x = Math.sin(q), y = Math.cos(q), g = o[n];
    g.scale.setScalar(0.9); g.position.set(0.34 * x, 0, LINE[i][1]); g.rotation.z = -0.2 * x - slide * 0.12;
    o[n + 'b'].position.y = 0.22 + 0.13 * y; o[n + 'b'].scale.set(1 - 0.05 * y, 1 + 0.09 * y, 1 - 0.05 * y); o[n + 'b'].rotation.z = -0.1 * x; o[n + 'h'].rotation.set(0.08 * y, 0.15 * x, -0.12 * x);
    for (const s of SIDES) { o[n + 'w' + s].rotation.set(0, 0, s * (i === 0 ? 0.75 + 0.45 * Math.sin(w * 2) : 0.5 + 0.35 * s * x)); o[n + 'f' + s].position.y = 0.12 * Math.max(0, s * x); }
  }
});

// ---- 空気でふくらんだ恐竜の着ぐるみ。中の人がのぞき窓から見ている ----
const DINO = '#22c46a', DINO2 = '#14a052', BELLY = '#f0f7a8';
const oncoming = model((r) => {
  r.part('hip', null, [0, 0.62, 0.3]);
  r.part('chest', 'hip', [0, 0.5, 0.12], (b) => { // のぞき窓と中の人
    const face = (c, x, y, z, w, h, turn = 0) => box(b, c, x, y - 0.24, z - y * 0.18, w, h, 0.05, [-0.18, 0, turn]);
    face('#0f5a33', 0, 0, 0.6, 0.82, 0.54); face('#fff3c0', 0, 0, 0.63, 0.74, 0.46); face('#ffc697', 0, 0, 0.65, 0.58, 0.46); face('#5a3018', 0, 0.19, 0.67, 0.58, 0.09);
    for (const s of SIDES) { face(W, s * 0.15, 0.06, 0.68, 0.19, 0.16); face(K, s * 0.13, 0.05, 0.71, 0.08, 0.11); face('#5a3018', s * 0.16, 0.165, 0.7, 0.2, 0.045, -s * 0.25); } face('#a02838', 0, -0.13, 0.69, 0.2, 0.12); face(W, 0, -0.1, 0.71, 0.16, 0.04);
  });
  r.part('neck', 'chest', [0, 0.42, 0.05]);
  r.part('head', 'neck', [0, 0.14, 0.05], (b, g) => {
    rings(b, [[[0, 0.18, -0.42], 0.02, 0.02], [[0, 0.2, -0.36], 0.3, 0.24], [[0, 0.22, -0.1], 0.48, 0.36], [[0, 0.22, 0.2], 0.47, 0.34], [[0, 0.16, 0.55], 0.38, 0.23], [[0, 0.14, 0.85], 0.36, 0.2], [[0, 0.13, 0.96], 0.2, 0.1], [[0, 0.13, 0.97], 0.01, 0.01]], 10, (i, k) => (k % 5 === 2 ? DINO2 : k % 2 ? DINO : '#36dc80'), 'z');
    for (const s of SIDES) { eye(b, s * 0.3, 0.52, 0.28, 0.19, { dx: s * 0.15, dy: 0.05, pupil: 0.36 }); ball(b, '#0f5a33', s * 0.13, 0.27, 0.93, 0.05, 0.035, 0.04, 0); }
    for (let i = 0; i < 5; i++) cyl(b, W, -0.24 + i * 0.12, -0.04, 0.84 - Math.abs(i - 2) * 0.04, 0.055, 0.005, 0.15, 4); for (const s of SIDES) for (let i = 0; i < 2; i++) cyl(b, W, s * 0.33, -0.03, 0.62 - i * 0.16, 0.05, 0.005, 0.13, 4);
    for (let i = 0; i < 3; i++) b.add(new THREE.ConeGeometry(0.12, 0.26, 4), '#ff8a2b', [0, 0.6 - i * 0.06, 0.02 - i * 0.2], [-0.3 - i * 0.35, 0, 0], [0.6, 1, 1]);
  });
  r.part('jaw', 'head', [0, 0.02, 0.1], (b) => { box(b, '#8a1440', 0, -0.02, 0.36, 0.56, 0.05, 0.66); box(b, '#ff7fa8', 0, 0.02, 0.4, 0.26, 0.06, 0.55); rings(b, [[[0, -0.1, -0.05], 0.3, 0.08], [[0, -0.1, 0.4], 0.34, 0.1], [[0, -0.09, 0.72], 0.22, 0.07], [[0, -0.09, 0.76], 0.01, 0.01]], 8, (i, k) => (k > 3 ? BELLY : DINO), 'z'); });
  // 胴。骨をまたぐので、走るとしわがよってゆがむ
  const skin = (i, q) => (q >= 2 && q <= 3 ? BELLY : q === 1 || q === 4 ? DINO2 : (q + i) % 2 ? DINO : '#30d478');
  r.tube([['hip', [0, -0.36, 0], 0.01], ['hip', [0, -0.34, 0], 0.5, 0.42], ['hip', [0, -0.12, 0], 0.8, 0.66], ['hip', [0, 0.16, 0], 0.84, 0.7], ['chest', [0, -0.1, 0], 0.72, 0.62], ['chest', [0, 0.18, 0], 0.54, 0.54], ['neck', [0, 0.02, 0], 0.4, 0.42], ['head', [0, 0.1, -0.05], 0.36, 0.34]], 12, skin);
  for (let i = 0; i < 3; i++) r.part('t' + i, i ? 't' + (i - 1) : 'hip', i ? [0, 0.04, -0.62] : [0, 0.02, -0.55], (b) => b.add(new THREE.ConeGeometry(0.16, 0.34, 4), '#ff8a2b', [0, 0.52 - i * 0.13, -0.05], [-0.4, 0, 0], [0.6, 1, 1]));
  r.tube([['hip', [0, 0, -0.35], 0.66, 0.56], ['t0', [0, 0, 0], 0.55, 0.46], ['t1', [0, 0, 0], 0.4, 0.33], ['t2', [0, 0, 0], 0.24, 0.2], ['t2', [0, 0.08, -0.6], 0.02, 0.02]], 10, (i, q) => ((q + i) % 2 ? DINO : DINO2), 'z');
  for (const s of SIDES) {
    r.part('leg' + s, null, [s * 0.4, 0.5, 0.3], (b) => { ball(b, DINO, 0, -0.06, 0, 0.32, 0.34, 0.36); cyl(b, '#3d5bd9', 0, -0.28, 0, 0.14, 0.13, 0.3, 7); });
    r.part('foot' + s, 'leg' + s, [0, -0.42, 0], (b) => { box(b, '#ff3f4f', 0, 0.02, 0.09, 0.26, 0.15, 0.48); box(b, W, 0, -0.05, 0.09, 0.28, 0.06, 0.5); });
    r.part('arm' + s, 'chest', [s * 0.6, 0.08, 0.3], (b) => { ball(b, DINO, s * 0.05, -0.02, 0.17, 0.13, 0.12, 0.26); for (const q of SIDES) cyl(b, W, s * 0.05 + q * 0.06, -0.04, 0.46, 0.005, 0.05, 0.16, 4, [Math.PI / 2, 0, 0]); });
  }
}, (o, t, { slide = 0 }) => {
  const w = t * 13, bob = Math.abs(Math.sin(w));
  o.hip.position.y = 0.66 + 0.1 * bob; o.hip.rotation.set(0.1, 0, 0.14 * Math.sin(w) - slide * 0.25); o.chest.rotation.set(0.05 * Math.sin(w * 2), 0, -0.12 * Math.sin(w - 0.5)); o.chest.scale.set(1 + 0.04 * Math.sin(w * 2), 1, 1 + 0.04 * Math.sin(w * 2));
  o.neck.rotation.set(0.1 * Math.sin(w * 2 - 0.6), 0, -0.22 * Math.sin(w - 0.9)); o.head.rotation.set(0.06 + 0.14 * Math.sin(w * 2 - 1.2), 0.16 * Math.sin(w * 0.5), 0.3 * Math.sin(w - 1.6)); o.head.scale.set(1, 1, 0.92); o.jaw.rotation.x = 0.2 + 0.14 * Math.sin(w * 2);
  for (let i = 0; i < 3; i++) o['t' + i].rotation.set(0.08 * Math.sin(w * 2 - i), 0.3 * Math.sin(w - i * 0.7), 0);
  for (const s of SIDES) { const p = s * Math.sin(w), q = s * Math.cos(w); o['leg' + s].rotation.x = -0.9 * p; o['leg' + s].position.y = 0.5 + 0.14 * Math.max(0, q); o['foot' + s].rotation.x = 0.5 * p; o['arm' + s].rotation.set(0.9 * Math.sin(t * 27 + s), s * 0.35, s * 0.3 * Math.cos(t * 27)); }
});

// ---- 風でおどるチューブ人形 ----
const TUBE = 9, RED = '#ff3a22';
const barrier = model((r) => {
  r.part('fan', null, [0, 0, 0], (b) => {
    box(b, '#1577e8', 0, 0.42, 0, 1.7, 0.6, 1.0); box(b, '#0d4fb0', 0, 0.08, 0, 2.5, 0.16, 1.1); box(b, '#59a8ff', 0, 0.74, 0, 1.5, 0.06, 0.85); cyl(b, K, 0, 0.82, 0, 0.42, 0.5, 0.12, 12);
    for (const s of SIDES) { box(b, '#ffd21f', s * 1.06, 0.3, 0, 0.36, 0.3, 0.75); box(b, K, s * 1.06, 0.3, 0.38, 0.12, 0.3, 0.02); } cyl(b, W, 0, 0.43, 0.5, 0.27, 0.27, 0.05, 12, [Math.PI / 2, 0, 0]); cyl(b, K, 0, 0.43, 0.52, 0.23, 0.23, 0.05, 12, [Math.PI / 2, 0, 0]);
    for (const s of SIDES) for (let i = 0; i < 3; i++) box(b, '#0d4fb0', s * 0.58, 0.3 + i * 0.13, 0.51, 0.34, 0.06, 0.03);
  });
  r.part('blade', 'fan', [0, 0.43, 0.55], (b) => { for (let i = 0; i < 3; i++) box(b, '#ffd21f', Math.cos(i * 2.094) * 0.1, Math.sin(i * 2.094) * 0.1, 0, 0.2, 0.09, 0.02, [0, 0, i * 2.094]); });
  for (let i = 0; i < TUBE; i++) r.part('s' + i, i ? 's' + (i - 1) : null, i ? [0, 0.265, 0] : [0, 0.85, 0], i === 6 ? (b) => { // 顔
    for (const s of SIDES) eye(b, s * 0.17, 0.2, 0.3, 0.15, { dx: s * 0.15, dy: 0.2, pupil: 0.42 }); ball(b, '#5a0a18', 0, -0.06, 0.33, 0.21, 0.13, 0.05); box(b, W, 0, 0.02, 0.37, 0.3, 0.06, 0.04);
  } : i === 8 ? (b) => { for (let k = 0; k < 7; k++) { const a = (k / 7) * 6.283; b.add(new THREE.ConeGeometry(0.1, 0.5, 3).translate(0, 0.25, 0), k % 2 ? '#ffe14a' : '#ffb81f', [Math.cos(a) * 0.17, 0, Math.sin(a) * 0.17], [Math.sin(a) * 0.75, 0, -Math.cos(a) * 0.75]); } } : undefined);
  const list = Array.from({ length: TUBE }, (_, i) => ['s' + i, [0, 0, 0], i === 0 ? 0.36 : 0.33 - 0.005 * i]); list.push(['s8', [0, 0.05, 0], 0.01]);
  r.tube(list, 12, (i, k) => (i === 2 ? '#ffe14a' : (k + i) % 3 === 0 ? '#ff6a45' : k % 2 ? RED : '#f02a18'));
  for (const s of SIDES) {
    for (let i = 0; i < 4; i++) r.part(`h${i}${s}`, i ? `h${i - 1}${s}` : 's4', [i ? s * 0.27 : s * 0.2, i ? 0 : 0.05, 0], i < 3 ? undefined : (b) => { for (let k = -1; k < 2; k++) b.add(new THREE.ConeGeometry(0.06, 0.32, 3).rotateZ(-s * Math.PI / 2).translate(s * 0.14, 0, 0), k ? '#ffe14a' : '#ffb81f', [0, k * 0.05, 0], [0, 0, s * k * 0.5]); });
    r.tube([0, 1, 2, 3].map((i) => [`h${i}${s}`, [0, 0, 0], 0.125 - i * 0.012]), 7, (i, k) => (k % 2 ? RED : '#ff6a45'), 'x');
  }
}, (o, t) => {
  const w = t * 6.2, flop = ease(clamp(Math.sin(t * 2.1) * 1.6 - 0.6)); o.blade.rotation.z = t * 20;
  for (let i = 1; i < TUBE; i++) { const k = i / TUBE; o['s' + i].rotation.set(0.1 * Math.sin(w * 0.8 - i * 0.7) + flop * 0.13 * k, 0, 0.3 * Math.sin(w - i * 0.75) * (0.5 + 0.5 * k)); o['s' + i].scale.set(1, 1 + 0.06 * Math.sin(w * 2 - i), 1); }
  for (const s of SIDES) for (let i = 0; i < 4; i++) o[`h${i}${s}`].rotation.set(0, 0, s * (i ? 0.55 * Math.sin(w * 1.5 - i * 0.9 + s * 0.8) : 0.45 + 0.75 * Math.sin(w * 1.5 + s * 0.8)));
});

// ---- 巨大スピーカーのロボット ----
const NAVY = '#2b2168', NEON = hot('#ff2f92', 1.15), CYAN = hot('#1fe0ff', 1.1);
const frame = (b, c, x, y, z, w, h, q = 0.12) => { for (const s of SIDES) { box(b, c, x + s * w / 2, y, z, q, h + q, q); box(b, c, x, y + s * h / 2, z, w, q, q); } };
const cone = (b, k, color, n = 16) => rings(b, [[[0, 0, 0.02 * k], 1.0 * k], [[0, 0, 0.14 * k], 0.93 * k], [[0, 0, 0.12 * k], 0.82 * k], [[0, 0, -0.2 * k], 0.36 * k], [[0, 0, 0.0], 0.33 * k], [[0, 0, 0.12 * k], 0.2 * k], [[0, 0, 0.15 * k], 0.01]], n, (i, q) => (i < 2 ? '#100a2e' : i === 2 ? (q % 2 ? color : tone(color, 0.18)) : i === 3 ? '#ffffff' : q % 2 ? '#ffffff' : '#e2e4ff'), 'z');
const seat = (b, k, c, z, n = 16) => { rings(b, [[[0, 0, z - 0.1], 1.14 * k], [[0, 0, z + 0.08], 1.14 * k], [[0, 0, z + 0.08], 1.0 * k], [[0, 0, z - 0.25 * k], 0.95 * k], [[0, 0, z - 0.3 * k], 0.01]], n, (i) => (i < 2 ? c : '#100a2e'), 'z'); };
const monster = model((r) => {
  r.part('back', null, [0, 0, 0], (b) => { // うしろに積んだスピーカーと足
    box(b, NAVY, 0, 1.25, -1.9, 4.2, 1.9, 2.4); for (const [x, c] of [[-1.15, '#ff8a2b'], [1.15, '#36e58f']]) { cyl(b, '#100a2e', x, 2.24, -1.9, 0.86, 0.86, 0.1, 14); cyl(b, c, x, 2.3, -1.9, 0.7, 0.7, 0.08, 14); cyl(b, W, x, 2.36, -1.9, 0.26, 0.26, 0.1, 10); }
    for (const s of SIDES) { box(b, '#4a3aa0', s * 1.75, 0.35, -2.2, 0.9, 0.7, 2.2); box(b, CYAN, s * 2.12, 1.3, -1.9, 0.06, 0.12, 2.2); box(b, NEON, s * 2.12, 1.7, -1.9, 0.06, 0.12, 2.2); }
  });
  for (const s of SIDES) r.part('foot' + s, null, [s * 1.05, 0, 1.2], (b) => { box(b, '#4a3aa0', 0, 0.24, 0.2, 1.15, 0.48, 1.9); box(b, NEON, 0, 0.12, 1.16, 1.15, 0.12, 0.08); box(b, '#100a2e', 0, 0.56, 0, 0.6, 0.4, 0.7); });
  r.part('body', null, [0, 1.48, 0.8], (b) => {
    box(b, NAVY, 0, 0, 0, 3.4, 1.75, 1.9); box(b, '#4a3aa0', 0, 0.9, 0, 3.2, 0.12, 1.7); frame(b, NEON, 0, 0, 0.96, 3.36, 1.72);
    for (const s of SIDES) for (let i = 0; i < 2; i++) { cyl(b, CYAN, s * 1.32, 0.45 - i * 0.9, 0.98, 0.24, 0.24, 0.08, 10, [Math.PI / 2, 0, 0]); cyl(b, '#100a2e', s * 1.32, 0.45 - i * 0.9, 1.03, 0.17, 0.17, 0.06, 10, [Math.PI / 2, 0, 0]); }
    seat(b, 0.76, '#ffd12e', 0.98, 18);
  });
  r.part('woof', 'body', [0, 0, 0.98], (b) => cone(b, 0.76, '#ffc21a', 18));
  r.part('head', 'body', [0, 0.9, 0.1], (b) => {
    box(b, '#100a2e', 0, 0.05, 0, 0.9, 0.3, 0.8); box(b, '#3a2d86', 0, 0.62, 0, 2.5, 0.95, 1.3); frame(b, CYAN, 0, 0.62, 0.66, 2.46, 0.92, 0.09); box(b, '#0c0726', 0, 0.62, 0.65, 2.3, 0.78, 0.06);
    for (const s of SIDES) { const p = (x, y) => [s * x, y, 0.71]; b.quad(hot('#ff1838', 1.35), p(0.14, 0.56), p(0.94, 0.6), p(1.06, 1.0), p(0.2, 0.72)); b.quad(hot('#ffe45a', 1.2), [s * 0.36, 0.61, 0.73], [s * 0.58, 0.62, 0.73], [s * 0.6, 0.78, 0.73], [s * 0.4, 0.73, 0.73]); cyl(b, '#ffd12e', s * 1.38, 0.62, 0, 0.42, 0.42, 0.3, 12, [0, 0, Math.PI / 2]); cyl(b, NEON, s * 1.55, 0.62, 0, 0.28, 0.28, 0.08, 12, [0, 0, Math.PI / 2]); }
    cyl(b, '#c9cdf0', 0, 1.1, 0, 0.12, 0.2, 0.12, 6);
  });
  for (let i = 0; i < 7; i++) r.part('q' + i, 'head', [-0.84 + i * 0.28, 0.26, 0.71], (b) => box(b, hot(['#36ff9a', '#ffe14a', '#ff8a2b', '#ff3f9e'][Math.abs(i - 3)], 1.15), 0, 0.5, 0, 0.21, 1, 0.05));
  r.part('mirror', 'head', [0, 1.4, 0], (b) => b.add(new THREE.SphereGeometry(0.4, 14, 8), (f) => { const q = hash((f >> 1) * 1.7); return q > 0.8 ? hot(W, 1.5) : q > 0.62 ? '#ff9ed8' : q > 0.46 ? '#8fe8ff' : q > 0.34 ? '#ffe98a' : q > 0.17 ? '#c9cdf0' : '#8f94cc'; }, [0, 0, 0]));
  for (const s of SIDES) {
    r.part('arm' + s, 'body', [s * 1.85, 0.55, 0.2], (b) => { ball(b, '#ffd12e', 0, 0, 0, 0.42); cyl(b, '#4a3aa0', s * 0.14, -0.45, 0.1, 0.22, 0.22, 0.8, 8); });
    r.part('fist' + s, 'arm' + s, [s * 0.18, -0.85, 0.3], (b) => { cyl(b, NAVY, 0, 0, 0, 0.62, 0.55, 1.2, 14, [Math.PI / 2, 0, 0]); seat(b, 0.56, s < 0 ? CYAN : NEON, 0.6, 14); });
    r.part('tw' + s, 'fist' + s, [0, 0, 0.6], (b) => cone(b, 0.56, s < 0 ? '#22b8ff' : '#ff4fa3', 14));
  }
}, (o, t, { slide = 0 }) => {
  const p = (t * 2) % 1, kick = Math.exp(-p * 6), p2 = (t * 2 + 0.5) % 1, snare = Math.exp(-p2 * 7), w = t * BEAT * 0.5;
  o.woof.position.z = 0.98 + 0.42 * kick; o.woof.scale.setScalar(1 + 0.05 * kick); o.body.scale.set(1 + 0.035 * kick, 1 - 0.03 * kick, 1); o.head.scale.setScalar(0.94); o.body.position.y = 1.48 - 0.08 * kick; o.body.rotation.z = 0.07 * Math.sin(w) - slide * 0.12;
  o.head.rotation.set(0.14 * kick, 0.16 * Math.sin(w * 0.5), -0.08 * Math.sin(w)); o.mirror.rotation.y = t * 2.4; o.back.scale.y = 1 + 0.03 * snare;
  for (let i = 0; i < 7; i++) o['q' + i].scale.y = 0.05 + 0.2 * Math.abs(Math.sin(t * (7 + i * 1.3) + i * 2)) * (0.45 + 0.55 * kick);
  for (const s of SIDES) { const up = 0.5 + 0.5 * Math.sin(w + s * 1.57); o['arm' + s].rotation.set(-0.35 - 0.95 * up, 0, 0); o['fist' + s].rotation.x = 0.35 + 0.95 * up; o['tw' + s].position.z = 0.6 + 0.3 * snare; o['foot' + s].position.y = 0.22 * Math.max(0, s * Math.sin(w)); }
});

export const props = { slow, truck, oncoming, barrier, monster };
