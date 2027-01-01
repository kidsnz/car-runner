import * as THREE from 'three';
import { SIDES, ball, box, clamp, cyl, ease, eye, hash, hot, model, rings, tone } from '../tube/lab.js';

// 月の、性格と動きのある障害物。月面車＝黄〜橙、餅つきうさぎ＝桃と白、宇宙人＝黄緑、ロケット＝空色の鼻先に紅と白、円盤＝銀と紫
// 原点は、ふさぐマス全体の底のまん中、顔は +Z。gap が 30 を切ると、みんなこちらに気づく
const TAU = Math.PI * 2, C = (c) => new THREE.Color(c), sin = Math.sin, abs = Math.abs, mix = (a, b, k) => a + (b - a) * k;
const INK = '#2a1638', notice = (gap = 99) => ease((30 - gap) / 12);
/** 影を落とさず、見切れの判定を大きさに合わせる。see = 透ける面の材料 */
const finish = (make, y, radius, see) => { const s = new THREE.Sphere(new THREE.Vector3(0, y, 0), radius); return () => { const o = make(); o.group.traverse((m) => { if (!m.isMesh) return; m.castShadow = false; m.boundingSphere = s; if (see && m.material.transparent) m.material = see; }); return o; }; };
/** xy の点の列を、+Z 向きの平らな帯で結ぶ（口・まゆ） */
const stroke = (b, c, pts, z, w) => { for (let i = 0; i < pts.length - 1; i++) { const [x0, y0] = pts[i], [x1, y1] = pts[i + 1], l = Math.hypot(x1 - x0, y1 - y0); box(b, c, (x0 + x1) / 2, (y0 + y1) / 2, z, l + w * 0.6, w, 0.08, [0, 0, Math.atan2(y1 - y0, x1 - x0)]); } };

