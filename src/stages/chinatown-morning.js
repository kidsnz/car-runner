import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG } from '../config.js';
import { bx, times, blob, extrude, facet, shapes } from './day.js';

// チャイナタウン：薄い霧の早朝。看板の重なる古い街並みに、道をまたぐ牌楼と、遠くの吊り橋
const HAZE = '#e9e7d5';
const RED = '#b93a2e', GOLD = '#dcaa4a', JADE = '#3c8a70', DEEP = '#27574c', CREAM = '#f3ead2', IRON = '#46544f', GLASS = '#54706c';
// 建物：[壁, 窓まわり, 軒]。赤は看板と門に取っておき、壁は淡く
const WALLS = {
  cream: ['#ebe0c4', '#c6b48f', '#b8a27a'],
  jade: ['#a3bba6', '#eae8d2', '#6f9080'],
  pink: ['#d8ae9f', '#f3e6d3', '#ab8074'],
  celadon: ['#c8d2b8', '#f1eeda', '#8fa287'],
  ochre: ['#d2b585', '#f3e5c3', '#a5875a'],
  teal: ['#7d9f9c', '#e4e8da', '#55766f'],
  brick: ['#a9705f', '#e8d3b5', '#7f5247'],
};
const TOWERS = ['#c9d2c2', '#dad1ba', '#b6c6ba', '#d1bcac'];
// 看板：[板, 字と縁]
const SIGNS = [[RED, '#f6d489'], ['#e3b657', '#9c2b22'], [DEEP, '#f6e6bd'], [CREAM, '#b4342a'], ['#2f6f7a', '#f7edd2'], ['#f0dfb4', DEEP]];
const STREETS = [158, 290, 424], HALF = 6;
const GATE = 112;            // 牌楼
const PARK = [200, 240];    // 左の庭園
const BANK = [296, 309];    // 右の角、重ね屋根の建物
const TEA = [386, 400];     // 右の茶店
const FISH = [[-1, 338], [1, 196]]; // つり下げた魚：[側, 位置]
const LOW = [[1, 252, 284], [1, 366, 386], [-1, 400, 418]]; // 目印が見えるよう、手前の家並みを低くする所

