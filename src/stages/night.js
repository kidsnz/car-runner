import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG } from '../config.js';

// 夜のネオン街：雨上がり。主役はピンク、相手役は青、窓とちょうちんだけ暖かい色
const HAZE = '#46327c';                    // 街明かりを吸った霧。奥ほど明るく、手前の建物が影絵になる
const PINK = '#ff4a9e', BLUE = '#4aa8ff';
const PALE = { [PINK]: '#ffd3e6', [BLUE]: '#d5ecff' }; // 管の芯の色
const DEEP = { [PINK]: '#571a52', [BLUE]: '#1c2f6e' }; // 看板の板の色
const WALLS = ['#262b58', '#2f2c60', '#20274e', '#382f66', '#2a3464'];

// --- 平らな部品（+z 向き・底の中心が原点・大きさ1） ---
const quad = (x0, y0, x1, y1) => new THREE.PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
const seg = (x0, y0, x1, y1, t) => new THREE.PlaneGeometry(Math.hypot(x1 - x0, y1 - y0) + t * 0.6, t)
  .rotateZ(Math.atan2(y1 - y0, x1 - x0)).translate((x0 + x1) / 2, (y0 + y1) / 2, 0);
const line = (t, ...p) => p.slice(1).map((b, i) => seg(...p[i], ...b, t));
const ring = (x, y, r, t, from = 0, sweep = Math.PI * 2, n = 24) => new THREE.RingGeometry(r - t, r, n, 1, from, sweep).translate(x, y, 0);
const dot = (x, y, r) => new THREE.CircleGeometry(r, 16).translate(x, y, 0);
const frame = (w, h, t) => [quad(-w / 2, 0, w / 2, t), quad(-w / 2, h - t, w / 2, h), quad(-w / 2, t, -w / 2 + t, h - t), quad(w / 2 - t, t, w / 2, h - t)];
const unit = (parts, w, h) => mergeGeometries(parts).scale(1 / w, 1 / h, 1);

// 意味を持たない記号。1 × 1 のます目に描く
const T = 0.13;
const MARKS = {
  eye: (y) => [ring(0, y + 0.5, 0.36, T * 0.9), dot(0, y + 0.5, 0.11)],
  down: (y) => [...line(T, [-0.32, y + 0.86], [0, y + 0.56], [0.32, y + 0.86]), ...line(T, [-0.32, y + 0.48], [0, y + 0.18], [0.32, y + 0.48])],
  step: (y) => line(T, [-0.34, y + 0.2], [-0.34, y + 0.5], [0, y + 0.5], [0, y + 0.8], [0.34, y + 0.8]),
  tri: (y) => line(T, [-0.34, y + 0.22], [0.34, y + 0.22], [0, y + 0.8], [-0.34, y + 0.22]),
  dome: (y) => [ring(0, y + 0.34, 0.38, T, 0, Math.PI, 14), quad(-0.38, y + 0.16, 0.38, y + 0.16 + T)],
  rain: (y) => [-0.26, 0, 0.26].flatMap((x, i) => [seg(x - 0.08, y + 0.2, x + 0.08, y + 0.8 - (i % 2) * 0.22, T)]),
  gem: (y) => line(T, [0, y + 0.14], [0.32, y + 0.5], [0, y + 0.86], [-0.32, y + 0.5], [0, y + 0.14]),
};
const column = (...names) => unit(names.reverse().flatMap((n, i) => MARKS[n](i)), 1, names.length);
const row = (...names) => unit(names.flatMap((n, i) => MARKS[n](0).map((g) => g.translate(i - (names.length - 1) / 2, 0, 0))), names.length, 1);

// 窓：4列 × 5段のうち、灯っている所だけ
const windows = (...cells) => mergeGeometries(cells.map(([c, r, n = 1]) => quad(-0.5 + (c + 0.2) / 4, (r + 0.25) / 5, -0.5 + (c + n - 0.2) / 4, (r + 0.75) / 5)));