// ---- 月面車：網目の大タイヤと、運転席のロボット ----
const WHEELS = [['w0', -1, 1.2], ['w1', 1, 1.2], ['w2', -1, -1.2], ['w3', 1, -1.2]];
const rover = model((r) => {
  const Y = '#ffc21f', O = '#ff8a1a', CR = '#fff2d0', R = 0.76, W = 0.66;
  for (const [n, s, z] of WHEELS) r.part(n, null, [s * 1.2, R, z], (b) => {
    const N = 12, p = (k, x, q = R) => { const a = (k / N) * TAU; return [x, Math.cos(a) * q, sin(a) * q]; };
    for (let k = 0; k < N; k++) {
      for (const e of SIDES) { // 網目：ななめの帯を交差させる。すき間は本当に抜けている
        b.quad(C(e > 0 ? '#ffffff' : '#d9d4e6'), p(k, -e * W / 2), p(k + 0.36, -e * W / 2), p(k + 1.36, e * W / 2), p(k + 1, e * W / 2));
        const x = e * W / 2; b.quad(C('#fff8e6'), p(k, x), p(k + 1, x), p(k + 1, x - e * 0.11), p(k, x - e * 0.11)); b.quad(C(k % 2 ? '#e9e2f2' : '#c9c0da'), p(k, x), p(k + 1, x), p(k + 1, x, R - 0.15), p(k, x, R - 0.15));
      }
      if (k % 2) for (const e of SIDES) b.quad(C(O), p(k - 0.3, e * W * 0.44, 0.25), p(k + 0.3, e * W * 0.44, 0.25), p(k + 0.22, e * W * 0.44, R - 0.1), p(k - 0.22, e * W * 0.44, R - 0.1));
    }
    cyl(b, '#5b3a6e', 0, 0, 0, 0.42, 0.42, W * 0.7, 10, [0, 0, Math.PI / 2]); cyl(b, Y, 0, 0, 0, 0.25, 0.25, W * 1.04, 6, [0, 0, Math.PI / 2]);
  });
  r.part('body', null, [0, 0.86, 0], (b) => {
    box(b, Y, 0, 0.02, 0, 1.66, 0.42, 3.5); box(b, O, 0, -0.2, 0, 1.4, 0.16, 3.2); box(b, CR, 0, 0.26, 0.9, 1.5, 0.08, 1.5);
    box(b, O, 0, 0.02, 1.84, 1.72, 0.56, 0.24); for (const s of SIDES) { ball(b, '#ffffff', s * 0.55, 0.06, 1.95, 0.22, 0.22, 0.12); ball(b, hot('#fff08a', 1.5), s * 0.55, 0.06, 2.02, 0.15, 0.15, 0.07, 0); } for (let i = 0; i < 4; i++) box(b, '#8a3f10', (i - 1.5) * 0.15, 0.0, 1.97, 0.07, 0.3, 0.04);
    for (const s of SIDES) for (const z of [1.2, -1.2]) { box(b, Y, s * 1.2, 0.74, z, 0.72, 0.1, 0.85); box(b, O, s * 1.2, 0.58, z + 0.56, 0.72, 0.1, 0.5, [0.75, 0, 0]); box(b, O, s * 1.2, 0.58, z - 0.56, 0.72, 0.1, 0.5, [-0.75, 0, 0]); box(b, '#c9c0da', s * 0.86, 0.35, z, 0.1, 0.75, 0.12); } // 泥よけ
    box(b, O, 0, 0.72, -0.62, 1.15, 1.0, 0.2, [-0.12, 0, 0]); box(b, CR, 0, 0.74, -0.5, 0.9, 0.8, 0.1, [-0.12, 0, 0]); // 背もたれ
    box(b, '#b06ae0', 0, 0.45, -1.2, 1.2, 0.5, 0.8); ball(b, '#e6dcf7', -0.25, 0.82, -1.2, 0.36, 0.3, 0.34, 0); ball(b, '#c9b6ec', 0.32, 0.78, -1.1, 0.28, 0.25, 0.3, 0); // 集めた石
    cyl(b, '#e9e2f2', 1.2, 1.05, -1.2, 0.04, 0.05, 1.0, 5);
  });
  r.part('dish', 'body', [-1.15, 1.16, -0.75], (b) => { cyl(b, '#e9e2f2', 0, -0.25, -0.1, 0.05, 0.06, 0.6, 5); rings(b, [[[0, 0, 0], 0.02], [[0, 0, 0.05], 0.22], [[0, 0, 0.2], 0.42]], 8, (i, k) => (i ? (k % 2 ? CR : '#ffffff') : O), 'z'); ball(b, hot('#ffe14a', 1.4), 0, 0, 0.3, 0.09, 0.09, 0.09, 0); });
  r.part('flag', 'body', [1.2, 1.5, -1.2], (b) => { b.tri(C(O), [0, 0.1, 0], [0, -0.42, 0], [-0.62, -0.16, 0.15]); ball(b, '#ffe14a', 0, 0.06, 0, 0.09, 0.09, 0.09, 0); });
  r.part('bot', 'body', [0, 0.2, 0.1], (b) => { box(b, '#8fd0ff', 0, 0.28, 0, 0.72, 0.56, 0.5); box(b, '#ffffff', 0, 0.3, 0.26, 0.42, 0.3, 0.06); ball(b, '#ff5f93', -0.09, 0.32, 0.31, 0.06, 0.06, 0.04, 0); ball(b, '#ffc21f', 0.09, 0.32, 0.31, 0.06, 0.06, 0.04, 0); cyl(b, INK, 0, 0.6, 0, 0.14, 0.14, 0.12, 6); });
  r.part('wheel', 'body', [0, 0.66, 0.75], (b) => { b.add(new THREE.TorusGeometry(0.26, 0.05, 4, 9), INK, [0, 0, 0], [-0.9, 0, 0]); cyl(b, '#c9c0da', 0, -0.2, 0.12, 0.04, 0.04, 0.45, 5, [-0.5, 0, 0]); });
  r.part('head', 'bot', [0, 0.64, 0.03], (b) => {
    box(b, '#8fd0ff', 0, 0.36, 0, 1.16, 0.64, 0.7); box(b, '#b9e4ff', 0, 0.7, 0, 0.94, 0.08, 0.56); box(b, '#4b2a6b', 0, 0.35, 0.34, 0.98, 0.5, 0.08); for (const s of SIDES) cyl(b, O, s * 0.62, 0.36, 0, 0.17, 0.17, 0.12, 7, [0, 0, Math.PI / 2]);
    stroke(b, '#ffffff', [[-0.12, 0.17], [0, 0.13], [0.12, 0.17]], 0.4, 0.05);
  });
  for (const s of SIDES) { r.part(s < 0 ? 'e0' : 'e1', 'head', [s * 0.25, 0.42, 0.36], (b) => eye(b, 0, 0, 0, 0.2, { dx: -s * 0.25, dy: -0.1, pupil: 0.5 })); r.part(s < 0 ? 'a0' : 'a1', 'bot', [s * 0.42, 0.46, 0.05], (b) => { cyl(b, '#c9c0da', 0, -0.33, 0, 0.09, 0.09, 0.66, 5); ball(b, O, 0, -0.7, 0, 0.17, 0.17, 0.17, 0); }); }
}, (o, t, { gap }) => {
  const k = notice(gap), jolt = (q) => Math.max(0, sin(t * 6.3 + q)) ** 3 * 0.13 + 0.02 * abs(sin(t * 17 + q)), h = WHEELS.map(([n, , z], i) => { const y = jolt(i * 1.7 + z); o[n].position.y = 0.76 + y; o[n].rotation.x = -t * 7; return y; });
  o.body.position.y = 0.86 + (h[0] + h[1] + h[2] + h[3]) * 0.24; o.body.rotation.set((h[2] + h[3] - h[0] - h[1]) * 0.22, 0, (h[1] + h[3] - h[0] - h[2]) * 0.35);
  o.bot.position.y = 0.2 + 0.06 * abs(sin(t * 6.3 - 0.6)); o.head.rotation.set(0.07 * sin(t * 12.6), (1 - k) * 0.45 * sin(t * 1.9), 0.12 * sin(t * 6.3 - 1)); o.head.position.y = 0.64 + 0.06 * k;
  for (const [n, a, s] of [['e0', 'a0', -1], ['e1', 'a1', 1]]) { o[n].scale.setScalar(1 + 0.4 * k); o[a].rotation.set(mix(-1.0 + 0.16 * sin(t * 6 + s), 0, k), 0, s * mix(-0.25, 2.05 + 0.35 * sin(t * 21 + s), k)); }
  o.wheel.rotation.z = 0.5 * sin(t * 2.6); o.dish.rotation.y = 0.9 * sin(t * 1.3); o.flag.rotation.y = 0.5 * sin(t * 7);
});

