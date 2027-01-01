import * as THREE from 'three';
import { SIDES, ball, box, cyl, hash, hot, model, rings, tone } from '../tube/lab.js';
import { C, TAU, rock, spine } from './props.js';

// 海の中の障害物。暗い青の中で、自分で光って見える。クラゲ＝桃〜紫、ウニ＝紫に黄色い目、タコの足＝朱に桃色の吸盤
const wave = Math.sin, SAND = ['#ffe6b0', '#f2cf94', '#ffd9a0'], DUST = 6;
/** 砂の盛り上がり（半径 q）と、ただよう砂けむり */
function sand(r, q, high = 0.16, col = SAND) {
  r.part('sand', null, [0, 0, 0], (b) => { const n = 16, p = (k, s, y) => { const a = ((k % n) / n) * TAU, j = 1 + 0.14 * hash(k % n); return [Math.cos(a) * q * s * j, y, Math.sin(a) * q * s * j]; }, h = (k) => high * (0.6 + 0.8 * hash((k % n) + 5)); for (let k = 0; k < n; k++) { b.quad(C(col[k % 3]), p(k, 1, 0.02), p(k + 1, 1, 0.02), p(k + 1, 0.78, h(k + 1)), p(k, 0.78, h(k))); b.quad(C(tone(col[(k + 1) % 3], -0.12)), p(k, 0.78, h(k)), p(k + 1, 0.78, h(k + 1)), p(k + 1, 0.45, 0.04), p(k, 0.45, 0.04)); } });
  for (let i = 0; i < DUST; i++) r.part('u' + i, null, [0, 0, 0], (b) => { ball(b, col[i % 3], 0, 0, 0, 0.2, 0.15, 0.2, 0, [i, i, 0]); ball(b, tone(col[i % 3], 0.3), 0.17, 0.08, 0.04, 0.12, 0.1, 0.12, 0, [0, i, 0]); });
}
function dust(o, t, q) { for (let i = 0; i < DUST; i++) { const p = (t * 0.6 + i / DUST) % 1, a = i * 2.4 + 0.5, u = o['u' + i]; u.position.set(Math.cos(a) * q * (0.75 + 0.4 * p), 0.08 + 0.4 * p, Math.sin(a) * q * (0.75 + 0.4 * p)); u.scale.setScalar(0.25 + 1.1 * wave(Math.PI * p)); u.rotation.y = t + i; } }

