import * as THREE from 'three';

// 川くだり：朝のジャングルの川を、船で下る。水面は live の動く面（角ばったさざ波・流れの筋・岸の泡）。
// 1周の並び（s メートル）。見せ場は、いつもカーブの外側（正面に来る側）に置く
//     8〜 54  右 ① 苔むした石の巨大な顔の遺跡（左カーブの正面）
//   104〜140  左 ② 板根の巨木。太い枝が川をまたぐ、花のアーチ（右カーブの正面）
//   190〜254  右 ③ 滝の大岩壁と虹（左カーブの正面）
//   288〜362  左 ④ 高床の家・桟橋・提灯、出口に頭上のつり橋（右カーブの正面）
//   393〜427  右の水面は渦のために空ける（船は x=8.4 へ飛び込む）
//   444〜460  ⑤ 川をまたぐ石の門。くぐると ① の顔が見えてくる
const MIST = '#d3efdd';
const LEAF = ['#2f9a4c', '#3bab4f', '#27884a', '#4cb84f', '#1f7a48'], LIME = ['#8fd14a', '#a6dc57', '#74c548'], DEEP = ['#2a8350', '#318f54', '#247a4e'];
const BARK = ['#8a6a4c', '#7a5c44', '#9a7856', '#6d523f'], STONE = ['#a3aa97', '#949c8b', '#b1b7a3', '#878f80'], MOSS = ['#6fae4a', '#82bd52', '#5b9a46'];
const CLIFF = ['#8c9a86', '#7d8c7c', '#9ba893', '#728071'], BLOOM = ['#ff6fa5', '#ff8fbd', '#ff5a4e', '#ffb13d', '#ff7a5c'];
const WOOD = ['#b07f50', '#9c6e45', '#c08f5e'], THATCH = ['#d9b25f', '#c99f50', '#e3c274'];
const TAU = Math.PI * 2, K = TAU / 480, CELL = 2.4, SEE = 190;

