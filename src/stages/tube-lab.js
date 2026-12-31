import * as THREE from 'three';
import { CFG } from '../config.js';
import { flow, glassFlow, liveMesh, modeller, roomSky } from './tube-cat.js';

// スマホの中・「やってみた」実験の動画：巨大な工作マットの上。色水と泡とドミノ
const HAZE = '#c4f1ea', BENCH = '#53667d';
const TAU = Math.PI * 2, STEEL = '#8794a8', DARK = '#36405a', WHITE = '#f4fbff', YEL = '#ffc93a', BLK = '#33364a';
const GLASS = 'glass:#ffffff', SHINE = 'glow:#ffffff';
let panes = []; // 置いたガラス（build → live）
const FLASKS = 40, DOM = 92, DOMS = 44, STEP = 1.9, PIPE = 222, PAINT = 300, COLA = 398;

// 道をまたぐガラス管。まん中で、くるくる回る
const PIPE_AT = (() => {
  const p = [[-19, 13.5, 0], [-18.6, 17, 0], [-15, 18, 0], [-9, 15.4, 0]];
  for (let i = 0; i <= 32; i++) { const a = (i / 32) * TAU * 4; p.push([-6 + (i / 32) * 12, 14 - Math.cos(a) * 2.3, Math.sin(a) * 2.3]); }
  p.push([9, 15.4, 0], [15, 18, 0], [18.6, 17, 0], [19, 13.5, 0]);
  return p;
})();