// ---- 光るクラゲ ----
const ARMS = 8, LONG = 3;
const jelly = model((r) => {
  r.part('glow', null, [0, 0, 0], (b) => { for (let k = 0; k < 18; k++) { const p = (q, s) => { const a = (q / 18) * TAU; return [Math.cos(a) * s, 0.03, Math.sin(a) * s]; }; b.quad(hot(k % 2 ? '#ff8ae0' : '#c58aff', 1.1), p(k, 0.78), p(k + 1, 0.78), p(k + 1, 0.95), p(k, 0.95)); } }); // 底に落ちる光の輪
  r.part('bell', null, [0, 1.15, 0], (b, g) => {
    const L = [[0.01, 0.72], [0.36, 0.67], [0.66, 0.48], [0.86, 0.2], [0.92, -0.04], [0.84, -0.14]];
    rings(g, L.map(([q, y]) => [[0, y, 0], q]), 16, (i, k) => hot(i === 4 ? '#ffd0f4' : k % 4 === 0 ? '#ffb0ec' : ['#ff9ae6', '#ff6fd0', '#e860e0', '#b05cff'][i], 1.15));
    ball(b, (f) => hot(f % 3 ? '#ff5cc0' : '#ffa0dc', 1.3), 0, 0.2, 0, 0.5, 0.34, 0.5, 1); // 中の光
    for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; ball(b, hot(k % 2 ? '#fff0a0' : '#ffffff', 1.3), Math.cos(a) * 0.9, -0.09, Math.sin(a) * 0.9, 0.07, 0.07, 0.07, 0); } // ふちの光の粒
    for (let k = 0; k < 7; k++) { const a = k * 0.9 + 0.5; ball(b, hot('#ffe9ff', 1.3), Math.cos(a) * 0.6, 0.52, Math.sin(a) * 0.6, 0.1, 0.05, 0.1, 0); }
    for (const s of SIDES) { ball(b, '#2a0c50', s * 0.27, 0.12, 0.83, 0.1, 0.14, 0.06, 1); ball(b, '#ffffff', s * 0.24, 0.18, 0.89, 0.035, 0.04, 0.02, 0); ball(b, hot('#ff5c8c', 1.2), s * 0.44, 0.0, 0.8, 0.09, 0.05, 0.05, 0); } box(b, '#2a0c50', 0, 0.02, 0.9, 0.13, 0.04, 0.04);
  });
  for (let i = 0; i < ARMS; i++) {
    const a = (i / ARMS) * TAU + 0.2, q = i % 2 ? 0.4 : 0.7, w = i % 2 ? 0.13 : 0.065, c = i % 2 ? ['#ffb0ea', '#ff7ad4'] : ['#c58aff', '#8fd8ff'], n = 'a' + i;
    for (let k = 0; k < LONG; k++) r.part(n + k, k ? n + (k - 1) : 'bell', k ? [0, -0.33, 0] : [Math.cos(a) * q, -0.1, Math.sin(a) * q], k === LONG - 1 ? (b) => ball(b, hot('#fff0a0', 1.3), 0, -0.25, 0, 0.055, 0.055, 0.055, 0) : undefined);
    r.tube([[n + 0, [0, 0.05, 0], w], [n + 1, [0, 0, 0], w * 1.15], [n + 2, [0, 0, 0], w * 0.8], [n + 2, [0, -0.25, 0], 0.02]], 4, (k, j) => hot(c[(k + j) % 2], 1.2));
  }
}, (o, t) => {
  const p = (t * 0.85) % 1, k = p < 0.3 ? wave((p / 0.3) * Math.PI / 2) : 1 - ((p - 0.3) / 0.7) ** 1.4, y = 0.11 * wave(t * 0.85 * TAU - 0.9); // すぼむ → ふわっと開く
  o.bell.position.y = 1.16 + y; o.bell.scale.set(1.04 - 0.2 * k, 0.93 + 0.2 * k, 1.04 - 0.2 * k); o.bell.rotation.set(0.09 * wave(t * 1.3), 0.15 * wave(t * 0.7), 0.12 * wave(t * 1.1)); o.glow.scale.setScalar(1.08 - 0.2 * k);
  for (let i = 0; i < ARMS; i++) { const a = (i / ARMS) * TAU + 0.2; for (let j = 0; j < LONG; j++) { const s = (j ? 0.1 : 0.16) - 0.3 * k * (j ? 0.5 : 1) + 0.26 * wave(t * 3.2 - j * 1.1 + i * 1.7); o['a' + i + j].rotation.set(-Math.sin(a) * s, 0, Math.cos(a) * s); } }
});