const mix = (a, b, t) => a + (b - a) * t;
const ease = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrap = (s) => ((s % 480) + 480) % 480;
const hash = (a, b = 0) => { let h = Math.imul(Math.round(a * 97), 374761393) ^ Math.imul(Math.round(b * 89) + 91, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** 岸までの距離。水の絵（下の GLSL）と同じ式 */
function bank(s, side) {
  s = wrap(s);
  const w = 15.6 + 0.8 * Math.sin(K * 7 * s + side) + 0.5 * Math.sin(K * 17 * s + side * 2);
  return w + (side < 0 ? 8 * ease(280, 294, s) * (1 - ease(352, 372, s)) : 15 * ease(184, 200, s) * (1 - ease(203, 244, s)));
}
const BANK = /* glsl */`
float bankAt( float s, float side ) {
  s = mod( s, 480.0 );
  float w = 15.6 + 0.8 * sin( ${(K * 7).toFixed(8)} * s + side ) + 0.5 * sin( ${(K * 17).toFixed(8)} * s + side * 2.0 );
  return w + ( side < 0.0 ? 8.0 * smoothstep( 280.0, 294.0, s ) * ( 1.0 - smoothstep( 352.0, 372.0, s ) ) : 15.0 * smoothstep( 184.0, 200.0, s ) * ( 1.0 - smoothstep( 203.0, 244.0, s ) ) );
}`;
// 滝：岩壁の s、幅、落ち口の高さ
const FALLS = [[202, 4, 23], [210.5, 7, 31], [219, 3.2, 26], [227.5, 8, 33], [236.5, 3.6, 25], [244, 5, 29]].map(([s, w, top]) => {
  const dx = bank(s + 2, 1) - bank(s - 2, 1), l = Math.hypot(dx, 4);
  return { x: bank(s, 1) + 1.2, s, w, top, along: [dx / l, 4 / l] };
});

export const river = {
  id: 'river', name: '川くだり',
  path: { x: [[17, 0.4], [8.5, 2.6], [2, 1]] },
  sky: [[0, MIST], [0.07, '#e6f4d8'], [0.16, '#bfe9e2'], [0.36, '#7fd0e6'], [1, '#3fa6dc']],
  fog: [MIST, 48, 172],
  road: { ground: null, asphalt: null, line: null, center: null },
  light: { hemi: ['#f4fff2', '#a9cf8c', 2.35], sun: ['#fff0cc', 2.6, [-13, 27, 9]] },
  traffic: '#e8894a', see: 174, // 霧で消える所まで

  build({ put, shape, rnd, LOOP, clear }) {
    const r = (a, b) => a + (b - a) * rnd(), pick = (l) => l[Math.floor(rnd() * l.length)], any = (l, a, b) => l[Math.floor(hash(a, b) * l.length)];

    // ---------- 三角形を、場所と色ごとに集める。点は [x, y, s] ----------
    const heaps = new Map();
    const tri = (a, b, c, color, look = 'lit') => {
      const n = Math.floor((a[2] + b[2] + c[2]) / 180), key = `${n}|${color}|${look}`;
      if (!heaps.has(key)) heaps.set(key, []);
      const l = heaps.get(key);
      for (const [x, y, s] of [a, b, c]) l.push(x, y, n * 60 + 30 - s);
    };
    const face = (o, a, b, c, color, look) => { // 中心 o から見て外を向く
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = a[2] - b[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = a[2] - c[2];
      const d = (uy * vz - uz * vy) * (a[0] - o[0]) + (uz * vx - ux * vz) * (a[1] - o[1]) + (ux * vy - uy * vx) * (o[2] - a[2]);
      if (d < 0) tri(a, c, b, color, look); else tri(a, b, c, color, look);
    };
    const quad = (o, a, b, c, d, color, look) => { face(o, a, b, c, color, look); face(o, a, c, d, color, look); };
    const both = (a, b, c, color, look) => { tri(a, b, c, color, look); tri(a, c, b, color, look); };
    const mid = (l) => l.reduce((m, p) => [m[0] + p[0] / l.length, m[1] + p[1] / l.length, m[2] + p[2] / l.length], [0, 0, 0]);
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
    const cross = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]], unit = (p) => { const m = Math.hypot(...p) || 1; return p.map((v) => v / m); };
    // 太さの変わる曲がった棒（幹・根・つる）
    const limb = (points, widths, color, n = 6, look) => {
      const rings = points.map((p, i) => {
        const a = points[Math.max(0, i - 1)], b = points[Math.min(points.length - 1, i + 1)], t = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
        const u = unit(cross(t, Math.abs(t[2]) > 0.8 ? [1, 0, 0] : [0, 0, 1])), v = cross(t, u), w = Array.isArray(widths) ? widths[i] : widths;
        return Array.from({ length: n }, (_, k) => { const q = (k + 0.5) / n * TAU, c = Math.cos(q) * w, e = Math.sin(q) * w; return [p[0] + u[0] * c + v[0] * e, p[1] + u[1] * c + v[1] * e, p[2] + u[2] * c + v[2] * e]; });
      });
      loft(rings, typeof color === 'function' ? color : Array.isArray(color) ? (k, i) => any(color, k + points[0][0], i + points[0][2]) : () => color, look);
    };
    // 向きを変えた置き場所：lx 右、ly 上、lz は走ってくる船のほう
    const frame = (X, Y, S, yaw, k = 1) => (lx, ly, lz) => [X + k * (lx * Math.cos(yaw) + lz * Math.sin(yaw)), Y + k * ly, S - k * (lz * Math.cos(yaw) - lx * Math.sin(yaw))];
    const slab = (f, x, y, z, w, h, d, color, look, top = 1) => { const q = (k, yy) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => f(x + a * w / 2 * k, yy, z + b * d / 2 * k)); loft([q(1, y), q(top, y + h)], typeof color === 'function' ? color : () => color, look, { from: true }); };
    const world = (x, s) => frame(x, 0, s, 0);

    // ---------- 草木 ----------
    const ico = [0, 1].map((d) => { const p = new THREE.IcosahedronGeometry(1, d).attributes.position; return Array.from({ length: p.count }, (_, i) => [p.getX(i), p.getY(i), p.getZ(i)]); });
    const blob = (x, y, s, rx, ry, rs, colors, detail = 1, look) => { // 葉のかたまり。上の面ほど明るい
      const P = ico[detail].map(([a, b, c]) => { const k = 0.84 + 0.32 * hash(a * 7 + x, b * 5 + c * 9 + s); return [x + a * rx * k, y + b * ry * k, s - c * rs * k]; });
      for (let i = 0; i < P.length; i += 3) {
        const up = (ico[detail][i][1] + ico[detail][i + 1][1] + ico[detail][i + 2][1]) / 3, g = hash(i + x, s);
        tri(P[i], P[i + 1], P[i + 2], Array.isArray(colors) ? any(colors, i, s + x) : up > 0.45 + g * 0.3 ? any(colors.top, i, s) : up < -0.25 ? any(colors.low, i, s) : any(colors.mid, i, x), look);
      }
    };
    const GREEN = { top: LIME, mid: LEAF, low: DEEP }, PINK = { top: ['#ffb3d0', '#ff9cc2'], mid: ['#ff7fb0', '#f9689f'], low: ['#f0609a'] }, FLAME = { top: ['#ff9a5c', '#ffb066'], mid: ['#ff6b4a', '#f8573f'], low: ['#ee5542'] }, GOLD = { top: ['#ffe27a'], mid: ['#ffcc4a', '#f9bd3c'], low: ['#f0b040'] };
    const flower = (x, y, s, k, color, yaw = 0) => { // 走ってくる人のほうを向く5枚の花びら
      const f = frame(x, y, s, yaw, k), c = f(0, 0, 0.1);
      for (let i = 0; i < 5; i++) { const q = i / 5 * TAU + 0.3, p = (a, l, z) => f(Math.cos(q + a) * l, Math.sin(q + a) * l, z); tri(c, p(-0.5, 0.75, 0.35), p(0, 1.15, 0.3), color); tri(c, p(0, 1.15, 0.3), p(0.5, 0.75, 0.35), color); }
      const g = (i) => f(Math.cos(i * TAU / 3) * 0.28, Math.sin(i * TAU / 3) * 0.28, 0.4); tri(g(0), g(1), g(2), '#ffe169', 'glow');
    };
    const leaf = (x, y, s, yaw, len, wide, lift, color, dark) => { // 大きな葉。根もとから立ち上がって、先が垂れる
      const at = (t, side) => { const o = len * t, w = wide * Math.sin(Math.min(1, t * 1.15 + 0.06) * Math.PI) * side, h = lift * (t * 2.1 - t * t * 1.6) + Math.abs(side) * wide * 0.28; return [x + Math.cos(yaw) * o - Math.sin(yaw) * w, y + h, s + Math.sin(yaw) * o + Math.cos(yaw) * w]; };
      const T = [0, 0.3, 0.62, 1];
      for (let i = 0; i < 3; i++) for (const e of [-1, 1]) { const a = at(T[i], 0), b = at(T[i + 1], 0), c = at(T[i + 1], e), d = at(T[i], e), q = e > 0 ? color : dark; both(a, b, c, q); if (i) both(a, c, d, q); }
    };
    const plant = (x, s, k, n = 7) => { for (let i = 0; i < n; i++) leaf(x, 0.3, s, i / n * TAU + r(-0.3, 0.3), k * r(0.8, 1.15), k * 0.24, k * r(0.5, 1), pick(LIME), pick(LEAF)); };
    const palm = (x, s, h, lean) => {
      const top = [x + lean, h, s - r(-1, 1)];
      limb([[x, -0.3, s], [x + lean * 0.25, h * 0.4, s], [x + lean * 0.65, h * 0.78, s], top], [0.5, 0.34, 0.28, 0.24], BARK, 5);
      for (let i = 0; i < 8; i++) leaf(top[0], top[1] - 0.1, top[2], i / 8 * TAU + r(-0.2, 0.2), r(3.6, 4.6), 0.75, r(0.2, 1.4), pick(LIME), pick(LEAF));
      for (let i = 0; i < 3; i++) blob(top[0] + Math.cos(i * 2.1) * 0.4, top[1] - 0.4, top[2] + Math.sin(i * 2.1) * 0.4, 0.3, 0.34, 0.3, ['#c98a3e', '#a86d33'], 0);
    };
    const roots = (x, s, R, h, n, turn = 0) => { for (let i = 0; i < n; i++) { // 板根：幹から張り出す三角の板
      const q = i / n * TAU + turn, c = Math.cos(q), e = Math.sin(q), t = R * 0.16, out = R * (2.1 + 0.7 * hash(i, s)), P = (l, y, w) => [x + c * l - e * w, y, s + e * l + c * w], col = any(BARK, i, x);
      const a = P(R * 0.5, h * (0.8 + 0.3 * hash(i + 3, x)), 0), b = P(out * 0.55, h * 0.24, 0), d = P(out, -0.3, 0), o = [x + c * out * 0.4, h * 0.2, s + e * out * 0.4];
      for (const k of [-1, 1]) { const u = P(R * 0.6, -0.3, t * 2.2 * k), v = P(out, -0.3, t * k); face(o, a, b, u, col); face(o, b, v, u, any(BARK, i + 1, k)); face(o, b, d, v, col); }
    } };
    const vine = (x, y, s, len, bloom) => { // 垂れたつる
      const n = Math.max(2, Math.round(len / 1.5)), at = (i) => [x + Math.sin(i * 1.3 + x) * 0.18, y - len * i / n, s + Math.cos(i * 1.7 + s) * 0.15];
      for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1), w = 0.06; both([a[0] - w, a[1], a[2]], [a[0] + w, a[1], a[2]], b, '#3f8a45');
        const e = i % 2 ? 1 : -1, l = r(0.35, 0.6); both(b, [b[0] + e * l, b[1] + 0.12, b[2] - 0.1], [b[0] + e * l * 0.6, b[1] - l * 0.7, b[2] + 0.1], pick(i % 3 ? LEAF : LIME)); }
      if (bloom) { const e = at(n); flower(e[0], e[1] + 0.35, e[2] - 0.15, 0.42, bloom); }
    };
    const tree = (x, s, h, R, crown = GREEN, near = true, lean = 0) => {
      const tx = x + lean;
      limb([[x, -0.4, s], [x + lean * 0.2, h * 0.35, s], [x + lean * 0.6, h * 0.7, s], [tx, h, s]], [R * 1.15, R * 0.8, R * 0.66, R * 0.5], BARK, near ? 7 : 5);
      if (near) roots(x, s, R, h * 0.3, 5, hash(x, s) * 3);
      const n = near ? 4 : 3, w = h * (near ? 0.3 : 0.36);
      for (let i = 0; i < n; i++) { const q = i / n * TAU + s, o = i ? w * 0.85 : 0; blob(tx + Math.cos(q) * o, h + (i ? r(-0.6, 1.2) : w * 0.45), s + Math.sin(q) * o, w * r(0.85, 1.1), w * r(0.42, 0.56), w * r(0.85, 1.1), crown, near && i < 3 ? 1 : 0); }
      for (let i = 0; i < (near ? 2 : 1); i++) { const q = rnd() * TAU, y = h * r(0.5, 0.72), o = R + 0.8; if (y > 7) blob(x + lean * 0.4 + Math.cos(q) * o, y, s + Math.sin(q) * o, r(1.3, 2.1), r(0.7, 1.1), r(1.3, 2.1), rnd() < 0.15 ? pick([PINK, FLAME]) : GREEN, 0); } // 幹の途中の茂み
      if (near) for (let i = 0; i < 3; i++) { const q = rnd() * TAU; vine(tx + Math.cos(q) * w * 1.2, h - 0.4, s + Math.sin(q) * w * 1.2, r(2, Math.max(2.4, h - 9)), rnd() < 0.4 ? pick(BLOOM) : null); }
    };
    // 高い物を置ける、道にいちばん近い |x|
    const edge = (s, side, span = 2) => { let m = bank(s, side) + 0.8; for (let d = -span; d <= span; d += 2) m = Math.max(m, clear(wrap(s + d), side)); return m; };

    // ---------- 岸と丘 ----------
    const OFF = [-1.6, 0.2, 1.8, 4.6, 9, 15, 23, 34, 48], STEP = 6;
    for (const side of [-1, 1]) {
      const P = (i, j) => {
        const s = i * STEP, low = side > 0 && s > 6 && s < 54 ? 0.1 : 1, q = i % (LOOP / STEP), n = hash(q * 3 + side, j * 7), far = OFF[j] - 4.6;
        return [side * (bank(s, side) + OFF[j] + (j > 1 ? (n - 0.5) * 1.6 : 0)), j === 0 ? -0.9 : j === 1 ? 0.22 : j === 2 ? 0.55 + n * 0.3 : j === 3 ? 0.8 + n * 0.35 : 1 + far * low * (0.34 + 0.16 * Math.sin(K * 5 * s + side * 2)) + n * 2.4 * low, s];
      };
      for (let i = 0; i < LOOP / STEP; i++) for (let j = 0; j < OFF.length - 1; j++) {
        const o = [side * 40, -90, i * STEP + 3], a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1), col = (k) => (j === 0 ? any(['#d9bd84', '#c9a971'], i, k) : j === 1 ? any([...MOSS, '#a9b866'], i, k + side) : any(j < 4 ? LEAF : DEEP, i * 2 + k, j + side));
        face(o, a, b, c, col(0)); face(o, a, c, d, col(1));
      }
    }

    // ---------- ① 石の巨大な顔 ----------
    {
      const f = frame(27.5, 1.2, 38, -0.5, 1.2), W = 6.4, H = 15, nu = 30, nv = 36, g = (x, c, w) => Math.exp(-(((x - c) / w) ** 2));
      const shapeAt = (u, v) => { // 前への出っぱり
        const a = Math.abs(u), jaw = 1 - 0.2 * ease(0.34, 0, v);
        let z = 5.2 * Math.sqrt(Math.max(0, 1 - Math.min(1, a) ** 2.8)) * (0.86 + 0.14 * Math.sin(Math.min(1, v * 1.25) * Math.PI));
        z += 1.5 * g(v, 0.7 - 0.05 * a, 0.035) * ease(0.95, 0.7, a) - 1.3 * g(a, 0.42, 0.2) * g(v, 0.625, 0.05) + 1.2 * g(a, 0.42, 0.2) * g(v, 0.585, 0.035); // 眉・くぼみ・まぶた
        z += (0.8 + 2.5 * ease(0.68, 0.43, v)) * g(a, 0, 0.12 + 0.1 * ease(0.56, 0.43, v)) * ease(0.395, 0.425, v) * ease(0.74, 0.66, v); // 鼻
        const m = v - 0.26 * u * u; // ほほえむ口
        z += (1.4 * g(m, 0.305, 0.026) + 1.5 * g(m, 0.222, 0.034)) * ease(0.64, 0.48, a) + 0.6 * g(a, 0.6, 0.2) * g(v, 0.42, 0.1) + 0.6 * g(a, 0, 0.3) * g(v, 0.1, 0.06);
        return [u * W * jaw, v * H, z];
      };
      const P = (i, j) => { const u = -1 + 2 * i / nu, v = j / nv, [x, y, z] = shapeAt(u, v); return f(x + (hash(i, j) - 0.5) * 0.1, y - 0.5, z); };
      for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) {
        const u = -1 + 2 * (i + 0.5) / nu, v = (j + 0.5) / nv, a = Math.abs(u), m = v - 0.26 * u * u;
        const line = (Math.abs(m - 0.265) < 0.019 && a < 0.6) || (Math.abs(v - 0.398) < 0.014 && a < 0.2) || (Math.abs(v - (0.545 + 0.9 * (a - 0.43) ** 2)) < 0.018 && a > 0.18 && a < 0.68);
        const moss = hash(Math.floor(i / 3), Math.floor(j / 3) + 5) + 0.3 * ease(0.6, 1, v) + 0.35 * ease(0.6, 1, a) + 0.5 * ease(0.16, 0, v) > 1;
        const col = (k) => (line ? '#4c5a4c' : moss ? any(MOSS, i >> 1, j >> 1) : Math.abs(m - 0.265) < 0.085 && a < 0.56 ? '#c9cfb6' : Math.abs(v - 0.62) < 0.03 && Math.abs(a - 0.43) < 0.24 ? '#7f8a78' : any(['#b1b7a3', '#a9b09c', '#b8bda9'], (i >> 2) + (j >> 2), j >> 2)), o = f(0, v * H, -8);
        face(o, P(i, j), P(i + 1, j), P(i + 1, j + 1), col(0)); face(o, P(i, j), P(i + 1, j + 1), P(i, j + 1), col(1));
      }
      for (const e of [-1, 1]) { slab(f, e * 6.9, 4, -0.6, 1.5, 6.6, 2, (k, i) => any(STONE, i + e, 2), undefined, 0.85); slab(f, e * 7.1, 2.6, -0.3, 1.2, 1.6, 1.4, '#e0b04a'); } // 耳と耳かざり
      slab(f, 0, 0, -3.5, 12.6, 14.4, 7, (k, i) => any(STONE, i, 9));
      // 冠：段々と、蓮のつぼみ
      [[14, 1.5, 10.6], [11.6, 1.7, 9], [8.8, 1.7, 7.2], [6, 1.8, 5.4]].forEach(([w, h, d], k) => { const y = 14.2 + [0, 1.5, 3.2, 4.9][k]; slab(f, 0, y, -1.2, w, h, d, (a, i) => any(k % 2 ? STONE : [...STONE, ...MOSS], i + k, 4), undefined, 0.92); for (let i = 0; i < 5 - k; i++) slab(f, (i - (4 - k) / 2) * 2.3, y + 0.2, -1.2 + d / 2, 1.2, 1.2, 0.5, k % 2 ? '#e0b04a' : '#c7cdb8', undefined, 0.5); });
      const bud = f(0, 21.6, -1.2); blob(...bud, 1.8, 2.4, 1.8, STONE, 1);
      // 顔に絡まる根と木
      const T = f(5.6, 15, -3); tree(T[0], T[2], 24, 0.9, GREEN, false);
      for (const [x0, dx, y1, w] of [[4.6, 1.3, 0, 0.42], [5.6, 1.7, 1, 0.5], [6.6, 1.2, 0, 0.36], [-5.4, -1.4, 2, 0.3]]) limb([f(x0 - 1, 16.3, 1.6), f(x0, 13.4, 4.6), f(x0 + dx * 0.5, 9, 3.9), f(x0 + dx * 0.7, 5, 3.2), f(x0 + dx, y1 - 0.6, 3)], [w, w, w * 0.9, w * 0.7, w * 0.5], BARK, 5);
      for (const [x, y] of [[-6.2, 14], [-4.6, 14.1], [2.9, 14.2], [6.6, 13.6]]) { const p = f(x, y, 5); vine(...p, r(3, 6), pick(BLOOM)); }
      // 前の石段と、倒れた柱・小さな石の顔の台
      for (let k = 0; k < 4; k++) slab(f, 0, -0.4 + k * 0.28, 8.6 - k * 0.9, 9 - k, 0.5, 1.2, any([...STONE, ...MOSS], k, 3));
      for (const [x, z, h] of [[-9.6, 2, 7], [-11.4, -3, 10], [10.5, 3, 6], [13, 0, 9]]) { slab(f, x, 0, z, 2, h, 2, (k, i) => any(STONE, i + x, z), undefined, 0.86); slab(f, x, h, z, 2.5, 0.7, 2.5, any(MOSS, x, z)); }
      for (let i = 0; i < 9; i++) { const p = f(r(-9, 9), r(0.6, 1), r(6.5, 9)); flower(p[0], p[1], p[2], 0.45, pick(BLOOM), -0.4); }
    }

    // ---------- ② 板根の巨木と、川をまたぐ花の枝 ----------
    {
      const x = -22.5, s = 124;
      limb([[x, -0.5, s], [x + 0.4, 5, s], [x + 1.6, 10, s], [x + 2, 16, s - 1], [x + 1, 24, s]], [4.2, 3, 2.7, 2.2, 1.5], BARK, 9);
      roots(x, s, 3.1, 8, 8, 0.2);
      limb([[x + 1.5, 9.6, s], [-15, 13, s - 0.5], [-8, 14, s + 0.4], [0, 13.6, s - 0.4], [8, 13.3, s + 0.5], [14.5, 11.6, s], [18, 6, s + 0.4], [19, -0.5, s]], [2, 1.5, 1.25, 1.1, 1.05, 1, 0.9, 1.3], BARK, 7);
      roots(19, s, 1.3, 4, 5, 0.6);
      for (const [x0, x1] of [[13, 16.5], [15, 21.5], [-14.6, -16.4]]) limb([[x0, 12, s], [mix(x0, x1, 0.5), 7.4, s + 0.8], [x1, -0.4, s + 1]], [0.3, 0.24, 0.3], BARK, 4);
      for (let i = 0; i < 15; i++) { const q = -17 + i * 2.5; blob(q, 15 + r(-0.3, 0.6), s + r(-1.2, 1.2), r(1.7, 2.5), r(0.9, 1.3), r(1.6, 2.2), i % 3 === 1 ? PINK : i % 5 === 3 ? FLAME : GREEN, i % 2); }
      for (let i = 0; i < 20; i++) { const q = -14 + i * 1.5, len = Math.abs(q) < 8 ? r(1.6, 4.2) : r(3, 5.5); vine(q, 12.9, s - r(0.3, 1.6), len, i % 2 ? pick(BLOOM) : null); }
      for (let i = 0; i < 7; i++) { const q = i / 7 * TAU; blob(x + 1 + Math.cos(q) * 7, 24 + r(-2, 1), s + Math.sin(q) * 7, r(4.4, 5.6), r(2, 2.8), r(4.4, 5.6), GREEN); }
      blob(x + 1, 27, s, 6, 3, 6, GREEN);
      for (let i = 0; i < 12; i++) flower(x + r(2.4, 9), r(0.9, 1.15), s - r(5, 9), 0.5, pick(BLOOM), 0.4);
    }

    // ---------- ③ 滝の大岩壁 ----------
    {
      const S0 = 192, N = 22, D = 3, LEVEL = [-0.8, 4, 9, 15, 21, 27, 31], tall = (s) => (0.35 + 0.65 * ease(190, 206, s)) * (1 - 0.72 * ease(246, 258, s));
      const P = (i, j) => { const s = S0 + i * D, n = hash(i, j * 3); return [bank(s, 1) + 2.4 + LEVEL[j] * 0.09 + (n - 0.5) * 1.6 + (j % 2 ? 0.5 : 0), LEVEL[j] < 0 ? -0.8 : (LEVEL[j] + (n - 0.5) * 2.2) * tall(s), s + (hash(i, j + 40) - 0.5)]; };
      for (let i = 0; i < N; i++) {
        for (let j = 0; j < LEVEL.length - 1; j++) { const o = [P(i, j)[0] + 30, 8, S0 + i * D + 14], col = (k) => (hash(i * 3 + k, j) < 0.17 + j * 0.03 ? any(MOSS, i, k) : any(CLIFF, i * 2 + k, j)); face(o, P(i, j), P(i + 1, j), P(i + 1, j + 1), col(0)); face(o, P(i, j), P(i + 1, j + 1), P(i, j + 1), col(1)); }
        const J = LEVEL.length - 1, a = P(i, J), b = P(i + 1, J), o = [a[0] + 10, -60, a[2]]; quad(o, a, b, [b[0] + 24, b[1] + 3, b[2]], [a[0] + 24, a[1] + 3, a[2]], any(MOSS, i, 2));
        if (i % 2) blob(a[0] + 2.5, a[1] + 1.3, a[2], r(2.4, 3.6), r(1.6, 2.4), r(2, 3), i % 6 === 3 ? PINK : GREEN);
      }
      for (let i = 0; i < 9; i++) { const s = S0 + 8 + i * 6.4, q = P(Math.round((s - S0) / D), 5); tree(q[0] + r(6, 12), s, q[1] + r(7, 11), 0.6, i % 4 === 2 ? FLAME : GREEN, false); }
      for (const { x, s, w } of FALLS) for (let k = 0; k < 4; k++) { const e = (k - 1.5) * w * 0.42; blob(x - r(0.5, 2.2), 0, s + e, r(0.7, 1.4), r(0.5, 0.95), r(0.7, 1.3), [...CLIFF, MOSS[0]], 0); }
    }

    // ---------- ④ 高床の家・桟橋・提灯 ----------
    const lantern = (x, y, s, k = 1, color = '#ffb84d') => { const f = frame(x, y, s, 0, k); slab(f, 0, 0.5, 0, 0.3, 0.1, 0.3, '#7a4a35'); loft([0, 0.14, 0.38, 0.52].map((h, i) => Array.from({ length: 6 }, (_, j) => f(Math.cos(j / 6 * TAU) * [0.16, 0.34, 0.34, 0.16][i], h, Math.sin(j / 6 * TAU) * [0.16, 0.34, 0.34, 0.16][i]))), () => color, 'glow', { from: true }); };
    const string = (a, b, sag, n, lamps = true) => { let p = a; for (let i = 1; i <= n; i++) { const t = i / n, q = [mix(a[0], b[0], t), mix(a[1], b[1], t) - sag * 4 * t * (1 - t), mix(a[2], b[2], t)]; limb([p, q], 0.04, '#6b4c3a', 3); if (lamps && i < n) lantern(q[0], q[1] - 0.62, q[2], 1, ['#ffb84d', '#ff7d5a', '#ffe08a'][i % 3]); p = q; } };
    const house = (x, s, yaw, w, d, floor, wall, roof = THATCH) => {
      const f = frame(x, 0, s, yaw), L = w / 2 + 1, B = d / 2 + 1;
      for (const a of [-1, 0, 1]) for (const b of [-1, 1]) { limb([f(a * (L - 0.3), -1, b * (B - 0.3)), f(a * (L - 0.3), floor, b * (B - 0.3))], 0.18, WOOD[1], 5); const p = f(a * (L - 0.3), 0, b * (B - 0.3)); ring(p[0], p[2], 0.55); }
      slab(f, 0, floor, 0, w + 2, 0.24, d + 2, (k, i) => WOOD[i % 3]);
      slab(f, 0, floor + 0.24, -0.2, w, 2.7, d, (k, i) => (i % 2 ? wall : new THREE.Color(wall).multiplyScalar(0.86).getStyle()));
      for (const e of [-1, 1]) { slab(f, e * w * 0.3, floor + 1.2, d / 2 - 0.2, 1, 1, 0.1, '#ffe39a', 'glow'); slab(f, e * w * 0.3, floor + 1.05, d / 2 - 0.15, 1.3, 0.16, 0.24, WOOD[1]); }
      slab(f, 0, floor + 0.24, d / 2 - 0.2, 1.1, 2, 0.1, '#7a4a35');
      const y = floor + 2.8, R = (kx, kz, h) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => f(a * kx, y + h, b * kz)); // わらぶき。軒が反る
      loft([R(L + 0.6, B + 0.6, -0.15), R(L * 0.72, B * 0.66, 1.1), R(L * 0.4, B * 0.3, 2.7), R(L * 0.46, 0.14, 3.5)], (k, i) => roof[(k + i) % roof.length], undefined, { from: true });
      for (const a of [-1, 1]) { const p = f(a * L, y - 0.9, B + 0.4); lantern(...p, 1.15, '#ff9d4a'); limb([f(-L + 0.1, floor + 0.9, a * (B - 0.1)), f(L - 0.1, floor + 0.9, a * (B - 0.1))], 0.07, WOOD[0], 4); }
    };
    const disc = new THREE.RingGeometry(0.72, 1, 9).rotateX(-Math.PI / 2); shape('foam', disc);
    const ring = (x, s, k) => { if (Math.abs(x) - k > 6.5) put('foam', { x, y: 0.05, s, w: k, h: 1, d: k, color: '#f2fffa', look: 'glow' }); };
    const pier = (x0, x1, s, y = 0.75, wide = 1.7) => { const f = world(0, s), n = Math.ceil(Math.abs(x1 - x0) / 0.7); for (let i = 0; i < n; i++) slab(f, mix(x0, x1, (i + 0.5) / n), y + hash(i, s) * 0.06, 0, 0.6, 0.14, wide, WOOD[i % 3]); for (let i = 0; i <= n; i += 4) for (const b of [-1, 1]) { const x = mix(x0, x1, i / n); limb([[x, -0.8, s + b * wide * 0.5], [x, y + 0.35, s + b * wide * 0.5]], 0.12, WOOD[1], 5); ring(x, s + b * wide * 0.5, 0.35); } };
    house(-17.5, 298, 0.5, 5.4, 4.4, 1.7, '#f2d8a4'); house(-20.5, 312, 0.35, 5, 4.6, 2.5, '#7fd0c4', ['#e88a5a', '#d97a4d', '#f19c68']); house(-16.8, 325, 0.55, 5.6, 4.4, 1.5, '#f7b7a0');
    house(-21.5, 340, 0.4, 6, 5, 2.8, '#ffe08a'); house(-28, 326, 0.3, 6, 5, 5, '#f2d8a4', ['#e88a5a', '#d97a4d', '#f19c68']);
    pier(-25, -9.4, 305.5); pier(-24, -9, 332.5); pier(-26, -10, 347);
    for (const [s, x] of [[305.5, -9.6], [318, -10.4], [332.5, -9.2], [347, -10.2]]) { limb([[x, -0.8, s], [x, 5.4, s]], 0.13, WOOD[1], 5); ring(x, s, 0.45); }
    string([-9.6, 5.3, 305.5], [-10.4, 5.3, 318], 0.8, 7); string([-10.4, 5.3, 318], [-9.2, 5.3, 332.5], 0.8, 8); string([-9.2, 5.3, 332.5], [-10.2, 5.3, 347], 0.8, 8); string([-9.6, 5.3, 305.5], [-16, 5.4, 297], 0.6, 5);
    const canoe = (x, s, yaw, col) => { const f = frame(x, 0, s, yaw), R = (z, w, y) => [f(-w, y, z), f(-w * 0.6, -0.1, z), f(w * 0.6, -0.1, z), f(w, y, z)]; loft([R(-2.1, 0.08, 0.75), R(-1.1, 0.5, 0.48), R(1.1, 0.5, 0.48), R(2.1, 0.08, 0.75)], (k, i) => (i === 3 ? '#8a5f3e' : col)); };
    canoe(-10.6, 312, 0.15, '#ff7d5a'); canoe(-11.4, 339, -0.2, '#ffd257'); canoe(-12.6, 301.6, 1.2, '#4cb8c9');

    // 頭上のつり橋
    {
      const s = 356, A = [-25.5, 12.6], B = [21.5, 12.8], n = 46, y = (t) => mix(A[1], B[1], t) - 3.1 * 4 * t * (1 - t) + 0.1, f = world(0, s), p = (t, up, e) => [mix(A[0], B[0], t), y(t) + up * (1.15 + 1.2 * (2 * t - 1) ** 2), s + e * 1.05];
      for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; if (hash(i, 77) > 0.06) slab(f, mix(A[0], B[0], t), y(t) + (hash(i, 3) - 0.5) * 0.08, 0, 0.82, 0.14, 2.1, WOOD[i % 3]); if (i % 2 === 0) for (const e of [-1, 1]) limb([p(t, 0, e), p(t, 1, e)], 0.045, '#d9c08a', 3); }
      for (const e of [-1, 1]) for (let i = 0; i < 16; i++) for (const up of [0, 1]) limb([p(i / 16, up, e), p((i + 1) / 16, up, e)], 0.085, '#e3cd98', 4);
      for (let i = 1; i < 8; i++) { const t = i / 8; lantern(mix(A[0], B[0], t), y(t) - 0.85, s - 1.1, 1.15, ['#ffb84d', '#ff7d5a', '#ffe08a'][i % 3]); }
      for (const [x, y0] of [A, B]) { for (const e of [-1, 1]) limb([[x, -0.5, s + e * 1.3], [x, y0 + 3.4, s + e * 1.1]], [0.5, 0.36], BARK, 6); limb([[x, y0 + 2.7, s - 1.9], [x, y0 + 2.7, s + 1.9]], 0.25, WOOD[1], 5); slab(f, x + Math.sign(x) * 1.5, -0.5, 0, 4, y0 + 0.5, 4.2, (k, i) => any([...CLIFF, MOSS[0]], i, x), undefined, 0.8); }
    }

    // ---------- ⑤ 石の門 ----------
    {
      const s = 452;
      for (const [x, e] of [[-18.3, -1], [18, 1]]) {
        const f = world(x, s);
        [[5.4, 3.4, 5.4], [4.6, 4, 4.6], [4.2, 4, 4.2], [4.9, 1.2, 5]].reduce((y, [w, h, d], k) => { slab(f, 0, y, 0, w, h, d, (a, i) => any(k % 2 ? STONE : [...STONE, MOSS[1]], i + k, x), undefined, k === 3 ? 1 : 0.94); return y + h; }, -0.5);
        slab(f, -e * 0.3, 5.3, 2.3, 2, 2.6, 0.5, '#c7cdb8', undefined, 0.8); for (const q of [-0.45, 0.45]) slab(f, -e * 0.3 + q, 6.6, 2.55, 0.5, 0.26, 0.2, '#4c5a4c'); slab(f, -e * 0.3, 5.8, 2.55, 1, 0.2, 0.2, '#4c5a4c'); // 小さな顔
        [[4, 1.5], [2.8, 1.6], [1.6, 2]].reduce((y, [w, h]) => { slab(f, 0, y, 0, w, h, w, (a, i) => any([...STONE, ...MOSS], i + h, x), undefined, 0.8); return y + h; }, 14);
        limb([[x - e * 1.6, 13, s - 2.4], [x - e * 2.2, 8, s - 2.8], [x - e * 1.6, 4, s - 2.9], [x - e * 0.4, -0.5, s - 3.3]], [0.5, 0.46, 0.4, 0.6], BARK, 5);
        limb([[x + e, 14, s - 2.3], [x + e * 1.3, 7, s - 2.7], [x + e * 2.6, -0.5, s - 3.2]], [0.5, 0.4, 0.5], BARK, 5);
      }
      for (let i = 0; i < 13; i++) { const x = -16.2 + i * 2.7, q = (i - 6) / 6, y = 11.2 + 1.5 * (1 - q * q); slab(world(x, s), 0, y, 0, 2.66, 2 - hash(i, 5) * 0.2, 3.6, (k, a) => any(a % 2 ? STONE : [...STONE, MOSS[0]], i, a)); if (i % 2) { slab(world(x, s), 0, y + 0.5, 1.9, 1, 1, 0.3, '#e0b04a', undefined, 0.5); } blob(x, y + 2.2, s, 1.6, 0.6, 1.6, i % 4 === 2 ? PINK : GREEN, 0); }
      for (let i = 0; i < 15; i++) { const x = -14 + i * 2; vine(x, 11.3, s - 1.7, Math.abs(x) < 8 ? r(1.4, 3) : r(2, 4.5), i % 3 === 1 ? pick(BLOOM) : null); }
    }

    // ---------- 岸の木立 ----------
    const busy = (s, side) => (side > 0 ? (s > 6 && s < 54) || (s > 186 && s < 258) || (s > 346 && s < 364) : s > 348 && s < 364) || Math.abs(s - 124) < 11 || Math.abs(s - 452) < 8;
    for (const side of [-1, 1]) {
      for (let s = 3; s < LOOP - 2; s += 7.5) { // 水ぎわの木
        const q = s + r(-1.5, 1.5); if (busy(q, side)) continue;
        const x = edge(q, side, 6) + r(2.2, 4.4), k = rnd();
        if (k < 0.3) palm(side * x, q, r(8.5, 12), -side * r(1, 3.2));
        else tree(side * (x + 1), q, r(12, 17), r(0.7, 1.15), k > 0.9 ? PINK : k > 0.82 ? FLAME : k > 0.77 ? GOLD : GREEN, true, -side * r(0.5, 2.5));
      }
      for (let s = 2; s < LOOP - 2; s += 7) { // 奥の木立
        const q = s + r(-2, 2); if (side > 0 && q > 184 && q < 258) continue;
        const x = edge(q, side, 4) + (side > 0 && q > 4 && q < 56 ? r(22, 30) : r(11, 22)); tree(side * x, q, r(17, 27), 0.9, rnd() < 0.13 ? pick([PINK, GOLD, FLAME]) : GREEN, false);
      }
      for (let s = 1; s < LOOP - 1; s += 3.1) { // 下草：大きな葉・茂み・花
        const q = s + r(-1, 1); if (busy(q, side)) continue;
        const k = rnd(), e = edge(q, side, 4);
        if (k < 0.36) { const z = r(1.7, 3.1); plant(side * (e + z * 1.15 + r(0, 1)), q, z); } else if (k < 0.72) { const z = r(1, 1.9); blob(side * (e + z * 1.3 + r(0, 1.4)), 0.9, q, z, z * 0.85, z, rnd() < 0.18 ? pick([PINK, FLAME]) : GREEN, z > 1.5 ? 1 : 0); for (let i = 0; i < 3; i++) flower(side * (e + 1 + (i ? r(0, z * 1.6) : z)), r(1, 1.15) + (i ? 0 : z * 0.15), q - z * 1.15, r(0.32, 0.5), pick(BLOOM), -side * 0.5); }
        const b = bank(q, side); for (let i = 0; i < 2; i++) { const x = side * (b + r(0.3, 1.5)); rnd() < 0.5 ? flower(x, r(0.5, 0.75), q + r(-1, 1), r(0.25, 0.36), pick(BLOOM), -side * 0.5) : blob(x, 0.25, q + r(-1, 1), r(0.4, 0.9), r(0.35, 0.6), r(0.4, 0.9), rnd() < 0.5 ? [...STONE, MOSS[0]] : LEAF, 0); }
      }
      for (let s = 4; s < LOOP - 4; s += 5.5) { // 蓮の葉と、水から出た根
        const q = s + r(-2, 2); if ((side > 0 && ((q > 388 && q < 432) || (q > 190 && q < 250))) || (side < 0 && q > 290 && q < 352)) continue;
        for (let i = 0; i < 3; i++) { const x = side * (bank(q, side) - r(1.2, 4.6)), z = q + r(-1.8, 1.8), R = r(0.45, 0.95), col = pick([...LIME, LEAF[3]]), a0 = rnd() * 6; for (let j = 0; j < 7; j++) { const p = (k) => [x + Math.cos(a0 + k * 0.8) * R, 0.1, z + Math.sin(a0 + k * 0.8) * R]; face([x, -9, z], [x, 0.07, z], p(j), p(j + 1), j % 3 ? col : LEAF[3]); } if (i === 0) flower(x, 0.4, z, 0.42, pick(['#ff8fbd', '#ffd0e2', '#ffffff'])); }
      }
      for (let s = 20; s < LOOP; s += 40) { // 岸から水へ伸びる、絡まる根
        const q = s + r(-5, 5); if (busy(q, side) || (side > 0 && q > 384 && q < 434)) continue;
        const b = bank(q, side); for (let i = 0; i < 4; i++) { const z = q + (i - 1.5) * 1.5; limb([[side * (b + 2.2), 0.7, z], [side * (b + 0.4), 0.78, z + r(-0.7, 0.7)], [side * (b - 1), 0.5, z + r(-1, 1)], [side * (b - 2), -0.5, z + r(-1.2, 1.2)]], [0.3, 0.24, 0.2, 0.12], BARK, 5); }
      }
    }

    let i = 0;
    for (const [key, points] of heaps) {
      const [n, color, look] = key.split('|'), g = new THREE.BufferGeometry(), name = `heap${i++}`;
      g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.computeVertexNormals();
      shape(name, g); put(name, { x: 0, y: 0, s: n * 60 + 30, w: 1, h: 1, d: 1, color, look });
    }
  },

  far({ far }) {
    // 霞んだ山なみ。奥ほど淡い
    const ridge = (R, base, seed, peaks, steep) => {
      const n = 90, pos = [], top = (i) => { const a = i / n; let h = base; for (const [k, m] of peaks) h += m * Math.abs(Math.sin(a * k + seed)) ** steep; return h + 4 * hash(i, seed); };
      for (let i = 0; i < n; i++) { const p = (j) => { const q = -1.75 + 3.5 * j / n; return [Math.sin(q) * R, -Math.cos(q) * R]; }, [x0, z0] = p(i), [x1, z1] = p(i + 1), a = top(i), b = top(i + 1); pos.push(x0, -40, z0, x1, -40, z1, x1, b, z1, x0, -40, z0, x1, b, z1, x0, a, z0); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
    };
    far(new THREE.CircleGeometry(20, 28), { color: '#fffbe0', x: -95, y: 118, z: -350 });
    far(ridge(345, 44, 1.3, [[9, 46], [23, 16]], 1.4), { color: '#b5dfdc', z: 0 });
    far(ridge(318, 24, 4.1, [[13, 38], [31, 10]], 1.2), { color: '#9cd3c6', z: 0 });
    // 遠くの大きな滝：台地から3段に落ちる
    const mesa = new THREE.Shape([[-62, -30], [-54, 30], [-44, 66], [-30, 74], [-12, 78], [14, 76], [30, 80], [44, 68], [54, 34], [66, -30]].map(([x, y]) => new THREE.Vector2(x, y)));
    far(new THREE.ShapeGeometry(mesa), { color: '#8fcabb', x: 46, z: -306 });
    far(new THREE.ShapeGeometry(new THREE.Shape([[-9, 77], [9, 76.4], [10, 44], [15, 42], [17, -10], [-15, -10], [-13, 40], [-8, 43]].map(([x, y]) => new THREE.Vector2(x, y)))), { color: '#f4fffb', x: 46, z: -305 });
    far(new THREE.ShapeGeometry(new THREE.Shape([[-4, 74], [-2, 74], [-3, 0], [-6, 0]].map(([x, y]) => new THREE.Vector2(x, y)))), { color: '#c9efe9', x: 48, z: -304 });
    far(new THREE.ShapeGeometry(new THREE.Shape([[26, 78], [30, 79], [31, 0], [26, 0]].map(([x, y]) => new THREE.Vector2(x, y)))), { color: '#e6fbf5', x: 46, z: -304 });
    far(ridge(290, 8, 2.2, [[17, 20], [41, 7]], 1), { color: '#84c5ab', z: 0 });
    far(new THREE.CircleGeometry(34, 20).scale(1.7, 0.5, 1), { color: '#eafaf0', x: 46, y: 12, z: -286, opacity: 0.55 });
  },

  live({ root, LOOP, rnd, calm }) {
    const M = new THREE.Matrix4(), B = new THREE.Matrix4(), T = new THREE.Matrix4(), C = (c) => new THREE.Color(c);
    const ahead = (s, d) => { let k = (((s - d) % LOOP) + LOOP) % LOOP; if (k > LOOP - 60) k -= LOOP; return k; };
    const add = (o) => { o.frustumCulled = false; root.add(o); return o; };

    // ---------- 水面：船について来る網。模様は川の場所に固定 ----------
    const X = [-37, -33.5, -30, -26.5, -23, -19.8, -16.8, -14, -11.4, -9, -6.8, -5.1, -3.4, -1.7, 0]; for (let i = X.length - 2; i >= 0; i--) X.push(-X[i]);
    const R0 = -13, R1 = Math.ceil(178 / CELL), at = [], id = [], mid = [];
    for (let j = R0; j < R1; j++) for (let i = 0; i < X.length - 1; i++) {
      const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], t = (i + j) & 1 ? [[0, 1, 2], [0, 2, 3]] : [[0, 1, 3], [1, 2, 3]];
      for (const k of t) { const P = k.map((n) => q[n]), cx = P.reduce((a, p) => a + X[p[0]], 0) / 3, cs = P.reduce((a, p) => a + p[1], 0) / 3; for (const [a, b] of P) { at.push(X[a], 0, -b * CELL); id.push(a, b); mid.push(cx, cs); } }
    }
    const grid = new THREE.BufferGeometry();
    grid.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); grid.setAttribute('cell', new THREE.Float32BufferAttribute(id, 2)); grid.setAttribute('mid', new THREE.Float32BufferAttribute(mid, 2));
    const uni = { uRow: { value: 0 }, uTime: { value: 0 }, uFlow: { value: 0 }, cDeep: { value: C('#0f9a8c') }, cMid: { value: C('#1fb9a8') }, cLite: { value: C('#63dcc6') }, cSide: { value: C('#128a72') }, cFoam: { value: C('#f4fffa') } };
    const water = new THREE.MeshBasicMaterial();
    water.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uni);
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>
attribute vec2 cell, mid;
uniform float uRow, uTime;
uniform vec3 cDeep, cMid, cLite, cSide, cFoam;
flat varying vec3 vTone;
varying vec2 vAt;
float h2( vec2 p ) { p = fract( p * vec2( 0.1031, 0.1137 ) + 0.17 ); p += dot( p, p.yx + 19.19 ); return fract( ( p.x + p.y ) * p.x * 7.3 ); }
float wave( vec2 p ) { return sin( p.y * ${(K * 44).toFixed(7)} + p.x * 0.42 - uTime * 1.9 ) * 0.5 + sin( p.y * ${(K * 71).toFixed(7)} - p.x * 0.75 - uTime * 2.6 ) * 0.32 + sin( p.y * ${(K * 23).toFixed(7)} + p.x * 1.1 + uTime * 1.3 ) * 0.3; }`)
        .replace('#include <begin_vertex>', `vec3 transformed = position;
