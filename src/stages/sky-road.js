import * as THREE from 'three';
import { CFG } from '../config.js';

// 雲の上：雲でできた道を走る。足もとは雲の海と、すき間の青。上はコバルト、地平線は明るいレモン色
const HAZE = '#fff3e4'; // 地平線の空と霧
const C = {
  cloud: '#ffffff', shade: '#e6e6ff', sea: '#ffffff', white: '#fff8ee',
  coral: '#ff6b7a', pink: '#ff9fbd', cobalt: '#3f63d8', lemon: '#fff09a', cream: '#fff3dc',
  grass: '#86d6a4', grassDark: '#57b592', rock: '#a898d4', rockDark: '#8d80c4', water: '#c9ecff',
  tower: '#aebff5', towerB: '#d2c8f5', glass: '#8ba0ea', rope: '#6d74b8',
};

// --- 形の道具 ---
const soup = (points) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.computeVertexNormals();
  return g;
};
const fuse = (...geos) => soup(geos.flatMap((g) => [...(g.index ? g.toNonIndexed() : g).attributes.position.array]));
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);
const mix = (a, b, t) => '#' + new THREE.Color(a).lerp(new THREE.Color(b), t).getHexString();

// 雲：丸い塊 [x, y, z, 半径, つぶし] の集まり。隠れる面は捨て、陰は面と球の中間にして柔らかく見せる
const BALL = [1, 2].map((detail) => new THREE.IcosahedronGeometry(1, detail).attributes.position.array);
function cloud(lumps, bottom = -Infinity, soft = 0.75, fine = 0, under = false) { // under: 下から見える雲は底も残す
  const ico = BALL[fine];
  const pos = [], nor = [], v = [0, 1, 2].map(() => new THREE.Vector3()), n = new THREE.Vector3(), ab = new THREE.Vector3(), ac = new THREE.Vector3();
  lumps.forEach(([cx, cy, cz, r, flat = 0.8], me) => {
    const turn = me * 1.3, c = Math.cos(turn), s = Math.sin(turn);
    for (let i = 0; i < ico.length; i += 9) {
      v.forEach((p, k) => {
        const [x, y, z] = [ico[i + k * 3], ico[i + k * 3 + 1], ico[i + k * 3 + 2]];
        p.set(cx + (x * c - z * s) * r, Math.max(bottom, cy + y * r * flat), cz + (x * s + z * c) * r);
      });
      const hidden = (!under && v.every((p) => p.y <= bottom)) || lumps.some(([x, y, z, q, f = 0.8], o) => o !== me
        && v.every((p) => (p.x - x) ** 2 + ((p.y - y) / f) ** 2 + (p.z - z) ** 2 < (q * 0.94) ** 2));
      if (hidden) continue;
      n.crossVectors(ab.subVectors(v[1], v[0]), ac.subVectors(v[2], v[0])).normalize();
      if (!under && n.y < -0.8) continue; // 真下は見えない
      for (const p of v) {
        const round = new THREE.Vector3(p.x - cx, (p.y - cy) / flat, p.z - cz).normalize();
        pos.push(p.x, p.y, p.z); nor.push(...round.lerp(n, 1 - soft).normalize());
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  return g;
}

// 気球の布：12枚の縦じまを1枚おきに。高さ1
function envelope(odd) {
  const side = [[0.1, 0], [0.24, 0.2], [0.38, 0.42], [0.43, 0.64], [0.36, 0.85], [0.2, 0.96], [0, 1]], out = [];
  for (let i = odd; i < 12; i += 2) {
    const a = (i / 12) * Math.PI * 2, b = ((i + 1) / 12) * Math.PI * 2;
    for (let k = 0; k < side.length - 1; k++) {
      const [r0, y0] = side[k], [r1, y1] = side[k + 1];
      const p = (r, t, y) => [Math.cos(t) * r, y, Math.sin(t) * r];
      out.push(...p(r0, a, y0), ...p(r1, a, y1), ...p(r0, b, y0));
      if (r1) out.push(...p(r0, b, y0), ...p(r1, a, y1), ...p(r1, b, y1));
    }
  }
  return soup(out);
}
// 浮き島：上は草の板、下はすぼまる岩。上の面が y=0、幅1
const RIM = Array.from({ length: 12 }, (_, i) => 0.5 * (1 - 0.13 * ((i * 7) % 5) / 4));
function isle(rings) {
  const out = [], at = (i, [r, y]) => { const a = ((i % 12) / 12) * Math.PI * 2, k = RIM[i % 12] * r; return [Math.cos(a) * k, y - (r < 1 && i % 2 ? 0.04 : 0), Math.sin(a) * k]; };
  for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < 12; i++) {
    const a = at(i, rings[k]), b = at(i + 1, rings[k]), c = at(i + 1, rings[k + 1]), d = at(i, rings[k + 1]);
    out.push(...a, ...b, ...c, ...a, ...c, ...d);
  }
  return soup(out);
}
function star() { // 中央がふくらんだ五角の星。高さ1
  const out = [], p = (i) => { const r = i % 2 ? 0.24 : 0.52, a = Math.PI / 2 + (i / 10) * Math.PI * 2; return [Math.cos(a) * r, 0.5 + Math.sin(a) * r, 0]; };
  for (let i = 0; i < 10; i++) out.push(...p(i), ...p(i + 1), 0, 0.5, 0.17, ...p(i + 1), ...p(i), 0, 0.5, -0.17);
  return soup(out);
}
// 虹の1色ぶんの半円。中心が原点
function arc(r0, r1) {
  const out = [], n = 36, p = (r, i, z) => [Math.cos((i / n) * Math.PI) * r, Math.sin((i / n) * Math.PI) * r, z];
  for (let i = 0; i < n; i++) {
    const a = p(r0, i, 0.3), b = p(r1, i, 0.3), c = p(r1, i + 1, 0.3), d = p(r0, i + 1, 0.3);
    out.push(...a, ...b, ...c, ...a, ...c, ...d);
    const e = p(r0, i, -0.3), f = p(r0, i + 1, -0.3);
    out.push(...a, ...d, ...f, ...a, ...f, ...e); // 内側のふち
  }
  return soup(out);
}

export const sky = {
  id: 'sky', name: '雲の上', see: 360, dark: true,
  sky: [[0, HAZE], [0.06, '#ffe0cc'], [0.12, '#dfd0f0'], [0.18, '#8fb8f6'], [0.28, '#3b7aec'], [0.45, '#1f55d2'], [1, '#183a9c']],
  fog: [HAZE, 95, CFG.view],
  road: { ground: null, asphalt: '#8795d6', line: '#ffffff', center: '#ffe9a8' },
  light: { hemi: ['#dfe7ff', '#b3b9ff', 2.25], sun: ['#fff1d6', 2.5, [-20, 21, -13]] },
  traffic: '#2f45a6',

  build({ put, shape, rnd, LOOP, ROAD }) {
    const r = (a, b) => a + (b - a) * rnd();
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const add = (kind, x, y, s, w, h, d, color, more) => put(kind, { x, y, s, w, h, d, color, ...more });
    const puff = (kind, x, y, s, size, color, tall = 1) => add(kind, x, y, s, size, size * tall, size, color, { rot: [0, r(0, 6.28), 0] });

    // 道のふち：長さ 8 の雲。+x が外。道ぎわは低く、外ほど高く厚い
    for (let k = 0; k < 4; k++) {
      const lumps = [];
      for (let i = 0; i < 3; i++) { // 大きなこぶに、小さなこぶが寄りそう
        const z = -2.7 + i * 2.7 + r(-0.5, 0.5), q = [1.15, 1.75, 1.4][(i + k) % 3], x = q * 0.85 + r(0.1, 0.5);
        lumps.push([x, -0.45, z, q, 0.95]);
        lumps.push([r(0.45, 0.7), -0.12, z + r(0.9, 1.3), r(0.5, 0.75), 0.9], [x + q * 0.8, -0.8, z - q * 0.7, q * 0.75, 0.95]);
        if (i !== k % 3) lumps.push([r(0.4, 0.6), -0.15, z - r(0.3, 0.6), r(0.5, 0.7), 0.9]);
      }
      for (const z of [-2.2, 1.8]) lumps.push([1.9, -2.4, z, 2.6, 0.75]);
      shape(`bank${k}`, cloud(lumps));
      // 細いふち：外が切れ落ちて、下の海が見える所
      const slim = [[0.2, -1.7, 0, 1.5, 0.8], [0.2, -1.7, -2.6, 1.4, 0.8], [0.2, -1.7, 2.6, 1.4, 0.8]];
      for (let z = -3.6; z < 4; z += r(0.8, 1.5)) { const q = r(0.45, 0.85); slim.push([q * 0.8 + r(-0.1, 0.25), -0.2, z, q, 0.9]); }
      shape(`slim${k}`, cloud(slim));
    }
    // ちぎれ雲（底が平ら、幅およそ1）と、雲の海の1枚
    shape('cloudA', cloud([[0, 0.1, 0, 0.24], [0.23, 0.06, 0.03, 0.18], [-0.24, 0.07, -0.02, 0.2], [0.4, 0.02, 0, 0.12], [-0.41, 0.02, 0.04, 0.12], [0.08, 0.05, 0.17, 0.16], [-0.1, 0.05, -0.16, 0.17]], -0.03, 0.75, 0, true));
    shape('cloudB', cloud([[-0.08, 0.14, 0, 0.27, 0.9], [0.2, 0.08, 0.05, 0.21], [-0.3, 0.05, 0.05, 0.17], [0.38, 0.03, -0.02, 0.13], [0.05, 0.05, -0.2, 0.17]], -0.03, 0.75, 0, true));
    shape('deck', cloud([[0, 0, 0, 0.27, 0.5], [0.27, -0.01, 0.1, 0.22, 0.5], [-0.27, 0, 0.06, 0.24, 0.5], [0.1, -0.01, -0.26, 0.21, 0.5], [-0.17, -0.02, 0.29, 0.19, 0.5], [0.13, 0.01, 0.27, 0.18, 0.55], [-0.24, -0.02, -0.22, 0.18, 0.5], [0.4, -0.03, -0.12, 0.13, 0.5]], -0.06));
    shape('bulb', new THREE.IcosahedronGeometry(0.5, 1).translate(0, 0.5, 0));
    shape('gasA', envelope(0)); shape('gasB', envelope(1));
    shape('star', star());
    shape('turf', isle([[0, 0.02], [0.94, 0.012], [1, -0.03], [0.96, -0.07]]));
    shape('crag', isle([[0.95, -0.055], [0.8, -0.2], [0.62, -0.28], [0.36, -0.5], [0.2, -0.56], [0, -0.78]]));
    shape('roof', soup([
      [-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 1, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5], [0, 1, -0.5],
      [0.5, 0, 0.5], [0.5, 0, -0.5], [0, 1, -0.5], [0.5, 0, 0.5], [0, 1, -0.5], [0, 1, 0.5],
      [-0.5, 0, -0.5], [-0.5, 0, 0.5], [0, 1, 0.5], [-0.5, 0, -0.5], [0, 1, 0.5], [0, 1, -0.5],
    ].flat()));
    shape('spire', fuse(new THREE.CylinderGeometry(0.06, 0.5, 1, 4).rotateY(Math.PI / 4).translate(0, 0.5, 0)));
    shape('bird', soup([[0, 0, -0.2], [0, 0, 0.2], [0.5, 0.22, 0.05], [0, 0, -0.2], [0.5, 0.22, 0.05], [0, 0, 0.2], [0, 0, 0.2], [0, 0, -0.2], [-0.5, 0.22, 0.05], [0, 0, 0.2], [-0.5, 0.22, 0.05], [0, 0, -0.2]].flat()));
    // 道の濃淡：丸を重ねた平らな影
    const spot = (x, z, q) => new THREE.CircleGeometry(q, 12).rotateX(-Math.PI / 2).translate(x, 0, z);
    shape('dapple', fuse(spot(0, 0, 0.26), spot(0.27, 0.06, 0.18), spot(-0.28, -0.04, 0.2), spot(0.05, 0.02, 0.2)));

    // --- 道のふちと、道の濃淡 ---
    for (const side of [-1, 1]) for (let s = 4, i = 0; s < LOOP; s += 8, i++) {
      const slim = Math.sin((s / LOOP) * Math.PI * 14 + side * 1.2) > 0.05;
      add(`${slim ? 'slim' : 'bank'}${Math.floor(rnd() * 4)}`, side * (ROAD - 0.25), 0, s, 1, r(0.85, 1.15), 1, i % 3 ? C.cloud : C.shade, side < 0 ? { rot: [0, Math.PI, 0] } : {});
      if (!slim && rnd() < 0.4) puff('cloudB', side * (ROAD + r(3, 4.4)), r(-1.6, -0.4), s + r(-3, 3), r(4, 6.5), C.cloud);
    }
    for (let s = 3; s < LOOP; s += r(5, 9)) add('dapple', r(-3.6, 3.6), 0.01, s, r(3, 5), 1, r(3, 7), pick(['#7f8dd0', '#8f9ddc']));

    // --- 道ぎわの拍子：浮かぶ星と、小さな風船の束 ---
    for (let s = 6, i = 0; s < LOOP; s += 12, i++) for (const side of [-1, 1]) {
      const high = 1.35 + (i % 2) * 0.5;
      add('star', side * (ROAD + 1.3), high, s, 0.85, 0.85, 0.85, i % 2 ? '#7d9bff' : C.pink, { rot: [0, -side * 0.3, side * 0.2] });
    }
    for (let s = 24, i = 0; s < LOOP; s += 48, i++) for (const side of [-1, 1]) {
      const x = side * (ROAD + 2.4), at = s + (side > 0 ? 24 : 0);
      [[0, 4.2, 0, C.coral], [0.62, 3.6, 0.2, C.white], [-0.6, 3.5, -0.1, C.cobalt], [0.1, 3.1, 0.5, C.pink]].forEach(([dx, y, ds, c]) => {
        add('bulb', x + dx, y, at + ds, 0.95, 1.15, 0.95, c);
        add('box', x + dx / 2, 0.4, at + ds / 2, 0.035, y - 0.4, 0.035, C.rope, { rot: [0, 0, -dx * 0.16] });
      });
    }

    // --- 足もとの雲：近い雲、雲の海、上に浮く雲 ---
    for (const side of [-1, 1]) {
      for (let s = 0; s < LOOP; s += r(13, 24)) puff(pick(['cloudA', 'cloudB']), side * r(19, 46), r(-15, -7), s, r(11, 22), C.cloud);
      for (let s = 15; s < LOOP; s += 30) for (let x = 34; x < 160; x += 30) {
        const wave = Math.sin((s / LOOP) * Math.PI * 10 + x * 0.05 * side) + Math.sin(x * 0.07 + (s / LOOP) * Math.PI * 4);
        if (wave > -0.05) continue; // 大きなすき間
        puff('deck', side * (x + r(-9, 9)), r(-36, -30), s + r(-9, 9), r(28, 42), pick([C.sea, C.sea, C.shade]), r(1.2, 1.9));
      }
      for (let s = 30; s < LOOP; s += r(50, 90)) puff(pick(['cloudA', 'cloudB']), side * r(48, 90), r(6, 24), s, r(16, 28), C.cloud);
    }

    // --- 目印：気球 ---
    const balloon = (x, y, s, h, a, b) => {
      add('gasA', x, y + h * 0.24, s, h, h, h, a); add('gasB', x, y + h * 0.24, s, h, h, h, b);
      add('cylinder', x, y + h * 0.215, s, h * 0.19, h * 0.03, h * 0.19, C.cobalt);
      for (const dx of [-1, 1]) for (const ds of [-1, 1]) add('box', x + dx * h * 0.06, y + h * 0.1, s + ds * h * 0.06, 0.07, h * 0.13, 0.07, C.rope);
      add('box', x, y, s, h * 0.15, h * 0.11, h * 0.15, '#c98f8a');
    };
    balloon(23, 3, 52, 15, C.coral, C.cream); balloon(44, 13, 78, 12, C.cobalt, C.white); balloon(-31, 9, 36, 13, C.pink, C.cream);
    balloon(-24, 5, 300, 15, C.cobalt, C.lemon); balloon(-46, 15, 322, 12, C.coral, C.white); balloon(34, 14, 238, 12, C.pink, C.white);

    // --- 目印：浮き島（家・木・落ちる水） ---
    const tree = (x, y, s, k, c) => {
      add('box', x, y - 0.1, s, 0.3 * k, 1.5 * k, 0.3 * k, '#8b6f9c');
      add('bulb', x, y + 1.1 * k, s, 2.5 * k, 2.4 * k, 2.5 * k, c); add('bulb', x + 0.7 * k, y + 1 * k, s - 0.5 * k, 1.6 * k, 1.5 * k, 1.6 * k, c);
    };
    const home = (x, y, s, k, roof) => {
      add('box', x, y - 0.1, s, 3 * k, 2.3 * k, 3 * k, C.white);
      add('roof', x, y + 2.2 * k, s, 3.7 * k, 1.9 * k, 3.6 * k, roof);
      add('box', x - 0.6 * k, y, s - 1.52 * k, 0.8 * k, 1.4 * k, 0.1, C.glass);
      add('box', x + 0.7 * k, y + 0.8 * k, s - 1.52 * k, 0.8 * k, 0.8 * k, 0.1, C.lemon, { look: 'glow' });
      add('box', x + 0.9 * k, y + 2.6 * k, s + 0.6 * k, 0.5 * k, 1.6 * k, 0.5 * k, C.cream);
    };
    const island = (x, y, s, w) => {
      add('turf', x, y, s, w, w, w, C.grass); add('crag', x, y, s, w, w * 0.95, w, C.rock);
    };
    const fall = (x, y, s, w, len) => { // 下へほどけていく水
      add('box', x, y - 0.1, s + 1.6, w, 0.25, 4, C.water, { look: 'glow' });
      for (let i = 0; i < 5; i++) {
        const a = (i - 2) * (w / 5), l = len * (1 - Math.abs(i - 2) * 0.14 - (i % 2) * 0.1);
        add('box', x + a, y - l + 0.12, s - 0.5 - (i % 2) * 0.12, w / 5, l, 0.3, i % 2 ? '#ffffff' : C.water, { look: 'glow' });
      }
      puff('cloudA', x, y - len - 1, s - 0.5, w * 2.6, C.white); puff('cloudB', x + 1, y - len * 0.86, s - 1, w * 1.5, C.white);
    };
    // 大きい島
    island(-31, 3, 150, 32);
    home(-24, 3.5, 143, 1.25, C.coral); home(-31, 3.5, 147, 1.05, C.cobalt); home(-22.5, 3.5, 152, 1, C.coral);
    add('cylinder', -36, 3.3, 150, 4, 8.5, 4, C.white); add('cone', -36, 11.6, 150, 5.4, 4, 5.4, C.coral); // 塔
    add('box', -36, 8.4, 147.95, 1, 1.5, 0.2, C.glass); add('box', -36, 15, 150, 0.12, 2.6, 0.12, C.rope); add('box', -35.2, 16.7, 150, 1.5, 0.8, 0.08, C.lemon);
    for (const [x, s, k, c] of [[-19, 147, 1.2, C.pink], [-27.5, 141, 1, C.pink], [-28, 154, 1.7, C.grassDark], [-40, 143, 1.5, C.grassDark], [-41.5, 153, 1.6, C.pink], [-20, 156, 1.4, C.grassDark], [-33, 160, 1.6, C.pink]]) tree(x, 3.4, s, k, c);
    fall(-33.5, 3.3, 135.6, 3.4, 19);
    island(-15.5, -3.5, 172, 7.5); tree(-15.5, -3.3, 172, 1.2, C.pink); // 小さい島
    island(-49, 9, 178, 11); tree(-49, 9.2, 177, 1.5, C.grassDark); home(-46.5, 9.2, 176, 0.8, C.cobalt);
    // 右の島と灯り
    island(29, 1, 426, 22);
    home(24.5, 1.4, 420, 1.15, C.cobalt); home(31, 1.4, 422, 1, C.coral);
    for (const [x, s, k, c] of [[21, 425, 1.3, C.pink], [27.7, 418.5, 0.9, C.grassDark], [35, 419, 1.3, C.pink], [28, 431, 1.9, C.grassDark], [35, 429, 1.6, C.pink]]) tree(x, 1.3, s, k, c);
    fall(34.5, 1.3, 416.6, 2.4, 13);
    island(16, 5.5, 446, 6); tree(16, 5.6, 446, 1.1, C.grassDark);

    // --- 目印：道をまたぐ虹 ---
    [C.coral, '#ffb58f', C.lemon, '#9be3bd', '#7fb6ff', '#b39af0'].forEach((c, i) => {
      shape(`arc${i}`, arc(27 - i * 1.15, 28.15 - i * 1.15));
      add(`arc${i}`, 0, -6, 250, 1, 1, 1, c, { look: 'glow' });
    });
    for (const side of [-1, 1]) for (const [dx, y, ds, k] of [[0, -10, 0, 17], [5, -8, 4, 12], [-4, -9, -3, 11]]) puff('cloudB', side * (24.5 + dx), y, 250 + ds, k, C.cloud);

    // --- 目印：雲をつきぬける摩天楼の頭 ---
    const tower = (x, s, w, top, wall, crown) => {
      const base = -34, tier = (y0, y1, k) => {
        add('box', x, y0, s, w * k, y1 - y0, w * k, wall);
        for (let y = Math.max(y0, -14) + 1; y + 1.4 < y1; y += 3.6) add('box', x, y, s, w * k + 0.16, 1.7, w * k + 0.16, C.glass);
        for (const e of [-0.5, 0, 0.5]) { // 縦の柱
          add('box', x + e * w * k, Math.max(y0, -16), s - (w * k) / 2, 0.55, y1 - Math.max(y0, -16) + 0.5, 0.55, C.cream);
          add('box', x - Math.sign(x) * (w * k) / 2, Math.max(y0, -16), s + e * w * k, 0.55, y1 - Math.max(y0, -16) + 0.5, 0.55, C.cream);
        }
      };
      tier(base, top * 0.55, 1); tier(top * 0.55, top * 0.82, 0.74); tier(top * 0.82, top, 0.5);
      if (crown) { add('spire', x, top, s, w * 0.42, w * 0.9, w * 0.42, crown); add('box', x, top + w * 0.85, s, 0.18, w * 0.7, 0.18, C.cream); add('bulb', x, top + w * 1.5, s, 0.7, 0.7, 0.7, C.coral, { look: 'blink' }); }
      for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.28 + 0.4; puff(i % 2 ? 'cloudA' : 'cloudB', x + Math.cos(a) * w * 0.75, r(-13, -8), s + Math.sin(a) * w * 0.75, w * r(1, 1.4), C.cloud); }
    };
    tower(27, 338, 11, 21, C.tower, C.coral); tower(45, 352, 12, 13, C.towerB, null); tower(25, 366, 8, 9, C.towerB, C.cobalt);
    tower(62, 336, 13, 26, C.towerB, C.cream); tower(-34, 372, 11, 15, C.tower, C.coral); tower(-52, 390, 13, 22, C.towerB, C.cream);

    // --- 鳥の群れ ---
    for (const [x, y, s] of [[13, 6, 112], [-14, 8, 214], [15, 8, 290], [-13, 6.5, 446]]) for (let i = 0; i < 7; i++) {
      const k = i - 3;
      add('bird', x + k * 1.5 * Math.sign(x) * 0.8 + 3 * Math.sign(x), y + r(-0.2, 0.3) + Math.abs(k) * 0.25, s - Math.abs(k) * 1.5, 1.5, 1.3 + (i % 3) * 0.5, 1.3, C.white);
    }
  },

  far({ far }) {
    // 下の空：地平線のもやから、雲のすき間に見える深い青へ
    const R = 378, stops = [[0, HAZE], [3, '#fbe3dc'], [5, '#cfd0f5'], [8, '#8fb6f8'], [13, '#5a90f2'], [26, '#3a72e2'], [75, '#2a58c8']];
    const at = (deg) => { let k = 0; while (k < stops.length - 2 && deg > stops[k + 1][0]) k++; const [a, ca] = stops[k], [b, cb] = stops[k + 1]; return mix(ca, cb, (deg - a) / (b - a)); };
    const cuts = [...Array.from({ length: 27 }, (_, i) => 1.2 + i * 0.42 + i * i * 0.012), 24, 75];
    cuts.slice(0, -1).forEach((d0, i) => {
      const d1 = cuts[i + 1], out = [], n = 24, p = (deg, k) => {
        const e = (deg * Math.PI) / 180, a = -1.5 + (3 * k) / n;
        return [Math.sin(a) * Math.cos(e) * R, 4.6 - Math.sin(e) * R, -Math.cos(a) * Math.cos(e) * R];
      };
      for (let k = 0; k < n; k++) out.push(...p(d1, k), ...p(d1, k + 1), ...p(d0, k + 1), ...p(d1, k), ...p(d0, k + 1), ...p(d0, k));
      far(soup(out), { color: at((d0 + d1) / 2), z: 0 });
    });

    // 地平線の入道雲。左右から道の先を囲む
    const heap = (x, w, h) => {
      const lumps = [];
      for (let i = 0; i < 9; i++) { const t = i / 8 - 0.5, q = w * (0.2 - 0.1 * Math.abs(t)); lumps.push([x + t * w, h * (0.62 - 1.9 * t * t) * (i % 2 ? 0.75 : 1), (i % 3) * 5, q, 0.85]); }
      lumps.push([x, h * 0.25, 8, w * 0.27, 0.8], [x - w * 0.28, h * 0.1, 10, w * 0.2, 0.7], [x + w * 0.27, h * 0.1, 10, w * 0.21, 0.7]);
      return lumps;
    };
    far(cloud([...heap(-190, 150, 62), ...heap(-330, 150, 80), ...heap(200, 130, 44), ...heap(320, 160, 74)], -Infinity, 0.8, 1, true), { color: '#ffffff', z: -300, look: 'lit' });
    far(cloud([...heap(-92, 80, 20), ...heap(96, 76, 17)], -Infinity, 0.8, 1, true), { color: '#fffaf2', z: -330, look: 'lit' });
    // もや：雲の根もとを地平線に溶かす
    for (let i = 0; i < 7; i++) far(new THREE.PlaneGeometry(1100, 30 - i * 3.6).translate(0, (30 - i * 3.6) / 2 - 8 + i * 0.6, 0), { color: HAZE, z: -262 + i, opacity: 0.15 });

    // 昼の三日月
    const moon = new THREE.Shape();
    moon.absarc(0, 0, 17, -Math.PI * 0.62, Math.PI * 0.38);
    moon.absarc(-6.2, 2.6, 14.6, Math.PI * 0.3, -Math.PI * 0.54, true);
    far(new THREE.ShapeGeometry(moon, 24), { x: 112, y: 88, z: -350, color: '#fff7e2' });
  },
};
