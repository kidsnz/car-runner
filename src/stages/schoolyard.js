import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { builder } from '../builder.js';

// 校庭（学校の廊下の、近道の中）：100点のごほうび。昇降口から外へ飛び出し、172 m ほど走って、開いた窓から廊下へ戻る。
//   440〜8     昇降口。げた箱と、張り出した屋根
//     8〜44    花だん・あさがおの鉢・桜のトンネル
//    44〜110   運動会の門、万国旗、遊具（ジャングルジム・ぞうのすべり台・ブランコ・鉄棒・タイヤ）、玉入れ
//   110〜172   プール・とび箱・朝礼台・百葉箱・うさぎ小屋
//   WING      突き当たりの校舎。まん中の大きな窓が開いていて、中に廊下が見える
const HAZE = '#d8eef8';
const PORCH = 7, GATE = 46, WING = 190, LEFT = -25, FENCE = 21;
const SWING = [-15.2, -8.8, 80, 6];  // ブランコ [左端, 右端, 位置, 高さ]
const TOWER = 112;                     // 時計の塔
const HUTCH = [-10.8, 159];            // うさぎ小屋
const POLES = [54, 62, 70, 78, 86, 94, 102].map((s, i) => ({ s, x: i % 2 ? -7.6 : 7.6 })); // 万国旗の柱
const C = {
  dirt: ['#c39a6d', '#bf966a', '#c79f73'], yard: ['#cfa97c', '#d6b286', '#c9a275', '#d2ad82'], grass: ['#8fc25a', '#9fce66', '#84b853'],
  lime: '#fffdf4', wall: '#fbf3e2', wallShade: '#e9dcc4', trim: '#d8c6a8', glass: ['#7cc3e6', '#93d0ec', '#6bb5dd'], sash: '#ffffff', roof: '#4f9d8a',
  bark: ['#6d4a43', '#7a554b'], steel: '#dfe6ea', soil: '#7a5238', leaf: ['#4fa653', '#63b95c', '#3f9350'],
  red: '#f0524a', blue: '#2f8fe0', yellow: '#ffcf33', green: '#3cb878', pink: '#ff8fb4', white: '#ffffff',
};
const BLOSSOM = [['#fff1f5', '#ffd3e1', '#fbb7cd', '#f5a3bf'], ['#ffe9f0', '#ffc6d9', '#f8adc6', '#f198b7'], ['#fff6f8', '#ffdbe6', '#fdc3d5', '#f8b0c8']]; // 上・横・下（2色）

