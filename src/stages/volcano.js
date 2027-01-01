import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { road as bent } from '../bend.js';

// 火山の中：煮える溶岩湖の上を、玄武岩（六角の柱）の土手道が走る。頭上は火口がひらき、灰の雲と稲妻。
// 1周の並び（s メートル）。見せ場は、いつもカーブの外側（走る人の正面に来る側）に置く
//     0〜 60  右カーブ。左に柱状の岩の林、右は湖
//    88〜162  左カーブ。右に ① 溶岩の滝の大岩壁
//   150〜208  ② 巨大な化石。左に頭、道の上にあばら骨のアーチ
//   226〜292  右カーブ。左に ③ 結晶の洞くつの口
//   296〜362  ④ 傾いた採掘場。左に足場とレール、右からクレーンが道をまたぐ
//   384〜472  左カーブ。⑤ 細い岩の橋と、湖に立つ黒い尖塔
// 景色の溶岩は暗い赤〜深いオレンジまで。白に近い黄色は、降ってくる物（volcano/lava-view.js）のために使わない
// 正面の噴火口の丘・噴煙・噴石は lava-view.js が描く。ここでは正面の空（x=-55〜55）をあけておく。
// 溶岩流の岩が |x| 7.5〜14 に出るので、その帯には低い岩だけを置く
const HAZE = '#6e3448', LAKE = -7;
const ROCK = ['#5a4754', '#64505f', '#514049', '#6b5563'], SIDE = ['#4a3845', '#52404d', '#42323e', '#594552'], LEDGE = ['#6a5563', '#5f4c5a', '#73606c'];
const HOT = '#a82a0c', WARM = '#5e2320', EMBER = '#ff6d1c';
const BONE = ['#cdb8a2', '#bda58f', '#dac8b2'], BONED = '#8d7466';
const WOOD = ['#8a6248', '#7a5540', '#9a7053'], RUST = ['#9c4f34', '#83402c', '#b0623f'], IRON = '#7d6a6c';
const TEAL = ['#8fe6d8', '#38bfae', '#1a8485', '#135a62'];

