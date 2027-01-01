import * as THREE from 'three';
import { SIDES, ball, box, clamp, cyl, ease, eye, hash, hot, model, rings, tone } from '../tube/lab.js';

// 月の、行く手をふさぐ物。色で見分ける：結晶＝琥珀・桃・青紫（高さの順）、管＝白と橙、人工衛星＝金と青、隕石＝赤茶と炎、壁＝白と紺に金の穴

const TAU = Math.PI * 2, C = (c) => new THREE.Color(c), V = (x, y, z) => new THREE.Vector3(x, y, z), wave = Math.sin;
const W = 3.4, H = 2.7, OFF = 0.0001;
/** model() に、影なし・大きさに合った見える範囲を足す */
const thing = (r, y, build, move) => { const make = model(build, move), ball = new THREE.Sphere(V(0, y, 0), r); return () => { const e = make(); for (const o of e.group.children) if (o.isMesh) { o.castShadow = false; o.boundingSphere = ball; } return e; }; };
/** 炎の舌。根もと p から先 q へ、とちゅうがふくらむ */
function tongue(b, col, p, q, w) {
  const a = V(...p), z = V(...q), d = z.clone().sub(a), u = V().crossVectors(d, V(0.2, 1, 0.1)).normalize().multiplyScalar(w), v = V().crossVectors(d, u).normalize().multiplyScalar(w), mid = a.clone().addScaledVector(d, 0.35), R = [u, v, u.clone().negate(), v.clone().negate()], c = C(col);
  for (let k = 0; k < 4; k++) { const j = (k + 1) % 4, x = mid.clone().add(R[k]).toArray(), y = mid.clone().add(R[j]).toArray(); b.tri(c, a.clone().addScaledVector(R[k], 0.6).toArray(), y, x); b.tri(c, x, y, z.toArray()); }
}

// ---- 月の水晶の柱 ----
/** とがった結晶。角の線だけ明るい。tip = 0 なら先は平ら */
function gem(b, at, rot, r0, r1, h, tip, [face, face2, edge], n = 6, rim = 0.13) {
  const m = new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(1, 1, 1));
  const P = (k, y, r) => { const a = ((k % n) / n) * TAU + 0.26; return V(Math.cos(a) * r, y, Math.sin(a) * r).applyMatrix4(m); }, mix = (p, q, k) => p.clone().lerp(q, k).toArray(), top = V(r1 * 0.2, h + tip, r1 * 0.1).applyMatrix4(m), e = C(edge);
  for (let k = 0; k < n; k++) {
    const a = P(k, 0, r0), z = P(k + 1, 0, r0), A = P(k, h, r1), Z = P(k + 1, h, r1);
    b.quad(e, a.toArray(), mix(a, z, rim), mix(A, Z, rim), A.toArray()); b.quad(C(k % 2 ? face : face2), mix(a, z, rim), z.toArray(), Z.toArray(), mix(A, Z, rim));
    if (tip) { b.tri(e, A.toArray(), mix(A, Z, rim * 1.3), top.toArray()); b.tri(k % 2 ? C(face2) : tone(face, 0.28), mix(A, Z, rim * 1.3), Z.toArray(), top.toArray()); }
  }
}
const STONE = ['#8d90a6', '#a3a6ba', '#777a92'];
const GEMS = [[['#ffa726', '#ffc64a', '#fff6c8']], [['#f0468e', '#ff6fa8', '#ffd6e6'], ['#ff6aa6', '#ff93bf', '#fff0f6']], [['#5b45e0', '#7460f5', '#c9c2ff'], ['#7a5cf5', '#9479ff', '#ddd6ff'], ['#9c82ff', '#b7a2ff', '#f6f2ff']]];
const GLINT = 5;
const spire = (n) => thing(1.6 + n * 1.5, n * H / 2, (r) => {
  const tint = GEMS[n - 1];
  r.part('rock', null, [0, 0, 0], (b) => {
    for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + 0.2, q = 0.34 + 0.16 * hash(i + n); ball(b, (f) => STONE[(f + i) % 3], Math.cos(a) * 1.08, 0.16, Math.sin(a) * 0.9, q, q * (0.9 + 0.5 * hash(i + 5)), q, 0, [i, i * 2, 0]); }
    rings(b, [[[0, 0.62, 0], 0.9, 0.85], [[0, 0, 0], 1.45, 1.25]], 9, (i, k) => STONE[k % 3]);
  });
  r.part('gem', null, [0, 0, 0], (b) => {
    for (let s = 0; s < n; s++) {
      const y = s * H, last = s === n - 1, c = tint[s], dark = [tone(c[0], -0.12), c[0], c[2]];
      gem(b, [0, y + 0.15, 0], [0, s * 0.5, 0], 0.86, 1.06, last ? 1.5 : H, last ? 0.8 : 0, c, 6, 0.1);
      for (let i = 0; i < 6; i++) { // まわりに開く結晶
        const a = i / 6 * TAU + 0.5 + s * 0.52, h = 1.25 + 0.45 * hash(i * 3 + s * 7 + n), lean = 0.27 + 0.1 * hash(i + s * 5);
        gem(b, [Math.cos(a) * 0.68, y + 0.3, Math.sin(a) * 0.6], [Math.sin(a) * lean, 0, -Math.cos(a) * lean], 0.3, 0.4, h, 0.5, i % 2 ? dark : c, 5, 0.18);
      }
      // 1段ごとの光る輪
      rings(b, [[[0, y + 0.42, 0], 1.16, 1.06], [[0, y + 0.5, 0], 1.42, 1.28], [[0, y + 0.68, 0], 1.42, 1.28], [[0, y + 0.76, 0], 1.16, 1.06]], 12, (i, k) => (i === 1 ? hot(k % 2 ? '#fff6d8' : c[2], 1.15) : tone(c[1], 0.3)));
    }
  });
  for (let i = 0; i < GLINT; i++) r.part('g' + i, null, [0, 0, 0], (b) => { for (const z of [0, 1]) b.add(new THREE.OctahedronGeometry(1, 0), hot('#ffffff', 1.3), [0, 0, 0], [0, 0, 0], z ? [0.3, 0.05, 0.05] : [0.05, 0.36, 0.05]); });
}, (o, t) => {
  for (let i = 0; i < GLINT; i++) { const p = t * 0.7 + i / GLINT, k = Math.floor(p) * 3 + i * 7, q = wave((p % 1) * Math.PI), a = 0.5 + hash(k) * 2.1, g = o['g' + i]; g.position.set(Math.cos(a) * 1.2, 0.9 + hash(k + 1) * (n * H - 1.5), 0.5 + Math.sin(a) * 0.8); g.scale.setScalar(Math.max(OFF, q * q * 1.1)); g.rotation.z = p; }
});