const wrap = (s) => ((s % 480) + 480) % 480;
const times = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const hash = (a, b) => { let h = Math.imul(a, 374761393) ^ Math.imul(b + 91, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const facet = (g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); n.computeVertexNormals(); return n; };
const lump = (seed, detail, rough = 0.3) => { // でこぼこの丸い塊。底の中心が原点
  const g = new THREE.IcosahedronGeometry(0.5, detail), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 - rough / 2 + rough * hash(Math.round(p.getX(i) * 40) + seed, Math.round(p.getY(i) * 40 + p.getZ(i) * 900)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
  return facet(g.translate(0, 0.5, 0));
};
// 面の向きで4つに分ける：日の当たる上・横・陰の下（2色。花は陰でも明るいので、下は光って見える色で塗る）
const layers = (g) => {
  const p = g.attributes.position.array, n = g.attributes.normal.array, out = [[], [], [], []];
  for (let f = 0; f < p.length; f += 9) { const y = n[f + 1] + (hash(f, 7) - 0.5) * 0.35; out[y > 0.42 ? 0 : y > -0.1 ? 1 : 2 + (hash(f, 3) < 0.45 ? 1 : 0)].push(...p.slice(f, f + 9)); }
  return out.map((a) => { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(a, 3)); q.computeVertexNormals(); return q; });
};

export const schoolyard = {
  id: 'schoolyard', name: '校庭', dark: false,
  sky: [[0, HAZE], [0.03, '#c2e6f8'], [0.12, '#79c6f4'], [0.28, '#379be9'], [0.6, '#1f7fd8'], [1, '#1a6cc4']],
  fog: [HAZE, 95, 175],
  road: { ground: '#c4c98a', asphalt: null, line: null, center: null },
  light: { hemi: ['#eaf6ff', '#e8c9b4', 2.0], sun: ['#fff1d2', 2.6, [-13, 26, 9]] },
  moods: [{ // 下校時間の夕焼け
    sky: [[0, '#ffcf94'], [0.03, '#ffb45e'], [0.12, '#ff8a55'], [0.28, '#e0657c'], [0.6, '#9a55a0'], [1, '#5a4596']], fog: ['#ffcf94'],
    light: { hemi: ['#ffcfa8', '#e89a80', 1.7], sun: ['#ff9a4c', 2.8] }, far: (c) => `#${new THREE.Color(c).lerp(new THREE.Color('#ff9a62'), 0.55).getHexString()}`,
  }, { // 夜の校庭
    sky: [[0, '#16205a'], [0.03, '#22347c'], [0.12, '#1d2f7c'], [0.28, '#15225f'], [0.6, '#0c1444'], [1, '#070b2a']], fog: ['#16205a'], lamp: '#4a5aa8',
    light: { hemi: ['#8c9df0', '#3c3a78', 1.0], sun: ['#b4c8ff', 1.5] }, far: (c) => `#${new THREE.Color(c).lerp(new THREE.Color('#1c2a6c'), 0.78).getHexString()}`,
  }],
  traffic: '#2f8fe0',

  build({ put, shape, rnd }) {
    const r = (a, b) => a + (b - a) * rnd(), pick = (l) => l[Math.floor(rnd() * l.length)], PI = Math.PI;
    const box = (x, y, s, w, h, d, color, rot, look) => put('box', { x, y, s, w, h, d, color, rot, look });
    const disc = (x, y, s, w, d, color, look) => put('spot', { x, y, s, w, h: 1, d, color, rot: [0, r(0, 6), 0], look });
    const Y = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
    /** 2点をつなぐ棒 [x, y, s] */
    const bar = (a, b, w, color, kind = 'rod') => {
      v.set(b[0] - a[0], b[1] - a[1], a[2] - b[2]); const h = v.length();
      e.setFromQuaternion(q.setFromUnitVectors(Y, v.normalize()));
      put(kind, { x: a[0], y: a[1], s: a[2], w, h, d: w, color, rot: [e.x, e.y, e.z] });
    };
    const heaps = new Map();
    const tri = (a, b, c, color, look = 'lit') => {
      const n = Math.floor(wrap((a[2] + b[2] + c[2]) / 3) / 60), shift = (a[2] + b[2] + c[2]) < 0 ? 480 : 0, key = `${n}|${color}|${look}`;
      if (!heaps.has(key)) heaps.set(key, []);
      for (const [x, y, s] of [a, b, c]) heaps.get(key).push(x, y, n * 60 + 30 - s - shift);
    };
    const quad = (a, b, c, d, color, look) => { tri(a, b, c, color, look); tri(a, c, d, color, look); };

    shape('rod', new THREE.CylinderGeometry(0.5, 0.5, 1, 5, 1, true).translate(0, 0.5, 0));
    shape('spot', facet(new THREE.CircleGeometry(0.5, 9).rotateX(-PI / 2)));
    shape('drum', facet(new THREE.CylinderGeometry(0.5, 0.5, 1, 9).translate(0, 0.5, 0)));
    shape('pot', facet(new THREE.CylinderGeometry(0.5, 0.36, 1, 8).translate(0, 0.5, 0)));
    shape('dome', lump(4, 1, 0.12)); shape('bush', lump(9, 1, 0.34)); shape('pebble', lump(2, 0, 0.2));
    shape('trunk', facet(new THREE.CylinderGeometry(0.32, 0.5, 1, 7, 1, true).translate(0, 0.5, 0)));
    for (const [k, seed] of [[0, 3], [1, 17]]) layers(lump(seed, 1, 0.36)).forEach((g, i) => shape(`bloom${k}${i}`, g));
    layers(lump(5, 0, 0.3)).forEach((g, i) => shape(`bloom2${i}`, g));
    shape('tulip', facet(new THREE.CylinderGeometry(0.5, 0.3, 1, 5).translate(0, 0.5, 0)));
    shape('tire', facet(new THREE.TorusGeometry(0.38, 0.13, 5, 9, PI)));
    shape('prism', facet(new THREE.CylinderGeometry(0.5, 0.5, 1, 3, 1).rotateX(PI / 2).rotateZ(PI).translate(0, 0.25, 0).scale(1.1547, 4 / 3, 1))); // 切妻の屋根

    // ---------- 地面：走る所は静かな土。脇は少し明るく、校舎とフェンスのきわは草 ----------
    {
      const xs = [-64, -44, -27, -21, -15, -10.5, -6.9, -2.3, 2.3, 6.9, 10.5, 15, 19.5, 27, 44, 64], from = -40, ROW = 8, rows = 29;
      const at = (i, j) => [xs[i] + (Math.abs(xs[i]) > 7 ? (hash(i, j) - 0.5) * 2.4 : 0), 0, from + j * ROW + (j % rows ? (hash(i + 40, j) - 0.5) * (Math.abs(xs[i]) > 7 ? 4 : 2) : 0)];
      const tone = (x, s, k) => { const d = Math.abs(x), any = (l) => l[Math.floor(hash(k, Math.round(s)) * l.length)]; return d < 7 ? any(C.dirt) : x < -20 || x > 19 || (s < 42 && d > 11) ? any(C.grass) : any(C.yard); };
      for (let j = 0; j < rows; j++) for (let i = 0; i < xs.length - 1; i++) {
        const a = at(i, j), b = at(i + 1, j), c = at(i + 1, j + 1), d = at(i, j + 1), x = (xs[i] + xs[i + 1]) / 2, look = Math.abs(x) < 11 ? 'floor' : 'lit';
        tri(a, b, c, tone(x, a[2], i * 2), look); tri(a, c, d, tone(x, a[2], i * 2 + 1), look);
      }
      // 石灰の線。引いた手のゆれだけ、少し太さが変わる
      const lime = (x0, s0, x1, s1, w0 = 0.2, w1 = 0.2) => { const dx = x1 - x0, ds = s1 - s0, l = Math.hypot(dx, ds), nx = ds / l / 2, ns = -dx / l / 2, y = 0.026;
        quad([x0 - nx * w0, y, s0 - ns * w0], [x0 + nx * w0, y, s0 + ns * w0], [x1 + nx * w1, y, s1 + ns * w1], [x1 - nx * w1, y, s1 - ns * w1], C.lime, 'floor'); };
      for (const x of [-5.1, -1.7, 1.7, 5.1]) for (let s = 10; s < 182; s += 6) lime(x, s, x, s + 6, 0.17 + hash(x * 10, s) * 0.09, 0.17 + hash(x * 10, s + 6) * 0.09);
      lime(-5.1, 18, 5.1, 18, 0.32, 0.32); lime(-5.1, 170, 5.1, 170, 0.34, 0.34); lime(-5.1, 171.2, 5.1, 171.2, 0.34, 0.34);
      const SEG = { a: [0, 1, 1, 1], b: [1, 0.5, 1, 1], g: [0, 0.5, 1, 0.5], c: [1, 0, 1, 0.5], d: [0, 0, 1, 0], e: [0, 0, 0, 0.5], m: [0.5, 0, 0.5, 1] };
      ['m', 'abged', 'abgcd'].forEach((digit, i) => { for (const k of digit) { const [a, b, c, d] = SEG[k]; lime((i - 1) * 3.4 - 0.6 + a * 1.2, 12.4 + b * 4, (i - 1) * 3.4 - 0.6 + c * 1.2, 12.4 + d * 4, b === d ? 0.42 : 0.26, b === d ? 0.42 : 0.26); } });
      // トラックの曲線（両脇へ流れていく）
      for (const [cx, cs, R, a0, a1] of [[13.5, 104, 5.2, 0, 6.29], [-5.1 - 16, 170, 16, 0, 1.2], [5.1 + 16, 170, 16, PI - 1.2, PI], [13.5, 104, 0.5, 0, 6.29]]) for (let k = 0; k < 14; k++) { const a = a0 + (a1 - a0) * k / 14, b = a0 + (a1 - a0) * (k + 1) / 14; lime(cx + Math.cos(a) * R, cs + Math.sin(a) * R, cx + Math.cos(b) * R, cs + Math.sin(b) * R); }
    }

    // ---------- 桜 ----------
    const bloom = (x, y, s, w, h, tone, small) => {
      if (Math.abs(x) - w * 0.6 < 6.9) y = Math.max(y, 8.7); // 道の上は高く
      const k = small ? 2 : Math.floor(rnd() * 2), rot = [0, r(0, 6), 0];
      for (let i = 0; i < 4; i++) put(`bloom${k}${i}`, { x, y, s, w, h, d: w, color: tone[i], rot, look: i > 1 ? 'glow' : 'lit' });
    };
    const cherry = (x, s, k = 1, { reach = 0, small = false } = {}) => {
      const side = Math.sign(x), tone = pick(BLOSSOM), bark = pick(C.bark), lean = side * -0.5 * k, fork = [x + lean, 3.4 * k, s];
      bar([x, -0.2, s], fork, 1.05 * k, bark, 'trunk');
      const tips = [[-side * (2.4 + reach * 0.5), 7.6, r(-1, 1)], [side * 2.2, 6.6, r(-2, 0)], [0, 7.4, 2.4]];
      for (const [dx, y, ds] of tips) bar(fork, [x + dx * k, y * k, s + ds * k], 0.5 * k, bark, 'trunk');
      const puff = [[0, 6.8, 0, 6.4], [side * 2.7, 5.4, -0.8, 5], [-side * 2.6, 5.9, 1.4, 4.8], [0.5, 5.6, 3, 4.8], ...(small ? [] : [[-0.3, 5.7, -2.7, 4.6]])];
      for (const [dx, y, ds, w] of puff) bloom(x + dx * k, y * k, s + ds * k, w * k * r(0.92, 1.1), w * k * 0.66, tone, small);
      if (reach) for (const f of [0.55, 1]) bloom(x - side * (2.4 + reach * f), 8.7 + r(0, 0.9), s + r(-1.6, 1.6), r(4.4, 5.4), r(2.6, 3.2), pick(BLOSSOM)); // 道の上へのびる枝
      for (let i = 0; i < 3; i++) { const w = r(3, 5.5) * k, px = x + r(-1.6, 1.6); disc(side * Math.max(Math.abs(px), 6.4 + w / 2), 0.03 + i * 0.008, s + r(-2, 2), w, w * r(0.7, 1), pick(['#ffc9da', '#ffd9e5', '#f9b8cd']), 'floor'); }
    };
    for (let i = 0; i < 4; i++) for (const side of [-1, 1]) cherry(side * r(10.4, 11), 14.5 + i * 7.8 + (side > 0 ? 1.2 : 0), r(1.06, 1.18), { reach: 1.5 });
    for (let s = 54; s < 184; s += 11.5) cherry(r(17.6, 18.8), s, r(0.85, 1.02), { small: s > 90 });
    for (const s of [50, 88, 127, 143, 172]) cherry(-19.5 + r(-0.6, 0.6), s, r(0.74, 0.86), { small: s > 90 });
    for (const [x, s] of [[-14.6, 181], [15.2, 182], [-20.5, 178], [24, 180]]) cherry(x, s, 0.98, { small: true });
    for (let i = 0; i < 90; i++) { const s = r(4, 178), k = r(0.12, 0.22); disc(r(-6, 6), 0.03, s, k * 1.5, k, pick(['#ffd3e1', '#ffe6ee']), 'floor'); } // 走る所は、ちらほら

    // ---------- 校舎（左）。壁は x = LEFT、こちらへ窓 ----------
    const paneGeo = mergeGeometries(times(4, (i) => new THREE.PlaneGeometry(0.235, 0.94).translate((i - 1.5) * 0.25, 0.5, 0)));
    shape('pane', paneGeo);
    const slab = (w, h, x, y, z = 0, d = 1) => { const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z + d / 2); g.setIndex([...g.index.array].slice(0, 30)); return g; }; // 壁に付く面は抜く
    shape('sash', mergeGeometries([slab(1, 0.05, 0, 0.025), slab(1, 0.05, 0, 0.975), slab(1, 0.03, 0, 0.7, 0, 0.6), ...times(5, (i) => slab(i % 2 ? 0.018 : 0.026, 0.95, (i - 2) * 0.25, 0.5, 0, i % 2 ? 0.6 : 1))]));
    { // 開いた窓からふくらむカーテン。上の端が原点、外向きが +Z
      const p = [], P = (i, j) => [(i / 4 - 0.5) * (1 + j * 0.06), -j / 4, Math.sin(j / 4 * 2.5) * 0.9 + (i % 2) * 0.16];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) { const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1); p.push(...d, ...c, ...b, ...d, ...b, ...a, ...b, ...c, ...d, ...a, ...b, ...d); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); shape('curtain', g);
    }
    // facing: 'x' = 左の校舎（+X 向き）, 'z' = 突き当たり（手前向き）
    const onLeft = (kind, front, s, y, w, h, d, color) => put(kind, { x: front, y, s, w, h, d, color, rot: [0, PI / 2, 0] });
    const onWing = (kind, x, y, w, h, d, color, out = 0) => put(kind, { x, y, s: WING - out, w, h, d, color });
    const FH = 6, HIGH = FH * 3 + 1.4;
    {
      const from = -8, to = WING, mid = (from + to) / 2, len = to - from, D = 14;
      for (const [a, b] of [[from, 60], [60, 120], [120, to]]) {
        box(LEFT - D / 2, 0, (a + b) / 2, D, HIGH, b - a, C.wall);
        for (let f = 0; f <= 3; f++) box(LEFT + 0.35, f * FH - (f ? 0.35 : 0), (a + b) / 2, 0.9, f ? 0.5 : 0.9, b - a, f === 3 ? C.roof : f ? C.white : C.trim);
        box(LEFT + 0.1, HIGH - 0.3, (a + b) / 2, 0.8, 0.45, b - a, C.roof);
      }
      let i = 0;
      for (let s = from + 6; s < to - 3; s += 9, i++) {
        box(LEFT + 0.25, 0, s + 4.5, 0.7, HIGH - 0.4, 0.8, C.wallShade);
        if (s > TOWER - 7 && s < TOWER + 6) continue; // 時計の塔
        for (let f = 0; f < 3; f++) {
          onLeft('pane', LEFT + 0.06, s, f * FH + 1.5, 7.4, 3.5, 1, C.glass[(i * 2 + f) % 3]); onLeft('sash', LEFT, s, f * FH + 1.5, 7.6, 3.6, 0.35, C.sash);
          const t = hash(i, f + 3);
          if (t < 0.42) { const at = s + (t < 0.2 ? -1.9 : 1.9); onLeft('box', LEFT + 0.1, at, f * FH + 1.7, 1.6, 3.1, 0.1, '#35566b'); onLeft('curtain', LEFT + 0.15, at, f * FH + 4.9, 1.7, 3, 1.5, t < 0.1 ? '#ffe9a8' : '#fffaf0'); } // 開いた窓と、ふくらむカーテン
        }
      }
      // 時計の塔：手前と、道のほうを向いた2つの時計
      const tx = LEFT + 1.5, ts = TOWER, tw = 10.5, th = 21.4;
      box(tx - 2, 0, ts, 10, th, tw, '#fff8ea'); box(tx - 2, th, ts, 11, 0.9, tw + 1, C.roof); put('prism', { x: tx - 2, y: th + 0.9, s: ts, w: 11, h: 4, d: tw + 1, color: '#3f8a78' });
      for (let f = 0; f < 2; f++) { for (const k of [0, 1]) put(k ? 'sash' : 'pane', { x: tx - 1, y: f * FH + 1.5, s: ts - tw / 2 - (k ? 0 : 0.06), w: 5, h: 3.6, d: k ? 0.3 : 1, color: k ? C.sash : C.glass[f + 1] }); onLeft('pane', tx + 3.06, ts, f * FH + 1.5, 5, 3.6, 1, C.glass[f]); onLeft('sash', tx + 3, ts, f * FH + 1.5, 5.2, 3.7, 0.3, C.sash); }
      const clock = (at, turn) => { // at(横, 高さ, 手前へ) → 置く場所
        const dial = (w, out, color) => { const [x, y, s] = at(0, 0, out); put('drum', { x, y, s, w, h: 0.2, d: w, color, rot: turn ? [0, 0, -PI / 2] : [PI / 2, 0, 0] }); };
        dial(6.4, 0, C.roof); dial(5.6, 0.15, '#ffffff');
        const tick = (a, r0, r1, w, color, out) => bar(at(Math.sin(a) * r0, Math.cos(a) * r0, out), at(Math.sin(a) * r1, Math.cos(a) * r1, out), w, color, 'box');
        for (let k = 0; k < 12; k++) tick(k * PI / 6, 2.05, 2.5, k % 3 ? 0.16 : 0.32, '#33485a', 0.36);
        tick(-1.05, -0.2, 1.35, 0.34, '#33485a', 0.42); tick(0.95, -0.3, 2, 0.24, '#33485a', 0.5); dial(0.6, 0.45, C.red);
      };
      clock((a, b, out) => [tx - 2 + a, 17.4 + b, ts - tw / 2 - out], false);
      clock((a, b, out) => [tx + 3 + out, 17.4 + b, ts + a], true);
      // 屋上：手すりと水のタンク
      for (let s = from + 2; s < to; s += 6) bar([LEFT - 0.6, HIGH, s], [LEFT - 0.6, HIGH + 1.6, s], 0.14, '#7fb7ab');
      for (const [a, b] of [[from, TOWER - 6], [TOWER + 6, to]]) for (const y of [0.8, 1.6]) box(LEFT - 0.6, HIGH + y, (a + b) / 2, 0.12, 0.12, b - a, '#7fb7ab');
      put('drum', { x: LEFT - 6, y: HIGH, s: 146, w: 5, h: 4, d: 5, color: '#f3f7f8' }); put('drum', { x: LEFT - 6, y: HIGH, s: 30, w: 5, h: 4, d: 5, color: '#f3f7f8' });
      // きわの植えこみ
      for (let s = 44; s < 184; s += 4.2) put('pebble', { x: LEFT + 2.4, y: -0.2, s, w: 3, h: r(1.5, 2), d: 4, color: pick(C.leaf), rot: [0, r(0, 6), 0] });
    }

    // ---------- 突き当たりの校舎：まん中の大きな窓が開いている ----------
    {
      const L = LEFT, R = 40, open = 6.9, top = 8.2, sill = 0.75, D = 13, back = WING + D / 2, wide = (a, b, y, h, color = C.wall) => box((a + b) / 2, y, back, b - a, h, D, color);
      wide(L, -open, 0, HIGH); wide(open, R, 0, HIGH); wide(-open, open, top, HIGH - top); wide(-open, open, 0, sill, C.trim);
      for (let f = 1; f <= 3; f++) for (const [a, b] of f === 1 ? [[L, -open - 3], [open + 3, R]] : [[L, R]]) onWing('box', (a + b) / 2, f * FH - 0.35, b - a, 0.5, 1.4, f === 3 ? C.roof : C.white);
      onWing('box', (L + R) / 2, HIGH - 0.3, R - L, 0.5, 1.8, C.roof);
      for (let i = 0; i < 8; i++) for (let f = 0; f < 3; f++) {
        const x = -20.4 + i * 8.2; if (f < 2 && Math.abs(x) < 11) continue;
        onWing('pane', x, f * FH + 1.5, 6.8, 3.5, 1, C.glass[(i + f) % 3], 0.06); onWing('sash', x, f * FH + 1.5, 7, 3.6, 0.35, C.sash);
        if (hash(i, f + 50) < 0.6) { const at = x + (hash(i, f) < 0.5 ? -1.75 : 1.75); onWing('box', at, f * FH + 1.7, 1.5, 3.1, 0.24, '#35566b'); onWing('curtain', at, f * FH + 4.9, 1.7, 3, 1.5, '#fffaf0', 0.15); }
      }
      // 窓わくと、両脇へ寄せた大きなガラス戸
      for (const side of [-1, 1]) { onWing('box', side * open, 0, 0.5, top, 1, C.sash); for (const k of [0, 1]) { onWing('box', side * (open + 1.7 + k * 0.5), sill + 0.2, 2.9, top - 1.2, 0.1, C.glass[k], 0.35 + k * 0.2); for (const e of [-1.45, 1.45]) onWing('box', side * (open + 1.7 + k * 0.5) + e, sill, 0.2, top - 0.9, 0.2, C.sash, 0.4 + k * 0.2); } }
      onWing('box', 0, top, open * 2 + 0.6, 0.5, 1.2, C.sash); onWing('box', 0, sill, open * 2 + 0.6, 0.24, 1.6, C.sash);
      // 中の廊下
      const inner = WING + D - 0.1; // 窓の奥。壁の箱の中は見えないので、手前に面を置く
      box(0, sill, WING + 6, open * 2, 0.06, 12, '#c98f55');
      box(0, sill, inner, open * 2, top, 0.3, '#fff0d2', undefined, 'glow');
      for (const x of [-3.7, 3.7]) { box(x, sill, inner - 0.3, 4.4, 5.2, 0.3, '#b9793f'); box(x, sill + 2.4, inner - 0.5, 1.5, 1.9, 0.2, '#e8f7ff', undefined, 'glow'); }
      box(0, sill + 2.2, inner - 0.3, 2, 2.2, 0.2, C.leaf[1]);
      put('drum', { x: 0, y: HIGH - 2.6, s: WING - 0.4, w: 3.8, h: 0.4, d: 3.8, color: '#ffffff', rot: [PI / 2, 0, 0] }); // 桜の校章
      for (let k = 0; k < 5; k++) { const a = k * PI * 0.4; bar([Math.sin(a) * 0.25, HIGH - 2.6 + Math.cos(a) * 0.25, WING - 0.95], [Math.sin(a) * 1.5, HIGH - 2.6 + Math.cos(a) * 1.5, WING - 0.95], 0.95, C.pink, 'tulip'); }
      for (let x = -22; x < 38; x += 2.6) if (Math.abs(x) > 8) put('pebble', { x, y: -0.2, s: WING - 1.6, w: 3.2, h: 1.7, d: 2.4, color: pick(C.leaf) });
    }

    // ---------- 昇降口 ----------
    {
      const a = 440, mid = (a + 478) / 2, len = 478 - a;
      box(0, 0.001, mid, 13.4, 0.01, len, '#c9bfae', undefined, 'floor'); box(0, 9.4, mid, 20, 0.3, len, '#f3ead8');
      for (const side of [-1, 1]) {
        box(side * 9, 0, mid, 0.5, 9.4, len, '#fff2da');
        for (let s = a + 3; s < 474; s += 6) { // げた箱と、とりどりの上ばき
          box(side * 8.1, 0, s, 1.4, 4.4, 5, '#c98f55');
          for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { box(side * 7.38, 0.5 + j * 1.3, s - 1.8 + i * 1.2, 0.08, 1, 1, '#7d5230'); box(side * 7.3, 0.5 + j * 1.3, s - 1.8 + i * 1.2, 0.3, 0.35, 0.6, pick([C.white, C.pink, C.blue, C.yellow])); }
        }
        box(side * 7.2, 0, 478, 0.4, 9.4, 0.5, C.sash); box(side * 8.6, 0.2, 478.4, 2.4, 8, 0.12, C.glass[1]); // 開いたガラス戸
        // 張り出した屋根の柱
        for (const s of [PORCH - 1, -6]) { box(side * 7.7, 0, s, 0.9, 9.2, 0.9, C.white); box(side * 7.7, 0, s, 1.1, 1.1, 1.1, C.roof); }
        box(side * 12, 0, -1.6, 7, 9, 1, C.wall); box(side * 24, 0, -1.6, 20, HIGH, 1, C.wall);
        // かさ立てと、忘れもののかさ
        box(side * 9.6, 0, 3, 1.6, 0.9, 2.6, C.steel); for (let i = 0; i < 4; i++) { const x = side * 9.6 + r(-0.4, 0.4), at = 2 + i * 0.65, dx = r(-0.3, 0.3); bar([x + dx, 2.2, at], [x, 0.3, at], 0.62, [C.yellow, C.blue, C.pink, C.green][i], 'cone'); bar([x + dx, 2.1, at], [x + dx * 1.3, 2.9, at], 0.09, '#7d5230'); box(x + dx * 1.3, 2.85, at - 0.14, 0.1, 0.1, 0.38, '#7d5230'); }
      }
      box(0, 9.2, PORCH / 2 - 1, 19, 0.7, PORCH + 3, '#fffaf0'); box(0, 9, PORCH + 0.6, 19.4, 1.1, 0.4, C.roof);
      box(0, 0.004, 2.4, 12.6, 0.012, 9, '#d9d3c6', undefined, 'floor'); // たたき
      for (let s = -1; s < 7; s += 1.6) box(0, 0.016, s, 12.6, 0.006, 0.08, '#c3bcad', undefined, 'floor');
    }

    // ---------- 花だん・あさがお ----------
    for (const side of [-1, 1]) {
      for (let k = 0; k < 5; k++) {
        const s = 11.5 + k * 6.4, hue = [C.red, C.yellow, C.pink, '#ffffff', '#b07be6'][(k + (side > 0 ? 2 : 0)) % 5];
        box(side * 8.1, 0, s, 1.9, 0.55, 5.4, '#c9704c'); box(side * 8.1, 0.5, s, 1.5, 0.12, 5, C.soil);
        for (let i = 0; i < 9; i++) { const x = side * (7.7 + (i % 2) * 0.8), at = s - 2.2 + i * 0.55, h = r(0.75, 1.05); box(x, 0.55, at, 0.09, h, 0.09, C.leaf[0]); put('tulip', { x, y: 0.5 + h, s: at, w: 0.46, h: 0.5, d: 0.46, color: hue, rot: [0, r(0, 6), 0] }); box(x, 0.6, at, 0.5, 0.35, 0.12, C.leaf[1], [0, r(0, 3), 0.4]); }
      }
    }
    for (let i = 0; i < 9; i++) { // あさがおの鉢。1人1つ、支柱つき
      const x = i < 5 ? -13.4 - (i % 2) * 1.8 : 13.4 + (i % 2) * 1.8, s = 10.5 + (i % 5) * 4.3, hue = pick(['#3f6fe6', '#8b55dd', '#e8559a']);
      put('pot', { x, y: 0, s, w: 1.5, h: 1.1, d: 1.5, color: '#2f9fe8' }); put('drum', { x, y: 1.05, s, w: 1.25, h: 0.1, d: 1.25, color: C.soil });
      for (let k = 0; k < 3; k++) { const a = k * 2.1; bar([x + Math.cos(a) * 0.55, 1, s + Math.sin(a) * 0.55], [x + Math.cos(a) * 0.35, 3.9, s + Math.sin(a) * 0.35], 0.09, C.green); }
      put('bush', { x, y: 1.1, s, w: 1.3, h: 2.5, d: 1.3, color: pick(C.leaf) });
      for (let k = 0; k < 5; k++) { const a = r(-2.8, -0.3), y = 1.5 + k * 0.42; put('tulip', { x: x + Math.cos(a) * 0.62, y, s: s + Math.sin(a) * 0.62, w: 0.72, h: 0.3, d: 0.72, color: hue, rot: [PI / 2 - 0.3, 0, 0] }); }
    }

    // ---------- 遊具 ----------
    const RAINBOW = [C.blue, C.green, C.yellow, C.pink, C.blue];
    { // ジャングルジム
      const n = 4, u = 1.75, x0 = 9, s0 = 50, p = (i, j, k) => [x0 + i * u, j * u, s0 + k * u];
      for (let i = 0; i <= n - 1; i++) for (let k = 0; k <= n - 1; k++) { const inner = i > 0 && i < 3 && k > 0 && k < 3; for (let j = 0; j < (inner ? 4 : 3); j++) bar(p(i, j, k), p(i, j + 1, k), 0.17, RAINBOW[j]); }
      for (let j = 1; j <= 3; j++) for (let i = 0; i < n; i++) { bar(p(0, j, i), p(3, j, i), 0.17, RAINBOW[j]); bar(p(i, j, 0), p(i, j, 3), 0.17, RAINBOW[j]); }
      bar(p(1, 4, 1), p(2, 4, 1), 0.17, C.red); bar(p(1, 4, 2), p(2, 4, 2), 0.17, C.red); bar(p(1, 4, 1), p(1, 4, 2), 0.17, C.red); bar(p(2, 4, 1), p(2, 4, 2), 0.17, C.red);
    }
    { // ぞうのすべり台：鼻がすべり台。こちらを向く
      const x = -12.2, s = 62, B = '#7cc4ee', B2 = '#5fb0e2';
      put('dome', { x, y: 1.4, s: s + 1.6, w: 5.6, h: 5, d: 6, color: B }); for (const [dx, ds] of [[-1.6, 0], [1.6, 0], [-1.6, 3.6], [1.6, 3.6]]) put('drum', { x: x + dx, y: 0, s: s + ds, w: 1.6, h: 2.8, d: 1.6, color: B2 });
      put('dome', { x, y: 3.7, s: s - 1.6, w: 4, h: 3.9, d: 3.6, color: '#8bcff5' });
      for (const k of [-1, 1]) {
        put('dome', { x: x + k * 2.7, y: 3.7, s: s - 1, w: 3.2, h: 3.7, d: 0.7, color: B2, rot: [0, k * -0.3, k * -0.12] }); put('dome', { x: x + k * 2.75, y: 4.2, s: s - 1.35, w: 2.1, h: 2.6, d: 0.4, color: '#ffb3cb', rot: [0, k * -0.3, k * -0.12] });
        put('dome', { x: x + k * 1.02, y: 5.6, s: s - 3.1, w: 1.05, h: 1.15, d: 0.5, color: C.white }); put('dome', { x: x + k * 0.92, y: 5.75, s: s - 3.36, w: 0.52, h: 0.66, d: 0.3, color: '#26303c' });
        bar([x + k * 0.85, 4.9, s - 3], [x + k * 0.85, 0.75, s - 9.4], 0.34, C.yellow, 'box');
      }
      { const a = [x, 4.55, s - 3], b = [x, 0.4, s - 9.4], l = Math.hypot(a[1] - b[1], a[2] - b[2]); put('box', { x, y: (a[1] + b[1]) / 2, s: (a[2] + b[2]) / 2, w: 1.6, h: 0.24, d: l, color: '#dff1fb', rot: [Math.atan2(a[1] - b[1], a[2] - b[2]), 0, 0] }); }
      disc(x, 0.03, s - 10.4, 5, 4, '#e9d3a4'); for (let i = 0; i < 5; i++) box(x, 0.7 + i * 0.9, s + 6.6 - i * 0.6, 1.8, 0.2, 0.6, C.steel);
    }
    { // ブランコのわく（ゆれる所は live）
      const [x0, x1, s, h] = SWING;
      for (const x of [x0, x1]) for (const k of [-1, 1]) bar([x, 0, s + k * 2.1], [x, h, s], 0.26, C.green);
      bar([x0 - 0.3, h, s], [x1 + 0.3, h, s], 0.28, C.yellow);
      for (const y of [0.9]) { bar([x0, y, s - 4], [x1, y, s - 4], 0.16, C.blue); for (const x of [x0, x1]) bar([x, 0, s - 4], [x, y, s - 4], 0.16, C.blue); }
    }
    [[2.1, C.blue], [2.8, C.yellow], [3.5, C.pink]].forEach(([h, color], i) => { const s = 70 + i * 3.4; bar([9.4, 0, s], [9.4, h + 0.2, s], 0.24, color); bar([13, 0, s], [13, h + 0.2, s], 0.24, color); bar([9.4, h, s], [13, h, s], 0.15, C.steel); }); // 鉄棒
    for (let i = 0; i < 9; i++) { const s = 86 + i * 1.75; put('tire', { x: 8.7, y: 0, s, w: 2.1, h: 2.1, d: 1.7, color: [C.red, C.white, C.blue, C.yellow, C.green][i % 5], rot: [0, 0.12, 0] }); put('tire', { x: -7.9, y: 0, s: s - 42 + (i > 3 ? 40 : 0), w: 1.7, h: 1.7, d: 1.5, color: [C.yellow, C.blue, C.pink][i % 3] }); }
    for (const [x, s, color] of [[-10.4, 98, C.red], [11.6, 104, C.white]]) { // 玉入れ
      bar([x, 0, s], [x, 6.6, s], 0.24, '#e9c48c'); put('drum', { x, y: 0, s, w: 1.7, h: 0.3, d: 1.7, color: '#8a97a0' });
      for (let k = 0; k < 9; k++) { const a = k * PI * 2 / 9, b = a + PI * 2 / 9, P = (t, R, y) => [x + Math.cos(t) * R, y, s + Math.sin(t) * R]; bar(P(a, 1.25, 8.2), P(b, 1.25, 8.2), 0.2, color === C.red ? C.red : '#ffffff'); bar(P(a, 0.6, 6.5), P(a, 1.25, 8.2), 0.07, '#f7fbff'); }
      for (let k = 0; k < 9; k++) put('pebble', { x: x + r(-0.5, 0.5), y: 6.5 + (k > 4 ? 0.75 : 0) + r(0, 0.3), s: s + r(-0.5, 0.5), w: 0.72, h: 0.72, d: 0.72, color });
      for (let k = 0; k < 13; k++) { const px = x + r(-2.5, 2.5); if (Math.abs(px) > 7.2) put('pebble', { x: px, y: 0, s: s + r(-4, 3), w: 0.62, h: 0.62, d: 0.62, color }); }
    }

    // ---------- 運動会の門と、万国旗の柱 ----------
    for (const side of [-1, 1]) {
      box(side * 7.7, 0, GATE, 1, 9.4, 1, side < 0 ? C.red : '#ffffff'); for (let i = 0; i < 4; i++) box(side * 7.7, 1 + i * 2.2, GATE, 1.06, 1.1, 1.06, side < 0 ? '#ffffff' : C.red);
      for (let i = 0; i < 9; i++) put('bush', { x: side * 7.7 + r(-0.3, 0.3), y: 8.6 + r(0, 2.2), s: GATE - 0.6, w: 1.1, h: 1.1, d: 0.8, color: [C.pink, C.white, C.yellow][i % 3], rot: [0, 0, r(0, 6)] }); // 紙の花
    }
    box(0, 8.7, GATE, 15, 2.2, 0.4, '#ffffff'); for (const y of [8.55, 10.85]) box(0, y, GATE, 16, 0.26, 0.6, C.red);
    for (const { s, x } of POLES) { bar([x, 0, s], [x, 12, s], 0.24, C.steel); put('pebble', { x, y: 11.9, s, w: 0.6, h: 0.6, d: 0.6, color: C.yellow }); }

    // ---------- 110〜172 ----------
    { // プール（右）
      const a = 116, b = 143, x0 = 8.6, x1 = 16, mid = (a + b) / 2, len = b - a, w = x1 - x0, cx = (x0 + x1) / 2;
      for (const [x, s, W, d] of [[x0 + 0.4, mid, 0.8, len], [x1 - 0.4, mid, 0.8, len], [cx, a + 0.6, w, 1.2], [cx, b - 0.6, w, 1.2]]) { box(x, 0, s, W, 1.15, d, '#eef4f5'); box(x, 1.15, s, W + 0.1, 0.12, d + 0.1, '#ffffff'); }
      for (let i = 0; i < 9; i++) box(cx, 0.8, a + 1.2 + (i + 0.5) * (len - 2.4) / 9, w - 1.6, 0.1, (len - 2.4) / 9, ['#29b4ea', '#35bff0', '#22a8e0'][i % 3], undefined, 'glow');
      for (let i = 0; i < 26; i++) box(r(x0 + 1.4, x1 - 1.4), 0.92, r(a + 2, b - 2), r(0.5, 1.3), 0.02, 0.12, '#d8f6ff', undefined, 'glow');
      for (const k of [1, 2]) for (let s = a + 1.6; s < b - 1.4; s += 1.1) put('pebble', { x: x0 + k * w / 3, y: 0.78, s, w: 0.34, h: 0.34, d: 0.7, color: Math.floor(s / 2.2) % 2 ? C.red : C.white });
      for (let i = 0; i < 3; i++) { box(x0 + 1.7 + i * 2, 1.2, a + 0.5, 1.1, 0.8, 0.9, C.white); box(x0 + 1.7 + i * 2, 1.5, a, 0.6, 0.4, 0.1, C.blue); }
      for (let s = a; s <= b; s += 4.5) bar([x1 + 0.3, 0, s], [x1 + 0.3, 3, s], 0.14, C.steel);
      for (const y of [1.6, 2.3, 3]) box(x1 + 0.3, y, mid, 0.08, 0.08, len, C.steel);
      put('tire', { x: 10.6, y: 0.85, s: 124, w: 1.8, h: 1.8, d: 1.8, color: C.pink, rot: [PI / 2, 0, 0.4] }); put('tire', { x: 10.6, y: 0.85, s: 124, w: 1.8, h: 1.8, d: 1.8, color: C.white, rot: [PI / 2, 0, 0.4 + PI] }); // 浮き輪
    }
    { // とび箱とマット（右）
      const x = 9.9, s = 154, tier = (y, h, w0, w1, d, color) => { const a = w0 / 2, b = w1 / 2, D = d / 2, P = (X, Y, S) => [x + X, Y, s + S]; quad(P(-a, y, -D), P(a, y, -D), P(b, y + h, -D), P(-b, y + h, -D), color); quad(P(-a, y, D), P(-a, y, -D), P(-b, y + h, -D), P(-b, y + h, D), color); quad(P(a, y, -D), P(a, y, D), P(b, y + h, D), P(b, y + h, -D), color); quad(P(-b, y + h, -D), P(b, y + h, -D), P(b, y + h, D), P(-b, y + h, D), color); };
      for (let i = 0; i < 5; i++) { const w = (y) => 3.4 - y * 0.32; tier(i * 0.72, 0.66, w(i * 0.72), w(i * 0.72 + 0.66), 3, i % 2 ? '#e0a869' : '#eab97c'); box(x, i * 0.72 + 0.2, s - 1.55, 0.8, 0.24, 0.1, '#7d5230'); }
      put('drum', { x, y: 3.6, s, w: 1.9, h: 0.6, d: 3.1, color: C.white }); box(x, 0, s - 5, 2.6, 0.25, 1.9, C.blue, [0.14, 0, 0]); box(x, 0, s + 5, 4, 0.4, 5.5, '#4f9fe8');
    }
    { // 朝礼台とマイク（左）
      const x = -9.6, s = 126;
      box(x, 1.9, s, 4.4, 0.35, 3.4, C.steel); for (const [dx, ds] of [[-2, -1.5], [2, -1.5], [-2, 1.5], [2, 1.5]]) box(x + dx, 0, s + ds, 0.26, 1.9, 0.26, C.blue);
      bar([x - 2, 0.2, s - 1.5], [x + 2, 1.8, s - 1.5], 0.14, C.blue); bar([x + 2, 0.2, s - 1.5], [x - 2, 1.8, s - 1.5], 0.14, C.blue);
      for (let i = 0; i < 3; i++) box(x, 0.4 + i * 0.5, s + 3.2 - i * 0.5, 2, 0.16, 0.6, C.steel);
      bar([x, 2.2, s], [x, 4.5, s], 0.12, '#46525c'); put('pebble', { x, y: 4.4, s: s - 0.1, w: 0.5, h: 0.6, d: 0.5, color: '#2b333b' });
    }
    { // 百葉箱（左）
      const x = -10.2, s = 142; disc(x, 0.035, s, 7, 7, C.grass[1]);
      for (const [a, b] of [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9]]) box(x + a, 0, s + b, 0.22, 2.2, 0.22, C.white);
      box(x, 2, s, 2.3, 2.2, 2.3, '#dfe7e8'); for (let i = 0; i < 6; i++) box(x, 2.15 + i * 0.34, s, 2.5, 0.2, 2.5, C.white); put('prism', { x, y: 4.2, s, w: 3.2, h: 1, d: 3, color: C.white });
    }
    { // うさぎ小屋（左）。うさぎは live
      const [x, s] = HUTCH, w = 6.4, d = 5; disc(x, 0.035, s, 10, 9, C.grass[0]);
      box(x, 0, s, w, 0.4, d, '#c98f55'); box(x, 0.4, s + d / 2, w, 3.4, 0.2, '#f2d9a8'); for (const a of [-1, 1]) for (const b of [-1, 1]) box(x + a * w / 2, 0, s + b * d / 2, 0.36, 3.9, 0.36, '#a8683a');
      box(x, 3.7, s - d / 2, w, 0.36, 0.36, '#a8683a'); put('prism', { x, y: 3.9, s, w: w + 1.6, h: 2.1, d: d + 1.4, color: C.red }); put('prism', { x, y: 3.95, s: s - 0.2, w: w - 0.2, h: 1.65, d: d + 1.3, color: '#fff2d6' });
      for (let k = 1; k < 6; k++) bar([x - w / 2 + k * w / 6, 0.4, s - d / 2], [x - w / 2 + k * w / 6, 3.7, s - d / 2], 0.05, '#b9c6cc'); for (const y of [1.5, 2.6]) bar([x - w / 2, y, s - d / 2], [x + w / 2, y, s - d / 2], 0.05, '#b9c6cc');
      for (let k = 1; k < 5; k++) bar([x + w / 2, 0.4, s - d / 2 + k], [x + w / 2, 3.7, s - d / 2 + k], 0.05, '#b9c6cc');
      box(x + 0.2, 0.4, s - 1.4, 1.2, 0.35, 0.7, C.green);
    }

    // ---------- フェンスと町並み（右） ----------
    for (let s = 2; s < 186; s += 6) { bar([FENCE, 0, s], [FENCE, 4, s], 0.16, '#5fae8a'); bar([FENCE, 0.3, s], [FENCE, 4, s + 6], 0.05, '#8fcab0'); bar([FENCE, 4, s], [FENCE, 0.3, s + 6], 0.05, '#8fcab0'); }
    for (let s = 32; s < 190; s += 60) for (const y of [0.3, 2.1, 4]) box(FENCE, y, s, 0.12, 0.12, 60, '#5fae8a');
    const ROOFS = ['#e2725b', '#4f86b8', '#6b7f94', '#3f9a86', '#b5654f', '#7a6fb0'], WALLS = ['#fff4e0', '#fde3c8', '#f7f7f2', '#dff0f2', '#ffe9ee'];
    const house = (x, s, w, h, d) => {
      const wall = pick(WALLS), roof = pick(ROOFS), side = rnd() < 0.5;
      box(x, 0, s, w, h, d, wall); put('prism', side ? { x, y: h, s, w: w + 1.4, h: 3, d: d + 1.4, color: roof } : { x, y: h, s, w: d + 1.4, h: 3, d: w + 1.4, color: roof, rot: [0, PI / 2, 0] });
      for (let y = 1.6; y < h - 2; y += 3.9) for (const k of [-0.25, 0.25]) { box(x + k * w, y, s - d / 2, 2, 2, 0.16, C.glass[0]); box(x - w / 2, y, s + k * d, 0.16, 2, 2, C.glass[1]); }
    };
    for (let s = 6; s < 300; s += r(11, 14)) { house(r(31, 34), s, r(8, 10), pick([4.6, 8, 8]), r(8, 10)); house(r(46, 52), s + r(-2, 4), r(10, 13), pick([8, 8, 12]), r(9, 11)); if (rnd() < 0.55) house(r(64, 74), s, 13, pick([12, 16]), 12); }
    for (let s = 20; s < 300; s += 32) { const x = 26; bar([x, 0, s], [x, 13, s], 0.4, '#a7a39a'); box(x, 11.6, s, 3, 0.22, 0.22, '#8d8a83'); put('drum', { x: x + 0.6, y: 9.8, s, w: 0.9, h: 1.4, d: 0.9, color: '#b8c1c4' }); if (s < 250) for (const k of [-1.3, 1.3]) for (let i = 0; i < 4; i++) { const y = (t) => 11.8 - 5.2 * t * (1 - t); bar([x + k, y(i / 4), s + i * 8], [x + k, y((i + 1) / 4), s + i * 8 + 8], 0.06, '#5c6672'); } }
    for (let i = 0; i < 26; i++) put('bush', { x: r(24, 62), y: -0.4, s: r(10, 300), w: r(3, 5), h: r(3, 5), d: 4, color: pick([...C.leaf, '#ffc6d9']) });

    let i = 0;
    for (const [key, points] of heaps) {
      const [n, color, look] = key.split('|'), g = new THREE.BufferGeometry(), name = `heap${i++}`;
      g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.computeVertexNormals();
      shape(name, g); put(name, { x: 0, y: 0, s: n * 60 + 30, w: 1, h: 1, d: 1, color, look });
    }
  },

  // 花びら・万国旗・ブランコ・うさぎ・カーテン・字の入った幕
  live({ root, rnd, calm }) {
    const yard = new THREE.Group(), o = new THREE.Object3D(), c = new THREE.Color(); root.add(yard);
    const paint = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
    const place = (m, x, y, s) => { m.position.set(x, y, -s); m.frustumCulled = false; yard.add(m); return m; };
    const flock = (geo, mat, n, parent = yard) => { const m = new THREE.InstancedMesh(geo, mat, n); m.frustumCulled = false; parent.add(m); return m; };
    // 花びら
    const N = calm ? 36 : 170, DEEP = 60, leaf = new THREE.BufferGeometry();
    leaf.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.13, 0.09, 0.03, 0, 0, 0, 0.12, 0, 0, -0.13, 0, 0, 0.12, -0.09, 0.03, 0], 3)); leaf.computeVertexNormals();
    const petals = flock(leaf, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), N, root);
    const list = times(N, (i) => { petals.setColorAt(i, c.set(['#ffd6e3', '#fff0f5', '#ffb9cf'][i % 3])); return { x: (rnd() - 0.5) * 30, y: rnd() * 11, z: rnd() * DEEP, a: rnd() * 6.3, fall: 0.8 + rnd() * 0.8, spin: 1 + rnd() * 2.5 }; });
    // 万国旗：縞・丸・十字のとりどりの旗
    const W = 1.5, H = 1.05, rect = (b, col, x0, y0, x1, y1, z = 0) => b.quad(c.set(col).clone(), [x0 * W, -y0 * H, z], [x1 * W, -y0 * H, z], [x1 * W, -y1 * H, z], [x0 * W, -y1 * H, z]);
    const design = (f) => { const b = builder(); f(b); const g = b.done(); g.computeVertexNormals(); return g; };
    const { red, blue, yellow, green, pink, white } = C;
    const designs = [
      ...[[blue, white, red], [green, yellow, pink]].map((l) => design((b) => l.forEach((q, i) => rect(b, q, i / 3 - 0.5, 0, (i + 1) / 3 - 0.5, 1)))),
      ...[[yellow, red, yellow], [white, green, blue]].map((l) => design((b) => l.forEach((q, i) => rect(b, q, -0.5, i / 3, 0.5, (i + 1) / 3)))),
      ...[[white, pink], [blue, yellow]].map(([p, q]) => design((b) => { rect(b, p, -0.5, 0, 0.5, 1); for (const z of [-0.02, 0.02]) b.add(new THREE.CircleGeometry(0.33, 8).deleteAttribute('normal').deleteAttribute('uv'), q, [0, -H / 2, z]); })),
      design((b) => { rect(b, red, -0.5, 0, 0.5, 1); for (const z of [-0.02, 0.02]) { rect(b, white, -0.25, 0, -0.08, 1, z); rect(b, white, -0.5, 0.4, 0.5, 0.62, z); } }),
    ];
    const flags = [];
    const cord = []; // ひも
    for (let k = 0; k + 1 < POLES.length; k++) {
      const a = POLES[k], b = POLES[k + 1], n = 10, at = (u) => { const w = u * 2 - 1; return [a.x + (b.x - a.x) * u, 9.85 + 2 * w * w, a.s + (b.s - a.s) * u]; };
      if (a.x === b.x) continue;
      for (let i = 0; i < 12; i++) { const p = at(i / 12), q = at((i + 1) / 12); cord.push(p[0], p[1], -p[2], q[0], q[1], -q[2]); }
      for (let i = 0; i < n; i++) flags.push({ p: at((i + 0.5) / n), a: rnd() * 6, kind: (i * 3 + k * 2) % designs.length });
    }
    const line = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(cord, 3)), new THREE.LineBasicMaterial({ color: '#ffffff' })); line.frustumCulled = false; yard.add(line);
    const rows = designs.map((g, k) => { const mine = flags.filter((f) => f.kind === k); return { mine, mesh: flock(g, paint, mine.length) }; });
    // ブランコ
    const [x0, x1, ss, sh] = SWING, seat = builder();
    for (const x of [-0.55, 0.55]) seat.add(new THREE.BoxGeometry(0.07, sh - 1.1, 0.07).deleteAttribute('uv'), '#c9d3da', [x, -(sh - 1.1) / 2, 0]); seat.add(new THREE.BoxGeometry(1.4, 0.16, 0.6).deleteAttribute('uv'), red, [0, -(sh - 1.1), 0]);
    const seatGeo = seat.done(), seats = times(3, (i) => place(new THREE.Mesh(seatGeo, paint), x0 + (x1 - x0) * (i + 0.5) / 3, sh, ss));
    // うさぎ
    const rabbit = (fur) => { const b = builder(), ball = new THREE.IcosahedronGeometry(0.5, 1).deleteAttribute('uv'), part = (col, at, size, rot) => b.add(ball, col, at, rot, size);
      part(fur, [0, 0.62, -0.3], [1.3, 1.2, 1.6]); part(fur, [0, 1.35, 0.4], [1.05, 0.95, 0.95]); for (const k of [-1, 1]) { part(fur, [k * 0.26, 2.15, 0.25], [0.32, 1.25, 0.24], [0, 0, k * -0.16]); part(pink, [k * 0.26, 2.15, 0.35], [0.17, 0.9, 0.12], [0, 0, k * -0.16]); part('#2c2a33', [k * 0.27, 1.45, 0.83], [0.17, 0.22, 0.1]); part(fur, [k * 0.35, 0.18, 0.45], [0.36, 0.32, 0.6]); } part(pink, [0, 1.25, 0.9], [0.18, 0.13, 0.12]); return b.done(); };
    const furs = [rabbit('#ffffff'), rabbit('#c99a72')], rabbits = [[-1.7, 0], [0.2, 1], [1.9, 0]].map(([dx, k], i) => ({ m: place(new THREE.Mesh(furs[k], paint), HUTCH[0] + dx, 0.4, HUTCH[1] - 1 + (i % 2) * 1.2), i }));
    // 突き当たりの窓のカーテン
    const cloth = new THREE.PlaneGeometry(3, 7, 6, 1).translate(0, -3.5, 0), cp = cloth.attributes.position; for (let i = 0; i < cp.count; i++) cp.setZ(i, (i % 2) * 0.5); const curtainGeo = facet(cloth);
    const curtains = [-1, 1].map((side) => place(new THREE.Mesh(curtainGeo, new THREE.MeshLambertMaterial({ color: '#fffdf6', side: THREE.DoubleSide })), side * 5.4, 8.1, WING - 0.9));
    // 字：1枚の canvas を上下に分けて使う
    const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 384; const g = cv.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
    const write = (text, y, h, back, size, ink, span) => { g.fillStyle = back; g.fillRect(0, y, 1024, h); g.font = `900 ${size}px "Hiragino Maru Gothic ProN","Hiragino Sans",sans-serif`; [...text].forEach((ch, i, all) => { g.fillStyle = ink[i % ink.length]; g.fillText(ch, 512 + (i - (all.length - 1) / 2) * span / all.length, y + h / 2 + 4); }); };
    write('うんどうかい', 0, 192, '#ffffff', 150, ['#e8443c', '#1f7fd8', '#2ba566', '#f08a1c', '#e85a94', '#7a52cc'], 900); write('ろうかは はしらない!', 192, 192, '#fff3b8', 104, ['#d8322c'], 1000);
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
    const ink = new THREE.MeshLambertMaterial({ map: tex }), sheet = (w, h, v0, v1) => { const p = new THREE.PlaneGeometry(w, h), uv = p.attributes.uv; for (let i = 0; i < 4; i++) uv.setY(i, uv.getY(i) ? v1 : v0); return p; };
    place(new THREE.Mesh(sheet(13, 2, 0.5, 1), ink), 0, 9.8, GATE - 0.24); place(new THREE.Mesh(sheet(16, 3, 0, 0.5), ink), 0, 10.7, WING - 1.4);

    const at = (z0, dist) => ((z0 + dist) % DEEP) - DEEP + 5;
    return (time, dist) => {
      const t = calm ? time * 0.4 : time, sway = calm ? 0.3 : 1, here = wrap(dist);
      yard.position.z = here > 330 ? here - 480 : here;
      list.forEach((l, i) => { // 横風で右へ流れながら落ちる
        const z = at(l.z, dist); o.position.set(((l.x + 15 + t * 1.4) % 30) - 15 + Math.sin(t * 0.9 + l.a) * 0.8, 11 - ((l.y + t * l.fall) % 11), z); o.rotation.set(t * l.spin + l.a, l.a, t * l.spin * 0.6);
        o.scale.setScalar(z > 1 || wrap(dist - z) > 440 || wrap(dist - z) < PORCH ? 0 : 1.25); o.updateMatrix(); petals.setMatrixAt(i, o.matrix);
      });
      petals.instanceMatrix.needsUpdate = true; o.scale.setScalar(1);
      for (const { mine, mesh } of rows) { mine.forEach((f, i) => { o.position.set(f.p[0], f.p[1], -f.p[2]); o.rotation.set((0.18 + Math.sin(t * 4 + f.a) * 0.3) * sway, Math.sin(t * 3 + f.a) * 0.2 * sway, 0); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix); }); mesh.instanceMatrix.needsUpdate = true; }
      seats.forEach((m, i) => { m.rotation.x = Math.sin(t * 1.9 + i * 1.7) * 0.6 * sway; });
      for (const { m, i } of rabbits) { const k = Math.max(0, Math.sin(t * (4 + i * 0.7) + i * 2)); m.position.y = 0.4 + k * 0.7 * sway; m.rotation.y = 0.35 + Math.sin(t * 0.8 + i * 2) * 0.35; }
      curtains.forEach((m, i) => { m.rotation.x = (0.28 + Math.sin(t * 2.2 + i) * 0.14) * sway; m.rotation.z = (i ? 1 : -1) * 0.05; });
    };
  },

  far({ far, rnd }) {
    const r = (a, b) => a + (b - a) * rnd();
    // 青い山：手前ほど濃い3つの稜線。面ごとに光を受ける
    const ridge = (z, base, amp, color, seed, step) => {
      const p = [], X = 300, h = (i, j) => (j === 2 ? base + amp * (0.5 + 0.5 * Math.sin(i * 0.7 + seed) * Math.cos(i * 0.31 + seed * 2)) + hash(i, seed) * amp * 0.35 : j === 1 ? base * 0.5 + hash(i, seed + 5) * amp * 0.35 : -6);
      const v = (i, j) => [-X + i * step + (j === 1 ? step * 0.4 : 0), h(i, j), j === 2 ? -16 : j === 1 ? (hash(i, seed + 9) - 0.5) * 14 : 8];
      for (let i = 0; i < (X * 2) / step; i++) for (let j = 0; j < 2; j++) { const a = v(i, j), b = v(i + 1, j), c = v(i + 1, j + 1), d = v(i, j + 1); p.push(...a, ...b, ...c, ...a, ...c, ...d); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); far(g, { color, x: 0, y: 0, z, look: 'lit' });
    };
    ridge(-335, 24, 26, '#7fb2de', 2, 24); ridge(-300, 14, 15, '#6aa6cf', 6, 17); ridge(-262, 6, 7, '#7dbb8f', 9, 13);
    const cloud = (x, y, k) => far(mergeGeometries([[0, 0, 11], [-11, -1.5, 8], [11, -1, 9], [-3, 5, 8], [6, 5, 7], [20, -3, 5.5], [-20, -3, 5]].map(([dx, dy, R]) => lump(Math.round(dx + 30), 1, 0.2).scale(R * 2, R * 1.5, R * 1.4).translate(dx, dy - R * 0.6, 0)).map((g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.max(-5, p.getY(i))); g.computeVertexNormals(); return g; })).scale(k, k, k), { color: '#ffffff', x, y, z: -345, look: 'lit' });
    cloud(-92, 78, 1.15); cloud(64, 70, 1); cloud(178, 92, 1.5); cloud(-215, 96, 1.4); cloud(8, 112, 0.8);
  },
};
