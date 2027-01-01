import * as THREE from 'three';
import { builder, paintMaterial } from '../builder.js';
import { ball, box, disc, loft } from './kid.js';

// 七不思議：目が光る音楽家。横の壁から額縁ごと浮き出て、指揮棒を振り、両目の光線を車線に落とす。ルールは school-run.js（sets の kind が eyes）。
// 部品ごとに InstancedMesh が1つ。1枚の絵は「額・体・頭・髪・眉・目・口・手・指揮棒」を行列でつないで動かす。
const { sin, cos, abs, max, min, PI, exp } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), smooth = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
const back = (v) => { const k = clamp(v) - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; }; // 行きすぎて戻る
const hash = (a, b) => { let h = Math.imul(a, 374761393) ^ Math.imul(b + 91, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const C = (c) => new THREE.Color(c);
const LEN = 4, WIDE = 2.8, TALL = 1.2; // 光の柱
const EYE = [0.27, 0.13, 0.56]; // 頭の中心から見た目
const SKINS = ['#f2c39a', '#e9b48c', '#f6d0ae'].map(C), HAIRS = ['#f3efe6', '#9a5a34', '#b9c0d2', '#e0a548', '#7d6aa8'].map(C);

/** 絵の部品。前は +Z、原点は絵のまん中（頭の部品は頭のまん中） */
function shapes() {
  const make = (draw) => { const b = builder(); draw(b); return b.done(); };
  const gold = (i, k) => (k % 2 ? '#ffd765' : '#d99a2e');
  return {
    frame: make((b) => {
      for (const s of [-1, 1]) {
        loft(b, gold, [[-1.45, 0.24, 0.26, 0, s * 0.98], [1.45, 0.24, 0.26, 0, s * 0.98]]); loft(b, '#fff0a8', [[-1.3, 0.07, 0.3, 0, s * 0.9], [1.3, 0.07, 0.3, 0, s * 0.9]]);
        box(b, '#eab548', 1.9, 0.24, 0.26, 0, s * 1.35, 0); box(b, '#fff0a8', 1.75, 0.07, 0.3, 0, s * 1.25, 0);
        for (const q of [-1, 1]) { b.add(new THREE.OctahedronGeometry(0.27), (f) => (f % 2 ? '#ffe48a' : '#e0a238'), [s * 0.98, q * 1.35, 0.06]); b.add(new THREE.OctahedronGeometry(0.09), '#ff5a4a', [s * 0.98, q * 1.35, 0.3]); }
      }
      for (const s of [-1, 0, 1]) b.add(new THREE.OctahedronGeometry(s ? 0.17 : 0.28), (f) => (f % 2 ? '#ffe48a' : '#e0a238'), [s * 0.34, 1.52 - abs(s) * 0.06, 0]); // てっぺんの飾り
      box(b, '#2b3a6c', 1.8, 2.6, 0.06, 0, 0, -0.08); for (let k = 0; k < 7; k++) b.tri(C(k % 2 ? '#3a4d8c' : '#33447c'), [0, 0.1, -0.04], [cos(k * 0.9) * 0.88, 0.1 + sin(k * 0.9) * 1.1, -0.04], [cos(k * 0.9 + 0.45) * 0.88, 0.1 + sin(k * 0.9 + 0.45) * 1.1, -0.04]);
    }),
    bust: make((b) => { // 上着と、首の白い布
      loft(b, (i, k) => (k % 2 ? '#8a2f58' : '#6a2348'), [[-1.22, 1.66, 0.42, 0.1], [-0.84, 1.62, 0.5, 0.12], [-0.52, 0.9, 0.42, 0.12]]);
      for (const s of [-1, 1]) { b.quad(C('#b8487a'), [s * 0.12, -0.5, 0.4], [s * 0.42, -0.5, 0.36], [s * 0.5, -1.2, 0.36], [s * 0.1, -1.2, 0.42]); for (let k = 0; k < 2; k++) ball(b, '#ffd765', s * 0.3, -0.88 - k * 0.2, 0.42, 0.05, 0.05, 0.04, [5, 3]); }
      for (const [y, w, d] of [[-0.44, 0.6, 0.56], [-0.58, 0.5, 0.6]]) loft(b, (i, k) => (k % 2 ? '#ffffff' : '#d8def2'), [[y - 0.1, w * 1.1, d, 0.12], [y + 0.05, w * 0.8, d * 0.8, 0.12]]);
      for (let k = 0; k < 4; k++) for (const s of [-1, 1]) b.tri(C(s > 0 ? '#ffffff' : '#dfe4f4'), [0, -0.6 - k * 0.13, 0.5], [s * (0.24 - k * 0.02), -0.72 - k * 0.14, 0.44], [0, -0.82 - k * 0.14, 0.52]);
    }),
    head: make((b) => {
      loft(b, (i, k) => (i === 0 ? '#c9c2c0' : k % 2 ? '#ffffff' : '#e2dad6'), [[-0.6, 0.5, 0.5], [-0.42, 0.86, 0.76], [0.02, 1.02, 0.9], [0.36, 0.96, 0.84], [0.56, 0.6, 0.56]]);
      b.add(new THREE.ConeGeometry(0.14, 0.42, 4), (f) => (f % 2 ? '#ffc7b0' : '#eeb09c'), [0, -0.04, 0.54], [0.28, PI / 4, 0]); // 鼻
      for (const s of [-1, 1]) { disc(b, '#ff9a8c', s * 0.34, -0.2, 0.43, 0.12, 0.08, 0.02, 1, 6); ball(b, '#ecd8d0', s * 0.52, 0, 0, 0.1, 0.16, 0.1, [5, 4]); disc(b, '#8f7f92', s * EYE[0], EYE[1], 0.43, 0.25, 0.25, 0.02, 1, 8); } // 目のまわりのくま
    }),
    curl: make((b) => { // もこもこの巻き髪
      for (let k = 0; k < 11; k++) { const a = -0.55 + k * 0.424; ball(b, (f) => (f % 3 ? '#ffffff' : '#cdc8d4'), cos(a) * 0.6, 0.12 + sin(a) * 0.6, -0.02, 0.26, 0.25, 0.3, [6, 4]); }
      for (let k = 0; k < 5; k++) { const a = 0.5 + k * 0.54; ball(b, (f) => (f % 3 ? '#f2eef4' : '#c4bfcc'), cos(a) * 0.38, 0.38 + sin(a) * 0.3, 0.18, 0.2, 0.2, 0.22, [6, 4]); }
      for (const s of [-1, 1]) for (let k = 0; k < 3; k++) ball(b, k % 2 ? '#ffffff' : '#d6d1dc', s * 0.62, -0.2 - k * 0.2, 0, 0.19 - k * 0.02, 0.12, 0.2, [6, 4]);
    }),
    wild: make((b) => { // 四方へはねる髪
      for (let r = 0; r < 3; r++) for (let k = 0; k < 13; k++) {
        const a = -0.75 + k * 0.387 + r * 0.14, l = 0.62 + hash(k, r) * 0.42 - r * 0.1, R = 0.42;
        b.add(new THREE.ConeGeometry(0.2, l, 4), (f) => (f % 2 ? '#ffffff' : '#c2bccb'), [cos(a) * (R + l * 0.38), 0.1 + sin(a) * (R + l * 0.38), 0.18 - r * 0.2], [0, 0, a - PI / 2]);
      }
      loft(b, '#d8d2e0', [[0.2, 1.06, 0.84, -0.06], [0.52, 0.8, 0.7, -0.04], [0.66, 0.4, 0.4]]);
    }),
    brow: make((b) => { box(b, '#ffffff', 0.44, 0.14, 0.14, 0, 0, 0); b.add(new THREE.ConeGeometry(0.09, 0.26, 4), '#dcd6e2', [0.27, 0.04, 0], [0, 0, -1.1]); }),
    mouth: make((b) => { disc(b, '#7a1626', 0, 0, 0, 0.22, 0.22, 0.02, 1, 8); box(b, '#ffffff', 0.26, 0.07, 0.03, 0, 0.13, 0.02); disc(b, '#ff6b6b', 0, -0.11, 0.02, 0.12, 0.07, 0.02, 1, 6); }),
    hand: make((b) => { // ひじが原点、手は上（+Y）
      loft(b, (i, k) => (k % 2 ? '#a03a68' : '#7d2b52'), [[-0.1, 0.34, 0.34], [0.5, 0.28, 0.28]]); loft(b, (i, k) => (k % 2 ? '#ffffff' : '#d8def2'), [[0.46, 0.46, 0.46], [0.6, 0.34, 0.34]]);
      ball(b, '#f4c6a0', 0, 0.76, 0, 0.17, 0.19, 0.13, [6, 4]); for (let k = 0; k < 4; k++) box(b, '#f8d2b0', 0.075, 0.24, 0.09, -0.13 + k * 0.088, 0.98 - abs(k - 1.5) * 0.03, 0.02, [0.3, 0, 0.16 - k * 0.1]); box(b, '#eab890', 0.08, 0.2, 0.09, 0.19, 0.8, 0.04, [0, 0, -0.8]);
    }),
    note: make((b) => { b.add(new THREE.OctahedronGeometry(0.2), (f) => (f % 2 ? '#ffffff' : '#d8d8d8'), [0, 0, 0], [0, 0, 0.4], [1.2, 0.85, 0.6]); box(b, '#ffffff', 0.07, 0.72, 0.07, 0.19, 0.36, 0); box(b, '#e8e8e8', 0.3, 0.1, 0.07, 0.33, 0.66, 0, [0, 0, -0.5]); }),
    sheet: make((b) => { // こげた楽譜（ふちは黒くギザギザ）
      const e = 12, P = (k, r) => { const a = (k / e) * PI * 2, q = 1 / max(abs(cos(a)), abs(sin(a))) * r * (k % 2 ? 1 : 0.88); return [cos(a) * q * 0.4, 0, sin(a) * q * 0.52]; };
      for (let k = 0; k < e; k++) { b.tri(C('#fff3cf'), [0, 0.01, 0], [P(k, 0.8)[0], 0.01, P(k, 0.8)[2]], [P(k + 1, 0.8)[0], 0.01, P(k + 1, 0.8)[2]]); b.quad(C(k % 3 ? '#3a1710' : '#ff7a28'), P(k, 0.8), P(k + 1, 0.8), P(k + 1, 1), P(k, 1)); }
      for (let k = 0; k < 4; k++) box(b, '#5a3340', 0.54, 0.012, 0.03, 0, 0.02, -0.27 + k * 0.18); for (let k = 0; k < 3; k++) box(b, '#2a1420', 0.09, 0.014, 0.08, -0.18 + k * 0.18, 0.024, -0.2 + (k % 2) * 0.2);
    }),
  };
}
/** 光の形：頂点の色で明るさを決める */
function lights() {
  const fade = (pts, tris) => { const g = new THREE.BufferGeometry(), p = [], c = []; for (const t of tris) for (const i of t) { p.push(...pts[i].slice(0, 3)); c.push(pts[i][3], pts[i][3], pts[i][3]); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; };
  const tower = (top, bottom, gt, gb, y0, y1) => { const P = []; for (const [r, g, y] of [[bottom, gb, y0], [top, gt, y1]]) for (const [x, z] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) P.push([x * r / 2, y, z * r / 2, g]); const T = []; for (let k = 0; k < 4; k++) { const n = (k + 1) % 4; T.push([k, n, n + 4], [k, n + 4, k + 4]); } return fade(P, T); };
  const b = builder(), R = '#ffffff', w = WIDE / 2 - 0.08, l = LEN / 2 - 0.08; // 狙いの四角：床の枠と、四すみの柱
  for (const s of [-1, 1]) { box(b, R, 0.16, 0.05, LEN, s * w, 0.05, 0); box(b, R, WIDE, 0.05, 0.16, 0, 0.05, s * l); box(b, R, 0.1, 0.06, 0.1, 0, TALL, s * l); for (const q of [-1, 1]) { box(b, R, 0.15, 0.55, 0.15, s * w, 0.28, q * l); box(b, R, 0.15, 0.22, 0.15, s * w, TALL - 0.11, q * l); box(b, R, 0.6, 0.13, 0.13, s * (w - 0.24), TALL, q * l); } }
  const halo = []; halo.push([0, 0, 0, 1]); for (let k = 0; k < 10; k++) halo.push([cos(k * PI / 5), sin(k * PI / 5), 0, 0]);
  return {
    ray: tower(0.1, 1, 0.7, 1, -1, 0), pillar: tower(0.94, 1, 0.3, 1, 0, 1), aim: b.done(),
    halo: fade(halo, Array.from({ length: 10 }, (_, k) => [0, k + 1, (k + 1) % 10 + 1])),
    flat: new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), bar: new THREE.BoxGeometry(1, 1, 1),
  };
}

export function createEyesView(scene) {
  const root = new THREE.Group(); root.name = 'night-eyes'; root.visible = false; scene.add(root);
  const S = shapes(), L = lights(), all = [], white = C('#ffffff');
  const paint = paintMaterial(0.72), plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false });
  const over = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, transparent: true }); // 光の柱の後に描いて、白く飛ばないようにする
  const add = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), addPlain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  /** 同じ形をまとめて描く。put(行列, 色) で1つ足す */
  const pool = (geo, mat, n, order = 0) => {
    const mesh = new THREE.InstancedMesh(geo, mat, n); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.setColorAt(0, white); mesh.count = 0; root.add(mesh); all.push(mesh);
    return (M, c = white) => { if (mesh.count < n) { mesh.setMatrixAt(mesh.count, M); mesh.setColorAt(mesh.count++, c); } };
  };
  const N = 14; // 同時に出る額の数
  const P = { frame: pool(S.frame, paint, N), bust: pool(S.bust, paint, N), head: pool(S.head, paint, N), curl: pool(S.curl, paint, N), wild: pool(S.wild, paint, N), brow: pool(S.brow, paint, N * 2), mouth: pool(S.mouth, paint, N), hand: pool(S.hand, paint, N * 2), sheet: pool(S.sheet, over, 110, 6), note: pool(S.note, over, 200, 7) };
  P.eye = pool(new THREE.SphereGeometry(1, 8, 6), plain, N * 4); P.bar = pool(L.bar, plain, N * 3); P.aim = pool(L.aim, plain, 20);
  P.flat = pool(L.flat, addPlain, 60, 2); P.pillar = pool(L.pillar, add, 60, 3); P.ray = pool(L.ray, add, 60, 4); P.halo = pool(L.halo, add, N * 3, 5); P.thread = pool(L.bar, addPlain, 50, 4);

  const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color(), body = new THREE.Matrix4(), skull = new THREE.Matrix4(), arm = new THREE.Matrix4(), M = new THREE.Matrix4();
  /** out = 親 × 位置・回転・大きさ */
  const set = (out, parent, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { out.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), s3.set(sx, sy, sz)); return parent ? out.premultiply(parent) : out; };
  const tint = (c, k) => col.set(c).multiplyScalar(k);
  const GOLD = ['#ffffff', '#e0204e', '#fff07a', '#8a2be0'].map(C), RED = C('#ff2a2a'), HOT = C('#fff3a0'), LAMP = C('#ffe14a'), INK = C('#c4101c'), AMBER = C('#ff9a1e'), CORE = C('#ffe27a'), EMBER = C('#ff5a14'), STICK = C('#fffbe0');
  const eyes = [new THREE.Vector3(), new THREE.Vector3()]; // いまの絵の左右の目（世界の位置）
  /** from から (x, y, z) へ細い線 */
  const line = (from, x, y, z, w, c) => { const dx = from.x - x, dy = from.y - y, dz = from.z - z; M.set(w, dx, 0, (from.x + x) / 2, 0, dy, 0, (from.y + y) / 2, 0, dz, w, (from.z + z) / 2, 0, 0, 0, 1); P.thread(M, c); };
  /** 目から、柱のてっぺんへ広がる光線。底は床と平行 */
  const ray = (from, x, y, z, w, l, c) => { M.set(w, from.x - x, 0, from.x, 0, from.y - y, 0, from.y, 0, from.z - z, l, from.z, 0, 0, 0, 1); P.ray(M, c); };

  /** 額縁1枚。at = すれ違う所の z、side = どちらの壁、T = { now, mark, open, land }（それぞれからの秒数）、hit = 吹き飛ばされてからの秒数 */
  function portrait(id, side, z, T, hit, over) {
    const { now } = T, out = back(T.mark / 0.34) * (1 - smooth((z - 0.5) / 6)), aim = smooth(T.open / 0.5) * (T.land < 0 ? 1 : 0), fire = T.land >= 0 && hit < 0 ? 1 : 0, kick = fire * exp(-T.land * 5), far = 1 + 0.4 * smooth((-z - 28) / 45);
    const dread = smooth((T.open - 0.15) / 0.8), shake = (fire * 0.035 + aim * 0.012 + (T.mark < 0.4 ? 0.04 : 0)), jx = sin(now * 71 + id) * shake, jy = sin(now * 83 + id * 2) * shake;
    let x = side * mix(6.9, 5.6, out), y = 4.5 + (far - 1) * 1.2 + jy + sin(now * 2 + id) * 0.06, Z = z - 1.2, size = far * mix(0.55, 1, clamp(out)), yaw = -side * mix(PI / 2, 0.52, clamp(out)), pitch = 0.16 - 0.14 * dread + kick * 0.3, roll = jx * 1.4 + side * 0.06 * sin(now * 5) * dread;
    if (hit >= 0) { const h = hit; x = side * (5.3 - h * 1.2); y = 4.4 + 4.5 * h - 9 * h * h; Z = min(z, -5) * exp(-5 * h) - 7 * (1 - exp(-5 * h)) - 16 * h; roll = side * h * 9; pitch = -h * 5; size = 1 - smooth((h - 0.5) / 0.3); }
    if (size < 0.02) return;
    set(body, null, x + jx, y, Z, pitch, yaw, roll, size);
    P.frame(body); P.bust(body);
    // 頭：ためて引き、撃つ瞬間にがばっと額から乗り出す
    const beatN = now * 9.5, sway = sin(beatN / 2) * (0.1 + 0.1 * dread), lunge = 0.18 * out - 0.16 * aim + 0.42 * fire + kick * 0.25;
    set(skull, body, sway * 0.5, 0.16 + abs(sin(beatN / 2)) * 0.05 * dread, 0.24 + lunge, 0.08 - aim * 0.2 + fire * 0.16, side * 0.12 * (1 - fire), sway * 0.7 + (hit >= 0 ? sin(now * 30) * 0.4 : 0), 1);
    const hair = HAIRS[id % HAIRS.length], stand = hit >= 0 ? 1.5 : 0.12 * smooth(T.mark / 0.3) + 0.34 * dread + fire * (0.4 + 0.08 * sin(now * 47)) + kick * 0.3;
    P.head(skull, SKINS[id % 3]); set(M, skull, 0, 0, 0, 0, 0, sin(now * 31 + id) * 0.03 * dread, 1 + stand * 0.28, 1 + stand * 0.85, 1 + stand * 0.2); (id % 2 ? P.wild : P.curl)(M, hair);
    // 目：ぱちっと開き、狙う間は細くなって光り、撃つと見開く
    const wake = back((T.mark - 0.2) / 0.16), open = hit >= 0 ? 1.5 : max(0.06, wake) * (1 - 0.38 * aim * (0.6 + 0.4 * sin(T.open * 14))) + fire * 0.32;
    for (const s of [-1, 1]) {
      const k = (s + 1) / 2, r = 0.19 * (1 + 0.25 * fire); set(M, skull, s * EYE[0], EYE[1], EYE[2] - 0.08, 0, 0, 0, r, r * open, 0.1); P.eye(M, fire || T.open > 0.1 ? HOT : LAMP);
      set(M, skull, s * (EYE[0] - 0.02) + (hit >= 0 ? sin(now * 40 + s) * 0.07 : -side * 0.05), EYE[1] - 0.03, EYE[2] + 0.005, 0, 0, 0, 0.085, 0.085 * min(1, open), 0.04); if (!fire) P.eye(M, INK);
      eyes[k].set(s * EYE[0], EYE[1], EYE[2] + 0.02).applyMatrix4(skull);
      const g = (0.5 + 0.5 * wake) * (0.42 + aim * (0.15 + 0.4 * smooth(T.open / 1.1)) + fire * 0.08 + kick * 1.1); set(M, null, eyes[k].x, eyes[k].y, eyes[k].z + 0.1, 0, 0, 0, g * (1 + 0.5 * (far - 1)) * size); if (hit < 0 && T.mark > 0.2) P.halo(M, tint(T.open > 0 && !fire ? RED : AMBER, 0.95));
      set(M, skull, s * 0.28, 0.42 + (hit >= 0 ? 0.25 : 0.04 * sin(beatN) - 0.1 * aim + 0.12 * fire), 0.47, 0, 0, s * (hit >= 0 ? -0.5 : 0.1 + 0.4 * dread), s, 1, 1); P.brow(M, col.copy(hair).multiplyScalar(0.8));
    }
    if (hit < 0) { set(M, body, 0, 0.3, 0.02, 0, 0, now * 1.5, out * (1.25 + 0.5 * dread + 0.5 * fire + kick)); P.halo(M, tint(T.open > 0 && !fire ? RED : AMBER, 0.35 + 0.5 * dread)); } // 後光
    const sing = hit >= 0 ? 1.5 : 0.35 + 0.2 * abs(sin(beatN)) * dread + fire * (0.85 + 0.25 * sin(now * 38)); set(M, skull, 0, -0.35, 0.42, 0, 0, 0, 0.8 + 0.25 * fire, sing, 1); P.mouth(M);
    // 手：額の下から飛び出して大きく振る。撃つ瞬間にふり下ろす
    const reach = back((T.mark - 0.24) / 0.25), up = T.land < 0 ? smooth((T.land + 0.42) / 0.3) : 0; if (reach <= 0.01) return;
    for (const s of [-1, 1]) {
      const wave = sin(beatN + (s > 0 ? 0 : 0.5)) * 0.62 * (1 - up) * (over ? 1.3 : 1), swing = T.land < 0 ? 0.1 + wave * 0.8 - up * 0.55 : hit >= 0 ? -0.9 + sin(now * 40 + s) * 0.5 : mix(1.5, 0.15 + wave, smooth((T.land - 0.14) / 0.2));
      set(arm, body, s * 0.84, -0.72 + up * 0.3, 0.3 + 0.2 * reach, swing, 0, -s * (0.42 - 0.25 * up + 0.18 * wave), reach, reach * (1 + up * 0.25), reach); P.hand(arm);
      if (s === -side) { set(M, arm, 0, 1.3, 0.14, 0.45, 0, 0, 0.055, 1.15, 0.055); P.bar(M, STICK); set(M, arm, 0, 1.84, 0.4, 0, 0, 0, 0.1); P.eye(M, LAMP); } // 指揮棒は道の側の手
    }
  }
  /** 床の狙い。光らせるのは狙う車線だけ */
  function target(x, z, T) {
    const k = T.open; if (k < 0 || T.land >= 0) return;
    const grow = back(k / 0.28), left = -T.land, blink = left < 0.45 ? (sin(T.land * 62) > -0.2 ? 1 : 0.25) : 0.75 + 0.25 * sin(k * 20);
    set(M, null, x, 0, z, 0, 0, 0, min(1, 0.35 + 0.65 * grow), max(0.05, grow), min(1, 0.35 + 0.65 * grow)); P.aim(M, tint(RED, blink));
    set(M, null, x, 0.06, z, 0, 0, 0, WIDE * 0.92, 1, LEN * 0.94); P.flat(M, tint(RED, 0.3 + 0.4 * blink * smooth(k / 1.1)));
    set(M, null, x, 0.07, z + LEN / 2 + 4 * grow, 0, 0, 0, 0.14, 1, 8 * grow); P.flat(M, tint(RED, 0.9)); // こちらへ伸びる細い線
  }
  /** 光の柱・音符の火花・こげた楽譜 */
  function blaze(o, x, z, T, hit) {
    const { now, land } = T; if (land < 0) return;
    if (hit < 0) {
      const on = back(land / 0.1), f = 0.88 + 0.12 * sin(now * 53 + o.id), flash = exp(-land * 7);
      set(M, null, x, 0.05, z, 0, 0, 0, WIDE * on, 1, LEN); P.flat(M, tint(AMBER, 0.55 + 0.4 * flash));
      set(M, null, x, 0.04, z, 0, 0, 0, WIDE * on, TALL * (1 + flash * 0.6), LEN); P.pillar(M, tint(AMBER, (0.5 + 0.5 * flash) * f));
      set(M, null, x, 0.04, z, 0, 0, 0, WIDE * 0.7, TALL * 0.92, LEN * 0.8); P.pillar(M, tint(CORE, (0.16 + 0.5 * flash) * f));
      set(M, null, x, 0, z, 0, 0, 0, 1, 1, 1); P.aim(M, tint(HOT, 1)); // 当たる所の輪郭
    }
    const n = hit < 0 ? 13 : 20;
    for (let k = 0; k < n; k++) {
      const a = hash(o.id, k), b = hash(o.id, k + 40), c = hash(o.id, k + 80); let X, Y, W, r = 0.95 + b * 0.55;
      if (hit < 0) { const life = (now * (1.5 + c) + a) % 1, grow = min(1, land * 8); X = x + (b - 0.5) * 2.1 + (a - 0.5) * life * 0.5; Y = 0.15 + 2.2 * life * (1.35 - life * 0.6) * grow; W = z + (c - 0.5) * 3.3; r *= (1 - life * life * 0.8) * grow; }
      else { X = x + (a - 0.5) * 2 + (a - 0.5) * hit * 15; Y = 0.5 + hit * (4 + b * 7) - 13 * hit * hit; W = min(z, -3) * exp(-6 * hit) - 4 * (1 - exp(-6 * hit)) - hit * (9 + c * 22); r *= 1.25 * (1 - smooth((hit - 0.28) / 0.35)); }
      if (r < 0.03 || Y < -0.3) continue;
      set(M, null, X, Y, W, 0, sin(now * 6 + k) * 0.7, sin(now * 9 + k * 2) * 0.5 + (hit > 0 ? hit * 9 * (a - 0.5) : 0), r); P.note(M, GOLD[k % 4]);
    }
    for (let k = 0; k < 8; k++) { // 楽譜：床に散る物と、熱で舞う物
      const a = hash(o.id, k + 120), b = hash(o.id, k + 160), fly = k > 4, life = (now * 0.9 + a) % 1, g = hit < 0 ? 0 : hit, size = (1 + b * 0.35) * smooth(land * 9) * (1 - smooth((g - 0.3) / 0.35)); if (size < 0.03) continue;
      set(M, null, x + (a - 0.5) * 1.9 + g * (a - 0.5) * 9, (fly ? 0.25 + life * 1.5 : 0.09 + k * 0.012) + g * 5 * b - g * g * 4, (hit < 0 ? z + (b - 0.5) * 3 : min(z, -3) - g * 20 * b), fly || g ? sin(now * 7 + k) * 0.9 : 0, a * 6 + (fly ? now * 3 : 0), fly || g ? cos(now * 6 + k) * 0.8 : 0, size); P.sheet(M);
    }
  }
  const begin = () => { for (const m of all) m.count = 0; }, flush = () => { for (const m of all) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.visible = m.count > 0; } };
  const T = { now: 0, mark: 0, open: 0, land: 0 }, walls = [0, 0], from = [0, 0];
  function beat(run, b, now) {
    const { t } = run, L0 = b.list; if (t < b.mark) return;
    const broke = L0.find((o) => o.smash), hit = broke ? t - broke.smash.t : -1, z = -run.gapTo(L0[0]); if (hit > 0.85 || (hit < 0 && (z > 8 || t > b.end + 0.4))) return;
    T.now = now; T.mark = t - b.mark; T.open = t - b.open; T.land = t - b.land;
    // どの壁から撃つか：両はしは左右から1枚ずつ。となり合う2車線は近い壁の1枚が片目ずつ。光線が空いた車線の上を低く通らないように
    const pair = L0.length > 1, split = pair && !L0.some((o) => o.lane === 1), lone = pair ? Math.sign(L0[0].lane + L0[1].lane - 2) : L0[0].lane === 1 ? b.side || 1 : L0[0].lane - 1;
    walls[0] = split ? -1 : lone; walls[1] = split ? 1 : 0;
    for (const side of walls) {
      if (!side) continue;
      portrait(L0[0].id * 3 + (side > 0 ? 1 : 0) + b.k, side, z, T, hit, run.over);
      if (hit >= 0) continue;
      for (const o of L0) {
        if (split && o.lane !== side + 1) continue;
        const x = run.laneX(o.lane); from[0] = 0; from[1] = 1; let n = 2;
        if (pair && !split) { n = 1; from[0] = (o.lane === 1) === (side > 0) ? 0 : 1; } // 道に近い目が、まん中を撃つ
        for (let k = 0; k < n; k++) {
          const E = eyes[from[k]];
          if (T.open > 0 && T.land < 0) line(E, x + (n > 1 ? (k - 0.5) * 1.2 : 0), 0.05, z, 0.05 + 0.03 * smooth(-z / 60), tint(RED, 0.8));
          if (T.land >= 0) { const on = smooth(T.land / 0.05), fl = (0.9 + 0.1 * sin(now * 60 + k)) * on, slim = o.lane === 1 && !pair ? 0.62 : 0.85; ray(E, x, TALL, z, WIDE * slim, LEN * 0.8, tint(AMBER, (n > 1 ? 0.2 : 0.3) * fl)); ray(E, x, TALL * 0.8, z, WIDE * slim * 0.3, LEN * 0.28, tint(CORE, (n > 1 ? 0.42 : 0.6) * fl)); }
        }
      }
    }
    for (const o of L0) { const x = run.laneX(o.lane); if (hit < 0) target(x, z, T); blaze(o, x, z, T, hit); }
  }
  return {
    hide() { root.visible = false; },
    sync(run, now) {
      root.visible = false; if (run.inside) return;
      begin(); let any = false;
      for (const s of run.sets) if (s.kind === 'eyes') { any = true; for (const b of s.beats) beat(run, b, now); }
      if (any) { flush(); root.visible = true; }
    },
    warm(draw) {
      begin(); set(M, null, 0, 1, -12); for (const k in P) P[k](M); flush(); root.visible = true; draw(); root.visible = false; begin();
    },
  };
}