function models({ model }) {
  // 三角フラスコ（半径 6・高さ 15）
  const flask = (t, c, foam) => {
    t.lathe(c, [[0, 0.3], [5.6, 0.3], [5.8, 1.1], [3.4, 6.3], [0, 6.3]], 0, 0, 0, 14); t.cyl(foam, 3.4, 3.7, 0.7, 0, 6.5, 0, undefined, 14);
    for (let i = 0; i < 7; i++) t.ball(foam, 0.4 + (i % 3) * 0.2, 0.4 + (i % 3) * 0.2, 0.2, Math.sin(i * 0.7 - 2.4) * (4.7 - (i % 4) * 0.7), 1.6 + (i % 4) * 1.1, Math.cos(i * 0.7 - 2.4) * (5.2 - (i % 4) * 0.62), [0, i * 0.7 - 2.4, 0], 0);
    t.lathe(GLASS, [[6, 0], [6.2, 1], [1.8, 10.4], [1.8, 14.2]], 0, 0, 0, 14); t.ring(WHITE, 1.95, 0.32, 0, 14.3, 0, [Math.PI / 2, 0, 0], 10, 4); t.ring('#dff4f6', 6, 0.22, 0, 0.3, 0, [Math.PI / 2, 0, 0], 14, 3);
    t.box(SHINE, 0.5, 6.6, 0.12, -1.95, 6.2, 3.65, [-0.44, -0.5, 0.05, 'YXZ']); t.box(SHINE, 0.36, 2.6, 0.1, -0.75, 12.2, 1.75);
  };
  model('flask', (t) => flask(t, '#ff6f9c', '#ffc4d8'));
  // 泡のへびが、ふき出すフラスコ
  model('erupt', (t) => {
    flask(t, '#ff8a3d', '#ffd9a8');
    [[0, 14.6, 0, 2], [0.3, 17, 0.2, 2.5], [1.6, 19.4, 0.6, 2.8], [4.2, 20.6, 1, 2.8], [6.8, 19, 1.4, 2.7], [7.9, 15.6, 1.8, 2.6], [8, 12, 2.2, 2.6], [8.4, 8.4, 2.4, 2.7], [8.4, 4.8, 2.6, 2.9], [8.6, 1.6, 3, 3.6]].forEach(([x, y, z, r], i) => t.ball(['#ff9f43', WHITE, '#5fd0d8'][i % 3], r, r * 0.9, r, x, y, z, [i, i, 0]));
  });
  // ビーカー（半径 5・高さ 13）。目もりつき
  model('beaker', (t) => {
    t.cyl('#46b7e8', 4.7, 4.7, 7.4, 0, 4, 0, undefined, 14); t.cyl('#bdeaff', 4.7, 4.7, 0.5, 0, 7.8, 0, undefined, 14);
    for (let i = 0; i < 7; i++) t.ball('#bdeaff', 0.45, 0.45, 0.2, Math.sin(i * 0.5 - 1.2) * 4.6, 1.5 + (i * 2.3) % 5.5, Math.cos(i * 0.5 - 1.2) * 4.6, [0, i * 0.5 - 1.2, 0], 0);
    t.lathe(GLASS, [[5, 0], [5, 12.6], [5.5, 13]], 0, 0, 0, 14); t.ring(WHITE, 5.3, 0.25, 0, 13, 0, [Math.PI / 2, 0, 0], 14, 3); t.ring('#dff4f6', 4.95, 0.2, 0, 0.25, 0, [Math.PI / 2, 0, 0], 14, 3);
    for (let i = 0; i < 8; i++) { const w = i % 2 ? 0.5 : 0.95; t.face(SHINE, [[-w, -0.09], [w, -0.09], [w, 0.09], [-w, 0.09]], 1.9 - w, 2 + i * 1.25, 5.05); }
    t.box(SHINE, 0.5, 8.4, 0.1, -3, 6.2, 4.05, [0, -0.64, 0]);
  });
  // 試験管立て（幅 18・高さ 14）
  model('rack', (t) => {
    for (const y of [1, 7.6]) t.box('#e9b877', 18, 0.9, 5, 0, y, 0); for (const k of [-1, 1]) t.box('#d39f5e', 0.9, 8.6, 5, k * 8.6, 4.3, 0);
    ['#ff6f9c', '#ffc93a', '#5fd08a', '#46b7e8', '#9a7be0'].forEach((c, i) => { const x = -6.8 + i * 3.4, h = 5 + (i * 3) % 4; t.cyl(c, 1.12, 1.12, h, x, 1.4 + h / 2, 0, undefined, 9); t.lathe(GLASS, [[1.28, 1.4], [1.28, 13]], x, 0, 0, 9); t.ring(WHITE, 1.3, 0.2, x, 13, 0, [Math.PI / 2, 0, 0], 9, 3); t.box(SHINE, 0.22, 3.6, 0.1, x - 0.5, 10.5, 1.2); });
  });
  // トランプ：1枚 4 × 6。絵がらは、ひし形とハート
  const card = (t, x, y, z, rot, back, suit) => t.within([x, y, z], rot, 1, () => {
    t.box('#fffdf4', 4.4, 6.2, 0.16, 0, 0, 0); t.face(back, [[-1.85, -2.75], [1.85, -2.75], [1.85, 2.75], [-1.85, 2.75]], 0, 0, -0.1, [0, Math.PI, 0]);
    if (suit) t.face('#ea4f5c', [[0, -1.5], [1.1, 0], [0, 1.5], [-1.1, 0]], 0, 0, 0.11);
    else t.face('#33364a', [[0, 1.6], [-1.2, 0.2], [-1, -0.6], [-0.3, -0.5], [-0.55, -1.4], [0.55, -1.4], [0.3, -0.5], [1, -0.6], [1.2, 0.2]], 0, 0, 0.11);
  });
  model('cards', (t) => { // 4段・高さ 24。面は ±Z を向く
    for (let row = 0; row < 4; row++) for (let i = 0; i < 4 - row; i++) for (let j = 0; j < 2; j++) {
      const z = (i - (3 - row) / 2) * 4.1, x = (j - 0.5) * 4.7, y = row * 5.95 + 2.95;
      card(t, x, y, z + 1, [-0.3, 0, 0], '#4a86d8', (i + j + row) % 2); card(t, x, y, z - 1, [0.3 + Math.PI, 0, Math.PI], '#e8586a', (i + row) % 2);
      if (i < 3 - row) t.box('#fffdf4', 4.4, 0.16, 5.4, x, row * 5.95 + 5.9, z + 2.05);
    }
  });
  // ガムテープ。寝かせて置く（半径 4.5・厚さ 3）
  model('tape', (t) => { t.lathe('#ff8a3d', [[3.4, 0], [4.5, 0], [4.5, 3], [3.4, 3]], 0, 0, 0, 13); t.lathe('#c99a66', [[3.4, 3.04], [3, 3.04], [3, 0]], 0, 0, 0, 13); t.box('#ffb27a', 1.5, 2.9, 0.12, 2.2, 1.5, 4.0, [0, 0.52, 0]); }, true);
  // ペンキ缶（半径 4.4・高さ 10）と、こぼれたペンキ
  model('paint', (t) => {
    t.cyl('#c6d2dc', 4.3, 4.3, 9.6, 0, 4.8, 0, undefined, 14); t.cyl('#ff5f7e', 4.38, 4.38, 5, 0, 4.4, 0, undefined, 14); for (const y of [0.25, 9.6]) t.ring('#eef5f8', 4.35, 0.26, 0, y, 0, [Math.PI / 2, 0, 0], 14, 3); t.cyl('#ff5f7e', 4.1, 4.1, 0.2, 0, 9.55, 0, undefined, 14);
    [[-0.7, 4.8], [-0.25, 7.4], [0.12, 3.6], [0.55, 6], [2.4, 5]].forEach(([a, h]) => { const x = Math.sin(a) * 4.5, z = Math.cos(a) * 4.5; t.box('#ff5f7e', 1.05, h, 0.4, x, 9.9 - h / 2, z, [0, a, 0]); t.ball('#ff5f7e', 0.72, 0.85, 0.5, x, 9.9 - h, z, [0, a, 0], 0); });
    t.box('#ffd9e0', 1.6, 1.6, 0.1, 1.4, 4.6, 4.3, [0, 0.3, Math.PI / 4]);
    t.ring('#8794a8', 4.7, 0.15, 0, 8, 0.3, [0.5, 0, 0], 10, 3, Math.PI);
  });
  const blot = Array.from({ length: 22 }, (_, i) => { const a = (i / 22) * TAU, q = 5 + 1.5 * Math.sin(a * 3) + 1.1 * Math.sin(a * 5 + 1); return [Math.cos(a) * q, Math.sin(a) * q]; });
  model('spill', (t) => t.geo('#ff5f7e', new THREE.ShapeGeometry(new THREE.Shape(blot.map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(-Math.PI / 2)));
  // コーラのボトル（高さ 15）
  model('cola', (t) => {
    t.lathe('#5b3230', [[0, 0], [3, 0], [3.4, 0.8], [3.2, 4], [3.4, 5], [3.4, 9], [2.7, 11], [1.1, 13.2], [1.1, 15]], 0, 0, 0, 14); t.cyl('#ff9f43', 3.5, 3.5, 3.6, 0, 7, 0, undefined, 14); t.ring('#efd9bd', 1.15, 0.22, 0, 14.4, 0, [Math.PI / 2, 0, 0], 10, 4);
    for (const [x, y, q] of [[-0.9, 6.4, 0.75], [0.7, 7.5, 0.95], [0.9, 5.9, 0.4]]) t.ball(WHITE, q, q, 0.2, x, y, 3.42, undefined, 0);
    t.box(SHINE, 0.36, 3, 0.1, -1.6, 10.6, 2.45, [-0.35, -0.55, 0, 'YXZ']);
    t.cyl('#e9c79c', 5.6, 6.4, 0.3, 0, 0.12, 0, undefined, 12);
  });
  // 三脚＋リングライト（高さ 24）
  model('ringlight', (t) => {
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; t.tube(DARK, [[0, 8.5, 0], [Math.sin(a) * 2.7, 4.2, Math.cos(a) * 2.7], [Math.sin(a) * 5.4, 0.2, Math.cos(a) * 5.4]], 0.4, 2, 6); t.ball(STEEL, 0.7, 0.4, 0.7, Math.sin(a) * 5.4, 0.3, Math.cos(a) * 5.4, undefined, 0); }
    t.cyl(DARK, 0.42, 0.5, 5.5, 0, 10.4, 0, undefined, 8); t.ring(DARK, 5.2, 1.05, 0, 18.4, -0.3, undefined, 22, 6); t.ring('glow:#fffbe6', 5.2, 0.85, 0, 18.4, 0.3, undefined, 22, 6); t.ring('add:#3a3a24', 5.2, 1.7, 0, 18.4, 0.5, undefined, 22, 6);
    t.box(DARK, 0.5, 5, 0.5, 0, 15.2, 0); t.box(DARK, 3, 5, 0.6, 0, 18.4, 0); t.box('glow:#7fe0e6', 2.6, 4.4, 0.1, 0, 18.4, 0.34);
  });
  model('camera', (t) => { // 三脚のカメラ（高さ 16）
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; t.tube(DARK, [[0, 10, 0], [Math.sin(a) * 2.4, 5, Math.cos(a) * 2.4], [Math.sin(a) * 4.8, 0.2, Math.cos(a) * 4.8]], 0.38, 2, 6); }
    t.cyl(STEEL, 0.9, 0.7, 1.4, 0, 10.6, 0, undefined, 8); t.box(DARK, 8, 5.2, 3.4, 0, 13.9, 0); t.box('#4b5878', 3.4, 1.4, 2.6, 0.2, 17, 0); t.cyl('#4b5878', 2.1, 2.2, 3.2, 0.3, 13.8, 3, [Math.PI / 2, 0, 0], 12); t.cyl('#7fd6e6', 1.6, 1.6, 0.2, 0.3, 13.8, 4.65, [Math.PI / 2, 0, 0], 12); t.ball(SHINE, 0.4, 0.4, 0.1, -0.3, 14.5, 4.8, undefined, 0); t.ball('glow:#ff4d5e', 0.45, 0.45, 0.3, -3, 15.6, 1.75, undefined, 0);
  });
  // 安全さく（幅 6・高さ 4）
  model('fence', (t) => {
    for (const k of [-1, 1]) for (const j of [-1, 1]) t.box(STEEL, 0.3, 4.2, 0.3, k * 2.6, 2, j * 0.55, [j * 0.26, 0, 0]);
    for (const [y, h] of [[3, 1.3], [1.4, 0.8]]) { t.box(YEL, 6.4, h, 0.24, 0, y, 0.45); for (let i = 0; i < 5; i++) t.face(BLK, [[-0.32 - h / 4, -h / 2], [0.32 - h / 4, -h / 2], [0.32 + h / 4, h / 2], [-0.32 + h / 4, h / 2]], -2.5 + i * 1.25, y, 0.59); }
    for (const k of [-1, 1]) t.ball('glow:#ff8a3d', 0.42, 0.42, 0.42, k * 2.6, 4.2, 0.2, undefined, 0);
  });
  model('pipe', (t) => {
    const n = PIPE_AT.length, seg = (c, a, b, r, m, look = '') => t.tube(look + c, PIPE_AT.slice(a, b), r, m, 6);
    seg('#ff6f9c', 0, 13, 0.62, 26); seg('#b06fd8', 12, 21, 0.62, 18); seg('#6f86ec', 20, 29, 0.62, 18); seg('#3fc4e0', 28, n, 0.62, 26);
    t.tube(GLASS, PIPE_AT, 1.05, 72, 6);
    for (const x of [-13.2, 13.2]) { t.cyl(STEEL, 0.45, 0.45, 17.4, x, 8.7, -1.4, undefined, 7); t.box(DARK, 5, 0.8, 5, x, 0.4, -1.4); t.box(DARK, 1.4, 1.1, 2.6, x, 17.2, -0.7); }
  });
  // 道ぎわの小物（高さ 1〜1.8）
  model('nut', (t) => t.lathe('#9aa9bd', [[0.55, 0], [1.1, 0], [1.1, 0.75], [0.55, 0.75], [0.55, 0]], 0, 0.02, 0, 6));
  model('cell', (t) => { t.cyl('#3a4560', 0.6, 0.6, 1.25, 0, 0.62, 0, undefined, 9); t.cyl('#ffa63a', 0.61, 0.61, 0.6, 0, 1.5, 0, undefined, 9); t.cyl('#dfe8ee', 0.24, 0.24, 0.2, 0, 1.9, 0, undefined, 7); t.cut('#ffd95a', [[0.12, 0.4], [-0.26, -0.06], [-0.02, -0.06], [-0.12, -0.4], [0.26, 0.06], [0.02, 0.06]], 0.05, 0, 0.66, 0.58); });
  model('marble', (t) => { t.ball('#4fc3dd', 0.8, 0.8, 0.8, 0, 0.8, 0); t.ring('#ffffff', 0.8, 0.1, 0, 0.8, 0, [1.25, 0.35, 0], 10, 3); t.box(SHINE, 0.24, 0.24, 0.1, -0.32, 1.2, 0.6, [-0.5, -0.4, 0.5]); });
  model('cork', (t) => { t.cyl('#d9a56a', 0.78, 0.58, 1.3, 0, 0.65, 0, undefined, 9); t.lathe('#b98048', [[0.735, 0], [0.75, 0.22]], 0, 0.5, 0, 9); for (const [x, y] of [[-0.3, 0.95], [0.28, 0.36], [0.1, 1.05]]) t.face('#a06a38', [[-0.08, 0], [0, -0.08], [0.08, 0], [0, 0.08]], x, y, 0.74, [-0.1, x, 0]); });
  model('magnet', (t) => { t.ring('#ef4f5f', 0.72, 0.27, 0, 0.98, 0, undefined, 8, 5, Math.PI); for (const k of [-1, 1]) { t.box('#ef4f5f', 0.46, 0.5, 0.46, k * 0.72, 0.74, 0); t.box('#e8eff3', 0.48, 0.5, 0.48, k * 0.72, 0.25, 0); } });
  model('led', (t) => { for (const k of [-1, 1]) t.box(STEEL, 0.1, 0.7, 0.1, k * 0.22, 0.35, 0); t.cyl('glow:#8df28f', 0.62, 0.62, 0.16, 0, 0.72, 0, undefined, 8); t.lathe('glow:#8df28f', [[0.5, 0.78], [0.5, 1.38]], 0, 0, 0, 8); t.lathe('glow:#c9ffc6', [[0.5, 1.38], [0.36, 1.72], [0, 1.88]], 0, 0, 0, 8); });
}
const CYAN = { '#ff6f9c': '#3fc4e0', '#ffc4d8': '#c4f2fb' }, LIME = { '#ff6f9c': '#8fd44a', '#ffc4d8': '#e0f7b4' }, VIO = { '#ff6f9c': '#9a7be0', '#ffc4d8': '#dccdfa' };
const can = (c) => ({ '#ff5f7e': c });