float row = mod( cell.y + uRow, 200.0 );
vec2 jit = vec2( h2( vec2( cell.x, row ) ), h2( vec2( row, cell.x + 31.0 ) ) ) - 0.5;
transformed.x += jit.x * 0.9; transformed.z -= jit.y * 1.3;
vAt = vec2( transformed.x, ( cell.y + uRow ) * ${CELL.toFixed(1)} + jit.y * 1.3 );
float calmK = smoothstep( 5.5, 10.0, abs( position.x ) );
transformed.y = mix( -0.13, -0.2, calmK ) + wave( vAt ) * mix( 0.1, 0.15, calmK ); // y=-0.01 を超えない（渦と的が上に出るように）
vec2 mp = vec2( mid.x, mod( mid.y + uRow, 200.0 ) * ${CELL.toFixed(1)} );
float slope = wave( mp + vec2( 0.5, -0.7 ) ) - wave( mp - vec2( 0.5, -0.7 ) ) + ( h2( floor( mp * 3.1 ) ) - 0.5 ) * 0.55;
vec3 flat0 = mix( cMid, cSide, calmK * 0.75 );
vTone = slope > 0.0 ? mix( flat0, cLite, min( slope * 0.75, 0.8 ) ) : mix( flat0, cDeep, min( -slope * 1.1, 0.85 ) );
float gl = h2( floor( mp * 2.3 ) + 7.0 );
vTone = mix( vTone, mix( cLite, cFoam, 0.2 ), step( 0.93, gl ) * smoothstep( 0.55, 1.0, sin( uTime * 2.2 + gl * 900.0 ) ) * mix( 0.7, 0.4, calmK ) ); // きらめき`);
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
flat varying vec3 vTone;
varying vec2 vAt;
uniform float uTime, uFlow;
uniform vec3 cLite, cFoam;
${BANK}
float h1( float p ) { return fract( sin( p * 127.1 ) * 437.58 ); }
float dashLine( float off, float s, float len, float fill, float w, float fw ) { float q = fract( s / len ), m = smoothstep( 0.0, 0.12, q ) * smoothstep( fill, fill - 0.2, q ); return smoothstep( w * m + fw, w * m, abs( off ) ) * step( 0.01, m ) * min( 1.0, 2.2 * w / fw ); }`)
        .replace('#include <color_fragment>', `