const SHAPE = {
  grid: windows(...Array.from({ length: 20 }, (_, i) => [i % 4, Math.floor(i / 4)])),
  bands: mergeGeometries([0, 1, 2, 3, 4].map((r) => quad(-0.45, (r + 0.32) / 5, 0.45, (r + 0.7) / 5))),
  lit1: windows([0, 4], [2, 3, 2], [1, 1], [3, 0]),
  lit2: windows([1, 4, 2], [0, 2], [3, 2], [2, 0]),
  lit3: windows([3, 4], [0, 3, 2], [2, 1], [0, 0], [3, 1]),
  // 店先：下の大きなガラスと、上の細い欄間。戸口を1つ
  shop: mergeGeometries([[-0.47, -0.33], [-0.315, -0.175], [-0.16, -0.02], [0.17, 0.31], [0.325, 0.465]]
    .flatMap(([a, b]) => [quad(a, 0.2, b, 0.72), quad(a, 0.78, b, 0.92)]).concat(quad(0.02, 0, 0.13, 0.92))),
  tall: unit(frame(1, 4, 0.07), 1, 4),
  wide: unit(frame(5, 1, 0.07), 5, 1),
  board: unit(frame(3, 2, 0.07), 3, 2),
  markA: column('eye', 'down', 'rain', 'tri'),
  markB: column('dome', 'step', 'gem', 'down'),
  markC: column('tri', 'dome', 'rain', 'eye'),
  short: column('gem', 'down'),
  bars: mergeGeometries([0.5, 0.8, 0.35, 1, 0.65, 0.9, 0.45, 0.75, 1, 0.55, 0.85, 0.4].map((h, i) => quad(-0.5 + (i + 0.2) / 12, 0.5 - h / 2, -0.5 + (i + 0.8) / 12, 0.5 + h / 2))),
  fork: unit(line(0.1, [-0.5, 0], [-0.5, 0.95]).concat(line(0.1, [-0.5, 0.35], [0.1, 0.6], [0.1, 0.95]), line(0.1, [0.1, 0.6], [0.8, 0.6]), ring(0.62, 0.25, 0.17, 0.07), dot(-0.5, 0.95, 0.09), dot(0.1, 0.95, 0.09)), 1.8, 1),
  markRow: row('rain', 'dome', 'gem', 'tri', 'eye'),
  ring: ring(0, 0.5, 0.5, 0.045, 0, Math.PI * 2, 40),
  arch: ring(0, 0, 1, 0.035, 0, Math.PI, 40),
  arrow: unit(line(0.17, [-0.34, 0.42], [0, 0.1], [0.34, 0.42]).concat(quad(-0.085, 0.16, 0.085, 0.92)), 1, 1),
  sunset: mergeGeometries([[0.24, 0.3], [0.33, 0.4], [0.43, 0.5], [0.53, 0.6]].map(([a, b], i) => quad(-0.32 + i * 0.035, a, 0.32 - i * 0.035, b - 0.035))
    .concat(new THREE.CircleGeometry(0.21, 20, 0, Math.PI).scale(1, 1.4, 1).translate(0, 0.6, 0))),
  train: mergeGeometries(Array.from({ length: 18 }, (_, i) => quad(-0.5 + (i + 0.12) / 18, 0, -0.5 + (i + 0.88) / 18, 1))),
  // 路面の光。薄い楕円の上に、さざ波で切れた横縞
  pool: new THREE.CircleGeometry(0.5, 14).rotateX(-Math.PI / 2),
  ripple: mergeGeometries(Array.from({ length: 19 }, (_, i) => {
    const u = (i - 9) / 9.5, w = Math.sqrt(1 - u * u) * [1, 0.62, 0.85, 0.5, 0.92, 0.7][i % 6];
    return new THREE.PlaneGeometry(w, 0.024).rotateX(-Math.PI / 2).translate(((i * 7) % 5 - 2) * 0.03, 0, u / 2);
  })),
  gem: unit(MARKS.gem(0), 1, 1),
  rain: unit(MARKS.rain(0), 1, 1),
  // 傘の人：すその広いコートと頭
  person: mergeGeometries([new THREE.CylinderGeometry(0.28, 0.5, 0.8, 8).translate(0, 0.4, 0), new THREE.SphereGeometry(0.24, 8, 6).scale(1, 0.75, 1).translate(0, 0.92, 0)]),
};