// --- 漢字：線を太さのある帯にして、1字を1つの平らな形にまとめる。100×100 の升、y は下向き ---
export const h = (x1, y, x2, w = 9) => ({ p: [[x1, y], [x2, y]], a: w, b: w });
export const v = (x, y1, y2, w = 10) => ({ p: [[x, y1], [x, y2]], a: w, b: w });
export const line = (p, a = 9.5, b = a) => ({ p, a, b });
export const curve = (x0, y0, x1, y1, x2, y2, a = 10, b = 5) => ({ // はらい
  a, b, p: times(6, (i) => { const t = i / 5, u = 1 - t; return [u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2]; }),
});
export const rect = (x1, y1, x2, y2) => [h(x1 - 4.5, y1, x2 + 4.5), h(x1 - 4.5, y2, x2 + 4.5), v(x1, y1, y2), v(x2, y1, y2)];
export const grass = [h(7, 17, 93), v(32, 5, 28), v(68, 5, 28)]; // くさかんむり
export const GLYPHS = {
  茶: [...grass, curve(51, 26, 38, 44, 6, 57), curve(49, 26, 62, 44, 94, 57, 6, 11), h(18, 64, 82), v(50, 46, 97), curve(33, 71, 27, 82, 13, 91, 9, 5), curve(67, 71, 73, 82, 87, 91, 6, 10)],
  米: [curve(19, 12, 27, 22, 32, 36, 7, 10), curve(81, 11, 74, 24, 67, 36, 10, 6), h(6, 46, 94), v(50, 4, 97), curve(47, 48, 34, 72, 7, 88), curve(53, 48, 66, 72, 93, 88, 6, 11)],
  魚: [curve(35, 3, 26, 20, 7, 33), h(30, 14, 67), curve(67, 11, 62, 22, 54, 31, 9, 7), ...rect(20, 32, 80, 68), h(20, 50, 80), v(50, 32, 68), curve(20, 78, 16, 88, 8, 96, 10, 6), curve(36, 79, 40, 87, 41, 95, 7, 10), curve(58, 79, 62, 87, 64, 95, 7, 10), curve(79, 78, 86, 86, 92, 95, 7, 11)],
  金: [curve(51, 3, 36, 27, 5, 43), curve(49, 3, 64, 27, 95, 43, 6, 11), h(28, 43, 72), h(14, 61, 86), v(50, 43, 92), curve(25, 68, 31, 76, 33, 85, 7, 10), curve(76, 67, 72, 77, 66, 85, 10, 6), h(6, 93, 94)],
  大: [h(7, 36, 93), curve(50, 5, 52, 70, 8, 95, 11, 5), curve(50, 38, 60, 76, 93, 94, 7, 12)],
  水: [line([[50, 4], [50, 93], [34, 87]], 10.5, 5), line([[9, 31], [38, 31]], 9), curve(36, 28, 32, 62, 6, 82, 9, 5), curve(86, 19, 74, 35, 54, 45, 10, 6), curve(52, 34, 64, 68, 95, 86, 6, 12)],
  果: [...rect(21, 9, 79, 47), h(21, 28, 79), h(6, 61, 94), v(50, 9, 98), curve(47, 63, 34, 80, 7, 91), curve(53, 63, 66, 80, 93, 91, 6, 11)],
  花: [...grass, curve(35, 31, 26, 51, 5, 67), v(24, 50, 98), curve(87, 42, 74, 57, 50, 65, 10, 6), line([[53, 32], [53, 84], [59, 92], [86, 92], [92, 86], [93, 74]], 10, 6)],
  包: [curve(31, 3, 23, 24, 5, 41), line([[24, 21], [86, 21], [84, 62], [78, 71], [64, 68]], 9.5, 5), h(20, 41, 62), v(58, 41, 62), h(24, 60, 62), line([[25, 41], [25, 85], [31, 93], [86, 93], [92, 87], [94, 75]], 10, 6)],
  豆: [h(10, 11, 90), ...rect(24, 28, 76, 56), curve(29, 66, 35, 75, 37, 85, 8, 10), curve(72, 65, 68, 76, 63, 85, 10, 7), h(5, 93, 95)],
  平: [h(12, 12, 88), curve(24, 23, 31, 33, 34, 43, 7, 10), curve(77, 22, 72, 34, 65, 43, 10, 6), h(5, 55, 95), v(50, 12, 98)],
  安: [v(50, 2, 16), line([[11, 34], [11, 17], [89, 17], [89, 34]], 9.5), line([[44, 27], [36, 47], [25, 65], [52, 75], [84, 96]], 9.5, 9), curve(71, 49, 62, 84, 10, 95), h(5, 48, 95)],
  福: [curve(18, 3, 25, 8, 29, 16, 7, 10), line([[6, 25], [39, 25], [27, 45], [5, 64]], 9, 5), v(24, 45, 98), curve(29, 48, 36, 54, 42, 63, 6, 9), h(46, 9, 96), h(53, 24, 90, 8), h(53, 42, 90, 8), v(57, 24, 42, 9), v(86, 24, 42, 9), h(48, 55, 95, 8), h(48, 74, 95, 8), h(48, 93, 95, 8), v(52, 55, 97, 9), v(91, 55, 97, 9), v(71.5, 55, 93, 8)],
};
export function glyph(strokes) {
  const out = [];
  for (const { p, a, b } of strokes) {
    const edge = p.map(([x, y], i) => { // 角は留め継ぎ。尖りすぎは抑える
      const dir = (m, n) => { const dx = n[0] - m[0], dy = n[1] - m[1], l = Math.hypot(dx, dy); return [-dy / l, dx / l]; };
      const n1 = dir(p[Math.max(0, i - 1)], p[Math.max(1, i)]), n2 = dir(p[Math.min(i, p.length - 2)], p[Math.min(i + 1, p.length - 1)]);
      let nx = n1[0] + n2[0], ny = n1[1] + n2[1]; const l = Math.hypot(nx, ny); nx /= l; ny /= l;
      const half = (a + (b - a) * (i / (p.length - 1))) / 2 / Math.max(0.6, nx * n1[0] + ny * n1[1]);
      return [[x + nx * half, y + ny * half], [x - nx * half, y - ny * half]];
    });
    for (let i = 0; i + 1 < edge.length; i++) {
      const [q0, q1] = edge[i], [r0, r1] = edge[i + 1];
      for (const [A, B, C] of [[q0, r1, q1], [q0, r0, r1]]) {
        const front = (B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) < 0; // y が下向きなので負が表
        for (const [x, y] of front ? [A, B, C] : [A, C, B]) out.push(x / 100 - 0.5, 1 - y / 100, 0);
      }
    }
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
  g.computeVertexNormals();
  return g;
}

// --- 反り屋根：裾が広がり、四隅が跳ね上がる。幅・高さ・奥行き 1。top は棟の長さ ---
function roofPoint(topX, topZ, side, u, t, grow = 0) {
  const x = 0.5 + (topX / 2 - 0.5) * t + grow, z = 0.5 + (topZ / 2 - 0.5) * t + grow;
  const y = t ** 1.7 + 0.34 * (1 - t) ** 3 * Math.abs(u) ** 4;
  return new THREE.Vector3(...[[u * x, y, z], [x, y, -u * z], [-u * x, y, -z], [-x, y, u * z]][side]);
}
function tris(list) { // 頂点の並びから、面ごとに平らな形を作る
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((p) => [p.x, p.y, p.z]), 3));
  g.computeVertexNormals();
  return g;
}
const quad = (a, b, c, d) => [a, b, c, a, c, d];
function roofShapes(shape, name, topX, topZ) {
  const U = 8, T = 4, at = (side, i, j, grow) => roofPoint(topX, topZ, side, i / U * 2 - 1, j / T, grow);
  const tile = [], ribs = [], trim = [], up = new THREE.Vector3(0, 0.025, 0);
  for (let side = 0; side < 4; side++) {
    for (let i = 0; i < U; i++) {
      for (let j = 0; j < T; j++) tile.push(...quad(at(side, i, j), at(side, i + 1, j), at(side, i + 1, j + 1), at(side, i, j + 1)));
      const a = at(side, i, 0), b = at(side, i + 1, 0), inner = (p) => new THREE.Vector3(p.x * 0.6, 0, p.z * 0.6);
      tile.push(...quad(a, inner(a), inner(b), b)); // 軒の裏
      const A = at(side, i, 0, 0.006), B = at(side, i + 1, 0, 0.006), drop = new THREE.Vector3(0, -0.1, 0); // 軒先の帯
      trim.push(...quad(A.clone().add(drop), B.clone().add(drop), B, A));
      for (let j = 0; j < T; j++) { // 瓦の筋
        const p = (k, n) => roofPoint(topX, topZ, side, (i + 0.5 + k) / U * 2 - 1, n / T).add(up);
        ribs.push(...quad(p(-0.14, j), p(0.14, j), p(0.14, j + 1), p(-0.14, j + 1)));
      }
    }
    for (let j = 0; j < T; j++) { // 隅の棟
      const p = at(side, U, j).add(up), q = at(side, U, j + 1).add(up), m = p.clone().lerp(q, 0.5), len = p.distanceTo(q);
      const g = new THREE.BoxGeometry(0.035, 0.07, len * 1.04).toNonIndexed().lookAt(q.clone().sub(p)).translate(m.x, m.y, m.z);
      g.deleteAttribute('uv');
      trim.push(g);
    }
  }
  const c = (x, z) => new THREE.Vector3(x * 0.3, 0, z * 0.3);
  tile.push(...quad(c(-1, 1), c(-1, -1), c(1, -1), c(1, 1)));
  shape(`${name}Tile`, tris(tile));
  shape(`${name}Ribs`, tris(ribs));
  shape(`${name}Trim`, mergeGeometries([tris(trim.filter((p) => p.isVector3)), ...trim.filter((p) => !p.isVector3)]));
}

