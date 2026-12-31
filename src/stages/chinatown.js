import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG } from '../config.js';
import { bx, times, facet } from './day.js';
import { h, v, line, curve, rect, grass, GLYPHS, glyph } from './chinatown-morning.js';

// チャイナタウン：雨上がりの宵、湿った青緑の霧。看板が何層にも張り出した谷を抜け、奥に巨大な塔。赤が主役
const HAZE = '#69a093';
const RED = '#e2402c', CREAM = '#f4e6be', AMBER = '#eb9a33', MINT = '#8fe3c4';
const DARK = '#12211f', CASE = '#1d302d', STEEL = '#2b4340';
const WALLS = ['#35544d', '#3d574c', '#2d4b4c', '#4d594a', '#465348', '#38504f'];

// --- 足した漢字。100×100 の升、y は下向き（書き方は chinatown-morning.js と同じ） ---
const MORE = {
  中: [...rect(17, 28, 83, 64), v(50, 4, 97)],
  酒: [curve(9, 9, 18, 14, 24, 23, 7, 10), curve(4, 36, 13, 41, 19, 49, 7, 10), line([[7, 92], [25, 62]], 10, 5), h(31, 12, 97, 8), ...rect(39, 34, 89, 92),
    line([[56, 12], [56, 44], [43, 60]], 8, 6), line([[73, 12], [73, 57], [89, 57]], 8, 7), h(39, 75, 89, 8)],
  店: [v(53, 2, 16), h(13, 17, 96), curve(18, 13, 20, 66, 5, 96, 10, 5), v(57, 25, 58), h(57, 39, 90), ...rect(33, 59, 86, 92)],
  書: [h(20, 14, 79, 7), v(77, 14, 37, 8), h(4, 25.5, 96, 7), h(20, 37, 81, 7), h(14, 48, 86, 7), v(50, 3, 59, 9), h(5, 59, 95, 7), ...rect(25, 70, 75, 95), h(25, 82.5, 75, 7)],
  牙: [h(13, 12, 88), line([[31, 12], [23, 45], [95, 45]], 10, 9), line([[64, 12], [64, 93], [47, 88]], 10.5, 5), curve(60, 46, 42, 74, 6, 88)],
  美: [curve(27, 2, 33, 8, 37, 17, 7, 10), curve(74, 2, 69, 10, 62, 17, 10, 6), h(13, 20, 87, 8), h(19, 34, 81, 8), v(50, 20, 49, 9), h(7, 49, 93, 8), h(5, 67, 95, 8),
    curve(49, 52, 50, 88, 7, 96, 10, 5), curve(52, 69, 64, 90, 94, 95, 6, 11)],
  食: [curve(51, 2, 36, 23, 4, 38), curve(49, 2, 64, 23, 96, 38, 6, 11), curve(44, 21, 50, 25, 53, 31, 7, 9), h(26, 36, 75, 8), h(26, 50, 75, 8), h(26, 64, 75, 8), v(73, 36, 64, 9),
    line([[28, 36], [28, 93], [52, 84]], 10, 5), curve(88, 68, 78, 77, 63, 82, 10, 6), curve(48, 65, 60, 86, 93, 96, 6, 11)],
  電: [h(17, 7, 83, 7), line([[8, 35], [8, 21], [92, 21], [92, 35]], 7.5), v(50, 7, 49, 8), h(20, 32, 40, 6), h(20, 43, 40, 6), h(60, 32, 80, 6), h(60, 43, 80, 6),
    ...rect(21, 56, 78, 82).map((s) => ({ ...s, a: 8, b: 8 })), h(21, 69, 78, 7), line([[49, 56], [49, 91], [55, 96], [87, 96], [93, 85]], 8.5, 6)],
  旅: [curve(24, 2, 28, 7, 30, 15, 7, 9), h(3, 21, 49, 8), curve(20, 21, 22, 72, 4, 95, 9, 5), line([[20, 43], [43, 43], [40, 88], [34, 94], [24, 89]], 8.5, 5),
    curve(63, 2, 58, 18, 47, 30, 9, 5), h(58, 16, 97, 8), curve(91, 29, 78, 38, 57, 41, 9, 6), line([[60, 40], [60, 92], [76, 82]], 9, 5), curve(93, 51, 86, 60, 77, 65, 9, 5), curve(72, 40, 75, 78, 97, 95, 7, 11)],
  飯: [curve(26, 2, 18, 20, 3, 34, 9, 5), curve(25, 2, 32, 15, 47, 26, 6, 9), curve(20, 19, 25, 23, 27, 29, 6, 8), h(9, 35, 42, 7), h(9, 48, 42, 7), h(9, 61, 42, 7), v(40, 35, 61, 8),
    line([[11, 35], [11, 92], [33, 82]], 8.5, 5), curve(29, 66, 38, 77, 43, 90, 6, 9), curve(94, 5, 78, 13, 55, 14, 9, 7), curve(57, 12, 60, 70, 43, 97, 9, 5),
    h(57, 38, 91, 8), curve(88, 38, 80, 80, 51, 96, 9, 5), curve(63, 46, 72, 82, 98, 95, 6, 10)],
  藥: [h(6, 13, 94, 7), v(31, 3, 22, 8), v(69, 3, 22, 8), curve(54, 21, 51, 27, 47, 31, 7, 5), ...rect(38, 33, 62, 59).map((s) => ({ ...s, a: 6.5, b: 6.5 })), h(38, 46, 62, 6),
    ...[0, 61].flatMap((x) => [line([[x + 20, 24], [x + 9, 37], [x + 23, 40]], 6.5, 6), line([[x + 29, 32], [x + 9, 57], [x + 28, 54]], 6.5, 6), line([[x + 23, 46], [x + 31, 61]], 5, 7)]),
    h(5, 70, 95, 7), v(50, 60, 98, 8), curve(46, 72, 32, 88, 7, 94, 8, 5), curve(54, 72, 68, 88, 94, 94, 5, 9)],
  麵: [h(3, 11, 49, 6.5), v(26, 2, 38, 7), line([[13, 14], [3, 28]], 6, 4), line([[13, 18], [20, 27]], 5, 6), line([[39, 14], [31, 28]], 6, 4), line([[39, 18], [47, 27]], 5, 6), curve(25, 29, 18, 38, 3, 45, 7, 4), curve(27, 29, 34, 38, 49, 45, 5, 7),
    curve(23, 44, 17, 58, 3, 68, 7, 5), h(17, 54, 42, 6.5), curve(40, 54, 32, 82, 4, 97, 7, 4), line([[13, 64], [26, 82], [42, 91], [64, 94], [98, 94]], 5, 7),
    h(50, 8, 98, 7), curve(76, 8, 74, 16, 69, 24, 7, 5), ...rect(56, 25, 94, 81).map((s) => ({ ...s, a: 7, b: 7 })), v(68, 25, 81, 6), v(82, 25, 81, 6), h(68, 43, 82, 6), h(68, 62, 82, 6)],
  龍: [v(26, 1, 12, 8), h(5, 13, 48, 7), line([[15, 18], [19, 31]], 6, 8), line([[38, 18], [33, 31]], 8, 6), h(3, 34, 50, 7), curve(12, 45, 13, 82, 4, 97, 8, 5), line([[12, 45], [43, 45], [43, 93], [34, 96]], 8, 5), h(12, 60, 43, 6.5), h(12, 74, 43, 6.5),
    v(60, 2, 27, 8), h(60, 12, 93, 7), line([[60, 27], [91, 27], [91, 44], [60, 44]], 7.5), line([[60, 44], [60, 89], [66, 95], [91, 95], [96, 82]], 8, 6), h(60, 57, 90, 6), h(60, 69, 90, 6), h(60, 81, 90, 6)],
};
const CHARS = { ...GLYPHS, ...MORE };
// はらいの点を間引いて、字を3段階の細かさで作る：大きい字・ふつう・遠い字
const LOD = { '': [0, 1, 2, 3, 4, 5], '~': [0, 2, 5], '-': [0, 3, 5] };
const smooth = (p) => p.length === 6 && p.every(([x, y], i) => { // 角のある線は間引かない（字が変わってしまう）
  if (!i || i === 5) return true;
  const a = Math.atan2(y - p[i - 1][1], x - p[i - 1][0]), b = Math.atan2(p[i + 1][1] - y, p[i + 1][0] - x);
  return Math.cos(a - b) > 0.8;
});
const thin = (strokes, keep) => strokes.map((k) => (smooth(k.p) ? { ...k, p: keep.map((i) => k.p[i]) } : k));