export const night = {
  id: 'night', name: '夜のネオン街', dark: true,
  sky: [[0, HAZE], [0.08, HAZE], [0.2, '#2c2563'], [0.36, '#171943'], [1, '#0b0d28']],
  fog: [HAZE, 38, CFG.view],
  road: { ground: '#2b2e56', asphalt: '#4f5678', line: '#dfe3f5', center: '#d9ad58' },
  light: { hemi: ['#e6e6f8', '#8a7aa8', 1.9], sun: ['#fff4e6', 1.75, [-10, 30, 3]] },
  traffic: '#a9b2cc',

  build({ put, shape, rnd, LOOP, ROAD }) {
    for (const [name, geometry] of Object.entries(SHAPE)) shape(name, geometry);
    const r = (a, b) => a + (b - a) * rnd();
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const box = (x, y, s, w, h, d, color, look) => put('box', { x, y, s, w, h, d, color, look });
    // 手前（カメラ側）を向いた平らな絵
    const face = (kind, x, y, s, w, h, color, look = 'glow') => put(kind, { x, y, s, w, h, d: 1, color, look });
    // 道のほうを向いた平らな絵。along は道に沿った長さ
    const wall = (kind, side, x, y, s, along, h, color, look = 'glow') => put(kind, { x: side * x, y, s, w: along, h, d: 1, color, look, rot: [0, -side * Math.PI / 2, 0] });
    // 濡れた路面の光。弱く、進む向きに長く
    const shine = (x, s, w, d, color, k = 1, kind = 'ripple') => put(kind, { x, y: 0.012, s, w, h: 1, d, color: new THREE.Color(color).multiplyScalar(0.06 * k), look: 'add' });

    // 歩道に張り出す看板。out は歩道側の壁の位置
    const arm = (side, x, y, s, w) => box(side * (x + w / 2 + 0.4), y, s, 0.8, 0.12, 0.12, '#1b1d3a');
    const signs = {
      // 縁取りの縦看板
      tall(side, out, s, hue) {
        const w = r(1.3, 1.9), h = w * 4, x = out - w / 2 - 0.7, y = r(4.2, 6.5);
        box(side * x, y, s, w, h, 0.4, DEEP[hue], 'glow');
        face('tall', side * x, y, s - 0.25, w, h, hue);
        face(pick(['markA', 'markB', 'markC']), side * x, y + h * 0.04, s - 0.25, w * 0.86, h * 0.92, PALE[hue], rnd() < 0.2 ? 'blink' : 'glow');
        arm(side, x, y + h * 0.8, s, w);
      },
      // 面ごと光る短い看板
      solid(side, out, s, hue) {
        const w = r(1.5, 1.9), h = w * 2.1, x = out - w / 2 - 0.6, y = r(4.4, 7);
        box(side * x, y, s, w, h, 0.4, hue, 'glow');
        face('short', side * x, y + 0.1, s - 0.25, w * 0.9, h - 0.2, DEEP[hue]);
        arm(side, x, y + h * 0.7, s, w);
      },
      // 丸い看板
      round(side, out, s, hue) {
        const w = r(2, 2.5), x = out - w / 2 - 0.5, y = r(4.2, 5.5);
        put('cylinder', { x: side * x, y: y + w / 2, s: s - 0.15, w, h: 0.3, d: w, color: DEEP[hue], look: 'glow', rot: [-Math.PI / 2, 0, 0] });
        face('ring', side * x, y, s - 0.25, w, w, hue);
        face('ring', side * x, y + w * 0.14, s - 0.25, w * 0.72, w * 0.72, hue);
        face(['arrow', 'gem', 'rain'][hung % 3], side * x, y + w * 0.27, s - 0.25, w * 0.46, w * 0.46, PALE[hue]);
        arm(side, x, y + w / 2, s, w);
      },
    };
    const ORDER = ['tall', 'solid', 'tall', 'round', 'tall', 'tall', 'round', 'solid']; // 形を順に変えて、並びを単調にしない
    let hung = 0;
    const hang = (side, out, s, hue) => {
      signs[ORDER[hung++ % ORDER.length]](side, out, s, hue);
      shine(side * 5.45, s - 6, 1.25, 15, hue, 0.42, 'pool'); shine(side * 5.45, s - 5.5, 1.15, 13, hue, 0.65);
    };

    // --- 建物の列 ---
    // 225〜400 は低め：1周の継ぎ目で、遠くに急に現れないように
    const low = (s) => s > 222 && s < 400;
    // 空けておく所：[左右, 始まり, 終わり]  線路・輪の塔・大看板
    const KEEP = [[-1, 432, 446], [1, 432, 446], [-1, 199, 213], [1, 323, 338]];
    const blocked = (side, a, b) => KEEP.find(([k, from, to]) => k === side && a < to && b > from);
    let count = 0;
    for (const side of [-1, 1]) {
      for (let s = side < 0 ? 0.5 : 3; ;) {
        const d = pick([10, 13, 13, 17]);
        const keep = blocked(side, s, s + d);
        if (keep) { s = keep[2] + 0.5; continue; }
        if (s + d > LOOP - 0.5) break;
        const floors = low(s) ? 1 : pick([1, 1, 2]), step = r(11, 15), base = 4.2;
        const h = base + floors * step + 0.9, x = pick([10.2, 10.2, 11, 11.8]), w = 12, mid = s + d / 2;
        const tone = pick(WALLS), hue = pick([PINK, PINK, PINK, BLUE, BLUE]), dim = pick(['#3d4684', '#463f80']);
        box(side * (x + w / 2), 0, mid, w, h, d, tone);
        // 店の明かり
        const glow = pick(['#d99a74', '#c4788f', '#7386cc', '#d9a27c']);
        wall('shop', side, x - 0.07, 0.3, mid, d * 0.94, 2.6, glow);
        box(side * (x - 0.45), 3.2, mid, 0.9, 0.3, d * 0.94, pick(['#4a3f86', '#5b3a78', '#364a8c']));
        shine(side * 8.4, mid, 2, d * 0.95, glow, 0.7, 'pool');
        // 窓：消えている窓の上に、灯っている窓を重ねる
        const pane = pick(['grid', 'grid', 'bands']);
        for (let f = 0; f < floors; f++) {
          const y = base + f * step;
          wall(pane, side, x - 0.06, y, mid, d, step, dim, 'lit');
          face('grid', side * (x + w / 2), y, s - 0.06, w, step, dim, 'lit');
          if (pane === 'grid') wall(pick(['lit1', 'lit2', 'lit3']), side, x - 0.13, y, mid, d, step, pick(['#ffcf94', '#f5b98c', '#ffdcae']));
          if (rnd() < 0.7) face(pick(['lit1', 'lit2', 'lit3']), side * (x + w / 2), y, s - 0.13, w, step, '#f5bf90');
        }
        // 屋上：段、または水のタンク
        if (rnd() < 0.45) box(side * (x + w * 0.6), h, mid, w * 0.6, r(2, 4), d * 0.6, tone);
        else if (rnd() < 0.6) put('cylinder', { x: side * (x + 3), y: h, s: mid, w: 2.4, h: 2.6, d: 2.4, color: '#3a3570' });
        // ネオンのふち
        const k = count++ % 4;
        if (k === 0) box(side * (x - 0.1), h - 0.25, mid, 0.2, 0.22, d, hue, 'glow');
        if (k === 2) {
          box(side * (x - 0.1), base, s + 0.12, 0.2, h - base, 0.2, hue, 'glow');
          box(side * (x - 0.1), h - 0.2, mid, 0.2, 0.2, d, hue, 'glow');
        }
        // 看板
        const n = k === 1 ? 2 : 1;
        for (let i = 0; i < n; i++) hang(side, x, s + 1.5 + i * d * 0.55, i ? (hue === PINK ? BLUE : PINK) : hue);
        s += d + pick([0.6, 0.6, 1.2, 3.5]);
      }
      // 奥の高い建物
      for (let s = r(2, 14); ;) {
        const d = r(16, 26), h = low(s) ? r(24, 30) : r(34, 50), x = r(27, 34);
        if (s + d > LOOP) break;
        box(side * (x + 9), 0, s + d / 2, 18, h, d, '#3a3372');
        face('grid', side * (x + 9), h - 15, s - 0.1, 18, 14, '#4d468c', 'lit');
        wall(pick(['lit1', 'lit3']), side, x - 0.1, h - 15, s + d / 2, d, 14, '#e0a58c');
        s += d + r(6, 18);
      }

      // --- 縁石のそば（速さを感じる所） ---
      for (let s = 2.5, i = 0; s < LOOP; s += 5, i++) box(side * (ROAD + 0.18), 0, s, 0.36, 0.17, 5, i % 2 ? '#8d93c4' : '#565c92');
      for (let s = 5; s < LOOP; s += 10) {
        box(side * (ROAD + 0.75), 0, s, 0.16, 0.85, 0.16, '#6d73a8');
        box(side * (ROAD + 0.75), 0.85, s, 0.2, 0.16, 0.2, side < 0 ? '#8fc4ff' : '#ff9cc8', 'glow');
      }
      // 街灯
      for (let s = side < 0 ? 20 : 40; s < LOOP; s += 40) {
        const x = side * (ROAD + 1);
        box(x, 0, s, 0.18, 7.6, 0.18, '#4a4f86');
        box(x + side * 0.6, 7.6, s, 1.5, 0.14, 0.3, '#4a4f86');
        box(x + side * 0.8, 7.46, s, 0.9, 0.13, 0.36, '#fff0dc', 'glow');
      }
    }
    // 傘の人たち
    for (let i = 0; i < 26; i++) {
      const side = i % 2 ? 1 : -1, x = side * r(8, 9.1), s = (i + r(0.1, 0.9)) * LOOP / 26;
      put('person', { x, y: 0, s, w: 0.62, h: 1.5, d: 0.5, color: pick(['#5d5a9c', '#7a5c94', '#4b66a6']) });
      put('cone', { x, y: 1.5, s, w: 1.35, h: 0.45, d: 1.35, color: pick(['#e8a7c6', '#a9c4ee', '#e6e4f5']) });
    }

    // --- 目印 ---
    // 道をまたぐ看板。いちばん低い所で 7.8 m
    const gantry = (s, hue, draw) => {
      for (const side of [-1, 1]) box(side * (ROAD + 1.1), 0, s, 0.4, 8.4, 0.4, '#3f4480');
      box(0, 8.3, s, (ROAD + 1.3) * 2, 0.35, 0.4, '#3f4480');
      draw(s - 0.3);
    };
    // ① 大きな門
    gantry(62, PINK, (s) => {
      box(0, 7.9, s + 0.2, 15, 2.9, 0.5, DEEP[PINK], 'glow');
      face('wide', 0, 7.9, s - 0.1, 15, 2.9, PINK);
      face('markRow', 0, 8.2, s - 0.1, 11.5, 2.3, PALE[PINK]);
      face('arch', 0, 10.8, s - 0.1, 7.5, 5.2, PINK);
      face('arch', 0, 10.8, s - 0.1, 6.7, 4.4, BLUE);
    });
    // ② ちょうちんの通り
    for (let i = 0; i < 6; i++) {
      const s = 108 + i * 14, at = (t) => 8.9 + 2.6 * t * t, N = 9; // たるんだ線
      for (let j = 0; j < N; j++) {
        const t0 = (j / N) * 2 - 1, t1 = ((j + 1) / N) * 2 - 1, tm = (t0 + t1) / 2, dx = (t1 - t0) * 10, dy = at(t1) - at(t0);
        put('box', { x: tm * 10, y: (at(t0) + at(t1)) / 2, s, w: Math.hypot(dx, dy), h: 0.06, d: 0.06, color: '#6a62a8', rot: [0, 0, Math.atan2(dy, dx)] });
        put('sphere', { x: tm * 10, y: at(tm) - 1.05, s, w: 0.85, h: 1, d: 0.85, color: (i + j) % 3 ? '#ffb596' : '#ff7fb2', look: 'glow' });
      }
    }
    // ③ 輪の塔（左）
    box(-15, 0, 206, 9.4, 34, 9.4, '#3a3372');
    wall('bands', -1, 10.2, 6, 206, 9.4, 14, '#5a51a0', 'lit');
    wall('shop', -1, 10.2, 0.3, 206, 9, 2.6, '#c4788f');
    for (const [size, hue] of [[11, PINK], [8, BLUE], [4.4, PALE[PINK]]]) face('ring', -14, 27 - size / 2, 201.1, size, size, hue);
    // ④ 青い案内板
    gantry(262, BLUE, (s) => {
      box(1.7, 7.8, s, 8.6, 3.4, 0.25, '#234a9c', 'glow');
      face('board', 1.7, 7.8, s - 0.18, 8.6, 3.4, '#8cc6ff');
      face('fork', 1.7, 8.3, s - 0.18, 4.8, 2.4, '#eaf5ff');
    });
    // ⑤ 夕日の大看板（右）
    box(17, 0, 331, 13, 8, 13, '#2f2c60');
    wall('shop', 1, 10.4, 0.3, 331, 12, 2.6, '#d99a74');
    box(10.05, 3.2, 331, 0.9, 0.3, 12, '#5b3a78');
    face('shop', 17, 0.3, 324.4, 12, 2.6, '#c4788f');
    for (const y of [4.4, 6.2]) box(17, y, 324.45, 12, 0.7, 0.1, '#5a4a9c');
    for (const x of [9.5, 13.5]) box(x, 0, 331, 0.35, 10, 0.35, '#3f4480');
    box(11.5, 10, 330, 9.5, 7, 0.6, DEEP[PINK], 'glow');
    face('board', 11.5, 10, 329.6, 9.5, 7, PINK);
    face('sunset', 11.5, 10, 329.6, 8, 6.6, '#ffae9c');
    // ⑥ 音の波形の門
    gantry(376, PINK, (s) => {
      box(0, 7.8, s, 14.4, 1.9, 0.3, DEEP[BLUE], 'glow');
      face('wide', 0, 7.8, s - 0.2, 14.4, 1.9, BLUE);
      for (const side of [-1, 1]) face('bars', side * 3.5, 8.05, s - 0.2, 6.4, 1.4, side < 0 ? PINK : PALE[BLUE], 'blink');
    });
    // ⑦ 電車の橋
    for (const side of [-1, 1]) for (const x of [ROAD + 1.4, 20]) box(side * x, 0, 439, 1.3, 8, 4, '#4a4788');
    box(0, 8, 439, 76, 1.3, 6.4, '#454284');
    box(0, 8.15, 435.7, 76, 0.2, 0.2, BLUE, 'glow');
    box(0, 9.3, 435.9, 76, 0.7, 0.15, '#5a57a0');
    box(-4, 9.5, 439, 52, 3.3, 3, '#aab0dc');
    face('train', -4, 11, 437.4, 50, 1.05, '#ffe6bd');
    box(-4, 10.5, 437.42, 52, 0.25, 0.1, PINK, 'glow');
  },

  // 流れない遠景：月と、霧に沈む高層街
  far({ far }) {
    far(new THREE.CircleGeometry(30, 40), { color: '#5a4596', x: -4, y: 58, z: -345, look: 'glow', opacity: 0.35 });
    far(new THREE.CircleGeometry(22, 40), { color: '#8a6cb8', x: -4, y: 58, z: -344, look: 'glow', opacity: 0.35 });
    far(new THREE.CircleGeometry(14.5, 48), { color: '#ffdccb', x: -4, y: 58, z: -343 });
    const towers = [[-62, 20, 52], [-44, 14, 66], [-31, 13, 47], [-15, 11, 30], [-3, 10, 37], [9, 9, 30], [20, 12, 58], [33, 14, 46], [48, 16, 70], [66, 20, 50]];
    far(mergeGeometries(towers.map(([x, w, h]) => new THREE.PlaneGeometry(w, h).translate(x, h / 2, 0))), { color: '#33276a', z: -335 });
    const specks = towers.flatMap(([x, w, h], i) => [0, 1, 2, 3].map((k) => new THREE.PlaneGeometry(1.3, 1).translate(x + (((i * 7 + k * 5) % 6) / 6 - 0.42) * w, h - 4 - k * 4.5, 0)));
    far(mergeGeometries(specks), { color: '#f0b08e', z: -334 });
    // 足もとの霧
    for (const [h, opacity] of [[14, 1], [20, 0.5], [28, 0.4]]) far(new THREE.PlaneGeometry(700, h * 2), { color: HAZE, z: -330 + opacity, opacity });
  },
};