const bare = (list) => mergeGeometries(list.map((g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; }));
const SPAN = 11.5, SAG = 1.5; // 道をまたぐ飾りの、片側の長さとたるみ
const hang = (x) => -SAG * (1 - (x / SPAN) ** 2);

function townShapes(shape) {
  for (const [name, strokes] of Object.entries(GLYPHS)) shape(name, glyph(strokes));
  roofShapes(shape, 'square', 0.24, 0.24);
  roofShapes(shape, 'long', 0.66, 0.05);
  // 軽い非常階段
  shape('stairs', mergeGeometries([bx(1, 0.03, 1, 0, 0, 0.5, true), bx(1, 0.03, 0.05, 0, 0.32, 0.97, true), bx(0.02, 0.03, 1, 0.49, 0.32, 0.5, true),
    ...times(6, (i) => bx(0.014, 0.3, 0.05, (i - 2.5) * 0.19, 0.03, 0.97, true)),
    ...[0.4, 0.75].map((z) => new THREE.BoxGeometry(1.1, 0.05, 0.06).rotateZ(1).translate(0, 0.5, z))]));
  // 道をまたぐ紐・提灯・小旗。x はメートル
  const rope = times(8, (i) => {
    const a = -SPAN + i * SPAN / 4, b = a + SPAN / 4, y1 = hang(a), y2 = hang(b);
    return new THREE.BoxGeometry(Math.hypot(b - a, y2 - y1), 0.05, 0.05).rotateZ(Math.atan2(y2 - y1, b - a)).translate((a + b) / 2, (y1 + y2) / 2, 0);
  });
  const lamps = times(9, (i) => (i - 4) * 2.45);
  shape('rope', mergeGeometries(rope));
  shape('lanterns', facet(mergeGeometries(lamps.map((x) => new THREE.SphereGeometry(0.52, 8, 5).scale(1, 0.8, 1).translate(x, hang(x) - 0.62, 0)))));
  shape('tassels', mergeGeometries(lamps.flatMap((x) => [bx(0.42, 0.13, 0.42, x, hang(x) - 0.26, 0, true), bx(0.42, 0.13, 0.42, x, hang(x) - 1.1, 0, true), bx(0.1, 0.34, 0.1, x, hang(x) - 1.42, 0, true)])));
  for (const k of [0, 1]) shape(`flags${k}`, bare(times(14, (i) => i).filter((i) => i % 2 === k).map((i) => {
    const x = (i - 6.5) * 1.55;
    return extrude([[-0.42, 0], [0, -0.95], [0.42, 0]], 0.04).translate(x, hang(x), 0);
  })));
  shape('lantern', facet(new THREE.SphereGeometry(0.5, 8, 5).translate(0, 0.5, 0)));
  // 店先：2段の台・果物の山・蒸籠・傘
  shape('stand', mergeGeometries([bx(1, 0.62, 0.5, 0, 0, 0.25), bx(1, 0.95, 0.5, 0, 0, -0.25, true), bx(1.04, 0.1, 0.06, 0, 0.6, 0.5), bx(1.04, 0.1, 0.06, 0, 0.93, 0.02)]));
  shape('pile', facet(mergeGeometries([[-0.28, 0, 0.12], [0.02, 0, 0.18], [0.3, 0, 0.1], [0.02, 0.2, -0.1]]
    .map(([x, y, z]) => new THREE.IcosahedronGeometry(0.23, 0).translate(x, y + 0.12, z)))));
  shape('steamer', facet(mergeGeometries(times(3, (i) => new THREE.CylinderGeometry(i === 2 ? 0.4 : 0.5, 0.5, 0.3, 10).translate(0, 0.16 + i * 0.33, 0)))));
  shape('parasol', facet(mergeGeometries([new THREE.ConeGeometry(1.35, 0.6, 8).translate(0, 2.65, 0), new THREE.CylinderGeometry(0.04, 0.04, 2.6, 4).translate(0, 1.3, 0)])));
  // 大きな魚：頭は +X。胴とひれ
  shape('fishBody', facet(new THREE.SphereGeometry(0.5, 10, 7).scale(0.76, 0.42, 0.26).translate(0.1, 0, 0)));
  shape('fishFins', bare([extrude([[-0.2, 0], [-0.52, 0.24], [-0.44, 0], [-0.52, -0.24]], 0.05).translate(0, 0, -0.025),
    extrude([[-0.12, 0.15], [-0.06, 0.32], [0.26, 0.17]], 0.05).translate(0, 0, -0.025), extrude([[0.02, -0.17], [-0.1, -0.31], [0.18, -0.18]], 0.05).translate(0, 0, -0.025),
    ...[-1, 1].map((k) => new THREE.SphereGeometry(0.035, 6, 4).translate(0.34, 0.05, k * 0.09))]));
  // 茶壺：注ぎ口は -X
  shape('teapot', facet(mergeGeometries([new THREE.LatheGeometry([[0, 0], [0.24, 0], [0.38, 0.14], [0.4, 0.3], [0.3, 0.46], [0.16, 0.52], [0, 0.53]].map(([x, y]) => new THREE.Vector2(x, y)), 12),
    new THREE.CylinderGeometry(0.035, 0.08, 0.36, 6).rotateZ(0.75).translate(-0.47, 0.34, 0), new THREE.TorusGeometry(0.16, 0.035, 5, 8, Math.PI * 1.1).rotateZ(-Math.PI / 2 - 0.15).translate(0.36, 0.28, 0),
    new THREE.SphereGeometry(0.06, 6, 5).translate(0, 0.58, 0)])));
  // 月の門：丸く抜けた塀
  const w = new THREE.Shape([[-0.5, 0], [0.5, 0], [0.5, 0.32], [-0.5, 0.32]].map(([x, y]) => new THREE.Vector2(x, y)));
  w.holes.push(new THREE.Path().absarc(0, 0.155, 0.125, 0, Math.PI * 2, true));
  shape('moonGate', new THREE.ExtrudeGeometry(w, { depth: 0.05, bevelEnabled: false, curveSegments: 12 }));
  shape('disc', new THREE.CylinderGeometry(0.5, 0.5, 1, 28).rotateX(Math.PI / 2).translate(0, 0.5, 0.5)); // なめらかな円に替える
  shape('rock', blob(0.5, 0, 0.4, 0));
  // 斗栱：上ほど張り出す組み物
  shape('brackets', mergeGeometries(times(9, (i) => [bx(0.03, 0.5, 0.5, (i - 4) * 0.118, 0, 0, true), bx(0.07, 0.5, 1, (i - 4) * 0.118, 0.5, 0, true)]).flat()));
}

