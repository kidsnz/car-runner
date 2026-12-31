import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG } from '../config.js';

// 昼の街：晴れた午前。日の当たる右側と、影になる左側。奥に段々の塔が1本
const HAZE = '#d3e6f1';
const IRON = '#3a474d', GLASS = '#44637a', CREAM = '#f1e4cb';
// 建物の6色：[壁, 窓まわり, 軒]
const WALLS = {
  brick: ['#b9614a', '#efd9bd', '#efd9bd'],
  brown: ['#86544a', '#d9b796', '#6a4039'],
  sand: ['#dcae78', '#f6e4c4', '#b98655'],
  cream: ['#f0e3c9', '#c9b18d', '#c9b18d'],
  rose: ['#dc9f8b', '#f8e6d6', '#a9665a'],
  slate: ['#6d8e9e', '#e6ebe6', '#46626f'],
};
const SHOPS = ['#2c5a4d', '#2f4a6d', '#5b3a36', '#38434a'];       // 店の木枠
const AWNINGS = ['#2f8763', '#d95d46', '#34608f', '#e9b9a6'];     // 日よけ
const TOWERS = ['#c9d3d6', '#e3d6c2', '#c79a87', '#a9bcc6', '#d8c3ae'];
const STREETS = [104, 268, 424], HALF = 7;   // 横切る通りの中心と、その半分の幅
const RAIL = 186;                             // 高架の庭
const PARK = [275, 326];                      // 左側の公園

// 箱。back を省くと、壁に付く面（-Z）を抜いて軽くする
export const bx = (w, h, d, x, y, z, back = false) => {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
  if (!back) g.setIndex([...g.index.array].slice(0, 30));
  return g;
};
export const times = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
export const blob = (r, x, y, z) => facet(new THREE.IcosahedronGeometry(r, 1).translate(x, y, z)); // 面が平らな丸い葉
// 平らな形（[x, y] の並び）を奥行き 1 に押し出す
export const extrude = (points, depth = 1) => new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))), { depth, bevelEnabled: false });