// --- 平らな部品（+Z 向き・底の中心が原点） ---
const quad = (x0, y0, x1, y1, z = 0) => new THREE.PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, z);
const frame = (w, hh, t) => mergeGeometries([quad(-w / 2, 0, w / 2, t), quad(-w / 2, hh - t, w / 2, hh), quad(-w / 2, t, -w / 2 + t, hh - t), quad(w / 2 - t, t, w / 2, hh - t)]).scale(1 / w, 1 / hh, 1);
// 看板の大きさ：n 字、字の大きさ 1 のとき [幅, 高さ]
const tallSize = (n) => [1.36, n * 1.08 + 0.32], wideSize = (n) => [n * 1.12 + 0.34, 1.36];

function townShapes(shape) {
  for (const [name, strokes] of Object.entries(CHARS)) for (const [mark, keep] of Object.entries(LOD)) shape(name + mark, mergeVertices(glyph(thin(strokes, keep))));
  shape('quad', quad(-0.5, 0, 0.5, 1));
  shape('case', bx(1, 1, 1, 0, 0, 0)); // 奥の面を抜いた箱
  for (const n of [1, 2, 3]) {
    shape(`tall${n}`, frame(...tallSize(n), 0.07)); shape(`wide${n}`, frame(...wideSize(n), 0.07));
  }
  const round = (r, x = 0) => new THREE.CircleGeometry(r, 24).translate(x, 0.5, 0);
  shape('round', round(0.5));
  shape('hoop', new THREE.RingGeometry(0.44, 0.48, 28).translate(0, 0.5, 0));
  shape('drum', new THREE.CylinderGeometry(0.5, 0.5, 1, 20, 1, true).rotateX(Math.PI / 2).translate(0, 0.5, 0));

  // 建物の1面：4列 × 4階。奥行きだけはメートル
  const cell = (c, r) => [(c + 0.5) / 4 - 0.5, r / 4];
  const all = times(16, (i) => [i % 4, i >> 2]);
  const pane = ([c, r], z) => { const [x, y] = cell(c, r); return quad(x - 0.085, y + 0.075, x + 0.085, y + 0.19, z); };
  shape('panes', mergeGeometries(all.map((p) => pane(p, 0.04))));
  shape('litA', mergeGeometries([[0, 1], [2, 0], [3, 2], [1, 3]].map((p) => pane(p, 0.08))));
  shape('litB', mergeGeometries([[1, 0], [0, 2], [2, 3]].map((p) => pane(p, 0.08))));
  shape('cages', mergeGeometries([[0, 0], [1, 0], [3, 0], [0, 1], [2, 1], [3, 1], [1, 2], [2, 2], [0, 3], [3, 3]].flatMap(([c, r]) => { // 柵で囲ったベランダ
    const [x, y] = cell(c, r);
    return [bx(0.21, 0.012, 0.95, x, y + 0.03, 0.48), ...[0.09, 0.15, 0.205].map((k) => quad(x - 0.105, y + k, x + 0.105, y + k + 0.007, 0.95)),
      ...times(5, (i) => quad(x - 0.1 + i * 0.049, y + 0.04, x - 0.096 + i * 0.049, y + 0.21, 0.95)), bx(0.21, 0.01, 0.95, x, y + 0.21, 0.48)];
  })));
  shape('coolers', mergeGeometries([[0, 0], [2, 0], [1, 1], [3, 1], [0, 2], [3, 2], [2, 3]].map(([c, r]) => { // 室外機
    const [x, y] = cell(c, r);
    return bx(0.075, 0.045, 0.6, x + 0.125 - 0.02, y + 0.09, 0.3);
  })));
  shape('pipes', mergeGeometries([bx(0.02, 1, 0.22, -0.49, 0, 0.11), bx(0.012, 1, 0.16, 0.245, 0, 0.08), bx(0.25, 0.012, 0.2, 0.12, 0.52, 0.1)]));
  // 物干し竿：壁から道へ突き出す。布は手前を向く
  shape('pole', mergeGeometries([bx(2.4, 0.05, 0.05, 0, 1.2, 0)]));
  shape('cloth', mergeGeometries([quad(-1, 0.3, -0.5, 1.2), quad(-0.4, 0.55, -0.05, 1.2), quad(0.05, 0.15, 0.5, 1.2), quad(0.6, 0.6, 1, 1.2)]));
  // 屋上看板の足場
  shape('scaffold', mergeGeometries([...times(5, (i) => bx(0.02, 1, 0.3, (i - 2) * 0.24, 0, 0)), ...times(3, (i) => bx(1, 0.03, 0.3, 0, i * 0.45, 0)),
    ...times(4, (i) => new THREE.PlaneGeometry(0.34, 0.025).rotateZ(i % 2 ? 1.05 : -1.05).translate((i - 1.5) * 0.24, 0.25, 0.1))]));
  shape('antenna', mergeGeometries([bx(0.06, 1, 0.06, 0, 0, 0), ...times(4, (i) => bx(0.9 - i * 0.16, 0.012, 0.05, 0, 0.6 + i * 0.1, 0))]));
  // 巨大な塔の、細かい窓
  let seed = 7;
  const chance = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const name of ['dotsA', 'dotsB']) shape(name, mergeGeometries(times(12 * 14, (i) => i).filter(() => chance() < 0.4)
    .map((i) => { const x = (i % 12 + 0.5) / 12 - 0.5, y = Math.floor(i / 12) / 14; return quad(x - 0.022, y + 0.02, x + 0.022, y + 0.045); })));
  // 道をまたぐ電線の束。x はメートル
  for (const [name, sags] of [['wiresA', [1.2, 1.9, 2.3]], ['wiresB', [0.8, 2.1]]]) shape(name, mergeGeometries(sags.flatMap((sag, k) => times(6, (i) => {
    const at = (x) => k * 0.7 + (k % 2 ? x * 0.05 : -x * 0.03) - sag * (1 - (x / 12) ** 2), a = -12 + i * 4, b = a + 4, y1 = at(a), y2 = at(b);
    return new THREE.PlaneGeometry(Math.hypot(4, y2 - y1), 0.07).rotateZ(Math.atan2(y2 - y1, 4)).translate((a + b) / 2, (y1 + y2) / 2, k * 0.5);
  }))));
  // 店の中の影：棚・品物・立つ人
  shape('shelves', mergeGeometries([...[0.3, 0.55, 0.78].map((y) => quad(-0.5, y, 0.5, y + 0.03)), ...times(14, (i) => { const y = [0.33, 0.58, 0][i % 3], x = -0.46 + i * 0.068; return quad(x, y, x + 0.045, y + 0.08 + (i * 5 % 4) * 0.035); }),
    quad(0.12, 0, 0.26, 0.55), quad(0.155, 0.57, 0.225, 0.68), quad(-0.5, 0.9, 0.5, 1)]));
  // 屋台：台と、斜めの幌
  shape('counter', bx(1, 1, 1, 0, 0, 0));
  shape('tarp', facet(mergeGeometries([new THREE.PlaneGeometry(1, 1.12).rotateX(-1.15).translate(0, 0.2, 0), quad(-0.5, -0.12, 0.5, 0, 0.5)])));
  shape('steam', mergeVertices(glyph([curve(36, 100, 14, 72, 38, 50, 9, 13), curve(38, 50, 62, 26, 40, 0, 13, 1), curve(64, 100, 86, 80, 66, 62, 7, 9), curve(66, 62, 48, 44, 68, 26, 9, 1)]))); // 湯気のすじ
  shape('pot', new THREE.CylinderGeometry(0.5, 0.42, 1, 10).translate(0, 0.5, 0));
  shape('sheen', new THREE.CircleGeometry(0.5, 16).rotateX(-Math.PI / 2));
}

