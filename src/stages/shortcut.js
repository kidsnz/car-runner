import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clearance } from '../sight.js';

// 旧道（近道の中）：古い洞窟を抜けて、秋の森へ飛び出す。車は s=0 から入り、175 m ほど走って本線へ戻る
//   440〜85   洞窟。木の支え、ランタン、青緑に光る結晶ときのこ。先の出口から金色の光
//    85〜165  両脇に大木がせまる森。木もれ日、しだ、こけむした岩
//   165〜205  明るい草地。ここから飛び出す
//   205〜     また森（遠くに見えるだけ）
const HAZE = '#e3c78f';
const CAVE = 85, MOUTH = 440, GLADE = [165, 205];
const PATH = { x: [[0, 0], [4, 4.8], [6, 4]], y: [2.5, 1] };
const need = clearance(PATH, { far: 80 }); // 岩の列は 80 m 先から見えればよい
const C = {
  rock: ['#3c4048', '#454750', '#353a43', '#4a4a4e'], rockWarm: ['#6b5646', '#5e4d42', '#75604b'], rockCool: ['#355257', '#2f494f', '#3b5c5e'],
  edge: ['#544c45', '#4e4843', '#59514a'], dirt: ['#675b4f', '#63574c', '#6b5f52'], dirtWarm: ['#7b6751', '#75624e'], track: ['#94836d', '#8f7f69', '#998872'],
  moss: ['#5b7a3c', '#6b8743', '#4e6d38', '#7b8f46'], litter: ['#8f7a45', '#9a6f3c', '#7f7a44'], glade: ['#a9b355', '#98a94e', '#b8b862'],
  bark: ['#4d3a2f', '#59443a', '#433530'], timber: '#6e4f37', timberDark: '#533c2c', fern: ['#4f7d3a', '#669444', '#7fa04a'],
};
const LEAF = [['#a83a20', '#dc5b2e'], ['#bd5423', '#ec8a3a'], ['#b97a25', '#e8a945'], ['#6f8a3a', '#a7b34f'], ['#8f3324', '#c94f36']];

const step01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const wrap = (s) => ((s % 480) + 480) % 480;
const facet = (g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); n.computeVertexNormals(); return n; };
const fuse = (...g) => facet(mergeGeometries(g.map((p) => { const n = p.index ? p.toNonIndexed() : p; n.deleteAttribute('uv'); return n; })));
const hash = (a, b) => { let h = Math.imul(a, 374761393) ^ Math.imul(b + 91, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, s, cell) {
  const n = 480 / cell, X = x / cell, S = wrap(s) / cell, ix = Math.floor(X), is = Math.floor(S), f = (t) => t * t * (3 - 2 * t), u = f(X - ix), v = f(S - is);
  const at = (a, b) => hash(ix + a, (is + b) % n);
  return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v) * 2 - 1;
}
// 洞窟の壁までの距離。見通しに要る分だけ広げる
const wall = (s, side) => Math.max(7.1, need(wrap(s), side) + 0.9, need(wrap(s + 4), side) + 0.9, need(wrap(s - 4), side) + 0.9);
const LAMPS = [[-1, 8], [1, 24], [-1, 42], [1, 58], [-1, 74], [1, 470]]; // ランタン [側, s]
const CRYSTALS = [[1, 14], [-1, 28], [1, 40], [-1, 58], [1, 70], [-1, 466], [1, 4]];