// ---- 月面基地の太い管 ----
const PY = 1.3, PR = 1.1, ORANGE = '#ff8a1f', WHITE = '#f4f6ff', DECK = '#5a6694', WARM = hot('#ffd966', 1.15), HOLE = 0.64;
const BUNNY = [['a', 0], ['b', 0.5]], STOP = [-4.5, -W, 0, W, 4.5]; // うさぎが立ち止まる所（両はしは管の中にかくれる）
const pipe = thing(5.6, 1.3, (r) => {
  r.part('hull', null, [0, PY, 0], (b) => {
    const hull = (x0, x1, c, q = PR, skip) => { for (let k = 0; k < 16; k++) if (!skip || k < 2 || k > 5) { const p = (x, j) => [x, Math.cos(j / 16 * TAU) * q, Math.sin(j / 16 * TAU) * q]; b.quad(tone(c, k > 6 && k < 11 ? -0.3 : k < 2 || k > 13 ? 0.15 : 0), p(x0, k), p(x1, k), p(x1, k + 1), p(x0, k + 1)); } };
    const disc = (x, q, c) => b.add(new THREE.CircleGeometry(q, 16).rotateY(Math.PI / 2), c, [x, 0, 0]);
    const F = PR * Math.SQRT1_2;
    for (const c of [-W, 0, W]) { // 丸窓の部屋
      hull(c - 0.95, c + 0.95, WHITE, PR, true);
      for (let k = 0; k < 16; k++) { const a = (j) => j / 16 * TAU, P = (j) => [c + Math.cos(a(j)) * HOLE, Math.sin(a(j)) * HOLE, F], Q = (j) => { const x = Math.cos(a(j)), y = Math.sin(a(j)), s = Math.min(0.95 / Math.max(1e-6, Math.abs(x)), F / Math.max(1e-6, Math.abs(y))); return [c + x * s, y * s, F]; }; b.quad(C(k % 2 ? WHITE : '#e3e8fa'), P(k), P(k + 1), Q(k + 1), Q(k)); }
      rings(b, [[[c, 0, F - 0.05], HOLE - 0.02], [[c, 0, F + 0.16], HOLE], [[c, 0, F + 0.16], HOLE + 0.14], [[c, 0, F], HOLE + 0.18]], 16, (i) => (i === 1 ? '#ffd23f' : '#d88a18'), 'z');
      b.quad(WARM, [c - 0.95, -0.75, 0], [c + 0.95, -0.75, 0], [c + 0.95, 0.75, 0], [c - 0.95, 0.75, 0]); b.quad(C('#c9762a'), [c - 0.95, -0.52, 0], [c + 0.95, -0.52, 0], [c + 0.95, -0.52, F], [c - 0.95, -0.52, F]);
      for (const s of SIDES) { disc(c + s * 0.95, PR + 0.02, '#e8b04a'); hull(c + s * 0.95, c + s * 1.17, ORANGE, PR + 0.02); }
    }
    for (const [x0, x1, c] of [[-5.05, -4.57, WHITE], [4.57, 5.05, WHITE], [-2.23, -1.17, WHITE], [1.17, 2.23, WHITE]]) hull(x0, x1, c);
    for (const x of [-1.7, 1.7, -4.92, 4.92]) { hull(x - 0.13, x + 0.13, DECK, PR + 0.12); for (const s of SIDES) disc(x + s * 0.13, PR + 0.12, tone(DECK, 0.25)); } // 継ぎ目
    for (const x of [-4.5, -1.7, 1.7, 4.5]) { box(b, DECK, x, -1.12, 0, 0.8, 0.34, 1.9); box(b, tone(DECK, 0.35), x, -0.95, 0, 0.5, 0.3, 1.6); }
  });
  for (const s of SIDES) r.part(s < 0 ? 'v0' : 'v1', null, [s * 1.7, PY, PR + 0.2], (b) => { b.add(new THREE.TorusGeometry(0.42, 0.085, 4, 12), hot('#ffc81e', 1.1), [0, 0, 0.06]); for (let i = 0; i < 2; i++) box(b, '#ffe27a', 0, 0, 0.05, 0.8, 0.1, 0.08, [0, 0, i * Math.PI / 2]); cyl(b, '#ffffff', 0, 0, 0.04, 0.13, 0.13, 0.2, 6, [Math.PI / 2, 0, 0]); });
  for (const [n] of BUNNY) r.part(n, null, [0, PY, 0.42], (b) => { // 小さなうさぎ宇宙飛行士
    ball(b, '#4f8df0', 0, -0.32, 0, 0.25, 0.24, 0.2); box(b, '#2c4fb0', -0.24, -0.26, -0.04, 0.16, 0.3, 0.24); ball(b, '#ffffff', 0, 0.05, 0.02, 0.29, 0.25, 0.24);
    for (const s of SIDES) { ball(b, '#ffffff', s * 0.11 - 0.05, 0.37, -0.02, 0.075, 0.22, 0.06, 0, [0, 0, -s * 0.12 + 0.15]); ball(b, '#ff8fb5', s * 0.11 - 0.05, 0.36, 0.03, 0.04, 0.15, 0.04, 0, [0, 0, -s * 0.12 + 0.15]); ball(b, '#1c1030', s * 0.11 + 0.06, 0.07, 0.24, 0.042, 0.06, 0.03, 0); ball(b, '#ff9fc0', s * 0.18 + 0.05, -0.03, 0.2, 0.05, 0.035, 0.03, 0); ball(b, '#ffffff', s * 0.25, -0.26, 0.12, 0.09, 0.09, 0.09, 0); }
    ball(b, '#ff5f93', 0.06, 0, 0.27, 0.035, 0.028, 0.03, 0); rings(b, [[[0, -0.14, 0], 0.26, 0.22], [[0, -0.2, 0], 0.28, 0.24]], 8, '#ffd23f');
  });
}, (o, t, { gap = 99 }) => {
  o.v0.rotation.z = t * 1.3; o.v1.rotation.z = -t * 0.9 - 1;
  const wow = 1 - ease((gap - 14) / 22);
  for (const [n, lag] of BUNNY) { const u = (t * 0.17 + lag) % 1 * 4, i = Math.floor(u), go = ease((u - i - 0.5) / 0.5), walk = wave(go * Math.PI), hop = Math.abs(wave(go * TAU)), q = o[n]; q.position.set(STOP[i] + (STOP[i + 1] - STOP[i]) * go, PY - 0.03 + 0.12 * hop, 0.42); q.rotation.set(0, 0.7 * walk, 0.12 * wave(t * 7) * (1 - walk)); q.scale.set(1, 0.97 + 0.06 * hop + 0.08 * wow * Math.abs(wave(t * 12)), 1); }
});

