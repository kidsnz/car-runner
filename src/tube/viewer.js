import * as THREE from 'three';
import { builder, paintMaterial } from '../builder.js';

// スマホの中のステージで、ガラスの向こうからのぞいている人の顔と、画面をなでる親指。
// 顔は光源を使わない：暗い部屋で、画面の光だけが下から当たる色を、面ごとに塗っておく。
const C = (c) => new THREE.Color(c);
const clamp = (k, a = 0, b = 1) => Math.min(b, Math.max(a, k));
const smooth = (a, b, k) => { const c = clamp((k - a) / (b - a)); return c * c * (3 - 2 * c); };
const mix = (a, b, k) => a + (b - a) * k;

// ---------------------------------------------------------------- 顔
const SKIN = '#e0a07c', HAIR = '#2f8f9c', HAIR2 = '#46b3b4', HOOD = '#f5b638', INNER = '#8c4a4a', FRAME = '#33254f', LIP = '#8a3b3f';
const LIGHT = new THREE.Vector3(0, -0.6, 0.8).normalize(), SCREEN = C('#f2f7ff'), ROOM = C('#4b3a8c'), RIM = C('#a566ff');
const n0 = new THREE.Vector3(), e1 = new THREE.Vector3(), e2 = new THREE.Vector3(), c0 = new THREE.Color();
/** 面の向きと高さから、画面の光（下から）・部屋の暗さ・背中側の紫のふちを足した色 */
function lit(base, n, y, k = 1) {
  const near = mix(1.32, 0.52, clamp((y + 36) / 72)), d = Math.max(0, n.dot(LIGHT)) * near * k, rim = Math.max(0, 0.35 - n.z) * (0.35 + 0.65 * clamp(n.y + 0.5)) * 0.2;
  c0.set(base);
  return c0.setRGB(c0.r * (ROOM.r + SCREEN.r * d) + RIM.r * rim, c0.g * (ROOM.g + SCREEN.g * d) + RIM.g * rim, c0.b * (ROOM.b + SCREEN.b * d) + RIM.b * rim);
}
/** できた形の面ごとに、光を塗りこむ */
function shade(g, k = 1) {
  const p = g.attributes.position, c = g.attributes.color, a = new THREE.Vector3(), t = new THREE.Color();
  for (let i = 0; i < p.count; i += 3) {
    a.fromBufferAttribute(p, i); e1.fromBufferAttribute(p, i + 1).sub(a); e2.fromBufferAttribute(p, i + 2).sub(a); n0.crossVectors(e1, e2).normalize();
    t.fromBufferAttribute(c, i); const y = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3, o = lit(t, n0, y, k);
    for (let q = 0; q < 3; q++) c.setXYZ(i + q, o.r, o.g, o.b);
  }
  return g;
}

// 頭の輪切り：[高さ, 幅, 前の深さ, 後ろの深さ]
const HEAD = [[-31, 8, 15, 6], [-27.5, 14.5, 20, 12], [-19, 21, 23.5, 20], [-8, 25, 24.2, 25], [4, 26, 22.8, 27], [16, 26, 24.4, 27], [27, 23, 23, 25], [35, 13, 14, 17]];
const ROUND = 3;
const cut = (y) => { // 高さ y の輪切り（間は直線でつなぐ）
  const q = clamp(y, HEAD[0][0], HEAD.at(-1)[0]); let i = 0; while (i < HEAD.length - 2 && q > HEAD[i + 1][0]) i++;
  const A = HEAD[i], B = HEAD[i + 1], k = (q - A[0]) / (B[0] - A[0]); return [mix(A[1], B[1], k), mix(A[2], B[2], k)];
};
/** 顔の表面の奥行き */
const faceZ = (x, y) => { const [w, d] = cut(y); return d * Math.max(0, 1 - Math.min(1, Math.abs(x) / w) ** ROUND) ** (1 / ROUND); };
const JAW = 13; // あくびであごが下がる長さ
const jawAt = (y) => smooth(-13, -27, y); // 上が 0、あごの先が 1

/** とがった毛の束。根元 at から dir の向きへ len、先は bend だけ曲がる */
function tuft(b, at, dir, len, wide, bend, color) {
  const d = new THREE.Vector3(...dir).normalize(), s = new THREE.Vector3(-d.y, d.x, 0).normalize(), o = new THREE.Vector3().crossVectors(d, s), P = new THREE.Vector3(...at);
  const at2 = (u, v, w) => { const p = P.clone().addScaledVector(d, u).addScaledVector(s, v).addScaledVector(o, w); return [p.x, p.y, p.z]; };
  const base = [at2(0, -wide, 0), at2(0, 0, wide * 0.7), at2(0, wide, 0), at2(0, 0, -wide * 0.7)], mid = [at2(len * 0.55, -wide * 0.72 + bend * 0.35, 0), at2(len * 0.55, bend * 0.35, wide * 0.55), at2(len * 0.55, wide * 0.72 + bend * 0.35, 0), at2(len * 0.55, bend * 0.35, -wide * 0.55)], tip = at2(len, bend, 0);
  const c = C(color);
  for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; face(b, c, P, base[i], base[j], mid[j]); face(b, c, P, base[i], mid[j], mid[i]); face(b, c, mid0(mid), mid[i], mid[j], tip); }
}
const mid0 = (m) => new THREE.Vector3((m[0][0] + m[2][0]) / 2, (m[0][1] + m[2][1]) / 2, (m[0][2] + m[2][2]) / 2);
/** 中心 o から外を向くように、三角形の向きをそろえて足す */
function face(b, c, o, p, q, r) {
  e1.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]); e2.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]); n0.crossVectors(e1, e2);
  const out = n0.x * (p[0] - o.x) + n0.y * (p[1] - o.y) + n0.z * (p[2] - o.z);
  if (out >= 0) b.tri(c, p, q, r); else b.tri(c, p, r, q);
}

