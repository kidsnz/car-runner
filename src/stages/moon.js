import * as THREE from 'three';
import { CFG } from '../config.js';
import { builder, paintMaterial } from '../builder.js';

// 月：青灰の砂の平原を、月面車のわだちが通る。正面の右に大きな地球、遠くに白いぎざぎざの山。道はまっすぐ（3×3マスを読みやすく）
// 1周の並び（s メートル）。見せ場ごとに差し色と誘導灯の色が変わる
//    40〜120  ① 月面基地（黄）：左に植物の入ったガラスのドーム、右に温室
//   140〜205  ② 着陸船と足あと（金）：右。左は太陽電池の列
//   214〜284  ③ うさぎの餅つき村（桃）：両脇にちょうちんの並木、だんごの山
//   300〜380  ④ 水晶の洞窟（紫）：右。左にパラボラアンテナの列
//   395〜470  ⑤ ロケット発射台（橙と青）：右。左は大きなクレーターと小屋。470 に光の門（道の上は 11.5m より上）
// 守ること：|x|<6.3 は高さ 11m より下に何も置かない。赤と青緑は照準の色なので、広い面には使わない
const HAZE = '#474c86', LOOP = 480, EDGE = 6.3, TAU = Math.PI * 2;
const DUST = ['#b0bacf', '#bac4d7', '#a7b1c8', '#c3ccdd'], MARE = ['#96a1bb', '#9ea9c1', '#8f9ab5'], ROCK = ['#8f97b2', '#9da5be', '#7f87a4'];
const WHITE = '#e6e9f4', PALE = '#c4cadd', STEEL = '#8d95b4', DARK = '#4b5075', GOLD = '#e2a63e';
const ZONES = [[130, '#ffe08a'], [209, '#ffbe66'], [290, '#ffa3cb'], [388, '#c9a2ff'], [481, '#94c2ff']];
const zone = (s) => ZONES.find(([e]) => s < e)[1];

const mix = (a, b, t) => a + (b - a) * t;
const step01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (a, b = 0) => { let h = Math.imul(a, 374761393) ^ Math.imul(b + 91, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const any = (l, a, b) => l[Math.floor(hash(a, b) * l.length)];
const round = (s) => ((((s + 240) % LOOP) + LOOP) % LOOP) - 240; // 1周の中で近いほうの差
// 決まった並びのでこぼこ（-1〜1）。s は1周でつながる（cell は 480 の約数）
function noise(x, s, cell) {
  const n = LOOP / cell, X = x / cell, S = (((s % LOOP) + LOOP) % LOOP) / cell, ix = Math.floor(X), is = Math.floor(S), f = (t) => t * t * (3 - 2 * t);
  const u = f(X - ix), v = f(S - is), at = (a, b) => hash(ix + a, (is + b) % n);
  return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v) * 2 - 1;
}
// 球の上の模様に使う、立体のでこぼこ（0〜1）
function cloud3(x, y, z) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z), f = (t) => t * t * (3 - 2 * t), u = f(x - ix), v = f(y - iy), w = f(z - iz);
  const at = (a, b, c) => hash(ix + a + (iz + c) * 57, iy + b + (iz + c) * 131);
  return mix(mix(mix(at(0, 0, 0), at(1, 0, 0), u), mix(at(0, 1, 0), at(1, 1, 0), u), v), mix(mix(at(0, 0, 1), at(1, 0, 1), u), mix(at(0, 1, 1), at(1, 1, 1), u), v), w);
}

// 平らにならす所 [x, s, 半径] と、クレーター [x, s, 半径]
const PADS = [[-25, 84, 20], [-15, 62, 7], [-15, 106, 8], [20, 82, 14], [20, 168, 12], [-24, 172, 20], [-25, 246, 24], [22, 248, 15], [25, 330, 17], [-20, 335, 9], [-20, 318, 9], [-20, 352, 9], [-20, 369, 9], [-20, 301, 9], [25, 430, 18], [-15, 405, 5]];
const PITS = [[36, 26, 11], [-34, 14, 9], [-13, 26, 3.6], [13, 46, 3], [44, 122, 12], [17, 122, 5.2], [-15, 138, 4.6], [-52, 128, 13], [40, 198, 9], [14, 203, 4], [-12.5, 204, 3], [50, 268, 12], [-16, 290, 4.6], [14, 292, 4], [15.5, 374, 5.4], [46, 378, 12], [-50, 300, 12], [-31, 424, 13.5], [-13.5, 388, 3.6], [-16.6, 458, 4.8], [44, 470, 10], [12.5, 474, 3], [-60, 366, 12], [66, 160, 13]];
const raw = (x, s) => { const a = Math.abs(x); return step01(10, 26, a) * (noise(x, s, 15) * 0.9 + 0.5) + step01(24, 62, a) * (noise(x + 50, s, 40) * 4.5 + 4) + step01(58, 140, a) * (noise(x - 70, s, 60) * 9 + 10); };
const pits = PITS.map(([x, s, R]) => ({ x, s, R, y: Math.max(0, raw(x, s) * 0.6) }));
function ground(x, s) {
  let y = raw(x, s);
  for (const [px, ps, r] of PADS) { const d = Math.hypot(x - px, round(s - ps)) / r; if (d < 1.7) y *= step01(0.95, 1.7, d); }
  for (const p of pits) { const d = Math.hypot(x - p.x, round(s - p.s)) / p.R; if (d < 2.1) { y = mix(p.y, y, step01(1.3, 2.1, d)); if (p.R > 4.4) y -= 3.2 * step01(1.12, 0.8, d); } }
  return y * step01(9.2, 12.5, Math.abs(x)); // 誘導灯の光が砂に埋もれないよう、道ぎわは平ら
}

const DISHES = [301, 318, 335, 352, 369], RABBITS = [[-21.5, 259, 0.5], [-29, 228, 0.9]], RADAR = [-12.6, 90, 9.4];
let shine = []; // 光のにじみ（足し算）の三角形。build が集め、live が1つの形にする

