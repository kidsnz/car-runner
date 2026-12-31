import * as THREE from 'three';
import { CFG } from '../config.js';
import { createUnicorn } from './unicorn.js';

// 雲の上：足もとも、走る所も、ぜんぶ雲。きらきらの中をユニコーンが虹を引いて飛ぶ
const HAZE = '#fff0f0'; // 地平線の空と霧
const C = {
  cloud: '#ffffff', shade: '#e6e6ff', sea: '#ffffff', white: '#fff8ee',
  coral: '#ff6b7a', pink: '#ff9fbd', cobalt: '#3f63d8', lemon: '#fff09a', cream: '#fff3dc',
  grass: '#8fe0b8', grassDark: '#57b592', rock: '#a898d4', rockDark: '#8d80c4', water: '#c9ecff',
  glass: '#8ba0ea', rope: '#6d74b8',
};
const RAINBOW = ['#ff7f9f', '#ffb58f', '#fff09a', '#9be8c4', '#84bcff', '#b99cf5'];
const DIVIDE = CFG.laneW / 2, SIDE = CFG.laneW * 1.5; // 車線の境と、道の端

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
// 走る面の雲：ほぼ平らな円。陰だけは、ふくらんだ雲のように付ける
const PAD = { w: 4.4, h: 0.155 };
function pad(turn) {
  const pos = [0, 1, 0], nor = [0, 1, 0], index = [], n = 9;
  [[0.55, 0.72, 0.28], [1, 0, 0.64]].forEach(([rho, y, tilt], k) => {
    for (let i = 0; i < n; i++) {
      const a = ((i + k * 0.5) / n) * Math.PI * 2 + turn, q = 0.5 * rho * (1 - 0.09 * ((i * 4 + 1) % 3));
      pos.push(Math.cos(a) * q, y, Math.sin(a) * q);
      nor.push(Math.cos(a) * tilt * PAD.w, Math.sqrt(1 - tilt * tilt) * PAD.h, Math.sin(a) * tilt * PAD.w); // 置くときの伸び縮みを先に打ち消す
    }
  });
  for (let i = 0; i < n; i++) {
    const a = 1 + i, b = 1 + ((i + 1) % n), c = a + n, d = b + n;
    index.push(0, b, a, a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(index);
  return g;
}
// 寝かせた四つ角の星。中央が少し高い
function stud() {
  const out = [], p = (i) => { const r = i % 2 ? 0.16 : 0.5, a = (i / 8) * Math.PI * 2; return [Math.cos(a) * r, 0, Math.sin(a) * r]; };
  for (let i = 0; i < 8; i++) out.push(...p(i + 1), ...p(i), 0, 1, 0);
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

// 色あい1つ分。遠景の色は、明るさの順のまま haze（地平線）〜deep（下の深い空）へ置き換える
const mood = ({ haze, deep, white, sky, light }) => ({
  sky: [[0, haze], ...sky], fog: [haze], light,
  far(c, look) {
    if (look === 'lit') return white;
    const { r, g } = new THREE.Color(c).getRGB({}, THREE.SRGBColorSpace);
    return mix(deep, haze, Math.min(1, Math.max(0, ((r + g) / 2 - 0.25) / 0.72)));
  },
});

export const sky = {
  id: 'sky', name: '雲の上', see: 360, dark: true,
  sky: [[0, HAZE], [0.06, '#ffd2e2'], [0.12, '#dcc2f6'], [0.19, '#98adf8'], [0.29, '#4c7cee'], [0.46, '#2d55d6'], [1, '#233f9f']],
  fog: [HAZE, 95, CFG.view],
  road: { ground: null, asphalt: null, line: null, center: null },
  light: { hemi: ['#dfe7ff', '#c0b2ff', 2.25], sun: ['#fff1d6', 2.5, [-20, 21, -13]] },
  traffic: '#3a3f9e',
  moods: [ // ユニコーンが運んでくれる、次の雲の色あい
    mood({ // はちみつ色の夕方
      haze: '#ffe8c2', deep: '#c65f9c', white: '#fff1dc',
      sky: [[0.06, '#ffcf8c'], [0.12, '#ffab8c'], [0.19, '#f789a8'], [0.29, '#c073d4'], [0.46, '#7a5bd0'], [1, '#4a3aa4']],
      light: { hemi: ['#ffdcec', '#f2a0d0', 2.25], sun: ['#ffd2ae', 2.6] },
    }),
    mood({ // 星の夜
      haze: '#bba8fb', deep: '#1f2584', white: '#b9b6f6',
      sky: [[0.06, '#9680ee'], [0.12, '#6f60da'], [0.19, '#4d47bd'], [0.29, '#33349a'], [0.46, '#1f2474'], [1, '#12164c']],
      light: { hemi: ['#a9b0ff', '#7d6ce0', 1.95], sun: ['#cdd6ff', 1.7] },
    }),
  ],

  build({ put, shape, rnd, LOOP, ROAD }) {
    const r = (a, b) => a + (b - a) * rnd();
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    let shift = 0; // 目印をまとめて横へずらす
    let part = '';  // 'road' の間に置いた物は、道が途切れる所では消える
    const add = (kind, x, y, s, w, h, d, color, more) => put(kind, { x: x + shift, y, s, w, h, d, color, part, ...more });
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
    for (let k = 0; k < 3; k++) shape(`pad${k}`, pad(k * 1.1));
    shape('stud', stud());
    shape('strip', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));

    part = 'road';
    // --- 走る面：平たい雲を敷きつめる。左の車線は桃色、右の2車線は藤色 ---
    // 上の面は -0.12〜0.035。置き板（厚み 0.05）が埋まらない高さ
    for (let s = 10; s < LOOP; s += 20) add('strip', 0, -0.13, s, 15, 1, 20, '#a99de0', { look: 'floor' });
    for (let s = 0, row = 0; s < LOOP; s += 2.1, row++) for (let i = -4; i <= 4; i++) {
      const x = (i + (row % 2) * 0.5) * 2.05 + r(-0.95, 0.95), w = r(2.7, 6.6), out = Math.abs(x) > SIDE + 0.6;
      const tint = out ? pick(['#e2dcff', '#efe6ff']) : x < -DIVIDE ? pick(['#d8abe4', '#debae9', '#d2aae8']) : pick(['#a8aeef', '#aeaff1', '#a3b0ee', '#b2b2f3']);
      add(`pad${Math.floor(rnd() * 3)}`, x, -0.12, s + r(-1, 1), w, PAD.h * r(0.6, 1), w * r(0.8, 1.2), tint, { look: 'floor' });
    }
    // 車線：右の2車線の間は星の点線、対向車線との境は切れ目のない虹のリボン
    for (let s = 0; s < LOOP; s += 10) {
      for (const k of [0, 5]) {
        add('stud', DIVIDE, 0.03, s + k, 0.5, 0.05, 2.5, '#ffffff', { look: 'glow' });
        add('stud', DIVIDE, 0.03, s + k + 2.5, 0.3, 0.05, 0.42, '#ffffff', { look: 'glow' });
      }
      ['#ff7fa8', '#fff3b0', '#7fdcc8'].forEach((c, i) => add('strip', -DIVIDE + (i - 1) * 0.17, 0.045, s + 5, 0.17, 1, 10, c, { look: 'glow' }));
      for (const side of [-1, 1]) for (const k of [0, 2.5, 5, 7.5]) add('stud', side * (SIDE + 0.12), 0.03, s + k, 0.34, 0.05, 0.5, '#ffffff', { look: 'glow' });
    }
    // --- 道のふち：そのまま大きな雲へ続く ---
    for (const side of [-1, 1]) for (let s = 4, i = 0; s < LOOP; s += 8, i++) {
      const open = Math.sin((s / LOOP) * Math.PI * 10 + side * 1.4); // 1 に近い所は外が切れて、下が見える
      const slim = open > 0.55;
      add(`${slim ? 'slim' : 'bank'}${Math.floor(rnd() * 4)}`, side * (ROAD - 0.1 + r(0, 0.6)), 0, s, 1, r(0.85, 1.15), 1, i % 3 ? C.cloud : C.shade, side < 0 ? { rot: [0, Math.PI, 0] } : {});
      if (open < 0.3) { // 雲の野原
        puff('deck', side * r(14, 17), r(-2.6, -1.4), s + r(-2, 2), r(12, 16), pick([C.cloud, C.shade, '#ffeef8']), r(0.9, 1.3));
        if (i % 2) puff('deck', side * r(24, 32), r(-6, -3.5), s + r(-3, 3), r(18, 26), pick([C.cloud, C.shade, '#ffeef8']), r(0.9, 1.4));
      }
    }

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

    part = '';
    // --- 足もとの雲：近い雲、雲の海、上に浮く雲 ---
    for (const side of [-1, 1]) {
      for (let s = 0; s < LOOP; s += r(13, 24)) puff(pick(['cloudA', 'cloudB']), side * r(26, 50), r(-15, -8), s, r(13, 22), pick([C.cloud, '#fff0fa']));
      for (let s = 15; s < LOOP; s += 30) for (let x = 34; x < 160; x += 30) {
        const wave = Math.sin((s / LOOP) * Math.PI * 10 + x * 0.05 * side) + Math.sin(x * 0.07 + (s / LOOP) * Math.PI * 4);
        if (wave > 0.12) continue; // 大きなすき間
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
    balloon(27, 3, 52, 15, C.coral, C.cream); balloon(44, 13, 78, 12, C.cobalt, C.white); balloon(-31, 9, 36, 13, C.pink, C.cream);
    balloon(-28, 5, 300, 15, C.cobalt, C.lemon); balloon(-46, 15, 322, 12, C.coral, C.white); balloon(34, 14, 238, 12, C.pink, C.white);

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
    shift = -4;
    island(-31, 3, 150, 32);
    home(-24, 3.5, 143, 1.25, C.coral); home(-31, 3.5, 147, 1.05, C.cobalt); home(-22.5, 3.5, 152, 1, C.coral);
    add('cylinder', -36, 3.3, 150, 4, 8.5, 4, C.white); add('cone', -36, 11.6, 150, 5.4, 4, 5.4, C.coral); // 塔
    add('box', -36, 8.4, 147.95, 1, 1.5, 0.2, C.glass); add('box', -36, 15, 150, 0.12, 2.6, 0.12, C.rope); add('box', -35.2, 16.7, 150, 1.5, 0.8, 0.08, C.lemon);
    for (const [x, s, k, c] of [[-19, 147, 1.2, C.pink], [-27.5, 141, 1, C.pink], [-28, 154, 1.7, C.grassDark], [-40, 143, 1.5, C.grassDark], [-41.5, 153, 1.6, C.pink], [-20, 156, 1.4, C.grassDark], [-33, 160, 1.6, C.pink]]) tree(x, 3.4, s, k, c);
    fall(-33.5, 3.3, 135.6, 3.4, 19);
    island(-15.5, -3.5, 172, 7.5); tree(-15.5, -3.3, 172, 1.2, C.pink); // 小さい島
    island(-49, 9, 178, 11); tree(-49, 9.2, 177, 1.5, C.grassDark); home(-46.5, 9.2, 176, 0.8, C.cobalt);
    // 右の島と灯り
    shift = 3;
    island(29, 1, 426, 22);
    home(24.5, 1.4, 420, 1.15, C.cobalt); home(31, 1.4, 422, 1, C.coral);
    for (const [x, s, k, c] of [[21, 425, 1.3, C.pink], [27.7, 418.5, 0.9, C.grassDark], [35, 419, 1.3, C.pink], [28, 431, 1.9, C.grassDark], [35, 429, 1.6, C.pink]]) tree(x, 1.3, s, k, c);
    fall(34.5, 1.3, 416.6, 2.4, 13);
    island(16, 5.5, 446, 6); tree(16, 5.6, 446, 1.1, C.grassDark);
    shift = 0;

    // --- 目印：道をまたぐ虹 ---
    RAINBOW.forEach((c, i) => {
      shape(`arc${i}`, arc(27 - i * 1.15, 28.15 - i * 1.15));
      add(`arc${i}`, 0, -6, 250, 1, 1, 1, c, { look: 'glow' });
    });
    for (const side of [-1, 1]) for (const [dx, y, ds, k] of [[0, -10, 0, 17], [5, -8, 4, 12], [-4, -9, -3, 11]]) puff('cloudB', side * (24.5 + dx), y, 250 + ds, k, C.cloud);

    // --- 目印：雲のお城 ---
    const CASTLE = 352;
    const turret = (x, s, w, h, roof) => {
      add('cylinder', x, -4, s, w, h + 4, w, C.white); add('cylinder', x, h - 0.5, s, w * 1.22, 0.9, w * 1.22, '#ffd9ea');
      add('cone', x, h + 0.4, s, w * 1.35, w * 1.9, w * 1.35, roof); add('bulb', x, h + w * 1.9, s, 0.7, 0.7, 0.7, C.lemon, { look: 'glow' });
      add('box', x, h - 3.2, s - w / 2, w * 0.2, 1.5, 0.2, C.glass);
    };
    turret(33, CASTLE, 5.5, 17, C.pink); turret(26, CASTLE - 5, 3.6, 10, C.cobalt); turret(40, CASTLE - 5, 3.6, 11, C.cobalt); turret(29, CASTLE + 8, 3.2, 13, '#b99cf5'); turret(38, CASTLE + 8, 3.2, 14, '#b99cf5');
    add('box', 33, -4, CASTLE - 4.5, 14, 9.5, 2.5, C.cream); add('box', 33, -1, CASTLE - 5.8, 3, 4.6, 0.3, C.glass);
    for (let i = 0; i < 6; i++) add('box', 28 + i * 2, 5.5, CASTLE - 4.5, 1.1, 1, 2.5, C.cream);
    for (const [x, s, k] of [[33, -9, 17], [24, -6, 13], [43, -4, 15], [35, 10, 18]]) puff('cloudB', x, -4.5, CASTLE + s, k, C.cloud);
  },

  live({ root, calm, rnd }) {
    const r = (a, b) => a + (b - a) * rnd(), pick = (list) => list[Math.floor(rnd() * list.length)];
    const SPAN = 150, TINTS = ['#ffffff', '#ffffff', '#ff6fbb', '#ffd23f', '#4fd0ff', '#a878ff'].map((c) => new THREE.Color(c));

    // --- きらきら：四つ角の星の点。大きさも明るさも1つずつ別の間で変わる ---
    const uniforms = { time: { value: 0 }, dist: { value: 0 }, px: { value: 500 }, rate: { value: calm ? 0.25 : 1 } };
    const sparkle = (count, wrap) => {
      const g = new THREE.BufferGeometry(), a = (name, n) => { const at = new THREE.BufferAttribute(new Float32Array(count * n), n); g.setAttribute(name, at); return at; };
      const parts = { position: a('position', 3), tint: a('tint', 3), beat: a('beat', 2), size: a('size', 1) };
      for (let i = 0; i < count; i++) { parts.beat.setXY(i, r(0, 6.28), r(1.6, 4)); pick(TINTS).toArray(parts.tint.array, i * 3); }
      const points = new THREE.Points(g, new THREE.ShaderMaterial({
        uniforms, transparent: true, depthWrite: false,
        vertexShader: `
          attribute vec3 tint; attribute vec2 beat; attribute float size;
          uniform float time, dist, px, rate; varying vec3 vTint; varying float vA;
          void main() {
            vec3 p = position;
            ${wrap ? `p.z = mod(p.z + dist, ${SPAN}.0) - ${SPAN - 8}.0;` : ''}
            float tw = pow(0.5 + 0.5 * sin(time * beat.y * rate + beat.x), 2.5);
            vec4 v = modelViewMatrix * vec4(p, 1.0);
            float d = max(0.1, -v.z), s = size * (0.35 + 0.65 * tw) * px / d;
            vA = (0.35 + 0.65 * tw) * min(1.0, s / 3.0) * smoothstep(2.5, 6.0, d) * smoothstep(${SPAN}.0, 90.0, d);
            vTint = tint;
            gl_PointSize = clamp(s, 3.0, 64.0);
            gl_Position = projectionMatrix * v;
          }`,
        fragmentShader: `
          varying vec3 vTint; varying float vA;
          void main() {
            vec2 p = abs(gl_PointCoord - 0.5) * 2.0;
            float d = sqrt(p.x) + sqrt(p.y), a = smoothstep(1.02, 0.8, d) + 0.3 * smoothstep(0.7, 0.0, length(p));
            if (a * vA < 0.02) discard;
            gl_FragColor = vec4(mix(vec3(1.0), vTint, smoothstep(0.2, 0.75, d)), min(1.0, a) * vA);
            #include <colorspace_fragment>
          }`,
      }));
      points.frustumCulled = false;
      const size = new THREE.Vector2();
      points.onBeforeRender = (renderer, _, camera) => { uniforms.px.value = renderer.getDrawingBufferSize(size).y * 0.5 * camera.projectionMatrix.elements[5]; };
      root.add(points);
      return parts;
    };
    const AIR = 760, GLIT = 900, air = sparkle(AIR + GLIT, true);
    for (let i = 0; i < AIR + GLIT; i++) {
      let x, y, size;
      if (i < AIR) { // 空中。道の上の低い所には置かない
        x = r(-48, 48); y = r(1, 26); size = 0.45 + 1.5 * rnd() ** 2;
        if (Math.abs(x) < 8 && y < 9) y += 9;
      } else if (i < AIR + 230) { x = r(-SIDE, SIDE); y = r(0.05, 0.12); size = r(0.1, 0.2); } // 走る面：ごく小さく
      else { x = pick([-1, 1]) * r(6.4, 22); y = Math.abs(x) < 11 ? r(0.6, 1.8) : r(-0.6, 1.6); size = r(0.3, 0.85); }
      air.position.setXYZ(i, x, y, r(0, SPAN)); air.size.setX(i, size);
    }

    // --- ユニコーン：道をまたいで弧を描く組と、道の横を並んで飛ぶ組 ---
    const herd = [
      { mane: ['#ff6fae', '#ff9a8a', '#ffd76a', '#b48cff'], scale: 2.6, cross: true, z: -36, w: 27, low: 6, high: 11.6, T: 17, at: 0.6 },
      { mane: ['#4f8dff', '#7fd0ff', '#a58cff'], body: '#e9f0ff', scale: 2.1, side: -1, x: 14.2, y: 5.6, z: -30, sway: 10, T: 19, at: 0 },
      { mane: ['#ffb84d', '#ff8fb8', '#ffe27a'], body: '#fff3dc', scale: 1.1, side: -1, x: 10.4, y: 3.4, z: -25, sway: 9, T: 19, at: -0.7 },
      { mane: ['#a45cf0', '#ff7fd0', '#7f7bff'], body: '#ffe3f2', scale: 2.2, side: 1, x: 12.8, y: 5.6, z: -36, sway: 13, T: 23, at: 2.2 },
      { mane: ['#2fc9b0', '#7fe8b8', '#5fb4ff'], body: '#e6fff6', scale: 3.4, cross: true, z: -82, w: 46, low: 9, high: 20, T: 29, at: 3.4 },
    ].map((u) => {
      const model = createUnicorn({ mane: u.mane, body: u.body || '#ffffff', scale: u.scale });
      model.group.rotation.order = 'YXZ';
      root.add(model.group);
      return { ...u, model };
    });
    let gone = 0; // 仲間が車を運ぶ間、道の横の3頭は上へ離れる
    let menu = 0; // 色を選ぶ画面では、車の向こうへ寄せる
    const mix2 = (a, b) => a + (b - a) * menu;
    const fly = (u, t, out) => { // 時刻だけで決まる通り道
      const a = (t / u.T) * Math.PI * 2 + u.at;
      if (u.cross) {
        const w = mix2(u.w, u.w * 0.62), x = Math.sin(a) * w, k = 1 - (x / w) ** 2;
        return out.set(x, mix2(u.low, u.low * 0.6) + mix2(u.high - u.low, 2.5) * k + 0.4 * Math.sin(t * 1.6 + u.at), mix2(u.z, u.z - 26) + 5 * Math.cos(a));
      }
      return out.set(u.side * (mix2(u.x, u.x * 0.8) + 1.5 * Math.sin(t * 0.8 + u.at)), u.y + gone * 26 + 0.9 * Math.sin(t * 1.1 + u.at), mix2(u.z, u.z - 22) + u.sway * Math.sin(a));
    };

    // --- 虹のリボン：通ってきた所に6色の帯。先へ行くほど細い ---
    const N = 20, bands = RAINBOW.length, LAG = 1.5;
    const pos = new Float32Array(herd.length * bands * N * 6), col = new Float32Array(pos.length), index = [];
    herd.forEach((_, h) => RAINBOW.forEach((c, b) => {
      const start = (h * bands + b) * N * 2, tone = new THREE.Color(c);
      for (let j = 0; j < N * 2; j++) tone.toArray(col, (start + j) * 3);
      for (let j = 0; j < N - 1; j++) { const k = start + j * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }));
    const ribbon = new THREE.BufferGeometry();
    ribbon.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    ribbon.setAttribute('color', new THREE.BufferAttribute(col, 3));
    ribbon.setIndex(index);
    const ribbons = new THREE.Mesh(ribbon, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }));
    ribbons.frustumCulled = false;
    root.add(ribbons);

    // --- 尾を引くきらきら：車の後ろと、リボンのまわり ---
    const CAR = 130, EACH = 34, tail = sparkle(CAR + herd.length * EACH, false);
    const bits = Array.from({ length: CAR + herd.length * EACH }, () => [rnd(), rnd() - 0.5, rnd(), rnd()]);
    const path = []; // 車の通った所 [距離, x, y]。新しい順
    const before = new THREE.Vector3(), p = new THREE.Vector3(), q = new THREE.Vector3(), back = new THREE.Vector3();
    let t0 = null, d0 = 0;

    return (time, dist, car, helping = 0) => {
      gone = helping;
      if (t0 !== null && time > t0) {
        const v = (dist - d0) / (time - t0);
        if (v > 2 && v < 9) menu = 1; else if (v > 15) menu = Math.max(0, menu - (time - t0) * 0.8); // 走り出したら元の空へ
      }
      t0 = time; d0 = dist;
      uniforms.time.value = time % 1000; uniforms.dist.value = ((dist % SPAN) + SPAN) % SPAN;

      if (path.length && (dist < path[0][0] || Math.abs(car.x - path[0][1]) > 5)) path.length = 0; // 新しい走り・飛行機への乗り移り
      if (!path.length || dist > path[0][0] + 0.3) path.unshift([dist, car.x, car.y]);
      if (path.length > 60) path.length = 60;
      for (let i = 0; i < CAR; i++) {
        const [a, b, c, e] = bits[i], age = (a + dist / 8) % 1, z = 1.7 + age * 8;
        const was = path.find((o) => o[0] <= dist - z + 1.7) || path.at(-1);
        tail.position.setXYZ(i, was[1] + b * (1.9 + age * 1.6), was[2] + 0.15 + c * 0.5 + age * e * 1.3, z);
        tail.size.setX(i, (0.12 + 0.3 * e * e) * Math.min(1, age * 8, (1 - age) * 3));
      }

      const slow = calm ? time * 0.5 : time;
      herd.forEach((u, h) => {
        fly(u, slow, p); fly(u, slow - 0.05, before);
        const vx = (p.x - before.x) / 0.05, vy = (p.y - before.y) / 0.05, ahead = u.cross ? 5 : 1.9;
        const g = u.model.group, yaw = Math.atan2(-vx, ahead);
        g.position.copy(p);
        g.rotation.set(Math.atan2(vy, Math.hypot(vx, ahead)) * 0.6, yaw, 0);
        u.model.update(slow + h * 0.37);
        back.set(Math.sin(yaw), 0, Math.cos(yaw)).multiplyScalar(u.scale * 0.85);
        for (let j = 0; j < N; j++) {
          const f = j / (N - 1), lag = f * LAG;
          fly(u, slow - lag, q).add(back);
          q.x += Math.sin(slow * 2.6 - lag * 4.5) * 0.5 * f; q.y += u.scale * 0.3 - lag * 0.7 + Math.sin(slow * 3 - lag * 5 + h) * 0.35 * f; q.z += lag * 8;
          const turn = (u.cross ? 1.4 : u.side < 0 ? 1.0 : 2.1) + 0.35 * Math.sin(slow * 1.7 - lag * 2.5), half = u.scale * 0.42 * (1 - f) ** 0.6 * Math.min(1, 0.25 + f * 7);
          const cx = Math.cos(turn) * half, cy = Math.sin(turn) * half;
          for (let b = 0; b < bands; b++) {
            const k = ((h * bands + b) * N + j) * 6, e0 = 1 - (2 * b) / bands, e1 = 1 - (2 * (b + 1)) / bands;
            pos[k] = q.x + cx * e0; pos[k + 1] = q.y + cy * e0; pos[k + 2] = q.z;
            pos[k + 3] = q.x + cx * e1; pos[k + 4] = q.y + cy * e1; pos[k + 5] = q.z;
          }
          const n = CAR + h * EACH; // リボンのまわりの粒
          for (let i = n + j; i < n + EACH; i += N) {
            const [a, b, c, e] = bits[i];
            tail.position.setXYZ(i, q.x + b * u.scale * 1.6, q.y + (c - 0.5) * u.scale * 1.4, q.z + a);
            tail.size.setX(i, u.scale * (0.12 + 0.3 * e) * (1 - f * 0.5));
          }
        }
      });
      ribbon.attributes.position.needsUpdate = tail.position.needsUpdate = tail.size.needsUpdate = true;
    };
  },

  far({ far }) {
    // 下の空：地平線のもやから、雲のすき間に見える深い青へ
    const R = 378, stops = [[0, HAZE], [3, '#fbdcea'], [5, '#cfc6f8'], [8, '#8fb6f8'], [13, '#5a90f2'], [26, '#3a72e2'], [75, '#2a58c8']];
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
    far(new THREE.ShapeGeometry(moon, 24), { x: 112, y: 88, z: -350, color: '#fff7e2', keep: true });
  },
};
