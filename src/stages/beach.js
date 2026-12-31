import * as THREE from 'three';
import { CFG } from '../config.js';

// 夕焼けの海辺：左はパステルの街、右は海。正面の少し右に、沈みかけの大きな太陽
const HAZE = '#ffc48c'; // 地平線の空と霧
const C = {
  cream: '#fff0dc', coral: '#f5796c', teal: '#3f9a9c', glass: '#54427a', lamp: '#ffe2a0',
  walk: '#cdb2c6', tile: '#b99bb8', kerbA: '#f0dfda', kerbB: '#a98bb0',
  sand: '#f3cda6', wet: '#c99a94', foam: '#fff1e2', wood: '#94687a', pole: '#6a5585',
  trunk: '#94606a', leaf: '#2f7a6c', leafWarm: '#5f8a5a',
};
const WALLS = ['#f7b9a8', '#fbe3bf', '#f39a9c', '#b9dccb', '#cdb8e6', '#f8cd8e'];
const FRONT = -13.6;  // 街の正面の壁
const SHORE = 17.5;   // 波打ちぎわ

// --- 形の道具。どれも面ごとに平らな陰 ---
const soup = (points) => {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.computeVertexNormals();
  return g;
};
const fuse = (...geos) => soup(geos.flatMap((g) => [...(g.index ? g.toNonIndexed() : g).attributes.position.array]));
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
// 上から見た輪郭 [x, z] を、底の中心が原点の柱にする
const prism = (outline) => {
  const shape = new THREE.Shape(outline.map(([x, z]) => new THREE.Vector2(x, -z)));
  return fuse(new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: false }).rotateX(-Math.PI / 2));
};

// ヤシ。高さ1。+x へ反る。幹と葉は同じ置き方で重ねる
const LEAN = 0.2;
const trunkAt = (t) => [LEAN * t ** 1.9, t];
function palmTrunk() {
  const parts = [], n = 7;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = trunkAt(i / n), [x1, y1] = trunkAt((i + 1) / n), r = 0.026 - 0.012 * (i / n);
    const ring = new THREE.CylinderGeometry(r * 1.12, r * 0.86, Math.hypot(x1 - x0, y1 - y0) * 1.04, 6);
    parts.push(ring.rotateZ(-Math.atan2(x1 - x0, y1 - y0)).translate((x0 + x1) / 2, (y0 + y1) / 2, 0));
  }
  return fuse(...parts);
}
// 葉：まん中の筋から左右へ、羽のような三角を並べる
function palmLeaves(first, count, step) {
  const out = [], n = 7;
  for (let k = first; k < count; k += step) {
    const a = (k / count) * Math.PI * 2 + (k % 3) * 0.13, up = 0.2 + (k % 3) * 0.11, len = 0.36 + (k % 2) * 0.05;
    const c = Math.cos(a), s = Math.sin(a);
    const rib = (u) => [LEAN + c * len * u * (1 - 0.16 * u), 1 + up * u - (up + 0.17) * u * u, s * len * u * (1 - 0.16 * u)];
    for (let i = 0; i < n; i++) for (const side of [-1, 1]) {
      const p = rib(i / n), q = rib((i + 1) / n), t = rib(Math.min(1.06, (i + 1.7) / n));
      const w = side * 0.085 * Math.sin(Math.PI * Math.min(1, 0.22 + 0.72 * (i / n)));
      const e = [t[0] - s * w, t[1] - Math.abs(w) * 0.55, t[2] + c * w];
      out.push(...p, ...q, ...e, ...p, ...e, ...q); // 表と裏
    }
  }
  return soup(out);
}
// 道に落ちるヤシの長い影。根元が原点、-x へ 1
function palmShade() {
  const out = [], tri = (...v) => out.push(...v.flatMap(([x, z]) => [x, 0, z]));
  const quad = (a, b, c, d) => tri(a, b, c, a, c, d);
  quad([0, -0.02], [-0.8, -0.012], [-0.8, 0.012], [0, 0.02]);
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2 + 0.2, l = 0.2 + (k % 2) * 0.05, c = Math.cos(a), s = Math.sin(a), w = 0.035;
    const at = (u, v) => [-0.8 + c * l * u - s * v, s * l * u * 0.9 + c * v];
    quad(at(0, 0), at(0.55, -w), at(1, 0), at(0.55, w));
  }
  const g = soup(out), n = g.attributes.normal, p = g.attributes.position;
  for (let i = 0; i < p.count; i += 3) if (n.getY(i) < 0) { // 上を向かせる
    const x = p.getX(i + 1), z = p.getZ(i + 1);
    p.setXYZ(i + 1, p.getX(i + 2), 0, p.getZ(i + 2)); p.setXYZ(i + 2, x, 0, z);
  }
  g.computeVertexNormals();
  return g;
}
// 波打ちぎわ：海側のふちが波形の、長さ 40 の板
function shoreline(inner, width) {
  const out = [], n = 20;
  const edge = (i) => { const u = (i / n) * Math.PI * 2; return 0.9 * Math.sin(u) + 0.45 * Math.sin(u * 3 + 1) + 0.2 * Math.sin(u * 5); };
  for (let i = 0; i < n; i++) {
    const z0 = -20 + i * 2, z1 = z0 + 2, a = edge(i), b = edge(i + 1);
    const i0 = width ? a - width : inner, i1 = width ? b - width : inner;
    out.push(i0, 0, z0, i1, 0, z1, b, 0, z1, i0, 0, z0, b, 0, z1, a, 0, z0);
  }
  return soup(out);
}
function wheelRim() {
  const parts = [new THREE.TorusGeometry(0.47, 0.012, 4, 28), new THREE.TorusGeometry(0.3, 0.006, 4, 20), box(0.09, 0.09, 0.09, 0, 0, 0)];
  for (let i = 0; i < 7; i++) parts.push(box(0.94, 0.009, 0.012, 0, 0, 0).rotateZ((i / 7) * Math.PI));
  return fuse(...parts).translate(0, 0.5, 0);
}
// 8枚羽の傘を1枚おきに
const parasol = (odd) => {
  const out = [];
  for (let i = odd; i < 8; i += 2) {
    const a = (i / 8) * Math.PI * 2, b = ((i + 1) / 8) * Math.PI * 2;
    out.push(0, 1, 0, Math.cos(b) / 2, 0, Math.sin(b) / 2, Math.cos(a) / 2, 0, Math.sin(a) / 2);
  }
  return soup(out);
};