// 壁に付ける形は、壁の面が z=0、外向きが +Z
export function shapes(shape) {
  for (const n of [2, 3, 4]) {
    const at = (i) => (i + 0.5) / n - 0.5, w = 0.44 / n;
    shape(`glass${n}`, mergeGeometries(times(n, (i) => bx(w, 0.56, 1, at(i), 0.22, 0.5))));
    shape(`trim${n}`, mergeGeometries(times(n, (i) => [bx(w * 1.3, 0.07, 1, at(i), 0.15, 0.5), bx(w * 1.3, 0.11, 0.8, at(i), 0.78, 0.4)]).flat()));
  }
  // 軒：段と、持ち送り
  shape('cornice', mergeGeometries([bx(1, 0.3, 1, 0, 0.7, 0.5), bx(1, 0.18, 0.72, 0, 0.52, 0.36), bx(1, 0.12, 0.3, 0, 0, 0.15),
    ...times(7, (i) => bx(0.035, 0.42, 0.55, (i - 3) * 0.155, 0.1, 0.275))]));
  // 日よけ：斜めの面と前だれ。縞は少し浮かせる
  const slope = [[0, 1], [1, 0.3], [1, 0], [0.94, 0], [0.94, 0.26], [0, 0.88]];
  const awning = (w, x, lift) => extrude(slope.map(([z, y]) => [z * lift, y * lift]), w).rotateY(-Math.PI / 2).translate(x + w / 2, 0, 0);
  shape('awning', awning(1, 0, 1));
  shape('stripes', mergeGeometries(times(5, (i) => awning(0.1, (i - 2) * 0.2, 1.02))));
  // 非常階段の1階ぶん：踊り場・手すり・斜めの段
  const bar = (x) => bx(0.012, 0.3, 0.05, x, 0.03, 0.97, true);
  shape('escape', mergeGeometries([bx(1, 0.03, 1, 0, 0, 0.5, true), bx(1, 0.025, 0.05, 0, 0.32, 0.97, true),
    bx(0.02, 0.025, 1, -0.49, 0.32, 0.5, true), bx(0.02, 0.025, 1, 0.49, 0.32, 0.5, true),
    ...times(9, (i) => bar((i - 4) * 0.122)),
    ...[0.42, 0.78].map((z) => new THREE.BoxGeometry(1.1, 0.045, 0.05).rotateZ(1).translate(0, 0.5, z)),
    ...times(7, (i) => bx(0.07, 0.015, 0.34, (i - 3) * 0.072, 0.5 + (i - 3) * 0.135, 0.6, true))]));
  // 玄関の石段
  shape('stoop', mergeGeometries(times(4, (i) => bx(0.7, 0.25 * (i + 1), 0.25, 0, 0, 0.875 - i * 0.25))
    .concat([-1, 1].map((k) => bx(0.12, 1.25, 0.7, k * 0.41, 0, 0.35)))));
  // 給水塔：脚・樽・屋根
  shape('legs', mergeGeometries([[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([x, z]) => bx(0.09, 0.94, 0.09, x * 0.34, 0, z * 0.34, true))
    .concat(bx(0.9, 0.07, 0.9, 0, 0.93, 0, true), bx(0.7, 0.05, 0.05, 0, 0.45, 0.34, true), bx(0.05, 0.05, 0.7, 0.34, 0.45, 0, true))));
  shape('barrel', facet(new THREE.CylinderGeometry(0.47, 0.5, 1, 9).translate(0, 0.5, 0)));
  shape('lid', facet(new THREE.ConeGeometry(0.56, 1, 9).translate(0, 0.5, 0)));
  // 街路樹の葉：大きい塊と、日の当たる塊
  shape('leaf', mergeGeometries([blob(0.36, 0, 0.42, 0), blob(0.27, 0.14, 0.32, 0.22), blob(0.27, -0.13, 0.36, -0.22)]));
  shape('leafTop', mergeGeometries([blob(0.27, -0.06, 0.68, 0.02), blob(0.19, 0.1, 0.62, 0.2)]));
  // 街灯。腕は +X
  shape('lamp', mergeGeometries([bx(0.34, 0.9, 0.34, 0, 0, 0, true), bx(0.17, 8.3, 0.17, 0, 0, 0, true),
    bx(2.1, 0.12, 0.12, 1, 8.18, 0, true), bx(0.8, 0.16, 0.34, 2, 8.04, 0, true)]));
  shape('meter', mergeGeometries([bx(0.09, 1.05, 0.09, 0, 0, 0, true), bx(0.24, 0.42, 0.2, 0, 1.05, 0, true)]));
  shape('hydrant', mergeGeometries([new THREE.CylinderGeometry(0.17, 0.2, 0.62, 7).translate(0, 0.31, 0),
    new THREE.CylinderGeometry(0.08, 0.22, 0.2, 7).translate(0, 0.72, 0), new THREE.BoxGeometry(0.56, 0.16, 0.16).translate(0, 0.46, 0)]));
  // 鉄の柵 5 m ぶん（進む向きに並ぶ）
  shape('fence', mergeGeometries([bx(0.06, 0.06, 1, 0, 0.88, 0, true), bx(0.06, 0.06, 1, 0, 0.12, 0, true),
    ...times(10, (i) => bx(0.05, 1, 0.01, 0, 0, (i - 4.5) / 10, true))]));
  // 塔の縦の窓。横の切れ目で階を見せる
  shape('piers', mergeGeometries(times(5, (i) => times(3, (j) => bx(0.1, 0.27, 1, (i - 2) * 0.185, 0.06 + j * 0.31, 0.5))).flat()));
  // 高架の鉄の桁。縦のリブ
  shape('girder', mergeGeometries([bx(1, 1, 0.5, 0, 0, 0, true), bx(1, 0.12, 1, 0, 0, 0, true), bx(1, 0.12, 1, 0, 0.88, 0, true),
    ...times(24, (i) => bx(0.004, 0.76, 0.9, (i - 11.5) / 24, 0.12, 0, true))]));
  // 三角の角ビル。とがった先が手前
  shape('wedge', extrude([[-0.5, -0.5], [-0.36, -0.5], [0.5, 0.5], [-0.5, 0.5]]).rotateX(-Math.PI / 2));
  // その壁の縦の柱。道ぞい・先・斜めの面
  const post = (x, z) => bx(0.05, 1, 0.05, x, 0, z, true);
  shape('wedgePosts', mergeGeometries([...times(6, (i) => post(-0.48, 0.475 - i * 0.19)), post(-0.37, 0.485),
    ...times(5, (i) => post(-0.37 + (i + 1) * 0.165, 0.475 - (i + 1) * 0.19))]));
  shape('gable', extrude([[-0.5, 0], [0.5, 0], [0, 1]]).translate(0, 0, -0.5));
  shape('spire', facet(new THREE.ConeGeometry(0.7, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0)));
  // 壁画のタイル：四分円
  const arc = new THREE.Shape().moveTo(-0.5, -0.5).lineTo(0.5, -0.5).absarc(-0.5, -0.5, 1, 0, Math.PI / 2);
  shape('quarter', new THREE.ExtrudeGeometry(arc, { depth: 1, bevelEnabled: false, curveSegments: 10 }));
  shape('disc', new THREE.CylinderGeometry(0.5, 0.5, 1, 12).rotateX(Math.PI / 2).translate(0, 0.5, 0.5));
}
// 面ごとに平らな陰影にする
export function facet(g) { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); return n; }