// ---- 怒った大ウニ ----
const urchin = model((r) => {
  sand(r, 0.98, 0.15);
  r.part('ball', null, [0, 0.76, 0], (b) => {
    rock(b, (n, i) => hot(i % 3 ? '#5a22b0' : '#7432d4', 1.1), [0, 0, 0], [0.54, 0.52, 0.54], { rough: 0.05 });
    const N = 84, face = new THREE.Vector3(0, 0.05, 1).normalize(), d = new THREE.Vector3();
    for (let i = 0; i < N; i++) { const y = 1 - (2 * (i + 0.5)) / N, s = Math.sqrt(1 - y * y), a = i * 2.39996; d.set(Math.cos(a) * s, y, Math.sin(a) * s); const f = d.dot(face); if (f > 0.8) continue; const at = d.clone().multiplyScalar(0.46).toArray(), h = (i % 3 ? 0.52 : 0.38) * (f > 0.55 ? 0.8 : 1); spine(b, hot(['#8a3cf0', '#a04cff', '#7030dc'][i % 3], 1.1), hot(i % 2 ? '#ff7af0' : '#ffb0ff', 1.4), at, d.toArray(), 0.085, h, 4, 0.6); }
  });
  r.part('face', 'ball', [0, 0.03, 0.34], (b) => {
    ball(b, '#1c0638', 0, 0, 0, 0.44, 0.38, 0.25, 1);
    for (const s of SIDES) { ball(b, hot('#fff04a', 1.5), s * 0.19, 0.05, 0.2, 0.17, 0.17, 0.09, 1); ball(b, '#d01030', s * 0.155, 0.02, 0.28, 0.07, 0.08, 0.035, 0); ball(b, '#120420', s * 0.15, 0.02, 0.31, 0.035, 0.045, 0.02, 0); box(b, hot('#b45cff', 1.2), s * 0.19, 0.2, 0.24, 0.42, 0.11, 0.16, [0, 0, s * 0.48]); }
    box(b, '#ffffff', 0, -0.2, 0.22, 0.3, 0.1, 0.05); for (let i = 0; i < 3; i++) box(b, '#1c0638', (i - 1) * 0.085, -0.2, 0.25, 0.02, 0.1, 0.02); box(b, '#1c0638', 0, -0.2, 0.25, 0.3, 0.02, 0.02);
  });
}, (o, t) => {
  dust(o, t, 0.95); const k = wave(t * 2.6); // ごろん、ごろん、と転がりかける
  o.ball.position.set(k * 0.13, 0.76 + 0.05 * Math.abs(wave(t * 5.2)), 0); o.ball.rotation.set(0.08 * wave(t * 3.7), 0.22 * wave(t * 1.9), -k * 0.3); const q = 1 + 0.035 * wave(t * 9); o.ball.scale.set(q, q, q); o.face.position.x = 0.015 * wave(t * 33);
});

// ---- 砂から突き出たタコの足 ----
const SEG = 9, LEGS = [['m', -0.14, 0, 1, 0], ['s', 0.62, 0.16, 0.52, 2.1]];
const tako = model((r) => {
  sand(r, 0.98, 0.24);
  const R = ['#ff4a24', '#ff6a30', '#f0341c'];
  for (const [n, x, z, s, lag] of LEGS) {
    const q = (i) => (0.34 * (1 - i / SEG) ** 0.8 + 0.035) * s * (n === 's' ? 1.25 : 1), step = 0.3 * s, list = [[n + 0, [0, -0.1, 0], q(0) * 1.25]];
    for (let i = 0; i < SEG; i++) {
      r.part(n + i, i ? n + (i - 1) : null, i ? [0, step * (1 - i * 0.028), 0] : [x, 0, z], (b) => {
        if (i < SEG - 1) for (const e of SIDES) { const w = q(i) * 0.44, X = e * q(i) * 0.46, Z = q(i) * 0.86, Y = step * (e > 0 ? 0.3 : 0.62); cyl(b, hot('#ffd0dc', 1.25), X, Y, Z, w * 0.8, w, w * 0.7, 7, [Math.PI / 2, 0, 0]); b.add(new THREE.CircleGeometry(w * 0.5, 6), '#d8346a', [X, Y, Z + w * 0.37]); } // 吸盤
        if (i % 2 === 0 && i < 7) ball(b, hot('#ffb03a', 1.2), 0, step * 0.4, -q(i) * 0.9, q(i) * 0.5, q(i) * 0.4, q(i) * 0.2, 0);
      });
      list.push([n + i, [0, 0.02, 0], q(i)]);
    }
    list.push([n + (SEG - 1), [0, step * 0.8, 0], 0.012]);
    r.tube(list, 9, (i, k) => hot(k > 0 && k < 4 ? '#ff8468' : (i + k) % 2 ? R[0] : k % 3 ? R[1] : R[2], 1.15));
  }
}, (o, t) => {
  dust(o, t, 0.95);
  for (const [n, , , , lag] of LEGS) { // 根もとはくねくね、先は「おいで、おいで」
    const call = 0.5 + 0.5 * wave(t * 5.4 + lag);
    for (let i = 0; i < SEG; i++) { const k = i / (SEG - 1); o[n + i].rotation.set(i < 3 ? -0.07 : (0.1 + 0.42 * call) * k ** 1.3, 0, (0.09 + 0.16 * k) * wave(t * 2.7 - i * 0.62 + lag) + (n === 's' ? -0.1 : 0.02)); }
  }
});

export const seaProps = { jelly, urchin, tako };