// 使う言葉。どれもふつうの店の種類
const WORDS = ['酒店', '茶', '藥', '麵', '書店', '大酒店', '牙', '水電', '美食', '金', '飯店', '中藥', '魚', '麵包', '旅店', '花店', '米酒', '龍', '水果', '電', '豆花', '酒', '大包', '花茶'];
// 光る箱の看板：[面, 字]
const LIT = { red: [RED, '#fff0cf'], cream: [CREAM, '#c22b1d'], ink: [CREAM, '#1d302b'], amber: [AMBER, '#3a1510'], mint: [MINT, '#123a35'] };
const TUBE = { red: ['#3a1613', '#ff5a40', '#ffd2b8'], amber: ['#33220f', '#f0a23c', '#ffe5ac'], mint: ['#10302c', '#6fd9b8', '#d6fff0'] };
const PAINT = [['#7a3027', '#d9b98a'], ['#345650', '#cfd3b4'], ['#9a8a63', '#5c241c'], ['#24474a', '#d3a95e'], ['#b7ab88', '#33504a']];
const PASS = 250, PIPE = 432;                  // 高架道路・道をまたぐ配管
const OPEN = [[PASS - 8, PASS + 8]];           // 建物を置かない所

export const chinatown = {
  id: 'chinatown', name: 'チャイナタウン', dark: true,
  sky: [[0, HAZE], [0.07, HAZE], [0.17, '#4a7f77'], [0.3, '#2a5555'], [0.6, '#12323a'], [1, '#0b2125']],
  fog: [HAZE, 26, CFG.view],
  road: { ground: '#2a3d3a', asphalt: '#526869', line: '#dde6da', center: '#cda650' },
  light: { hemi: ['#e8f4ea', '#8fa195', 1.95], sun: ['#fff0dc', 1.7, [-9, 30, 2]] },
  traffic: '#a9bdb3',

  build({ put, shape, rnd, LOOP, ROAD }) {
    townShapes(shape);
    const r = (a, b) => a + (b - a) * rnd();
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const box = (x, y, s, w, hh, d, color, look) => put('case', { x, y, s, w, h: hh, d, color, look });
    const face = (kind, x, y, s, w, hh, color, look = 'glow') => put(kind, { x, y, s, w, h: hh, d: 1, color, look });
    const wall = (kind, side, front, y, s, w, hh, d, color, look) => put(kind, { x: side * front, y, s, w, h: hh, d, color, look, rot: [0, -side * Math.PI / 2, 0] });

    // --- 看板 ---
    const letter = (c, size, high = 0) => c + (size >= 2.3 ? '' : size >= 1.15 && high < 17 ? '~' : '-');
    let spoken = 0;
    const say = (max) => { let w; do w = WORDS[spoken++ % WORDS.length]; while (w.length > max); return w; };
    // 1枚ぶん。x は中心、y は下の端。style = ['lit' | 'tube' | 'paint', 色]
    const sign = ({ side, x, y, s, text, size, wide, style: [kind, tone], arm = true, blink }) => {
      const n = text.length, [w, hh] = (wide ? wideSize(n) : tallSize(n)).map((k) => k * size), X = side * x;
      const [board, ink, core] = kind === 'lit' ? LIT[tone] : kind === 'tube' ? TUBE[tone] : PAINT[tone];
      const look = kind === 'paint' ? 'lit' : 'glow', frameKind = `${wide ? 'wide' : 'tall'}${n}`;
      box(X, y, s, w + 0.16, hh + 0.16, 0.42, kind === 'lit' ? CASE : kind === 'tube' ? DARK : '#26352f');
      face('quad', X, y + 0.08, s - 0.25, w, hh, board, look);
      if (kind !== 'paint') face(frameKind, X, y + 0.08, s - 0.29, w * 0.94, hh * (wide ? 0.88 : 0.96), ink, look);
      [...text].forEach((c, i) => {
        const cx = wide ? X + (i - (n - 1) / 2) * 1.12 * size : X, cy = wide ? y + 0.08 + 0.18 * size : y + 0.08 + hh - 0.2 * size - (i + 1) * 1.08 * size + 0.08 * size;
        face(letter(c, size, y), cx, cy, s - 0.33, size, size, core || ink, blink ? 'blink' : look);
      });
      if (arm) { // 壁からの腕
        const edge = x + w / 2, len = 12 - edge;
        if (len > 0.2) for (const k of hh > 2.5 ? [0.15, 0.8] : [0.6]) box(side * (edge + len / 2), y + hh * k, s, len, 0.12, 0.12, STEEL);
      }
    };
    // 壁に平らに付けた縦看板。w は壁に沿った幅
    const banner = (side, front, y, s, text, size, [kind, tone]) => {
      const n = text.length, [w, hh] = tallSize(n).map((k) => k * size), look = kind === 'paint' ? 'lit' : 'glow';
      const [board, ink, core] = kind === 'lit' ? LIT[tone] : kind === 'tube' ? TUBE[tone] : PAINT[tone];
      wall('case', side, front - 0.6, y, s, w + 0.2, hh + 0.2, 1.2, CASE);
      wall('quad', side, front - 1.25, y + 0.1, s, w, hh, 1, board, look);
      if (kind !== 'paint') wall(`tall${n}`, side, front - 1.29, y + 0.1, s, w * 0.94, hh * 0.96, 1, ink, look);
      [...text].forEach((c, i) => wall(letter(c, size), side, front - 1.33, y + 0.18 + hh - 0.2 * size - (i + 1) * 1.08 * size, s, size, size, 1, core || ink, look));
    };
    const disc = (side, x, y, s, w, c, [board, ink]) => { // 丸い看板
      put('drum', { x: side * x, y, s, w, h: w, d: 0.5, color: CASE });
      face('round', side * x, y, s - 0.25, w, w, board); face('hoop', side * x, y, s - 0.29, w, w, ink);
      face(letter(c, w * 0.6), side * x, y + w * 0.2, s - 0.33, w * 0.6, w * 0.6, ink);
      box(side * (x + (12 - x) / 2), y + w * 0.5, s, 12 - x, 0.14, 0.14, STEEL);
    };

    // 看板どうしがめり込まないよう、置いた場所を覚えておく
    const placed = [];
    const clear = (side, x, y, w, hh, s) => !placed.some((p) => p.side === side && Math.abs(p.s - s) < 0.7 && Math.abs(p.x - x) < (p.w + w) / 2 + 0.15 && y < p.y + p.h + 0.15 && p.y < y + hh + 0.15);
    // 通りの性格：区画ごとに、光る箱・管・古い板の割合と色を変える
    const MOODS = [
      { until: 110, lit: ['red', 'red', 'cream', 'amber'], tube: ['red', 'red', 'amber'] },       // 旅館の並び
      { until: 235, lit: ['cream', 'amber', 'red', 'ink'], tube: ['amber', 'red', 'mint'] },      // 食べ物
      { until: 350, lit: ['ink', 'red', 'mint', 'cream'], tube: ['mint', 'red', 'red'] },         // 電気と薬
      { until: 481, lit: ['red', 'red', 'cream', 'ink'], tube: ['red', 'amber', 'red'] },
    ];
    const styled = (s, bright) => {
      const mood = MOODS.find((k) => s < k.until), k = rnd();
      return k < bright ? ['lit', pick(mood.lit)] : k < bright + 0.36 ? ['tube', pick(mood.tube)] : ['paint', Math.floor(rnd() * PAINT.length)];
    };
    const GIANTS = [[-1, 74], [1, 38], [1, 142], [-1, 178], [1, 212], [-1, 306], [1, 338], [-1, 392], [1, 456]]; // 特別に大きい看板のまわりは空ける
    // 層：y と、道の側の端 inner と、間隔・字の大きさ・横長の割合・光る割合
    const TIERS = [
      { y: [4.3, 5.3], inner: [7.1, 9.4], step: [2.6, 4.4], size: [0.72, 1.05], wide: 0.4, bright: 0.3 },
      { y: [7.55, 8.3], inner: [3.8, 6.6], step: [4.6, 7.5], size: [1.05, 1.6], wide: 0.8, bright: 0.34 },
      { y: [9.2, 11], inner: [2.7, 6.4], step: [6, 10], size: [1.3, 2], wide: 0.65, bright: 0.38 },
      { y: [11.8, 14.5], inner: [4.8, 8], step: [4.6, 8], size: [1.4, 2.3], wide: 0.4, bright: 0.34 },
      { y: [5.6, 7.4], inner: [8.4, 9.9], step: [3.4, 6], size: [1, 1.5], wide: 0.15, bright: 0.36 },
      { y: [9.6, 13], inner: [7.6, 9.4], step: [3.6, 6.4], size: [1.2, 1.9], wide: 0.2, bright: 0.32 },
      { y: [16.5, 21], inner: [5.4, 8.6], step: [7, 12], size: [1.9, 3], wide: 0.4, bright: 0.3 },
    ];
    for (const side of [-1, 1]) TIERS.forEach((tier, level) => {
      for (let s = r(1, 5); s < LOOP - 1; s += r(...tier.step)) {
        if (OPEN.some(([a, b]) => s > a - 1 && s < b + 1)) continue;
        if (level && GIANTS.some(([k, at]) => k === side && at - s > -2 && at - s < 14)) continue;
        const wide = rnd() < tier.wide, text = say(level === 1 || level === 2 ? (wide ? 3 : 2) : 3), y = r(...tier.y), inner = Math.max(r(...tier.inner), y < 9 ? 3.7 : 0, y > 10.6 ? 4.4 : 0);
        let size = r(...tier.size), [w, hh] = wide ? wideSize(text.length) : tallSize(text.length);
        if (level === 0) size = Math.min(size, 2.9 / hh);
        size = Math.min(size, (11.6 - inner) / w); w *= size; hh *= size;
        const x = inner + w / 2;
        if (!clear(side, x, y, w, hh, s)) continue;
        placed.push({ side, x, y, w, h: hh, s });
        sign({ side, x, y, s, text, size, wide, style: styled(s, tier.bright), blink: level === 0 && rnd() < 0.05 });
      }
    });
    // 特別に大きい看板
    const giant = (side, s, x, y, text, size, wide, style) => sign({ side, x, y, s, text, size, wide, style });
    giant(1, 38, 8.6, 8.2, '大酒店', 3.3, false, ['lit', 'red']);
    giant(-1, 74, 7.6, 9.2, '龍', 5.4, false, ['tube', 'red']);
    disc(1, 7.6, 9, 142, 6.6, '麵', LIT.cream);
    giant(-1, 178, 7.7, 9.4, '美食', 3.3, true, ['lit', 'amber']);
    giant(1, 212, 8.4, 8.4, '茶', 4.6, false, ['lit', 'ink']);
    giant(-1, 306, 8.5, 8, '水電', 3.6, false, ['tube', 'mint']);
    disc(1, 7.8, 8.6, 338, 6.2, '藥', LIT.red);
    giant(-1, 392, 8.5, 8, '飯店', 3.9, false, ['lit', 'red']);
    giant(1, 456, 7.8, 9.2, '酒', 5, false, ['lit', 'cream']);

    // --- 手前の建物：汚れた高い棟。窓・檻のベランダ・室外機・配管 ---
    for (const side of [-1, 1]) {
      for (let s = side < 0 ? 0 : 0.6; s < LOOP - 4;) {
        const open = OPEN.find(([a, b]) => s < b && s + 8 > a);
        if (open) { s = open[1]; continue; }
        let d = r(9, 14); if (LOOP - s - d < 6) d = LOOP - s - 0.2;
        const next = OPEN.find(([a]) => a > s && s + d > a); if (next) d = next[0] - s;
        const at = s + d / 2, front = r(11.9, 12.7), low = rnd() < 0.4, floors = low ? 1 : pick([2, 2, 3]), top = 4.4 + floors * 12.8 + r(0, 2), depth = r(11, 15), tone = pick(WALLS), x = side * (front + depth / 2);
        box(x, 0, at, depth, top, d, tone);
        for (let f = 0; f < floors; f++) {
          const y = 4.4 + f * 12.8;
          wall('panes', side, front, y, at, d * 0.96, 12.8, 1, '#132423');
          wall(pick(['litA', 'litB']), side, front, y, at, d * 0.96, 12.8, 1, pick(['#c99a52', '#a9b98a', '#d8b875', '#7fae97']), 'glow');
          if (f < 2) wall('coolers', side, front, y, at, d * 0.96, 12.8, 1, '#8b9a8c');
          if (f < 2 && rnd() < 0.55) wall('cages', side, front, y, at, d * 0.96, 12.8, 1, pick(['#4a625a', '#6b5347', '#3f5750']));
          wall('pipes', side, front, y, at, d * 0.96, 12.8, 1, pick(['#4b6059', '#6a5548']));
        }
        if (rnd() < 0.5) {
          const y = r(6.5, 13), z = s + r(1, d - 1);
          put('pole', { x: side * (front - 1.2), y, s: z, w: 1, h: 1, d: 1, color: STEEL });
          put('cloth', { x: side * (front - 1.2), y, s: z - 0.05, w: 1, h: 1, d: 1, color: pick(['#b9b79c', '#7d9a8e', '#9c5145', '#c8a878']) });
        }
        for (let k = d * 0.25; k < d - 1; k += d * 0.5) if (rnd() < 0.72) { const text = say(3), size = r(1.5, 2.3); banner(side, front, r(5.4, 8), s + k, text, size, styled(s, 0.5)); }
        // 屋上：看板・水槽・アンテナ
        if (low || rnd() < 0.3) {
          const w = r(8, 10.5), size = w / wideSize(2)[0], X = front + w / 2 - 1.5;
          put('scaffold', { x: side * X, y: top, s: at, w, h: 3.2, d: 2, color: STEEL });
          sign({ side, x: X, y: top + 2.6, s: at - 0.6, text: say(2), size, wide: true, style: styled(at, 0.6), arm: false });
        }
        box(side * (front + r(4, 8)), top, at + 1, 3, 2.6, 3, '#38504a');
        put('antenna', { x: side * (front + 1.5), y: top, s: at - d * 0.3, w: 2.2, h: r(4, 7), d: 1, color: STEEL });

        // 1階の店
        const shop = pick(['#d8a35c', '#cfc08a', '#86b59c', '#d9ac6c', '#c08050']);
        wall('case', side, front, 0, at, d - 0.3, 4.1, 0.5, pick(['#2c4a44', '#4a3129', '#263b3c']));
        const bays = d > 11 ? 3 : 2, bw = (d - 1) / bays;
        for (let i = 0; i < bays; i++) {
          const on = rnd() < 0.78, z = at + (i - (bays - 1) / 2) * bw;
          wall('quad', side, front - 0.3, 0.35, z, bw * 0.8, 2.5, 1, on ? shop : '#3c524c', 'glow');
          if (on) wall('shelves', side, front - 0.34, 0.35, z, bw * 0.8, 2.5, 1, new THREE.Color(shop).lerp(new THREE.Color('#4a2c22'), 0.55), 'glow');
        }
        const [kind, tone2] = styled(at, 0.5), text = say(3), sz = 0.8; // 店の上の横看板
        const [board, ink] = kind === 'lit' ? LIT[tone2] : kind === 'tube' ? [TUBE[tone2][0], TUBE[tone2][1]] : PAINT[tone2], look = kind === 'paint' ? 'lit' : 'glow';
        wall('quad', side, front - 0.34, 3.1, at, d - 0.8, 1.05, 1, board, look);
        [...text].forEach((c, i) => wall(`${c}-`, side, front - 0.38, 3.22, at - side * (i - (text.length - 1) / 2) * 1.5, sz, sz, 1, ink, look));
        if (rnd() < 0.6) wall('tarp', side, front - 0.95, 2.75, at - d * 0.15, d * 0.6, 1.2, 1.5, pick(['#a63a2c', '#2f6a60', '#b58a4a', '#4f6f69']));
        s += d + (rnd() < 0.3 ? r(1, 2.2) : 0);
      }
    }

    // --- 奥にそびえる巨大な塔 ---
    for (const side of [-1, 1]) for (let s = side < 0 ? 12 : 34; s < LOOP - 12; s += r(36, 48)) {
      const w = r(18, 26), d = r(20, 28), hh = r(62, 105), x = side * (r(30, 40) + w / 2), tone = pick(['#1b3233', '#20393a', '#1a2f2d']);
      box(x, 0, s, w, hh, d, tone); box(x - side * w * 0.1, hh * 0.45, s, w * 1.25, 7, d * 1.12, '#17292a'); // 張り出した階
      for (let i = 0; i < 3; i++) {
        const lamp = pick(['#b08f4e', '#7ea889', '#c2a765']), y = 10 + i * 17;
        face(i % 2 ? 'dotsA' : 'dotsB', x, y, s - d / 2 - 0.1, w * 0.92, 17, lamp);
        wall(i % 2 ? 'dotsB' : 'dotsA', side, Math.abs(x) - w / 2 - 0.1, y, s, d * 0.92, 17, 1, lamp, 'glow');
      }
      for (const k of [-1, 1]) box(x + k * w * 0.3, 0, s - d / 2 - 0.6, 1.4, hh, 1.4, '#152627');
      for (const k of [-1, 1]) face('quad', x + k * w * 0.48, 48, s - d / 2 - 1, 0.9, 0.9, '#ff4a32', 'blink');
    }

    // --- 頭上の電線。いちばん下でも 9 m より上 ---
    for (let s = 9; s < LOOP; s += 13) if (Math.abs(s - PASS) > 10) put(s % 2 ? 'wiresA' : 'wiresB', { x: 0, y: r(12, 15), s, w: 1, h: 1, d: 1, color: '#17292a' });

    // --- 歩道と路肩 ---
    for (const side of [-1, 1]) {
      for (let i = 0; i < LOOP / 4; i++) {
        const s = i * 4 + 2;
        box(side * (ROAD + 3.2), 0, s, 6, 0.14, 4, i % 2 ? '#4b605b' : '#435751');
        box(side * (ROAD + 0.15), 0, s, 0.3, 0.17, 4, i % 2 ? '#a9b7a8' : '#8b9b8e');
      }
      // 路肩だけの弱い照り返しと、歩道の水たまり
      for (let s = side < 0 ? 6 : 14; s < LOOP; s += 17) {
        const tone = pick([RED, RED, AMBER, CREAM, MINT]);
        for (const [w, d, k, y] of [[0.8, 14, 0.13, 0.012], [0.34, 8, 0.26, 0.022]]) put('sheen', { x: side * 5.8, y, s, w, h: 1, d, color: new THREE.Color('#526763').lerp(new THREE.Color(tone), k), look: 'glow' });
        put('sheen', { x: side * r(7.6, 9), y: 0.15, s: s + 6, w: r(1.2, 1.9), h: 1, d: r(2.4, 4.5), color: '#66867d' });
      }
      for (let s = side < 0 ? 4 : 8; s < LOOP; s += 8) { // 杭
        box(side * (ROAD + 0.5), 0.14, s, 0.2, 0.95, 0.2, '#6f8279');
        box(side * (ROAD + 0.5), 0.85, s, 0.23, 0.14, 0.23, AMBER, 'glow');
      }
      for (let s = side < 0 ? 10 : 18; s < LOOP; s += r(9, 14)) { // 積んだ箱
        const x = side * (ROAD + r(1.2, 1.7)), tone = ['#8a7350', '#a48c62', '#8fa093', '#4f7a6c'];
        put('box', { x, y: 0.14, s, w: 0.95, h: 0.6, d: 0.8, color: pick(tone), rot: [0, r(-0.2, 0.2), 0] });
        if (rnd() < 0.7) put('box', { x, y: 0.74, s, w: 0.8, h: 0.5, d: 0.7, color: pick(tone), rot: [0, r(-0.3, 0.3), 0] });
      }
      // 屋台：幌・裸電球・鍋・湯気
      for (let s = side < 0 ? 22 : 34; s < LOOP; s += r(20, 30)) {
        if (Math.abs(s - PASS) < 10) continue;
        const x = side * 9.1;
        box(x, 0.14, s, 1.7, 0.95, 2.8, '#5b4034'); box(x, 1.09, s, 1.9, 0.08, 3, '#9aa79a');
        for (const k of [-1, 1]) box(x - side * 0.8, 0.14, s + k * 1.4, 0.08, 2.5, 0.08, STEEL);
        wall('tarp', side, 9.1, 2.5, s, 3.4, 1, 2.4, pick(['#b23c2c', '#2f7466', '#c08a3c']));
        box(x, 2.1, s - 0.8, 0.22, 0.26, 0.22, '#ffe6a8', 'glow'); box(x, 2.1, s + 0.8, 0.22, 0.26, 0.22, '#ffe6a8', 'glow');
        for (const k of [-0.8, 0.1]) put('pot', { x: x - side * 0.2, y: 1.17, s: s + k, w: 0.7, h: 0.5, d: 0.7, color: '#a9b3a6' });
        for (const k of [-0.8, 0.1]) face('steam', x - side * 0.2, 1.7, s + k, 1, 1.5, '#a9c4b6');
        face('steam', x - side * 0.9, 3.1, s - 1, 2, 3.4, '#8fb0a4');
      }
      // 自動販売機
      for (let s = side < 0 ? 31 : 12; s < LOOP; s += r(26, 40)) {
        if (Math.abs(s - PASS) < 10) continue;
        for (const [k, tone] of [[0, '#a63428'], [1.25, '#d5dccb']]) {
          box(side * 10.9, 0.14, s + k, 0.95, 2.1, 1.1, tone);
          wall('quad', side, 10.4, 0.95, s + k, 0.85, 1.05, 1, k ? MINT : CREAM, 'glow');
          face('quad', side * 10.9, 1.1, s + k - 0.58, 0.7, 0.9, k ? '#5aa88f' : '#e9b06a');
        }
      }
    }

    // --- 目印：高架道路。下面 17 m、蛍光灯の列 ---
    {
      const s = PASS, y = 17;
      box(0, y, s, 120, 1.6, 13, '#2f4744'); box(0, y - 1.2, s, 120, 1.2, 5, '#263b39');
      for (const side of [-1, 1]) for (const [k, w, hh] of [[24, 17, 30], [44, 20, 46]]) { box(side * k, 0, s + 24, w, hh, 14, '#2a4342'); face('panes', side * k, 3, s + 16.9, w * 0.9, hh * 0.9, '#19302f', 'lit'); face('litA', side * k, 3, s + 16.9, w * 0.9, hh * 0.9, '#c9a05a'); } // 高架下のすき間から見える棟
      for (const k of [-1, 1]) box(0, y + 1.6, s + k * 6.3, 120, 1.3, 0.4, '#48635c');
      for (const side of [-1, 1]) {
        box(side * 10.4, 0, s, 3, y - 2.4, 4, '#3b544f'); box(side * 9.6, y - 3.4, s, 6, 2.2, 5, '#324a46');
        for (const k of [-1.2, 1.25]) box(side * 10.4 + k, 0, s - 2.05, 0.2, y - 3, 0.2, k > 0 ? '#6b4a3c' : '#55706a');
        for (const k of [4.2, 8.4, 12.6]) box(side * 10.4, k - 0.1, s - 0.05, 3.1, 0.12, 4.1, '#2a3f3b');
        for (let k = 0; k < 3; k++) box(side * 10.4, 0.6 + k * 0.9, s - 2.05, 3.05, 0.42, 0.1, k % 2 ? '#26352f' : '#c79a3e');
      }
      for (let x = -28; x <= 28; x += 7) { box(x, y + 0.5, s - 6.6, 3.6, 0.28, 0.1, '#dff5d8', 'glow'); box(x, y + 2.9, s + 6.3, 0.14, 4, 0.14, STEEL); box(x + 1, y + 6.8, s + 6.3, 2, 0.16, 0.3, '#ffdf9c', 'glow'); }
      sign({ side: -1, x: 10.2, y: 4.6, s: s - 2.4, text: '中藥', size: 2.6, style: ['lit', 'cream'], arm: false });
      sign({ side: 1, x: 10.2, y: 4.2, s: s - 2.4, text: '酒', size: 2.4, style: ['tube', 'red'], arm: false });
      sign({ side: 1, x: 10.2, y: 8.2, s: s - 2.4, text: '旅店', size: 2.2, style: ['paint', 2], arm: false });
      sign({ side: 1, x: 0, y: y - 4.6, s: s - 7, text: '平安', size: 2.3, wide: true, style: ['tube', 'red'], arm: false });
      for (const k of [-1, 1]) box(k * 2.2, y - 1.4, s - 7, 0.12, 1.8, 0.12, STEEL);
    }
    // --- 目印：道をまたぐ太い配管 ---
    {
      const s = PIPE, y = 14.5;
      for (const [k, dy, w, tone] of [[0, 0, 1.9, '#4f6a61'], [2.1, 0.5, 1.4, '#7a4a3a'], [0.9, 2, 1.1, '#3f5a55']]) put('drum', { x: 0, y: y + dy, s: s + k, w, h: w, d: 44, color: tone, rot: [0, Math.PI / 2, 0] });
      for (let x = -18; x <= 18; x += 6) box(x, y - 0.25, s - 0.1, 0.5, 2.4, 2.1, '#2c4541');
      for (const x of [-3, 3]) face('quad', x, y + 0.6, s - 1.25, 0.6, 0.6, '#ff4a32', 'blink');
    }
  },

  // 遠景：霧の奥の巨大な塔と、低く横切る旅客機
  far({ far }) {
    const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
    const tone = (t) => mix(HAZE, '#0f2a2e', t);
    const slab = (x, y, w, hh, t, z = -240, d = 4) => far(new THREE.BoxGeometry(w, hh, d).translate(0, hh / 2, 0), { color: tone(t), x, y, z });
    const lights = (x, y, w, hh, cols, rows, color, z) => { // 細かい窓
      let k = 3; const cells = [];
      for (let i = 0; i < cols * rows; i++) if ((k = (k * 16807) % 2147483647) % 100 < 42) cells.push(quad(((i % cols) + 0.25) / cols * w - w / 2, (Math.floor(i / cols) + 0.3) / rows * hh, ((i % cols) + 0.7) / cols * w - w / 2, (Math.floor(i / cols) + 0.6) / rows * hh));
      far(mergeGeometries(cells), { color, x, y, z });
    };
    const warm = (k) => mix(HAZE, '#ffe2a0', k), green = (k) => mix(HAZE, '#c9f5cf', k);
    // すき間の左寄りに、段の張り出した主役の塔
    [[0, 19, 14, 0.1], [14, 23, 7, 0.26], [21, 17, 15, 0.34], [36, 21, 5, 0.48], [41, 14, 13, 0.54], [54, 9, 7, 0.64]].forEach(([y, w, hh, k]) => slab(-9, y, w, hh, k));
    slab(-9, 61, 0.9, 13, 0.66); slab(-12, 61, 0.6, 7, 0.66);
    lights(-9, 15, 21, 5, 15, 3, warm(0.6), -237.5); lights(-9, 22, 15, 13, 11, 8, warm(0.5), -237.5); lights(-9, 37, 19, 3.4, 14, 2, warm(0.85), -237.5); lights(-9, 42, 12, 11, 9, 7, green(0.45), -237.5);
    // 両脇：もっと高く、画面の上へ抜ける塔
    [[0, 30, 28, 0.08], [28, 27, 30, 0.24], [58, 31, 8, 0.44], [66, 25, 60, 0.5]].forEach(([y, w, hh, k]) => { slab(38, y, w, hh, k, -234); slab(-48, y * 0.8, w * 1.1, hh, k * 0.9, -246); });
    lights(38, 30, 25, 26, 14, 13, green(0.4), -231.5); lights(38, 67, 23, 30, 13, 15, warm(0.5), -231.5); lights(-48, 26, 26, 20, 15, 10, warm(0.45), -243.5);
    // 間の低い街と、塔どうしをつなぐ橋
    [[-22, 26, 9, 0.12], [6, 20, 9, 0.1], [14, 29, 8, 0.18], [22, 24, 9, 0.12]].forEach(([x, hh, w, k], n) => slab(x, 0, w, hh, k, -262 - n));
    slab(12, 31, 34, 2, 0.34, -243);
    for (const [x, y, z] of [[-9, 74, -236], [-19.5, 41.6, -236], [1.5, 41.6, -236], [23, 66.5, -230], [-20, 21.6, -236], [2, 21.6, -236], [14, 29.6, -258]]) far(new THREE.CircleGeometry(0.62, 10), { color: '#ff4a32', x, y, z });
    // 旅客機：正面の影と、着陸灯
    const plane = mergeGeometries([new THREE.CircleGeometry(2.1, 18), new THREE.CircleGeometry(1, 12).translate(-6.2, -1.5, 0), new THREE.CircleGeometry(1, 12).translate(6.2, -1.5, 0),
      new THREE.ShapeGeometry(new THREE.Shape([[-17, 1.3], [-1.5, -1.3], [1.5, -1.3], [17, 1.3], [17, 1.7], [1.5, 0.3], [-1.5, 0.3], [-17, 1.7]].map(([x, y]) => new THREE.Vector2(x, y)))),
      quad(-0.28, 1.5, 0.28, 7.2), quad(-6, 2.6, 6, 3)]).rotateZ(-0.07);
    far(plane, { color: tone(0.8), x: 10, y: 47, z: -225 });
    far(mergeGeometries([-3, 3].map((x) => new THREE.CircleGeometry(0.55, 12).translate(x, -0.9 - x * 0.07, 0))), { color: '#fff3cf', x: 10, y: 47, z: -224 });
  },
};