// ---- 人工衛星 ----
const SY = 1.33, GOLD = ['#ffc42e', '#f0a01c', '#ffda66', '#e8921a'], CELL = ['#2f62e6', '#2450c8', '#3b74f5'];
const satellite = thing(5.5, 1.35, (r) => {
  r.part('body', null, [0, SY, 0], (b) => {
    rings(b, [[[0, 0, -0.85], 0.01], [[0, 0, -0.85], 0.66], [[0, 0, -0.6], 1.0], [[0, 0, -0.1], 1.06], [[0, 0, 0.36], 1.02], [[0, 0, 0.56], 0.86], [[0, 0, 0.5], 0.7]], 10, (i, k) => (i === 4 ? '#fff2c0' : GOLD[(i * 3 + k * 5) % 4]), 'z');
    b.add(new THREE.CircleGeometry(0.74, 12), '#1b2250', [0, 0, 0.48]);
    for (const s of SIDES) { box(b, '#dfe6fa', s * 1.14, 0, -0.1, 0.34, 0.5, 0.5); cyl(b, '#dfe6fa', s * 0.5, 1.02, -0.25, 0.03, 0.04, 0.42, 4, [0, 0, -s * 0.35]); ball(b, hot(s < 0 ? '#ff7a3c' : '#ffe27a', 1.4), s * 0.57, 1.2, -0.25, 0.085, 0.085, 0.085, 0); }
    rings(b, [[[0, -1.2, 0.05], 0.36], [[0, -1.02, 0.05], 0.1]], 8, (i, k) => (k % 2 ? '#ffffff' : '#cfd8f2')); // 下のパラボラ
  });
  r.part('eye', 'body', [0, 0, 0.5], (b) => { ball(b, '#ffffff', 0, 0, 0, 0.64, 0.64, 0.3, 2); ball(b, '#7a4df0', 0, 0, 0.17, 0.36, 0.36, 0.17); ball(b, '#150c34', 0, 0, 0.26, 0.21, 0.21, 0.12); ball(b, '#ffffff', 0.13, 0.15, 0.35, 0.085, 0.085, 0.04, 0); });
  r.part('lid', 'body', [0, 0.72, 0.52], (b) => { b.quad(C('#ffb52a'), [-0.72, 0, 0.36], [0.72, 0, 0.36], [0.6, -0.62, 0.42], [-0.6, -0.62, 0.42]); b.quad(C('#fff2c0'), [-0.6, -0.62, 0.42], [0.6, -0.62, 0.42], [0.58, -0.7, 0.42], [-0.58, -0.7, 0.42]); b.quad(C('#f0a01c'), [-0.72, 0, 0], [0.72, 0, 0], [0.72, 0, 0.36], [-0.72, 0, 0.36]); });
  for (const s of SIDES) r.part(s < 0 ? 'L' : 'R', 'body', [s * 1.25, 0, -0.1], (b) => {
    const w = 3.65, h = 2.3, x0 = 0.1, N = 5, M = 3;
    box(b, '#b8dcff', s * (x0 + w / 2), 0, 0, w, h, 0.1);
    for (const z of SIDES) for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const a = x0 + 0.14 + i * (w - 0.28) / N, y = -h / 2 + 0.14 + j * (h - 0.28) / M, u = (w - 0.28) / N - 0.07, v = (h - 0.28) / M - 0.07, q = z * 0.06, c = CELL[(i * 2 + j) % 3]; b.tri(tone(c, 0.16), [s * a, y, q], [s * (a + u), y + v, q], [s * a, y + v, q]); b.tri(C(c), [s * a, y, q], [s * (a + u), y, q], [s * (a + u), y + v, q]); }
    for (const y of SIDES) box(b, '#ffffff', s * (x0 + w / 2), y * (h / 2 - 0.02), 0, w + 0.1, 0.15, 0.2); for (const x of [x0, x0 + w]) box(b, '#ffffff', s * x, 0, 0, 0.15, h, 0.2);
    ball(b, hot('#ff7a3c', 1.5), s * (x0 + w), h / 2 - 0.12, 0.12, 0.12, 0.12, 0.12, 0);
  });
}, (o, t, { gap = 99 }) => {
  const wow = 1 - ease((gap - 16) / 26), b = (t * 0.45) % 1, shut = b > 0.94 ? wave((b - 0.94) / 0.06 * Math.PI) : 0;
  o.body.rotation.set(0.05 * wave(t * 0.9), 0.05 * wave(t * 0.7), 0.026 * wave(t * 1.1)); o.body.position.y = SY + 0.03 * wave(t * 1.6);
  o.L.rotation.x = 0.16 * wave(t * 0.8); o.R.rotation.x = -0.16 * wave(t * 0.8 + 0.5);
  o.eye.position.set(0.05 * wave(t * 1.3), -0.03 - 0.03 * wow, 0.5); o.eye.scale.setScalar(0.95 + 0.1 * wow + 0.02 * wow * wave(t * 30));
  o.lid.scale.y = Math.max(0.1, 0.55 * (1 - wow) + 1.7 * shut);
});