export const day = {
  id: 'day', name: '昼の街', dark: false,
  sky: [[0, HAZE], [0.05, HAZE], [0.16, '#b5dbf0'], [0.34, '#6db6ea'], [0.7, '#3a8bd8'], [1, '#2f78c8']],
  fog: [HAZE, 80, CFG.view],
  road: { ground: '#b9b7ae', asphalt: '#6f757c', line: '#eef0ec', center: '#c9a24a' },
  light: { hemi: ['#d6e8ff', '#cdbfc4', 2.05], sun: ['#ffefd2', 2.45, [-17, 27, 0]] },
  traffic: '#3566a6',

  build({ put, shape, rnd, LOOP, ROAD }) {
    shapes(shape);
    const r = (a, b) => a + (b - a) * rnd();
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const box = (x, y, s, w, h, d, color, look) => put('box', { x, y, s, w, h, d, color, look });
    // 道に向いた壁へ付ける。w は進む向きの幅、d は出っぱり
    const wall = (kind, side, front, y, s, w, h, d, color) =>
      put(kind, { x: side * front, y, s, w, h, d, color, rot: [0, -side * Math.PI / 2, 0] });
    const inStreet = (s, pad = 0) => STREETS.some((c) => Math.abs(s - c) < HALF + pad);

    const tank = (x, y, s, k = 1) => {
      put('legs', { x, y, s, w: 3 * k, h: 2.6 * k, d: 3 * k, color: IRON });
      put('barrel', { x, y: y + 2.6 * k, s, w: 3.1 * k, h: 3.1 * k, d: 3.1 * k, color: '#a8714d' });
      put('lid', { x, y: y + 5.7 * k, s, w: 3.1 * k, h: 1.5 * k, d: 3.1 * k, color: '#6b4a40' });
    };
    const tree = (x, s, k = 1) => {
      put('cylinder', { x, y: 0, s, w: 0.26 * k, h: 3.2 * k, d: 0.26 * k, color: '#6d5142' });
      const a = r(0, 6), w = 3.5 * k, h = 4.4 * k;
      put('leaf', { x, y: 2.1 * k, s, w, h, d: w, color: pick(['#4f8f56', '#5a9a58']), rot: [0, a, 0] });
      put('leafTop', { x, y: 2.1 * k, s, w: w * 1.02, h: h * 1.04, d: w * 1.02, color: '#8abf66', rot: [0, a, 0] });
    };

    // 歩いて上がる低い建物。1階は店か石段
    let last = '';
    const house = (side, s, d, { corner = false, mural = false, floors = 2 + Math.floor(rnd() * 4), hue, shop = rnd() < 0.62 } = {}) => {
      hue ??= pick([...Object.keys(WALLS), 'cream', 'sand', 'slate'].filter((k) => k !== last)); last = hue;
      const [paint, trim, cap] = WALLS[hue];
      const front = r(11.3, 11.9), depth = r(11, 14), base = 4, fh = 3.3, h = base + floors * fh + 0.9;
      const n = d < 7 ? 2 : d < 9.5 ? 3 : 4, x = side * (front + depth / 2);
      box(x, 0, s, depth, h, d, paint);
      if (mural) { // 目印4：手前を向いた壁いっぱいの、四分円の壁画
        const n = 3, size = (depth - 1.6) / n, inks = ['#e0705a', '#f4e7cf', '#33557d', '#8fc4d6', '#f0b48c'];
        for (let i = 0; i < n; i++) for (let j = 0; (j + 1) * size < h - 2.2; j++) {
          const at = { x: x + (i - 1) * size, s: s - d / 2, w: size }, k = (i * 2 + j * 3 + (i * j) % 2) % 5;
          put('box', { ...at, y: 0.6 + j * size, h: size, d: 0.12, color: inks[k] });
          put('quarter', { ...at, y: 0.6 + (j + 0.5) * size, h: size, d: 0.14, color: inks[(k + 1 + j % 2) % 5], rot: [0, 0, ((i + j * 3) % 4) * Math.PI / 2] });
        }
      }
      const glass = rnd() < 0.3 ? '#8db6ca' : GLASS;
      for (let f = 0; f < floors; f++) {
        const y = base + f * fh;
        wall(`glass${n}`, side, front, y, s, d * 0.94, fh, 0.05, glass);
        wall(`trim${n}`, side, front, y, s, d * 0.94, fh, 0.24, trim);
        if (corner && !mural) { // 通りの角は、手前を向いた壁にも窓
          put('glass3', { x, y, s: s - d / 2, w: depth * 0.9, h: fh, d: 0.05, color: glass });
          put('trim3', { x, y, s: s - d / 2, w: depth * 0.9, h: fh, d: 0.24, color: trim });
        }
      }
      wall('cornice', side, front, h - 0.9, s, d + 0.1, 1.15, 0.75, cap);
      if (corner) put('cornice', { x: x + side * 0.1, y: h - 0.9, s: s - d / 2, w: depth, h: 1.15, d: 0.75, color: cap });

      if (shop) {
        const wood = pick(SHOPS), cloth = pick(AWNINGS);
        wall('box', side, front, 0, s, d - 0.5, 3.7, 0.3, wood);
        wall('box', side, front - 0.12, 0.7, s - d * 0.13, d * 0.55, 2.1, 0.16, '#a9cfdc');
        wall('box', side, front - 0.12, 0.15, s + d * 0.3, 1.2, 2.6, 0.16, '#20303a');
        wall('awning', side, front - 0.1, 2.75, s, d - 0.9, 1.15, 1.7, cloth);
        if (rnd() < 0.6) wall('stripes', side, front - 0.1, 2.75, s, d - 0.9, 1.15, 1.7, '#fbf4e6');
      } else {
        const door = s + d * 0.24;
        wall('box', side, front, 1.2, door, 1.9, 2.75, 0.18, trim);
        wall('box', side, front, 1.2, door, 1.2, 2.3, 0.26, pick(['#2c5a4d', '#9c3f34', '#2f4a6d']));
        wall('stoop', side, front, 0, door, 2.3, 1.2, 2, '#a58a78');
        wall('glass2', side, front, 0.9, s - d * 0.18, d * 0.5, 3, 0.05, glass);
        wall('trim2', side, front, 0.9, s - d * 0.18, d * 0.5, 3, 0.24, trim);
      }
      if (floors > 2 && rnd() < 0.42) {
        for (let f = 0; f < floors; f++) wall('escape', side, front, base + 0.25 + f * fh, s - d * 0.08, Math.min(5, d * 0.62), fh, 1.25, IRON);
      }
      // 屋上
      const top = rnd();
      if (top < 0.42) tank(side * (front + r(3, 5)), h, s + r(-1, 1), r(0.85, 1.15));
      else if (top < 0.8) box(side * (front + 5), h, s + r(-1, 1), 3.6, 2.4, 3, paint);
      return { x, front, depth, h };
    };

    // 歩道：石の継ぎ目を2色で。速さが見える所
    for (const side of [-1, 1]) {
      const tones = side < 0 ? ['#b3b3b1', '#a9aaaa'] : ['#d9d2c3', '#cdc6b7'];
      for (let i = 0; i < LOOP / 4; i++) {
        const s = i * 4 + 2;
        if (inStreet(s, -1)) continue;
        box(side * (ROAD + 3.2), 0, s, 6, 0.14, 4, tones[i % 2]);
        box(side * (ROAD + 0.15), 0, s, 0.3, 0.17, 4, i % 2 ? '#efeade' : '#dcd7cb');
      }
      // 横の通り
      for (const s of STREETS) box(side * (ROAD + 30), -0.05, s, 60, 0.05, HALF * 2, '#6f757c');
    }
    // 横断歩道。静かな白で
    for (const s of STREETS) for (const at of [-HALF - 1.6, HALF + 1.6]) {
      for (let i = -5; i <= 5; i++) box(i * 1.12, 0, s + at, 0.52, 0.012, 2.6, '#a9adb0');
    }

    // 手前の建物の列。通り・高架・公園は空ける
    for (const side of [-1, 1]) {
      const gaps = STREETS.map((c) => [c - HALF, c + HALF]).concat([[RAIL - 6, RAIL + 6]]);
      if (side < 0) gaps.push(PARK); else gaps.push([275, 299]);
      gaps.sort((a, b) => a[0] - b[0]);
      let from = gaps.at(-1)[1] - LOOP; // 継ぎ目をまたぐ区画から始める
      for (const [a, b] of gaps) {
        let s = from, first = true;
        while (a - s > 5.5) {
          let d = r(6.2, 11.5);
          if (a - s - d < 6) d = a - s > 12 ? (a - s) / 2 : a - s;
          const mural = first && from === (side > 0 ? STREETS[0] : STREETS[2] - LOOP) + HALF;
          house(side, s + d / 2, d, mural ? { corner: true, mural, floors: 5, hue: 'cream', shop: true } : { corner: first });
          s += d; first = false;
        }
        from = Math.max(from, b);
      }
    }

    // 奥の塔
    for (const side of [-1, 1]) {
      for (let s = r(4, 14); ;) {
        const d = r(13, 20), w = r(13, 19), h = r(26, 46), x = side * (r(31, 44) + w / 2), c = pick(TOWERS), g = '#7f9fb2';
        if (s + d > LOOP) break;
        box(x, 0, s + d / 2, w, h, d, c);
        wall('piers', side, Math.abs(x) - w / 2, h * 0.3, s + d / 2, d, h * 0.68, 0.15, g);
        put('piers', { x, y: h * 0.3, s, w, h: h * 0.68, d: 0.15, color: g });
        if (rnd() < 0.55) box(x, h, s + d / 2, w * 0.62, r(3, 8), d * 0.62, c);
        else tank(x - side * w * 0.2, h, s + d * 0.4, 1.3);
        s += d + r(5, 16);
      }
    }

    // 路肩の小さな物：メーター 8 m おき、木 16 m おき、街灯 32 m おき
    for (const side of [-1, 1]) {
      const off = side < 0 ? 0 : 4;
      for (let s = 4 + off; s < LOOP; s += 8) {
        if (inStreet(s, 1)) continue;
        put('meter', { x: side * (ROAD + 0.5), y: 0.14, s, w: 1, h: 1, d: 1, color: '#56646b' });
      }
      for (let s = 8 + off; s < LOOP; s += 16) {
        if (inStreet(s, 4) || Math.abs(s - RAIL) < 9) continue;
        box(side * (ROAD + 1.95), 0.1, s, 1.5, 0.08, 1.7, '#6b5a4c');
        tree(side * (ROAD + 1.95), s, r(0.92, 1.06));
      }
      for (let s = 16 + off; s < LOOP; s += 32) {
        if (inStreet(s, 2) || Math.abs(s - RAIL) < 7) continue;
        put('lamp', { x: side * (ROAD + 0.75), y: 0, s, w: 1, h: 1, d: 1, color: '#3f5450', rot: [0, side > 0 ? Math.PI : 0, 0] });
      }
      for (let s = 30 + off * 5; s < LOOP; s += 56) {
        if (!inStreet(s, 1)) put('hydrant', { x: side * (ROAD + 0.62), y: 0.14, s, w: 1.15, h: 1.15, d: 1.15, color: '#c9503c' });
      }
    }

    // 信号：腕は 7.5 m より上
    for (const c of STREETS) {
      const s = c + HALF + 0.6, green = '#2d4a43';
      box(ROAD + 0.8, 0, s, 0.26, 8.9, 0.26, green);
      box(4.9, 8.6, s, 4.4, 0.16, 0.16, green);
      for (const [x, y] of [[CFG.laneW, 7.5], [ROAD + 1.2, 4.6]]) { // 1つは腕の先、1つは柱に
        box(x, y, s, 0.5, 1.4, 0.4, green);
        ['#5b3431', '#5c5134', '#4fe39a'].forEach((color, i) => put('disc', { x, y: y + 0.96 - i * 0.42, s: s - 0.2, w: 0.32, h: 0.32, d: 0.04, color, look: 'glow' }));
      }
    }

    // 目印1：道をまたぐ高架の庭
    {
      const steel = '#4e7a72', y = 9.6; // 縦長画面で跳んだカメラ（約 8.3 m）より上
      box(0, y + 0.25, RAIL, 90, 0.9, 7, '#c9c2b2');
      for (const k of [-1, 1]) put('girder', { x: 0, y, s: RAIL + k * 3.7, w: 90, h: 1.5, d: 0.5, color: steel });
      for (const side of [-1, 1]) for (const k of [-1, 1]) {
        box(side * (ROAD + 1), 0, RAIL + k * 3.4, 0.6, y, 0.6, steel);
        box(side * (ROAD + 1), y - 0.9, RAIL + k * 3.4, 1.3, 0.9, 0.7, steel);
      }
      for (const k of [-1, 1]) box(0, y + 2.35, RAIL + k * 3.6, 90, 0.08, 0.08, IRON);
      for (let x = -40; x <= 40; x += 2.5) {
        box(x, y + 1.4, RAIL - 3.6, 0.07, 1, 0.07, IRON);
        const k = r(1.3, 2.6);
        put('leaf', { x: x + r(-0.6, 0.6), y: y + 0.9, s: RAIL + r(-2.4, 1), w: k * 1.4, h: k, d: k * 1.4, color: pick(['#4f8f56', '#79b060', '#a9c46a', '#d98fa0']) });
      }
    }

    // 目印2：左の公園と、白い教会
    {
      const [a, b] = PARK, mid = (a + b) / 2;
      box(-26.5, 0, mid, 29, 0.2, b - a - 1, '#7fb062');
      for (let s = a + 3; s < b - 1; s += 5) put('fence', { x: -12, y: 0.14, s, w: 1, h: 1.2, d: 5, color: IRON });
      for (const [x, s, k] of [[-14.5, 4, 1.5], [-20, 9, 1.8], [-15, 17, 1.35], [-15.5, 43, 1.5], [-27, 20, 2], [-22, 46, 1.8]]) tree(x, a + s, k);
      const x = -21, s = a + 32, stone = '#f4ecdd', roof = '#5d7f8c';
      box(x - 5, 0, s + 1, 14, 9, 9, stone);
      put('gable', { x: x - 5, y: 9, s: s + 1, w: 9.6, h: 5, d: 14.4, color: roof, rot: [0, Math.PI / 2, 0] });
      box(x + 4, 0, s, 5, 17, 5, stone);
      box(x + 4, 17, s, 5.6, 0.6, 5.6, WALLS.sand[0]);
      put('spire', { x: x + 4, y: 17.6, s, w: 4.6, h: 11, d: 4.6, color: roof });
      wall('box', -1, 17 - 2.5, 0, s, 2, 4, 0.2, '#9c3f34');
      for (const y of [6.5, 11.5]) {
        wall('box', -1, 14.5, y, s, 1.3, 3.2, 0.15, GLASS);
        put('box', { x: x + 4, y, s: s - 2.5, w: 1.3, h: 3.2, d: 0.3, color: GLASS });
      }
    }

    // 目印3：右のとがった角ビル
    {
      const at = 276, len = 22, w = 15, x = 11.4 + w / 2, stone = '#ecd2a6';
      const slice = (y, h, k, color) => put('wedge', { x, y, s: at + len / 2, w: w * k, h, d: len * k, color });
      slice(0, 4.2, 1, '#8c6a55'); slice(4.2, 0.6, 1.03, CREAM);
      for (let i = 0; i < 4; i++) {
        wall('box', 1, 11.4, 0.6, at + 3.2 + i * 5.2, 4, 2.6, 0.12, '#a9cfdc');
        wall('awning', 1, 11.4, 2.9, at + 3.2 + i * 5.2, 4.4, 1, 1.5, AWNINGS[2]);
      }
      for (let f = 0; f < 7; f++) { slice(4.8 + f * 3.3, 1.5, 1, stone); slice(6.3 + f * 3.3, 1.8, 0.975, GLASS); }
      put('wedgePosts', { x, y: 4.8, s: at + len / 2, w, h: 23.1, d: len, color: stone });
      slice(27.9, 1.2, 1, stone); slice(29.1, 0.5, 1.05, CREAM); slice(29.6, 0.6, 1.09, CREAM);
    }
  },

  // 流れない遠景：段々の塔と、かすむ街、四角い雲
  far({ far, rnd }) {
    const r = (a, b) => a + (b - a) * rnd();
    const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
    // 下ほど霞に溶けるよう、段ごとに色を変える
    const stack = (x, z, tint, steps) => {
      let y = 0;
      steps.forEach(([w, h], i) => {
        far(new THREE.BoxGeometry(w, h, 6).translate(0, h / 2, 0), { color: mix(HAZE, tint, Math.min(1, 0.08 + i * 0.2)), x, y, z });
        y += h;
      });
      return y;
    };
    for (let i = 0; i < 11; i++) {
      const x = -95 + i * 19 + r(-4, 4), h = r(16, 34);
      stack(x, -245 - i * 0.7, '#8fbbd6', [[r(13, 20), h * 0.6], [r(9, 13), h * 0.4]]);
    }
    const tip = stack(13, -236, '#5f9cc4', [[25, 15], [21, 9], [17, 9], [12, 8], [8, 5], [4.5, 4]]);
    far(new THREE.ConeGeometry(1.6, 12, 4).translate(0, 6, 0), { color: '#5f9cc4', x: 13, y: tip, z: -236 });

    const cloud = (x, y, k) => far(mergeGeometries([[26, 5, 0, 0], [15, 6, -3, 4], [9, 5, 6, 3.5], [10, 4, -13, -1]]
      .map(([w, h, dx, dy]) => new THREE.BoxGeometry(w * k, h * k, 6).translate(dx * k, dy * k, 0))), { color: '#ffffff', x, y, z: -330 });
    cloud(-52, 88, 1); cloud(66, 104, 1.25); cloud(-150, 120, 1.5); cloud(170, 92, 1.2);
  },
};