function headShape() {
  const b = builder(), O = new THREE.Vector3(0, 2, 0), skin = C(SKIN), hair = C(HAIR);
  // 顔の面：前は x をきめ細かく、後ろは粗く
  const U = [-1, -0.92, -0.72, -0.42, 0, 0.42, 0.72, 0.92, 1], ring = ([y, w, d, back]) => [
    ...U.map((u) => [u * w, y, d * Math.max(0, 1 - Math.abs(u) ** ROUND) ** (1 / ROUND)]), ...[0.7, 0, -0.7].map((u) => [u * w, y, -back * Math.sqrt(1 - u * u)])];
  const rings = HEAD.map(ring), N = rings[0].length;
  for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < N; j++) {
    const k = (j + 1) % N, [p, q, r, s] = [rings[i][j], rings[i][k], rings[i + 1][k], rings[i + 1][j]], c = j >= U.length - 1 ? hair : skin;
    if ((i + j) % 2) { face(b, c, O, p, q, r); face(b, c, O, p, r, s); } else { face(b, c, O, p, q, s); face(b, c, O, q, r, s); }
  }
  for (let j = 0; j < N; j++) { const k = (j + 1) % N; face(b, skin, O, rings[0][j], rings[0][k], [0, -32.5, 8]); face(b, hair, O, rings.at(-1)[j], rings.at(-1)[k], [0, 38, 0]); }
  // 鼻：下から光るので、下の面がいちばん明るい
  { const o = new THREE.Vector3(0, -5, 20), T = [0, 5, 27], L = [-5.2, -10, 24], R = [5.2, -10, 24], P = [0, -8.4, 34.5], B = [0, -11.6, 25.5], ML = [-2.6, -2, 27], MR = [2.6, -2, 27], M = [0, -2.6, 30.6];
    for (const f of [[T, ML, M], [T, M, MR], [ML, L, P], [ML, P, M], [M, P, MR], [MR, P, R], [L, B, P], [P, B, R]]) face(b, C('#eba585'), o, ...f);
    for (const s of [-1, 1]) b.add(new THREE.CircleGeometry(0.9, 6), '#9a4a45', [s * 2.3, -10.45, 28.6], [0.9, 0, 0], [1.2, 0.8, 1]); }
  // 耳
  for (const s of [-1, 1]) { b.add(new THREE.IcosahedronGeometry(1, 0), SKIN, [s * 27, -1, 2], [0, 0, s * 0.2], [3.4, 7.4, 4.6]); b.add(new THREE.IcosahedronGeometry(1, 0), '#b5695c', [s * 28.4, -1, 4.6], [0, 0, s * 0.2], [1.7, 4.6, 2.6]); }
  // 大きな丸めがね。12角の輪と、橋と、つる
  const LENS = 12;
  for (const s of [-1, 1]) {
    const cx = s * 13.4, cy = 2.4, at = (k, r, z) => { const a = ((k + 0.5) / LENS) * Math.PI * 2, x = cx + Math.cos(a) * r; return [x, cy + Math.sin(a) * r, z - Math.max(0, Math.abs(x) - 14) * 0.32]; }, o = new THREE.Vector3(cx, cy, 28);
    for (let k = 0; k < LENS; k++) {
      const a = ((k + 1) / LENS) * Math.PI * 2, c = C(FRAME), hub = new THREE.Vector3(cx + Math.cos(a) * 12.2, cy + Math.sin(a) * 12.2, 28.4), P = [[11, 30], [13.4, 30], [13.4, 26.6], [11, 26.6]].map(([r, z]) => [at(k, r, z), at(k + 1, r, z)]);
      for (let j = 0; j < 4; j++) { const m = (j + 1) % 4; face(b, c, hub, P[j][0], P[j][1], P[m][1]); face(b, c, hub, P[j][0], P[m][1], P[m][0]); }
    }
    b.add(new THREE.BoxGeometry(3, 2, 26), FRAME, [s * 27, 4, 12], [0, s * -0.06, 0]);
  }
  b.add(new THREE.BoxGeometry(5, 2, 3), FRAME, [0, 5, 30.4]);
  // ぼさぼさの髪：頭のおおい、前髪、横と上へはねる束
  let h = 7; const rnd = () => { h = (h * 16807) % 2147483647; return h / 2147483647; }, r = (a, z) => a + (z - a) * rnd(), pick = () => (rnd() < 0.45 ? HAIR2 : HAIR);
  b.add(new THREE.IcosahedronGeometry(1, 1), HAIR, [0, 21, -4], [0, 0.3, 0], [28.5, 19.5, 27]);
  // 前髪：額にかかる大きな束。長さをばらばらに
  [[-21, 27, -0.5, 19, 6.4], [-13, 32, -0.5, 21, 7], [-6, 34, -0.12, 17, 7], [2, 35, 0.45, 24, 7.4], [9, 34, 0.3, 17, 7], [15, 31, 0.6, 21, 6.8], [21, 27, 0.4, 18, 6]].forEach(([x, y, lean, len, w], i) => tuft(b, [x, y, 21 - Math.abs(x) * 0.22], [lean, -1, 0.3], len, w, (i % 2 ? 1 : -1) * 3.4, i % 2 ? HAIR2 : HAIR));
  for (let i = 0; i < 11; i++) { const a = mix(0.12, 0.88, i / 10) * Math.PI, s = Math.cos(a), c = Math.sin(a); tuft(b, [s * 24, 18 + c * 14, r(6, 15)], [s * 1.1 + r(-0.35, 0.35), c * 0.95 + r(-0.1, 0.3), r(0.1, 0.5)], r(11, 17), r(4.6, 6.4), r(-5, 5), pick()); }
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) tuft(b, [s * 25, 20 - i * 8, r(4, 10)], [s * r(0.7, 1.1), -0.75 + r(-0.3, 0.3), 0.3], r(9, 14), r(3.6, 5), s * r(-4, 3), pick()); // もみあげ
  tuft(b, [3, 36, 4], [0.32, 1, 0.1], 15, 3.4, 7, HAIR2); tuft(b, [-3, 36, 4], [-0.42, 1, 0.1], 12, 3.2, -6, HAIR); // 寝ぐせ
  const g = shade(b.done(), 1.12);
  // あごが下がる形（あくび・笑い）
  const p = g.attributes.position, m = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) if (Math.abs(p.getX(i)) < 24 && p.getZ(i) > -2 && p.getZ(i) < 27) { const k = jawAt(p.getY(i)); m[i * 3] = -p.getX(i) * 0.12 * k; m[i * 3 + 1] = -JAW * k; }
  g.morphTargetsRelative = true; g.morphAttributes.position = [new THREE.BufferAttribute(m, 3)];
  return g;
}