// ---- 燃える隕石 ----
const MY = 2.62, LAVA = hot('#ff8a1c', 1.35), ROCK = ['#8a4a48', '#9c584c', '#7a4050', '#a8644e'], SMOKE = ['#b9a6b4', '#94849a', '#a693a4'];
/** 板を球にはりつけた岩。すき間から中の火が見える。くぼみの板は、まん中がへこむ */
function crust(b, rx, ry) {
  const p = new THREE.IcosahedronGeometry(1, 1).attributes.position, at = new Map();
  for (let i = 0; i < p.count; i += 3) { const t = [0, 1, 2].map((k) => V().fromBufferAttribute(p, i + k)), mid = V().add(t[0]).add(t[1]).add(t[2]).normalize(); for (const v of t) { const key = v.toArray().map((q) => Math.round(q * 1e3)).join(); if (!at.has(key)) at.set(key, { v, ring: [] }); at.get(key).ring.push(mid); } }
  [...at.values()].forEach(({ v, ring }, i) => {
    const u = V().crossVectors(v, Math.abs(v.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)).normalize(), w = V().crossVectors(v, u), ang = (q) => Math.atan2(q.dot(w), q.dot(u)), pit = i % 4 === 1, lift = 1 + 0.07 * hash(i), c = ROCK[i % 4];
    const P = (d, k) => [d.x * rx * k, d.y * ry * k, d.z * ry * k], top = [...ring].sort((x, y) => ang(x) - ang(y)).map((q, k) => q.clone().lerp(v, 0.13 + 0.1 * hash(i * 7 + k)).normalize()), n = top.length;
    for (let k = 0; k < n; k++) {
      const A = top[k], Z = top[(k + 1) % n], a = P(A, lift), z = P(Z, lift), a0 = P(A, 0.9), z0 = P(Z, 0.9);
      b.tri(C('#ff6a1c'), a, a0, z0); b.tri(C('#ff6a1c'), a, z0, z);
      if (pit) { const I = (d) => d.clone().lerp(v, 0.3).normalize(), i0 = P(I(A), lift + 0.02), i1 = P(I(Z), lift + 0.02); b.quad(tone(c, 0.3), a, z, i1, i0); b.tri(C(k % 2 ? '#54283c' : '#632f40'), P(v, lift - 0.13), i0, i1); }
      else b.tri(tone(c, k % 3 ? 0 : 0.14), P(v, lift + 0.05), a, z);
    }
  });
}
const FLAME = 3, PUFF = 4;
const meteor = thing(5, 2.7, (r) => {
  r.part('rock', null, [0, MY, 0.3], (b) => { ball(b, LAVA, 0, 0, 0, 2.22, 1.88, 1.88, 2); crust(b, 2.34, 1.98); });
  r.part('face', null, [0, MY, 0.3], (b) => {
    for (const s of SIDES) {
      eye(b, s * 0.8, 0.4, 1.84, 0.6, { dx: -s * 0.22, dy: -0.16, pupil: 0.36, white: '#fff3b8' });
      box(b, '#4a1f34', s * 0.86, 0.95, 2.04, 1.45, 0.36, 0.5, [0.1, 0, s * 0.42]); box(b, LAVA, s * 0.86, 1.16, 2.02, 1.3, 0.09, 0.42, [0.1, 0, s * 0.42]);
    }
    ball(b, '#3d1028', 0, -0.7, 1.84, 1.0, 0.44, 0.3); ball(b, hot('#ff5a1c', 1.3), 0, -0.84, 1.96, 0.66, 0.24, 0.22);
    for (let i = 0; i < 5; i++) b.add(new THREE.ConeGeometry(0.15, 0.3, 4), '#fff6dc', [(i - 2) * 0.33, -0.5 + Math.abs(i - 2) * -0.03, 2.14], [Math.PI, 0, 0]); for (const s of SIDES) b.add(new THREE.ConeGeometry(0.15, 0.32, 4), '#fff6dc', [s * 0.42, -0.98, 2.1]);
  });
  for (let f = 0; f < FLAME; f++) r.part('f' + f, null, [0, MY, -0.2], (b) => { // 岩のふちから後ろへ流れる炎
    for (let i = 0; i < 7; i++) { const a = (i + f / FLAME) / 7 * TAU, x = Math.cos(a), y = Math.sin(a), l = 0.92 + 0.08 * hash(i + f * 9); tongue(b, hot(['#ff5a14', '#ff9a1f', '#ffd84a'][f], 1.25), [x * 1.95, y * 1.6, 0.8 - f * 0.3], [x * 3.3 * l, y * 2.6 * l + 0.04, 0.1 - f * 0.9 - hash(i) * 0.4], 0.66 - f * 0.04); }
  });
  r.part('tail', null, [0, MY, -1], (b) => { for (const [c, q, l, n] of [['#ff6a18', 1.75, 2.0, 9], ['#ffc83c', 1.2, 2.5, 7]]) b.add(new THREE.ConeGeometry(q, l, n, 1, true).rotateX(-Math.PI / 2), hot(c, 1.25), [0, 0.75, -l / 2], [0.35, 0, 0]); });
  for (let i = 0; i < PUFF; i++) r.part('p' + i, null, [0, MY, -2], (b) => { for (const [x, y, q] of [[0, 0, 0.6], [0.45, 0.25, 0.4], [-0.4, 0.2, 0.45]]) ball(b, (f) => (f % 5 ? SMOKE[(i + f) % 3] : '#e0885a'), x, y, 0, q, q, q, 0, [i, x, 0]); });
}, (o, t, { gap = 99 }) => {
  const wow = 1 - ease((gap - 18) / 30);
  o.rock.rotation.x = t * 2.6; o.rock.position.y = o.face.position.y = MY + 0.05 * wave(t * 9); o.face.rotation.z = 0.1 * wave(t * 3.1); o.face.rotation.x = 0.06 * wave(t * 5.2); o.face.scale.setScalar(1 + 0.08 * wow);
  for (let f = 0; f < FLAME; f++) { const k = o['f' + f], q = 0.97 + 0.03 * wave(t * (17 + f * 4) + f * 2); k.scale.set(q, q, 1 + 0.25 * wave(t * (13 + f * 5) + f)); k.rotation.z = 0.12 * wave(t * 4 + f * 2); }
  o.tail.scale.set(1, 1, 1 + 0.15 * wave(t * 19)); o.tail.rotation.z = 0.08 * wave(t * 7);
  for (let i = 0; i < PUFF; i++) { const p = (t * 1.1 + i / PUFF) % 1, a = i * 2.4 + 0.6, s = o['p' + i]; s.position.set(Math.cos(a) * 1.5 * (0.6 + 0.4 * p), MY + 1.1 + Math.sin(a) * 0.5 + 0.5 * p, -1.6 - 2 * p); s.scale.setScalar(Math.max(OFF, wave(p * Math.PI) * 1.1)); s.rotation.z = t + i; }
});