export const beach = {
  id: 'beach', name: '夕焼けの海辺', dark: true,
  sky: [[0, HAZE], [0.07, '#ffa873'], [0.15, '#f98679'], [0.25, '#d56c96'], [0.38, '#9358a8'], [0.6, '#5a469c'], [1, '#382f7c']],
  fog: [HAZE, 50, CFG.view],
  road: { ground: C.sand, asphalt: '#6c7599', line: '#f3fbff', center: '#cfc7a4' },
  light: { hemi: ['#ddd2ff', '#cf9a96', 2.15], sun: ['#ffb576', 2.9, [16, 13, -22.5]] },
  traffic: '#7cc0ea',

  build({ put, shape, rnd, LOOP, ROAD }) {
    const r = (a, b) => a + (b - a) * rnd();
    const pick = (list) => list[Math.floor(rnd() * list.length)];
    const add = (kind, x, y, s, w, h, d, color, more) => put(kind, { x, y, s, w, h, d, color, ...more });

    // 道側（+x）の2つの角だけ丸い建物
    const round = [[-0.5, 0.5], [-0.5, -0.5]];
    for (const [cx, cz, from] of [[0.33, -0.33, -90], [0.33, 0.33, 0]]) for (let i = 0; i <= 4; i++) {
      const a = ((from + i * 22.5) * Math.PI) / 180;
      round.push([cx + Math.cos(a) * 0.17, cz + Math.sin(a) * 0.17]);
    }
    shape('round', prism(round));
    shape('trunk', palmTrunk()); shape('leafA', palmLeaves(0, 12, 2)); shape('leafB', palmLeaves(1, 12, 2));
    shape('shade', palmShade());
    shape('shore', shoreline(-7)); shape('wave', shoreline(0, 0.4));
    shape('rim', wheelRim());
    shape('umbA', parasol(0)); shape('umbB', parasol(1));
    shape('awning', soup([ // 壁（-x）から道側へ下がる日よけ
      [-0.5, 1, 0.5], [0.5, 0.25, 0.5], [0.5, 0.25, -0.5], [-0.5, 1, 0.5], [0.5, 0.25, -0.5], [-0.5, 1, -0.5],
      [0.5, 0.25, 0.5], [0.5, 0, 0.5], [0.5, 0, -0.5], [0.5, 0.25, 0.5], [0.5, 0, -0.5], [0.5, 0.25, -0.5],
      [-0.5, 1, 0.5], [-0.5, 0, 0.5], [0.5, 0, 0.5], [-0.5, 1, 0.5], [0.5, 0, 0.5], [0.5, 0.25, 0.5],
    ].flat()));
    shape('gable', soup([ // 三角屋根。正面は z 向き
      [-0.5, 0, 0.5], [0.5, 0, 0.5], [0, 1, 0.5], [0.5, 0, -0.5], [-0.5, 0, -0.5], [0, 1, -0.5],
      [0.5, 0, 0.5], [0.5, 0, -0.5], [0, 1, -0.5], [0.5, 0, 0.5], [0, 1, -0.5], [0, 1, 0.5],
      [-0.5, 0, -0.5], [-0.5, 0, 0.5], [0, 1, 0.5], [-0.5, 0, -0.5], [0, 1, 0.5], [0, 1, -0.5],
    ].flat()));
    shape('sail', soup([[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 0], [0, 1, 0], [1, 0, 0]].flat()));
    shape('rock', fuse(new THREE.IcosahedronGeometry(0.55, 0).translate(0, 0.35, 0)));
    shape('bulb', new THREE.IcosahedronGeometry(0.5, 1).translate(0, 0.5, 0));
    shape('taper', fuse(new THREE.CylinderGeometry(0.44, 0.5, 1, 10).translate(0, 0.5, 0)));

    // --- 地面：歩道と縁石と砂浜 ---
    for (let s = 20; s < LOOP; s += 40) {
      add('box', -33.6, 0, s, 54, 0.2, 40, C.walk);
      add('box', 9.2, 0, s, 4.6, 0.3, 40, C.walk);
      add('shore', SHORE + 1.3, 0.05, s, 1, 1, 1, C.foam, { look: 'glow' });
      add('shore', SHORE + 0.7, 0.11, s, 1, 1, 1, C.wet);
      add('shore', SHORE - 1.4, 0.18, s, 1, 1, 1, C.sand);
      add('wave', SHORE + 4.2, 0.1, s - 7, 1, 1, 1, '#d9b7cf', { look: 'glow' });
      add('wave', SHORE + 9, 0.1, s + 9, 1, 1, 1, '#c9a5cb', { look: 'glow' });
    }
    for (let s = 2, i = 0; s < LOOP; s += 4, i++) {
      for (const side of [-1, 1]) add('box', side * (ROAD + 0.29), 0, s, 0.62, 0.34, 4, i % 2 ? C.kerbA : C.kerbB);
      if (i % 2) { add('box', 9.4, 0, s, 4, 0.35, 1.1, C.tile); add('box', -10, 0, s, 6, 0.25, 1.1, C.tile); }
    }

    // --- 右：手すり・街灯・ベンチ ---
    for (let s = 1.5; s < LOOP; s += 3) add('box', 11.4, 0.3, s, 0.16, 1.05, 0.16, C.cream);
    for (let s = 10; s < LOOP; s += 20) for (const y of [0.75, 1.3]) add('box', 11.4, y, s, 0.1, 0.1, 20, C.cream);
    for (let s = 12; s < LOOP; s += 40) {
      add('box', 7.7, 0.3, s, 0.16, 5.4, 0.16, C.pole);
      add('box', 8.3, 5.6, s, 1.4, 0.12, 0.16, C.pole);
      add('bulb', 8.9, 5.1, s, 0.55, 0.55, 0.55, C.lamp, { look: 'glow' });
      add('box', 10.4, 0.7, s + 9, 0.6, 0.12, 2.2, C.coral);
      add('box', 10.7, 0.8, s + 9, 0.1, 0.6, 2.2, C.coral);
      add('box', 10.4, 0.3, s + 9, 0.4, 0.4, 1.6, C.pole);
    }

    // --- ヤシ：両側の主なリズム ---
    const palm = (x, s, h, turn) => {
      const at = { x, y: 0.2, s, w: h, h, d: h, rot: [0, turn, 0] };
      put('trunk', { ...at, color: C.trunk });
      put('leafA', { ...at, color: C.leaf }); put('leafB', { ...at, color: C.leafWarm });
    };
    for (let s = 8; s < LOOP; s += 24) {
      const h = r(10.2, 13);
      palm(8.6, s, h, r(-0.9, 0.7));
      add('shade', 8, 0.01, s, h * 1.35, 1, h * 1.35, '#5f678d', { rot: [0, 0.26, 0] });
      palm(-8.5, s + 12 + r(-2, 2), r(10.2, 12.4), Math.PI + r(-0.9, 0.9));
      add('cylinder', 8.6, 0.3, s, 1.5, 0.35, 1.5, C.cream);
      add('cylinder', -8.5, 0.2, s + 12, 1.3, 0.3, 1.3, C.cream);
    }

    // --- 左：丸い角と段々屋根の低い街 ---
    const house = (s, d, floors, wall, style) => {
      const w = r(11, 15), x = FRONT - w / 2, h = 4 + floors * 3.1, near = s - d / 2;
      const trim = wall === WALLS[1] ? C.coral : C.cream, accent = pick([C.coral, C.teal, '#8a6fb8']);
      add('round', x, 0, s, w, h, d, wall);
      add('round', x + 0.15, 3.5, s, w + 0.5, 0.3, d + 0.5, trim);
      add('round', x + 0.15, h, s, w + 0.5, 0.45, d + 0.5, trim);
      // 店先と、しまの日よけ
      add('box', FRONT, 0.7, s, 0.15, 2.3, d * 0.52, C.glass);
      add('box', FRONT + 0.05, 0.9, s + r(-2, 2), 0.15, 1.7, 1.6, C.lamp, { look: 'glow' });
      const n = Math.round((d * 0.56) / 1.1);
      for (let i = 0; i < n; i++) add('awning', FRONT + 1, 2.7, s + (i - (n - 1) / 2) * 1.1, 2, 0.9, 1.1, i % 2 ? C.cream : accent);
      add('box', x - 0.6, 0.7, near, w * 0.42, 2.2, 0.15, C.glass);
      // 窓の帯と、ひさし。道側と手前側
      for (let k = 0; k < floors; k++) {
        const y = 4.7 + k * 3.1, bays = 3;
        if (style !== 1) { // 角を回り込む窓の帯
          add('round', x + 0.06, y, s, w + 0.12, 1.5, d + 0.24, C.glass);
          for (let b = 0; b < 2; b++) {
            if (rnd() < 0.55) add('box', FRONT + 0.1, y + 0.1, s + r(-0.25, 0.25) * d, 0.12, 1.3, r(1.2, 2.2), C.lamp, { look: 'glow' });
            if (rnd() < 0.55) add('box', x + r(-0.34, 0.2) * w, y + 0.1, near - 0.12, r(1.2, 2.2), 1.3, 0.12, '#ffd08a', { look: 'glow' });
          }
          add('round', x + 0.35, y + 1.5, s, w + 0.9, 0.2, d + 0.9, trim);
          continue;
        }
        add('round', x + 0.1, y - 0.55, s, w + 0.3, 0.2, d + 0.3, trim);
        for (let b = 0; b < bays; b++) {
          const run = (d * 0.54) / bays, at = s + (b - (bays - 1) / 2) * run, wide = run * 0.62;
          const lit = rnd() < 0.3;
          add('box', FRONT, y, at, 0.15, 1.5, wide, lit ? C.lamp : C.glass, lit ? { look: 'glow' } : {});
          const run2 = (w * 0.6) / bays, x2 = x + w * 0.07 + (b - (bays - 1) / 2) * run2, lit2 = rnd() < 0.4;
          add('box', x2, y, near, run2 * 0.62, 1.5, 0.15, lit2 ? '#ffd08a' : C.glass, lit2 ? { look: 'glow' } : {});
          add('box', FRONT + 0.55, y - 0.35, at, 1.1, 0.75, wide * 1.25, trim); // バルコニー
          add('box', x2, y - 0.35, near - 0.45, run2 * 0.8, 0.75, 0.9, trim);
        }
      }
      // 屋根の上の段
      if (style !== 2) {
        add('round', x - w * 0.08, h + 0.4, s, w * 0.62, 1.3, d * 0.62, wall);
        add('round', x - w * 0.08, h + 1.7, s, w * 0.42, 1.1, d * 0.42, trim);
      } else { // 縦の羽をつけた塔
        add('box', FRONT - 1.4, 3.8, s, 3, h + 0.6, 3, wall);
        for (const o of [-0.9, 0, 0.9]) add('box', FRONT + 0.2, 4.2, s + o, 0.5, h + 1.4 + (o ? 0 : 1.2), 0.3, o ? trim : accent);
        add('box', FRONT - 1.4, h + 4.4, s, 2, 1, 2, trim);
      }
    };
    // 目印：段々の高いホテル
    const hotel = (s) => {
      const tiers = [[17, 26, 13, WALLS[2]], [13, 18, 5, WALLS[1]], [9, 11, 4, WALLS[2]], [5, 5, 3.4, WALLS[1]]];
      let y = 0;
      for (const [w, d, h, wall] of tiers) {
        const x = FRONT - 8.5 + w * 0.1;
        add('round', x, y, s, w, h, d, wall);
        add('round', x + 0.15, y + h - 0.2, s, w + 0.7, 0.5, d + 0.7, C.cream);
        for (let yy = y ? y + 1 : 5; yy + 1.6 < y + h; yy += 2.7) {
          add('round', x + 0.06, yy, s, w + 0.12, 1.4, d + 0.24, C.glass);
          for (let i = 0; i < 3; i++) {
            if (rnd() < 0.6) add('box', x + r(-0.4, 0.22) * w, yy + 0.1, s - d / 2 - 0.12, r(1, 2), 1.2, 0.12, '#ffd08a', { look: 'glow' });
            if (rnd() < 0.6) add('box', x + w / 2 + 0.1, yy + 0.1, s + r(-0.25, 0.25) * d, 0.12, 1.2, r(1.2, 2.4), C.lamp, { look: 'glow' });
          }
        }
        y += h;
      }
      add('cone', FRONT - 7, y + 0.2, s, 1.2, 6, 1.2, C.coral);
      for (const o of [-1, 0, 1]) add('box', FRONT + 0.4, 3.6, s + o * 1.5, 0.9, 13 + (o ? 0 : 3), 0.5, o ? C.cream : C.coral);
      add('box', FRONT + 1.8, 3.2, s, 3.8, 0.5, 9, C.cream);
      for (const o of [-4, 4]) add('cylinder', FRONT + 3.2, 0, s + o, 0.4, 3.3, 0.4, C.cream);
      add('box', FRONT, 0.4, s, 0.2, 2.6, 8, C.lamp, { look: 'glow' });
    };
    const HOTEL = 262;
    let last = 0;
    for (let s = 2, i = 0; ; i++) {
      if (s > HOTEL - 34 && s < HOTEL) { hotel(HOTEL); s = HOTEL + 16; }
      const d = r(11, 17);
      if (s + d > LOOP - 1) break;
      let k = Math.floor(rnd() * WALLS.length);
      if (k === last) k = (k + 1) % WALLS.length;
      last = k;
      house(s + d / 2, d, [1, 2, 1, 3, 2][i % 5], WALLS[k], [0, 1, 0, 2, 1][i % 5]);
      s += d + r(1.6, 4.5);
    }
    // 奥の建物
    for (let s = 6; s < LOOP - 12;) {
      const d = r(12, 20), w = r(10, 16), h = r(13, 22), x = -36 - r(0, 12), wall = pick(['#d98f9e', '#c79ac4', '#eab394', '#a994cc']);
      add('box', x, 0, s + d / 2, w, h, d, wall);
      add('box', x, h, s + d / 2, w * 0.6, 2.4, d * 0.6, wall);
      for (let y = 9; y + 2 < h; y += 3.4) add('box', x, y, s + 0, w * 0.8, 1.1, 0.3, '#7d5a92');
      s += d + r(6, 18);
    }
    // 歩道の小物：カフェの傘・植え込み・車止め
    for (let s = 6; s < LOOP; s += 6) add('cylinder', -7.15, 0.2, s, 0.26, 0.85, 0.26, C.coral);
    for (let s = 14, i = 0; s < LOOP; s += 18, i++) {
      if (i % 3 === 2) { add('box', -10.6, 0.2, s, 1.1, 0.6, 4.4, C.cream); add('box', -10.6, 0.8, s, 0.9, 0.7, 4.2, C.leaf); continue; }
      add('cylinder', -10.6, 0.2, s, 0.1, 2.6, 0.1, C.cream);
      add('cylinder', -10.6, 0.95, s, 1.1, 0.08, 1.1, C.cream);
      for (const [kind, c] of [['umbA', i % 2 ? C.teal : C.coral], ['umbB', C.cream]]) add(kind, -10.6, 2.2, s, 2.9, 0.8, 2.9, c);
    }

    // --- 砂浜：傘と敷物、監視小屋 ---
    const PIER = 150, LIGHT = 372, HUTS = [46, 226, 306, 444];
    for (let s = 4; s < LOOP; s += r(4.5, 9)) {
      if (Math.abs(s - PIER) < 9 || HUTS.some((h) => Math.abs(s - h) < 5)) continue;
      const x = r(13, 15.4), tilt = [r(-0.2, 0.2), 0, r(-0.25, 0.05)], c = pick([C.coral, C.teal, '#8a6fb8', C.coral]);
      add('cylinder', x, 0.1, s, 0.09, 2.3, 0.09, C.cream);
      for (const [kind, color] of [['umbA', c], ['umbB', C.cream]]) add(kind, x, 1.9, s, 2.7, 0.75, 2.7, color, { rot: tilt });
      add('box', x + r(-0.4, 0.8), 0.18, s + 1.7, 0.9, 0.08, 1.9, pick([C.cream, C.teal, C.coral]));
    }
    HUTS.forEach((s, i) => {
      const wall = [C.teal, C.coral, '#f8cd8e', '#8a6fb8'][i];
      for (const x of [-1.2, 1.2]) for (const z of [-1.1, 1.1]) add('box', 14.6 + x, 0.1, s + z, 0.2, 2.2, 0.2, C.cream);
      add('box', 14.6, 2.1, s, 3.6, 0.2, 3.6, C.cream);
      add('box', 14.6, 2.3, s + 0.4, 2.5, 2, 2.3, wall);
      add('box', 14.6, 2.9, s - 0.78, 1.5, 0.9, 0.1, C.glass);
      add('gable', 14.6, 4.3, s + 0.2, 3.4, 1.2, 3.6, C.cream);
      add('box', 14.6, 0.1, s - 2.7, 1, 0.14, 3, C.cream, { rot: [-0.75, 0, 0] });
      add('box', 16.1, 2.3, s - 1.6, 0.08, 4.4, 0.08, C.cream);
      add('sail', 16.1, 5.7, s - 1.6, 1.3, 0.9, 1, C.coral);
    });

    // --- 目印：桟橋と観覧車 ---
    add('box', 50, 2.2, PIER, 78, 0.5, 9, C.wood);
    add('box', 50, 2.7, PIER - 4.5, 78, 0.14, 0.2, C.cream);
    for (let x = 13; x < 90; x += 5.5) {
      for (const z of [-3.8, 3.8]) add('box', x, 0, PIER + z, 0.5, 2.3, 0.5, C.pole);
      add('box', x, 2.7, PIER - 4.4, 0.16, 1.1, 0.16, C.cream);
      add('bulb', x, 3.8, PIER - 4.4, 0.4, 0.4, 0.4, C.lamp, { look: 'glow' });
    }
    add('box', 50, 3.6, PIER - 4.4, 78, 0.12, 0.12, C.cream);
    for (const z of [-3.6, 3.6]) { // 入口の塔
      add('box', 14, 0.2, PIER + z, 2, 6.2, 2, C.cream);
      add('cone', 14, 6.4, PIER + z, 3, 2.6, 3, C.coral);
    }
    const WX = 41, WD = 25, WY = 4.5;
    add('rim', WX, WY, PIER - 1.4, WD, WD, WD, C.cream); add('rim', WX, WY, PIER + 1.4, WD, WD, WD, C.coral);
    for (const z of [-2.2, 2.2]) for (const k of [-1, 1]) {
      add('box', WX + k * 3.7, 2.6, PIER + z, 0.5, 15.8, 0.5, C.cream, { rot: [0, 0, k * 0.255] });
    }
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2, R = WD * 0.47, x = WX + Math.cos(a) * R, y = WY + WD / 2 + Math.sin(a) * R;
      add('box', x, y - 2, PIER, 1.7, 1.7, 1.7, [C.coral, C.lamp, C.teal, '#8a6fb8'][i % 4]);
      add('box', x, y - 0.2, PIER - 1.7, 0.4, 0.4, 0.2, C.lamp, { look: 'glow' });
    }
    for (const [x, w, c] of [[24, 7, C.coral], [62, 9, '#f8cd8e'], [76, 7, C.teal]]) { // 桟橋の小屋
      add('box', x, 2.7, PIER + 0.8, w, 3.2, 5, C.cream);
      add('gable', x, 5.9, PIER + 0.8, w + 1, 2, 6, c);
      add('box', x, 3.4, PIER - 1.8, w * 0.6, 1.4, 0.2, C.glass);
    }

    // --- 目印：灯台と岩の突堤 ---
    for (let x = 17; x < 42; x += 1.7) for (const z of [-1.6, 1.6]) {
      const k = r(2.4, 4);
      add('rock', x + r(-0.5, 0.5), -0.6, LIGHT + z + r(-0.6, 0.6), k, k * 0.75, k, pick(['#8d749c', '#a3849f', '#7a6592']), { rot: [0, r(0, 6), 0] });
    }
    for (let i = 0; i < 14; i++) {
      const a = r(0, 6.3), R = r(2, 6), k = r(3, 5.5);
      add('rock', 39 + Math.cos(a) * R, -0.8, LIGHT + Math.sin(a) * R, k, k * 0.7, k, pick(['#8d749c', '#a3849f', '#7a6592']), { rot: [0, r(0, 6), 0] });
    }
    let ly = 2, lw = 5.4;
    for (let i = 0; i < 6; i++) { add('taper', 39, ly, LIGHT, lw, 3.1, lw, i % 2 ? C.coral : C.cream); ly += 3.1; lw *= 0.88; }
    add('cylinder', 39, ly, LIGHT, 4.4, 0.4, 4.4, C.glass);
    add('cylinder', 39, ly + 0.4, LIGHT, 1.9, 2, 1.9, '#fff3c0', { look: 'blink' });
    add('cone', 39, ly + 2.4, LIGHT, 3.2, 1.9, 3.2, C.coral);

    // --- 海：ヨットと、光の粒 ---
    for (const [x, s, k] of [[40, 32, 1], [62, 84, 1.3], [34, 212, 0.9], [74, 248, 1.4], [46, 296, 1.1], [58, 420, 1.2], [30, 462, 0.8], [96, 330, 1.5]]) {
      const c = pick([C.cream, C.cream, C.coral]);
      add('box', x, 0.1, s, 4.6 * k, 0.8 * k, 1.5 * k, C.cream);
      add('box', x, 0.9 * k, s, 0.14, 7 * k, 0.14, C.pole);
      add('sail', x + 0.15, 1.6 * k, s, 3 * k, 6 * k, 1, c);
      add('sail', x - 0.15, 1.6 * k, s, 2 * k, 4.8 * k, 1, C.coral, { rot: [0, Math.PI, 0] });
    }
    for (let i = 0; i < 520; i++) {
      const far = rnd() ** 1.8, x = SHORE + 5 + far * 120;
      add('box', x, 0.08, r(0, LOOP), r(0.8, 2.4) * (1 + far * 2.5), 0.04, r(0.16, 0.34) * (1 + far * 2), rnd() < 0.7 ? '#ffd9a0' : '#e7a6b4', { look: 'glow' });
    }

    // --- 道の上の電球の飾り（低い所で 8 m） ---
    for (const s of [90, 102, 114, 126, 398, 410, 422]) {
      const X = 7.4, top = 9.6, sag = 1.5, n = 10, y = (x) => top - sag * (1 - (x / X) ** 2);
      for (const side of [-1, 1]) add('box', side * X, 0.2, s, 0.18, top - 0.1, 0.18, C.pole);
      for (let i = 0; i < n; i++) {
        const x0 = -X + (i * 2 * X) / n, x1 = x0 + (2 * X) / n, dy = y(x1) - y(x0), xm = (x0 + x1) / 2;
        add('box', xm, y(xm), s, Math.hypot(x1 - x0, dy), 0.05, 0.05, C.pole, { rot: [0, 0, Math.atan2(dy, x1 - x0)] });
        add('bulb', xm, y(xm) - 0.36, s, 0.36, 0.36, 0.36, C.lamp, { look: 'glow' });
      }
    }
  },

  far({ far }) {
    // 海：遠いほど空の色に近づく帯。いちばん奥は目の高さまで立てて、水平線のすき間をふさぐ
    const R = 376, X0 = 12;
    const bands = [[X0, '#4f8fae'], [30, '#5f86b4'], [46, '#7580b8'], [68, '#9180b6'], [100, '#b485ae'], [150, '#d28fa2'], [225, '#e89d95'], [300, '#f2a98d']];
    const ring = (r0, r1) => {
      const out = [], n = 40, at = (rad, u) => { // u: 正面 0 → 真後ろ寄り 1
        const from = Math.asin(Math.min(1, X0 / rad)), a = from + (2.4 - from) * u;
        return [Math.sin(a) * rad, 0, -Math.cos(a) * rad];
      };
      for (let i = 0; i < n; i++) {
        const a = at(r0, i / n), b = at(r0, (i + 1) / n), c = at(r1, (i + 1) / n), d = at(r1, i / n);
        out.push(...a, ...b, ...c, ...a, ...c, ...d);
      }
      return soup(out);
    };
    bands.forEach(([r0, color], i) => far(ring(r0, bands[i + 1]?.[0] ?? R), { color, x: 0, y: 0, z: 0 }));
    const wall = [], a0 = Math.asin(X0 / R), P = (a, y) => [Math.sin(a) * R, y, -Math.cos(a) * R];
    for (let i = 0; i < 40; i++) {
      const a = a0 + (i / 40) * 1.6, b = a0 + ((i + 1) / 40) * 1.6;
      wall.push(...P(a, 0), ...P(b, 0), ...P(b, 4.6), ...P(a, 0), ...P(b, 4.6), ...P(a, 4.6));
    }
    far(soup(wall), { color: '#f2a98d', z: 0 });

    // 太陽とにじみ
    const SUN = { x: 36, y: 33 };
    far(new THREE.CircleGeometry(33, 48), { ...SUN, z: -369, color: '#fff2c4' });
    far(new THREE.CircleGeometry(47, 48), { ...SUN, z: -368, color: '#ffdf9a', opacity: 0.28 });
    far(new THREE.CircleGeometry(70, 48), { ...SUN, z: -367, color: '#ffc98a', opacity: 0.2 });

    // 横に長い雲。両はしは丸い
    const cloud = (x, y, w, h, color, z = -364) => {
      const s = new THREE.Shape(), k = h / 2;
      s.absarc(w / 2 - k, 0, k, -Math.PI / 2, Math.PI / 2); s.absarc(-w / 2 + k, 0, k, Math.PI / 2, Math.PI * 1.5);
      far(new THREE.ShapeGeometry(s, 8), { x, y, z, color });
    };
    cloud(70, 24, 78, 4, '#fba878'); cloud(18, 34, 46, 3, '#fbb07c');
    cloud(150, 62, 120, 7, '#f59a86'); cloud(190, 70, 80, 6, '#f8ab8c', -363);
    cloud(-120, 74, 130, 7, '#e98890'); cloud(-90, 82, 64, 6, '#f09a92', -363);
    cloud(210, 116, 110, 5, '#cf7aa0'); cloud(-190, 122, 110, 5, '#c4729f');

    // 岬と、街の後ろの丘
    const hills = (points, color, z) => far(new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)))), { color, z });
    hills([[120, 0], [150, 7], [176, 10], [200, 19], [232, 23], [262, 34], [330, 40], [420, 30], [420, 0]], '#d9828c', -352);
    hills([[-420, 0], [-420, 62], [-330, 70], [-250, 48], [-196, 52], [-130, 30], [-84, 26], [-40, 8], [-22, 0]], '#ef9c80', -356);
    hills([[-420, 0], [-420, 34], [-300, 44], [-220, 26], [-150, 30], [-96, 12], [-60, 0]], '#dc8488', -350);
  },
};