// ---- 餅をつく月のうさぎ。大きな杵はいつも上の段、餅がびよーんと上下をつなぐ ----
const SPLASH = 4;
const rabbit = model((r) => {
  const W = '#ffffff', P = '#ff9cc4', D = '#ff6fa8', L = '#ffe3ee', S = '#eadff6';
  r.part('usu', null, [0.78, 0, 0.25], (b) => { rings(b, [[[0, 0, 0], 0.62], [[0, 0.16, 0], 0.66], [[0, 0.3, 0], 0.48], [[0, 0.5, 0], 0.5], [[0, 0.72, 0], 0.76], [[0, 1.12, 0], 0.8], [[0, 1.14, 0], 0.62], [[0, 0.95, 0], 0.5]], 10, (i, k) => (i === 4 ? (k % 2 ? D : '#ff82b5') : i > 4 ? '#ffd0e2' : i === 2 ? '#d94f8c' : k % 2 ? P : '#ffb0d0')); });
  r.part('mochi', 'usu', [0, 1.04, 0], (b) => {
    ball(b, (f) => (f % 4 ? W : '#fff4f8'), 0, 0.06, 0, 0.66, 0.34, 0.66); for (let i = 0; i < 3; i++) ball(b, W, [-0.5, 0.15, 0.58][i], -0.14, [0.52, 0.72, 0.42][i], 0.19, [0.26, 0.36, 0.22][i], 0.13, 0);
    for (const s of SIDES) { ball(b, INK, s * 0.2, 0.08, 0.62, 0.05, 0.075, 0.05, 0); ball(b, D, s * 0.36, -0.02, 0.55, 0.09, 0.05, 0.05, 0); } stroke(b, INK, [[-0.07, 0.0], [0, -0.04], [0.07, 0.0]], 0.66, 0.035);
  });
  r.part('m1', null, [0.7, 2, 0.25]); r.part('m2', null, [0.5, 2.8, 0.25]);
  r.part('kine', null, [0, 4.3, 0.1], (b) => { // 杵。まん中から柄が下りる
    rings(b, [[[-1.44, 0, 0], 0.02], [[-1.44, 0, 0], 0.66], [[-1.37, 0, 0], 0.8], [[-1.12, 0, 0], 0.84], [[-0.86, 0, 0], 0.84], [[-0.4, 0, 0], 0.72], [[0.4, 0, 0], 0.72], [[0.86, 0, 0], 0.84], [[1.12, 0, 0], 0.84], [[1.37, 0, 0], 0.8], [[1.44, 0, 0], 0.66], [[1.44, 0, 0], 0.02]], 10, (i, k) => (i === 3 || i === 7 ? (k % 2 ? W : L) : i < 1 || i > 9 ? L : i === 5 ? (k % 2 ? '#ffc0d8' : '#ffb0d0') : k % 2 ? D : '#ff82b5'), 'x');
    cyl(b, '#ffe1b8', -0.42, -1.25, 0.05, 0.13, 0.15, 1.5, 7, [0, 0, -0.12]);
    ball(b, W, 0.5, -0.62, 0.05, 0.62, 0.36, 0.72); ball(b, W, 0.95, -0.66, 0.3, 0.28, 0.36, 0.28, 0); ball(b, W, 0.1, -0.66, 0.35, 0.22, 0.32, 0.22, 0);
  });
  r.tube([['mochi', [0, 0.2, 0], 0.52, 0.48], ['m1', [0, 0, 0], 0.3, 0.28], ['m2', [0, 0, 0], 0.24, 0.24], ['kine', [0.5, -0.72, 0.05], 0.46, 0.46]], 8, (i, k) => (k % 2 ? W : '#fff0f6'));
  r.part('body', null, [-0.68, 0.1, 0], (b) => {
    ball(b, (f) => (f % 9 ? W : '#f6f0ff'), 0, 0.72, 0, 0.78, 0.74, 0.7, 2); ball(b, L, 0, 0.66, 0.34, 0.52, 0.5, 0.42); for (const s of SIDES) { ball(b, W, s * 0.4, 0.06, 0.4, 0.3, 0.17, 0.48); ball(b, P, s * 0.4, 0.07, 0.82, 0.16, 0.1, 0.08, 0); }
    ball(b, W, -0.5, 0.45, -0.55, 0.28, 0.28, 0.28, 0); box(b, D, 0, 1.18, 0.02, 1.06, 0.13, 0.96);
  });
  r.part('head', 'body', [0, 1.3, 0.1], (b) => {
    ball(b, W, 0, 0.4, 0, 0.7, 0.55, 0.6, 2); ball(b, '#fff6fa', 0, 0.24, 0.48, 0.3, 0.2, 0.2); ball(b, D, 0, 0.35, 0.67, 0.09, 0.065, 0.06, 0);
    for (const s of SIDES) { ball(b, P, s * 0.46, 0.25, 0.42, 0.16, 0.1, 0.08); stroke(b, INK, [[0, 0.24], [s * 0.1, 0.18], [s * 0.19, 0.23]], 0.67, 0.04); } box(b, W, 0, 0.11, 0.62, 0.15, 0.14, 0.06);
    b.add(new THREE.TorusGeometry(0.6, 0.085, 5, 12).rotateX(Math.PI / 2), (f) => (Math.floor(f / 2) % 2 ? D : '#ffd0e2'), [0, 0.66, 0], [0.12, 0, 0], [1, 1, 0.9]); // ねじりはちまき
  });
  for (const s of SIDES) {
    const q = s < 0 ? '0' : '1'; r.part('e' + q, 'head', [s * 0.27, 0.44, 0.52], (b) => { ball(b, INK, 0, 0, 0, 0.11, 0.15, 0.08); ball(b, W, 0.035, 0.06, 0.07, 0.04, 0.05, 0.02, 0); });
    r.part('ear' + q, 'head', [s * 0.27, 0.82, -0.05]); r.part('tip' + q, 'ear' + q, [0, 0.55, 0]);
    r.tube([['ear' + q, [0, -0.1, 0], 0.15, 0.1], ['ear' + q, [0, 0.25, 0], 0.22, 0.11], ['tip' + q, [0, 0, 0], 0.22, 0.1], ['tip' + q, [0, 0.35, 0], 0.15, 0.08], ['tip' + q, [0, 0.52, 0], 0.01, 0.01]], 8, (i, k) => (k === 1 || k === 2 ? P : W));
    r.part('paw' + q, 'kine', [-0.5 + s * 0.05, -1.62 + s * 0.22, 0.12], (b) => ball(b, W, 0, 0, 0.05, 0.22, 0.2, 0.22, 0));
    r.tube([['body', [s * 0.5, 1.0, 0.1], 0.2, 0.2], ['paw' + q, [0, 0, 0], 0.15, 0.15]], 6, (i, k) => (k % 2 ? W : S));
  }
  for (let i = 0; i < SPLASH; i++) r.part('p' + i, null, [0.78, 1.2, 0.3], (b) => ball(b, i % 2 ? W : L, 0, 0, 0, 0.13, 0.13, 0.13, 0));
}, (o, t, { gap }) => {
  const k = notice(gap), p = (t * 0.85) % 1, up = p < 0.62 ? ease(p / 0.62) : 1 - ease((p - 0.62) / 0.16), hit = p > 0.78 ? sin(((p - 0.78) / 0.22) * Math.PI * 3) * (1 - (p - 0.78) / 0.22) : 0, y = mix(3.95, 4.42, up) + hit * 0.06, lean = mix(-0.1, 0.09, up) + 0.03 * sin(t * 9);
  o.kine.position.set(0.02 * sin(t * 9), y, 0.1); o.kine.rotation.z = lean;
  o.mochi.scale.set(1 + 0.16 * hit, 1 - 0.3 * hit + 0.14 * up, 1 + 0.16 * hit); o.usu.scale.set(1 + 0.03 * hit, 1 - 0.05 * hit, 1 + 0.03 * hit);
  const a = 1.25, z = y - 0.72, w = 0.09 * sin(t * 11); for (const [n, q, d] of [['m1', 0.36, 1], ['m2', 0.7, -1]]) { o[n].position.set(mix(0.78, 0.52, q) + w * d * up, mix(a, z, q), 0.3); o[n].scale.setScalar(1.35 - 0.5 * up + 0.12 * hit); }
  o.body.scale.set(1 + 0.05 * (1 - up), 1 - 0.07 * (1 - up), 1 + 0.05 * (1 - up)); o.body.rotation.z = -0.05 + 0.1 * (1 - up); o.head.rotation.set(-0.16 * up * (1 - k), 0.25 * (1 - k) * sin(t * 1.1), 0.08 * sin(t * 5.3));
  const shut = (p > 0.72 && p < 0.92 && k < 0.5) ? 0.15 : 1; for (const [q, s] of [['0', -1], ['1', 1]]) { o['e' + q].scale.set(1 + 0.35 * k, shut * (1 + 0.5 * k), 1); o['ear' + q].rotation.set(-0.25 - 0.1 * up, 0, -s * (0.26 + 0.1 * sin(t * 5.3 + s) - 0.16 * k)); o['tip' + q].rotation.set(0.35 * (1 - up), 0, -s * (0.3 * (1 - k) + 0.22 * sin(t * 5.3 - 1))); }
  for (let i = 0; i < SPLASH; i++) { const q = clamp((p - 0.78) / 0.22), c = (i / SPLASH) * TAU + 0.5, d = o['p' + i]; d.position.set(0.78 + Math.cos(c) * 0.68 * q, 1.2 + 2.6 * q - 3.0 * q * q, 0.35 + sin(c) * 0.6 * q); d.scale.setScalar(q > 0 && q < 1 ? 1.1 - q * 0.5 : 0.001); }
});