function bodyShape() { // パーカー：頭を包むフードと、肩。下は光にとけて消える
  const b = builder(), N = 16, base = C(HOOD), inner = C(INNER), dark = C('#d8922c');
  const loop = ([k, z, dy]) => Array.from({ length: N }, (_, i) => { const a = (i / N) * Math.PI * 2 + Math.PI / 2, s = Math.sin(a), c = Math.cos(a), w = i % 2 ? 1 : 0.965; return [c * 37.5 * k * w * (s < 0 ? 1 - 0.16 * s * s : 1), 6 + dy + s * (s > 0 ? 42 : 43) * k * w, z + (s < 0 ? -s * 7 : 0)]; });
  const prof = [[0.8, -14, 0], [0.93, 4, 0], [1, 9, 0], [1.05, 4, 0], [1.03, -12, 0.5], [0.8, -30, 1], [0.35, -40, 1]].map(loop);
  prof.slice(0, -1).forEach((A, i) => { const B = prof[i + 1]; for (let j = 0; j < N; j++) { const k = (j + 1) % N, c = i < 1 ? inner : i === 2 ? dark : base; b.tri(c, A[j], B[k], A[k]); b.tri(c, A[j], B[j], B[k]); } });
  for (let j = 0; j < N; j++) b.tri(inner, prof[0][j], prof[0][(j + 1) % N], [0, 6, -20]); // 奥のかげ
  // 首
  b.add(new THREE.CylinderGeometry(10, 12, 18, 8, 1, true), '#c07a62', [0, -36, 0]);
  // 肩と胸：左右同じ面
  const row = [[-31, 25, 6, -8], [-37, 36, 14, -10], [-45, 43, 19, -10], [-54, 45, 21, -10], [-64, 45, 21, -10]].map(([y, w, f, back]) => [[-w, y - 3, back], [-w * 0.86, y - 1, f * 0.45], [-w * 0.45, y, f], [0, y - 1.5, f + 2], [w * 0.45, y, f], [w * 0.86, y - 1, f * 0.45], [w, y - 3, back]]);
  row.slice(0, -1).forEach((A, i) => { const B = row[i + 1]; for (let j = 0; j < 6; j++) { if (j < 3) { b.tri(base, A[j], B[j], B[j + 1]); b.tri(base, A[j], B[j + 1], A[j + 1]); } else { b.tri(base, A[j], B[j], A[j + 1]); b.tri(base, A[j + 1], B[j], B[j + 1]); } } });
  // ひも
  for (const s of [-1, 1]) { b.add(new THREE.CylinderGeometry(1, 1, 15, 5), '#fff3dc', [s * 11, -44, 23], [-0.12, 0, s * 0.08]); b.add(new THREE.CylinderGeometry(1.6, 1.3, 4, 5), '#ff6f61', [s * 11.6, -52, 24], [-0.12, 0, s * 0.08]); }
  const g = shade(b.done(), 1.5), p = g.attributes.position, c = g.attributes.color, rgba = new Float32Array(p.count * 4);
  for (let i = 0; i < p.count; i++) rgba.set([c.getX(i), c.getY(i), c.getZ(i), smooth(-56, -38, p.getY(i))], i * 4);
  g.setAttribute('color', new THREE.BufferAttribute(rgba, 4));
  return g;
}

/** 毎コマ形を書きかえる板の集まり（目・まゆ・口）。色は面ごとに変わらない */
function sheet() {
  const parts = [], index = []; let count = 0; const colors = [];
  return {
    /** 中心と n 角の円板。色は中心・ふち */
    fan(n, mid, edge) { const at = count; count += n + 1; colors.push(...C(mid).toArray()); for (let i = 0; i < n; i++) { colors.push(...(typeof edge === 'function' ? C(edge(i)) : C(edge)).toArray()); index.push(at, at + 1 + i, at + 1 + (i + 1) % n); } parts.push(0); return at; },
    /** 上の線と下の線の間の帯。n+1 本の柱 */
    strip(n, top, low) { const at = count; count += (n + 1) * 2; for (let i = 0; i <= n; i++) { colors.push(...C(top).toArray(), ...C(low).toArray()); if (i < n) { const v = at + i * 2; index.push(v, v + 1, v + 3, v, v + 3, v + 2); } } return at; },
    done() {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)); g.setIndex(index);
      return g;
    },
  };
}

const flat = (more) => { const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide, ...more }); m.defines = { NO_BEND: '' }; return m; };
const LIDS = 10, MOUTH = 12, WHITE = 14;

