import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG } from '../config.js';

// 山の峠道：初秋の朝。深い緑の杉に、赤と橙の紅葉。霧の向こうに青い山並みが重なる。
// 1周の並び（s メートル）。カーブの外側に崖、内側に谷を置き、先がいつも見えるようにする
//   446〜 72  左カーブ。右は法枠の壁と岩、左は谷
//    85〜127  トンネル。出口がそのまま橋につながる
//   128〜180  赤いアーチ橋。左に谷川と滝
//   184〜268  左カーブ。左は棚田と湖と村の展望、右は岩と森
//   196〜250  右の岩壁に、ふさがれた旧道の口（近道の入口。中に入ったあとの景色は shortcut.js）
//   290〜440  右カーブ。左の斜面に停留所と鳥居、右は谷
const HAZE = '#c6d3da';
const TUNNEL = [85, 127], BRIDGE = [128, 180];
export const OLD_ROAD = { s: 236, x: 8.6, w: 4.4, h: 5.2, from: 196 }; // 旧道の口：位置・まん中・幅・高さ・砂利の始まり
const C = {
  rock: ['#8b8f93', '#7c8187', '#999a98', '#858078'], floor: ['#5d7148', '#667a4b', '#546944', '#7a7c48'],
  grass: ['#7f9650', '#8b9d55', '#748c4d', '#96994f'], dirt: ['#8f8468', '#998d6e'],
  water: ['#7fa9b8', '#88b2bf', '#76a0b1'], stream: ['#5f9aa4', '#6ea8b0'],
  concrete: '#b4b6b2', concreteDark: '#8e928f', rail: '#eef0ee', post: '#9aa2a4', steel: '#c6462f', steelDark: '#9c3427',
  bark: '#5b463a', wood: '#7a5a42', ink: '#23282c',
};
const CEDAR = [['#1f4a3c', '#2f6349'], ['#24523d', '#37704d'], ['#1c4340', '#2b5c50'], ['#2d5a3a', '#467a48']];
const MAPLE = [['#a8321f', '#d6512f'], ['#bb4d22', '#e67b35'], ['#b97a25', '#e3a73f'], ['#93372c', '#c4513a'], ['#6f8a3a', '#a0ad4a']];

const step01 = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const facet = (g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); n.computeVertexNormals(); return n; };
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const fuse = (...g) => facet(mergeGeometries(g.map((p) => { const n = p.index ? p.toNonIndexed() : p; n.deleteAttribute('uv'); return n; })));

