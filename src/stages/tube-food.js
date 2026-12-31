import * as THREE from 'three';
import { CFG } from '../config.js';
import { flow, liveMesh, modeller, roomSky } from './tube-cat.js';

// スマホの中・大食いの動画：テーブルクロスの上。料理がビルの大きさで並ぶ
const HAZE = '#fff0ae', MAT = '#746c8c';
const TAU = Math.PI * 2, BUN = '#e0a254', CREAM = '#fff6e4', BERRY = '#ec5a6a';
const CAKES = 44, FRIES = 118, DONUT = 214, PIZZA = 296, BOWLS = 398;

function models({ model }) {
  // パンケーキの塔。半径 8・高さ 20
  model('pancakes', (t) => {
    t.lathe('#8fc3d6', [[0, 0], [7, 0], [11, 1.2], [11, 1.6], [0, 1]], 0, 0, 0, 16);
    for (let i = 0; i < 10; i++) {
      const x = Math.sin(i * 2.1) * 0.55, z = Math.cos(i * 1.7) * 0.45, y = 1.2 + i * 1.65, w = 7.7 - (i % 3) * 0.3;
      t.lathe('#f6d08c', [[w - 0.6, 0], [w, 0.4], [w, 1.1], [w - 0.6, 1.5]], x, y, z, 14); t.lathe('#c67a38', [[w - 0.6, 1.5], [w - 2, 1.62]], x, y, z, 14); if (i === 9) t.cyl('#c67a38', w - 1, w - 1, 0.2, x, y + 1.5, z, undefined, 14);
    }
    t.lathe('#b56c30', [[6.2, 1], [6, 17]], 0, 0, 0, 12); // 段のすき間をふさぐ芯
    const S = '#a4521f', top = 17.75;
    t.cyl(S, 6.2, 6.6, 0.35, 0, top, 0, undefined, 12);
    [[0.2, 6], [0.95, 3.4], [1.6, 8], [2.4, 4.6], [3.3, 6.5], [4.4, 5], [5.4, 7.6]].forEach(([a, h]) => { const x = Math.sin(a) * 7.55, z = Math.cos(a) * 7.55; t.box(S, 1.5, 0.3, 2.6, x * 0.86, top + 0.02, z * 0.86, [0, a, 0]); t.box(S, 1.4, h, 0.5, x * 1.03, top - h / 2, z * 1.03, [0, a, 0]); t.ball(S, 0.95, 1.05, 0.5, x * 1.03, top - h, z * 1.03, [0, a, 0]); });
    t.box('#ffe27a', 3.8, 1.7, 3.8, 0.4, top + 1, 0.6, [0, 0.5, 0.06]);
  });
  // ポテト1本（高さ 10）と、箱入り（高さ 17）
  const stick = (t, c, x, z, h, a, b, y = 0) => { t.within([x, y, z], [a, 0, b], 1, () => { t.box(c, 1.25, h, 1.25, 0, h / 2, 0); t.box('#fff0a8', 1.27, 0.35, 1.27, 0, h - 0.17, 0); }); };
  model('grove', (t) => [['#f8c94e', -2.6, 0, 11, 0.06, 0.12], ['#efb23c', 0.2, -1.5, 14, -0.04, -0.05], ['#fbd566', 2.8, 0.8, 9.5, 0.08, -0.16], ['#efb23c', -0.4, 2.2, 7, 0.12, 0.14], ['#f8c94e', 4.6, -1.6, 12, -0.05, -0.1]].forEach((a) => stick(t, ...a)));
  model('carton', (t) => {
    const side = [[-4.2, 0], [4.2, 0], [5.6, 9.4], [0, 7.6], [-5.6, 9.4]];
    t.cut('#d8433f', [[-4.2, 0], [4.2, 0], [5.6, 10.6], [-5.6, 10.6]], 0.4, 0, 0, -2.6); t.cut('#ea5a4e', side, 0.4, 0, 0, 2.3);
    for (const k of [-1, 1]) t.box('#d8433f', 0.4, 9.6, 5, k * 4.85, 4.7, 0, [0, 0, -k * 0.147]);
    t.within([0, 4.1, 2.75], undefined, 1, () => { t.cyl(CREAM, 2.3, 2.3, 0.14, 0, 0, 0, [Math.PI / 2, 0, 0], 14); for (const k of [-1, 1]) t.box('#3b2c3a', 0.35, 0.8, 0.1, k * 0.75, 0.5, 0.1); t.ring('#3b2c3a', 1.1, 0.16, 0, -0.1, 0.1, [0, 0, Math.PI], 8, 4, Math.PI); });
    for (let i = 0; i < 15; i++) stick(t, ['#f8c94e', '#efb23c', '#fbd566'][i % 3], -4 + (i % 8) * 1.12, i < 8 ? -1 : 0.9, 10 + (i * 5) % 7, 0, 0.1 - (i % 8) * 0.03, 3.5);
  });
  // ソフトクリーム（高さ 20）
  const wafer = '#e2a65c';
  model('soft', (t) => {
    t.cyl(CREAM, 4, 4.6, 0.9, 0, 0.45, 0, undefined, 12); t.cyl('#8fc3d6', 1.6, 2.6, 4, 0, 2.6, 0, undefined, 10);
    t.cyl(wafer, 4.2, 1.9, 6.4, 0, 7, 0, undefined, 12); t.cyl('#c78743', 4.9, 4.5, 1.4, 0, 10.4, 0, undefined, 12);
    for (let i = 0; i < 8; i++) for (const k of [-1, 1]) { const a = (i / 8) * TAU; t.box('#c78743', 0.16, 6.4, 0.16, Math.sin(a) * 3.12, 7, Math.cos(a) * 3.12, [0.36, a, k * 0.24, 'YXZ']); }
    [[3.7, 1.55], [3.1, 1.45], [2.35, 1.3], [1.5, 1.1]].reduce((y, [R, h], i) => { t.ring('#ffe9ee', R * 0.62, h, Math.sin(i * 2) * 0.25, y, 0, [Math.PI / 2 + 0.1, 0, 0], 11, 5); return y + h * 1.42; }, 12);
    t.cyl('#ffe9ee', 0.05, 1.25, 3, 0.1, 20, 0, [0, 0, -0.12], 8);
  });
  // パフェ（高さ 24）
  model('parfait', (t) => {
    t.cyl('#d3ecf2', 3.4, 3.8, 0.7, 0, 0.35, 0, undefined, 12); t.cyl('#d3ecf2', 0.8, 1, 2.6, 0, 1.8, 0, undefined, 8);
    [['#ec5a6a', 2, 2.7], [CREAM, 2, 3.15], ['#c98a4a', 1.6, 3.5], ['#ffc3c9', 2.6, 4.05], [CREAM, 1.5, 4.4], ['#8bbf6a', 2.2, 4.85]].reduce(([y, r0], [c, h, r1]) => { t.lathe(c, [[r0, y], [r1, y + h]], 0, 0, 0, 12); return [y + h, r1]; }, [3, 1.9]);
    t.ring('#eefafc', 4.95, 0.28, 0, 15, 0, [Math.PI / 2, 0, 0], 14, 5);
    t.ball(CREAM, 4.3, 2.6, 4.3, 0, 15.8, 0); t.ball('#ffc3c9', 2.7, 2.5, 2.7, -1.2, 18.6, 0.6); t.ball('#f7d98d', 2.5, 2.3, 2.5, 1.9, 18.1, 0.9);
    t.ball(BERRY, 1.3, 1.25, 1.3, 0.2, 21.6, 0.6, undefined, 0); t.tube('#5f8a4a', [[0.2, 22.5, 0.6], [0.6, 23.8, 0.6], [1.6, 24.7, 0.6]], 0.13, 5, 4);
    for (const [x, b] of [[-3, 0.25], [-3.9, 0.38]]) { t.cyl('#e2b070', 0.33, 0.33, 9, x, 19.5, -1, [0, 0, b], 6); t.cyl('#5f3528', 0.42, 0.42, 5.6, x - Math.sin(b) * 2.2, 21.6, -1, [0, 0, b], 6); }
    t.cut('#e0a254', [[0, 0], [4.4, 5.4], [1.2, 6.8]], 0.5, 1.6, 17, -1.6);
  });
  // ピザの一切れ。とがった先が上（幅 16・高さ 18）
  model('slice', (t) => {
    t.cut('#e8a94f', [[-8, 1.5], [8, 1.5], [0, 18]], 0.9, 0, 0, -0.9); t.cut('#ffd667', [[-7.2, 2], [7.2, 2], [0, 17]], 0.5, 0, 0, 0);
    t.tube('#d08c3e', [[-8.6, 1.5, 0], [-4, 1.1, 0.2], [0, 1, 0.2], [4, 1.1, 0.2], [8.6, 1.5, 0]], 1.5, 6, 6);
    for (const [x, y, r] of [[-3.6, 5, 1.7], [2.8, 4.8, 1.8], [-0.4, 9, 1.75], [0.6, 13.3, 1.1]]) { t.cyl('#d0483c', r, r, 0.5, x, y, 0.65, [Math.PI / 2, 0, 0], 9); t.cyl('#e8685a', r * 0.72, r * 0.72, 0.56, x, y, 0.66, [Math.PI / 2, 0, 0], 7); }
    for (const [x, y] of [[-0.6, 5.2], [2.7, 8.8], [-3, 8.4]]) t.ring('#5f9e58', 0.6, 0.2, x, y, 0.6, undefined, 7, 3);
    for (const [x, y, h] of [[-5.1, 5, 3], [3.8, 8, 3.6], [-2.1, 11, 2.6]]) { t.box('#ffe28e', 1, h, 0.6, x, y - h / 2 + 1, 0.55); t.ball('#ffe28e', 0.66, 0.7, 0.5, x, y - h + 1, 0.6, undefined, 0); }
  });
  // ソースのボトル（高さ 19）
  model('sauce', (t) => {
    t.lathe('#e2453d', [[0, 0], [3.4, 0], [3.7, 0.7], [3.7, 10], [2.6, 12.4], [2.4, 13]], 0, 0, 0, 12); t.cyl(CREAM, 2.7, 2.8, 1.3, 0, 13.5, 0, undefined, 12); t.cyl(CREAM, 0.45, 2, 4.6, 0, 16.4, 0, undefined, 10);
    t.lathe(CREAM, [[3.7, 3.1], [3.8, 3.15], [3.8, 8.1], [3.7, 8.15]], 0, 0, 0, 12); t.ball('#e2453d', 1.5, 1.35, 0.5, 0, 5.4, 3.55); t.cut('#5f9e58', [[-1.1, 0.4], [0, 0], [1.1, 0.4], [0.35, 0.6], [0, 1.3], [-0.35, 0.6]], 0.2, 0, 6.3, 3.9);
  });
  // 紙コップとストロー（高さ 21）
  model('cup', (t) => {
    t.cyl(CREAM, 4.3, 3.1, 11, 0, 5.5, 0, undefined, 14);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; t.within([0, 5.5, 0], [0, a, 0], 1, () => t.box('#ee8a4a', 1.5, 11, 0.25, 0, 0, 3.72, [0.108, 0, 0])); }
    t.cyl('#f3fbff', 4.6, 4.6, 0.8, 0, 11.3, 0, undefined, 14); t.cyl('#f3fbff', 3.6, 4.2, 0.9, 0, 12.1, 0, undefined, 14);
    t.tube('#ec5a6a', [[0.4, 12, 0], [0.8, 16.5, 0], [1.1, 18.6, 0], [2.6, 20.2, 0], [4.8, 20.8, 0]], 0.62, 10, 7); for (const y of [13.4, 14.9, 16.4]) t.cyl(CREAM, 0.67, 0.67, 0.6, 0.45 + (y - 12) * 0.08, y, 0, [0, 0, -0.08], 7);
  });
  // 空のどんぶりの塔（高さ 26）。上ほどふらつく
  model('bowls', (t) => {
    for (let i = 0; i < 9; i++) t.within([Math.sin(i * 1.1) * 0.12 * i, i * 2.35, Math.cos(i * 1.6) * 0.06 * i], [0, i, Math.sin(i * 1.9) * 0.05], 1, () => {
      if (!i) t.cyl('#3f7fa8', 2, 1.9, 0.8, 0, 0.4, 0, undefined, 11); t.lathe(i % 2 ? '#fff3df' : '#3f7fa8', [[2, 0.7], [4, 1.9], [4.8, 3.5]], 0, 0, 0, 10); t.lathe(i % 2 ? '#dc5a4c' : '#fff3df', [[4.8, 3.5], [5.08, 4.2]], 0, 0, 0, 10);
    });
    t.cyl('#d9c7ae', 4.9, 4.9, 0.1, 0.1, 22.2, 0.1, undefined, 12);
    t.within([0.2, 23, 0], [0, 0.5, 0.05], 1, () => { for (const z of [-0.5, 0.5]) t.cyl('#a4522f', 0.3, 0.2, 13, 0, 0, z, [0, 0, Math.PI / 2], 6); });
  });
  // ラーメン（半径 8）
  model('ramen', (t) => {
    t.lathe('#d9483f', [[0, 0], [3.6, 0], [3.8, 1.1], [7, 3.4], [8.4, 7.2]], 0, 0, 0, 16); t.lathe(CREAM, [[8.05, 6.1], [8.5, 7.25], [7.9, 7.3], [7.7, 6.4]], 0, 0, 0, 16); t.cyl('#d98c3c', 7.8, 7.8, 0.2, 0, 6.5, 0, undefined, 16);
    for (let i = 0; i < 7; i++) t.ring('#f7dc8e', 1.8 + (i % 3) * 0.7, 0.36, 1 + Math.cos(i) * 2, 6.7, Math.sin(i * 1.7) * 2, [Math.PI / 2, 0, 0], 8, 3);
    for (const x of [-4.6, -3]) { t.ball(CREAM, 1.5, 0.8, 1.7, x * 1.1, 6.8, 3.6 + x * 0.2); t.ball('#f5a53a', 0.85, 0.5, 0.95, x * 1.1, 7.3, 3.7 + x * 0.2); }
    t.cyl(CREAM, 1.9, 1.9, 0.5, 4.6, 7, 3.4, [0.2, 0, -0.1], 10); t.ring('#ef7f97', 0.85, 0.2, 4.6, 7.3, 3.4, [Math.PI / 2 + 0.2, 0, 0], 9, 4, 5);
    t.box('#3f5a4a', 5, 7, 0.3, -3, 8.6, -4.6, [-0.15, 0.2, 0.08]); t.box('#4a6a54', 5, 7, 0.3, 1.6, 8.8, -5, [-0.15, -0.1, -0.06]);
  });
  // ハンバーガー（高さ 14）
  model('burger', (t) => {
    t.lathe(BUN, [[0, 0], [6.6, 0], [7.1, 0.8], [6.9, 2.2], [0, 2.2]], 0, 0, 0, 14);
    const layer = (y) => { t.cyl('#74402f', 7.3, 7.3, 1.7, 0, y + 0.85, 0, undefined, 14); t.geo('#ffcb4a', new THREE.CylinderGeometry(8.6, 8.6, 0.35, 4), [0, y + 1.8, 0], [0, 0.4, 0]); };
    layer(2.2); t.cyl('#e2574a', 6.9, 6.9, 0.9, 0, 4.7, 0, undefined, 14); layer(5.2);
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; t.ball(i % 2 ? '#86c25c' : '#a5d674', 1.9, 0.55, 1.2, Math.sin(a) * 6.8, 7.4 + (i % 2) * 0.3, Math.cos(a) * 6.8, [0, a, 0.2], 0); }
    t.lathe(BUN, [[7.2, 0], [7.4, 1.4], [6.2, 3.8], [3.6, 5.3], [0, 5.8]], 0, 7.9, 0, 14);
    for (let i = 0; i < 22; i++) { const a = i * 2.4, q = 0.25 + (i % 5) * 0.24; t.ball('#fff0c4', 0.4, 0.22, 0.28, Math.sin(a) * Math.sin(q) * 7.2, 7.9 + Math.cos(q) * 5.7 - 0.05, Math.cos(a) * Math.sin(q) * 7.2, [0, a, 0], 0); }
  });
  // ドーナツ。輪は +Z を向く（中の半径 8）。門に使うときは半分うめる
  const donut = (sprinkles, n, m) => (t) => {
    t.ring('#dc9c4e', 12, 4, 0, 0, 0, undefined, n, m); t.ring('#ff9bb4', 12, 3.95, 0, 0, 0.55, undefined, n, m, TAU, [1, 1, 1.02]);
    for (let i = 0; i < sprinkles; i++) { const a = i * 0.618 * TAU, q = ((i % 5) - 2) * 0.4, R = 12 + Math.sin(q) * 4.05; t.box(['#fff6e4', '#ffe066', '#6fc7d8', '#a6e07c', '#ea4f6f'][i % 5], 0.5, 1.7, 0.4, Math.cos(a) * R, Math.sin(a) * R, 0.6 + Math.cos(q) * 4.1, [0, 0, i * 1.9]); }
  };
  model('donut', donut(64, 24, 9)); model('ring', donut(26, 15, 7), true);
  // 道ぎわの小物（高さ 1〜1.6）
  model('berry', (t) => { t.lathe(BERRY, [[0, 0], [0.4, 0.15], [0.82, 0.9], [0.6, 1.3], [0, 1.4]], 0, 0, 0, 8); t.cyl('#6aa852', 0, 0.75, 0.3, 0, 1.5, 0, undefined, 5); for (let i = 0; i < 8; i++) { const a = (i + 0.5) * TAU / 8; t.face('#ffe59a', [[-0.05, 0], [0, -0.09], [0.05, 0], [0, 0.09]], Math.sin(a) * (0.62 + (i % 2) * 0.12), 0.62 + (i % 2) * 0.22, Math.cos(a) * (0.62 + (i % 2) * 0.12), [0.5, a, 0, 'YXZ']); } });
  model('macaron', (t) => { t.lathe('#9fd3b4', [[0.9, 0.02], [1.05, 0.5]], 0, 0, 0, 9); t.lathe(CREAM, [[0.96, 0], [0.96, 0.3]], 0, 0.48, 0, 9); t.lathe('#9fd3b4', [[1.05, 0], [0.85, 0.42], [0, 0.55]], 0, 0.76, 0, 9); });
  model('tako', (t) => { // たこウインナー
    t.lathe('#e8604c', [[0.62, 0.55], [0.6, 1.2], [0.4, 1.6], [0, 1.72]], 0, 0, 0, 8); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.5; t.box('#e8604c', 0.3, 0.75, 0.24, Math.sin(a) * 0.72, 0.36, Math.cos(a) * 0.72, [-0.62, a, 0, 'YXZ']); }
    for (const k of [-1, 1]) t.box('#3b2c3a', 0.12, 0.2, 0.1, k * 0.22, 1.14, 0.58); t.box(CREAM, 0.22, 0.22, 0.16, 0, 0.88, 0.62, [0, 0, Math.PI / 4]); t.box('#a8352c', 0.1, 0.1, 0.18, 0, 0.88, 0.63, [0, 0, Math.PI / 4]);
  });
  model('egg', (t) => { t.lathe('#ffffff', [[1.4, 0], [1.15, 0.28], [0, 0.34]], 0, 0, 0, 9); t.lathe('#ffb732', [[0.66, 0], [0.5, 0.36], [0, 0.5]], 0.1, 0.3, 0.05, 8); });
}