const TAU = Math.PI * 2;
const mix = (a, b, t) => a + (b - a) * t;
const step01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const hash = (a, b = 0) => { let h = Math.imul(a, 374761393) ^ Math.imul(b + 91, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
// 決まった並びのでこぼこ（-1〜1）。s は1周でつながる（cell は 480 の約数）
function noise(x, s, cell) {
  const n = 480 / cell, X = x / cell, S = (((s % 480) + 480) % 480) / cell, ix = Math.floor(X), is = Math.floor(S), f = (t) => t * t * (3 - 2 * t);
  const u = f(X - ix), v = f(S - is), at = (a, b) => hash(ix + a, (is + b) % n);
  return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v) * 2 - 1;
}

// ① 岩壁の正面。遠くから道ぎわへ斜めに寄ってくるので、走る人のほうを向く
const cliffFront = (s) => (s < 142 ? mix(52, 19, step01(80, 142, s) * 0.35 + 0.65 * Math.min(1, Math.max(0, (s - 86) / 56))) : 19);
// 溶岩の滝：岩壁の s、幅、落ち口の高さ
const FALLS = [[93, 5.5, 25], [101, 3, 31], [109, 7, 34], [118.5, 3.4, 27], [126, 5.6, 36], [135, 3, 24], [143, 4.2, 30], [153, 2.6, 21]].map(([s, w, top]) => {
  const x = cliffFront(s), dx = cliffFront(s + 2) - cliffFront(s - 2), l = Math.hypot(dx, 4); // 壁に沿う向き (dx, 4)
  return { x, s, w, top, along: [dx / l, 4 / l], out: [-4 / l, dx / l] };
});
// ③ 洞くつの口：道のほうへ向ける
const CAVE = { x: -25.5, s: 262, yaw: 0.62 };

export const volcano = {
  id: 'volcano', name: '火山の中', dark: true,
  path: { x: [[14.5, 1.2], [9.8, 4.2], [2.2, 4]], y: [7, 4.1] },
  sky: [[0, HAZE], [0.05, '#8a3f49'], [0.13, '#a5524c'], [0.24, '#7c4a57'], [0.4, '#574259'], [1, '#4a4259']],
  fog: [HAZE, 62, 172],
  road: { ground: null, asphalt: '#6f6472', line: '#e6dcd8', center: '#c9954c' },
  light: { hemi: ['#e9dcee', '#d0785c', 2.15], sun: ['#ffe0c8', 2.4, [-14, 27, 5]] },
  traffic: '#5f86a8',

  build({ put, shape, rnd, LOOP, ROAD, clear }) {
    const r = (a, b) => a + (b - a) * rnd(), pick = (l) => l[Math.floor(rnd() * l.length)], wrap = (s) => ((s % LOOP) + LOOP) % LOOP;
    const block = (x, y, s, w, h, d, color, look, rot) => put('box', { x, y, s, w, h, d, color, look, rot });

    // ---------- 三角形を、場所と色ごとに集める。点は [x, y, s] ----------
    const heaps = new Map();
    const tri = (a, b, c, color, look = 'lit') => {
      const n = Math.floor((a[2] + b[2] + c[2]) / 3 / 60), key = `${n}|${color}|${look}`;
      if (!heaps.has(key)) heaps.set(key, []);
      const l = heaps.get(key);
      for (const [x, y, s] of [a, b, c]) l.push(x, y, n * 60 + 30 - s);
    };
    // 中心 o から見て外を向く三角形・四角形
    const face = (o, a, b, c, color, look) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = a[2] - b[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = a[2] - c[2];
      const d = (uy * vz - uz * vy) * (a[0] - o[0]) + (uz * vx - ux * vz) * (a[1] - o[1]) + (ux * vy - uy * vx) * (o[2] - a[2]);
      if (d < 0) tri(a, c, b, color, look); else tri(a, b, c, color, look);
    };
    const quad = (o, a, b, c, d, color, look) => { face(o, a, b, c, color, look); face(o, a, c, d, color, look); };
    const flush = () => { let i = 0; for (const [key, points] of heaps) {
      const [n, color, look] = key.split('|'), g = new THREE.BufferGeometry(), name = `heap${i++}`;
      g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.computeVertexNormals();
      shape(name, g); put(name, { x: 0, y: 0, s: n * 60 + 30, w: 1, h: 1, d: 1, color, look });
    } };
    const mid = (l) => l.reduce((m, p) => [m[0] + p[0] / l.length, m[1] + p[1] / l.length, m[2] + p[2] / l.length], [0, 0, 0]);
    // 輪を順につないだ形。paint(段, 面) が色
    const loft = (rings, paint, look, { from = false, to = true } = {}) => {
      const mids = rings.map(mid);
      for (let k = 0; k < rings.length - 1; k++) {
        const A = rings[k], B = rings[k + 1], n = A.length, o = mid([mids[k], mids[k + 1]]);
        for (let i = 0; i < n; i++) quad(o, A[i], A[(i + 1) % n], B[(i + 1) % n], B[i], paint(k, i), look);
      }
      const cap = (R, o, k) => { for (let i = 1; i < R.length - 1; i++) face(o, R[0], R[i], R[i + 1], paint(k, 0), look); };
      if (from) cap(rings[0], mids[1], 0);
      if (to) cap(rings.at(-1), mids.at(-2), rings.length - 2);
    };
    // 2点をつなぐ角材
    const beam = (a, b, w, color, look, n = 4) => {
      const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d), t = d.map((v) => v / l), up = Math.abs(t[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
      const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], unit = (p) => { const m = Math.hypot(...p); return p.map((v) => v / m); };
      const u = unit(cross(t, up)), v = cross(t, u), ring = (p, k) => Array.from({ length: n }, (_, i) => { const q = (i + 0.5) / n * TAU, c = Math.cos(q) * k * 0.7, e = Math.sin(q) * k * 0.7; return [p[0] + u[0] * c + v[0] * e, p[1] + u[1] * c + v[1] * e, p[2] + u[2] * c + v[2] * e]; });
      loft([ring(a, w), ring(b, w)], () => color, look, { to: false });
    };
    // 太さの変わる曲がった骨・角
    const bone = (points, widths, color, n = 5) => {
      const rings = points.map((p, i) => {
        const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], t = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...t), ref = Math.abs(t[2] / l) > 0.8 ? [1, 0, 0] : [0, 0, 1];
        const cr = (q, w) => [q[1] * w[2] - q[2] * w[1], q[2] * w[0] - q[0] * w[2], q[0] * w[1] - q[1] * w[0]], u = cr(t, ref), m = Math.hypot(...u), U = u.map((v) => v / m), V = cr(t.map((v) => v / l), U);
        return Array.from({ length: n }, (_, k) => { const q = k / n * TAU, c = Math.cos(q) * widths[i], e = Math.sin(q) * widths[i]; return [p[0] + U[0] * c + V[0] * e, p[1] + U[1] * c + V[1] * e, p[2] + U[2] * c + V[2] * e]; });
      });
      loft(rings, typeof color === 'function' ? color : () => color, 'lit', { from: true });
    };
    // 向きを変えた置き場所：lx 右、ly 上、lz は走ってくる車のほう
    const frame = (X, Y, S, yaw, k = 1, pitch = 0) => (lx, ly, lz) => {
      const y = ly * Math.cos(pitch) - lz * Math.sin(pitch), z = ly * Math.sin(pitch) + lz * Math.cos(pitch);
      return [X + k * (lx * Math.cos(yaw) + z * Math.sin(yaw)), Y + k * y, S - k * (z * Math.cos(yaw) - lx * Math.sin(yaw))];
    };
    const any = (l, a, b) => l[Math.floor(hash(a, b) * l.length)];

    // ---------- 六角の柱でできた地形 ----------
    const bridge = (s) => step01(378, 388, s) * (1 - step01(466, 476, s));
    const BUTTES = [ // 湖に浮かぶ島 [x, s, 半径, 高さ]
      [-46, 86, 11, 13], [-64, 128, 15, 21], [-38, 186, 8, 8], [-70, 214, 14, 24], [40, 26, 9, 10], [62, 58, 14, 19], [34, 196, 8, 9], [58, 226, 15, 20], [40, 262, 9, 11], [66, 292, 13, 25], [38, 306, 7, 6], [60, 344, 13, 17], [-60, 352, 13, 18], [-74, 20, 14, 26], [-66, 440, 11, 14], [72, 440, 13, 22], [-44, 470, 9, 9], [-30, 128, 5, 3],
    ];
    const cave = (x, s) => { const dx = x - CAVE.x, ds = CAVE.s - s; return [dx * Math.cos(CAVE.yaw) - ds * Math.sin(CAVE.yaw), dx * Math.sin(CAVE.yaw) + ds * Math.cos(CAVE.yaw)]; }; // [lx, lz]
    function height(x, s, R, id) { // null は湖
      const a = Math.abs(x), side = x < 0 ? -1 : 1, u = a - ROAD, t = hash(id, 5), b = bridge(s);
      let y = -99;
      const shore = 7.4 + noise(x + side * 40, s, 20) * 2.6;
      if (b < 0.5 && u < shore) y = u < 2.7 ? -0.08 - t * 0.12 : -0.5 - (u - 2.7) * 1.05 - t * 1.5;
      if (side > 0 && s > 80 && s < 164) { // ① 大岩壁
        const d = a - cliffFront(s), end = step01(164, 157, s);
        if (d > -5 && d < 34 && s > 88 + Math.max(0, 40 - a) * 0.1) {
          let h = d < 0 ? 1 + t * 3 + (d + 5) * 0.7 : 27 + Math.min(d, 14) * 0.7 + noise(x, s, 12) * 7 + t * 3.5;
          for (const f of FALLS) { const p = (x - f.x) * f.along[0] + (s - f.s) * f.along[1], q = (x - f.x) * f.out[0] + (s - f.s) * f.out[1]; if (Math.abs(p) < f.w / 2 + R * 0.6 && q < 14) { h = q > 0.8 - R ? -99 : f.top - 0.6; break; } if (d >= 0 && Math.abs(p) < f.w / 2 + R * 2.6) h = Math.max(h, f.top + 2.5 + t * 5); }
          y = Math.max(y, d < 0 ? h : h * mix(0.3, 1, end));
        }
      }
      if (side < 0 && (s < 60 || s > 474)) { const S = s > 474 ? s - 480 : s, n = noise(x, s, 10) * 0.6 + noise(x + 9, s, 24), e = step01(-6, 8, S) * (1 - step01(44, 58, S)) * step01(14, 27, a) * (1 - step01(34, 44, a)); if (n > -0.3) y = Math.max(y, -6 + e * (15 + n * 13 + t * 3)); } // 柱の林
      if (side < 0 && s > 222 && s < 304) { // ③ 洞くつを抱く岩
        const [lx, lz] = cave(x, s), w = Math.abs(lx);
        if (w < 25 && lz < 2 && lz > -30) {
          const inside = w < 9.4 && lz > -15;
          const h = inside ? -0.9 - t * 0.3 : (w > 9.4 && lz > -4 ? 9 + t * 3 - (w - 9) * 0.5 : 19 + t * 3 + noise(x, s, 12) * 4 - w * 0.35);
          y = Math.max(y, h);
        }
        if (w < 12 && lz >= 2 && lz < 13) y = Math.max(y, -1.2 - t * 0.6); // 口の前の広場
      }
      if (side < 0 && s > 292 && s < 350) { // ④ 段々に切り出した採掘場
        const d = a - 15 - Math.max(0, s - 322) * 0.45, e = s < 298 || s > 346 ? 0 : 1;
        if (d > 0 && d < 30 && e) y = Math.max(y, [0.6, 5, 10.5, 16, 21][Math.min(4, Math.floor(d / 5.2))] + (s - 320) * -0.05 + t * 0.35);
      }
      for (const [bx, bs, br, bh] of BUTTES) { let ds = s - bs; if (ds > 240) ds -= 480; if (ds < -240) ds += 480; const d = Math.hypot(x - bx, ds) / br; if (d < 1) y = Math.max(y, LAKE + (bh + 7) * (1 - d ** 3) * (0.72 + t * 0.4)); }
      if (y < LAKE + 0.4) return null;
      const near = a - R - 0.7;
      if (y > 0.9 && (near < clear(s, side) || a - R < 13)) y = Math.min(y, near < ROAD + 1 ? 0 : 0.9); // カーブの先と、溶岩流の岩が出る帯をふさがない
      return y;
    }
    const hexes = (R, x0, x1) => {
      const W = Math.sqrt(3) * R, rows = Math.round(LOOP / (R * 1.5)), half = Math.ceil(x1 / W), map = new Map(), key = (i, j) => `${i},${((j % rows) + rows) % rows}`;
      const at = (i, j) => (i + (((j % 2) + 2) % 2) * 0.5) * W;
      for (let j = 0; j < rows; j++) for (let i = -half; i <= half; i++) { const x = at(i, j), a = Math.abs(x); if (a < x0 || a > x1) continue; const h = height(x, j * R * 1.5, R, i * 1000 + j); if (h != null) map.set(key(i, j), h); }
      for (const [k, h] of map) {
        const [i, j] = k.split(',').map(Number), x = at(i, j), s = j * R * 1.5 + R * 0.75, id = i * 1000 + j, a = Math.abs(x), odd = j % 2;
        const P = (q, y) => { const g = (q + 0.5) * Math.PI / 3; return [x + Math.cos(g) * R, y, s + Math.sin(g) * R]; }; // 角
        const low = a - ROAD < 2.8 + R && h < 0.1, top = any(low || hash(id, 3) < 0.22 ? LEDGE : ROCK, id, 1), o = [x, h - 1, s];
        const T = Array.from({ length: 6 }, (_, q) => P(q, h)); for (let q = 1; q < 5; q++) face(o, T[0], T[q], T[q + 1], top);
        // 隣（角 q-1 と q の間）：東から反時計回り
        const near = [[i + 1, j], [i + odd, j + 1], [i - 1 + odd, j + 1], [i - 1, j], [i - 1 + odd, j - 1], [i + odd, j - 1]];
        near.forEach(([ni, nj], q) => {
          const nh = map.get(key(ni, nj)), base = nh ?? LAKE - 0.2; if (base >= h - 0.02) return;
          const e = (q + 5) % 6, A = P(e, 0), B = P(q, 0), wall = (y0, y1, c, look) => quad([x, (y0 + y1) / 2, s], [A[0], y0, A[2]], [B[0], y0, B[2]], [B[0], y1, B[2]], [A[0], y1, A[2]], c, look);
          let y = base;
          if (nh == null) { const g = LAKE + 0.35 + hash(id, q) * 0.5; if (g < h) { wall(y, g, HOT, 'glow'); y = g; } const w = Math.min(h, g + 1 + hash(id, q + 9) * 1.4); wall(y, w, WARM); y = w; }
          if (h - y > 0.02) wall(y, h, any(SIDE, id, q));
        });
      }
    };
    hexes(1.6, ROAD + 0.35, 27); hexes(3.2, 27.5, 86);

    // ---------- 道ぎわ：割れ目が光る岩を 8 m ごと、杭と鎖を 4 m ごと ----------
    {
      const chunk = (f, dx) => { // 割れた岩の片方。上で寄り合い、下に光る割れ目がのぞく
        const P = (x, y, z) => [x + dx, y, z], a = [P(-0.5 * f, 0, -0.62), P(0.36 * f, 0, -0.5), P(0.36 * f, 0, 0.52), P(-0.44 * f, 0, 0.6)], b = [P(-0.3 * f, 0.7, -0.34), P(0.43 * f, 1, -0.3), P(0.44 * f, 0.9, 0.3), P(-0.26 * f, 0.56, 0.36)];
        const out = []; for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; out.push(a[i], a[k], b[k], a[i], b[k], b[i]); } out.push(b[0], b[1], b[2], b[0], b[2], b[3]);
        const o = [dx, 0.4, 0], v = []; for (let i = 0; i < out.length; i += 3) { const [p, q, w] = out.slice(i, i + 3), n = new THREE.Vector3(q[0] - p[0], q[1] - p[1], q[2] - p[2]).cross(new THREE.Vector3(w[0] - p[0], w[1] - p[1], w[2] - p[2])); v.push(...(n.dot(new THREE.Vector3(p[0] - o[0], p[1] - o[1], p[2] - o[2])) < 0 ? [p, w, q] : [p, q, w]).flat()); }
        const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3)); g.computeVertexNormals(); return g;
      };
      shape('split', mergeGeometries([chunk(1, -0.5), chunk(-1, 0.5)]));
      for (const side of [-1, 1]) {
        for (let s = 4; s < LOOP; s += 8) {
          const thin = bridge(s) > 0.3, k = thin ? 0.62 : r(0.9, 1.15), x = side * (ROAD + (thin ? 0.72 : r(1.5, 2.1))), rot = [0, r(-0.35, 0.35) + 0.5 * side, 0];
          put('split', { x, y: -0.12, s, w: k * (thin ? 0.8 : 1.15), h: k * r(0.95, 1.05), d: k * 1.25, color: pick(ROCK), rot });
          block(x, -0.1, s, 0.24 * k, 0.5 * k, 1.12 * k, EMBER, 'glow', rot);
          if (!thin) block(x - side * 0.1, -0.09, s + r(-0.4, 0.4), 1.7 * k, 0.1, 0.16, '#d8480f', 'glow', [0, rot[1] + 0.5, 0]);
        }
        for (let s = 2, n = 0; s < LOOP; s += 4, n++) {
          const x = side * (ROAD + 0.42), q = hash(n, side + 7), gone = hash(Math.floor(n / 4), side + 3) < 0.28; // 16 m ごとに、まるごと無い所
          if (gone && q < 0.6) continue;
          const tilt = q < 0.3 ? r(-0.5, 0.5) : r(-0.06, 0.06);
          block(x, -0.1, s, 0.17, 1.12, 0.17, '#5d474b', 'lit', [tilt, 0, side * -Math.abs(tilt) * 0.5]);
          block(x, 0.66, s, 0.25, 0.12, 0.25, RUST[n % 3], 'lit', [tilt, 0, 0]);
          if (gone || q > 0.86) continue;
          const cut = q > 0.7 ? 2 : 5; // 途中で切れた鎖は、地面へたれる
          for (let i = 0; i < cut; i++) { const f0 = i / 5, f1 = (i + 1) / 5, y = (f) => (cut < 5 ? 0.78 - f * 1.7 : 0.78 - 1.5 * f * (1 - f)), y0 = y(f0), y1 = y(f1); block(x, (y0 + y1) / 2 - 0.05, s + (f0 + f1) * 2, i % 2 ? 0.13 : 0.06, i % 2 ? 0.06 : 0.13, 0.84, RUST[(i + n) % 2], 'lit', [Math.atan2(y1 - y0, 0.8), 0, 0]); }
        }
      }
      // 路面：六角の石畳のかすかな濃淡と、細いひび
      shape('hexflat', new THREE.CircleGeometry(1, 6).rotateX(-Math.PI / 2));
      for (let i = 0; i < 190; i++) { const w = r(0.8, 1.5); put('hexflat', { x: r(-ROAD + 1.7, ROAD - 1.7), y: 0.008, s: r(0, LOOP), w, h: 1, d: w, color: pick(['#766b79', '#685d6b', '#736674']), look: 'floor', part: 'road', rot: [0, 0, 0] }); }
      for (let i = 0; i < 70; i++) { const s = r(0, LOOP), side = rnd() < 0.5 ? -1 : 1; for (let k = 0, x = side * ROAD, z = s; k < 3; k++) { const l = r(0.6, 1.1), t = r(-0.7, 0.7); put('hexflat', { x: x - side * l * 0.4, y: 0.012, s: z, w: l * 0.55, h: 1, d: 0.05, color: '#4a3c48', look: 'floor', part: 'road', rot: [0, t, 0] }); x -= side * l * 0.8; z += Math.sin(t) * l * side * -0.8; } }
    }

    // ---------- ② 巨大な化石 ----------
    {
      const tone = (k, i) => BONE[(k + i) % 3], spineY = (s) => 17 + 2.4 * Math.sin((s - 158) / 50 * Math.PI), X = (s) => (Math.max(14.6, clear(s, 1) + 1.6) - Math.max(14.6, clear(s, -1) + 1.6)) / 2 * 0.8;
      for (let s = 164, n = 0; s <= 206; s += 6, n++) for (const side of [-1, 1]) {
        const foot = Math.max(14.6, clear(s - 2, side) + 1.6, clear(s + 2, side) + 1.6), H = spineY(s), broken = n === 5 && side > 0, pts = [], ws = [], x0 = X(s);
        for (let i = 0; i <= 9; i++) {
          const f = i / 9; if (broken && f > 0.55) break;
          const q = f * Math.PI * 0.62, wx = Math.sin(q) / Math.sin(Math.PI * 0.5), bulge = foot + 2.2;
          pts.push([mix(x0, side * (f < 0.8 ? bulge : mix(bulge, foot, (f - 0.8) / 0.2)), Math.min(1, wx)), H + 0.4 - (H + 3.4) * (1 - Math.cos(q)) / (1 - Math.cos(Math.PI * 0.62)), s - Math.sin(f * Math.PI) * 1.8]);
          ws.push(mix(0.85, 0.5, f) * (i === 0 ? 0.7 : 1));
        }
        bone(pts, ws, tone, 5);
      }
      const joint = (o, n) => { // 背骨のひとつ。上にとげ
        const R = [[], [], []]; for (const [a, b] of [[-1, -0.9], [1, -0.9], [1.25, 0.2], [0.5, 1.1], [-0.5, 1.1], [-1.25, 0.2]]) { R[0].push(o(a, b, -1)); R[1].push(o(a * 0.8, b * 0.8, 0)); R[2].push(o(a, b, 1)); }
        loft(R, tone, 'lit', { from: true });
        const T = [o(-0.28, 0.9, 0.8), o(0.28, 0.9, 0.8), o(0.28, 0.9, -0.8), o(-0.28, 0.9, -0.8)], tip = o(0, 3.1 + (n % 2) * 0.5, -1); for (let i = 0; i < 4; i++) face(o(0, 1.5, 0), T[i], T[(i + 1) % 4], tip, BONE[i % 3]);
      };
      for (let s = 163, n = 0; s < 216; s += 2.7, n++) { const g = step01(206, 216, s); joint(frame(X(s), spineY(s) - g * 3, s, 0, 1.15 - 0.3 * g), n); }
      { // 首：背骨の手前から、左の頭へ弧をかいて下りる
        const A = [X(163), spineY(163), 161], B = [-8, 21, 146], D = [-33.6, 17, 156], E = [-33.4, 3.6, 143], at = (f) => [0, 1, 2].map((i) => (1 - f) ** 3 * A[i] + 3 * f * (1 - f) ** 2 * B[i] + 3 * f * f * (1 - f) * D[i] + f ** 3 * E[i]);
        bone(Array.from({ length: 13 }, (_, i) => at(i / 12)), Array(13).fill(0.55), BONED, 4);
        for (let n = 0; n < 14; n++) { const f = (n + 0.5) / 14, p = at(f), q = at(f + 0.02), h = Math.hypot(q[0] - p[0], q[2] - p[2]); joint(frame(p[0], p[1], p[2], Math.atan2(q[0] - p[0], p[2] - q[2]), 1.12 - f * 0.1, Math.atan2(p[1] - q[1], h)), n); }
      }
      // 頭：口をあけ、目の奥に熾火
      const P = frame(-29, -3.4, 136, 0.62, 1.85, 0.08), ring = (z, w, y0, y1) => [[0.55, 0], [1, 0.35], [0.92, 0.7], [0.5, 1], [-0.5, 1], [-0.92, 0.7], [-1, 0.35], [-0.55, 0]].map(([a, b]) => P(a * w, mix(y0, y1, b), z));
      loft([ring(-4.4, 1.7, 2.6, 4.8), ring(-2.6, 3, 2.1, 6.1), ring(0, 3.2, 2.3, 6.2), ring(1.4, 2.5, 2.4, 5.1), ring(4.4, 1.75, 2.4, 4.1), ring(7, 1.25, 2.4, 3.6), ring(8.3, 0.7, 2.5, 3.1)], tone, 'lit', { from: true });
      loft([ring(-2.6, 2.6, 0.2, 2), ring(0, 2.4, -0.5, 0.9), ring(4, 1.6, -0.9, 0.1), ring(7, 0.9, -0.9, -0.1)], (k, i) => (i % 3 ? BONE[1] : BONED), 'lit', { from: true });
      for (const a of [-1, 1]) {
        const eye = (R, z, c, look) => { const o = P(a * 0.5, 4, 0), e = Array.from({ length: 7 }, (_, i) => { const q = i / 7 * TAU; return P(a * (2.75 + z - Math.cos(q) * R * 0.42), 4.55 + Math.sin(q) * R * 0.85, 1.05 + Math.cos(q) * R * 0.95 + z); }); for (let i = 1; i < 6; i++) face(o, e[0], e[i], e[i + 1], c, look); };
        eye(1.25, 0.32, '#22131a', 'glow'); eye(0.52, 0.42, '#e2500f', 'glow');
        for (let i = 0; i < 6; i++) { const z = 1.9 + i, w = mix(2.2, 1.05, i / 5.4), l = i % 2 ? 1 : 1.5; for (const [y, d] of [[2.55, -l], [0, l * 0.75]]) { const k = y ? w : w * 0.76, b = [P(a * (k - 0.26), y, z - 0.3), P(a * (k + 0.12), y, z - 0.3), P(a * (k + 0.12), y, z + 0.3), P(a * (k - 0.26), y, z + 0.3)], t = P(a * k, y + d, z); for (let q = 0; q < 4; q++) face(P(a * k, y + d * 0.3, z), b[q], b[(q + 1) % 4], t, '#eadfce'); } }
        bone([P(a * 2, 5.4, -1.8), P(a * 3.6, 6.8, -3.2), P(a * 4.6, 7.4, -5.4), P(a * 4.8, 7.2, -7.6)], [1.3, 1, 0.65, 0.08], (k) => (k ? BONED : BONE[1])); // 角
        eye(0, 0, '#22131a', 'glow');
        { const o = P(0, 3, 6), e = [P(a * 0.45, 3.62, 6.6), P(a * 0.9, 3.3, 6.9), P(a * 0.62, 3.2, 7.75)]; face(o, ...e.map((p) => [p[0], p[1] + 0.12, p[2] - 0.1]), '#22131a', 'glow'); }
      }
    }

    // ---------- ③ 結晶の洞くつの口 ----------
    const LIGHT = new THREE.Vector3(-0.35, 0.75, 0.56);
    const crystal = (P, h, w, lean, turn) => { // P(x,y,z) の足もとから、傾けて生やす
      const sx = Math.sin(lean) * Math.cos(turn), sz = Math.sin(lean) * Math.sin(turn), cy = Math.cos(lean), ring = (f, k) => Array.from({ length: 6 }, (_, i) => { const q = i / 6 * TAU + turn; return P(sx * h * f + Math.cos(q) * w * k, cy * h * f, sz * h * f + Math.sin(q) * w * k); });
      const A = ring(-0.05, 0.75), B = ring(0.74, 1), tip = P(sx * h, cy * h, sz * h), tone = (a, b, c, o) => { const n = new THREE.Vector3(b[0] - a[0], b[1] - a[1], a[2] - b[2]).cross(new THREE.Vector3(c[0] - a[0], c[1] - a[1], a[2] - c[2])).normalize(); if (n.dot(new THREE.Vector3(a[0] - o[0], a[1] - o[1], o[2] - a[2])) < 0) n.negate(); const d = n.dot(LIGHT); return TEAL[d > 0.55 ? 0 : d > 0.05 ? 1 : 2]; };
      const o = P(sx * h * 0.4, cy * h * 0.4, sz * h * 0.4);
      for (let i = 0; i < 6; i++) { const k = (i + 1) % 6; quad(o, A[i], A[k], B[k], B[i], tone(A[i], A[k], B[k], o), 'glow'); face(o, B[i], B[k], tip, tone(B[i], B[k], tip, o), 'glow'); }
    };
    {
      const C = frame(CAVE.x, -0.6, CAVE.s, CAVE.yaw), n = 13, ring = (w, h, z, rough, seed) => Array.from({ length: n }, (_, i) => { const q = Math.PI * i / (n - 1), k = 1 + (hash(i, seed) - 0.5) * rough; return C(-Math.cos(q) * w * k, Math.max(-1.5, Math.sin(q) ** 0.8 * h * k - (i % (n - 1) ? 0 : 1.5)), z + (hash(i, seed + 1) - 0.5) * rough * 5); });
      const strip = (A, B, o, color, look, flip) => { for (let i = 0; i < n - 1; i++) { const m = mid([A[i], A[i + 1], B[i], B[i + 1]]), c = flip ? [2 * m[0] - o[0], 2 * m[1] - o[1], 2 * m[2] - o[2]] : o; quad(c, A[i], A[i + 1], B[i + 1], B[i], color(i), look); } };
      const lip = ring(7.2, 9.6, 0.6, 0.12, 21), brow = ring(9.6, 13, 2, 0.24, 31), crown = ring(13, 18, -2.5, 0.2, 41), back = ring(14, 20, -13, 0.12, 51), axis = C(0, 4, -5), deep = C(0, 5, -30);
      strip(lip, brow, deep, (i) => any(['#4d5a68', '#46505f', '#57616e'], i, 1)); strip(brow, crown, deep, (i) => any(ROCK, i, 2)); strip(crown, back, axis, (i) => any(SIDE, i, 3));
      const in1 = ring(6.4, 8.6, -4, 0.14, 61), in2 = ring(5.2, 7, -8.5, 0.16, 71), in3 = ring(3.4, 4.8, -13, 0.12, 81);
      strip(lip, in1, axis, (i) => any(['#1f3d49', '#234754', '#1b3541'], i, 4), 'glow', true); strip(in1, in2, axis, (i) => any(['#1a4f59', '#1e5b64', '#174652'], i, 5), 'glow', true); strip(in2, in3, axis, (i) => any(['#1f7276', '#258484'], i, 6), 'glow', true);
      for (let i = 1; i < n - 1; i++) face(deep, in3[0], in3[i], in3[i + 1], '#3faea4', 'glow');
      quad(C(0, -9, 0), C(-7, 0.05, 1), C(7, 0.05, 1), C(3.4, 0.1, -13), C(-3.4, 0.1, -13), '#1b5057', 'glow');
      const at = (x, y, z) => (a, b, c) => C(x + a, y + b, z + c);
      for (const [x, y, z, h, w, l, t] of [[-6.2, 0, 1.6, 7.5, 1.05, 0.34, 2.7], [-7.8, 0, 3, 5, 0.8, 0.55, 2.4], [-4.6, 0, 2.6, 3.8, 0.6, 0.2, 1.4], [6.4, 0, 1.4, 6.4, 0.95, 0.4, 0.5], [8, 0, 2.6, 4.2, 0.7, 0.62, 0.7], [5, 0, 2.8, 3, 0.5, 0.25, 1.2], [-3.4, 0, -4, 4.4, 0.6, 0.3, 0.4], [3.2, 0, -5, 3.8, 0.55, 0.3, 2.6], [-9.6, 11, -0.5, 6.4, 0.95, 0.7, 2.7], [-7.6, 13.4, -1, 4.6, 0.7, 0.35, 2.4], [9.8, 10.4, 0, 6, 0.9, 0.75, 0.5], [8, 13, -1, 4, 0.6, 0.4, 0.8], [1.5, 16, -1.6, 5.2, 0.8, 0.15, 0.2], [-1.2, 15.6, -1, 3.4, 0.6, 0.5, 2.8]]) crystal(at(x, y, z), h, w, l, t);
      for (const [x, h, w] of [[-3.6, 3.2, 0.5], [-1.2, 4.2, 0.6], [1.6, 2.8, 0.45], [3.8, 3.4, 0.5]]) crystal((a, b, c) => C(x + a, 9.3 - Math.abs(x) * 0.25 - b, -0.6 + c), h, w, 0.08, x); // 天井から下がる
      for (let i = 0; i < 16; i++) { const s = 226 + i * 4.4 + r(-1, 1), a = r(9.4, 12.5); crystal((x, y, z) => [-a + x, -0.8 + y, s - z], r(0.9, 1.9), r(0.22, 0.4), r(0, 0.5), r(0, 6)); } // 道ぎわの小さな群れ
    }

    // ---------- ④ 傾いた採掘場 ----------
    {
      const deck = (x0, x1, s0, s1, y, ty, tx, foot) => { // 傾いた足場：板・柱・筋交い
        const Y = (x, s) => y + (s - (s0 + s1) / 2) * ty + (x - (x0 + x1) / 2) * tx, n = Math.round((s1 - s0) / 1.5);
        for (let i = 0; i < n; i++) { if (hash(i, Math.round(y * 7)) < 0.12) continue; const s = mix(s0, s1, (i + 0.5) / n); beam([x0 - r(0, 0.5), Y(x0, s), s], [x1 + r(0, 0.5), Y(x1, s), s], 0.62, WOOD[i % 3], 'lit', 4); }
        const xs = [x0, x1], ss = [s0 + 0.6, (s0 + s1) / 2, s1 - 0.6];
        for (const x of xs) { ss.forEach((s, i) => { beam([x, foot, s], [x, Y(x, s) + 1.5, s], 0.36, WOOD[1]); if (i) beam([x, foot + 0.4, ss[i - 1]], [x, Y(x, s) - 0.3, s], 0.2, WOOD[2]); }); beam([x, Y(x, s0) + 1.35, s0], [x, Y(x, s1) + 1.35, s1], 0.2, WOOD[0]); }
        beam([x0, foot + 0.4, s0 + 0.6], [x1, Y(x1, s0) - 0.3, s0 + 0.6], 0.22, WOOD[2]); beam([x1, foot + 0.4, s0 + 0.6], [x0, Y(x0, s0) - 0.3, s0 + 0.6], 0.22, WOOD[2]);
      };
      deck(-21.5, -16.1, 300, 318, 7.4, 0.13, 0.05, 0.4); deck(-27, -21.3, 304, 322, 14.2, -0.16, -0.07, 5); deck(-32.5, -26.5, 312, 332, 20.5, 0.12, 0.08, 10);
      for (const [x, s, y0, y1] of [[-18.5, 299.4, 0.4, 7], [-24, 303, 6.5, 14.8]]) { for (const k of [-0.45, 0.45]) beam([x + k, y0, s - 1.4], [x + k, y1, s], 0.16, WOOD[0]); for (let i = 1; i < 9; i++) beam([x - 0.45, mix(y0, y1, i / 9), s - 1.4 * (1 - i / 9)], [x + 0.45, mix(y0, y1, i / 9), s - 1.4 * (1 - i / 9)], 0.13, WOOD[2]); }
      // レール：足場から落ち、右の湖では橋げたごと折れている
      const cart = (o, load) => { loft([[1, 0.75, 0.4], [1.25, 1.15, 1.9]].map(([w, d, y]) => [o(-w, y, -d * 1.4), o(w, y, -d * 1.4), o(w, y, d * 1.4), o(-w, y, d * 1.4)]), (k, i) => RUST[i % 3], 'lit', { to: false }); const c = o(0, 1.1, 0), T = [o(-1.1, 1.75, -1.4), o(1.1, 1.75, -1.4), o(1.1, 1.75, 1.4), o(-1.1, 1.75, 1.4)], p = o(0.1, 2.5, 0); for (let i = 0; i < 4; i++) face(c, T[i], T[(i + 1) % 4], p, load ? TEAL[1 + (i % 2)] : ROCK[i], load ? 'glow' : 'lit'); for (const a of [-0.85, 0.85]) for (const z of [-0.9, 0.9]) beam(o(a - 0.1, 0.36, z), o(a + 0.1, 0.36, z), 0.5, IRON, 'lit', 6); };
      const track = (pts) => { for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]]; for (const k of [-0.75, 0.75]) beam([a[0] + k, a[1] + 0.2, a[2]], [b[0] + k, b[1] + 0.2, b[2]], 0.17, '#a58a80'); const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), n = Math.round(l / 1.3); for (let q = 0; q < n; q++) { const f = (q + 0.5) / n, p = [mix(a[0], b[0], f), mix(a[1], b[1], f), mix(a[2], b[2], f)]; beam([p[0] - 1.25, p[1], p[2]], [p[0] + 1.25, p[1], p[2]], 0.28, WOOD[q % 3]); } } };
      track([[-18.8, 6.6, 300], [-18.8, 8.8, 318], [-19.1, 9.3, 325], [-20, 7, 330]]); cart(frame(-18.8, 7.9, 310, 0, 1, 0.12), true);
      track([[24, 5.2, 300], [22.5, 5.4, 312], [21, 4.6, 322], [20, 1.4, 329], [19.6, -4.5, 333]]); cart(frame(22.3, 5.4, 313.6, -0.1, 1, -0.03), false);
      for (const [x, s, y] of [[24, 301, 5], [22.6, 311, 5.2], [21, 321, 4.4]]) { for (const k of [-1, 1]) beam([x + k * 2.2, -7.2, s], [x + k * 0.9, y, s], 0.4, WOOD[1]); beam([x - 2, -5, s], [x + 1.2, y - 1, s], 0.22, WOOD[2]); beam([x + 2, -5, s], [x - 1.2, y - 1, s], 0.22, WOOD[2]); }
      // 錆びたクレーン：右に立ち、腕が道をまたぐ（いちばん低い所で 8.4 m）
      const S = 350, bx = 17.6, tx = 15.6, top = 16.5, legs = [[-1.5, -1.5], [1.5, -1.5], [1.5, 1.5], [-1.5, 1.5]], lv = (f) => legs.map(([a, b]) => [mix(bx, tx, f) + a * mix(1.25, 0.7, f), mix(-6, top, f), S + b * mix(1.25, 0.7, f)]);
      for (let k = 0; k < 6; k++) { const A = lv(k / 6), B = lv((k + 1) / 6); for (let i = 0; i < 4; i++) { beam(A[i], B[i], 0.42, RUST[k % 2]); beam(A[i], B[(i + 1) % 4], 0.2, RUST[2]); beam(B[i], B[(i + 1) % 4], 0.24, RUST[1]); } }
      const boom = (f) => [mix(20, -11.5, f), mix(17.6, 12.6, f), S]; // 下の弦のまん中
      for (let k = 0; k < 9; k++) { const p = boom(k / 9), q = boom((k + 1) / 9), h = 1.7 * (1 - k / 9) + 0.5, g = 1.7 * (1 - (k + 1) / 9) + 0.5; for (const z of [-0.8, 0.8]) { beam([p[0], p[1], S + z], [q[0], q[1], S + z], 0.32, RUST[0]); beam([p[0], p[1], S + z], [q[0], q[1] + g, S], 0.18, RUST[2]); } beam([p[0], p[1] + h, S], [q[0], q[1] + g, S], 0.32, RUST[1]); beam([p[0], p[1], S - 0.8], [p[0], p[1], S + 0.8], 0.2, RUST[2]); }
      { const o = frame(20.6, 15.4, S, 0); loft([[1.5, 0], [1.5, 2.6]].map(([w, y]) => [o(-w, y, -w), o(w, y, -w), o(w, y, w), o(-w, y, w)]), () => '#6d5458', 'lit', { from: true }); } // 重り
      { const o = frame(13, 14.4, S, 0); loft([[1.1, 0], [1.3, 2.4]].map(([w, y]) => [o(-w, y, -w), o(w, y, -w), o(w, y, w), o(-w, y, w)]), (k, i) => RUST[(i + 1) % 3], 'lit', { from: true }); quad(o(0, 1, 0), o(-0.9, 0.9, 1.42), o(0.9, 0.9, 1.42), o(0.9, 1.9, 1.48), o(-0.9, 1.9, 1.48), '#e9a03e', 'glow'); } // 運転室の灯り
      { const o = frame(-8.8, 8.4, S, 0.4, 1.1, 0.12); beam([-8.8, 10.2, S], [-8.8, 13, S], 0.1, '#5d474b'); loft([[0.8, 0], [1.4, 1.8]].map(([w, y]) => [o(-w, y, -w), o(w, y, -w), o(w, y, w), o(-w, y, w)]), (k, i) => RUST[i % 3], 'lit', { from: true }); }
      for (let s = 296; s <= 364; s += 11) for (const side of [-1, 1]) { const x = side * (ROAD + 0.95), l = r(-0.1, 0.1); block(x, -0.2, s, 0.16, 3.5, 0.16, WOOD[1], 'lit', [0, 0, l]); block(x - l * 3.3 - side * 0.06, 3.2, s, 0.42, 0.12, 0.42, RUST[1]); block(x - l * 3.3 - side * 0.06, 2.74, s, 0.3, 0.44, 0.3, '#ffa63c', 'glow'); } // 道ぎわの灯り
      for (const [x, y, s] of [[-16.1, 7.7, 300.6], [-16.1, 9.9, 317.4], [-21.3, 16.9, 304.6], [-26.5, 23.2, 331.4], [-21.5, 7.5, 300.6]]) { block(x, y, s, 0.5, 0.7, 0.5, '#ffa63c', 'glow'); block(x, y + 0.7, s, 0.7, 0.16, 0.7, RUST[1]); }
    }

    // ---------- ⑤ 細い岩の橋と尖塔 ----------
    {
      const top = (s) => bridge(s) > 0.3;
      for (let s = 376; s < 478; s += 4) if (top(s + 2)) for (const side of [-1, 1]) {
        const x = side * (ROAD + 0.62), under = (q) => -1.5 - 5.2 * (1 - Math.sin(((q - 376) % 24) / 24 * Math.PI) ** 0.6), h = 0.06 + hash(s, side + 5) * 0.2;
        block(side * (ROAD + 0.5), -1.6, s + 2, 1.1 + hash(s, side) * 0.5, 1.55 + h * 0.3, 4, any(LEDGE, s, side + 2)); // へり
        quad([0, -3, s + 2], [x, under(s) - 0.4, s], [x, under(s + 4) - 0.4, s + 4], [x, -1.4, s + 4], [x, -1.4, s], any(SIDE, s, side));
      }
      const spire = (x, s, h, w, seed) => { // 折れたガラスのような、するどい柱
        const n = 5, lx = (hash(seed, 1) - 0.5) * h * 0.16, ls = (hash(seed, 2) - 0.5) * h * 0.1, ring = (f, k) => Array.from({ length: n }, (_, i) => { const q = i / n * TAU + seed, g = w * k * (0.8 + hash(seed + i, 3) * 0.45); return [x + lx * f + Math.cos(q) * g, LAKE - 0.2 + (h + 7) * f + (f > 0.3 && f < 1 ? (hash(i, seed) - 0.5) * h * 0.08 : 0), s + ls * f + Math.sin(q) * g]; });
        loft([ring(0, 1.3), ring(0.022, 1.24), ring(0.085, 1.08)], (k) => (k ? WARM : HOT), 'lit', { to: false });
        loft([ring(0.085, 1.08), ring(0.32, 0.78), ring(0.6, 0.5), ring(0.84, 0.24), ring(1, 0.02)], (k, i) => ['#3f303b', '#4a3946', '#5a4754', '#35282f', '#52404d'][(i + k * 2) % 5]);
      };
      [[17.5, 392, 13, 2.2], [20, 399, 27, 3.6], [17.5, 411, 17, 2.4], [29, 409, 40, 5], [19, 423, 33, 3.8], [17, 432, 10, 1.8], [31, 431, 52, 6.4], [22, 441, 22, 3], [18.5, 452, 30, 3.6], [36, 450, 38, 5.2], [26, 463, 19, 3], [44, 418, 30, 5], [50, 440, 44, 6], [58, 466, 34, 5.6],
        [-25, 388, 20, 3], [-31, 401, 36, 4.8], [-26, 416, 15, 2.4], [-38, 420, 46, 6], [-28, 433, 28, 3.6], [-46, 402, 24, 4.2], [-25, 449, 24, 3], [-36, 456, 38, 5], [-52, 432, 34, 5.6], [-22, 466, 13, 2.2]].forEach(([x, s, h, w], i) => {
        const side = Math.sign(x), a = Math.max(Math.abs(x), 14.5 + w * 1.4, clear(s, side) + w * 1.6 + 0.6, clear(wrap(s - 4), side) + w * 1.6 + 0.6, clear(wrap(s + 4), side) + w * 1.6 + 0.6);
        spire(side * a, s, h, w * 0.88, i + 3); spire(side * (a + w * 1.5), s + w * (i % 2 ? 1 : -1), h * 0.45, w * 0.55, i + 40);
      });
    }
    flush();
  },

  live({ root, LOOP, rnd, calm }) {
    const slow = calm ? 0.4 : 1, r = (a, b) => a + (b - a) * rnd();
    const at = (s, dist) => { let d = (((s - dist) % LOOP) + LOOP) % LOOP; if (d > LOOP - 60) d -= LOOP; return -d; };
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), c1 = new THREE.Color(), c2 = new THREE.Color();
    const uT = { value: 0 }, uD = { value: 0 };

    // ---------- 溶岩の模様：R = 割れ目からの距離、G = 殻ごとの乱数、B = ゆるい濃淡、A = 縦に長いすじ ----------
    const N = 256, CELLS = 7, data = new Uint8Array(N * N * 4), site = (i, j) => { const a = ((i % CELLS) + CELLS) % CELLS, b = ((j % CELLS) + CELLS) % CELLS; return [i + 0.12 + 0.76 * hash(a, b * 31 + 7), j + 0.12 + 0.76 * hash(a + 50, b * 17 + 3), hash(a + 9, b + 77)]; };
    const soft = (x, y, nx, ny, seed) => { const ix = Math.floor(x), iy = Math.floor(y), f = (t) => t * t * (3 - 2 * t), u = f(x - ix), v = f(y - iy), g = (i, j) => hash(((ix + i) % nx) + seed, ((iy + j) % ny) + seed); return mix(mix(g(0, 0), g(1, 0), u), mix(g(0, 1), g(1, 1), u), v); };
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const X = x / N * CELLS, Y = y / N * CELLS, ix = Math.floor(X), iy = Math.floor(Y); let near = null, best = 9, edge = 9; const all = [];
      for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const t = site(ix + i, iy + j), d = Math.hypot(t[0] - X, t[1] - Y); all.push(t); if (d < best) { best = d; near = t; } }
      for (const t of all) { const dx = t[0] - near[0], dy = t[1] - near[1], l = Math.hypot(dx, dy); if (l > 0.01) edge = Math.min(edge, ((near[0] + t[0]) / 2 - X) * dx / l + ((near[1] + t[1]) / 2 - Y) * dy / l); }
      const o = (y * N + x) * 4; data[o] = Math.min(1, edge * 2) * 255; data[o + 1] = near[2] * 255;
      data[o + 2] = (soft(x / N * 4, y / N * 4, 4, 4, 11) * 0.65 + soft(x / N * 9, y / N * 9, 9, 9, 23) * 0.35) * 255;
      data[o + 3] = (soft(x / N * 14, y / N * 3, 14, 3, 37) * 0.6 + soft(x / N * 30, y / N * 6, 30, 6, 53) * 0.4) * 255;
    }
    const tex = new THREE.DataTexture(data, N, N); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearMipmapLinearFilter; tex.generateMipmaps = true; tex.anisotropy = 8; tex.needsUpdate = true;
    const RAMP = /* glsl */`
      vec3 lava( float h ) {
        vec3 c = mix( vec3( .021, .010, .013 ), vec3( .19, .007, .003 ), smoothstep( .0, .32, h ) );
        c = mix( c, vec3( .56, .032, .004 ), smoothstep( .28, .6, h ) );
        return mix( c, vec3( 1., .19, .012 ), smoothstep( .6, 1., h ) );
      }`;
    const lavaMat = (varying, body, key, more = {}, far = false) => {
      const mat = new THREE.MeshBasicMaterial({ color: '#fff', fog: !far, ...more });
      if (far) mat.defines = { NO_BEND: '' };
      mat.onBeforeCompile = (s) => {
        Object.assign(s.uniforms, { uT, uD, uTex: { value: tex } });
        s.vertexShader = `varying vec2 vL; varying vec2 vE; attribute vec2 edge; uniform float uD;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\n${varying}`);
        s.fragmentShader = `varying vec2 vL; varying vec2 vE; uniform float uT; uniform sampler2D uTex;\n${RAMP}\n${s.fragmentShader}`.replace('#include <map_fragment>', body);
      };
      mat.customProgramCacheKey = () => key + far;
      return mat;
    };

    // ---------- 湖 ----------
    const lakeG = new THREE.PlaneGeometry(620, 270, 1, 68).rotateX(-Math.PI / 2).translate(0, LAKE, -95); lakeG.setAttribute('edge', new THREE.Float32BufferAttribute(new Float32Array(lakeG.attributes.position.count * 2), 2));
    const lake = new THREE.Mesh(lakeG, lavaMat('vL = vec2( position.x, uD - position.z ); vE = edge;', /* glsl */`
      float low = texture2D( uTex, vL / 160. + vec2( uT * .0016, uT * .0022 ) ).b;
      vec2 w = ( texture2D( uTex, vL / 96. - vec2( uT * .003, 0. ) ).ba - .5 ) * .16;
      vec4 a = texture2D( uTex, vL / 40. + w + vec2( uT * .006, - uT * .011 ) );
      vec4 b = texture2D( uTex, vL / 15. - w * 1.5 + vec2( - uT * .008, - uT * .014 ) );
      float open = smoothstep( .46, .74, low );
      float crack = 1. - smoothstep( 0., mix( .12, .62, open ), a.r );
      float fine = ( 1. - smoothstep( 0., .16, b.r ) ) * mix( .2, .5, open );
      float beat = .86 + .14 * sin( uT * 1.1 + a.g * 24. );
      float heat = max( crack * mix( .8, .92, open ), fine ) * beat + open * .14 + a.g * .1;
      diffuseColor.rgb = lava( heat );`, 'lake'));
    lake.frustumCulled = false; root.add(lake);

    // ---------- 溶岩の滝。幅 w・点の列 [外への距離, 高さ] を帯にする ----------
    const sheet = (o, along, out, w, prof, seed, flare = 1.5) => {
      const pos = [], edge = [], uv = [], idx = [], cols = 5; let v = 0;
      prof.forEach(([d, y], i) => { if (i) v += Math.hypot(d - prof[i - 1][0], y - prof[i - 1][1]); const k = i < 2 ? 1 : mix(1, flare, (i / (prof.length - 1)) ** 3); for (let c = 0; c < cols; c++) { const f = c / (cols - 1) - 0.5, bow = d + (1 - 4 * f * f) * w * 0.12; pos.push(o[0] + along[0] * f * w * k + out[0] * bow, y, -(along[1] * f * w * k + out[1] * bow) + o[1]); edge.push(1 - Math.abs(f) * 2, i / (prof.length - 1)); uv.push(f * w * k + seed * 13, v); } });
      for (let i = 0; i < prof.length - 1; i++) for (let c = 0; c < cols - 1; c++) { const a = i * cols + c; idx.push(a, a + cols, a + 1, a + 1, a + cols, a + cols + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('edge', new THREE.Float32BufferAttribute(edge, 2)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
    };
    const fallBody = (scale) => /* glsl */`
      float run = vL.y / ${scale.toFixed(1)} - uT * .34;
      float s1 = texture2D( uTex, vec2( vL.x / ${(scale * 1.1).toFixed(1)}, run ) ).a, s2 = texture2D( uTex, vec2( vL.x / ${(scale * 0.55).toFixed(1)} + .3, run * 1.7 ) ).a;
      float side = vE.x * 2.6 + ( s1 - .5 ) * 1.5; if ( side < .32 ) discard;
      float heat = .34 + ( s1 * .75 + s2 * .5 ) * .62 * smoothstep( .2, 1.3, side ) + smoothstep( .86, 1., vE.y ) * .22 - smoothstep( .1, .0, vE.y ) * .1;
      diffuseColor.rgb = lava( min( heat * .92, .9 ) );`;
    const fallMat = lavaMat('vL = uv; vE = edge;', fallBody(26), 'fall', { side: THREE.DoubleSide });
    const parts = []; // { mesh, s }：流れる物。s の場所に置く
    const place = (mesh, s) => { mesh.frustumCulled = false; root.add(mesh); parts.push({ mesh, s }); };
    place(new THREE.Mesh(mergeGeometries(FALLS.map((f, i) => sheet([f.x, 120 - f.s], f.along, f.out, f.w, [[-7, f.top + 0.35], [0, f.top + 0.3], [1, f.top - 1.4], [1.7, f.top * 0.6], [2.4, f.top * 0.2], [3.2, -4], [6.5, LAKE + 0.25]], i, 1.45))), fallMat), 120);

    // ---------- にじむ光（足し算）。まん中だけ明るい円 ----------
    const glowMat = (more = {}, far = false) => { const g = new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false, side: THREE.DoubleSide, ...more }); if (far) g.defines = { NO_BEND: '' }; return g; };
    const halo = (x, y, z, w, h, color, power, flat = false) => { const n = 12, pos = [], col = [], a = c1.set(color).clone().multiplyScalar(power); for (let i = 0; i < n; i++) for (let b = 0; b < 4; b++) for (const [k, g] of [[i, b], [i, b + 1], [i + 1, b + 1], [i, b], [i + 1, b + 1], [i + 1, b]]) { const t = k / n * TAU, f = g / 4, u = Math.cos(t) * w * f, v = Math.sin(t) * h * f, l = (1 - f * f) ** 3; pos.push(x + u, y + (flat ? 0 : v), z + (flat ? v : 0)); col.push(a.r * l, a.g * l, a.b * l); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g; };
    place(new THREE.Mesh(mergeGeometries(FALLS.flatMap((f) => { const x = f.x + f.out[0] * 6, z = 120 - f.s - f.out[1] * 6; return [halo(x, LAKE + 0.5, z, f.w * 2.4, f.w * 2.4, '#ff5a18', 0.35, true), halo(x, LAKE + 4, z + 0.5, f.w * 1.7, 13, '#ff4a14', 0.16)]; })), glowMat()), 120);
    const caveOut = [Math.sin(CAVE.yaw), Math.cos(CAVE.yaw)];
    place(new THREE.Mesh(mergeGeometries([halo(CAVE.x + caveOut[0] * 3, 5, caveOut[1] * 3, 17, 14, '#23b8ac', 0.09), halo(CAVE.x + caveOut[0] * 7, 0.2, caveOut[1] * 7, 14, 11, '#23b8ac', 0.15, true)]), glowMat()), CAVE.s);

    // ---------- 結晶のまたたき ----------
    const starG = (() => { const pos = []; for (const a of [0, Math.PI / 2]) for (const k of [0, Math.PI]) { const t = a + k, x = Math.cos(t), y = Math.sin(t); pos.push(x, y, 0, -y * 0.09, x * 0.09, 0, y * 0.09, -x * 0.09, 0); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g; })();
    const STARS = 14, stars = new THREE.InstancedMesh(starG, new THREE.MeshBasicMaterial({ color: '#d8fff6', fog: false, side: THREE.DoubleSide }), STARS), starAt = [[-7.8, 7, 2], [-9.8, 4.4, 4.4], [8, 5.6, 2.4], [10, 3.6, 3.6], [-13, 14.8, 0], [13.4, 14, 1], [1.8, 20, -1], [-3, 2, 3], [4.6, 2.5, 3.6], [-9, 16.6, 0], [-1.2, 5.4, 0], [3.6, 6, 0], [9.6, 15.8, 0], [-5, 3.4, 3]];
    stars.frustumCulled = false; root.add(stars);

    // ---------- 泡：ふくらんで、割れて、輪が広がる ----------
    const domeG = new THREE.IcosahedronGeometry(1, 1); { const a = domeG.attributes.position; for (let i = 0; i < a.count; i++) a.setY(i, Math.max(0, a.getY(i))); const col = []; for (let i = 0; i < a.count; i += 3) { const y = (a.getY(i) + a.getY(i + 1) + a.getY(i + 2)) / 3; c1.set(['#7a1c0a', '#a82f0c', '#c8400f'][Math.floor(hash(i, 3) * 3)]).lerp(c2.set('#4a1a16'), Math.min(1, y * 0.75)); for (let k = 0; k < 3; k++) col.push(...c1.toArray()); } domeG.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); }
    const B = 22, STEP = 10, bubbles = new THREE.InstancedMesh(domeG, new THREE.MeshBasicMaterial({ vertexColors: true }), B), rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.72, 1, 12).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#f2691a' }), B);
    for (const o of [bubbles, rings]) { o.frustumCulled = false; root.add(o); }

    // ---------- 火の粉と灰。道のまん前（|x| < 4・高さ 5 m まで）には出さない ----------
    const E = calm ? 26 : 84, A = calm ? 16 : 56, DEEP = 72;
    const bits = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1), new THREE.MeshBasicMaterial({ color: '#fff', fog: false }), E + A); bits.frustumCulled = false; root.add(bits);
    const list = Array.from({ length: E + A }, (_, i) => { const ash = i >= E, side = i % 2 ? -1 : 1; bits.setColorAt(i, c1.set(ash ? ['#8b7a86', '#a5949c', '#74646f'][i % 3] : ['#ff8a2a', '#ff6a1c', '#ffa544'][i % 3])); return { ash, x: side * r(ash ? 5.5 : 5, ash ? 24 : 20), y: r(0, 16), z: r(0, DEEP), v: ash ? -r(0.5, 1.1) : r(1, 2.8), a: r(0, 6.3), w: r(0.5, 1.4), k: ash ? r(0.05, 0.1) : r(0.04, 0.085) }; });

    // ========== 遠景：曲がらない。道の向きに合わせて回す（world.js の遠景と同じ動き） ==========
    const away = new THREE.Group(); root.add(away);
    const painted = (list, more = {}) => { // [a, b, c, 色]
      const pos = [], col = []; for (const [a, b, c, k] of list) { pos.push(...a, ...b, ...c); for (let i = 0; i < 3; i++) col.push(k.r, k.g, k.b); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      const mat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, ...more }); mat.defines = { NO_BEND: '' };
      const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.renderOrder = -1; return mesh;
    };
    const haze = new THREE.Color(HAZE), va = new THREE.Vector3(), vb = new THREE.Vector3(), n3 = new THREE.Vector3();
    // 面の向きと高さから、下からの赤い照り返しと上からの空の光を決める
    const shade = (a, b, c, rock, fog, inward) => {
      n3.copy(va.set(b[0] - a[0], b[1] - a[1], b[2] - a[2])).cross(vb.set(c[0] - a[0], c[1] - a[1], c[2] - a[2])).normalize(); if ((n3.x * a[0] + n3.z * a[2] > 0) === inward) n3.negate();
      const y = (a[1] + b[1] + c[1]) / 3, out = new THREE.Color(rock).multiplyScalar(0.72 + 0.62 * Math.max(0, n3.y) + 0.34 * Math.max(0, n3.x * 0.8 + n3.z * 0.3));
      out.lerp(c2.set('#c23c1a'), 0.42 * Math.exp(-Math.max(0, y) / 26) * (0.55 + 0.45 * Math.max(0, -n3.y + 0.4)));
      return out.lerp(haze, Math.min(1, fog + step01(16, -4, y) * (1 - fog)));
    };
    // 火口の壁：正面は低く、左右へせり上がる
    const facets = [], ring = (R, rim, bands, seg, rock, fog, seed) => {
      const P = (i, k) => { const j = ((i % seg) + seg) % seg, a = (i / seg) * TAU, [f, pull] = bands[k], y = k === 0 ? -70 : rim(j / seg * TAU, j) * f + (hash(j, k + seed) - 0.5) * 7 * f, q = R + pull + (hash(j, k + seed + 40) - 0.5) * 16; return [Math.sin(a) * q, y, -Math.cos(a) * q]; };
      for (let i = 0; i < seg; i++) for (let k = 0; k < bands.length - 1; k++) { const a = P(i, k), b = P(i + 1, k), c = P(i + 1, k + 1), d = P(i, k + 1), t = rock[Math.floor(hash(i, k + seed * 3) * rock.length)]; if ((i + k) % 2) { facets.push([a, b, c, shade(a, b, c, t, fog, true)], [a, c, d, shade(a, c, d, t, fog, true)]); } else { facets.push([a, b, d, shade(a, b, d, t, fog, true)], [b, c, d, shade(b, c, d, t, fog, true)]); } }
    };
    const off = (a) => Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); // 正面からの角度
    ring(342, (a, j) => 8 + (54 * step01(0.17, 0.42, off(a)) + 104 * step01(0.36, 1.1, off(a))) + ((hash(j, 5) - 0.5) * 24 + 9 * Math.sin(a * 7 + 1)) * step01(0.16, 0.4, off(a)) + (hash(j, 6) - 0.5) * 5, [[0, -26], [0, -24], [0.2, -14], [0.26, -4], [0.5, 2], [0.56, 11], [0.84, 14], [1, 18]], 84, ['#5a3f50', '#634758', '#513848', '#6b4d5c'], 0.3, 3);
    ring(262, (a, j) => (14 + 26 * step01(0.3, 1, off(a))) * (0.45 + hash(j, 8) * 0.9) * step01(0.24, 0.42, off(a)) - 6, [[0, 0], [0, 0], [0.45, 4], [1, 9]], 70, ['#46313f', '#4e3746', '#3e2b38'], 0.2, 13);
    const wall = painted(facets); away.add(wall);
    // 火口の壁を落ちる遠い滝
    { const far = lavaMat('vL = uv; vE = edge;', fallBody(90).replace('.34', '.1').replace('diffuseColor.rgb = lava( min( heat * .92, .9 ) );', `diffuseColor.rgb = mix( lava( min( heat * .86, .8 ) ), vec3( ${haze.r.toFixed(4)}, ${haze.g.toFixed(4)}, ${haze.b.toFixed(4)} ), .2 + .8 * smoothstep( .72, 1., vE.y ) );`), 'fall', { side: THREE.DoubleSide }, true);
      const list = [[-0.68, 7, 60], [-0.5, 4, 42], [0.48, 5, 38], [0.63, 8, 56], [0.95, 7, 84], [-1.05, 7, 88], [-1.5, 9, 84], [1.45, 8, 88]].map(([a, w, top], i) => sheet([Math.sin(a) * 311, -Math.cos(a) * 311], [Math.cos(a), -Math.sin(a)], [-Math.sin(a), -Math.cos(a)], w, [[-14, top + 1], [0, top], [3, top * 0.6], [6, top * 0.25], [8, -8]], i, 1.7));
      const mesh = new THREE.Mesh(mergeGeometries(list), far); mesh.frustumCulled = false; mesh.renderOrder = -1; away.add(mesh); }
    // 灰の雲：下側だけ赤い。正面の上（噴煙の場所）はあける
    const puff = new THREE.IcosahedronGeometry(1, 1).attributes.position, CLOUDS = [[-0.5, 112, 1.05], [-0.74, 130, 1.35], [-0.98, 150, 1.4], [-1.4, 150, 1.3], [0.48, 106, 0.95], [0.74, 126, 1.3], [0.96, 146, 1.45], [1.36, 152, 1.3], [2, 140, 1.3], [-2, 140, 1.3]];
    const clouds = CLOUDS.map(([a, y, k], n) => {
      const tri = []; for (let b = 0; b < 5; b++) { const cx = (b - 2) * 17 * k + (hash(n, b) - 0.5) * 8, cy = (hash(n, b + 9) - 0.3) * 9 * k, R = (13 + hash(n, b + 20) * 9) * k * (1 - Math.abs(b - 2) * 0.13); for (let i = 0; i < puff.count; i += 3) { const v = [0, 1, 2].map((q) => [cx + puff.getX(i + q) * R * 1.25, cy + puff.getY(i + q) * R * 0.62, puff.getZ(i + q) * R * 0.5]); if (v[0][2] + v[1][2] + v[2][2] < 0) continue; const up = (v[0][1] + v[1][1] + v[2][1]) / 3 - cy; tri.push([...v, c1.set(['#6a5566', '#62505f', '#715c6b'][i % 3]).lerp(c2.set('#a8493c'), step01(3, -9 * k, up) * 0.75).clone()]); } }
      const mesh = painted(tri); mesh.position.set(Math.sin(a) * 322, y, -Math.cos(a) * 322); mesh.rotation.y = -a; away.add(mesh); return { mesh, a };
    });
    // 稲妻：雲の下へ折れて走る。数秒に1回、短く
    const bolts = [0, 1, 2, 5].map((n, id) => { const tri = [], ink = c1.set('#e8dcff').clone(), run = (x, y, len, w, seed) => { for (let i = 0; i < 7; i++) { const nx = x + (hash(i, seed) - 0.5) * 17, ny = y - len / 7, g = w * (1 - i / 7.5); tri.push([[x - g, y, 0], [x + g, y, 0], [nx, ny, 0], ink], [[x - g, y, 0], [nx - g * 0.8, ny, 0], [nx + g * 0.8, ny, 0], ink]); if (i === 2 && w > 1) run(nx, ny, len * 0.5, w * 0.55, seed + 5); x = nx; y = ny; } }; run(0, -4, 78, 1.25, id * 7 + 2);
      const mesh = painted(tri, { transparent: true }), [a, y] = CLOUDS[n], g = new THREE.Mesh(halo(0, 0, -6, 74, 40, '#b9a2ff', 0.55), glowMat({}, true)); for (const o of [mesh, g]) { o.position.set(Math.sin(a) * 316, y, -Math.cos(a) * 316); o.rotation.y = -a; o.visible = false; o.frustumCulled = false; away.add(o); } return { mesh, glow: g }; });
    return (time, dist) => {
      const t = time * slow; uT.value = t; uD.value = dist % LOOP;
      const { turn, slope } = bent(); away.rotation.y = Math.atan(turn); away.position.y = -slope * 260;
      for (const { mesh, s } of parts) { const z = at(s, dist); mesh.visible = z > -240 && z < 60; mesh.position.z = z; if (mesh.material.blending === THREE.AdditiveBlending) mesh.material.color.setScalar(Math.min(1, Math.max(0, (205 + z) / 110))); } // 光も霞の向こうへ消す

      const cz = at(CAVE.s, dist), cy = Math.cos(CAVE.yaw), sy = Math.sin(CAVE.yaw); stars.visible = cz > -110 && cz < 20;
      if (stars.visible) { starAt.forEach(([x, y, z], i) => { const f = (t * 0.45 + hash(i, 4)) % 1, k = Math.max(0, Math.sin(f * Math.PI * 3)) * (f < 0.334 ? 1 : 0) * 1.5; stars.setMatrixAt(i, m.compose(p.set(CAVE.x + x * cy + z * sy, y - 0.6, cz + z * cy - x * sy + 0.6), q.setFromEuler(e.set(0, 0, f * 1.6)), sc.setScalar(k))); }); stars.instanceMatrix.needsUpdate = true; }

      const first = Math.floor(dist / STEP) - 1;
      for (let i = 0; i < B; i++) {
        const n = first + i, j = ((n % 48) + 48) % 48, side = j % 2 ? -1 : 1, x = side * (17 + hash(j, 71) * 26), z = dist - n * STEP + (hash(j, 72) - 0.5) * 8, f = (t * (0.16 + hash(j, 73) * 0.12) + hash(j, 74)) % 1, R = 1.3 + hash(j, 75) * 2.4;
        const grow = f < 0.72 ? Math.sin(f / 0.72 * Math.PI / 2) ** 1.4 : Math.max(0, 1 - (f - 0.72) / 0.035), wob = 1 + Math.sin(t * 5 + j) * 0.05, burst = f > 0.735 ? (f - 0.735) / 0.265 : 0;
        bubbles.setMatrixAt(i, m.makeScale(R * grow * wob, R * grow * 0.85 / wob, R * grow * wob).setPosition(x, LAKE, z));
        const w = burst ? R * (0.8 + burst * 1.5) * (1 - burst ** 4) : 0; rings.setMatrixAt(i, m.makeScale(w, 1, w).setPosition(x, LAKE + 0.06, z));
      }
      bubbles.instanceMatrix.needsUpdate = rings.instanceMatrix.needsUpdate = true;

      list.forEach((b, i) => { const y = (((b.y + t * b.v) % 16) + 16) % 16 - 1.5, z = ((b.z + dist) % DEEP) - DEEP + 5, k = b.k * (b.ash ? 1 : 0.65 + 0.35 * Math.sin(t * 7 + b.a)); bits.setMatrixAt(i, m.compose(p.set(b.x + Math.sin(t * b.w + b.a) * 1, y, z), q.setFromEuler(e.set(t * b.w * 2 + b.a, t * b.w * 3, b.a)), sc.set(k, k * (b.ash ? 0.35 : 1), k))); });
      bits.instanceMatrix.needsUpdate = true;

      for (const { mesh, a } of clouds) { const w = a + Math.sin(t * 0.03 + a * 5) * 0.035; mesh.position.x = Math.sin(w) * 322; mesh.position.z = -Math.cos(w) * 322; }
      const T = 5.6, n = Math.floor(time / T), f = time - n * T, on = hash(n, 90) < 0.8 ? Math.floor(hash(n, 91) * bolts.length) : -1, power = f < 0.08 ? 1 : f < 0.14 ? 0.35 : f < 0.42 ? 1 - (f - 0.14) / 0.28 : 0;
      bolts.forEach(({ mesh, glow }, i) => { mesh.visible = glow.visible = i === on && power > 0.02; if (mesh.visible) { mesh.material.opacity = power * (calm ? 0.5 : 1); glow.material.color.setScalar(power * (calm ? 0.35 : 0.8)); } });

    };
  },
};