// ---- ぷるぷるの宇宙人。近づくと目が飛び出す ----
const EYES = [['e0', 0, 1.22, 0.72, 0.45, 0, 1.5, 1.2], ['e1', -0.74, 1.0, 0.55, 0.3, -1.06, 1.5, 0.95], ['e2', 0.74, 1.0, 0.55, 0.3, 1.06, 1.5, 0.95]], LEGS = 5; // 名前・ふだんの x,y,z・大きさ・飛び出た x,y,z
const alien = model((r) => {
  const G = '#b4f53a', H = '#dcff74', M = '#86d92a', D = '#4fae2a', V = '#9a4be0';
  r.part('body', null, [0, 0.36, 0], (b) => {
    rings(b, [[1.84, 0.01], [1.79, 0.36], [1.6, 0.74], [1.2, 1.06], [0.7, 1.28], [0.28, 1.42], [0.02, 1.34], [-0.06, 0.9], [-0.02, 0.01]].map(([y, q]) => [[0, y, 0], q, q * 0.68]), 14, (i, k) => (i < 2 ? H : i > 5 ? D : i === 5 ? M : (i * 3 + k * 2) % 7 === 0 ? H : (i + k) % 3 ? G : '#a6ea30'));
    for (const [x, y, z, q] of [[-1.02, 0.42, 0.58, 0.15], [1.05, 0.5, 0.55, 0.18], [-0.8, 0.2, 0.8, 0.09], [0.52, 1.56, 0.3, 0.12], [-0.42, 1.62, 0.28, 0.09]]) ball(b, V, x, y, z, q, q, q * 0.5, 0);
    for (const s of SIDES) ball(b, '#ff8fb8', s * 0.62, 0.52, 0.85, 0.17, 0.1, 0.06);
  });
  r.part('grin', 'body', [0, 0.46, 0.94], (b) => { stroke(b, INK, [[-0.36, 0.1], [-0.2, -0.02], [0, -0.06], [0.2, -0.02], [0.36, 0.1]], 0, 0.09); box(b, '#ffffff', 0.14, -0.13, 0.02, 0.16, 0.16, 0.06); });
  r.part('oh', 'body', [0, 0.42, 0.93], (b) => { ball(b, INK, 0, 0, 0, 0.3, 0.34, 0.1); ball(b, '#ff5f93', 0, -0.14, 0.07, 0.19, 0.14, 0.06, 0); });
  for (const [n, x, y, z, q] of EYES) {
    r.part(n, 'body', [x, y, z], (b) => eye(b, 0, 0, 0, q, { dx: -Math.sign(x) * 0.25, dy: -0.15, pupil: 0.48 }));
    r.part(n + 'lid', n, [0, 0, 0], (b) => b.add(new THREE.SphereGeometry(q * 1.1, 8, 3, 0, TAU, 0, Math.PI * 0.5), (f) => (f % 3 ? M : '#98e234'), [0, 0, -0.02], [0, 0, 0], [1, 1, 0.68]));
    r.tube([['body', [x * 0.8, y - 0.1, z - 0.35], q * 0.6, q * 0.6], [n, [0, -q * 0.1, -q * 0.35], q * 0.45, q * 0.45]], 6, (i, k) => (k % 2 ? G : M), Math.abs(x) > 1 ? 'x' : 'z');
  }
  for (const s of SIDES) {
    const q = s < 0 ? '0' : '1'; r.part('t' + q, 'body', [s * 0.62, 2.02, 0], (b) => { ball(b, hot('#ffe14a', 1.3), 0, 0, 0, 0.17); });
    r.tube([['body', [s * 0.3, 1.66, 0], 0.1, 0.1], ['t' + q, [-s * 0.1, -0.1, 0], 0.05, 0.05]], 5, M);
    r.part('a' + q, 'body', [s * 1.06, 0.66, 0.2], (b) => { cyl(b, M, s * 0.18, 0, 0, 0.1, 0.16, 0.45, 6, [0, 0, -s * Math.PI / 2]); for (let i = -1; i < 2; i++) ball(b, H, s * 0.42, i * 0.11, 0.02, 0.1, 0.07, 0.07, 0); });
  }
  for (let i = 0; i < LEGS; i++) r.part('l' + i, 'body', [(i - 2) * 0.5, 0.04, i % 2 ? 0.3 : -0.1], (b) => { b.add(new THREE.ConeGeometry(0.22, 0.4, 6), i % 2 ? G : M, [0, -0.14, 0], [Math.PI, 0, 0]); ball(b, H, 0, -0.27, 0, 0.11, 0.09, 0.11, 0); });
}, (o, t, { gap }) => {
  const k = notice(gap), pop = k * (1 + 0.1 * sin(t * 24)), j = 0.055 * sin(t * 8.5) + 0.03 * k * sin(t * 31), sy = 1 + j;
  o.body.position.set(0, 0.37 + 0.05 * sin(t * 2.6), 0); o.body.scale.set(1 - j * 0.7, sy, 1 - j * 0.7); o.body.rotation.set(0.05 * sin(t * 4.1), 0.12 * (1 - k) * sin(t * 1.3), 0.06 * sin(t * 3.4));
  EYES.forEach(([n, x, y, z, , X, Y, Z], i) => {
    o[n].position.set(mix(x, X, pop), mix(y, Y, pop) + 0.03 * sin(t * 8.5 + i * 2), mix(z, Z, pop)); o[n].scale.setScalar(1 + 0.2 * k); o[n].rotation.set(0, (1 - k) * 0.35 * sin(t * 1.7 + i), k * 0.15 * sin(t * 26 + i));
    const blink = (t * 0.45 + i * 0.13) % 1 > 0.94 ? 1 : 0; o[n + 'lid'].rotation.x = mix(0.05 + 0.25 * (i % 2) + blink, -1.35, k);
  });
  o.grin.scale.setScalar(k < 0.4 ? 1 : 0.001); o.oh.scale.setScalar(k < 0.4 ? 0.001 : 0.75 + 0.35 * k + 0.08 * sin(t * 24));
  for (const [q, s] of [['0', -1], ['1', 1]]) { o['t' + q].position.set(s * (0.62 + 0.14 * k) + 0.07 * sin(t * 6 + s), 1.92 + 0.05 * sin(t * 8.5 + 1), 0.05 * sin(t * 5)); o['a' + q].rotation.z = s * (mix(-0.35 + 0.25 * sin(t * 4 + s), 0.95 + 0.35 * sin(t * 25), k)); }
  for (let i = 0; i < LEGS; i++) o['l' + i].rotation.set(0.3 * sin(t * 5 + i * 1.3), 0, 0.35 * sin(t * 4.3 + i * 1.9));
});