export const shortcut = {
  id: 'shortcut', name: '旧道', dark: false,
  path: PATH,
  sky: [[0, HAZE], [0.12, '#ecd9a8'], [0.4, '#c9d6c4'], [1, '#8fb4c4']],
  fog: [HAZE, 30, 112],
  road: { ground: null, asphalt: null, line: null, center: null },
  light: { hemi: ['#ffedcf', '#8d7d62', 1.7], sun: ['#ffd99a', 2.6, [-13, 25, -4]] },
  traffic: '#3b8890',

  build({ put, shape, rnd, LOOP }) {
    const r = (a, b) => a + (b - a) * rnd(), pick = (l) => l[Math.floor(rnd() * l.length)];
    const add = (kind, x, y, s, k, color, rot, look) => put(kind, { x, y, s: wrap(s), w: k, h: k, d: k, color, rot, look });
    const heaps = new Map();
    const tri = (a, b, c, color, look = 'lit') => {
      const n = Math.floor((a[2] + b[2] + c[2]) / 3 / 60), key = `${n}|${color}|${look}`;
      if (!heaps.has(key)) heaps.set(key, []);
      for (const [x, y, s] of [a, b, c]) heaps.get(key).push(x, y, n * 60 + 30 - s);
    };
    const quad = (a, b, c, d, color, look) => { tri(a, b, c, color, look); tri(a, c, d, color, look); };
    const inCave = (s) => s < CAVE || s > MOUTH;
    const glade = (s) => step01(GLADE[0] - 10, GLADE[0] + 5, s) * (1 - step01(GLADE[1] - 5, GLADE[1] + 10, s));
    const lampNear = (x, s) => LAMPS.some(([side, at]) => Math.hypot(x - side * 5.5, Math.min(Math.abs(s - at), 480 - Math.abs(s - at))) < 6.5);

    // ---------- 地面：走る所は平らで静かに、脇は盛り上がる ----------
    const height = (x, s) => {
      const a = Math.abs(x), side = x < 0 ? -1 : 1; s = wrap(s);
      if (a <= 5.6) return 0;
      if (inCave(s)) return Math.max(0, a - 6.2) * 0.35 * (0.6 + 0.4 * noise(x, s, 8));
      const bank = Math.max(0, a - 6.4), open = glade(s);
      const y = bank * mix(0.42, 0.07, open) * Math.exp(-bank / 45) + noise(x, s, 12) * Math.min(1, bank / 5) * 0.9;
      return Math.min(y, 0.6 + Math.max(0, a - need(s, side)) * 1.6);
    };
    const COLS = [0, 1.7, 3.6, 5.4, 6.6, 8, 10, 12.6, 16, 21, 28, 38, 52, 72], xs = [...COLS.slice(1).reverse().map((x) => -x), ...COLS], ROW = 5, rows = LOOP / ROW;
    const grid = Array.from({ length: rows + 1 }, (_, j) => xs.map((x, i) => {
      const k = j % rows, loose = Math.abs(x) > 5.5 ? Math.min(1.8, (Math.abs(x) - 4) * 0.2) : 0.5, px = x + (hash(i, k) - 0.5) * loose, ps = j * ROW + (k ? (hash(i + 60, k) - 0.5) * Math.min(2, loose * 2) : 0);
      return [px, height(px, ps), ps];
    }));
    const ground = (a, b, c) => {
      const x = (a[0] + b[0] + c[0]) / 3, s = (a[2] + b[2] + c[2]) / 3, d = Math.abs(x), t = hash(Math.round(x * 7), Math.round(s * 7)), any = (l) => l[Math.floor(t * l.length)];
      if (inCave(s) && d > 17) return;
      const on = d < 5.7;
      const color = inCave(s) ? (lampNear(x, s) ? any(C.dirtWarm) : on ? any(C.dirt) : any(d < 9 ? C.edge : C.rock)) : on ? any(C.track) : any(glade(s) > 0.5 ? C.glade : t < 0.35 ? C.litter : C.moss);
      tri(a, b, c, color, d < 8 ? 'floor' : 'lit');
    };
    for (let j = 0; j < rows; j++) for (let i = 0; i < xs.length - 1; i++) {
      const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i];
      if ((i + j) % 2) { ground(a, b, c); ground(a, c, d); } else { ground(a, b, d); ground(b, c, d); }
    }

    // ---------- 洞窟：4 m ごとの輪をつないだ、ごつごつした岩肌 ----------
    shape('stone', facet((() => { const g = new THREE.IcosahedronGeometry(0.5, 0), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = 0.8 + 0.45 * hash(Math.round(p.getX(i) * 90), Math.round(p.getY(i) * 90 + p.getZ(i) * 700)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } return g.translate(0, 0.5, 0); })()));
    {
      const N = 14, ring = (s, k) => Array.from({ length: N + 1 }, (_, i) => {
        const a = Math.PI * (1 - i / N), c = Math.cos(a), side = c < 0 ? -1 : 1, up = Math.sin(a), W = wall(s, side) + 1.1, H = 10.6 + noise(3, s, 20) * 1.1;
        const rough = 1 + (hash(i, k) - 0.35) * 0.16 * (i && i < N ? 1 : 0);
        return [side * Math.abs(c) ** 0.55 * W * rough, up ** 0.8 * H * rough - 0.4, s + (hash(i + 40, k) - 0.5) * 1.6];
      });
      const from = MOUTH - LOOP, n = Math.round((CAVE - from) / 5), rings = Array.from({ length: n + 1 }, (_, k) => ring(from + (k / n) * (CAVE - from), k));
      for (let k = 0; k < n; k++) for (let i = 0; i < N; i++) {
        const a = rings[k][i], b = rings[k + 1][i], c = rings[k + 1][i + 1], d = rings[k][i + 1], s = wrap((a[2] + b[2]) / 2), x = (a[0] + d[0]) / 2, y = (a[1] + d[1]) / 2;
        const near = (list, reach) => list.some(([side, at]) => Math.sign(x) === side && y < 7 && Math.min(Math.abs(s - at), 480 - Math.abs(s - at)) < reach);
        const set = near(LAMPS, 5) ? C.rockWarm : near(CRYSTALS, 4) ? C.rockCool : k > n - 3 ? C.rockWarm : C.rock, shift = a[2] < 0 ? 480 : 0, w = (p) => [p[0], p[1], p[2] + shift];
        const q = [a, b, c, d].map(w);
        if (hash(k, i) < 0.5) { tri(q[0], q[1], q[2], pick(set)); tri(q[0], q[2], q[3], pick(set)); } else { tri(q[0], q[1], q[3], pick(set)); tri(q[1], q[2], q[3], pick(set)); }
      }
      const loop = (a, b, step, f) => { for (let s = a; s < b; s += step) f(s); };
      // 折れかけた木の支え
      loop(from + 6, CAVE - 4, 11, (s) => {
        const L = -wall(s, -1) + 0.25, R = wall(s, 1) - 0.25, broken = hash(Math.round(s), 4), H = 8.1, w = 0.42;
        put('box', { x: L, y: 0, s: wrap(s), w, h: H, d: w, color: C.timber, rot: [0, 0, 0.03] });
        put('box', { x: R, y: 0, s: wrap(s), w, h: broken < 0.35 ? 4.6 : H, d: w, color: C.timberDark, rot: [0, 0, broken < 0.35 ? -0.12 : -0.03] });
        put('box', { x: (L + R) / 2, y: H - 0.1, s: wrap(s), w: R - L + 1, h: 0.5, d: 0.5, color: broken < 0.6 ? C.timber : C.timberDark, rot: [0, 0, broken < 0.35 ? 0.035 : 0] });
        put('box', { x: L + 0.75, y: H - 1.9, s: wrap(s), w: 0.26, h: 2.2, d: 0.26, color: C.timberDark, rot: [0, 0, -0.7] });
      });
      for (let i = 0; i < 46; i++) { const s = r(from, CAVE - 2), side = pick([-1, 1]), k = r(0.7, 2); add('stone', side * (wall(s, side) + r(-0.3, 0.8)), -0.3, s, k, pick(C.rock), [0, r(0, 6), 0]); }
      for (let i = 0; i < 34; i++) { const s = r(from, CAVE - 3), k = r(0.5, 1.1), x = r(-6, 6); put('cone', { x, y: 11.2, s: wrap(s), w: k, h: r(1.4, 2.9), d: k, color: pick(C.rock), rot: [Math.PI, 0, 0] }); } // つらら石
      // ランタン
      for (const [side, s] of LAMPS) {
        const x = side * (wall(s, side) - 0.65), y = 4.3;
        put('box', { x: side * (wall(s, side) - 0.2), y: y + 0.95, s, w: 1.5, h: 0.12, d: 0.12, color: C.timberDark });
        put('box', { x, y, s, w: 0.42, h: 0.6, d: 0.42, color: '#ffd58a', look: 'glow' }); put('cone', { x, y: y + 0.6, s, w: 0.72, h: 0.34, d: 0.72, color: '#3a302a' }); put('box', { x, y: y - 0.1, s, w: 0.54, h: 0.1, d: 0.54, color: '#3a302a' });
      }
      // 光る結晶ときのこ
      shape('crystal', facet(new THREE.CylinderGeometry(0.28, 0.5, 1, 5).translate(0, 0.5, 0))); shape('tip', facet(new THREE.ConeGeometry(0.28, 0.42, 5).translate(0, 1.21, 0)));
      for (const [side, s] of CRYSTALS) {
        const X = side * (wall(s, side) - 0.1);
        for (let i = 0; i < 7; i++) {
          const h = r(0.9, 2.6) * (i ? 0.75 : 1.2), at = { x: X - side * r(0, 0.7), y: height(X, s) - 0.15, s: wrap(s + r(-1.6, 1.6)), w: h * 0.34, h, d: h * 0.34, rot: [r(-0.35, 0.35), r(0, 6), side * r(0.05, 0.6)] };
          put('crystal', { ...at, color: pick(['#2fa7a0', '#3fc4b4', '#2b8fa3']), look: 'glow' }); put('tip', { ...at, color: '#a5f3e2', look: 'glow' });
        }
      }
      for (let i = 0; i < 44; i++) {
        const s = r(from + 2, CAVE - 2), side = pick([-1, 1]), x = side * (wall(s, side) - r(0, 0.7)), y = height(x, s) - 0.05, k = r(0.25, 0.6);
        put('cylinder', { x, y, s: wrap(s), w: k * 0.25, h: k, d: k * 0.25, color: '#9ec9bd', look: 'glow' }); put('sphere', { x, y: y + k * 0.75, s: wrap(s), w: k, h: k * 0.6, d: k, color: pick(['#4ed6c0', '#5fc6dd', '#73e3b6']), look: 'glow' });
      }
    }

    // ---------- 森 ----------
    shape('trunk', facet(new THREE.CylinderGeometry(0.34, 0.5, 1, 7, 1, true).translate(0, 0.5, 0)));
    shape('root', facet(new THREE.ConeGeometry(0.5, 1, 5, 1, true).translate(0, 0.5, 0)));
    const crown = (seed, detail) => { const g = new THREE.IcosahedronGeometry(0.5, detail), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = 0.84 + 0.34 * hash(Math.round(p.getX(i) * 40) + seed, Math.round(p.getY(i) * 40 + p.getZ(i) * 900)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } return facet(g.translate(0, 0.5, 0)); };
    shape('leafA', crown(3, 1)); shape('leafB', crown(8, 1)); shape('leafC', crown(5, 0));
    shape('fern', fuse(...Array.from({ length: 6 }, (_, i) => new THREE.ConeGeometry(0.11, 0.8, 3, 1, true).translate(0, 0.4, 0).rotateZ(-0.95).rotateY(i * 1.047))));
    const taken = [], tree = (x, s, big) => {
      const y = height(x, s) - 0.5, h = r(10.5, 15), w = big ? r(1.5, 2.3) : r(0.7, 1.2), side = Math.sign(x), tone = pick(LEAF);
      put('trunk', { x, y, s, w, h, d: w, color: pick(C.bark), rot: [0, r(0, 6), side * r(-0.02, 0.05)] });
      if (big) for (let i = 0; i < 3; i++) put('root', { x: x + r(-0.7, 0.7), y: y + 0.2, s: s + r(-0.7, 0.7), w: w * 0.7, h: 1.7, d: w * 0.7, color: pick(C.bark) });
      const n = Math.abs(x) < 26 ? 4 : 2;
      for (let i = 0; i < n; i++) { // 葉の雲。道の上は 8.6 m より高く
        const k = r(4.6, 7.4), cx = x - side * (i === 0 ? r(1.5, 4.5) : r(-2.5, 2.5)), cy = Math.max(9.2, y + h * 0.72 + i * 1.5);
        put(n > 2 ? pick(['leafA', 'leafB']) : 'leafC', { x: cx, y: cy, s: s + r(-2.5, 2.5), w: k, h: k * 0.6, d: k, color: tone[i % 2], rot: [0, r(0, 6), 0] });
      }
    };
    for (let i = 0; i < 2600; i++) {
      const s = r(CAVE + 3, 350), side = pick([-1, 1]), u = rnd() ** 1.6 * 44, x = side * (7.6 + u), big = u < 9;
      if (Math.abs(x) - 1.3 < need(s, side) || (glade(s) > 0.3 && u < 21)) continue;
      const gap = big ? 5 : 4 + u * 0.05;
      if (taken.some(([a, b]) => (a - x) ** 2 + (b - s) ** 2 < gap * gap)) continue;
      taken.push([x, s]); tree(x, s, big && rnd() < 0.75);
    }
    // 出口の岩：洞窟が森に変わる境目
    for (let i = 0; i < 26; i++) { const side = i % 2 ? 1 : -1, s = r(84, 90), k = r(2.2, 5); add('stone', side * (wall(s, side) + 1 + r(0.8, 6)), -0.8, s, k, pick(C.rockWarm), [0, r(0, 6), 0]); }
    for (let s = CAVE + 1; s < 345; s += 1.1) for (const side of [-1, 1]) { // しだ・こけ岩・茂み
      const open = glade(s) > 0.4, x = side * r(6.7, open ? 22 : 13), t = rnd(), y = height(x, s), low = Math.abs(x) < need(s, side) + 0.7;
      if (t < 0.5) { const k = r(0.9, 1.7) * (low ? 0.75 : 1); add('fern', x, y - 0.05, s, k, pick(open ? ['#a9b355', '#8fa24a', '#c2ab4e'] : C.fern), [0, r(0, 6), 0]); }
      else if (t < 0.72) { const k = low ? r(0.4, 0.8) : r(0.8, 2.2); add('stone', x, y - k * 0.3, s, k, '#6f7468', [0, r(0, 6), 0]); if (k > 0.7) put('leafC', { x, y: y + k * 0.42, s, w: k * 0.85, h: k * 0.3, d: k * 0.85, color: pick(C.moss) }); }
      else if (!open) { const k = low ? 0.8 : r(0.9, 1.8); put('leafC', { x, y: y - 0.2, s, w: k * 1.4, h: k, d: k * 1.4, color: pick(['#5b7a3c', '#6b8743', '#b4562f', '#c98a3c']) }); }
    }
    for (let i = 0; i < 260; i++) { // 地面の落ち葉。走る所は少なく、暗い色だけ
      const s = r(CAVE - 6, 340), on = rnd() < 0.2, x = on ? r(-5, 5) : pick([-1, 1]) * r(5.4, 10), k = r(0.16, 0.34);
      put('box', { x, y: height(x, s) + 0.02, s, w: k, h: 0.015, d: k * 0.7, color: on ? pick(['#8d6a48', '#96603d']) : pick(['#b4502b', '#c9713a', '#93402a']), rot: [0, r(0, 6), 0] });
    }
    let i = 0;
    for (const [key, points] of heaps) {
      const [n, color, look] = key.split('|'), g = new THREE.BufferGeometry(), name = `heap${i++}`;
      g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.computeVertexNormals();
      shape(name, g); put(name, { x: 0, y: 0, s: n * 60 + 30, w: 1, h: 1, d: 1, color, look });
    }
  },

  // 洞窟では水のしずく、森では落ち葉（赤と橙だけ。黄色はコインとまぎれる）
  live({ root, rnd, calm }) {
    const N = calm ? 20 : 60, DEEP = 60, o = new THREE.Object3D(), c = new THREE.Color();
    const leaf = new THREE.BufferGeometry(); leaf.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.13, 0.08, 0.02, 0, 0, 0, 0.13, 0, 0, -0.13, 0, 0, 0.13, -0.08, 0.02, 0], 3)); leaf.computeVertexNormals();
    const leaves = new THREE.InstancedMesh(leaf, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), N), drops = new THREE.InstancedMesh(new THREE.BoxGeometry(0.03, 0.4, 0.03), new THREE.MeshBasicMaterial({ color: '#a9d8dc' }), 24);
    for (const m of [leaves, drops]) { m.frustumCulled = false; root.add(m); }
    const list = Array.from({ length: N }, (_, i) => { leaves.setColorAt(i, c.set(['#c4472c', '#d9692f', '#a83a28'][i % 3])); return { x: (rnd() - 0.5) * 26, y: rnd() * 10, z: rnd() * DEEP, a: rnd() * 6.3, fall: 0.7 + rnd() * 0.8, spin: 1 + rnd() * 2.5 }; });
    const wet = Array.from({ length: 24 }, () => ({ x: (rnd() - 0.5) * 15, y: rnd(), z: rnd() * DEEP, v: 0.5 + rnd() * 0.4 }));
    // 光：ランタンと結晶のにじみ、森の木もれ日。霧がかかると白く濁るので、霧なしの足し算で重ねる
    const lights = new THREE.Group(); root.add(lights);
    const soft = (extra) => new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, ...extra });
    const halos = [];
    const glow = (x, y, s, size, color) => { // 中心が明るく、ふちで消える円
      const g = new THREE.RingGeometry(0.01, size, 20, 6), p = g.attributes.position, n = p.count, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) c.set(color).multiplyScalar((1 - Math.min(1, Math.hypot(p.getX(i), p.getY(i)) / size)) ** 2).toArray(col, i * 3);
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); const m = new THREE.Mesh(g, soft()); m.position.set(x, y, -(s > 240 ? s - 480 : s)); m.frustumCulled = false; lights.add(m); halos.push(m);
    };
    for (const [side, s] of LAMPS) glow(side * (wall(s, side) - 0.9), 4.6, s, 3.4, '#a8632a');
    for (const [side, s] of CRYSTALS) glow(side * (wall(s, side) - 0.7), 1.2, s, 3.6, '#1d7a72');
    const rays = [];
    for (const s of [90, 99, 109, 119, 131, 143, 156, 171, 187, 206, 224, 243]) for (const side of [-1, 1]) {
      const g = new THREE.PlaneGeometry(1, 1, 2, 3).translate(0, 0.5, 0), p = g.attributes.position, col = new Float32Array(p.count * 3); c.set('#5c4a26');
      for (let i = 0; i < p.count; i++) c.toArray(col, i * 3), [0, 1, 2].forEach((k) => { col[i * 3 + k] *= (Math.abs(p.getX(i)) > 0.4 ? 0 : 1) * Math.min(1, p.getY(i) * 2.2); });
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      const m = new THREE.Mesh(g, soft({ side: THREE.DoubleSide })); m.position.set(side * (7.5 + rnd() * 5) - 5, -0.5, -s - rnd() * 4); m.scale.set(2.4 + rnd() * 2.6, 22, 1); m.rotation.z = -0.42; m.frustumCulled = false;
      lights.add(m); rays.push(m);
    }
    const at = (z0, dist) => ((z0 + dist) % DEEP) - DEEP + 5, cave = (s) => s < CAVE + 2 || s > MOUTH;
    return (time, dist) => {
      const t = calm ? time * 0.4 : time, here = wrap(dist);
      lights.position.z = here > 300 ? here - 480 : here;
      for (const m of halos) m.material.color.setScalar(step01(1, 12, -(m.position.z + lights.position.z))); // すぐ横を過ぎるときは消す
      for (const m of rays) { const ahead = -(m.position.z + lights.position.z); m.visible = ahead > -4 && ahead < 75; m.material.color.setScalar(step01(75, 35, ahead) * (calm ? 1 : 0.85 + 0.15 * Math.sin(t * 0.7 + m.position.z))); }
      list.forEach((l, i) => {
        const z = at(l.z, dist);
        o.position.set(l.x + Math.sin(t * 0.9 + l.a), 10 - ((l.y + t * l.fall) % 10), z); o.rotation.set(t * l.spin + l.a, l.a, t * l.spin * 0.6); o.scale.setScalar(cave(wrap(dist - z)) || z > 0 ? 0 : 1.2); o.updateMatrix(); leaves.setMatrixAt(i, o.matrix);
      });
      o.rotation.set(0, 0, 0);
      wet.forEach((l, i) => { const z = at(l.z, dist); o.position.set(l.x, 10 * (1 - ((l.y + t * l.v) % 1) ** 2), z); o.scale.setScalar(cave(wrap(dist - z)) && z < 0 ? 1 : 0); o.updateMatrix(); drops.setMatrixAt(i, o.matrix); });
      leaves.instanceMatrix.needsUpdate = drops.instanceMatrix.needsUpdate = true;
    };
  },
};