export const foodVideo = {
  id: 'tube-food', name: '大食いの動画', dark: true,
  sky: roomSky(HAZE, '#ffc78f', '#c77f8e'),
  fog: [HAZE, 70, CFG.view],
  road: { ground: '#fff4e4', asphalt: MAT, line: '#f7f3ff', center: '#cfcfd8' },
  light: { hemi: ['#fffaf0', '#f0bfa0', 1.95], sun: ['#fff0c8', 2.2, [-15, 22, 11]] },
  traffic: '#5fb7c4',

  build(kit) {
    const { put, rnd, LOOP, ROAD } = kit, m = modeller(kit), { stand } = m;
    models(m);
    kit.shape('flat', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    const face = (side) => -side * Math.PI / 2, r = (a, b) => a + (b - a) * rnd();

    // ギンガムのクロス：5 m のます目。横じまが後ろへ飛ぶ
    for (let s = 2.5; s < LOOP; s += 5) for (const side of [-1, 1]) for (let i = 0; i < 10; i++) {
      const across = s % 10 === 2.5, along = i % 2 === 0;
      if (across || along) put('flat', { x: side * (ROAD + 0.4 + 2.5 + i * 5), y: 0, s, w: 5, h: 1, d: 5, color: across && along ? '#e8635f' : '#f7a8a0' });
    }
    // ランチョンマットのふち：織り目と、ぬい目
    for (const side of [-1, 1]) {
      for (let s = 20; s < LOOP; s += 40) put('flat', { x: side * (ROAD + 0.2), y: 0.03, s, w: 0.5, h: 1, d: 40, color: '#efe3f0' });
      for (let s = 1; s < LOOP; s += 2) put('flat', { x: side * 5.8, y: 0.012, s, w: 0.16, h: 1, d: 1.2, color: '#c9bfe0', look: 'floor' });
    }
    for (let s = 5; s < LOOP; s += 10) put('flat', { x: 0, y: 0.008, s, w: 10, h: 1, d: 5, color: '#7b7393', look: 'floor' });

    // 道ぎわの拍子：8 m おきに、おかずとお菓子
    const BITES = [['berry', {}], ['tako', {}], ['macaron', {}], ['egg', {}], ['macaron', { '#9fd3b4': '#c9a4dc' }]];
    for (let s = 4, i = 0; s < LOOP; s += 8, i++) for (const side of [-1, 1]) {
      const [kind, tint] = BITES[(i + (side > 0 ? 2 : 0)) % 5];
      stand(kind, { x: side * (ROAD + 2.2 + (i % 2) * 0.7), s: s + (side > 0 ? 4 : 0), k: kind === 'tako' ? 1.15 : 1, turn: side * -0.4, tint });
    }

    const YELLOW = { '#e2453d': '#f6c22f', '#5f9e58': '#c98a2a' }, GREENCUP = { '#ee8a4a': '#5fb39a', '#ec5a6a': '#f6c22f' }, CHOCO = { '#ff9bb4': '#7a4636' }, MINT = { '#ff9bb4': '#a6dcc4' }, MATCHA = { '#ffe9ee': '#b7d48a' };
    // 1. はじまり：パンケーキの塔
    stand('pancakes', { x: -23, s: CAKES + 4, k: 1.15 }); stand('pancakes', { x: 26, s: CAKES + 26, k: 0.95, turn: 2 }); stand('soft', { x: 19, s: CAKES - 8, k: 0.95 }); stand('sauce', { x: -17, s: 16 }); stand('sauce', { x: -24, s: 12, tint: YELLOW });
    stand('cup', { x: 20, s: 14, turn: 2.6 });
    // 2. ポテトの林
    for (let i = 0; i < 15; i++) { const side = i % 2 ? 1 : -1; stand('grove', { x: side * (i % 4 < 2 ? r(18, 21) : r(27, 35)), s: FRIES - 26 + i * 4.4, k: r(0.8, 1.35), turn: r(0, 6) }); }
    stand('carton', { x: -20, s: FRIES + 40, k: 1.05, turn: 0.35 }); stand('carton', { x: 21, s: FRIES + 6, k: 1.15, turn: -0.35 });
    stand('burger', { x: 23, s: 172, k: 1.05 }); stand('cup', { x: -21, s: 180, tint: GREENCUP });
    // 3. ドーナツの門
    stand('donut', { x: 0, y: 5.2, s: DONUT, k: [1.06, 1.06, 0.95] });
    for (const [x, d, k, tint, y, rot] of [[-27, 8, 0.72, CHOCO, 10.6, [-0.12, 0.3, 0]], [27, 12, 0.8, MINT, 11.6, [-0.12, -0.3, 0]], [22, -16, 0.5, CHOCO, 2, [-Math.PI / 2, 0, 0]], [-22, -16, 0.5, MINT, 2, [-Math.PI / 2, 0, 0]], [22, -16, 0.46, {}, 5.4, [-Math.PI / 2, 0, 1]]]) stand('ring', { x, y, s: DONUT + d, k, tint, rot });
    stand('parfait', { x: 20, s: 246 }); stand('soft', { x: -20, s: 250, tint: MATCHA }); stand('sauce', { x: 27, s: 262, tint: YELLOW });
    // 4. ピザの山なみ
    for (let i = 0; i < 5; i++) for (const side of [-1, 1]) stand('slice', { x: side * (24.5 + (i % 2) * 2), y: 0, s: PIZZA - 26 + i * 13 + (side > 0 ? 5 : 0), k: [0.92, 1 + (i % 2) * 0.22, 1.2], rot: [-0.14, -side * 0.62, 0, 'YXZ'] });
    stand('cup', { x: -19, s: 342, tint: GREENCUP, turn: 3 }); stand('burger', { x: -25, s: 362 }); stand('parfait', { x: 21, s: 350, tint: { '#8bbf6a': '#6a4636', '#ec5a6a': '#f5a53a' } });
    // 5. 空のどんぶり街道と、ラーメン
    for (let i = 0; i < 5; i++) for (const side of [-1, 1]) { if (side > 0 && i === 2) continue; stand('bowls', { x: side * (20 + (i % 2) * 7), s: BOWLS - 24 + i * 14 + (side > 0 ? 6 : 0), k: [1, 0.62 + ((i * 3 + (side > 0 ? 2 : 0)) % 5) * 0.12, 1], turn: i * 2.2 }); }
    stand('ramen', { x: 21, s: BOWLS + 6, k: 0.98, turn: -0.3 });
    stand('sauce', { x: 18, s: 452 }); stand('soft', { x: -21, s: 456 }); stand('carton', { x: 24, s: 470, k: 0.9, turn: -0.3 });
    // 奥の列：かすむ大きな影
    const BACKS = ['cup', 'parfait', 'sauce', 'cup'];
    for (let s = 18, i = 0; s < LOOP; s += 48, i++) for (const side of [-1, 1]) stand(BACKS[(i + (side > 0 ? 1 : 0)) % 4], { x: side * (48 + (i % 3) * 5), s: s + (side > 0 ? 24 : 0), k: 1.35, turn: face(side), tint: i % 2 ? GREENCUP : {} });
  },

  // 動く物：麺を持ち上げる、巨大なはし
  live({ root, LOOP, calm }) {
    const rig = new THREE.Group(), slow = calm ? 0.4 : 1;
    const sticks = liveMesh((t) => { for (const k of [-1, 1]) { t.cyl('#a4522f', 0.6, 0.26, 26, 11.6, 5.6, k * 0.75, [0, 0, -1.12], 7); t.cyl('#e0b04a', 0.63, 0.6, 1.2, 21, 10.15, k * 0.75, [0, 0, -1.12], 7); } });
    const noodles = liveMesh((t) => { for (let i = 0; i < 11; i++) { const x = (i % 6 - 2.5) * 0.62, z = i < 6 ? 0.9 : -0.7; t.tube(i % 2 ? '#fbe6a4' : '#f2cf78', [[x * 1.25, 0, z * 1.6], [x + 0.3 * Math.sin(i), 0.35, z], [x - 0.25 * Math.sin(i), 0.7, z], [x, 1, z * 0.4]], 0.3, 6, 5); } });
    rig.add(sticks, noodles); rig.position.x = 20; root.add(rig);
    return (time, dist) => {
      rig.position.z = flow(BOWLS + 6, dist, LOOP) + 1.4;
      const h = 5.2 + 2.8 * Math.sin(time * 1.5 * slow);
      noodles.position.y = 6.4; noodles.scale.set(1, h, 1); sticks.position.y = 6.2 + h; sticks.rotation.z = 0.05 * Math.sin(time * 1.5 * slow);
    };
  },

  // 遠景：クロスの向こうの、低い料理の丘
  far({ far }) {
    const at = (g, color, x, z = -300) => far(g, { color, x, z });
    const mound = (w, h) => new THREE.SphereGeometry(1, 16, 8, 0, TAU, 0, Math.PI / 2).scale(w, h, 4);
    at(new THREE.PlaneGeometry(800, 9).translate(0, 4.5, 0), '#ffeaa8', 0, -345);
    at(mound(34, 15), '#ffd89a', -52, -330); at(mound(26, 12), '#ffcf98', 44, -330);
    for (let i = 0; i < 4; i++) at(new THREE.BoxGeometry(24 - i * 1.5, 2.6, 4).translate(0, 1.6 + i * 3.2, 0), i % 2 ? '#fbc78c' : '#ffd9a0', -34);
    at(new THREE.CylinderGeometry(9, 6, 13, 10).translate(0, 6.5, 0), '#fdc896', 36); at(new THREE.SphereGeometry(8, 10, 6).translate(0, 13, 0), '#ffe3b8', 36, -302);
    for (const [x, h] of [[-96, 34], [-120, 46], [98, 38], [126, 30], [-150, 28], [152, 48]]) at(new THREE.CylinderGeometry(11, 8, h, 10).translate(0, h / 2, 0), '#ffd096', x, -320);
  },
};