// ---- 怒ったロケット。先がこちら ----
const HULL = [[2.72, 0.01], [2.66, 0.26], [2.42, 0.54], [2.02, 0.84], [1.5, 1.08], [0.95, 1.2], [0.45, 1.22], [0.05, 1.2], [-0.35, 1.14], [-0.75, 1.03], [-1.15, 0.86], [-1.4, 0.7]], FLAME = [['f0', 1, '#ff7a1a', 1], ['f1', 0.72, '#ffd23a', 1.3], ['f2', 0.42, '#fff6c8', 1.4]];
const rocket = model((r) => {
  const R = '#ff3148', W = '#ffffff', K = '#c4183a', Y = '#ffd23a';
  r.part('body', null, [0, 1.35, 0], (b) => {
    rings(b, HULL.map(([z, q]) => [[0, 0, z], q]), 14, (i, k) => (i < 1 ? Y : i < 4 ? (k % 2 ? '#58b7ff' : '#79c8ff') : i === 4 ? Y : i === 6 || i === 8 ? (k % 2 ? R : '#ff4a5c') : k % 2 ? W : '#f0eafa'), 'z');
    rings(b, [[[0, 0, -1.35], 0.62], [[0, 0, -1.75], 0.84], [[0, 0, -1.72], 0.6]], 10, (i, k) => (i ? '#5b3a6e' : k % 2 ? '#d9d4e6' : '#b9aecb'), 'z');
    for (let i = 0; i < 4; i++) { // ななめ4枚の羽。四すみまで届く
      const sx = i % 2 ? 1 : -1, sy = i < 2 ? 1 : -1, n = [-sy * 0.07, sx * 0.07], p = (x, y, z, e) => [sx * x + n[0] * e, sy * y + n[1] * e, z];
      for (const e of SIDES) { b.quad(C(e > 0 ? R : K), p(0.8, 0.66, 0.35, e), p(1.42, 1.1, -0.75, e), p(1.42, 1.1, -1.75, e), p(0.7, 0.55, -1.15, e)); b.tri(C(Y), p(1.28, 0.97, -0.42, e * 1.25), p(1.45, 1.12, -0.75, e * 1.25), p(1.45, 1.12, -1.8, e * 1.25)); }
      b.quad(C('#ffe88a'), p(0.8, 0.66, 0.35, 1), p(0.8, 0.66, 0.35, -1), p(1.42, 1.1, -0.75, -1), p(1.42, 1.1, -0.75, 1));
    }
    for (const s of SIDES) { cyl(b, Y, s * 1.16, 0.1, 0.45, 0.3, 0.3, 0.14, 9, [0, 0, Math.PI / 2]); cyl(b, '#8fd0ff', s * 1.18, 0.1, 0.45, 0.2, 0.2, 0.16, 9, [0, 0, Math.PI / 2]); }
  });
  for (const s of SIDES) { r.part(s < 0 ? 'e0' : 'e1', 'body', [s * 0.4, 0.3, 2.36], (b) => eye(b, 0, 0, 0, 0.36, { dx: -s * 0.3, dy: -0.12, pupil: 0.42 })); r.part(s < 0 ? 'b0' : 'b1', 'body', [s * 0.45, 0.62, 2.5], (b) => box(b, INK, 0, 0, 0, 0.86, 0.2, 0.26, [0, 0, s * 0.42])); }
  r.part('jaw', 'body', [0, -0.36, 2.44], (b) => { box(b, INK, 0, 0, 0, 0.86, 0.34, 0.3); for (const q of SIDES) for (let i = 0; i < 4; i++) box(b, W, (i - 1.5) * 0.19, q * 0.075, 0.15, 0.16, 0.12, 0.05); for (const s of SIDES) box(b, INK, s * 0.47, -0.1, -0.02, 0.24, 0.13, 0.26, [0, 0, -s * 0.7]); });
  for (const [n, q, c, h] of FLAME) r.part(n, 'body', [0, 0, -1.65], (b) => { const N = 9, p = (k, w, z) => { const a = (k / N) * TAU; return [Math.cos(a) * w * q, sin(a) * w * q, z * (1.3 - q * 0.25)]; }; for (let k = 0; k < N; k++) { b.quad(hot(c, h), p(k, 0.72, 0), p(k + 1, 0.72, 0), p(k + 1, 0.95, -0.42), p(k, 0.95, -0.42)); b.tri(hot(k % 2 ? c : tone(c, 0.18), h), p(k, 0.95, -0.42), p(k + 1, 0.95, -0.42), p(k + 0.5, k % 2 ? 1.28 : 0.95, -0.82)); } });
}, (o, t, { gap }) => {
  const k = notice(gap * 0.55), s = sin(t * 47); o.body.position.set(0.02 * sin(t * 39), 1.35 + 0.025 * s, 0); o.body.rotation.set(0.02 * sin(t * 7), 0.03 * sin(t * 5), 0.06 * sin(t * 4.2)); o.body.scale.set(1 + 0.015 * s, 1 - 0.015 * s, 1);
  FLAME.forEach(([n], i) => { const q = 0.9 + 0.12 * sin(t * 33 + i * 2) + 0.06 * sin(t * 57 + i); o[n].scale.set(0.97 + 0.07 * sin(t * 41 + i), 0.97 + 0.07 * sin(t * 37 + i * 3), q); o[n].rotation.z = t * (i % 2 ? -5 : 6); });
  o.jaw.scale.set(1 + 0.1 * k, 1 + 0.55 * k + 0.1 * sin(t * 30) * (0.3 + k), 1); for (const [q, d] of [['0', -1], ['1', 1]]) { o['b' + q].position.y = 0.62 - 0.05 * abs(sin(t * 9)) - 0.03 * k; o['b' + q].rotation.z = d * 0.07 * sin(t * 9); o['e' + q].scale.setScalar(1 + 0.1 * k + 0.03 * s); }
});