export const moon = {
  id: 'moon', name: '月', dark: true,
  sky: [[0, HAZE], [0.035, '#3d427c'], [0.1, '#272c60'], [0.2, '#171b44'], [0.42, '#0c1030'], [1, '#05071a']],
  fog: [HAZE, 78, CFG.view],
  road: { ground: null, asphalt: null, line: null, center: null },
  light: { hemi: ['#d3dbff', '#9a92c0', 2.15], sun: ['#fff3e0', 2.45, [-17, 25, 7]] },

  build({ put, shape }) {
    shine = [];
    // ---------- 三角形を、場所と色ごとに集める。点は [x, y, s] ----------
    const heaps = new Map();
    const tri = (a, b, c, color, look = 'lit') => {
      const n = Math.floor((a[2] + b[2] + c[2]) / 3 / 60), key = `${n}|${color}|${look}`;
      if (!heaps.has(key)) heaps.set(key, []);
      const l = heaps.get(key);
      for (const [x, y, s] of [a, b, c]) l.push(x, y, n * 60 + 30 - s);
    };
    const face = (o, a, b, c, color, look) => { // o から見て外を向く
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = a[2] - b[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = a[2] - c[2];
      const d = (uy * vz - uz * vy) * (a[0] - o[0]) + (uz * vx - ux * vz) * (a[1] - o[1]) + (ux * vy - uy * vx) * (o[2] - a[2]);
      if (d < 0) tri(a, c, b, color, look); else tri(a, b, c, color, look);
    };
    const quad = (o, a, b, c, d, color, look) => { face(o, a, b, c, color, look); face(o, a, c, d, color, look); };
    const up = (a, b, c, color, look) => face([a[0], -1e4, a[2]], a, b, c, color, look);
    const mid = (l) => l.reduce((m, p) => [m[0] + p[0] / l.length, m[1] + p[1] / l.length, m[2] + p[2] / l.length], [0, 0, 0]);
    const ink = (c, k, i) => (typeof c === 'function' ? c(k, i) : c);
    const loft = (rings, color, look, { from = false, to = true } = {}) => { // 輪を順につないだ形
      const mids = rings.map(mid);
      for (let k = 0; k < rings.length - 1; k++) {
        const A = rings[k], B = rings[k + 1], n = A.length, o = mid([mids[k], mids[k + 1]]);
        for (let i = 0; i < n; i++) quad(o, A[i], A[(i + 1) % n], B[(i + 1) % n], B[i], ink(color, k, i), look);
      }
      const cap = (R, o, k) => { for (let i = 1; i < R.length - 1; i++) face(o, R[0], R[i], R[i + 1], ink(color, k, 0), look); };
      if (from) cap(rings[0], mids[1], 0);
      if (to) cap(rings.at(-1), mids.at(-2), rings.length - 2);
    };
    const beam = (a, b, w, color, look, n = 4, w2 = w) => { // 2点をつなぐ棒
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), t = d.map((v) => v / l), ref = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], unit = (p) => { const m = Math.hypot(...p); return p.map((v) => v / m); };
      const u = unit(cross(t, ref)), v = cross(t, u), ring = (p, k) => Array.from({ length: n }, (_, i) => { const q = (i + 0.5) / n * TAU, c = Math.cos(q) * k * 0.7, e = Math.sin(q) * k * 0.7; return [p[0] + u[0] * c + v[0] * e, p[1] + u[1] * c + v[1] * e, p[2] + u[2] * c + v[2] * e]; });
      loft([ring(a, w), ring(b, w2)], color, look);
    };
    // 置き場所：lx 右、ly 上、lz は走ってくる側
    const frame = (X, Y, S, yaw = 0, k = 1) => (lx, ly, lz) => [X + k * (lx * Math.cos(yaw) + lz * Math.sin(yaw)), Y + k * ly, S - k * (lz * Math.cos(yaw) - lx * Math.sin(yaw))];
    // 回した形。profile = [[半径, 高さ], …]
    const turn = (F, profile, n, color, look, { at = [0, 0], from, to, ph = 0 } = {}) => loft(profile.map(([r, y]) => Array.from({ length: n }, (_, i) => { const q = (i + ph) / n * TAU; return F(at[0] + Math.sin(q) * r, y, at[1] + Math.cos(q) * r); })), color, look, { from, to });
    const ball = (F, x, y, z, r, color, look, { n = 8, m = 5, sy = 1 } = {}) => turn(F, Array.from({ length: m + 1 }, (_, k) => { const q = mix(-1, 1, k / m) * Math.PI / 2; return [Math.max(0.02, Math.cos(q)) * r, y + Math.sin(q) * r * sy]; }), n, color, look, { at: [x, z], to: false });
    const box = (F, x, y, z, w, h, d, color, look) => loft([0, h].map((e) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => F(x + i * w / 2, y + e, z + j * d / 2))), color, look);
    const disc = (F, x, y, z, r, color, look, n = 12) => { for (let i = 0; i < n; i++) { const p = (k) => F(x + Math.sin(k / n * TAU) * r, y, z + Math.cos(k / n * TAU) * r); up(F(x, y, z), p(i), p(i + 1), color, look); } }; // 地面に伏せた円
    const coin = (F, x, y, z, r, color, look = 'glow', n = 10) => { for (let i = 0; i < n; i++) { const p = (k) => F(x + Math.sin(k / n * TAU) * r, y + Math.cos(k / n * TAU) * r, z); face(F(x, y, z - 9), F(x, y, z), p(i), p(i + 1), color, look); } }; // こちらを向いた円
    const rock = (x, y, s, r, h, seed, cols = ROCK, look) => { // ごつごつした岩
      const n = 7, ring = (k, R, Y) => Array.from({ length: n }, (_, i) => { const q = (i + k * 0.5) / n * TAU, e = R * (0.78 + hash(i + k * 11, seed) * 0.44); return [x + Math.sin(q) * e, y + Y * (0.86 + hash(i + k * 17, seed + 3) * 0.28), s - Math.cos(q) * e]; });
      loft([ring(0, r, -0.3), ring(1, r * 1.02, h * 0.38), ring(2, r * 0.72, h * 0.8), ring(3, r * 0.26, h)], (k, i) => any(cols, i + k * 9, seed + 7), look);
    };
    const crystal = (x, y, s, h, r, tx, tz, seed, cols = ['#8f6cf0', '#b08cff', '#d9b8ff', '#a77bf8']) => { const ring = (k, R) => Array.from({ length: 6 }, (_, i) => { const q = i / 6 * TAU + seed; return [x + tx * k * h + Math.sin(q) * R, y + k * h, s - tz * k * h - Math.cos(q) * R]; }); loft([ring(-0.05, r * 0.8), ring(0.72, r), ring(1, 0.03)], (k, i) => cols[(i + k + Math.floor(seed * 7)) % cols.length], 'glow', { to: false }); };
    // 光のにじみ：三角形の頂点ごとに明るさ
    const tone = new THREE.Color(), add = (S, pts, cols) => shine.push({ S, pts, cols: cols.map(([c, k]) => tone.set(c).multiplyScalar(k).toArray()) });
    const halo = (x, y, s, r, color, k, flatOn = false) => { const n = r > 3 ? 20 : 12, p = (j, e) => { const u = Math.sin(j / n * TAU) * r * e, v = Math.cos(j / n * TAU) * r * e; return flatOn ? [x + u, y, s + v] : [x + u, y + v, s]; }, L = [[0, 1], [0.3, 0.55], [0.62, 0.16], [1, 0]]; for (let i = 0; i < n; i++) for (let q = 0; q < 3; q++) { const [a, ka] = L[q], [b, kb] = L[q + 1]; if (q) add(s, [p(i, a), p(i + 1, b), p(i + 1, a)], [[color, k * ka], [color, k * kb], [color, k * ka]]); add(s, [p(i, a), p(i, b), p(i + 1, b)], [[color, k * ka], [color, k * kb], [color, k * kb]]); } };

    // ---------- 砂の大地 ----------
    const XS = [EDGE, 7.5, 9.2, 11.4, 14, 17, 20.5, 24.5, 29, 34, 39.5, 45.5, 52, 60, 69, 80, 94, 112, 136, 168, 215], ROWS = 120, D = LOOP / ROWS;
    for (const side of [-1, 1]) {
      const P = (i, j) => { const J = ((j % ROWS) + ROWS) % ROWS, id = i * 131 + (side > 0 ? 7 : 0), w = i ? Math.min(3, XS[i] - XS[i - 1]) : 0, x = side * (XS[i] + (hash(id, J) - 0.5) * 0.55 * w), s = j * D + (i ? (hash(id + 3, J) - 0.5) * 2.2 : 0); return [x, ground(x, s), s]; };
      for (let j = 0; j < ROWS; j++) for (let i = 0; i < XS.length - 1; i++) {
        const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1), q = (i + j) % 2;
        const col = (k) => any(noise(a[0] * 1.4, a[2], 60) + noise(a[0], a[2], 24) * 0.5 > 0.28 ? MARE : DUST, i * 77 + k + (side > 0 ? 5000 : 0), j);
        if (q) { up(a, b, c, col(0)); up(a, c, d, col(1)); } else { up(a, b, d, col(0)); up(b, c, d, col(1)); }
      }
    }
    // クレーター：盛り上がった縁と、影の色の底
    pits.forEach(({ x, y, s, R }, n) => {
      const deep = R > 4.4, N = R > 8 ? 18 : 13, H = R * 0.13 + 0.25;
      const ring = (k, e) => Array.from({ length: N }, (_, i) => { const q = (i + (hash(i + k * 20, n) - 0.5) * 0.4) / N * TAU, r = R * k * (0.94 + hash(i, n + k * 7) * 0.12), px = x + Math.sin(q) * r, ps = s + Math.cos(q) * r; return [px, (k > 1.3 ? ground(px, ps) - 0.25 : y) + e * (0.8 + hash(i + 40, n) * 0.4), ps]; });
      const rings = [ring(1.42, 0), ring(1.08, H), ring(0.93, H * 0.86), ring(0.66, deep ? -R * 0.07 : 0.08), ring(0.3, deep ? -R * 0.1 : 0.06)], tones = [['#b9c0d4', '#adb5cb'], ['#d5dbea', '#cbd2e3'], ['#767ea3', '#6c749a', '#8089ac'], ['#5d658f', '#656d96'], ['#565e88']];
      for (let k = 0; k < 4; k++) for (let i = 0; i < N; i++) { const a = rings[k][i], b = rings[k][(i + 1) % N], c = rings[k + 1][(i + 1) % N], d = rings[k + 1][i], col = any(tones[k], i, n + k); up(a, b, c, col); up(a, c, d, col); }
      for (let i = 1; i < N - 1; i++) up(rings[4][0], rings[4][i], rings[4][i + 1], tones[4][0]);
    });
    // 小石と岩。道の近くは低い物だけ
    for (let i = 0; i < 250; i++) {
      const side = i % 2 ? 1 : -1, a = 7.6 + hash(i, 61) ** 1.7 * 62, x = side * a, s = hash(i, 62) * LOOP;
      if (PADS.some(([px, ps, r]) => Math.hypot(x - px, round(s - ps)) < r * 0.95) || PITS.some(([px, ps, r]) => Math.hypot(x - px, round(s - ps)) < r * 1.5)) continue;
      const r = a < 11 ? 0.2 + hash(i, 63) * 0.3 : 0.35 + hash(i, 63) ** 3 * Math.min(4, a * 0.09);
      rock(x, ground(x, s), s, r, r * (0.8 + hash(i, 64) * 0.6), i);
    }

    // ---------- 道：わだち・車線の線・誘導灯 ----------
    const cuts = [[-EDGE, 0]]; // [右端まで, 色の種類] 0 砂 1 わだち 2 車線の線
    for (const c of [-3.4, 0, 3.4]) { if (c > -3.4) cuts.push([c - 1.77, 0], [c - 1.63, 2]); else cuts.push([-5.24, 0], [-5.1, 2]); cuts.push([c - 0.98, 0], [c - 0.54, 1], [c + 0.54, 0], [c + 0.98, 1]); }
    cuts.push([5.1, 0], [5.24, 2], [EDGE, 0]);
    const BED = [['#9fa7bf', '#a5adc4', '#9aa2bb'], ['#858eaa', '#8a93ae'], ['#dfe4f2']];
    for (let j = 0; j < 80; j++) for (let i = 1; i < cuts.length; i++) { const [x1, kind] = cuts[i], x0 = cuts[i - 1][0], s = j * 6, c = any(BED[kind], i, j); up([x0, 0, s], [x1, 0, s], [x1, 0, s + 6], c, 'floor'); up([x0, 0, s], [x1, 0, s + 6], [x0, 0, s + 6], c, 'floor'); }
    for (let j = 0; j < 400; j++) for (const c of [-3.4, 0, 3.4]) for (const e of [-0.76, 0.76]) { const x = c + e, s = j * 1.2 + 0.3; up([x - 0.2, 0.02, s], [x + 0.2, 0.02, s + 0.12], [x + 0.2, 0.02, s + 0.42], '#747d9c', 'floor'); up([x - 0.2, 0.02, s], [x + 0.2, 0.02, s + 0.42], [x - 0.2, 0.02, s + 0.3], '#747d9c', 'floor'); }
    for (let j = 0; j < 40; j++) { const s = j * 12 + 6, c = zone(s); for (const side of [-1, 1]) {
      const F = frame(side * 6.75, 0, s); turn(F, [[0.3, 0], [0.24, 0.22]], 6, DARK); turn(F, [[0.2, 0.22], [0.2, 0.36], [0.08, 0.46]], 6, c, 'glow'); halo(side * 6.75, 0.05, s, 2.1, c, 0.36, true);
    } }

    // ---------- ① 月面基地 ----------
    const dome = (X, S, R, { wall = 1.2, glass = false, yaw = 0.7, band = '#f4c64e' } = {}) => { // 丸いドーム
      const F = frame(X, 0, S, yaw), n = glass ? 14 : 12, lv = [0, 0.3, 0.58, 0.82, 1].map((k) => [Math.cos(k * Math.PI / 2) * R, wall + Math.sin(k * Math.PI / 2) * R * 0.92]);
      disc(F, 0, 0.04, 0, R * 1.35, '#8790ae');
      turn(F, [[R * 1.06, 0], [R * 1.06, wall * 0.7], [R, wall]], n, (k) => (k ? band : WHITE), 'lit', { to: false });
      const pt = (k, i) => F(Math.sin(i / n * TAU) * Math.max(0.05, lv[k][0]), lv[k][1], Math.cos(i / n * TAU) * Math.max(0.05, lv[k][0]));
      if (!glass) { turn(F, lv.map(([r, y]) => [Math.max(0.05, r), y]), n, (k, i) => ((i + k) % 2 ? WHITE : PALE), 'lit', { to: false }); return F; }
      for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { beam(pt(k, i), pt(k + 1, i), 0.2, WHITE, 'lit', 3); if (k) beam(pt(k, i), pt(k, i + 1), 0.17, PALE, 'lit', 3); const a = (i * 0.37 + k * 0.5) % 1 < 0.3 ? 0.2 : 0.06; add(S, [pt(k, i), pt(k, i + 1), pt(k + 1, i + 1)], [['#9fc4ff', a], ['#9fc4ff', a], ['#9fc4ff', a]]); add(S, [pt(k, i), pt(k + 1, i + 1), pt(k + 1, i)], [['#9fc4ff', a], ['#9fc4ff', a], ['#9fc4ff', a]]); }
      return F;
    };
    const GREEN = ['#4fae62', '#65c46e', '#3d9657', '#86d67a'];
    const tree = (F, x, z, h, r, seed) => { beam(F(x, 1, z), F(x, 1 + h * 0.6, z), 0.3, '#8f6a50'); ball(F, x, 1 + h * 0.75, z, r, (k, i) => any(GREEN, i + k * 7, seed), 'lit', { n: 7, m: 4, sy: 1.1 }); };
    { const F = dome(-27, 84, 11, { glass: true, wall: 1.4, yaw: 0.9 });
      turn(F, [[10.2, 1.15], [0.05, 1.5]], 14, (k, i) => (i % 2 ? '#5c9a5e' : '#68a865'), 'lit', { to: false });
      [[0, 0, 7.4, 2.5], [-4.6, 2.6, 4.6, 1.8], [4.8, 1.6, 5, 2], [1, 5.8, 3.2, 1.3], [-2.4, 6.6, 2.6, 1.1], [5.8, -4, 4.6, 1.9], [-5.6, -3.4, 5, 2]].forEach(([x, z, h, r], i) => tree(F, x, z, h, r, i));
      for (let i = 0; i < 9; i++) { const q = i / 9 * TAU, [x, z] = [Math.sin(q) * 8.6, Math.cos(q) * 8.6]; ball(F, x, 1.9, z, 0.34, '#ffe9a0', 'glow', { n: 6, m: 3 }); }
      halo(-27, 4, 84, 13, '#ffe08a', 0.1); }
    for (const [X, S, R] of [[-15.5, 62, 4.6], [-15.2, 107, 4.9]]) { const F = dome(X, S, R, { yaw: 0.75 }); beam(F(0, 1.55, R * 0.5), F(0, 1.55, R * 1.2), 2.1, PALE, 'lit', 10); coin(F, 0, 1.55, R * 1.21, 1.12, '#ffe08a'); box(F, 0, 0, R * 1.3, 2.4, 0.25, 1.3, STEEL); for (const e of [-0.95, 0.95]) { const W = frame(X, 0, S, 0.75 + e); beam(W(0, R * 0.55, R * 0.5), W(0, R * 0.55, R * 1.02), 1.15, '#f4c64e', 'lit', 8); coin(W, 0, R * 0.55, R * 1.03, 0.6, '#fff0b8'); } beam([X, R * 0.9, S], [X, R * 0.92 + 3.4, S], 0.14, STEEL); ball(frame(X, 0, S), 0, R * 0.92 + 3.6, 0, 0.26, '#ffb36b', 'blink', { n: 6, m: 3 }); }
    for (const [a, b] of [[[-16.5, 1.5, 65], [-22, 1.5, 76]], [[-16.5, 1.5, 104], [-22, 1.5, 93]]]) { beam(a, b, 2.4, PALE, 'lit', 8); for (const k of [0.15, 0.5, 0.85]) { const p = (e) => a.map((v, i) => mix(v, b[i], k + e)); beam(p(-0.03), p(0.03), 2.75, '#f4c64e', 'lit', 8); } }
    { const [x, s, h] = RADAR, F = frame(x, 0, s); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) beam(F(i, 0, j), F(i * 0.4, h, j * 0.4), 0.16, WHITE); for (const k of [0.25, 0.5, 0.75]) { const e = mix(1, 0.4, k); for (const [a, b] of [[[-e, -e], [e, e]], [[e, -e], [-e, e]]]) beam(F(a[0], h * k, a[1]), F(b[0], h * k + 1.6, b[1]), 0.1, STEEL, 'lit', 3); } box(F, 0, h - 0.5, 0, 1.3, 0.3, 1.3, '#f4c64e'); }
    { // 温室：かまぼこ形のガラスと、3列の苗
      const F = frame(20, 0, 82), R = 5, L = 24, n = 8, pt = (i, z) => F(-Math.cos(i / n * Math.PI) * R, 0.7 + Math.sin(i / n * Math.PI) * R, z);
      box(F, 0, 0, 0, R * 2.1, 0.7, L + 0.6, WHITE);
      for (let z = -L / 2; z <= L / 2; z += 4) for (let i = 0; i < n; i++) { beam(pt(i, z), pt(i + 1, z), 0.2, WHITE, 'lit', 3); if (z < L / 2) for (const t of [[pt(i, z), pt(i + 1, z), pt(i + 1, z + 4)], [pt(i, z), pt(i + 1, z + 4), pt(i, z + 4)]]) { const a = i === 2 || i === 3 ? 0.16 : 0.06; add(82, t, [['#c0b4ff', a], ['#c0b4ff', a], ['#c0b4ff', a]]); } }
      for (const i of [2, 4, 6]) beam(pt(i, -L / 2), pt(i, L / 2), 0.16, PALE, 'lit', 3);
      for (const x of [-3, 0, 3]) { box(F, x, 0.7, 0, 1.5, 0.5, L - 2, '#8a6a5c'); for (let z = -10; z <= 10; z += 2) ball(F, x, 1.7, z, 0.72 + hash(z + 20, x + 9) * 0.3, any(GREEN, z + 30, x + 5), 'lit', { n: 5, m: 3 }); box(F, x, 4, 0, 0.25, 0.16, L - 3, '#ffd6f2', 'glow'); }
    }

    // ---------- ② 着陸船と足あと、太陽電池 ----------
    { const F = frame(19.5, 0, 168, -0.5, 1.25), foil = (k, i) => ['#d99a34', '#f0bb52', '#c98a2c', '#ffd27a'][(i * 3 + k) % 4];
      disc(F, 0, 0.05, 0, 6, '#8790ae'); disc(F, 0, 0.07, 0, 2.6, '#727b9d');
      turn(F, [[2.5, 1.9], [3, 2.4], [3, 3.9], [2.6, 4.3]], 8, foil, 'lit', { from: true, ph: 0.5 });
      turn(F, [[1.3, 0.7], [0.6, 1.9]], 8, DARK, 'lit', { from: true });
      for (let i = 0; i < 4; i++) { const q = (i + 0.5) / 4 * TAU, x = Math.sin(q), z = Math.cos(q); beam(F(x * 2.7, 3.7, z * 2.7), F(x * 4.9, 0.3, z * 4.9), 0.24, WHITE); beam(F(x * 2.5, 2.2, z * 2.5), F(x * 4.5, 0.9, z * 4.5), 0.16, GOLD); turn(F, [[0.85, 0], [0.6, 0.32]], 8, '#f0bb52', 'lit', { at: [x * 4.9, z * 4.9] }); }
      turn(F, [[1.7, 4.3], [2.3, 5], [2.3, 6.3], [1.5, 7.3], [0.7, 7.6]], 8, (k, i) => ((i + k) % 3 ? WHITE : PALE), 'lit', { ph: 0.5 });
      for (const x of [-0.85, 0.85]) coin(F, x, 5.9, 2.2, 0.48, '#bfe0ff'); box(F, 0, 4.35, 2, 1.3, 1.2, 0.5, DARK);
      for (const x of [-0.5, 0.5]) beam(F(x, 4.2, 3), F(x, 0.1, 4), 0.1, WHITE); for (let k = 0; k < 7; k++) beam(F(-0.5, 0.5 + k * 0.55, 3.9 - k * 0.13), F(0.5, 0.5 + k * 0.55, 3.9 - k * 0.13), 0.1, WHITE, 'lit', 3);
      beam(F(1, 7.2, -0.5), F(1.6, 9.6, -0.5), 0.1, STEEL); ball(F, 1.6, 9.7, -0.5, 0.24, '#ffc069', 'blink', { n: 6, m: 3 }); turn(F, [[0.15, 7.6], [0.9, 8.3]], 8, WHITE, 'lit', { at: [-0.7, 0], from: true }); halo(19.5, 4, 168, 8, '#ffb54a', 0.2);
      const P = [[17.4, 163.5], [14.4, 158], [10, 152], [8.2, 142], [9, 132]]; let n = 0; // 足あと：船から道ばたへ、そして先へ
      for (const path of [P, [[16.5, 163], [13, 171], [9.5, 180], [8.6, 192]]]) for (let i = 0; i < path.length - 1; i++) { const [ax, as] = path[i], [bx, bs] = path[i + 1], l = Math.hypot(bx - ax, bs - as), ux = (bx - ax) / l, us = (bs - as) / l; for (let d = 0; d < l; d += 0.85) { const e = n++ % 2 ? 0.27 : -0.27, x = ax + ux * d + us * e, s = as + us * d - ux * e, y = ground(x, s) + 0.08, c = (u, v) => [x + ux * u - us * v, y, s + us * u + ux * v]; quad([x, -1e4, s], c(-0.3, -0.1), c(0.26, -0.14), c(0.3, 0.12), c(-0.3, 0.1), '#656e92'); } }
    }
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { // 太陽電池：こちらへ傾いた青い板
      const F = frame(-14 - j * 8.6, 0, 154 + i * 12 + j * 3, 0.35), v = (x, k) => F(x, 1.4 + k * 3, 1.2 - k * 2.6); beam(F(0, 0, 0), F(0, 2.8, 0), 0.3, PALE);
      for (let a = 0; a < 4; a++) for (let b = 0; b < 2; b++) { const x0 = -3.3 + a * 1.65 + 0.06, x1 = x0 + 1.53, k0 = b / 2 + 0.02, k1 = k0 + 0.46; quad(F(0, -9, -9), v(x0, k0), v(x1, k0), v(x1, k1), v(x0, k1), (a + b + i) % 3 ? '#3f5cb8' : '#5a7ad6'); }
      beam(v(-3.35, 0), v(3.35, 0), 0.16, GOLD); beam(v(-3.35, 1), v(3.35, 1), 0.16, WHITE);
    }

    // ---------- ③ うさぎの餅つき村 ----------
    const MOCHI = '#f6efe6', PINK = '#f3a8c4', LEAF = '#a8cf8e', WOOD = '#a0745a', LAMP = ['#ffb86a', '#ff9fc4', '#ffd98a'];
    const mochiHouse = (X, S, R, roof, yaw) => { const F = frame(X, 0, S, yaw); disc(F, 0, 0.05, 0, R * 1.3, '#8790ae');
      turn(F, [[R * 0.92, 0], [R * 1.04, R * 0.3], [R * 0.96, R * 0.66]], 11, MOCHI, 'lit', { to: false });
      turn(F, [[R * 1.16, R * 0.6], [R * 1.05, R * 0.84], [R * 0.7, R * 1.2], [R * 0.24, R * 1.38]], 11, (k, i) => (k === 0 ? '#fff6ee' : roof[i % 2]), 'lit', { from: true }); ball(F, 0, R * 1.5, 0, R * 0.2, MOCHI, 'lit', { n: 7, m: 4 });
      coin(F, 0, R * 0.26, R * 1.06, R * 0.27, '#ffdf9a'); for (const e of [-0.75, 0.75]) { const W = frame(X, 0, S, yaw + e); coin(W, 0, R * 0.36, R * 1.04, R * 0.13, '#ffdf9a', 'glow', 8); } };
    [[-20, 227, 3.4, 1, 0.6], [-31, 240, 4.8, 0, 0.8], [-37, 258, 5.2, 1, 0.8], [-25, 273, 3.9, 2, 0.5], [20, 234, 3.4, 2, -0.6], [29, 250, 4.8, 1, -0.8], [19, 266, 3.3, 0, -0.5]].forEach(([x, s, r, c, yaw]) => mochiHouse(x, s, r, [[PINK, '#e893b4'], ['#f2c879', '#e6b562'], [LEAF, '#93be7b']][c], yaw));
    const dango = (X, S, k) => { const F = frame(X, 0, S, 0, k); box(F, 0, 0, 0, 2.6, 1.3, 2.6, WOOD); box(F, 0, 1.3, 0, 4, 0.35, 4, '#c0937a'); for (const [n, y, g] of [[3, 2.3, 1.25], [2, 3.3, 1.25], [1, 4.3, 0]]) for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) ball(F, (i - (n - 1) / 2) * g, y, (j - (n - 1) / 2) * g, 0.68, n === 1 ? PINK : MOCHI, 'lit', { n: 8, m: 5 }); };
    dango(-15.2, 245, 1.15); dango(14.6, 253, 1);
    const skewer = (X, S, k, lean) => { const F = (x, y, z) => [X + k * (x + y * lean), k * y, S - k * z]; beam(F(0, -0.2, 0), F(0, 7.6, 0), 0.2, '#d9b48c'); [[2.3, LEAF], [4, MOCHI], [5.7, PINK]].forEach(([y, c]) => ball(F, 0, y, 0, 0.95, c, 'lit', { n: 9, m: 6 })); };
    skewer(-12, 217, 1, -0.06); skewer(12, 217, 1, 0.06); skewer(-12.4, 280, 0.9, -0.05); skewer(12.4, 280, 0.9, 0.05);
    for (const side of [-1, 1]) for (let i = 0; i < 5; i++) { // ちょうちんの並木
      const x = side * 10.4, s0 = 223 + i * 12, H = 5.2; beam([x, 0, s0], [x, H + 0.3, s0], 0.22, WOOD); if (i === 4) break;
      let last = null; for (let k = 0; k <= 6; k++) { const u = k / 6, p = [x, H - Math.sin(u * Math.PI) * 1.1, s0 + u * 12]; if (last) beam(last, p, 0.06, '#6b5a72', 'lit', 3); last = p; if (k % 2) { const F = frame(x, 0, p[2]), c = LAMP[(i + (k >> 1)) % 3], y = p[1] - 0.72; turn(F, [[0.26, y - 0.5], [0.46, y - 0.2], [0.46, y + 0.2], [0.26, y + 0.5]], 7, c, 'glow', { from: true }); turn(F, [[0.28, y + 0.5], [0.24, y + 0.62]], 6, DARK); halo(x, y, p[2], 1.5, c, 0.3); } }
    }
    for (const [X, S, yaw] of RABBITS) { // 臼と、つくうさぎ・返すうさぎ
      const F = frame(X, 0, S, yaw, 1.15); disc(F, 0, 0.05, 0, 4.2, '#939cb8'); turn(F, [[0.95, 0], [0.78, 0.5], [1.15, 1.5]], 9, (k) => (k ? WOOD : '#8a624c'), 'lit'); ball(F, 0, 1.55, 0, 0.85, '#fff8ef', 'lit', { n: 8, m: 4, sy: 0.45 });
      for (const [x, coat, ear] of [[-2.5, '#7f8fe0', 1], [2.3, PINK, -1]]) { turn(F, [[0.75, 0], [0.9, 0.6], [0.5, 1.7]], 8, coat); ball(F, x, 0, 0, 0.01, coat); const B = (lx, ly, lz) => F(lx + x, ly, lz); turn(B, [[0.8, 0], [0.95, 0.7], [0.5, 1.75]], 8, coat); ball(B, 0, 2.3, 0, 0.78, '#fbf7f4', 'lit', { n: 8, m: 5 }); for (const e of [-0.3, 0.3]) { beam(B(e, 2.8, 0), B(e * 1.5 - ear * 0.15, 4.3, 0), 0.36, '#fbf7f4', 'lit', 5, 0.22); ball(B, e, 2.4, 0.72, 0.1, '#40355c', 'lit', { n: 5, m: 3 }); } ball(B, -ear * 0.1, 0.6, -0.95, 0.34, '#ffffff', 'lit', { n: 6, m: 3 }); beam(B(ear * 0.5, 1.4, 0.2), B(ear * 1.3, x < 0 ? 2 : 1.6, 0.2), 0.3, '#fbf7f4', 'lit', 5); }
    }
    for (let i = 0; i < 46; i++) { const side = i % 2 ? 1 : -1, x = side * (12.5 + hash(i, 81) * 4), s = 219 + hash(i, 82) * 62, h = 1.6 + hash(i, 83) * 1.6, lean = (hash(i, 84) - 0.3) * 0.9; if (Math.abs(x + 15) < 3.6 && Math.abs(s - 245) < 4) continue; if (Math.abs(x - 14.6) < 3 && Math.abs(s - 253) < 4) continue; beam([x, 0, s], [x + lean * 0.5, h, s], 0.07, '#b7a777', 'lit', 3); beam([x + lean * 0.5, h, s], [x + lean * 1.3, h + 1, s], 0.3, '#f3e3c4', 'lit', 4, 0.05); } // すすき

    // ---------- ④ 水晶の洞窟、パラボラの柱 ----------
    { const X = 23, S = 330, yaw = -0.62, F = frame(X, 0, S, yaw), at = (lx, ly, lz) => F(lx, ly, lz), cave = ['#7f7fac', '#8b8ab6', '#73739f', '#9796c0'];
      for (let i = 0; i < 9; i++) { const q = mix(-0.12, 1.12, i / 8) * Math.PI, [x, y, s] = at(-Math.cos(q) * 9.4, Math.sin(q) * 9 - 2.6, -1 - hash(i, 33) * 2), r = 3.5 + hash(i, 34) * 1.2; rock(x, y, s, r, r * 1.65, i + 300, cave); }
      for (const [lx, lz, r, h] of [[-9, -8, 8, 13], [9, -8, 9, 15], [0, -12, 11, 21], [-15, -6, 6, 8], [16, -7, 7, 10], [5, -16, 9, 17]]) { const [x, , s] = at(lx, 0, lz); rock(x, -0.5, s, r, h, lx + 340, cave); }
      const arc = (k) => Array.from({ length: 13 }, (_, i) => { const q = i / 12 * Math.PI; return at(-Math.cos(q) * 8.6 * k, Math.sin(q) * 8.2 * k, -1.2 - (1 - k) * 2.5); }), tones = ['#2c2158', '#43308a', '#6a4cc0', '#9c78ee', '#cdb0ff'];
      tones.forEach((c, k) => { const A = arc(1 - k * 0.19), B = arc(Math.max(0.01, 1 - (k + 1) * 0.19)); for (let i = 0; i < 12; i++) quad(at(0, 2, -30), A[i], A[i + 1], B[i + 1], B[i], c, 'glow'); });
      [[-6.4, 1, 5.6, 0.9, 0.22], [-4.6, 1.8, 3.4, 0.7, -0.1], [-7.8, 2.4, 3.6, 0.75, -0.35], [6.2, 1, 6.4, 1, -0.2], [4.5, 2.2, 3, 0.6, 0.12], [8, 2.2, 4.2, 0.8, 0.34], [-2.6, -0.4, 2.2, 0.5, 0.2], [2.4, -0.4, 2.7, 0.55, -0.2], [-10.6, 1.6, 6.2, 1, -0.28], [11, 1, 5.4, 0.95, 0.3], [-12.4, 3.4, 3, 0.7, -0.4], [9.6, 4.4, 2.4, 0.55, 0.1]].forEach(([lx, lz, h, r, tilt], i) => { const [x, , s] = at(lx, 0, lz); crystal(x, 0, s, h, r, tilt, 0.12, i * 0.7); });
      for (const [lx, ly, h] of [[-3, 11.2, 4.2], [0.6, 12.4, 5.4], [4, 11, 3.8]]) { const [x, y, s] = at(lx, ly, -1); crystal(x, y, s, h, 0.9, lx * 0.06, 0.1, lx + 5, ['#e39be8', '#f3bdf2', '#c983dd']); }
      const [hx, , hs] = at(0, 0, 2); halo(hx, 4, hs, 12, '#a070ff', 0.4); halo(hx, 0.12, hs - 3, 11, '#9a6cff', 0.4, true);
      for (let i = 0; i < 16; i++) { const s = 300 + i * 5 + hash(i, 41) * 3, x = (i % 3 === 2 ? -1 : 1) * (8.8 + hash(i, 42) * 3), h = 0.7 + hash(i, 43) * 1.5; if (x < 0 && s > 380) continue; crystal(x, ground(x, s), s, h, 0.26 + h * 0.08, (hash(i, 44) - 0.5) * 0.5, 0, i); crystal(x + 0.5, ground(x, s), s + 0.4, h * 0.6, 0.22, 0.3, 0, i + 2); } }
    for (const s of DISHES) { const F = frame(-20, 0, s, 0.4); disc(F, 0, 0.05, 0, 4.6, '#8790ae'); turn(F, [[2.4, 0], [2.2, 0.7]], 8, PALE); turn(F, [[1, 0.7], [0.7, 4.6]], 8, WHITE); turn(F, [[1.15, 4.4], [1.15, 5.4]], 8, '#7ea6ee'); coin(F, 0, 1.6, 1, 0.3, '#c9a2ff'); }

    // ---------- ⑤ ロケット発射台 ----------
    { const F = frame(24, 0, 430, -0.3), OR = '#f2934a';
      turn(F, [[11, 0], [10.2, 1.5]], 8, (k, i) => (i % 2 ? '#b3bace' : '#a4acc4'), 'lit', { ph: 0.5 }); turn(F, [[9.4, 1.5], [9.2, 1.75]], 16, (k, i) => (i % 2 ? '#f4c64e' : DARK), 'lit', { ph: 0.5, to: false }); disc(F, 0, 1.72, 0, 9.2, '#8c94b1', 'lit', 16);
      turn(F, [[1.3, 2.4], [1.9, 3.8]], 10, DARK, 'lit', { from: true });
      turn(F, [[2.4, 3.8], [2.9, 6], [3, 9], [2.95, 10.2], [2.8, 15], [2.55, 16.2], [1.9, 20], [0.9, 23], [0.06, 24.6]], 12, (k, i) => (k === 2 || k > 5 || k === 4 ? [OR, OR, WHITE, OR, WHITE, OR, OR, OR][k] : i % 2 ? WHITE : '#d5daea'), 'lit', { from: true, to: false });
      for (const y of [12.6]) { turn(frame(24, 0, 430, -0.3), [[3, y - 1.9], [3, y - 1.5]], 12, '#7ea6ee'); coin(F, 0, y, 2.98, 1.05, PALE, 'lit', 12); coin(F, 0, y, 3.06, 0.78, '#bfe0ff', 'glow', 12); }
      for (let i = 0; i < 4; i++) { const W = frame(24, 0, 430, -0.3 + (i + 0.5) / 4 * TAU), a = [[2.6, 9], [5.4, 4.6], [5.4, 1.9], [2.5, 4.6]]; for (const e of [-1, 1]) quad(W(-e * 9, 5, 3.5), ...a.map(([z, y]) => W(e * 0.22, y, z)), e > 0 ? OR : '#dc7f3a'); quad(W(0, 5, 0), W(-0.22, 9, 2.6), W(0.22, 9, 2.6), W(0.22, 4.6, 5.4), W(-0.22, 4.6, 5.4), '#ffb074'); quad(W(0, 3, 0), W(-0.22, 4.6, 5.4), W(0.22, 4.6, 5.4), W(0.22, 1.9, 5.4), W(-0.22, 1.9, 5.4), '#ffb074'); }
      const tx = 7, tw = 1.7, H = 25, leg = [[-1, -1], [1, -1], [1, 1], [-1, 1]], T = '#a9b6e6'; for (const [i, j] of leg) beam(F(tx + i * tw, 1.6, j * tw), F(tx + i * tw, H, j * tw), 0.34, T);
      for (let y = 1.6, k = 0; y < H - 2; y += 3.9, k++) for (let e = 0; e < 4; e++) { const [a, b] = [leg[e], leg[(e + 1) % 4]], A = (Y, p) => F(tx + p[0] * tw, Y, p[1] * tw); beam(A(y + 3.9, a), A(y + 3.9, b), 0.22, T, 'lit', 3); beam(A(y, k % 2 ? a : b), A(y + 3.9, k % 2 ? b : a), 0.18, '#8d9bd0', 'lit', 3); }
      for (const y of [8.6, 15, 20.5]) { beam(F(tx - tw, y, 0), F(y > 20 ? 1.9 : 2.9, y, 0), 0.7, '#f4c64e'); } box(F, tx, H, 0, 4.2, 0.4, 4.2, PALE); beam(F(tx, H, 0), F(tx, H + 3, 0), 0.16, WHITE); ball(F, tx, H + 3.2, 0, 0.4, '#ffb36b', 'blink', { n: 6, m: 3 }); for (const y of [9.4, 17.2]) ball(F, tx - tw, y, tw, 0.3, '#ffb36b', 'blink', { n: 6, m: 3 });
      for (let i = 0; i < 9; i++) { const q = i / 9 * TAU + 0.3, r = 4.6 + hash(i, 51) * 3; ball(F, Math.sin(q) * r, 2.2, Math.cos(q) * r, 1 + hash(i, 52) * 0.9, i % 2 ? '#e9ecf8' : '#d3d9ec', 'lit', { n: 7, m: 4 }); } // 足もとの白い湯気
      for (const [x, s, yaw] of [[11.6, 412, 2.5], [12.4, 447, 0.9]]) { const P = frame(x, 0, s); beam(P(0, 0, 0), P(0, 5.4, 0), 0.26, STEEL); box(P, 0, 5.2, 0, 1.9, 1, 0.7, DARK); coin(P, -0.45, 5.7, 0.4, 0.36, '#eaf2ff'); coin(P, 0.45, 5.7, 0.4, 0.36, '#eaf2ff'); const a = [x + 0.3, 5.7, s], b = [22, 17, 430], c = [25, 6, 430]; if (s < 430) add(s, [a, b, c], [['#a9c8ff', 0.16], ['#a9c8ff', 0], ['#a9c8ff', 0]]); halo(x, 5.7, s - 0.5, 2, '#a9c8ff', 0.5); }
      halo(24, 3, 426, 14, '#ffa65c', 0.14);
      for (const [x, s, r, c] of [[15, 456, 2.1, '#7ea6ee'], [20.5, 459, 2.5, OR]]) { const P = frame(x, 0, s); for (let i = 0; i < 4; i++) { const q = (i + 0.5) / 4 * TAU; beam(P(Math.sin(q) * r * 0.8, 0, Math.cos(q) * r * 0.8), P(Math.sin(q) * r * 0.7, r * 1.1, Math.cos(q) * r * 0.7), 0.22, STEEL); } ball(P, 0, r * 1.5, 0, r, (k) => (k === 2 || k === 3 ? c : WHITE), 'lit', { n: 11, m: 7 }); } }
    for (const [X, S, R] of [[-14.6, 405, 3.1], [-15.5, 441, 2.7]]) { const F = dome(X, S, R, { yaw: 0.7, wall: 0.7, band: '#7ea6ee' }); beam(F(0, 1.1, R * 0.5), F(0, 1.1, R * 1.16), 1.45, PALE, 'lit', 10); coin(F, 0, 1.1, R * 1.17, 0.76, '#bfe0ff'); }
    { // 光の門。内のりは |x|<6.3 で高さ 12m 以上
      const S = 470, n = 18, p = (i, r) => { const q = i / n * Math.PI; return [-Math.cos(q) * r, Math.sin(q) * r, S]; };
      for (let i = 0; i < n; i++) { beam(p(i, 14.4), p(i + 1, 14.4), 0.95, i % 2 ? WHITE : '#8fa4e4', 'lit', 6); const [x, y] = p(i + 0.5, 13.55); if (y > 1.5) { ball(frame(x, 0, S), 0, y, 0.5, 0.3, '#cfe3ff', 'glow', { n: 6, m: 3 }); } }
      for (const e of [-1, 1]) { const F = frame(e * 14.4, 0, S); turn(F, [[1.9, 0], [1.5, 1.4]], 8, '#7f8fd0'); } }

    let i = 0; for (const [key, points] of heaps) {
      const [n, color, look] = key.split('|'), g = new THREE.BufferGeometry(), name = `heap${i++}`;
      g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.computeVertexNormals();
      shape(name, g); put(name, { x: 0, y: 0, s: n * 60 + 30, w: 1, h: 1, d: 1, color, look });
    }
  },

  live({ root, rnd, calm }) {
    const away = new THREE.Group(); root.add(away);
    const c1 = new THREE.Color(), c2 = new THREE.Color(), slow = calm ? 0.35 : 1, clock = { value: 0 }, run = { value: 0 };
    const dir = (az, el, r) => [Math.sin(az) * Math.cos(el) * r, Math.sin(el) * r, -Math.cos(az) * Math.cos(el) * r];
    const geo = (attrs) => { const g = new THREE.BufferGeometry(); for (const [k, [a, n]] of Object.entries(attrs)) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); return g; };
    const keep = (mesh, parent, order = 0) => { mesh.frustumCulled = false; mesh.renderOrder = order; parent.add(mesh); return mesh; };
    const sky = (more) => { const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, ...more }); m.defines = { NO_BEND: '' }; return m; };
    const GLOW = { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false };

    // ---------- 天の川：左の地平線から、右上へ斜めにのぼる帯 ----------
    const A0 = -0.56, TILT = 0.66, band = (u, v) => dir(A0 + u * Math.cos(TILT) - v * Math.sin(TILT), u * Math.sin(TILT) + v * Math.cos(TILT), 378); // u 帯に沿って、v 帯の幅
    { const pos = [], col = [], U = 44, V = 12, W = 0.15, val = (i, j) => { const v = (j / V) * 2 - 1, u = i / U, n = cloud3(u * 15, v * 2.4 + 5, 3), rift = Math.exp(-(((v + 0.12 + (n - 0.5) * 0.5) / 0.14) ** 2)); return Math.max(0, (1 - v * v) ** 1.6 * (0.1 + n * n * 1.9) * (1 - rift * 0.6)) * Math.min(1, i / 4) * Math.min(1, (U - i) / 8); };
      for (let i = 0; i < U; i++) for (let j = 0; j < V; j++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const k = val(i + a, j + b), v = ((j + b) / V) * 2 - 1; pos.push(...band(-0.1 + (i + a) / U * 1.5, v * W)); col.push(...c1.set('#5a5fb0').lerp(c2.set('#c79ad0'), Math.max(0, 1 - Math.abs(v) * 1.8)).multiplyScalar(k * 0.4).toArray()); }
      keep(new THREE.Mesh(geo({ position: [pos, 3], color: [col, 3] }), sky(GLOW)), away, -3); }

    // ---------- 星：大きさの違う点。大きい星は十字にきらめく ----------
    { const pos = [], col = [], size = [], tint = ['#ffffff', '#dfe6ff', '#ffe9c9', '#c9d8ff', '#ffd9e6'], N = 820;
      for (let i = 0; i < N; i++) { const inBand = i < 260, back = i > 680, p = inBand ? band(rnd() * 1.35 - 0.05, (rnd() + rnd() - 1) * 0.17) : dir(back ? rnd() * TAU : (rnd() - 0.5) * 2, 0.02 + rnd() ** 1.3 * (back ? 1.3 : 0.75), 376); const q = rnd(), big = !inBand && q > 0.95; pos.push(...p); size.push(big ? 9 + rnd() * 6 : inBand ? 1.2 + q * 1.3 : 1.4 + q ** 3 * 2.8); col.push(...c1.set(tint[i % 5]).multiplyScalar(big ? 1 : inBand ? 0.4 + rnd() * 0.45 : 0.5 + rnd() * 0.5).toArray()); }
      const g = geo({ position: [pos, 3], tint: [col, 3], size: [size, 1] });
      keep(new THREE.Points(g, new THREE.ShaderMaterial({ ...GLOW, uniforms: { t: clock, k: { value: Math.min(2, window.devicePixelRatio || 1) }, w: { value: calm ? 0 : 0.28 } },
        vertexShader: 'attribute vec3 tint; attribute float size; uniform float t, k, w; varying vec3 vC; varying float vB; void main() { float h = fract( position.x * 1.37 + position.y * 3.1 ); vC = tint * ( 1. - w + w * sin( t * ( .8 + h * 2. ) + h * 40. ) ); vB = step( 8., size ); gl_PointSize = size * k; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1. ); }',
        fragmentShader: 'varying vec3 vC; varying float vB; void main() { vec2 p = abs( gl_PointCoord - .5 ) * 2.; float d = length( p ), a = smoothstep( 1., .35, d ), b = smoothstep( .34, .16, d ) + .8 * max( 0., 1. - d ) * smoothstep( .1, .0, min( p.x, p.y ) ); gl_FragColor = vec4( vC * mix( a, b, vB ), 1. );\n#include <colorspace_fragment>\n}' })), away, -2); }

    // ---------- 地球：面ごとに海・陸・氷。雲は別の殻で、渦を巻いて少し速く回る ----------
    const earth = new THREE.Group(), ER = 34; earth.position.set(...dir(0.232, 0.13, 335)); earth.rotation.z = -0.35; away.add(earth);
    const globe = (glow) => new THREE.ShaderMaterial({ uniforms: { L: { value: new THREE.Vector3(-0.62, 0.52, 0.6).normalize() } },
      vertexShader: 'attribute vec3 tint; varying vec3 vC, vN, vS, vP; void main() { vC = tint; vN = mat3( modelMatrix ) * normal; vS = mat3( modelMatrix ) * position; vec4 w = modelMatrix * vec4( position, 1. ); vP = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: `uniform vec3 L; varying vec3 vC, vN, vS, vP; void main() { vec3 n = normalize( mix( normalize( vS ), normalize( vN ), .7 ) ); float d = dot( n, L ), rim = pow( 1. - max( 0., dot( normalize( vS ), normalize( vP ) ) ), 2.6 ); vec3 c = vC * ( .2 + .95 * smoothstep( -.3, .8, d ) ) + vec3( .03, .05, .16 ) * smoothstep( .3, -.5, d ); c += vec3( .2, .48, 1. ) * rim * ${glow} * ( .3 + .7 * smoothstep( -.4, .5, d ) ); gl_FragColor = vec4( c, 1. );\n#include <colorspace_fragment>\n}` });
    const shell = (detail, r, pick) => { const src = new THREE.IcosahedronGeometry(1, detail).attributes.position, pos = [], col = [], p = new THREE.Vector3(), q = new THREE.Vector3(); for (let i = 0; i < src.count; i += 3) { p.set(0, 0, 0); for (let k = 0; k < 3; k++) p.add(q.fromBufferAttribute(src, i + k)); p.normalize(); const c = pick(p, i); if (!c) continue; c1.set(c); for (let k = 0; k < 3; k++) { pos.push(src.getX(i + k) * r, src.getY(i + k) * r, src.getZ(i + k) * r); col.push(c1.r, c1.g, c1.b); } } const g = geo({ position: [pos, 3], tint: [col, 3] }); g.computeVertexNormals(); return g; };
    const fbm = (p, k, o) => cloud3(p.x * k + o, p.y * k + o, p.z * k + o) * 0.64 + cloud3(p.x * k * 2.3 + o, p.y * k * 2.3, p.z * k * 2.3) * 0.36;
    const sea = keep(new THREE.Mesh(shell(15, ER, (p, i) => { const h = fbm(p, 1.75, 11.3), e = hash(i, 5); if (Math.abs(p.y) > 0.9 + (h - 0.5) * 0.2) return e < 0.5 ? '#f2f7ff' : '#dfeaff'; if (h > 0.57) return h > 0.69 ? any(['#c9b27a', '#b9a56c'], i, 2) : any(['#4fa35a', '#5fb565', '#3f9152'], i, 3); if (h > 0.535) return any(['#3fa9dc', '#4bb6e2'], i, 4); return any(['#1f63c8', '#2570d6', '#1b58b8', '#2a79dc'], i, 6); }), globe('.75')), earth, -1);
    const STORM = [[0.1, 0.34, 0.9, 0.52, 1], [-0.72, -0.3, 0.6, 0.42, -1], [0.8, -0.35, 0.4, 0.46, -1], [-0.5, 0.5, -0.7, 0.5, 1], [0.4, 0.1, -0.9, 0.45, 1]].map(([x, y, z, r, turn]) => { const c = new THREE.Vector3(x, y, z).normalize(), u = new THREE.Vector3(0, 1, 0).cross(c).normalize(); return { c, u, v: c.clone().cross(u), r, turn }; });
    const cloudy = keep(new THREE.Mesh(shell(21, ER * 1.018, (p, i) => { let on = false, near = false; for (const { c, u, v, r, turn } of STORM) { const d = Math.acos(Math.min(1, p.dot(c))); if (d < r * 1.1) { near = true; const a = Math.atan2(p.dot(v), p.dot(u)) * turn, e = d / r; if ((e > 0.1 && e < 0.3) || (e < 1 && Math.cos(a * 2 + e * 8.5) > 0.15 + e * 0.5)) on = true; } } if (!near) on = cloud3(p.x * 2.1 + 20, p.y * 6.5 + p.x * 1.6 + 20, p.z * 2.1 + 20) * 0.62 + cloud3(p.x * 6 + 9, p.y * 11 + 9, p.z * 6 + 9) * 0.38 > 0.6; return on && any(['#ffffff', '#eef3ff', '#e2eaff'], i, 8); }), globe('.3')), earth, -1);
    { const pos = [], col = [], n = 48, rs = [0.96, 1.04, 1.14, 1.36], ks = [0.62, 0.34, 0.12, 0]; for (let k = 0; k < 3; k++) for (let i = 0; i < n; i++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { const q = (i + a) / n * TAU, r = rs[k + b] * ER; pos.push(Math.cos(q) * r, Math.sin(q) * r, 0); col.push(...c1.set('#4f95ff').multiplyScalar(ks[k + b] * (0.55 + 0.45 * Math.cos(q - 2.45))).toArray()); } const m = keep(new THREE.Mesh(geo({ position: [pos, 3], color: [col, 3] }), sky(GLOW)), away, -2); m.position.copy(earth.position); m.lookAt(0, 6, 9); }

    // ---------- 遠い山：白いぎざぎざ。正面は低い ----------
    { const pos = [], col = [], haze = new THREE.Color(HAZE), a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), off = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
      const ridge = (R, N, top, body, mistY, seed) => { const P = (i, k) => { const j = ((i % N) + N) % N, q = (i + (hash(j, seed + k) - 0.5) * 0.5) / N * TAU, h = top(off(j / N * TAU), j), r = R - [26, 15, 6, 0][k] - hash(j, seed + k + 9) * 8; return [Math.sin(q) * r, [-8, h * 0.36 + hash(j, seed + 20) * 4, h * (0.6 + hash(j, seed + 21) * 0.18), h][k], -Math.cos(q) * r]; };
        for (let i = 0; i < N; i++) for (let k = 0; k < 3; k++) { const a = P(i, k), b = P(i + 1, k), c = P(i + 1, k + 1), d = P(i, k + 1); for (const t of ((i + k) % 2 ? [[a, b, c], [a, c, d]] : [[a, b, d], [b, c, d]])) { const n = a3.set(t[1][0] - t[0][0], t[1][1] - t[0][1], t[1][2] - t[0][2]).cross(b3.set(t[2][0] - t[0][0], t[2][1] - t[0][1], t[2][2] - t[0][2])).normalize(); if (n.x * t[0][0] + n.z * t[0][2] > 0) n.negate(); const l = Math.max(0, n.x * -0.62 + n.y * 0.5 + n.z * 0.35), y = (t[0][1] + t[1][1] + t[2][1]) / 3; c1.set(body[0]).lerp(c2.set(body[1]), Math.min(1, l * 1.35)).lerp(haze, 0.12 + 0.88 * step01(mistY, -2, y)); for (const v of t) { pos.push(...v); col.push(c1.r, c1.g, c1.b); } } } };
      ridge(345, 130, (o, j) => 10 + step01(0.06, 0.5, o) * 24 * (0.55 + hash(j, 3) * 0.75) + (j % 2 ? 5 : 0) * step01(0.05, 0.3, o) + hash(j, 4) * 3, ['#9aa2cf', '#f4f6ff'], 20, 11);
      ridge(285, 90, (o, j) => 5 + step01(0.1, 0.5, o) * 12 * hash(j, 6) + hash(j, 7) * 2.5, ['#5d649a', '#aab3d6'], 13, 31);
      keep(new THREE.Mesh(geo({ position: [pos, 3], color: [col, 3] }), sky()), away, -1); }

    // ---------- 流れ星 ----------
    const streak = geo({ position: [[0, 0.55, 0, 0, -0.55, 0, 46, 0, 0, 0, 0.55, 0, -1.4, 0, 0, 0, -0.55, 0], 3], color: [[1, 1, 1, 1, 1, 1, 0, 0, 0.05, 1, 1, 1, 0.7, 0.8, 1, 1, 1, 1], 3] }), falls = [0, 1].map(() => { const g = new THREE.Group(), m = keep(new THREE.Mesh(streak, sky(GLOW)), g); away.add(g); return { g, m }; });

    // ---------- 光のにじみ：1周ぶんを1つの形に。遠くでは霞の色を足さず、消える ----------
    { const pos = [], col = [], home = []; for (const { S, pts, cols } of shine) pts.forEach(([x, y, s], i) => { pos.push(x, y, S - s); col.push(...cols[i]); home.push(S); });
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, ...GLOW });
      mat.onBeforeCompile = (s) => { s.uniforms.uRun = run; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float home; uniform float uRun;').replace('#include <begin_vertex>', `#include <begin_vertex>\n transformed.z -= mod( home - uRun + 40., ${LOOP}. ) - 40.;`); s.fragmentShader = s.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb *= 1. - smoothstep( fogNear * .6, fogFar * .95, vFogDepth );'); };
      mat.customProgramCacheKey = () => 'moon-shine'; keep(new THREE.Mesh(geo({ position: [pos, 3], color: [col, 3], home: [home, 1] }), mat), root, 2); }

    // ---------- 動く物：パラボラ5基・基地のレーダー・餅つきの杵 ----------
    const paint = paintMaterial(0.16), at = (s, dist) => -((((s - dist + 40) % LOOP) + LOOP) % LOOP - 40);
    const bowl = (B, R, deep, n, front, rear) => { const cf = c1.set(front).clone(), cg = cf.clone().multiplyScalar(0.84), cr = c2.set(rear).clone(), P = (k, i, e) => { const r = R * k, q = i / n * TAU; return [Math.sin(q) * r, Math.cos(q) * r, deep * k * k + e]; }; for (let i = 0; i < n; i++) for (const [k0, k1] of [[0.02, 0.4], [0.4, 0.75], [0.75, 1]]) { B.quad((i + (k0 > 0.3)) % 2 ? cf : cg, P(k0, i, 0), P(k1, i, 0), P(k1, i + 1, 0), P(k0, i + 1, 0)); B.quad(cr, P(k0, i, -0.2), P(k0, i + 1, -0.2), P(k1, i + 1, -0.2), P(k1, i, -0.2)); } B.add(new THREE.TorusGeometry(R, R * 0.028, 4, n), '#7ea6ee', [0, 0, deep]); };
    const dishB = builder(); bowl(dishB, 5.6, 2, 16, '#eef1fb', '#a9b2cf'); for (let i = 0; i < 3; i++) { const q = i / 3 * TAU, x = Math.sin(q) * 3.6, y = Math.cos(q) * 3.6, l = Math.hypot(3.6, 3.4); dishB.add(new THREE.CylinderGeometry(0.07, 0.07, l, 4).rotateX(Math.PI / 2), '#c4cadd', [x / 2, y / 2, 2.6], [Math.atan2(y, 3.4), 0, 0].map((v, k) => (k === 1 ? -Math.asin(x / l) : v)), [1, 1, 1]); } dishB.add(new THREE.OctahedronGeometry(0.55), '#ffd98a', [0, 0, 4.5]); dishB.add(new THREE.BoxGeometry(1.6, 1.6, 1.3), '#8d95b4', [0, 0, -0.7]);
    const dishes = keep(new THREE.InstancedMesh(dishB.done(), paint, DISHES.length), root), m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), q4 = new THREE.Quaternion(), eu = new THREE.Euler(0, 0, 0, 'YXZ'), one = new THREE.Vector3(1, 1, 1);
    const radB = builder(); bowl(radB, 1.9, 0.7, 10, '#fff2cf', '#e0b64c'); radB.add(new THREE.CylinderGeometry(0.16, 0.2, 1.5, 6), '#8d95b4', [0, -1.3, -0.3]); radB.add(new THREE.OctahedronGeometry(0.24), '#ffb36b', [0, 0, 1.6]); const radar = keep(new THREE.Mesh(radB.done(), paint), root); radar.position.set(RADAR[0], RADAR[2] + 1.9, 0);
    const kineB = builder(); kineB.add(new THREE.CylinderGeometry(0.11, 0.11, 2.9, 5).rotateZ(Math.PI / 2), '#c79a78', [1.45, 0, 0]); kineB.add(new THREE.CylinderGeometry(0.36, 0.4, 1.5, 7), '#a0745a', [2.7, -0.25, 0]); const kine = keep(new THREE.InstancedMesh(kineB.done(), paint, RABBITS.length), root);

    // ---------- ゆっくり漂う砂の粒 ----------
    const MOTES = 64, motes = keep(new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial({ color: '#cfd6f2' }), MOTES), root), list = Array.from({ length: MOTES }, () => ({ x: (rnd() < 0.5 ? -1 : 1) * (7.4 + rnd() * 15), y: 0.4 + rnd() ** 1.5 * 9, z: rnd() * 80, a: rnd() * TAU, k: 0.035 + rnd() * 0.07 })), sc = new THREE.Vector3();

    return (time, dist) => {
      const t = time * slow; clock.value = time; run.value = dist % LOOP;
      sea.rotation.y = 0.4 + t * 0.022; cloudy.rotation.y = t * 0.034;
      falls.forEach(({ g, m }, i) => { const T = 4.3 + i * 2.6, n = Math.floor((time + i * 1.7) / T), f = ((time + i * 1.7) / T - n) * T / 0.9, on = f < 1 && !calm; g.visible = on; if (!on) return; const az = (hash(n, 20 + i) - 0.6) * 1.0 - f * 0.17, el = 0.15 + hash(n, 30 + i) * 0.22 - f * 0.075; g.position.set(...dir(az, el, 366)); g.rotation.set(0, -az, 0.42); m.scale.set(Math.min(1, f * 3) * (0.7 + hash(n, 40) * 0.5), 1, 1); m.material.color.setScalar(Math.sin(Math.min(1, f) * Math.PI)); });
      const yaw = 0.5 + Math.sin(t * 0.22) * 0.5, pitch = -0.62 + Math.sin(t * 0.17) * 0.14;
      DISHES.forEach((s, i) => dishes.setMatrixAt(i, m4.compose(v3.set(-20, 6.4, at(s, dist)), q4.setFromEuler(eu.set(pitch, yaw, 0)), one))); dishes.instanceMatrix.needsUpdate = true;
      radar.position.z = at(RADAR[1], dist); radar.rotation.y = t * 1.1;
      RABBITS.forEach(([x, s, a], i) => { const f = (t * 0.75 + i * 0.4) % 1, k = f < 0.62 ? Math.sin(f / 0.62 * Math.PI / 2) : Math.max(0, 1 - ((f - 0.62) / 0.16) ** 2), px = -2.5 * 1.15; kine.setMatrixAt(i, m4.compose(v3.set(x + Math.cos(a) * px, 2.5, at(s, dist) - Math.sin(a) * px), q4.setFromEuler(eu.set(0, a, -0.08 + k * 1.15)), one)); }); kine.instanceMatrix.needsUpdate = true;
      list.forEach((b, i) => { const z = ((b.z + dist) % 80) - 76; motes.setMatrixAt(i, m4.compose(v3.set(b.x + Math.sin(t * 0.3 + b.a) * 0.8, b.y + Math.sin(t * 0.4 + b.a * 3) * 0.5, z), q4.setFromEuler(eu.set(t * 0.5 + b.a, t * 0.7, 0)), sc.setScalar(b.k))); }); motes.instanceMatrix.needsUpdate = true;
    };
  },
};