vec3 tone = vTone; float fx = fwidth( vAt.x ), S = vAt.y - uFlow;
// 流れの筋
float col = floor( vAt.x / 1.15 ), hc = h1( col );
tone = mix( tone, cLite, 0.6 * dashLine( fract( vAt.x / 1.15 ) - 0.5 + 0.2 * sin( vAt.y * ${(K * 30).toFixed(7)} + col ), S + hc * 24.0, hc > 0.5 ? 16.0 : 24.0, 0.3 + 0.2 * h1( col + 9.0 ), 0.06, fx ) );
// 車線の境：透けた水色の流れの筋。白と朱は、魚と的のためにとっておく
float wob = 0.1 * sin( vAt.y * ${(K * 48).toFixed(7)} );
float lane = dashLine( abs( vAt.x ) - 1.7 - wob, S, 8.0, 0.74, 0.1, fx ) + dashLine( abs( vAt.x ) - 5.1 - wob, S + 4.0, 12.0, 0.95, 0.09, fx );
tone = mix( tone, vec3( 0.48, 0.9, 0.88 ), 0.72 * min( 1.0, lane ) );
// 岸ぎわの泡
float gap = bankAt( vAt.y, vAt.x < 0.0 ? -1.0 : 1.0 ) - abs( vAt.x ), lap = 0.3 * sin( vAt.y * ${(K * 90).toFixed(7)} + uTime ) + 0.25 * sin( vAt.y * ${(K * 210).toFixed(7)} - uTime * 1.7 );
tone = mix( tone, cFoam, 0.92 * step( gap, 0.7 + lap ) + 0.5 * step( abs( gap - 1.7 - lap * 1.4 ), 0.13 ) );
diffuseColor.rgb = tone;`);
    };
    water.customProgramCacheKey = () => 'river-water';
    const sea = add(new THREE.Mesh(grid, water));

    // ---------- 浮き玉：車線の境に並ぶ ----------
    const GAP = 6, NB = Math.ceil((SEE + 20) / GAP), ball = new THREE.IcosahedronGeometry(0.2, 0), buoys = add(new THREE.InstancedMesh(ball, new THREE.MeshLambertMaterial({ flatShading: true }), NB * 2)), BALL = [C('#ff6a4d'), C('#fffdf2')];

    // ---------- 滝 ----------
    const fp = [], fu = [], S0 = 220;
    FALLS.forEach(({ x, s, w, top, along: [ax, as] }, n) => { const rows = 9, cols = 4, P = (i, j) => { const v = j / rows, e = (i / cols - 0.5) * w * (0.85 + 0.35 * v), out = 1.5 * Math.sqrt(v) - 0.4 - 0.25 * Math.abs(i - 2); return [[x + ax * e - as * out, top * (1 - v) - 0.2, -(s + as * e + ax * out - S0)], [i / cols * w + n * 13, v * top]]; };
      for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) { const [p, u] = P(i + a, j + b); fp.push(...p); fu.push(...u, top); } });
    const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.Float32BufferAttribute(fp, 3)); fg.setAttribute('run', new THREE.Float32BufferAttribute(fu, 3));
    const fm = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    fm.onBeforeCompile = (s) => { s.uniforms.uTime = uni.uTime;
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 run; varying vec3 vRun;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRun = run;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vRun; uniform float uTime;\nfloat h1( float p ) { return fract( sin( p * 127.1 ) * 437.58 ); }').replace('#include <color_fragment>', `float c = floor( vRun.x / 0.55 ), q = fract( vRun.y / ( 7.0 + 5.0 * h1( c ) ) - uTime * ( 1.1 + 0.5 * h1( c + 3.0 ) ) + h1( c + 7.0 ) );
diffuseColor.rgb = q < 0.45 ? vec3( 0.86, 0.99, 0.97 ) : q < 0.75 ? vec3( 0.55, 0.9, 0.88 ) : vec3( 0.33, 0.76, 0.76 );
diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.95, 1.0, 0.99 ), smoothstep( 0.72, 1.0, vRun.y / vRun.z ) );`); };
    fm.customProgramCacheKey = () => 'river-falls';
    const falls = add(new THREE.Mesh(fg, fm));
    // 虹（霧で白くならないよう、ここで描く）
    const rp = [], rc = [];
    ['#ff6a6a', '#ffab4f', '#fff067', '#6fe493', '#5fb4ff', '#a98aff'].forEach((col, k) => { const c = C(col).toArray(), P = (i, R) => { const q = Math.PI * i / 24; return [29 + Math.cos(q) * R * 0.86, Math.sin(q) * R - 0.5, 11 - Math.cos(q) * 6]; }; for (let i = 0; i < 24; i++) { const r = 16.5 - k * 0.55, A = P(i, r), D = P(i + 1, r), E2 = P(i + 1, r - 0.55), F = P(i, r - 0.55); rp.push(...A, ...D, ...E2, ...A, ...E2, ...F); for (let n = 0; n < 6; n++) rc.push(...c); } });
    const rg = new THREE.BufferGeometry(); rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3)); rg.setAttribute('color', new THREE.Float32BufferAttribute(rc, 3));
    const bow = add(new THREE.Mesh(rg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true, opacity: 0.5, depthWrite: false, fog: false })));
    const NM = FALLS.length * 5, mist = add(new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#f6fffc', transparent: true, opacity: 0.5, depthWrite: false }), NM));

    // ---------- 鳥の群れ ----------
    const bird = (() => { const p = [], c = [], t = (col, ...v) => { p.push(...v.flat()); for (let i = 0; i < 3; i++) c.push(...C(col).toArray()); }, W = '#ffffff';
      const n = [0, 0.05, -0.75], up = [0, 0.2, -0.1], dn = [0, -0.17, -0.1], l = [-0.17, 0, -0.1], q = [0.17, 0, -0.1], e = [0, 0.02, 0.55]; // 頭は -Z
      for (const [a, b] of [[up, l], [l, dn], [dn, q], [q, up]]) { t(W, n, a, b); t(W, e, b, a); }
      t('#ffe27a', [-0.09, 0.07, -0.68], [0.09, 0.07, -0.68], [0, -0.05, -0.98]); t('#ffd34d', [-0.07, 0.02, 0.45], [0.07, 0.02, 0.45], [-0.14, -0.02, 1.35]); t('#4db7ff', [-0.07, 0.02, 0.45], [0.07, 0.02, 0.45], [0.14, -0.02, 1.3]);
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; })();
    const wing = (() => { const c = [], g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.3, 0, 0, 0.3, 0.65, 0.04, -0.28, 0, 0, 0.3, 0.6, 0.02, 0.24, 0.65, 0.04, -0.28, 0.65, 0.04, -0.28, 0.6, 0.02, 0.24, 1.35, 0, 0.16], 3)); for (const k of ['#ffffff', '#ffe27a', '#58c2ff']) for (let i = 0; i < 3; i++) c.push(...C(k).toArray()); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; })();
    const feather = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), FLOCK = [[62, -6, 15, 11], [150, 12, 14, 12], [214, 8, 20, 13], [282, -8, 15, 12], [384, 2, 16, 13], [470, 6, 17, 12]], PER = 7, N = FLOCK.length * PER; // [s, x, 高さ, 輪の半径]
    const bodies = add(new THREE.InstancedMesh(bird, feather, N)), wings = add(new THREE.InstancedMesh(wing, feather, N * 2)), BIRD = ['#ff5a4a', '#ff7fb0', '#ffb52e', '#39c6e6', '#ff5a4a', '#7be04f'].map(C);
    const own = Array.from({ length: N }, () => [rnd() * 0.9, rnd() * 2.4 - 1.2, rnd() * 3, rnd() * TAU]);
    for (let i = 0; i < N; i++) { const c = BIRD[(i + Math.floor(i / PER)) % BIRD.length]; bodies.setColorAt(i, c); wings.setColorAt(i * 2, c); wings.setColorAt(i * 2 + 1, c); }

    const hide = T.clone().makeScale(0, 0, 0), E = new THREE.Euler();
    const waveY = (x, s, t) => -0.13 + 0.1 * (Math.sin(s * K * 44 + x * 0.42 - t * 1.9) * 0.5 + Math.sin(s * K * 71 - x * 0.75 - t * 2.6) * 0.32 + Math.sin(s * K * 23 + x * 1.1 + t * 1.3) * 0.3);
    return (time, dist) => {
      const d = ((dist % LOOP) + LOOP) % LOOP, t = time % 1000, row = Math.floor(d / CELL);
      uni.uRow.value = row; uni.uTime.value = t; uni.uFlow.value = (time * 4) % 480; sea.position.z = d - row * CELL;
      const b0 = Math.floor((d - 18) / GAP);
      for (let i = 0; i < NB; i++) { const n = b0 + i, s = n * GAP; for (let k = 0; k < 2; k++) { const x = k ? 1.7 : -1.7; M.makeScale(1, 0.85, 1).setPosition(x, waveY(x, s, t) + 0.07, d - s); buoys.setMatrixAt(i * 2 + k, M); buoys.setColorAt(i * 2 + k, BALL[((n % 2) + 2) % 2]); } }
      buoys.instanceMatrix.needsUpdate = true; buoys.instanceColor.needsUpdate = true;
      const a = ahead(S0, d), show = a < SEE + 20 && a > -50; falls.visible = mist.visible = show; bow.visible = show && a < 150; bow.material.opacity = 0.5 * Math.min(1, Math.max(0, (150 - a) / 50)); // 遠くでは消えている
      if (show) { falls.position.z = bow.position.z = -a; mist.position.z = -a;
        for (let i = 0; i < NM; i++) { const f = FALLS[i % FALLS.length], k = Math.floor(i / FALLS.length), u = (t * 0.35 + k / 5 + hash(i, 2)) % 1, e = (hash(i, 8) - 0.5) * f.w, z = (0.7 + 1.5 * u) * (1 - u * u * u) * (0.6 + f.w * 0.09); M.makeScale(z, z * 0.8, z).setPosition(f.x - 1.6 - u * 1.4 + f.along[0] * e, 0.3 + u * 2.6, -(f.s + e - S0)); mist.setMatrixAt(i, M); }
        mist.instanceMatrix.needsUpdate = true; }
      FLOCK.forEach(([s, x, y, R], n) => {
        const z = ahead(s, d), on = z < SEE && z > -30;
        for (let i = 0; i < PER; i++) { const k = n * PER + i;
          if (!on) { bodies.setMatrixAt(k, hide); wings.setMatrixAt(k * 2, hide); wings.setMatrixAt(k * 2 + 1, hide); continue; }
          const [lag, dy, dr, ph] = own[k], dir = n % 2 ? 1 : -1, q = dir * (t * (calm ? 0.25 : 0.5) - i * 0.17 - lag * 0.2) + n, rr = R + dr;
          B.makeRotationFromEuler(E.set(0, -q + (dir > 0 ? Math.PI : 0), dir * 0.3)).setPosition(x + Math.cos(q) * rr, y + dy + Math.sin(t + ph) * 0.5, -z + Math.sin(q) * rr);
          bodies.setMatrixAt(k, B);
          const flap = Math.sin(t * (calm ? 5 : 10) + ph) * 0.75 + 0.15;
          for (const e of [0, 1]) { M.makeRotationFromEuler(E.set(0, 0, e ? Math.PI - flap : flap)).setPosition(e ? -0.1 : 0.1, 0.08, -0.05); wings.setMatrixAt(k * 2 + e, M.premultiply(B)); } }
      });
      bodies.instanceMatrix.needsUpdate = true; wings.instanceMatrix.needsUpdate = true;
    };
  },
};