// ---- 円盤。下の2段は吸い上げる光の柱 ----
const RINGS = 4, ROCKS = 4, TOP = 5.75, wide = (y) => mix(1.56, 1.3, clamp(y / TOP));
const beam = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.46, depthWrite: false, side: THREE.DoubleSide });
const ufo = model((r) => {
  const V = '#a45cff', U = '#7a35d8', S = '#f2f0ff', G = '#c3bedb', G1 = '#b4f53a';
  r.part('beam', null, [0, 0, 0], (b, g) => {
    const N = 16, M = 5; rings(g, Array.from({ length: M + 1 }, (_, i) => { const y = 0.04 + (TOP - 0.04) * (i / M); return [[0, y, 0], wide(y)]; }), N, (i, k) => (k % 4 === 0 ? '#f6d8ff' : k % 2 ? '#c27bff' : '#a855ff'));
    for (let k = 0; k < N; k++) { const p = (q, w, y) => { const a = (q / N) * TAU; return [Math.cos(a) * w, y, sin(a) * w]; }; b.quad(hot(k % 2 ? '#f3c4ff' : '#c77dff', 1.15), p(k, 1.34, 0.05), p(k + 1, 1.34, 0.05), p(k + 1, 1.58, 0.05), p(k, 1.58, 0.05)); }
  });
  for (let i = 0; i < RINGS; i++) r.part('r' + i, 'beam', [0, i, 0], (b) => rings(b, [[[0, -0.09, 0], 0.97], [[0, 0, 0], 1.02], [[0, 0.09, 0], 0.97]], 14, (j, k) => hot(k % 7 === 0 ? '#ffffff' : j ? '#f3b4ff' : '#d88aff', 1.15)));
  for (let i = 0; i < ROCKS; i++) r.part('k' + i, null, [0, 1, 0], (b) => { ball(b, (f) => ['#e9e6f5', '#c8c4dc', '#ffffff'][f % 3], 0, 0, 0, 0.3, 0.25, 0.28, 0); ball(b, (f) => ['#d6d2e8', '#b5b0cc'][f % 2], 0.16, 0.1, 0.05, 0.19, 0.17, 0.2, 0); });
  // 牛
  r.part('cow', null, [0, 2, 0], (b) => {
    box(b, '#ffffff', 0, 0, 0, 1.15, 0.66, 0.62); for (const [x, y, z, w, h, d] of [[0.3, 0.14, 0, 0.36, 0.42, 0.66], [-0.24, -0.1, 0.05, 0.3, 0.3, 0.6], [-0.42, 0.24, 0, 0.3, 0.22, 0.66]]) box(b, INK, x, y, z, w, h, d); ball(b, '#ff9cc4', 0.22, -0.36, 0, 0.2, 0.13, 0.2, 0);
    cyl(b, '#ffffff', 0.66, 0.1, 0, 0.03, 0.04, 0.5, 4, [0, 0, -0.9]); ball(b, INK, 0.88, 0.24, 0, 0.1, 0.1, 0.1, 0);
  });
  r.part('moo', 'cow', [-0.62, 0.26, 0.16], (b) => { box(b, '#ffffff', 0, 0.06, 0, 0.5, 0.5, 0.46); box(b, INK, 0.16, 0.16, 0, 0.2, 0.32, 0.48); box(b, '#ff9cc4', -0.02, -0.14, 0.2, 0.56, 0.26, 0.28); for (const s of SIDES) { ball(b, INK, -0.02 + s * 0.13, -0.12, 0.35, 0.04, 0.05, 0.03, 0); eye(b, s * 0.15, 0.15, 0.23, 0.12, { dy: 0.1, pupil: 0.5 }); b.add(new THREE.ConeGeometry(0.07, 0.2, 4), '#ffe1a0', [s * 0.18, 0.4, 0]); box(b, '#ffd0e2', s * 0.34, 0.2, 0, 0.2, 0.11, 0.08, [0, 0, s * 0.3]); } });
  for (const [n, x] of [['h0', -0.4], ['h1', 0.4]]) r.part(n, 'cow', [x, -0.3, 0], (b) => { for (const s of SIDES) { box(b, '#ffffff', 0, -0.2, s * 0.2, 0.15, 0.4, 0.15); box(b, INK, 0, -0.43, s * 0.2, 0.17, 0.12, 0.17); } });
  r.part('sau', null, [0, 6.42, 0], (b, g) => {
    rings(b, [[-0.66, 0.9], [-0.74, 1.3], [-0.5, 1.4], [-0.22, 1.52], [-0.08, 1.58], [0.1, 1.58], [0.24, 1.46], [0.5, 1.06], [0.62, 0.92], [0.72, 0.84], [0.66, 0.1]].map(([y, q]) => [[0, y, 0], q]), 16, (i, k) => (i === 0 ? hot('#f6d8ff', 1.3) : i === 1 ? U : i === 2 ? (k % 2 ? V : '#8f48ee') : i === 3 || i === 4 || i === 5 ? (i === 4 ? U : S) : i === 6 ? (k % 2 ? S : G) : i === 7 ? V : i === 8 ? '#ffe14a' : U));
    g.add(new THREE.SphereGeometry(0.84, 12, 4, 0, TAU, 0, Math.PI / 2), (f) => (f % 9 === 2 ? '#ffffff' : '#c9e4ff'), [0, 0.68, 0], [0, 0, 0], [1, 1.1, 1]);
  });
  r.part('rim', 'sau', [0, 0.01, 0], (b) => { for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; ball(b, hot(['#ffe14a', '#ff8fd0'][i % 2], 1.35), Math.cos(a) * 1.5, 0, sin(a) * 1.5, 0.15, 0.15, 0.15, 0); } });
  r.part('et', 'sau', [0, 0.66, 0.05], (b) => {
    ball(b, (f) => (f % 3 ? G1 : '#dcff74'), 0, 0.4, 0, 0.56, 0.4, 0.46); stroke(b, INK, [[-0.2, 0.24], [0, 0.17], [0.2, 0.24]], 0.44, 0.06); for (const s of SIDES) { eye(b, s * 0.22, 0.45, 0.38, 0.2, { dx: -s * 0.15, dy: -0.35, pupil: 0.5 }); }
  });
}, (o, t, { gap }) => {
  const k = notice(gap); o.sau.position.y = 6.42 + 0.05 * sin(t * 2.2); o.sau.rotation.set(0.05 * sin(t * 1.7), 0, 0.07 * sin(t * 2.3)); o.rim.rotation.y = t * 2.4; o.et.rotation.set(0.22 * k, 0.4 * (1 - k) * sin(t * 1.4), 0.12 * sin(t * (3 + 9 * (k > 0.5)))); o.et.position.y = 0.66 + 0.04 * abs(sin(t * 9)) * k;
  o.beam.rotation.y = t * 0.9; const s = 1 + 0.015 * sin(t * 13); o.beam.scale.set(s, 1, s);
  for (let i = 0; i < RINGS; i++) { const y = ((t * 0.42 + i / RINGS) % 1) * 5.3 + 0.15, w = wide(y) * 1.0; o['r' + i].position.y = y; o['r' + i].scale.set(w, 1.1, w); }
  for (let i = 0; i < ROCKS; i++) { const p = (t * 0.3 + i / ROCKS) % 1, a = t * 1.6 + i * 2.1, y = 0.3 + p * 5.1, w = (wide(y) - 0.42) * (0.75 + 0.25 * hash(i)), e = o['k' + i]; e.position.set(Math.cos(a) * w, y, sin(a) * w); e.rotation.set(t * 2 + i, t * 1.3, i); e.scale.setScalar(ease(p * 8) * ease((1 - p) * 6) * (0.85 + 0.45 * hash(i + 3))); }
  o.cow.position.set(0.1 * sin(t * 1.3), 2.55 + 0.45 * sin(t * 1.1), 0.25); o.cow.rotation.set(0.2 * sin(t * 1.7), 0.5 * sin(t * 0.8), 0.35 * sin(t * 1.25)); o.cow.scale.setScalar(1.4); o.moo.rotation.set(0, 0.35 + 0.3 * sin(t * 2), 0.15 * sin(t * 4)); o.h0.rotation.z = 0.7 * sin(t * 11); o.h1.rotation.z = -0.7 * sin(t * 11 + 0.6);
});

export const lively = { rover: finish(rover, 1.3, 3), rabbit: finish(rabbit, 2.7, 3.6), alien: finish(alien, 1.35, 2.4), rocket: finish(rocket, 1.35, 3.6), ufo: finish(ufo, 4, 5, beam) };