export const chinatown = {
  id: 'chinatown', name: 'チャイナタウン', dark: false,
  sky: [[0, HAZE], [0.07, HAZE], [0.2, '#dbe5d1'], [0.36, '#b3d3c4'], [0.7, '#86b8ab'], [1, '#78aca2']],
  fog: [HAZE, 72, CFG.view],
  road: { ground: '#b3b5a5', asphalt: '#6a7a78', line: '#ecebdc', center: '#c0a256' },
  light: { hemi: ['#eef5ea', '#bdb9a8', 2.4], sun: ['#ffe6bd', 2.0, [16, 22, -13]] },
  traffic: '#3f5f94',

  build({ put, shape, rnd, LOOP, ROAD }) {
    shapes(shape); townShapes(shape);
    const r = (a, b) => a + (b - a) * rnd();
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const box = (x, y, s, w, hh, d, color, look) => put('box', { x, y, s, w, h: hh, d, color, look });
    const wall = (kind, side, front, y, s, w, hh, d, color) =>
      put(kind, { x: side * front, y, s, w, h: hh, d, color, rot: [0, -side * Math.PI / 2, 0] });
    const inStreet = (s, pad = 0) => STREETS.some((c) => Math.abs(s - c) < HALF + pad);
    const roof = (kind, x, y, s, w, hh, d, tile = JADE) => {
      put(`${kind}Tile`, { x, y, s, w, h: hh, d, color: tile });
      put(`${kind}Ribs`, { x, y, s, w, h: hh, d, color: '#2d705a' });
      put(`${kind}Trim`, { x, y, s, w, h: hh, d, color: GOLD });
    };

    // 突き出し看板：手前（+Z）を向くので、左右どちらの歩道でも字はそのまま読める
    const hanging = (side, s, x, y, text, cell, [board, ink]) => {
      const n = text.length, w = cell * 1.3, tall = n * cell * 1.14 + cell * 0.3;
      box(side * x, y - 0.1, s, w + 0.2, tall + 0.2, 0.16, ink);
      box(side * x, y, s, w, tall, 0.26, board);
      for (const at of [0.12, tall - 0.2]) box(side * (x + w / 2 + (11.7 - x - w / 2) / 2), y + at, s, 11.7 - x - w / 2 + 0.1, 0.08, 0.08, IRON);
      [...text].forEach((c, i) => put(c, { x: side * x, y: y + tall - cell * 0.22 - (i + 1) * cell * 1.14 + cell * 0.14, s: s - 0.15, w: cell, h: cell, d: 1, color: ink }));
    };
    // 店の上の横看板：左から右へ読む
    const fascia = (side, s, front, y, d, text, [board, ink]) => {
      wall('box', side, front, y, s, d, 1.2, 0.5, ink);
      wall('box', side, front, y + 0.09, s, d - 0.18, 1.02, 0.58, board);
      [...text].forEach((c, i) => wall(c, side, front - 0.31, y + 0.17, s - side * (i - (text.length - 1) / 2) * 1.5, 0.86, 0.86, 1, ink));
    };
    const tank = (x, y, s, k = 1) => {
      put('legs', { x, y, s, w: 3 * k, h: 2.6 * k, d: 3 * k, color: IRON });
      put('barrel', { x, y: y + 2.6 * k, s, w: 3.1 * k, h: 3.1 * k, d: 3.1 * k, color: '#a98465' });
      put('lid', { x, y: y + 5.7 * k, s, w: 3.1 * k, h: 1.5 * k, d: 3.1 * k, color: '#75645a' });
    };
    const tree = (x, s, k = 1, tones = ['#6f9a78', '#a5c28b']) => {
      put('cylinder', { x, y: 0, s, w: 0.24 * k, h: 3.2 * k, d: 0.24 * k, color: '#6f5c4e' });
      const at = { x, y: 2.1 * k, s, rot: [0, r(0, 6), 0] }, w = 3.4 * k;
      put('leaf', { ...at, w, h: 4.4 * k, d: w, color: tones[0] });
      put('leafTop', { ...at, w: w * 1.02, h: 4.55 * k, d: w * 1.02, color: tones[1] });
    };

    // 店先の台。果物・野菜・花・魚・蒸籠を、店の字に合わせて
    const goods = (side, s, text) => {
      const x = side * 9.75, w = 2.5, rot = [0, -side * Math.PI / 2, 0];
      if (text === '大包' || text === '豆花') { // 湯気の立つ蒸籠
        put('stand', { x, y: 0.14, s, w, h: 0.8, d: 1.1, color: '#8a5a45', rot });
        for (const k of [-0.75, 0, 0.75]) {
          put('steamer', { x: x - side * 0.27, y: 0.64, s: s + k, w: 0.72, h: 0.75, d: 0.72, color: '#dcb981' });
          put('lantern', { x: x - side * 0.27, y: 1.32, s: s + k, w: 0.42, h: 0.3, d: 0.42, color: '#fbf6ea' });
        }
        return;
      }
      const [wood, ...tones] = text.includes('魚') ? ['#dfe8e4', '#9fb7bd', '#c7d3d0', '#d99a8a'] : text.includes('花') ? ['#5f7f6c', '#e6a7a4', '#f3e3b8', '#c98fae', '#7fa770']
        : ['#a37c56', '#e08f3e', '#8fb457', '#c9493a', '#e6c65e', '#6d9f57'];
      put('stand', { x, y: 0.14, s, w, h: 1, d: 1.2, color: wood, rot });
      for (const [k, y, dx] of [[-0.62, 0.7, -0.3], [0.62, 0.7, -0.3], [-0.62, 1.03, 0.3], [0.62, 1.03, 0.3]]) {
        put('pile', { x: x + side * dx, y: y + 0.08, s: s + k, w: 0.95, h: 0.9, d: 0.9, color: pick(tones), rot });
      }
    };

    const WORDS = ['水果', '茶', '大包', '魚', '花', '米', '金', '豆花', '花茶', '水果', '金魚', '大米'];
    let last = '', turn = 0;
    const house = (side, s, d, { corner = false, mural = false, floors = 3 + Math.floor(rnd() * 3.4), hue } = {}) => {
      hue ??= pick([...Object.keys(WALLS), 'cream', 'jade', 'pink', 'celadon'].filter((k) => k !== last)); last = hue;
      const low = LOW.some(([k, a, b]) => k === side && s > a && s < b), quiet = low || FISH.some(([k, at]) => k === side && at - s > -2 && at - s < 16);
      if (low) floors = 1 + Math.floor(rnd() * 1.6);
      const [paint, trim, cap] = WALLS[hue], text = WORDS[turn++ % WORDS.length], style = pick(SIGNS);
      const front = r(11.5, 11.9), depth = r(11, 14), base = 5, fh = 3.2, top = base + floors * fh + 0.8;
      const n = d < 7 ? 2 : 3, x = side * (front + depth / 2);
      box(x, 0, s, depth, top, d, paint);
      if (mural) { // 壁いっぱいの「茶」
        put('disc', { x: side * 16.6, y: top - 12.4, s: s - d / 2, w: 9, h: 9, d: 0.12, color: CREAM });
        put('茶', { x: side * 16.6, y: top - 10.7, s: s - d / 2 - 0.16, w: 5.6, h: 5.6, d: 1, color: DEEP });
      }
      for (let f = 0; f < floors; f++) {
        const y = base + f * fh;
        wall(`glass${n}`, side, front, y, s, d * 0.94, fh, 0.05, GLASS);
        wall(`trim${n}`, side, front, y, s, d * 0.94, fh, 0.24, trim);
        if (corner && !mural) {
          put('glass3', { x, y, s: s - d / 2, w: depth * 0.9, h: fh, d: 0.05, color: GLASS });
          put('trim3', { x, y, s: s - d / 2, w: depth * 0.9, h: fh, d: 0.24, color: trim });
        }
      }
      wall('cornice', side, front, top - 0.9, s, d + 0.1, 1.1, 0.7, cap);
      if (corner) put('cornice', { x, y: top - 0.9, s: s - d / 2, w: depth, h: 1.1, d: 0.7, color: cap });
      // 1階の店
      wall('box', side, front, 0, s, d - 0.4, 3.7, 0.25, pick([DEEP, '#7c3b33', '#5e4a3e', '#3f5a5e']));
      wall('box', side, front - 0.12, 0.8, s - d * 0.12, d * 0.58, 2, 0.16, '#f1dfae');
      wall('box', side, front - 0.12, 0.15, s + d * 0.31, 1.1, 2.6, 0.16, '#2b3a38');
      fascia(side, s, front, 3.7, d - 0.5, text, style);
      const cloth = pick([JADE, '#c24a3a', '#e6d6ae', '#3f7f88']);
      wall('awning', side, front - 0.1, 2.6, s, d - 0.8, 1, 1.6, cloth);
      if (rnd() < 0.45) wall('stripes', side, front - 0.1, 2.6, s, d - 0.8, 1, 1.6, cloth === '#e6d6ae' ? JADE : '#f7f0dc');
      if (rnd() < 0.75) goods(side, s - 0.4, text);
      // 突き出し看板は高さを変えて重ねる
      const cell = r(1.25, 1.8);
      if (quiet) hanging(side, s - d * 0.32, 10.5, 5.2, text, text.length > 1 ? 0.95 : 1.2, style);
      else hanging(side, s - d * 0.32, r(9.1, 9.9), r(5.3, 6.4), text, cell, style);
      if (!quiet && rnd() < 0.62) hanging(side, s + d * 0.24, r(9.5, 10.3), r(8.6, 10.4), pick(WORDS), r(1, 1.35), pick(SIGNS));
      if (rnd() < 0.42) for (let f = 0; f < floors; f++) wall('stairs', side, front, base + 0.2 + f * fh, s, Math.min(4.6, d * 0.6), fh, 1.2, hue === 'jade' ? '#8c4a3e' : IRON);
      const deck = rnd();
      if (low) { /* 屋上は空ける */ } else if (deck < 0.34) tank(side * (front + r(3, 5)), top, s + r(-1, 1), r(0.8, 1.05));
      else if (deck < 0.75) box(side * (front + 5), top, s + r(-1, 1), 3.4, 2.3, 3, cap);
    };

    // 歩道と横の通り
    for (const side of [-1, 1]) {
      const tones = side > 0 ? ['#b7b9ac', '#adb0a3'] : ['#d6d0ba', '#cac4ae'];
      for (let i = 0; i < LOOP / 4; i++) {
        const s = i * 4 + 2;
        if (inStreet(s)) continue;
        box(side * (ROAD + 3.2), 0, s, 6, 0.14, 4, tones[i % 2]);
        box(side * (ROAD + 0.15), 0, s, 0.3, 0.17, 4, i % 2 ? '#ebe6d3' : '#d8d3bf');
      }
      for (const s of STREETS) box(side * (ROAD + 30), -0.05, s, 60, 0.05, HALF * 2 + 4, '#6a7a78');
    }
    for (const s of STREETS) for (const at of [-HALF - 3, HALF + 3]) {
      for (let i = -5; i <= 5; i++) box(i * 1.12, 0, s + at, 0.52, 0.012, 2.4, '#a5aca3');
    }

    // 建物の列。通り・門・庭園・目印は空ける
    for (const side of [-1, 1]) {
      const gaps = STREETS.map((c) => [c - HALF, c + HALF]).concat([[GATE - 4, GATE + 4]], side < 0 ? [PARK] : [BANK, TEA]).sort((a, b) => a[0] - b[0]);
      let from = gaps.at(-1)[1] - LOOP;
      for (const [a, b] of gaps) {
        let s = from, first = true;
        while (a - s > 4.5) {
          let d = r(5.8, 8.6);
          if (a - s - d < 5.6) d = a - s > 10.5 ? (a - s) / 2 : a - s;
          const mural = first && side < 0 && from === STREETS[2] - LOOP + HALF;
          house(side, s + d / 2, d, mural ? { corner: true, mural, floors: 4, hue: 'jade' } : { corner: first });
          s += d; first = false;
        }
        from = Math.max(from, b);
      }
    }
    // 奥の塔
    for (const side of [-1, 1]) {
      for (let s = r(4, 14); ;) {
        const d = r(13, 20), w = r(13, 19), hh = r(24, 42), x = side * (r(31, 44) + w / 2);
        if (s + d > LOOP) break;
        box(x, 0, s + d / 2, w, hh, d, pick(TOWERS));
        wall('piers', side, Math.abs(x) - w / 2, hh * 0.3, s + d / 2, d, hh * 0.68, 0.15, '#93aaa0');
        put('piers', { x, y: hh * 0.3, s, w, h: hh * 0.68, d: 0.15, color: '#93aaa0' });
        s += d + r(6, 18);
      }
    }

    // 路肩：杭 8 m おき、積んだ箱、街灯と「福」の幕、傘、まばらな木
    for (const side of [-1, 1]) {
      const off = side < 0 ? 0 : 4, free = (s, pad) => !inStreet(s, pad + 1) && Math.abs(s - GATE) > pad + 2;
      for (let s = 4 + off; s < LOOP; s += 8) {
        if (free(s, 0)) box(side * (ROAD + 0.55), 0.14, s, 0.2, 1, 0.2, '#4f635c');
        if (free(s, 3) && rnd() < 0.6) {
          const x = side * (ROAD + r(1.1, 1.5)), at = s + r(2, 5), tone = ['#cfae82', '#dcc197', '#e8e7da', '#8fb3a2'];
          put('box', { x, y: 0.14, s: at, w: 0.95, h: 0.6, d: 0.8, color: pick(tone), rot: [0, r(-0.2, 0.2), 0] });
          put('box', { x, y: 0.74, s: at, w: 0.85, h: 0.5, d: 0.72, color: pick(tone), rot: [0, r(-0.3, 0.3), 0] });
          if (rnd() < 0.5) put('box', { x, y: 0.14, s: at + 1, w: 0.8, h: 0.75, d: 0.8, color: pick(tone), rot: [0, r(-0.2, 0.2), 0] });
        }
      }
      for (let s = 16 + off; s < LOOP; s += 32) {
        if (!free(s, 1)) continue;
        put('lamp', { x: side * (ROAD + 0.75), y: 0, s, w: 1, h: 1, d: 1, color: DEEP, rot: [0, side > 0 ? Math.PI : 0, 0] });
        box(side * (ROAD + 1.5), 4.3, s, 1.15, 2.3, 0.08, RED);
        box(side * (ROAD + 1.5), 6.55, s, 1.35, 0.1, 0.12, GOLD);
        put('福', { x: side * (ROAD + 1.5), y: 5, s: s - 0.07, w: 0.92, h: 0.92, d: 1, color: '#f6d489' });
      }
      for (let s = 26 + off; s < LOOP; s += 32) if (free(s, 3) && !LOW.some(([k, a, b]) => k === side && s > a - 8 && s < b + 4)) tree(side * (ROAD + 1.95), s, r(0.92, 1.05));
      for (let s = 9 + off * 3; s < LOOP; s += 32) {
        if (free(s, 3)) put('parasol', { x: side * (ROAD + 2.3), y: 0.14, s, w: 1, h: 1, d: 1, color: pick(['#c9503f', '#4c9079', '#f0e3bf']) });
      }
    }

    // 道をまたぐ飾り。いちばん低い房でも 8 m より上
    const across = (kinds, s) => kinds.forEach(([kind, color]) => put(kind, { x: 0, y: 11.7, s, w: 1, h: 1, d: 1, color }));
    for (const s of [14, 28, 136, 148, 176, 190, 320, 333, 346, 359, 446, 460]) across([['rope', IRON], ['lanterns', '#cf4032'], ['tassels', '#e8bb58']], s);
    for (const s of [222, 238, 254, 270, 374, 388, 404]) { // 低い家並みなので、柱を立てて張る
      across([['rope', IRON], ['flags0', '#cf4032'], ['flags1', '#eec265']], s);
      for (const side of [-1, 1]) { box(side * 11.3, 0, s, 0.2, 12, 0.2, RED); box(side * 11.3, 12, s, 0.36, 0.36, 0.36, GOLD); }
    }

    // 信号：腕の先と柱
    for (const c of STREETS) {
      const s = c + HALF + 1;
      box(ROAD + 0.8, 0, s, 0.26, 8.9, 0.26, DEEP);
      box(4.9, 8.6, s, 4.4, 0.16, 0.16, DEEP);
      for (const [x, y] of [[CFG.laneW, 7.5], [ROAD + 1.2, 4.6]]) {
        box(x, y, s, 0.5, 1.4, 0.4, DEEP);
        ['#5b3431', '#5c5134', '#4fe39a'].forEach((color, i) => put('disc', { x, y: y + 0.96 - i * 0.42, s: s - 0.2, w: 0.32, h: 0.32, d: 0.04, color, look: 'glow' }));
      }
    }

    // 目印1：道をまたぐ牌楼。まん中の梁は 9 m より上
    {
      const s = GATE, inner = ROAD + 0.95, outer = 10.5;
      for (const side of [-1, 1]) {
        for (const [x, top] of [[inner, 13], [outer, 8.6]]) {
          box(side * x, 0, s, 1.25, 1.1, 1.9, '#cfcab8');
          box(side * x, 1.1, s, 0.95, 0.35, 1.4, '#e4dfcc');
          put('cylinder', { x: side * x, y: 1.4, s, w: 0.78, h: top - 1.4, d: 0.78, color: RED });
          put('cylinder', { x: side * x, y: top - 1.6, s, w: 0.86, h: 0.35, d: 0.86, color: GOLD });
        }
        const mid = side * (inner + outer) / 2, w = outer - inner + 0.6;
        box(mid, 6.3, s, w, 0.55, 0.6, JADE); box(mid, 6.85, s, w - 0.4, 0.9, 0.4, RED); box(mid, 7.75, s, w, 0.45, 0.7, '#2f6f7a');
        for (const k of [-1, 0, 1]) box(mid + k * 0.95, 7.05, s, 0.6, 0.5, 0.5, GOLD);
        put('brackets', { x: mid, y: 8.2, s, w: w + 0.2, h: 0.7, d: 1.6, color: GOLD });
        roof('long', mid, 8.85, s, w + 1.6, 1.9, 3);
        box(mid, 10.7, s, 3.2, 0.32, 0.36, GOLD);
      }
      const w = inner * 2;
      box(0, 9, s, w, 0.6, 0.7, JADE); box(0, 9.6, s, w - 0.6, 2, 0.4, '#8f2c25'); box(0, 11.6, s, w, 0.6, 0.8, '#2f6f7a');
      for (let i = -6; i <= 6; i++) { // 梁の彩り
        box(i * 1.06, 9.16, s, 0.5, 0.28, 0.8, i % 2 ? GOLD : CREAM);
        box(i * 1.06, 11.76, s, 0.5, 0.28, 0.9, i % 2 ? '#d9674f' : GOLD);
      }
      for (const k of [-1, 1]) for (const i of [0, 1]) box(k * (3.4 + i * 1.75), 9.85, s, 1.35, 1.5, 0.52, i ? '#3f8f8a' : JADE);
      box(0, 9.5, s, 4.9, 2.2, 0.72, GOLD); box(0, 9.65, s, 4.6, 1.9, 0.84, '#27434a');
      ['平', '安'].forEach((c, i) => put(c, { x: (i - 0.5) * 2.05, y: 9.82, s: s - 0.45, w: 1.55, h: 1.55, d: 1, color: '#f8d98f' }));
      put('brackets', { x: 0, y: 12.2, s, w: w + 0.4, h: 0.95, d: 2.2, color: RED });
      roof('long', 0, 13.1, s, w + 3.2, 2.8, 4.2);
      box(0, 15.8, s, 11.4, 0.42, 0.45, GOLD);
      for (const k of [-1, 1]) box(k * 5.6, 15.9, s, 0.5, 1, 0.45, GOLD);
      put('lantern', { x: 0, y: 16.1, s, w: 0.9, h: 1, d: 0.9, color: RED });
    }

    // 目印2：右の角、三段の反り屋根の建物
    {
      const [a, b] = BANK, d = b - a, w = 12, x = 11.6 + w / 2, s = (a + b) / 2, stone = '#efe6cd';
      box(x, 0, s, w, 10.4, d, stone); box(x, 0, s, w + 0.3, 1.1, d + 0.3, '#a9ab9c');
      for (const y of [5.2, 9.7]) box(x, y, s, w + 0.5, 0.7, d + 0.5, y > 7 ? RED : DEEP);
      for (let i = 0; i < 5; i++) {
        const k = (i - 2) / 5;
        wall('box', 1, 11.6, 1.5, s + k * d, 1.9, 3.2, 0.14, GLASS); wall('box', 1, 11.6, 6.4, s + k * d, 1.7, 2.8, 0.14, GLASS);
        put('box', { x: x + k * w, y: 1.5, s: a, w: 1.5, h: 3.2, d: 0.3, color: GLASS }); put('box', { x: x + k * w, y: 6.4, s: a, w: 1.4, h: 2.8, d: 0.3, color: GLASS });
      }
      for (let i = 0; i < 6; i++) {
        const k = (i - 2.5) / 5;
        put('cylinder', { x: 11.45, y: 1.1, s: s + k * d * 0.99, w: 0.5, h: 8.7, d: 0.5, color: RED });
        put('cylinder', { x: x + k * w * 0.99, y: 1.1, s: a - 0.15, w: 0.5, h: 8.7, d: 0.5, color: RED });
      }
      let y = 10.3;
      for (const [k, hh, body, up] of [[1.26, 3, 0.6, 2.2], [0.86, 2.6, 0.38, 1.9], [0.6, 3.6, 0, 0]]) {
        roof('square', x, y, s, w * k, hh, d * k);
        if (body) {
          box(x, y + 1, s, w * body, hh + up - 1, d * body, stone);
          box(x, y + hh + up - 0.5, s, w * body + 0.3, 0.5, d * body + 0.3, RED);
          for (const i of [-1, 0, 1]) {
            put('box', { x: x + i * w * body * 0.3, y: y + hh * 0.62, s: s - d * body / 2, w: 1, h: up + hh * 0.2, d: 0.2, color: GLASS });
            wall('box', 1, x - w * body / 2, y + hh * 0.62, s + i * d * body * 0.3, 1.3, up + hh * 0.2, 0.1, GLASS);
          }
        }
        y += hh + up;
      }
      put('lantern', { x, y: y - 0.2, s, w: 1.5, h: 1.5, d: 1.5, color: GOLD });
      put('cone', { x, y: y + 1, s, w: 0.6, h: 2.6, d: 0.6, color: GOLD });
    }

    // 目印3：左の庭園。東屋と、丸い月の門
    {
      const [a, b] = PARK, s = a + 17, x = -20;
      box(-27, 0, (a + b) / 2, 30, 0.2, b - a, '#93b07c');
      box(-16, 0.05, s, 9, 0.2, 5, '#d6cfb8');
      for (let k = a + 2.5; k < b; k += 5) put('fence', { x: -12, y: 0.14, s: k, w: 1, h: 1, d: 5, color: DEEP });
      box(x, 0, s, 8, 0.7, 8, '#cfcab8');
      for (const i of [-1, 1]) for (const j of [-1, 1]) put('cylinder', { x: x + i * 3.1, y: 0.7, s: s + j * 3.1, w: 0.5, h: 4.4, d: 0.5, color: RED });
      box(x, 4.7, s, 7.2, 0.6, 7.2, DEEP);
      roof('square', x, 5.3, s, 11, 3.6, 11);
      put('lantern', { x, y: 8.7, s, w: 0.9, h: 1.1, d: 0.9, color: GOLD });
      put('moonGate', { x: -21, y: 0.1, s: b - 6, w: 19, h: 19, d: 10, color: '#f3eedd' });
      box(-21, 6.1, b - 6.2, 19.6, 0.35, 1.3, '#5d7a70');
      for (const [tx, ts, k] of [[-14.6, 5, 1.3], [-27, 8, 1.7], [-15, 28, 1.15], [-21, 37.5, 1.2], [-31, 27, 1.8]]) tree(tx, a + ts, k, ts === 28 ? ['#dba3a0', '#efc6bb'] : undefined);
      for (const [rx, rs, k] of [[-13.8, 24, 1.5], [-15.2, 25, 2.4], [-13.7, 11, 1.2]]) put('rock', { x: rx, y: 0, s: a + rs, w: k, h: k * 1.3, d: k, color: '#a9b0a4' });
    }

    // 目印4：右の低い茶店。屋根に大きな茶壺
    {
      const [a, b] = TEA, s = (a + b) / 2, d = b - a;
      box(17.6, 0, s, 12, 6.4, d, '#f0e5ca');
      wall('box', 1, 11.6, 0, s, d - 0.6, 3.7, 0.25, DEEP);
      for (const k of [-1, 0, 1]) wall('box', 1, 11.48, 0.8, s + k * 4, 3, 2.2, 0.16, '#f1dfae');
      wall('awning', 1, 11.5, 2.6, s, d - 1, 1, 1.7, JADE); wall('stripes', 1, 11.5, 2.6, s, d - 1, 1, 1.7, CREAM);
      fascia(1, s, 11.6, 4.1, d - 0.8, '花茶', [RED, '#f6d489']);
      box(17.4, 6.4, s, 12.4, 0.5, d + 0.4, RED);
      put('teapot', { x: 15, y: 6.9, s, w: 9, h: 9.5, d: 9, color: '#4f9c84' });
      for (const k of [-1, 0, 1]) goods(1, s + k * 4.2, '花茶');
    }

    // 目印5：左の魚屋の、つり下げた大きな魚
    for (const [side, s] of FISH) {
      const x = side * 8.9, y = 7.4, rot = [0, side > 0 ? Math.PI : 0, 0]; // 頭は道のほう
      put('fishBody', { x, y, s, w: 4.4, h: 4.4, d: 4.4, color: '#d9523f', rot });
      put('fishFins', { x, y, s, w: 4.4, h: 4.4, d: 4.4, color: '#f2cd78', rot });
      box(side * 9.6, y + 1.8, s, 4.6, 0.14, 0.14, IRON);
      for (const k of [-0.7, 0.7]) box(x + k, y + 0.7, s, 0.05, 1.15, 0.05, IRON);
    }
  },

  // 遠景：低い朝日と吊り橋、霧に溶ける街
  far({ far, rnd }) {
    const r = (a, b) => a + (b - a) * rnd();
    const mix = (a, b, t) => new THREE.Color(a).lerp(new THREE.Color(b), t);
    far(new THREE.CircleGeometry(15, 40), { color: '#fffaea', x: 27, y: 61, z: -365 });
    for (let i = 0; i < 12; i++) {
      const hh = r(18, 40), w = r(12, 20), x = -110 + i * 20 + r(-4, 4);
      far(new THREE.BoxGeometry(w, hh * 0.55, 4).translate(0, hh * 0.275, 0), { color: mix(HAZE, '#a9c9bb', 0.12), x, y: 0, z: -260 - i * 0.5 });
      far(new THREE.BoxGeometry(w * 0.72, hh * 0.45, 4).translate(0, hh * 0.775, 0), { color: mix(HAZE, '#a9c9bb', 0.36), x, y: 0, z: -260 - i * 0.5 });
    }
    // 吊り橋：塔が1つ、左寄り。主索は左右へ下がる
    const X = -15, TOP = 55, DECK = 17, tone = (t) => mix(HAZE, '#7fae9f', t), z = -236;
    const slab = (w, hh, x, y, t, d = 3) => far(new THREE.BoxGeometry(w, hh, d).translate(0, hh / 2, 0), { color: tone(t), x, y, z });
    for (const k of [-1, 1]) { slab(3, DECK, X + k * 5.5, 0, 0.18); slab(3, 18, X + k * 5.5, DECK, 0.5); slab(3, TOP - DECK - 18, X + k * 5.5, DECK + 18, 0.8); slab(1.5, 4, X + k * 5.5, TOP, 0.85); }
    slab(13, 2.4, X, TOP - 4, 0.8); slab(9, 1.8, X, TOP - 10, 0.75); slab(9, 1.6, X, DECK + 13, 0.45);
    slab(420, 2.6, 0, DECK, 0.34, 5);
    const cable = [], ties = [];
    for (const k of [-1, 1]) for (let i = 0; i < 14; i++) {
      const at = (n) => [X + k * n * 7, DECK + 4 + (TOP - DECK - 4) * (1 - n / 14) ** 2], [x1, y1] = at(i), [x2, y2] = at(i + 1);
      cable.push(new THREE.BoxGeometry(Math.hypot(x2 - x1, y2 - y1) + 0.3, 0.9, 1).rotateZ(Math.atan2(y2 - y1, x2 - x1)).translate((x1 + x2) / 2, (y1 + y2) / 2, 0));
      ties.push(new THREE.BoxGeometry(0.3, y2 - DECK, 0.3).translate(x2, (y2 + DECK) / 2, 0));
    }
    far(mergeGeometries(cable), { color: tone(0.65), z }); far(mergeGeometries(ties), { color: tone(0.4), z });
  },
};