export function createViewer() {
  const group = new THREE.Group(), lean = new THREE.Group(), head = new THREE.Group();
  group.add(lean); lean.add(head); lean.rotation.x = 0.13; // 画面をのぞき込む
  const add = (g, m, to) => { const o = new THREE.Mesh(g, m); o.renderOrder = -1; o.frustumCulled = false; to.add(o); return o; };
  const paint = flat(), cloth = flat({ transparent: true });
  const body = add(bodyShape(), cloth, lean), skull = add(headShape(), paint, head);

  // 目・まゆ・口
  const S = sheet();
  const skinTone = (n, y) => '#' + lit(SKIN, n, y).getHexString();
  const lidUp = skinTone(new THREE.Vector3(0, -0.05, 1).normalize(), 0), lidUp2 = skinTone(new THREE.Vector3(0, 0.3, 1).normalize(), 12), lidLow = skinTone(new THREE.Vector3(0, -0.2, 1).normalize(), -8);
  const lipDark = '#6d2b35';
  const cheeks = [-1, 1].map(() => S.fan(7, '#f08a72', '#e3957a'));
  const eyes = [-1, 1].map((s) => ({
    s, white: S.fan(WHITE, '#f3f8ff', (i) => (Math.sin((i / WHITE) * Math.PI * 2) > 0.3 ? '#a9b4dc' : '#f3f8ff')),
    ring: S.fan(12, '#1c1230', '#1c1230'), iris: S.fan(12, '#c96f2c', (i) => (Math.sin((i / 12) * Math.PI * 2) > 0.2 ? '#7a3a22' : '#f5a83c')), pupil: S.fan(10, '#120b22', '#120b22'),
    spark: S.fan(4, '#ffffff', '#ffffff'), spark2: S.fan(6, '#bfe6ff', '#bfe6ff'),
    up: S.strip(LIDS, lidUp2, lidUp), low: S.strip(LIDS, lidLow, lidLow), lash: S.strip(LIDS, '#2a1a3c', '#2a1a3c'), bag: S.strip(6, '#a9604f', '#c47c62'),
    pinchA: S.strip(1, '#2a1a3c', '#2a1a3c'), pinchB: S.strip(1, '#2a1a3c', '#2a1a3c'),
    brow: S.strip(5, '#0f3f55', '#1b5f70'), tear: S.fan(7, '#e8fbff', '#8fd6ff'),
  }));
  const M = { lip: S.strip(MOUTH, lipDark, '#c4625a'), hole: S.strip(MOUTH, '#3d1230', '#4d1836'), tongue: S.strip(MOUTH, '#f0707c', '#d9525f'), teeth: S.strip(MOUTH, '#dfe8ff', '#ffffff') };
  const frown = [-1, 1].map(() => S.strip(1, '#8d4a44', '#8d4a44'));
  const faceGeo = S.done(), pos = faceGeo.attributes.position.array;
  const features = add(faceGeo, paint, head);
  let lift = 0; // 書いている部品の、顔からの浮き
  let plane = false; // 目は、顔の丸みでなく、めがねの内側の平らな面に描く（肌が突き出ないように）
  const put = (v, x, y) => { v *= 3; pos[v] = x; pos[v + 1] = y; pos[v + 2] = (plane ? 26.8 - Math.max(0, Math.abs(x) - 4) * 0.26 : faceZ(x, Math.max(y, -20))) + lift; };
  const disc = (at, n, x, y, rx, ry, turn = 0, z = lift) => { lift = z; put(at, x, y); for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 + turn; put(at + 1 + i, x + Math.cos(a) * rx, y + Math.sin(a) * ry); } };
  const bar = (at, x0, y0, x1, y1, w, z) => { lift = z; const l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l * w / 2, ny = (x1 - x0) / l * w / 2; put(at, x0 + nx, y0 + ny); put(at + 1, x0 - nx, y0 - ny); put(at + 2, x1 + nx * 0.6, y1 + ny * 0.6); put(at + 3, x1 - nx * 0.6, y1 - ny * 0.6); };

  // めがねに映る画面：縦長の四角と、斜めの光
  const G = builder(), glare = (cx, cy, pts, c) => { const q = pts.map(([x, y]) => [cx + x, cy + y, 29.4 - Math.max(0, Math.abs(cx + x) - 14) * 0.32]); G.quad(C(c), ...q); };
  for (const s of [-1, 1]) {
    const cx = s * 13.4, cy = 2.4;
    glare(cx, cy, [[-7.9, -6.4], [-4.3, -7.4], [-2.9, -1.9], [-6.5, -0.9]], '#3f6ea8'); // 小さな画面の映り込み（左下）
    glare(cx, cy, [[4.6, 8.4], [7, 6.4], [8.2, 7.2], [6, 9]].map(([x, y]) => [x - 0.4, y - 0.6]), '#6a7fd0');
  }
  const glass = add(G.done(), flat({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }), head);
  const W = builder(); // レンズ全体の、うすい青
  for (const s of [-1, 1]) for (let k = 0; k < 12; k++) { const p = (q) => { const a = ((q + 0.5) / 12) * Math.PI * 2, x = s * 13.4 + Math.cos(a) * 11.2; return [x, 2.4 + Math.sin(a) * 11.2, 29 - Math.max(0, Math.abs(x) - 14) * 0.32]; }; W.tri(C(Math.sin((k + 1) / 12 * Math.PI * 2) < 0 ? '#3f6fb8' : '#1c2c5c'), [s * 13.4, 2.4, 29], p(k), p(k + 1)); }
  const tint = add(W.done(), flat({ transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.3 }), head);

  const st = { look: 0 };
  function update(t, { bored = 0, look = 0, react = null } = {}) {
    const type = react?.type, k = react ? clamp(react.k) : 0, on = react ? smooth(0, 0.12, k) * (1 - smooth(0.78, 1, k)) : 0;
    const wow = type === 'wow' ? on : 0, laugh = type === 'laugh' ? on : 0, ouch = type === 'ouch' ? on : 0, calm = 1 - on;
    const sleepy = smooth(0.45, 0.68, bored) * calm, yawn = smooth(0.84, 0.92, bored) * calm * (0.9 + 0.1 * Math.sin(t * 1.7)), keen = (1 - smooth(0.05, 0.55, bored)) * calm;
    st.look = clamp(look, -1, 1);
    // まばたき：3.7 秒ごと、ときどき2回。眠いほど、ゆっくり
    const slow = 1 + sleepy * 1.6, b1 = (t % 3.7) / (0.16 * slow), b2 = ((t + 1.1) % 9.3) / (0.15 * slow), blink = Math.max(b1 < 1 ? Math.sin(b1 * Math.PI) : 0, b2 < 1 ? Math.sin(b2 * Math.PI) : 0) * (1 - wow) * (1 - laugh);

    // 頭と肩のゆれ
    const jolt = laugh * Math.abs(Math.sin(t * 11)), nod = sleepy * (1 - yawn) * Math.max(0, Math.sin(t * 0.9)) ** 3;
    head.position.set(st.look * 1.6 + ouch * Math.sin(t * 34) * 0.7 * (1 - k), Math.sin(t * 1.15) * 0.5 + jolt * 1.7 + wow * 1.6 - sleepy * 1.6 - nod * 2.4 + yawn * 3, keen * 1.5 + wow * 4);
    head.rotation.set(-yawn * 0.16 + nod * 0.12 - laugh * 0.07 + ouch * 0.05, st.look * 0.13, Math.sin(t * 0.7) * 0.018 + sleepy * 0.05 * (1 - yawn) + laugh * Math.sin(t * 5.5) * 0.035 - ouch * 0.09);
    body.position.set(st.look * 0.5, Math.sin(t * 1.15 - 0.6) * 0.45 + jolt * 2.4 + yawn * 1.6 - sleepy * 0.8, 0); body.rotation.z = laugh * Math.sin(t * 5.5) * 0.015;

    // 画面の光：動画の場面が変わるように、色と明るさがちらつく
    const f = 0.96 + 0.035 * Math.sin(t * 2.3) + 0.025 * Math.sin(t * 7.1 + 1), scene = Math.sin(t * 0.8) * 0.5 + 0.5;
    paint.color.setRGB(f * (0.98 + 0.05 * scene), f, f * (1.05 - 0.06 * scene)); cloth.color.copy(paint.color);
    const g = 0.72 + 0.16 * Math.sin(t * 3.1) + 0.12 * Math.sin(t * 9.7 + 2); glass.material.color.setRGB(g * (0.7 + 0.5 * scene), g * 0.95, g * (1.1 - 0.3 * scene));
    tint.material.color.setScalar(0.7 + g * 0.4);

    // ---- 目
    for (const e of eyes) {
      const shut = ouch * (e.s > 0 ? 1 : 0), squint = ouch * (e.s > 0 ? 0 : 0.5), cx = e.s * 12.9, cy = 2.2, R = 8.7 + keen * 0.5 + wow * 1.5 - sleepy * 0.3, X = R, Y = R * (1 + wow * 0.06);
      plane = true; disc(e.white, WHITE, cx, cy, X, Y, 0, 0);
      // 黒目は車を追う
      const small = 1 - wow * 0.36 - sleepy * 0.06 + keen * 0.06, r = 5.7 * small, ix = cx + st.look * 3 * (1 - wow * 0.5) - e.s * 0.7, iy = cy - 0.7 - Math.abs(st.look) * 0.3 + sleepy * -0.8 + Math.sin(t * 0.53) * 0.2;
      disc(e.ring, 12, ix, iy, r * 1.08, r * 1.08, 0, 0.25); disc(e.iris, 12, ix, iy, r * 0.93, r * 0.93, 0, 0.45); disc(e.pupil, 10, ix, iy, r * (0.5 + keen * 0.1), r * (0.5 + keen * 0.1), 0, 0.65);
      const tw = (0.35 + keen * 0.65 + wow * 0.2 + ouch * 0.3 + laugh * 0.3) * (1 - sleepy * 0.75) * (1 + 0.1 * Math.sin(t * 6 + e.s));
      disc(e.spark, 4, ix - 1.9 * small, iy + 2 * small, 2 * tw, 2.7 * tw, Math.PI / 4, 0.85); disc(e.spark2, 6, ix + 2.1 * small, iy - 2 * small, 1.15 * tw, 1.15 * tw, 0, 0.85);
      // まぶた：上の線 oU・下の線 oL（1＝ふちまで開く、-1＝反対のふち）
      let oU = mix(mix(0.8, 0.96, keen), 0.02, sleepy), oL = -0.94;
      oU = mix(oU, -0.42, yawn); oL = mix(oL, -0.42, yawn);
      oU = mix(oU, 1.1, wow); oL = mix(oL, -1.1, wow);
      oU = mix(oU, 0.62, laugh); oL = mix(oL, 0.46, laugh);
      oU = mix(oU, 0.38, squint * 2 * 0.8); oL = mix(oL, -0.4, squint * 2 * 0.8);
      oU = mix(oU, 0, shut); oL = mix(oL, 0, shut);
      oU = mix(oU, Math.min(oU, -0.3), blink); oL = mix(oL, Math.max(oL, -0.34), blink);
      const lash = (1.15 + laugh * 0.9 + yawn * 0.7) * (1 - shut);
      for (let i = 0; i <= LIDS; i++) {
        const u = (i / LIDS) * 2 - 1, h = Math.sqrt(Math.max(0, 1 - u * u)), x = cx + u * X * 1.07, H = Y * 1.09 * h, yU = cy + H * Math.max(oU, oL), yL = cy + H * oL, droop = -sleepy * (1 - yawn) * u * e.s * 0.9;
        lift = 1.1; put(e.up + i * 2, x, cy + H); put(e.up + i * 2 + 1, x, Math.min(cy + H, yU + droop));
        put(e.low + i * 2, x, yL); put(e.low + i * 2 + 1, x, cy - H);
        lift = 1.4; put(e.lash + i * 2, x, Math.min(cy + H, yU + droop) + lash * 0.75); put(e.lash + i * 2 + 1, x, Math.min(cy + H, yU + droop) - lash * (0.35 + 0.3 * h));
      }
      // 眠いと、目の下にたるみ
      for (let i = 0; i <= 6; i++) { const u = (i / 6) * 2 - 1, y = cy - Y * 0.97 * Math.sqrt(1 - u * u * 0.55) + 0.9; lift = 1.3; put(e.bag + i * 2, cx + u * X * 0.72, y); put(e.bag + i * 2 + 1, cx + u * X * 0.72, y - 1.5 * sleepy * (1 - u * u)); }
      // ぎゅっとつぶった目は「<」
      const q = shut * 1; bar(e.pinchA, cx + e.s * 6.2 * q, cy + 4.6 * q, cx - e.s * 5.6 * q, cy, 2.6 * q, 1.6); bar(e.pinchB, cx + e.s * 6.2 * q, cy - 4.4 * q, cx - e.s * 5.6 * q, cy, 2.6 * q, 1.6);
      plane = false;
      // まゆ。前髪の上に描いて、いつも見えるように
      const bx = e.s * 13.4, by = 17.4 + keen * 1.2 + wow * 5.2 + laugh * 2.6 + yawn * 3 - sleepy * 0.8 * (1 - yawn) - ouch * 2.6, tilt = -sleepy * 0.16 + ouch * 0.34 - wow * 0.1 - laugh * 0.08 - yawn * 0.2, arch = 1.6 + wow * 2.6 + laugh * 1.4 - ouch * 1.2 - sleepy * 0.9;
      for (let i = 0; i <= 5; i++) { const u = (i / 5) * 2 - 1, y = by + tilt * u * 8 + arch * (1 - u * u), w = 1.9 * (1 - 0.45 * Math.max(0, u)) * (i === 0 ? 0.75 : 1); lift = 9; const x = bx + e.s * u * 8.4; put(e.brow + i * 2, x, y + w); put(e.brow + i * 2 + 1, x, y - w); }
      // あくびの涙・笑い泣き
      const drip = Math.max(yawn, laugh * 0.9) * (0.85 + 0.15 * Math.sin(t * 5 + e.s)); disc(e.tear, 7, cx + e.s * 8.6, cy - 3.6 - drip * 1.4, 1.7 * drip, 2.5 * drip, Math.PI / 2, 2.6);
      const bl = 0.85 + laugh * 0.4 + keen * 0.15 + ouch * 0.1; disc(cheeks[e.s < 0 ? 0 : 1], 7, e.s * 17.2, -13.4 + laugh * 1.4, 3.7 * bl, 2.5 * bl, 0.2, 0.7);
    }
    // ---- 口
    const talk = keen * (0.5 + 0.5 * Math.sin(t * 0.9)), jaw = yawn * 1 + laugh * (0.42 + jolt * 0.16) + wow * 0.42;
    skull.morphTargetInfluences[0] = jaw;
    const wide = 8.2 + keen * 1.2 - sleepy * 1.6 + yawn * 2.6 + laugh * 3.6 - wow * 3.6 + ouch * 0.8, curl = keen * 2.6 + laugh * 3.4 - sleepy * 1.1 * (1 - yawn) - ouch * 1.4 + calm * 0.3, skew = ouch * 1.6;
    const top = keen * 0.7 + yawn * 3.2 + laugh * 0.4 + wow * 3 + ouch * 1.7, low = keen * (4 + talk * 1.2) + yawn * 17.5 + laugh * (7.4 + jolt * 2) + wow * 6.6 + ouch * 1.7, my = -19 + laugh * 0.8 - yawn * 0.6 - ouch * 0.3, pow = 2.4;
    const lipT = 0.95, bite = clamp(top + low - 0.4, 0, 2.1 + laugh * 1.1 + ouch * 3) * (1 - wow * 0.75);
    for (let i = 0; i <= MOUTH; i++) {
      const u = (i / MOUTH) * 2 - 1, e = Math.max(0, 1 - Math.abs(u) ** pow) ** 0.7, x = u * wide, mid = my + curl * (u * u - 0.35) + skew * u, zig = ouch * (i % 2 ? 0.7 : -0.7) * e, yT = mid + top * e + zig * 0.6, yB = mid - low * e + zig * 0.6;
      lift = 1; put(M.lip + i * 2, x * 1.07, yT + lipT * (0.55 + 0.45 * e)); put(M.lip + i * 2 + 1, x * 1.07, yB - lipT * (0.55 + 0.65 * e));
      lift = 1.4; put(M.hole + i * 2, x, yT); put(M.hole + i * 2 + 1, x, yB);
      const tu = 1 - Math.abs(u * 1.25) ** 2.2, tongue = Math.max(0, tu) * (low + top) * (0.34 + yawn * 0.06) * (1 - ouch); lift = 1.7; put(M.tongue + i * 2, x, yB + tongue); put(M.tongue + i * 2 + 1, x, yB + Math.min(0.25, (yT - yB) * 0.1));
      lift = 2; put(M.teeth + i * 2, x * 0.96, yT); put(M.teeth + i * 2 + 1, x * 0.96, Math.max(yB, yT - bite * Math.min(1, e * 1.3)));
    }
    // みけんのしわ
    for (const s of [-1, 1]) bar(frown[s < 0 ? 0 : 1], s * 2.2, 17.5, s * 1.4, 17.5 - 5 * ouch, 1.1 * ouch, 2);
    faceGeo.attributes.position.needsUpdate = true;
  }
  update(0, {});
  void features;
  return { group, update };
}