// ---- 3×3マスの隔壁 ----
const NAVY = '#2c3f92', PLATE = '#e6eaf7', BEAM = '#aab4d6', LAMP = hot('#ff8a2a', 1.5), FZ = 0.62;
const cellX = (c) => (c % 3 - 1) * W, cellY = (c) => (Math.floor(c / 3) + 0.5) * H;
const spot = (b, c, x, y, q, z = FZ + 0.03, n = 10) => b.add(new THREE.CircleGeometry(q, n), c, [x, y, z]);
const cross = (b, x, y, l, w) => { for (const s of SIDES) box(b, LAMP, x, y, FZ + 0.06, l, w, 0.16, [0, 0, s * Math.PI / 4]); };
const slats = (b, c, x0, x1, y0, y1, step, lean = 0) => { const q = (x) => Math.min(x1, Math.max(x0, x)); for (let x = x0 - lean; x < x1; x += step) b.quad(C(c), [q(x), y0, FZ - 0.06], [q(x + step / 2), y0, FZ - 0.06], [q(x + step / 2 + lean), y1, FZ - 0.06], [q(x + lean), y1, FZ - 0.06]); };
const FACE = [ // マスごとの絵（左下から右上へ）
  (b) => { slats(b, '#ffc62e', -1.3, 1.3, -0.95, -0.45, 0.52, 0.4); cross(b, 0, 0.25, 1.15, 0.24); },
  (b) => { for (let i = 0; i < 4; i++) box(b, i % 2 ? BEAM : '#ffffff', 0, -0.66 + i * 0.44, FZ, 2.2, 0.2, 0.2, [0.4, 0, 0]); },
  (b) => { for (const x of [-0.8, 0, 0.8]) { spot(b, '#16204e', x, 0.3, 0.33); spot(b, [LAMP, hot('#ffe27a', 1.3), hot('#ff7ab0', 1.3)][Math.round(x / 0.8) + 1], x, 0.3, 0.24, FZ + 0.06); } box(b, '#ffffff', 0, -0.48, FZ, 2.1, 0.3, 0.16); },
  (b) => { spot(b, '#ffffff', 0, 0, 0.92, FZ - 0.03, 14); spot(b, NAVY, 0, 0, 0.74, FZ, 14); },
  (b) => { for (const s of SIDES) { spot(b, '#ffffff', s * 0.52, 0.22, 0.4, FZ, 12); ball(b, '#ffb0c8', s * 1.0, -0.28, FZ, 0.17, 0.1, 0.05, 0); } box(b, '#16204e', 0, -0.5, FZ, 0.9, 0.34, 0.1); for (let i = 0; i < 4; i++) box(b, '#ffffff', -0.3 + i * 0.2, -0.5, FZ + 0.05, 0.13, 0.24, 0.08); },
  (b) => { cross(b, 0, 0, 1.7, 0.32); },
  (b) => { cross(b, -0.55, 0, 0.95, 0.22); for (let i = 0; i < 3; i++) box(b, '#ffffff', 0.72, -0.5 + i * 0.5, FZ, 0.85, 0.24, 0.16); },
  (b) => { for (const s of SIDES) for (let i = 0; i < 2; i++) { const x = s * (0.35 + i * 0.5); b.quad(C(i ? '#ffffff' : '#ffc62e'), [x, 0.7, FZ], [x + s * 0.28, 0.7, FZ], [x + s * 0.02, 0, FZ], [x - s * 0.26, 0, FZ]); b.quad(C(i ? '#ffffff' : '#ffc62e'), [x - s * 0.26, 0, FZ], [x + s * 0.02, 0, FZ], [x + s * 0.28, -0.7, FZ], [x, -0.7, FZ]); } },
  (b) => { slats(b, '#ffffff', -1.3, 1.3, -0.95, 0.95, 0.74, 0.6); spot(b, '#16204e', 0, 0, 0.62, FZ, 12); cross(b, 0, 0, 0.8, 0.2); },
];
const wall = thing(6.8, 4.05, (r) => {
  for (let c = 0; c < 9; c++) r.part('c' + c, null, [cellX(c), cellY(c), 0], (b) => {
    const R = (x, y, z) => [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]], odd = c % 2, inner = odd ? '#3a52b4' : NAVY;
    const join = (p, q, col) => { for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; b.quad(tone(col, [-0.12, 0, 0.3, 0][i]), p[i], p[j], q[j], q[i]); } };
    const back = R(1.66, 1.31, -FZ), side = R(1.66, 1.31, 0.4), rim = R(1.52, 1.17, FZ), lip = R(1.34, 0.99, FZ), low = R(1.3, 0.95, FZ - 0.1);
    join(back, side, BEAM); join(side, rim, BEAM); join(rim, lip, PLATE); join(lip, low, '#16204e'); b.quad(C(inner), ...low); b.quad(C(BEAM), ...back);
    for (const x of SIDES) for (const y of SIDES) spot(b, '#7d89b8', x * 1.42, y * 1.07, 0.07, FZ + 0.02, 5);
    FACE[c](b);
  });
  r.part('wheel', 'c3', [0, 0, FZ + 0.1], (b) => { b.add(new THREE.TorusGeometry(0.5, 0.09, 4, 12), '#ffc62e', [0, 0, 0.05]); for (let i = 0; i < 3; i++) box(b, '#ffe27a', 0, 0, 0.03, 0.98, 0.11, 0.08, [0, 0, i * Math.PI / 3]); });
  for (const s of SIDES) r.part(s < 0 ? 'e0' : 'e1', 'c4', [s * 0.52, 0.22, FZ + 0.03], (b) => { spot(b, '#150c34', 0, 0, 0.21, 0, 10); spot(b, '#ffffff', 0.07, 0.08, 0.07, 0.02, 6); });
}, (o, t) => {
  o.wheel.rotation.z = 1.2 * wave(t * 1.4);
  const x = 0.13 * wave(t * 2.3), y = 0.22 - 0.06 + 0.06 * wave(t * 1.7); o.e0.position.set(-0.52 + x, y, FZ + 0.03); o.e1.position.set(0.52 + x, y, FZ + 0.03); o.e0.scale.y = o.e1.scale.y = (t * 0.6) % 1 > 0.94 ? 0.15 : 1;
});
// 穴のふち（金色の棒を4本ずつ）と、奥からの光。どちらも霞に負けない
const EDGE = 0.26, DEEP = 1.5;
const light = (more) => new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, toneMapped: false, ...more });
let kit = null;
function gateKit() {
  const paint = (geo, f) => { const g = geo.toNonIndexed(), p = g.attributes.position, col = []; for (let i = 0; i < p.count; i++) col.push(...f(p.getX(i), p.getY(i), p.getZ(i), i).toArray()); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g; };
  const FC = ['#ffb41f', '#ffb41f', '#fff0a8', '#e08a10', '#ffd53a', '#d07a10'].map(C); // 箱の面：右・左・上（穴の側）・下・前・後
  const bar = paint(new THREE.BoxGeometry(1, EDGE, DEEP), (x, y, z, i) => FC[Math.floor(i / 6)]);
  const pos = [], col = [], put = (ps, cs) => { for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(...ps[k]); col.push(...C(cs[k]).toArray()); } };
  const R = (x, y, z) => [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]], a = R(0.7, 0.5, -0.6), z = R(W / 2 - 0.1, H / 2 - 0.1, -0.6), BRIGHT = '#ffe08a', MID = '#b87a18';
  put(a, [BRIGHT, BRIGHT, BRIGHT, BRIGHT]);
  for (let k = 0; k < 4; k++) { const j = (k + 1) % 4; put([a[k], a[j], z[j], z[k]], [BRIGHT, BRIGHT, MID, MID]); }
  const pack = () => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos.splice(0), 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col.splice(0), 3)); return g; }, glow = pack(), y = -EDGE / 2, f = FZ + 0.16;
  put([[-0.5, y, f], [0.5, y, f], [0.66, y - 0.7, f], [-0.66, y - 0.7, f]], ['#c07a10', '#c07a10', '#000000', '#000000']);
  return { bar, glow, halo: pack(), barMat: light(), glowMat: light({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }) };
}
// 棒の向き：穴の内側が上の面になるように回す。[となりのマスへの列, 段, 回転, 長さ]
const BARS = [[0, -1, 0, W], [1, 0, Math.PI / 2, H], [0, 1, Math.PI, W], [-1, 0, -Math.PI / 2, H]];
function gate() {
  kit ||= gateKit();
  const { group, update } = wall(), M = new THREE.Matrix4(), Z = new THREE.Vector3(0, 0, 1), q = new THREE.Quaternion(), p = V(0, 0, 0), s = V(1, 1, 1), tint = new THREE.Color();
  const cells = group.children.filter((o) => o.isBone), bars = new THREE.InstancedMesh(kit.bar, kit.barMat, 36), halo = new THREE.InstancedMesh(kit.halo, kit.glowMat, 36), glow = new THREE.InstancedMesh(kit.glow, kit.glowMat, 9);
  halo.instanceMatrix = bars.instanceMatrix;
  const ball = new THREE.Sphere(V(0, 4.05, 0), 7.5); bars.boundingSphere = glow.boundingSphere = halo.boundingSphere = ball; glow.renderOrder = halo.renderOrder = 2;
  bars.setColorAt(0, tint.set('#ffffff')); glow.setColorAt(0, tint); halo.instanceColor = bars.instanceColor; group.add(bars, glow, halo);
  const setHoles = (holes = []) => {
    const open = (c, x, y) => { const X = c % 3 + x, Y = Math.floor(c / 3) + y; return X >= 0 && X < 3 && Y >= 0 && Y < 3 && holes.includes(Y * 3 + X); };
    cells.forEach((o, c) => o.scale.setScalar(holes.includes(c) ? OFF : 1));
    bars.count = glow.count = 0;
    for (const c of holes) {
      glow.setMatrixAt(glow.count++, M.makeTranslation(cellX(c), cellY(c), 0));
      for (const [x, y, a, l] of BARS) if (!open(c, x, y)) { // となりも穴なら、あいだの棒は出さない
        p.set(cellX(c) + x * (W / 2 - EDGE / 2), cellY(c) + y * (H / 2 - EDGE / 2), 0.1); bars.setMatrixAt(bars.count++, M.compose(p, q.setFromAxisAngle(Z, a), s.set(l, 1, y ? 1 : 0.98)));
      }
    }
    halo.count = bars.count; bars.instanceMatrix.needsUpdate = glow.instanceMatrix.needsUpdate = true;
  };
  setHoles([]);
  return { group, setHoles, update(t, { gap = 99 } = {}) {
    update(t, { gap });
    for (let i = 0; i < bars.count; i++) bars.setColorAt(i, tint.setScalar(1.05 + 0.22 * wave(t * 9 - i * 1.6)));
    const k = (0.05 + 0.95 * ease((gap - 8) / 42)) * (0.94 + 0.06 * wave(t * 7)); for (let i = 0; i < glow.count; i++) glow.setColorAt(i, tint.setScalar(k)); // 近づいたら、向こうが見えるように弱める
    bars.instanceColor.needsUpdate = glow.instanceColor.needsUpdate = true;
  } };
}

export const solid = { spire1: spire(1), spire2: spire(2), spire3: spire(3), pipe, satellite, meteor, gate };