// 決まった並びのでこぼこ。s は1周でつながる
const hash = (a, b) => { let h = Math.imul(a, 374761393) ^ Math.imul(b + 91, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function noise(x, s, cell) {
  const n = 480 / cell, X = x / cell, S = (((s % 480) + 480) % 480) / cell, ix = Math.floor(X), is = Math.floor(S);
  const f = (t) => t * t * (3 - 2 * t), u = f(X - ix), v = f(S - is), at = (a, b) => hash(ix + a, (is + b) % n);
  return mix(mix(at(0, 0), at(1, 0), u), mix(at(0, 1), at(1, 1), u), v) * 2 - 1;
}

export const mountain = {
  id: 'mountain', name: '山の峠道', dark: false,
  path: { x: [[26, 0], [10, 2], [2, 0.5]], y: [6, 2] },
  sky: [[0, HAZE], [0.06, HAZE], [0.2, '#adc6d6'], [0.42, '#83a9c6'], [1, '#5d8bb3']],
  fog: [HAZE, 55, CFG.view],
  road: { ground: null, asphalt: '#666b70', line: '#e9ebe6', center: '#c4a24c' },
  light: { hemi: ['#e2ecf6', '#93988a', 1.75], sun: ['#ffe2b6', 2.5, [-16, 25, 2]] },
  traffic: '#3b8890',

  build({ put, shape, rnd, LOOP, ROAD, clear }) {
    const r = (a, b) => a + (b - a) * rnd(), pick = (l) => l[Math.floor(rnd() * l.length)];
    const wrap = (s) => ((s % LOOP) + LOOP) % LOOP;
    const add = (kind, x, y, s, k, color, rot, look) => put(kind, { x, y, s, w: k, h: k, d: k, color, rot, look });
    const block = (x, y, s, w, h, d, color, look) => put('box', { x, y, s, w, h, d, color, look });
    // 幅 rad・てっぺん top の物を、先を隠さずに置けるか
    const fits = (x, s, rad, top) => top < 1.2 || [-3, 0, 3].every((k) => Math.abs(x) - rad >= clear(wrap(s + k), x < 0 ? -1 : 1));

    // ---------- 地形：u = 路肩からの距離 ----------
    const rise = (t, k, top) => (t < 0 ? 0 : top * (1 - Math.exp(-t * k / top)));
    const FORM = {
      cut: (u) => { const t = u - 4; return t < 0 ? 0 : Math.min(t * 2, 12 + (t - 6) * 0.55); },
      cliff: (u) => { const t = u - 4.4; return t < 0 ? 0 : Math.min(t * 1.9, 11 + (t - 5.8) * 0.62); },
      hill: (u) => rise(u - 3.5, 0.55, 46),
      valley: (u) => (u < 2.2 ? 0 : Math.max(-(u - 2.2) * 0.62, -25) + Math.max(0, u - 80) * 0.45),
      view: (u) => (u < 4.8 ? 0 : Math.max(-(u - 4.8) * 0.4, -20.5) + Math.max(0, u - 118) * 0.5),
    };
    const PLAN = { // [終わりの s, 形]。境目はなめらかに変わる
      '-1': [[74, 'valley'], [154, 'hill'], [298, 'view'], [440, 'hill'], [480, 'valley']],
      1: [[72, 'cut'], [130, 'hill'], [274, 'cliff'], [438, 'valley'], [480, 'cut']],
    };
    const kindAt = (side, s) => PLAN[side].find(([end]) => wrap(s) < end)[1];
    const gorge = (s) => step01(129, 141, s) * (1 - step01(167, 179, s));
    const EDGE_L = -ROAD - 1, EDGE_R = 10.9, MID = (TUNNEL[0] + TUNNEL[1]) / 2; // トンネルの上の山が、道をまたぐ範囲
    const inTunnel = (x, s) => {
      if (x > EDGE_L + 0.05 && x < EDGE_R - 0.05) return 0;
      const u = Math.max(0, Math.abs(x) - 13);
      return step01(0, 1, (22 + u * 0.5 - Math.abs(s - MID)) / (2.5 + u * 0.45));
    };
    const roof = (x, s) => 14.5 + Math.abs(x) * 0.28 + noise(x, s, 12) * 1.2;
    const bluff = (a, s) => 19 * step01(23, 32, a) * (1 - step01(62, 96, a)) * step01(162, 173, s) * (1 - step01(186, 208, s)); // 滝の落ちる高台
    function height(x, s) {
      s = wrap(s);
      const a = Math.abs(x), side = x < 0 ? -1 : 1, u = a - ROAD - (side > 0 && a > ROAD ? Math.min(a - ROAD, 2.4 * step01(186, 196, s) * (1 - step01(239, 247, s))) : 0); // 旧道の前は、崖を後ろへ下げる
      let y = 0;
      if (u > 0) {
        const soft = 1 + Math.min(u, 100) / 10; // 道から遠いほど、ゆるやかに次の形へ
        for (const k of [-7, -5, -3, -1, 1, 3, 5, 7]) y += FORM[kindAt(side, s + k * soft)](u) / 8;
        const rough = Math.min(1, Math.max(0, u - 4) / 7);
        y += (noise(x, s, 15) * 2.4 + noise(x + 50, s, 40) * 5 * Math.min(1, u / 40)) * rough;
        if (side < 0) y = mix(y, FORM.view(u) + noise(x, s, 15) * 0.5, step01(192, 206, s) * (1 - step01(274, 304, s))); // 展望の谷ははっきり
        if (side < 0 && s > 160 && s < 350) y = Math.max(y, -20.5);
        if (side < 0) y += bluff(a, s) * 1.35;
        y = Math.min(y, 0.75 + Math.max(0, a - clear(s, side) - 1.2) * 2.4); // カーブの先を隠さない高さまで
        y = mix(y, roof(x, s), inTunnel(x, s));
      }
      const g = gorge(s);
      if (g) y = mix(y, -30 + Math.max(0, -x - 60) * 0.35 + noise(x, s, 8) * 1.5, g); // 谷川
      return u <= 0.05 ? y - 0.08 : y;
    }

    // 三角形を、場所と色ごとに集める
    const heaps = new Map();
    const tri = (a, b, c, color, look = 'lit') => {
      const n = Math.floor((a[2] + b[2] + c[2]) / 3 / 60), key = `${n}|${color}|${look}`;
      if (!heaps.has(key)) heaps.set(key, []);
      for (const [x, y, s] of [a, b, c]) heaps.get(key).push(x, y, n * 60 + 30 - s);
    };
    const quad = (a, b, c, d, color, look) => { tri(a, b, c, color, look); tri(a, c, d, color, look); };
    const flush = () => { let i = 0; for (const [key, points] of heaps) {
      const [n, color, look] = key.split('|'), g = new THREE.BufferGeometry(), name = `heap${i++}`;
      g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.computeVertexNormals();
      shape(name, g); put(name, { x: 0, y: 0, s: n * 60 + 30, w: 1, h: 1, d: 1, color, look });
    } };

    const COLS = [0, 3.2, ROAD, ROAD + 1, 8.4, 9.6, EDGE_R, 12.6, 14.8, 17.6, 21, 25, 30, 36.5, 44.5, 54, 66, 80, 96, 116, 142, 180, 235];
    const xs = [...COLS.slice(1).reverse().map((x) => -x), ...COLS], ROW = 4, rows = LOOP / ROW;
    const grid = [];
    for (let j = 0; j <= rows; j++) {
      const s = j * ROW, k = j % rows;
      grid.push(xs.map((x, i) => {
        const a = Math.abs(x), loose = a > 12 ? Math.min(1.6, (a - 11) * 0.16) : 0; // 道の近くはまっすぐ、遠くはばらす
        const px = x + (hash(i, k) - 0.5) * loose * 1.6, ps = s + (k ? (hash(i + 77, k) - 0.5) * Math.min(2.4, loose * 2) : 0);
        return [px, height(px, ps), ps];
      }));
    }
    // トンネルの内側へ突き出す面（路肩から山の上へ立ち上がる所）は敷かない。内壁が代わりになる
    const land = (a, b, c) => {
      const x = (a[0] + b[0] + c[0]) / 3, s = (a[2] + b[2] + c[2]) / 3, ys = [a[1], b[1], c[1]];
      if (s > TUNNEL[0] && s < TUNNEL[1] && x > EDGE_L && x < EDGE_R && Math.max(...ys) - Math.min(...ys) > 6) return;
      tri(a, b, c, paint(a, b, c));
    };
    const paint = (a, b, c) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = a[2] - b[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = a[2] - c[2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, up = Math.abs(ny) / (Math.hypot(nx, ny, nz) || 1);
      const x = (a[0] + b[0] + c[0]) / 3, y = (a[1] + b[1] + c[1]) / 3, s = (a[2] + b[2] + c[2]) / 3, u = Math.abs(x) - ROAD;
      const tone = hash(Math.round(x * 7), Math.round(s * 7)), any = (l) => l[Math.floor(tone * l.length)];
      const kind = kindAt(x < 0 ? -1 : 1, s);
      if (gorge(s) > 0.9 && y < -27.2) return any(C.stream);
      if (x < 0 && s > 160 && s < 350 && y < -19.8 && u > 30) return any(C.water);
      if (up < 0.62) return any(C.rock);
      if (u < 3.4) return any(C.dirt);
      return any(kind === 'view' || (u < 9 && kind !== 'hill') ? C.grass : C.floor);
    };
    for (let j = 0; j < rows; j++) for (let i = 0; i < xs.length - 1; i++) {
      const a = grid[j][i], b = grid[j][i + 1], c = grid[j + 1][i + 1], d = grid[j + 1][i];
      if ((i + j) % 2) { land(a, b, c); land(a, c, d); } else { land(a, b, d); land(b, c, d); }
    }

    // ---------- トンネル：右へ広い（カーブの先が見えるように） ----------
    {
      const [from, to] = TUNNEL, L = -ROAD - 0.8, R = 10.6, cx = (L + R) / 2, half = (R - L) / 2, spring = 5, high = 7.2;
      const arch = [[L, -0.1]];
      for (let i = 0; i <= 12; i++) { const a = Math.PI - (i / 12) * Math.PI; arch.push([cx + Math.cos(a) * half, spring + Math.sin(a) * high]); }
      arch.push([R, -0.1]);
      const n = 11, len = (to - from) / n;
      for (let j = 0; j < n; j++) {
        const s0 = from + j * len, s1 = s0 + len, c = s0 + len / 2, tone = j % 2 ? '#5b5f65' : '#4e5258';
        for (let i = 0; i < arch.length - 1; i++) {
          const [x0, y0] = arch[i], [x1, y1] = arch[i + 1];
          quad([x0, y0, s0], [x0, y0, s1], [x1, y1, s1], [x1, y1, s0], i === 0 || i === arch.length - 2 ? (j % 2 ? '#94938a' : '#87867e') : tone);
        }
        for (const x of [cx - half * 0.72, cx + half * 0.72]) block(x, 9.4, c, 0.5, 0.18, 1.9, '#ffd49a', 'glow');
        block(-ROAD - 0.43, -0.1, c, 0.858, 0.32, len, '#9a9a92'); block((ROAD + R) / 2 + 0.05, -0.1, c, R - ROAD + 0.098, 0.3, len, '#a3a29a');
        block(R - 0.12, 1, c, 0.1, 0.2, len, '#d9dbd4'); block(L + 0.12, 1, c, 0.1, 0.2, len, '#d9dbd4');
      }
      const poly = (l) => l.map(([x, y]) => new THREE.Vector2(x, y));
      const outline = new THREE.Shape(poly([[-14, -1], [18, -1], [18, 12], [12.5, 16], [-9, 16], [-14, 12]]));
      outline.holes.push(new THREE.Path(poly(arch)));
      shape('portal', facet(new THREE.ExtrudeGeometry(outline, { depth: 1.2, bevelEnabled: false })));
      const ring = new THREE.Shape(poly([[L - 1, -1], ...arch.slice(1, -1).map(([x, y]) => [cx + (x - cx) * 1.115, spring + (y - spring) * 1.14]), [R + 1, -1]]));
      ring.holes.push(new THREE.Path(poly(arch)));
      shape('portalRing', facet(new THREE.ExtrudeGeometry(ring, { depth: 1.7, bevelEnabled: false })));
      for (const s of [from + 1.2, to]) { add('portal', 0, 0, s, 1, '#a3a69f'); block(2, 15.8, s - 0.6, 24, 0.5, 1.9, '#b9bbb3'); }
      add('portalRing', 0, 0, from + 1.4, 1, '#c3c4bb'); add('portalRing', 0, 0, to + 0.3, 1, '#c3c4bb');
      put('box', { x: cx, y: 13.6, s: from - 0.1, w: 4.6, h: 1.3, d: 0.3, color: '#4d6a62' }); // 名前の無い銘板
      const top = xs.filter((x) => x >= EDGE_L - 0.01 && x <= EDGE_R + 0.01); // 上をふさぐ山
      for (let s = 86; s < 126; s += 4) for (let i = 0; i < top.length - 1; i++) {
        const p = (x, t) => [x, roof(x, t) + 0.05, t];
        quad(p(top[i], s), p(top[i + 1], s), p(top[i + 1], s + 4), p(top[i], s + 4), pick(C.floor));
      }
    }

    // ---------- 赤い橋：右側だけの、道へ傾いたアーチ ----------
    {
      const [from, to] = BRIDGE, mid = (from + to) / 2, span = (to - from) / 2;
      const up = (s) => 19 * (1 - ((s - mid) / span) ** 2) - 1, across = (y) => 11.4 - Math.max(0, y) * 0.3;
      for (let s = from; s < to; s += 4) {
        const c = s + 2;
        block(2.4, -1.5, c, ROAD * 2 + 6.6, 1.36, 4, C.concreteDark);
        block(9.6, -0.1, c, 5, 0.24, 4, '#a9aba6'); // アーチの足をのせる張り出し
        block(-ROAD - 0.62, -1.7, c, 0.4, 1.95, 4, C.steel); block(12.2, -1.7, c, 0.4, 1.95, 4, C.steel);
        const y0 = up(s), y1 = up(s + 4), t = 1.15, w = 0.5, x0 = across(y0), x1 = across(y1);
        const A = [[x0 - w, y0, s], [x0 + w, y0, s], [x0 + w, y0 + t, s], [x0 - w, y0 + t, s]], B = [[x1 - w, y1, s + 4], [x1 + w, y1, s + 4], [x1 + w, y1 + t, s + 4], [x1 - w, y1 + t, s + 4]];
        for (let i = 0; i < 4; i++) { const k = (i + 1) % 4; quad(A[i], A[k], B[k], B[i], i % 2 ? C.steel : C.steelDark); }
        if (y0 > 2) { // 吊り材
          const foot = 7.6, dx = x0 - foot, l = Math.hypot(dx, y0);
          put('box', { x: foot, y: 0, s, w: 0.13, h: l, d: 0.13, color: '#e8e2da', rot: [0, 0, -Math.atan2(dx, y0)] });
        }
        for (const x of [-ROAD - 0.62, ROAD + 0.62]) { // 低い欄干
          block(x, 0.95, c, 0.14, 0.14, 4, C.steel); block(x, 0.55, c, 0.08, 0.08, 4, C.steel);
          for (const k of [0, 2]) block(x, 0.1, s + k, 0.14, 0.9, 0.14, C.steelDark);
        }
      }
    }

    shape('stone', facet((() => { // 角ばった岩
      const g = new THREE.IcosahedronGeometry(0.5, 0), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = 0.8 + 0.45 * hash(Math.round(p.getX(i) * 90), Math.round(p.getY(i) * 90 + p.getZ(i) * 700)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
      return g.translate(0, 0.5, 0);
    })()));
    shape('puff', facet(new THREE.IcosahedronGeometry(0.5, 1).translate(0, 0.5, 0)));
    // ---------- 滝：左の高台から、斜面に沿って谷へ落ちる ----------
    {
      const X = -31, w = 4, line = [];
      for (let s = 188; s >= 148; s -= 2) line.push([s, Math.max(-28.5, height(X, s), height(X - 3, s), height(X + 3, s))]);
      for (let i = 0; i < line.length - 1; i++) {
        const [s1, y1] = line[i], [s0, y0] = line[i + 1];
        const wide = (i) => 0.62 + 0.38 * Math.min(1, i / 8) + 0.16 * (hash(i, 5) - 0.5);
        for (let k = 0; k < 9; k++) { // 縦のすじ。端はちぎれる
          if ((k === 0 || k === 8) && hash(i, k) < 0.4) continue;
          const at = (e, j) => X + (-w + (e * w * 2) / 9) * wide(j), a = at(k, i), b = at(k + 1, i), bow = (v) => 0.9 + 0.35 * Math.cos((v - X) / w * 1.5), p = (v, y, s) => [v, y + bow(v) * 0.5, s - bow(v)];
          quad(p(at(k, i + 1), y0, s0), p(at(k + 1, i + 1), y0, s0), p(b, y1, s1), p(a, y1, s1), ['#dbe9ee', '#edf5f7', '#e2eef2', '#f7fbfc', '#e6f0f4'][(k * 2 + (hash(k, i >> 2) < 0.3)) % 5], 'glow');
        }
      }
      for (let i = 0; i < 18; i++) add('puff', X + r(-7, 7), -30.5, 160 + r(-5, 3), r(2.4, 5), '#eff6f7');
      for (let i = 0; i < 34; i++) { const x = pick([-1, -1, 1]) * r(9, 62), s = r(140, 168); add('stone', x, height(x, s) - 1, s, r(1.6, 4), pick(C.rock)); }
    }

    // ---------- 木 ----------
    const cone = (rad, h, y) => new THREE.ConeGeometry(rad, h, 7, 1, true).translate(0, y + h / 2, 0);
    shape('cedar', fuse(cone(0.2, 0.46, 0.12), cone(0.155, 0.4, 0.36)));
    shape('cedarTop', fuse(cone(0.112, 0.4, 0.6), cone(0.21, 0.1, 0.12)));
    shape('trunk', facet(new THREE.CylinderGeometry(0.7, 1, 1, 5, 1, true).translate(0, 0.5, 0)));
    const crown = (seed, detail) => { const g = new THREE.IcosahedronGeometry(0.5, detail), p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { const k = 0.86 + 0.3 * hash(Math.round(p.getX(i) * 40) + seed, Math.round(p.getY(i) * 40 + p.getZ(i) * 900)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } return g; };
    shape('maple', fuse(crown(3, 1).translate(0, 0.5, 0), crown(8, 0).scale(0.6, 0.55, 0.6).translate(0.42, 0.34, 0.1)));
    shape('mapleTop', fuse(crown(5, 1).scale(0.74, 0.6, 0.74).translate(0.06, 0.76, 0.08), crown(9, 0).scale(0.5, 0.42, 0.5).translate(-0.34, 0.62, 0.14)));
    const cedar = (x, s, k) => {
      const y = height(x, s) - 0.4, [low, high] = pick(CEDAR), rot = [0, r(0, 6), 0];
      if (!fits(x, s, 0.22 * k, y + k)) return false;
      put('trunk', { x, y, s, w: 0.055 * k, h: 0.2 * k, d: 0.055 * k, color: C.bark });
      add('cedar', x, y, s, k, low, rot); add('cedarTop', x, y, s, k, high, rot);
      return true;
    };
    shape('mapleFar', facet(crown(3, 0).translate(0, 0.5, 0))); shape('mapleFarTop', facet(crown(5, 0).scale(0.78, 0.62, 0.78).translate(0.06, 0.8, 0.08)));
    const leaves = (x, y, s, k, tone = pick(MAPLE)) => {
      const at = { x, y, s, w: k, h: k * 0.82, d: k, rot: [0, r(0, 6), 0] };
      const far = Math.abs(x) > 34 ? 'Far' : '';
      put('maple' + far, { ...at, color: tone[0] }); put(`maple${far}Top`, { ...at, color: tone[1] });
    };
    const maple = (x, s, k, tone) => {
      const y = height(x, s) - 0.3;
      if (!fits(x, s, 0.72 * k, y + 1.3 * k)) return false;
      put('trunk', { x, y, s, w: 0.075 * k, h: 0.5 * k, d: 0.075 * k, color: C.bark });
      leaves(x, y + 0.32 * k, s, k, tone);
      return true;
    };
    const FREE = [[379, 402, 30], [321, 339, 9]]; // 左の、鳥居と停留所の前はあける [s, s, 幅]
    const blocked = (x, s) => x < 0 && FREE.some(([a, b, w]) => s > a && s < b && -x - ROAD < w);
    const oldRoad = (x, s) => x > 0 && s > 190 && s < 262 && x < (s < 233 ? 14 : 18.5); // 旧道の口のまわりはあける
    const taken = [];
    const forest = (tries, near, far) => {
      for (let i = 0; i < tries; i++) {
        const side = rnd() < 0.5 ? -1 : 1, s = r(0, LOOP), u = near + (far - near) * rnd() ** 1.5, x = side * (ROAD + u), kind = kindAt(side, s), over = Math.abs(s - MID) < 23;
        const y = height(x, s), need = { cut: 11, cliff: 11.5, hill: 5, valley: 6, view: 999 }[kind];
        if (u < (over ? 8 : need) && !(kind === 'view' && (y > 3 || (u > 118 && y > -17)))) continue;
        if ((gorge(s) > 0.02 && y < 2) || Math.abs(x + 31) < 7 && s > 150 && s < 192 || blocked(x, s) || oldRoad(x, s)) continue;
        const gap = 2.6 + u * 0.035;
        if (taken.some(([a, b]) => (a - x) ** 2 + (b - s) ** 2 < gap * gap)) continue;
        const patch = noise(x, s, 24) + (kind === 'valley' ? 0.1 : 0) + (u < 16 ? 0.12 : 0);
        if (patch > 0.14 ? maple(x, s, r(4.4, 6.4) * (u < 9 ? 0.85 : 1)) : cedar(x, s, r(9.5, 15) * (u < 12 ? 0.75 : 1))) taken.push([x, s]);
      }
    };
    forest(3400, 5, 60); forest(1300, 40, 150);
    for (let i = 0; i < 30; i++) { const x = r(-5, 9), s = r(91, 121); leaves(x, roof(x, s) + 0.3, s, r(4, 6)); } // トンネルの上
    // 低い茂みと、壁の足もとの石
    for (let s = 2; s < LOOP; s += 2.6) for (const side of [-1, 1]) {
      if (s > 80 && s < 184) continue;
      const kind = kindAt(side, s), u = r(2.2, 3.4), x = side * (ROAD + u);
      if (blocked(x, s) || oldRoad(x, s) || rnd() < 0.35 || (kind === 'view' && s > 212 && s < 246)) continue;
      const k = r(0.7, 1.2);
      put('puff', { x, y: Math.min(0, height(x, s)) - 0.15, s, w: k * 1.5, h: k * 0.85, d: k * 1.5, color: (kind === 'cut' || kind === 'cliff') && rnd() < 0.5 ? pick(C.rock) : pick(['#5f7d42', '#7f8f45', '#b4562f', '#c98a3c', '#4c6d42']) });
    }

    // ---------- 右の法枠の壁 ----------
    {
      const parts = [];
      for (let i = 0; i <= 2; i++) parts.push(box(0.34, 7.4, 0.3, 0, 3.7, -3 + i * 3));
      for (let j = 0; j <= 3; j++) parts.push(box(0.34, 0.34, 6, 0, 0.17 + j * 2.4, 0));
      shape('frame', fuse(...parts));
      const lean = -0.42;
      for (let s = 453; s < 480 + 64; s += 6) {
        const at = wrap(s);
        put('box', { x: ROAD + 4.0, y: -0.1, s: at, w: 0.7, h: 7.6, d: 6, color: '#8d938a', rot: [0, 0, lean] });
        put('frame', { x: ROAD + 3.62, y: 0, s: at, w: 1, h: 1, d: 1, color: '#c3c5bf', rot: [0, 0, lean] });
        for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) if (rnd() < 0.42) { // 枠の中の草
          const y = 1.4 + j * 2.4;
          put('puff', { x: ROAD + 3.75 + y * 0.44, y: y - 0.5, s: at - 1.5 + i * 3, w: 0.7, h: r(0.7, 1.3), d: r(1.2, 2.2), color: pick(['#6d8748', '#87924b', '#a8643a']) });
        }
        block(ROAD + 2.7, -0.05, at, 0.55, 0.3, 6, C.concrete); // 側溝のふち
      }
      const boulder = (s, x, k) => { s = wrap(s); if (oldRoad(x - k * 0.6, s)) return; const y = height(x, s) - k * 0.55, h = k * r(0.8, 1.35); if (fits(x, s, k * 0.75, y + h)) put('stone', { x, y, s, w: k * r(0.9, 1.3), h, d: k * r(0.9, 1.4), color: pick(C.rock), rot: [0, r(0, 6), 0] }); };
      for (let i = 0; i < 60; i++) boulder(r(446, 552), ROAD + r(8.5, 18), r(1.6, 4));
      for (let i = 0; i < 80; i++) boulder(r(182, 272), ROAD + r(4.5, 17), r(1.2, 3.8) );
      for (let i = 0; i < 130; i++) { // 岩のすき間の草と小さい紅葉
        const s = wrap(r(182, 274)), x = ROAD + r(5, 18), k = r(0.8, 2), y = height(x, s) - k * 0.6;
        if (!oldRoad(x - k * 0.6, s) && fits(x, s, k * 0.6, y + k)) put('puff', { x: x + 0.3, y, s, w: k * 1.1, h: k * 1.1, d: k * 1.3, color: pick(['#5f7d42', '#7f8f45', '#b4562f', '#c98a3c', '#4c6d42']) });
      }
    }

    // ---------- ガードレールと目印 ----------
    for (const [side, a, b] of [[-1, 442, 480 + 72], [-1, 182, 306], [1, 274, 446]]) for (let s = a; s < b; s += 4) {
      const at = wrap(s + 2), x = side * (ROAD + 1);
      block(x, 0.52, at, 0.1, 0.16, 4, C.rail); block(x, 0.76, at, 0.1, 0.16, 4, C.rail); block(x + side * 0.05, 0.6, at, 0.06, 0.24, 4, '#cfd5d6');
      block(x + side * 0.14, 0, at, 0.16, 0.86, 0.16, C.post);
    }
    { // 矢羽根：カーブの外側
      const v = new THREE.Shape([[-0.42, -0.4], [-0.02, 0], [-0.42, 0.4], [-0.06, 0.4], [0.36, 0], [-0.06, -0.4]].map(([x, y]) => new THREE.Vector2(x, y)));
      shape('arrow', facet(new THREE.ExtrudeGeometry(v, { depth: 0.06, bevelEnabled: false })));
      const sign = (side, s) => { // 右カーブでは右向き、左カーブでは左向き
        const x = side * (ROAD + 1.7), at = wrap(s);
        block(x, 0, at, 0.12, 0.3, 0.12, C.post);
        put('box', { x, y: 0.22, s: at, w: 1.15, h: 0.93, d: 0.08, color: C.ink });
        put('arrow', { x, y: 0.68, s: at - 0.06, w: 1, h: 0.95, d: 1, color: '#f2c12e', rot: [0, 0, side > 0 ? Math.PI : 0] });
      };
      for (let s = 456; s < 524; s += 10) sign(1, s);
      for (const s of [184, 192, 264, 272]) sign(1, s); // 旧道の前だけ、矢羽根がとぎれる
      for (let s = 310; s < 416; s += 12) if (Math.abs(s - 330) > 8) sign(-1, s);
    }
    // 赤白の雪竿（低い）
    for (const [side, a, b] of [[-1, 74, 84], [1, 66, 84], [1, 183, 194], [1, 260, 272], [-1, 312, 440]]) for (let s = a; s < b; s += 8) {
      const x = side * (ROAD + 0.9);
      if (!blocked(x, s)) for (let i = 0; i < 3; i++) block(x, i * 0.38, s, 0.13, 0.38, 0.13, i % 2 ? '#f1f1ec' : '#c9472f');
    }
    { // カーブミラー
      shape('pole', facet(new THREE.CylinderGeometry(0.075, 0.075, 1, 6).translate(0, 0.5, 0)));
      shape('disc', facet(new THREE.CylinderGeometry(0.5, 0.5, 0.14, 14).rotateX(Math.PI / 2)));
      shape('bulge', facet(new THREE.SphereGeometry(0.44, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).rotateX(Math.PI / 2)));
      for (const [x, s] of [[ROAD + 3, 65], [ROAD + 3, 189], [-ROAD - 3, 312], [-ROAD - 3, 426]]) {
        const rot = [0, -Math.sign(x) * 0.35, 0];
        put('pole', { x, y: 0, s, w: 1, h: 3.6, d: 1, color: '#e0792c' });
        put('disc', { x, y: 3.5, s: s - 0.12, w: 1.5, h: 1.5, d: 1, color: '#e0792c', rot });
        put('bulge', { x, y: 3.5, s: s - 0.18, w: 1.45, h: 1.45, d: 1, color: '#dcebf2', rot, look: 'glow' });
      }
    }

    // ---------- 旧道の口：岩の出っぱりに開いた、古い坑口 ----------
    {
      const { s: S, x: X, w: W, h: H, from } = OLD_ROAD, L = X - W / 2, R = X + W / 2, END = 262, stones = ['#777b7c', '#868683', '#6c7072', '#8d877c'];
      const toward = (a, b, c, d, color) => { // 決めた向き d を表にする
        const u = [b[0] - a[0], b[1] - a[1], a[2] - b[2]], v = [c[0] - a[0], c[1] - a[1], a[2] - c[2]];
        const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        if (n[0] * d[0] + n[1] * d[1] + n[2] * d[2] < 0) tri(a, c, b, color); else tri(a, b, c, color);
      };
      const four = (a, b, c, e, d, color = pick(stones)) => { toward(a, b, c, d, color); toward(a, c, e, d, rnd() < 0.6 ? color : pick(stones)); };
      // 道側の壁：口の横から奥へ、カーブの先を隠さないよう急に後ろへ下がる
      const wallX = (y, s) => Math.max(L - 0.06, clear(s, 1) + 0.35 + 0.75 * step01(S, S + 6, s)) + Math.max(0, y - H) * 0.3 + (s > S + 9 ? Math.min(y, H) * 0.2 + (y > 0.2 ? (hash(Math.round(y * 9), Math.round(s)) - 0.3) * 0.7 : 0) : 0); // 中が見える所では、まっすぐ立てる
      const top = (s) => 10.4 * (1 - step01(S + 6, END + 2, s)) + 0.6, back = (s) => Math.max(wallX(top(s), s) + 1, 17.5);
      const lv = [0, 0.2, 0.42, 0.62, 0.82, 1], cols = [S, S + 3, S + 6, S + 9, S + 13, S + 17, S + 22, END];
      const P = (i, j) => { const s = cols[j], y = lv[i] * top(s) - (i ? 0 : 0.3); return [wallX(y, s), y, s + (i && j ? (hash(i, j) - 0.5) * 1.2 : 0)]; };
      for (let j = 0; j < cols.length - 1; j++) for (let i = 0; i < lv.length - 1; i++) four(P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1), [-1, 0.1, 0]);
      const T = (i, j) => { const a = P(lv.length - 1, j), x = mix(a[0], back(cols[j]), i / 3); return i ? [x, a[1] + (hash(i + 9, j) - 0.35) * 1.4, a[2]] : a; }; // てっぺん
      for (let j = 0; j < cols.length - 1; j++) for (let i = 0; i < 3; i++) four(T(i, j), T(i + 1, j), T(i + 1, j + 1), T(i, j + 1), [0, 1, 0], pick(C.floor));
      // 正面：口のまわりから外へ、輪になった岩の面
      const cut = 0.9, hole = [[L, -0.3], [L, 1.4], [L, 2.9], [L, H - cut], [L + cut, H], [X, H + 0.12], [R - cut, H], [R, H - cut], [R, 2.9], [R, 1.4], [R, -0.3]];
      const Y = top(S), rim = [[L, -0.3], [L, 1.4], [L, 2.9], [L, H - cut], [wallX(7.4, S), 7.4], [wallX(Y, S), Y], [X + 1.6, Y + 0.7], [14, Y - 0.4], [17.5, Y - 2], [18.6, 4], [18.2, -0.3]];
      const ring = (k) => hole.map((p, i) => { const q = rim[i], o = k && k < 3 ? (hash(i, k) - 0.5) * 0.9 : 0, wide = i > 3; const x = mix(p[0], q[0], k / 3) + (wide ? o : 0), y = mix(p[1], q[1], k / 3) + (wide && i < 10 ? o * 0.7 : 0); return [x, y, S + (k && k < 3 && wide ? hash(i + 30, k) * 1.3 - 0.7 : 0)]; });
      const rings = [0, 1, 2, 3].map(ring);
      rings[3].forEach((q, i) => { if (i === 5) q[1] = Y; });
      for (let k = 0; k < 3; k++) for (let i = 0; i < hole.length - 1; i++) four(rings[k][i], rings[k + 1][i], rings[k + 1][i + 1], rings[k][i + 1], [0, 0, 1]);
      // 中は真っ暗。奥は何も見えない
      const dark = '#07080a', inner = (x, d) => Math.max(X + (x - X) * 0.97, wallX(0, S + d) + (d ? 0.4 : 0)); // 道側の岩からはみ出さない
      for (const [d0, d1, color] of [[0, 3, '#191a1b'], [3, 6, '#0e0f11'], [6, 9, dark]]) for (let i = 0; i < hole.length - 1; i++) {
        const [x0, y0] = hole[i], [x1, y1] = hole[i + 1];
        quad([inner(x0, d0), y0, S + d0], [inner(x0, d1), y0, S + d1], [inner(x1, d1), y1, S + d1], [inner(x1, d0), y1, S + d0], color, 'glow');
      }
      block((R + inner(L, 9)) / 2, -0.2, S + 9, R - inner(L, 9), H + 0.5, 0.2, dark, 'glow');
      for (const [a, b, color] of [[0, 3, '#4a453d'], [3, 6, '#24221f'], [6, 9, dark]]) block((R + inner(L, b)) / 2, -0.2, S + (a + b) / 2, R - inner(L, b), 0.245, b - a, color, 'glow');
      // 古い木枠
      const beam = (x, y, s, w, h, d, z = 0, color = C.bark) => put('box', { x, y, s, w, h, d, color, rot: [0, 0, z] });
      beam(L + 0.16, 0, S - 0.35, 0.3, H - 0.3, 0.45, 0, '#6a5040'); beam(R + 0.1, 0, S - 0.35, 0.42, H - 0.2, 0.5, 0.03, '#5d4638');
      beam(X + 0.25, H - 0.28, S - 0.4, W + 0.5, 0.5, 0.55, -0.035, '#735744'); beam(R - 0.62, H - 1.42, S - 0.32, 0.24, 1.5, 0.3, -0.75);
      for (const [x, k] of [[L + 0.9, 1.1], [X, 1.4], [X + 1.5, 1], [R + 0.9, 1.6], [R + 2, 1.2]]) add('stone', x, H + 0.25 + hash(k * 10, 3) * 0.4, S - 0.2, k, pick(stones), [0, r(0, 6), 0]);
      for (let i = 0; i < 16; i++) { const x = r(L + 1.2, R + 0.5), k = r(0.35, 1.15), hang = rnd() < 0.6; put('puff', { x, y: H + (hang ? r(-0.5, 0.2) : r(0.4, 1)), s: S - 0.45, w: k * (hang ? 0.5 : 1.5), h: k * (hang ? 1.7 : 0.8), d: 0.5, color: pick(['#4f7140', '#61793f', '#5c7a3e', '#7f8f45']) }); } // 垂れる草
      for (let i = 0; i < 26; i++) { const s = r(S + 2, S + 16), x = r(wallX(9, s) + 1.4, 18), k = r(1, 2.4); put('puff', { x, y: top(s) - 0.4, s, w: k * 1.3, h: k, d: k * 1.3, color: pick(['#5f7d42', '#7f8f45', '#b4562f', '#4c6d42']) }); }
      // 砂利の横道：路肩から少しずつ広がって、口へ入る
      const wide = (s) => mix(ROAD + 0.15, 11.6, step01(from - 6, from + 20, s)), G = ['#a1967f', '#978c76', '#a89d87', '#9c927d'];
      for (let s = from - 6; s < S; s += 3) {
        const e = Math.min(S + 0.2, s + 3), n = 4, at = (i, t) => [mix(ROAD - 0.02, wide(t), i / n), 0.035, t];
        for (let i = 0; i < n; i++) quad(at(i, s), at(i + 1, s), at(i + 1, e), at(i, e), pick(G), 'floor');
      }
      for (const x of [7.75, 9.45]) for (let s = 214; s < S; s += 3) put('box', { x: x - (S - s) * 0.045, y: 0.03, s: s + 1.5, w: 0.42, h: 0.02, d: 3.1, color: '#857a66', look: 'floor', rot: [0, 0.045, 0] }); // わだち
      shape('tuft', fuse(...[-0.5, -0.2, 0.1, 0.45].map((a, i) => new THREE.ConeGeometry(0.1, 1, 3, 1, true).translate(0, 0.5, 0).rotateZ(a).rotateY(i * 1.3))));
      for (let i = 0; i < 110; i++) { const s = r(from + 2, S + 0.5), k = r(0.35, 1); put('tuft', { x: wide(s) + r(0.05, 1.5) ** 1.2, y: -0.1, s, w: k * 1.3, h: k, d: k * 1.3, color: pick(['#7f8f45', '#93994f', '#6d8748', '#b08a45', '#5f7d42']) }); }
      for (let i = 0; i < 9; i++) { const k = r(0.4, 0.95); add('stone', r(11.6, 12.5), -0.1, r(208, 235), k, pick(stones), [0, r(0, 6), 0]); }
      // 傾いた古い道しるべと、開いたままのさびた遮断棒
      beam(12.5, -0.2, 211, 0.2, 2.9, 0.2, -0.16, '#6b5140'); put('box', { x: 12.7, y: 2, s: 210.85, w: 1.7, h: 0.5, d: 0.1, color: '#8a6d50', rot: [0, 0, -0.26] }); put('box', { x: 12.35, y: 1.4, s: 210.85, w: 1.2, h: 0.4, d: 0.1, color: '#7a5f47', rot: [0, 0, 0.12] });
      block(12.1, 0, 219, 0.24, 1.15, 0.24, '#7b4a33');
      for (let i = 0; i < 5; i++) put('box', { x: 12.1 + i * 0.05, y: 0.98 - i * 0.12, s: 220 + i * 1.5, w: 0.13, h: 0.13, d: 1.55, color: i % 2 ? '#c9b9a2' : '#99492f', rot: [0.08, 0, 0] });
    }

    // ---------- 左の展望：棚田・村・湖 ----------
    {
      const GOLD = ['#cfa94c', '#bf9c45', '#d8b65c', '#a7a24b', '#b6a950'], top = (k) => -0.9 - k * 1.75;
      for (let k = 0; k < 9; k++) for (let s = k > 3 ? 210 : 198; s < 288; s += 6) {
        const wave = noise(k * 9, s, 24) * 1.6, c = s + 3, x = -(ROAD + 6.8 + k * 4.4 + wave);
        if (s > 270 && k > 4) continue;
        block(x - 0.2, top(k) - 4, c, 5, 4, 6, k % 2 ? '#74864c' : '#7f8f51'); // 土手
        block(x, top(k), c, 4.1, 0.16, 6, GOLD[(k * 2 + Math.floor(s / 18)) % 5]);
        if (rnd() < 0.3) for (let i = 0; i < 3; i++) put('cone', { x: x + r(-1, 1), y: top(k) + 0.1, s: c - 2 + i * 1.8, w: 0.8, h: 1.1, d: 0.8, color: '#a58a4a' }); // 稲むら
      }
      const g = new THREE.Shape([[-0.6, 0], [0, 0.62], [0.6, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
      shape('gable', facet(new THREE.ExtrudeGeometry(g, { depth: 1.16, bevelEnabled: false }).translate(0, 0, -0.58)));
      for (const [u, s, k] of [[48, 214, 1.3], [54, 223, 1.5], [47, 231, 1.2], [56, 239, 1.4], [49, 247, 1.5], [57, 256, 1.3], [62, 230, 1.2], [47, 262, 1.2]]) {
        const x = -ROAD - u, rot = [0, r(-0.7, 0.7), 0];
        block(x, -21.5, s, 11, 2.4, 11, '#82934f');
        put('box', { x, y: -19.4, s, w: 4.4 * k, h: 3.4 * k, d: 5.6 * k, color: pick(['#efe6d2', '#e4d6bd', '#d9c7aa']), rot });
        put('gable', { x, y: -19.4 + 3.3 * k, s, w: 5 * k, h: 4.6 * k, d: 5.8 * k, color: pick(['#4c5c6a', '#7b5a40', '#58666e', '#86634a']), rot });
      }
      for (let i = 0; i < 30; i++) leaves(-ROAD - r(42, 60), -19.8, r(210, 290), r(3, 5));
      // 道ばたの展望所：木の柵・長いす・双眼鏡
      for (let s = 214; s < 244; s += 4) { block(-ROAD - 4.4, 0.8, s, 0.16, 0.16, 4, C.wood); block(-ROAD - 4.4, 0.42, s, 0.12, 0.12, 4, C.wood); block(-ROAD - 4.4, 0, s - 2, 0.2, 1.05, 0.2, C.bark); }
      for (const s of [221, 235]) { block(-ROAD - 3, 0.42, s, 0.7, 0.1, 2.4, C.wood); for (const k of [-0.9, 0.9]) block(-ROAD - 3, 0, s + k, 0.5, 0.42, 0.14, C.bark); }
      block(-ROAD - 3.5, 0, 228, 0.18, 0.8, 0.18, '#4b6d78'); block(-ROAD - 3.5, 0.8, 228, 0.8, 0.38, 0.5, '#5f8794');
    }

    // ---------- 左の斜面の鳥居と石段 ----------
    {
      const S = 390, turn = 0.95; // 走ってくる車のほうへ少し向ける
      const X = -ROAD - 7.2, y = height(X, S) - 0.2;
      shape('torii', fuse(box(0.5, 5.6, 0.5, -2, 2.8, 0), box(0.5, 5.6, 0.5, 2, 2.8, 0), box(5.2, 0.4, 0.36, 0, 4.35, 0), box(0.4, 0.9, 0.3, 0, 5, 0), box(6.2, 0.45, 0.6, 0, 5.65, 0)));
      shape('toriiCap', fuse(box(7, 0.32, 0.86, 0, 6.03, 0), box(1.2, 0.3, 0.86, -3.3, 6.2, 0), box(1.2, 0.3, 0.86, 3.3, 6.2, 0), box(0.72, 0.5, 0.72, -2, 0.25, 0), box(0.72, 0.5, 0.72, 2, 0.25, 0)));
      add('torii', X, y, S, 1.15, '#d04a2e', [0, turn, 0]); add('toriiCap', X, y, S, 1.15, '#33363a', [0, turn, 0]);
      for (let i = 0; i < 26; i++) { // 石段は斜面に沿って上る
        const u = 3.8 + i * 0.95, x = -ROAD - u, s = S + (u - 7.2) * 0.55;
        put('box', { x, y: Math.max(height(x, s), height(x - 0.8, s)) - 0.9, s, w: 1.2, h: 1.15, d: 3.4, color: i % 2 ? '#a7a89f' : '#989a92', rot: [0, -0.5, 0] });
      }
      shape('lantern', fuse(box(0.9, 0.3, 0.9, 0, 0.15, 0), box(0.36, 1.1, 0.36, 0, 0.85, 0), box(0.8, 0.2, 0.8, 0, 1.5, 0), box(0.55, 0.5, 0.55, 0, 1.85, 0), new THREE.ConeGeometry(0.72, 0.5, 4).rotateY(Math.PI / 4).translate(0, 2.35, 0)));
      for (const s of [S - 5, S + 4.5]) add('lantern', -ROAD - 4.4, height(-ROAD - 4.4, s) - 0.1, s, 1, '#a4a69e');
      for (const s of [382, 399]) maple(-ROAD - 11, s, 6.4, MAPLE[0]);
      const hx = -ROAD - 29, hs = S + 12, hy = height(hx, hs); // 奥のほこら
      put('box', { x: hx, y: hy - 2, s: hs, w: 5, h: 5.4, d: 5, color: '#7d4a36', rot: [0, 0.9, 0] });
      put('gable', { x: hx, y: hy + 3.2, s: hs, w: 7, h: 5, d: 6.4, color: '#4a5a57', rot: [0, 0.9, 0] });
    }
    { // 停留所：木の小屋と丸い標識
      const s = 331, x = -ROAD - 5;
      block(-ROAD - 3.6, -0.02, s, 5, 0.1, 9, C.concrete);
      block(x - 1.3, 0, s, 0.2, 2.7, 5, C.wood); for (const k of [-2.4, 2.4]) block(x - 0.1, 0, s + k, 2.4, 2.7, 0.18, '#8a6749');
      put('box', { x: x + 0.1, y: 2.65, s, w: 3.6, h: 0.2, d: 6, color: '#4f6a6c', rot: [0, 0, -0.12] });
      block(x - 0.7, 0.5, s, 0.8, 0.12, 4, '#a37d58'); block(x - 0.7, 0, s, 0.4, 0.5, 3.4, C.bark);
      const p = -ROAD - 2.6;
      block(p, 0, s - 5, 0.12, 2.2, 0.12, C.post); block(p, 0, s - 5, 0.7, 0.16, 0.7, C.concreteDark);
      put('disc', { x: p, y: 2.4, s: s - 5.1, w: 0.95, h: 0.95, d: 1, color: '#f3f1e8' }); put('disc', { x: p, y: 2.4, s: s - 5.16, w: 0.6, h: 0.6, d: 1, color: '#3b7fae' });
    }
    flush();
  },

  // 霧の中に重なる青い山並み。道の向きが変わっても切れないよう、ぐるりと立てる
  far({ far }) {
    const ridge = (R, base, amp, seed, sharp) => {
      const points = [], n = 96, arc = Math.PI * 1.5, top = (i) => {
        const a = i * 0.42 + seed;
        return base + amp * (0.5 * Math.sin(a * 0.53) + 0.32 * Math.sin(a * 1.27 + 1) + 0.18 * Math.sin(a * 2.9 + seed)) + (i % 2 ? sharp : -sharp) * hash(i, seed);
      };
      for (let i = 0; i < n; i++) {
        const p = (k) => { const a = -arc / 2 + (k / n) * arc; return [Math.sin(a) * R, -Math.cos(a) * R]; }, [x0, z0] = p(i), [x1, z1] = p(i + 1), y0 = top(i), y1 = top(i + 1);
        points.push(x0, -110, z0, x1, -110, z1, x1, y1, z1, x0, -110, z0, x1, y1, z1, x0, y0, z0);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3)); g.computeVertexNormals(); return g;
    };
    const mist = (R, top, color, opacity) => far(ridge(R, top, top * 0.12, 5, 0), { color, z: 0, opacity });
    // 奥の高い峰。雪をかぶった先だけ白い
    const peak = (a, R, w, h, color, snow) => {
      const flat = (outline, near) => { // 左右の幅と高さの絵を、円の上に立てる
        const g = new THREE.ShapeGeometry(new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)))), p = g.attributes.position;
        for (let i = 0; i < p.count; i++) { const dx = p.getX(i), y = p.getY(i); p.setXYZ(i, (Math.sin(a) * R + Math.cos(a) * dx) * near, y, (-Math.cos(a) * R + Math.sin(a) * dx) * near); }
        return g;
      };
      far(flat([[-w, -60], [w, -60], [w * 0.5, h * 0.36], [w * 0.24, h * 0.66], [w * 0.1, h * 0.82], [0, h], [-w * 0.12, h * 0.86], [-w * 0.3, h * 0.52], [-w * 0.55, h * 0.3]], 1), { color, z: 0 });
      far(flat([[-w * 0.2, h * 0.7], [-w * 0.1, h * 0.75], [-w * 0.05, h * 0.64], [w * 0.03, h * 0.77], [w * 0.09, h * 0.68], [w * 0.17, h * 0.735], [w * 0.1, h * 0.82], [0, h], [-w * 0.12, h * 0.86]], 0.99), { color: snow, z: 0 });
    };
    far(ridge(368, 62, 20, 11, 5), { color: '#a9c0d0', z: 0 });
    peak(0.12, 350, 120, 122, '#94b0c5', '#eef4f7'); peak(-0.95, 350, 100, 100, '#9ab4c8', '#eef4f7'); peak(1.15, 350, 110, 108, '#9ab4c8', '#eef4f7');
    mist(338, 34, HAZE, 0.5);
    far(ridge(318, 44, 17, 23, 5), { color: '#829fb6', z: 0 });
    mist(296, 24, HAZE, 0.5);
    far(ridge(272, 27, 14, 37, 4), { color: '#668aa2', z: 0 });
    mist(250, 11, HAZE, 0.6);
    far(ridge(228, 9, 12, 51, 4), { color: '#527a8c', z: 0 });
    mist(205, -4, HAZE, 0.75);
  },

  // 舞う落ち葉。赤と橙だけ（黄色はコインとまぎれる）
  live({ root, rnd, calm }) {
    const N = calm ? 24 : 70, DEEP = 70, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.13, 0.08, 0.02, 0, 0, 0, 0.13, 0, 0, -0.13, 0, 0, 0.13, -0.08, 0.02, 0], 3)); g.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), N);
    mesh.frustumCulled = false; root.add(mesh);
    const o = new THREE.Object3D(), c = new THREE.Color(), list = [];
    for (let i = 0; i < N; i++) {
      list.push({ x: (rnd() - 0.5) * 34, y: rnd() * 11, z: rnd() * DEEP, a: rnd() * 6.3, fall: 0.6 + rnd() * 0.8, spin: 1 + rnd() * 2.5, k: 0.9 + rnd() * 0.7 });
      mesh.setColorAt(i, c.set(['#c4472c', '#d9692f', '#a83a28'][i % 3]));
    }
    return (time, dist) => {
      list.forEach((l, i) => {
        const z = ((l.z + dist) % DEEP) - DEEP + 6, s = (((dist - z) % 480) + 480) % 480, t = calm ? time * 0.4 : time;
        const roofed = s > TUNNEL[0] - 1 && s < TUNNEL[1] + 1;
        o.position.set(l.x + Math.sin(t * 0.9 + l.a) * 1.1, 11 - ((l.y + t * l.fall) % 11), z);
        o.rotation.set(t * l.spin + l.a, l.a, t * l.spin * 0.6); o.scale.setScalar(roofed ? 0 : l.k); o.updateMatrix();
        mesh.setMatrixAt(i, o.matrix);
      });
      mesh.instanceMatrix.needsUpdate = true;
    };
  },
};