// ---------------------------------------------------------------- 親指
// ガラスの内側から見た、押しつけられた指の腹。z=0 がガラス。押すほど腹が平たく広がり、血の気が引く
const NAT = '#e3a27f', PRESSED = '#ffe6d6', LINE = '#b96a54', CUFF = '#f5b638';
export function createThumb() {
  const group = new THREE.Group(), b = builder();
  const V = 26, H = 14;
  // 指の輪郭：[y, 幅の半分, 前の高さ z, 厚み]。0 が腹のまん中、+1.35 が指先
  const RAIL = [[1.36, 0, -0.42, 0], [1.3, 0.3, -0.24, 0.35], [1.12, 0.53, -0.1, 0.55], [0.8, 0.7, -0.03, 0.75], [0.35, 0.79, 0, 0.9], [-0.15, 0.81, -0.01, 0.95], [-0.65, 0.77, -0.07, 0.95], [-1.1, 0.735, -0.2, 0.9], [-1.42, 0.715, -0.3, 0.88], [-1.9, 0.725, -0.32, 0.9], [-2.5, 0.75, -0.34, 0.95], [-3.1, 0.82, -0.4, 1.02]];
  const rail = (y) => { let i = 0; while (i < RAIL.length - 2 && y < RAIL[i + 1][0]) i++; const A = RAIL[i], B = RAIL[i + 1], k = clamp((A[0] - y) / (A[0] - B[0])), s = k * k * (3 - 2 * k); return [mix(A[1], B[1], i ? k * 0.5 + s * 0.5 : Math.sqrt(k)), mix(A[2], B[2], s), mix(A[3], B[3], k)]; };
  const pad = (x, y) => clamp(1 - Math.hypot(x / 0.72, (y - 0.2) / 1.05)); // 腹のまん中ほど 1
  /** 表の面。u = -1〜1 横。press の形も同じ点で作る */
  const skin = (u, y, p) => {
    const [w, z, d] = rail(y), near = smooth(-1.35, -0.2, y), fat = 1 + 0.15 * p * near * smooth(1.4, 0.9, y) + 0.06 * p * near, a = u * Math.PI / 2, x = Math.sin(a) * w * fat, bulge = Math.abs(Math.sin(a)) ** 2.4 * (Math.abs(u) > 0.999 ? 1 : 1);
    let Z = z - bulge * d * 0.55; if (p) Z = Math.min(0, mix(Z, Math.min(0, Z + 0.13), near)); // ガラスに当たった所は平ら
    return [x, y + 0.1 * p * near * smooth(0.6, 1.3, y), Z];
  };
  const TOP = 1.36, END = -3.1, ys = Array.from({ length: V + 1 }, (_, i) => { const k = i / V; return mix(TOP, END, k < 0.12 ? k * 0.55 : 0.066 + (k - 0.12) * (0.934 / 0.88)); });
  const faces = []; // 押した形へ動く部品：[ふだん, 押したとき, 色, 押したときの色]
  const tri = (P, c, c2) => faces.push([P.map((q) => skin(...q, 0)), P.map((q) => skin(...q, 1)), c, c2]);
  const tone = (u, y) => { const c = C(NAT), k = pad(u * 0.72, y); c.lerp(C('#f0b699'), k * 0.6); const crease = Math.exp(-(((y + 1.42) / 0.09) ** 2)); c.lerp(C('#c4715c'), crease * 0.55 + smooth(0.75, 1, Math.abs(u)) * 0.22); c.lerp(C('#ef8573'), smooth(0.85, 1.3, y) * 0.4); return c; };
  for (let i = 0; i < V; i++) for (let j = 0; j < H; j++) {
    const u0 = (j / H) * 2 - 1, u1 = ((j + 1) / H) * 2 - 1, y0 = ys[i], y1 = ys[i + 1], cu = (u0 + u1) / 2, cy = (y0 + y1) / 2, c = tone(cu, cy), w = smooth(0.04, 0.42, pad(cu * 0.72, cy)), c2 = c.clone().lerp(C(PRESSED), w * 0.95);
    if (w < 0.25) c2.lerp(C('#e8705c'), 0.4 * smooth(-0.9, 0, cy)); // 白い所のまわりは赤くなる
    if ((i + j) % 2) { tri([[u0, y0], [u0, y1], [u1, y1]], c, c2); tri([[u0, y0], [u1, y1], [u1, y0]], c, c2); } else { tri([[u0, y0], [u0, y1], [u1, y0]], c, c2); tri([[u1, y0], [u0, y1], [u1, y1]], c, c2); }
  }
  // 指紋：うずと、それを包む弓。線は面の少し手前
  const ridge = (pts, w, fade, up = 0.012) => pts.slice(0, -1).forEach(([x0, y0], i) => {
    const [x1, y1] = pts[i + 1], l = Math.hypot(x1 - x0, y1 - y0) || 1, nx = -(y1 - y0) / l * w, ny = (x1 - x0) / l * w, toU = (x, y) => clamp(Math.asin(clamp(x / Math.max(0.05, rail(y)[0]), -1, 1)) / (Math.PI / 2), -1, 1);
    const q = [[x0 + nx, y0 + ny], [x0 - nx, y0 - ny], [x1 - nx, y1 - ny], [x1 + nx, y1 + ny]].map(([x, y]) => [toU(x, y), y]), k = fade(x0, y0), c = tone(q[0][0], y0).lerp(C(LINE), 0.75 * k), white = smooth(0.04, 0.42, pad(x0, y0)), c2 = tone(q[0][0], y0).lerp(C(PRESSED), 0.95 * white).lerp(C(LINE), mix(0.75, 0.55, white) * k);
    const raise = (p) => p.map(([x, y, z]) => [x, y, z + up]);
    for (const f of [[0, 1, 2], [0, 2, 3]]) { const P = f.map((n) => q[n]); faces.push([raise(P.map((s) => skin(...s, 0))), raise(P.map((s) => skin(...s, 1))), c, c2]); }
  });
  const edge = (x, y) => smooth(0, 0.12, 0.8 - Math.abs(x) / Math.max(0.1, rail(y)[0]) + 0.1) * smooth(-1.05, -0.8, y) * smooth(1.28, 1.1, y);
  const spiral = Array.from({ length: 58 }, (_, i) => { const a = i * 0.36, r = 0.03 + i * 0.0068; return [Math.cos(a) * r * 0.86, 0.3 + Math.sin(a) * r * 1.12]; }); ridge(spiral, 0.017, edge);
  for (let k = 0; k < 4; k++) { const r = 0.5 + k * 0.105, n = 20; ridge(Array.from({ length: n + 1 }, (_, i) => { const a = mix(-0.5, Math.PI + 0.5, i / n); return [Math.cos(a) * r * 0.86, 0.3 + Math.sin(a) * r * 1.1 - Math.max(0, -Math.sin(a)) * 0.35]; }).filter(([x, y]) => Math.abs(x) < rail(y)[0] * 0.88 && y < 1.22), 0.017, edge); }
  for (let k = 0; k < 5; k++) { const y0 = -0.42 - k * 0.12, n = 12; ridge(Array.from({ length: n + 1 }, (_, i) => { const x = mix(-0.62, 0.62, i / n); return [x, y0 + 0.13 * Math.cos(x * 4.6)]; }), 0.017, edge); }
  // 関節のしわ
  for (const [y, w] of [[-1.38, 0.024], [-1.5, 0.018]]) ridge(Array.from({ length: 9 }, (_, i) => { const x = mix(-0.5, 0.5, i / 8); return [x, y - 0.05 * Math.cos(x * 3)]; }), w, () => 1, 0.035);

  const F = faces.length, a0 = new Float32Array(F * 9), a1 = new Float32Array(F * 9), k0 = new Float32Array(F * 9), k1 = new Float32Array(F * 9);
  faces.forEach(([p, q, c, c2], i) => { for (let v = 0; v < 3; v++) { a0.set(p[v], i * 9 + v * 3); a1.set(q[v], i * 9 + v * 3); c.toArray(k0, i * 9 + v * 3); c2.toArray(k1, i * 9 + v * 3); } });
  const tipGeo = new THREE.BufferGeometry(); tipGeo.setAttribute('position', new THREE.BufferAttribute(a0.slice(), 3).setUsage(THREE.DynamicDrawUsage)); tipGeo.setAttribute('color', new THREE.BufferAttribute(k0.slice(), 3).setUsage(THREE.DynamicDrawUsage)); tipGeo.computeVertexNormals();
  const paint = paintMaterial(0.22, { roughness: 0.7 }), finger = new THREE.Mesh(tipGeo, paint); finger.frustumCulled = false; group.add(finger);

  // 手のひらと、握った指、パーカーのそで（奥へさがる）
  const ball = (r, d = 1) => new THREE.IcosahedronGeometry(r, d);
  b.add(ball(1, 2), '#dd9a78', [0.25, -3.5, -1.25], [0, 0, 0.2], [1.25, 1.35, 0.95]); // 親指のつけ根
  b.add(ball(1, 2), '#cd8768', [-0.95, -3.55, -1.75], [0, 0, 0.1], [1.35, 1.5, 0.95]); // 手のひら
  [[-1.05, -2.35, 0.47, '#dc9674'], [-1.3, -3.02, 0.48, '#d38c6b'], [-1.36, -3.7, 0.46, '#ca8263'], [-1.25, -4.33, 0.4, '#c0795c']].forEach(([x, y, r, c], i) => { // 握った指：奥から手前へ折れた2節
    b.add(new THREE.CapsuleGeometry(r, 0.85, 3, 8), c, [x - 0.28, y, -1.25 - i * 0.03], [0, 0, Math.PI / 2 + 0.1]);
    b.add(ball(r * 1.04, 1), c, [x - 0.86, y - 0.05, -1.3], undefined, [1, 1, 1.05]);
    b.add(ball(r * 0.86, 1), '#e8a888', [x + 0.36, y + 0.04, -0.98], undefined, [1.05, 0.95, 0.9]); });
  b.add(new THREE.CylinderGeometry(1.42, 1.5, 0.75, 12), '#d8922c', [-0.35, -5.05, -1.7], [0.12, 0, -0.04], [1, 1, 0.75]);
  b.add(new THREE.CylinderGeometry(1.62, 1.95, 1.5, 12), CUFF, [-0.38, -6.05, -1.8], [0.12, 0, -0.04], [1, 1, 0.78]);
  const hand = new THREE.Mesh(b.done(), paint); hand.frustumCulled = false; group.add(hand);

  let was = -1;
  function update(press = 0) {
    const p = clamp(press); if (Math.abs(p - was) < 0.002) return; was = p;
    const pos = tipGeo.attributes.position, col = tipGeo.attributes.color;
    for (let i = 0; i < a0.length; i++) { pos.array[i] = a0[i] + (a1[i] - a0[i]) * p; col.array[i] = k0[i] + (k1[i] - k0[i]) * p; }
    pos.needsUpdate = col.needsUpdate = true;
  }
  update(0);
  return { group, update };
}