export const labVideo = {
  id: 'tube-lab', name: '実験の動画', dark: true,
  sky: roomSky(HAZE, '#86d3dd', '#5d78b0'),
  fog: [HAZE, 72, CFG.view],
  road: { ground: '#7fcabd', asphalt: BENCH, line: '#eaf6fa', center: '#cfcfd8' },
  light: { hemi: ['#eefcff', '#8fc9c4', 1.95], sun: ['#fffbe8', 2.2, [-13, 24, 10]] },
  traffic: '#f0a33c',

  build(kit) {
    const { put, LOOP, ROAD } = kit, m = modeller(kit), { stand } = m;
    models(m);
    kit.shape('flat', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    { const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0); g.setIndex([...g.index.array].slice(0, 18)); kit.shape('kerb', g); } // 上と左右の面だけ
    panes = m.panes;
    const flat = (x, s, w, d, color, y = 0, look) => put('flat', { x, y, s, w, h: 1, d, color, look });

    // 工作マット：5 m の方眼。1つおきに少し明るく
    for (const side of [-1, 1]) {
      for (let s = 0; s < LOOP; s += 5) flat(side * 46, s, 78, s % 20 === 0 ? 0.34 : 0.16, '#d6f5ec', 0.01);
      for (let i = 0; i < 12; i++) for (let s = 30; s < LOOP; s += 60) flat(side * (ROAD + 2.7 + i * 5), s, i % 4 === 3 ? 0.34 : 0.16, 60, '#d6f5ec', 0.01);
      for (let s = 10; s < LOOP; s += 20) flat(side * (ROAD + 12.7 + (s % 40 === 10 ? 0 : 20)), s, 20, 20, '#8bd3c6', -0.02);
      // 黄と黒の低いふち。いちばん速さが出る所
      for (let s = 1; s < LOOP; s += 2) put('kerb', { x: side * (ROAD + 0.35), y: 0, s, w: 0.6, h: 0.42, d: 2, color: s % 4 === 1 ? YEL : BLK });
      for (let s = 0; s < LOOP; s += 1) if (s % 5) flat(side * (ROAD + 1.0), s, 0.55, 0.1, '#e9fbf5', 0.02); else flat(side * (ROAD + 1.3), s, 1.15, 0.16, '#ffffff', 0.02);
    }
    for (let s = 10; s < LOOP; s += 20) flat(0, s, 10, 10, '#5a6e85', 0.008, 'floor');

    // 道ぎわの拍子：8 m おきに、部品
    const BITS = [['cell', {}], ['marble', {}], ['magnet', {}], ['nut', {}], ['led', {}], ['cork', {}]];
    for (let s = 4, i = 0; s < LOOP; s += 8, i++) for (const side of [-1, 1]) {
      if (side < 0 && s > DOM - 6 && s < DOM + DOMS * STEP + 6) continue; // ドミノの列
      const [kind, tint] = BITS[(i + (side > 0 ? 3 : 0)) % 6];
      stand(kind, { x: side * (ROAD + 2.9 + (i % 2) * 0.6), s: s + (side > 0 ? 4 : 0), k: 1.1, turn: side * -0.35, tint });
    }

    // 1. はじまり：色水のフラスコとビーカー
    stand('flask', { x: -22, s: FLASKS, k: 1.3 }); stand('beaker', { x: 21, s: FLASKS + 4, k: 1.2, turn: -0.3 }); stand('flask', { x: -31, s: FLASKS + 16, k: 1.6, tint: LIME }); stand('flask', { x: 31, s: FLASKS + 14, k: 1.5, tint: VIO });
    stand('erupt', { x: 19, s: FLASKS + 32, k: 1 }); stand('rack', { x: -23, s: 68, k: 1.1, turn: 0.6 }); stand('camera', { x: 21, s: 22, turn: -0.5, k: 0.95 }); stand('tape', { x: -17, s: 14 }); stand('tape', { x: -16.5, y: 3, s: 14.5, tint: can('#fff') });
    // 2. ドミノの列と、トランプの塔
    stand('cards', { x: 23, s: 104, turn: 0.8 }); stand('cards', { x: 25, s: 146, turn: 0.7, k: 1.1 }); stand('cards', { x: -27, s: 128, turn: -0.75, k: 1.1 });
    stand('ringlight', { x: -22, s: 158, turn: 0.45, k: 1.1 }); stand('beaker', { x: -23, s: 98, tint: { '#46b7e8': '#ffb52e', '#bdeaff': '#ffe9b0' } }); stand('rack', { x: 23, s: 182, turn: -0.6 }); stand('erupt', { x: -24, s: 188, k: 1.1, tint: { '#ff9f43': '#b98af0', '#5fd0d8': '#ff8fb4', '#ff8a3d': '#9a7be0', '#ffd9a8': '#dccdfa' } });
    // 3. 道をまたぐ、くるくるのガラス管
    stand('pipe', { x: 0, s: PIPE }); stand('flask', { x: -19, s: PIPE }); stand('flask', { x: 19, s: PIPE, tint: CYAN });
    stand('beaker', { x: 27, s: PIPE + 22, k: 1.3, tint: { '#46b7e8': '#8fd44a', '#bdeaff': '#e0f7b4' } }); stand('camera', { x: -18, s: PIPE + 24, turn: 0.5 }); stand('beaker', { x: -28, s: 262, k: 1.2, tint: { '#46b7e8': '#ffa03c', '#bdeaff': '#ffe0b0' } }); stand('flask', { x: 21, s: 266, tint: LIME });
    // 4. ペンキ缶と、ガムテープの山
    [[-19, -4, '#ff5f7e'], [-28, 6, '#ffc02e'], [20, 6, '#3fb8e6'], [29, -4, '#7fd05a']].forEach(([x, d, c], i) => { stand('paint', { x, s: PAINT + d, k: 1.05 + (i % 2) * 0.25, turn: x < 0 ? 0.3 : -0.3, tint: can(c) }); stand('spill', { x: x * 0.8, y: 0.03 + i * 0.01, s: PAINT + d - 5, tint: can(c), k: 0.85 }); });
    const TAPES = ['#ff8a3d', '#4a86d8', '#ffd23f', '#ef5f7f', '#5fc98a', '#9a7be0', '#5fd0d8'];
    [[-19, 30, 6], [-28, 34, 4], [-23, 40, 7], [20, 34, 5], [29.5, 32, 7], [24, 44, 3]].forEach(([x, d, n], c) => { for (let i = 0; i < n; i++) stand('tape', { x: x + Math.sin(i * 2 + c) * 0.5, y: i * 3.05, s: PAINT + d + Math.cos(i * 1.7) * 0.4, turn: i * 1.3, tint: { '#ff8a3d': TAPES[(i * 2 + c) % 7], '#ffb27a': '#fff4dc' } }); });
    stand('tape', { x: 17.5, y: 4.6, s: PAINT + 24, rot: [Math.PI / 2, 0, 0.4], tint: { '#ff8a3d': '#5fd0d8', '#ffb27a': '#fff4dc' } });
    // 5. コーラの噴水。さくの外から撮る
    for (let i = 0; i < 3; i++) { stand('cola', { x: -22 - i * 2, s: COLA - 22 + i * 20 }); stand('cola', { x: 22 + i * 2, s: COLA - 12 + i * 20 }); }
    for (let i = 0; i < 6; i++) for (const side of [-1, 1]) stand('fence', { x: side * 13.6, s: COLA - 34 + i * 13 + (side > 0 ? 6 : 0), turn: side * -0.5, k: 0.9 });
    stand('ringlight', { x: 20, s: COLA - 32, turn: -0.45 }); stand('camera', { x: -20, s: 446, turn: 0.4 }); stand('erupt', { x: 24, s: 456, k: 1.1 }); stand('flask', { x: -28, s: 464, k: 1.4, tint: CYAN });
    // 奥の列
    for (let s = 20, i = 0; s < LOOP; s += 48, i++) for (const side of [-1, 1]) {
      const o = { x: side * (50 + (i % 2) * 6), s: s + (side > 0 ? 22 : 0) };
      if ((i + (side > 0)) % 3 === 0) stand('beaker', { ...o, k: 2.1, tint: i % 2 ? { '#46b7e8': '#ff7fa8', '#bdeaff': '#ffd3e2' } : {} }); else if ((i + (side > 0)) % 3 === 1) stand('flask', { ...o, k: 2.1, tint: i % 2 ? VIO : CYAN }); else stand('paint', { ...o, k: 2.1, tint: can('#ffc02e') });
    }
  },

  // 動く物：たおれていくドミノ・噴き上がる泡・管を流れる泡
  live({ root, LOOP, calm }) {
    const slow = calm ? 0.4 : 1, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1), size = new THREE.Vector3();
    const many = (mesh, n) => { const out = new THREE.InstancedMesh(mesh.geometry, mesh.material, n); out.frustumCulled = false; root.add(out); return out; };
    const tile = liveMesh((t) => { t.box('#ffffff', 2.1, 3.7, 0.42, 0, 1.85, 0.21); t.box('#33364a', 1.7, 0.1, 0.06, 0, 1.85, 0.44); for (const [x, y] of [[-0.5, 3.1], [0.5, 2.4], [0, 2.75], [-0.5, 1.3], [0.5, 0.6]]) t.box('#33364a', 0.34, 0.34, 0.06, x, y, 0.44, [0, 0, Math.PI / 4]); });
    const dominoes = many(tile, DOMS), tone = new THREE.Color();
    for (let i = 0; i < DOMS; i++) dominoes.setColorAt(i, tone.set(['#ff7f9c', '#ffb14a', '#ffe15e', '#8fdc74', '#5fc8ea', '#a58cf0'][Math.floor(i / 2) % 6]));
    // 泡の柱：下が細く、上でふくらんで落ちる
    const column = liveMesh((t) => {
      const W = '#fffaf0', M = '#f6d9b0';
      t.lathe(M, [[1.05, 0], [0.85, 2.5], [1.2, 6.5], [2.6, 8.4], [4.3, 8.2]], 0, 0, 0, 9); t.lathe(W, [[4.3, 8.2], [5, 9.4], [3.8, 11.4], [1.7, 12.4], [0, 12.7]], 0, 0, 0, 9);
      for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU, x = Math.sin(a), z = Math.cos(a), q = 4.2 + (i % 2) * 0.5; t.ball(i % 3 ? W : M, 2, 1.75, 2, x * q, 9 + (i % 3) * 0.6, z * q, [i, i, 0]); if (i % 2) t.ball(W, 1.1, 1.3, 1.1, x * q * 1.06, 6.7, z * q * 1.06, [i, 0, 0], 0); }
      for (const y of [2, 4.4]) t.ball(W, 1.35, 0.8, 1.35, 0, y, 0);
    });
    const N = 6, DROPS = 16, columns = many(column, N), drops = many(liveMesh((t) => t.ball('#fff6e4', 0.8, 0.8, 0.8, 0, 0, 0, undefined, 0)), N * DROPS), beads = many(liveMesh((t) => t.ball('#ffffff', 0.62, 0.62, 0.62, 0, 0, 0, undefined, 0)), 16);
    const spots = Array.from({ length: N }, (_, i) => { const k = i >> 1, right = i % 2; return [(right ? 1 : -1) * (22 + k * 2), COLA - (right ? 12 : 22) + k * 20]; });
    const curve = new THREE.CatmullRomCurve3(PIPE_AT.map((a) => new THREE.Vector3(...a))).getSpacedPoints(240);
    const glass = glassFlow(panes, root, LOOP, CFG.view);
    return (time, dist) => {
      glass(dist);
      const t = time * slow, near = -flow(DOM, dist, LOOP); // 列の始まりまでの距離
      const front = (50 - near) * 1.3;                      // 倒れている所（列の始まりから）
      dominoes.visible = near < CFG.view && near > -DOMS * STEP - 20;
      if (dominoes.visible) {
        for (let i = 0; i < DOMS; i++) {
          const k = Math.min(1, Math.max(0, (front - i * STEP) / 5)), a = -1.12 * k * k;
          dominoes.setMatrixAt(i, m.compose(p.set(-9.6, 0, -near - i * STEP), q.setFromEuler(e.set(a, 0, 0)), one));
        }
        dominoes.instanceMatrix.needsUpdate = true;
      }
      for (let i = 0; i < N; i++) {
        const [x, s] = spots[i], z = flow(s, dist, LOOP), h = 0.8 + 0.22 * Math.sin(t * 2.6 + i * 1.4) + 0.08 * Math.sin(t * 9 + i);
        columns.setMatrixAt(i, m.compose(p.set(x, 14.4, z), q.setFromEuler(e.set(0, t * 0.7 + i, 0)), size.set(1, h, 1)));
        for (let j = 0; j < DROPS; j++) {
          const u = (t * 0.55 + j / DROPS + i * 0.13) % 1, a = j * 2.4, out = (3 + (j % 4) * 1.5) * u;
          drops.setMatrixAt(i * DROPS + j, m.compose(p.set(x + Math.sin(a) * out, 14.4 + 11 * h + 7 * u - 32 * u * u, z + Math.cos(a) * out), q.setFromEuler(e.set(a, t * 3, 0)), size.setScalar(1.1 - 0.5 * u)));
        }
      }
      columns.instanceMatrix.needsUpdate = drops.instanceMatrix.needsUpdate = true;
      const at = flow(PIPE, dist, LOOP);
      for (let i = 0; i < 16; i++) { const v = curve[Math.floor(((t * 0.09 + i / 16) % 1) * 240)]; beads.setMatrixAt(i, m.compose(p.set(v.x, v.y, v.z + at), q.identity(), one)); }
      beads.instanceMatrix.needsUpdate = true;
    };
  },

  // 遠景：実験台の向こうの、低いガラス器具の影
  far({ far }) {
    const at = (g, color, x, z = -300) => far(g, { color, x, z });
    at(new THREE.PlaneGeometry(800, 8).translate(0, 4, 0), '#b8ece4', 0, -345);
    const flask = (h) => new THREE.LatheGeometry([[0.45, 0], [0.45, 0.06], [0.12, 0.7], [0.12, 1]].map(([a, b]) => new THREE.Vector2(a * h, b * h)), 12);
    [[-24, 16], [-46, 21], [30, 19], [52, 15], [-92, 40], [-128, 54], [96, 46], [134, 38]].forEach(([x, h], i) => at(flask(h), i % 2 ? '#8fd8da' : '#a0dfd8', x, -300 - i));
    [[-34, 9, 11], [40, 10, 12], [-108, 18, 26], [114, 20, 30]].forEach(([x, w, h]) => at(new THREE.CylinderGeometry(w / 2, w / 2, h, 12).translate(0, h / 2, 0), '#93d3e0', x, -312));
    for (const [x, h] of [[-70, 24], [72, 22]]) { at(new THREE.CylinderGeometry(1.4, 0.9, h, 6).translate(0, h / 2, 0), '#f1e6d2', x, -306); at(new THREE.SphereGeometry(5, 8, 6).translate(0, h, 0), '#f6eddc', x, -306); }
  },
};
