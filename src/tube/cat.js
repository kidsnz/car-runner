import * as THREE from 'three';
import { builder, paintMaterial } from '../builder.js';

// 「ねこの動画」の障害物。どれも +Z 側（追いかける自分の側）が顔・見せ場。形は最初の1回だけ作り、あとは使い回す
const C = (c) => new THREE.Color(c), TAU = Math.PI * 2, { sin, cos, abs, max, min, sqrt } = Math;
const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** builder に、ねこ作りの道具を足したもの */
function kit() {
  const b = builder(), balls = {};
  return Object.assign(b, {
    /** 丸。col = 色か (x,y,z)→色（単位球の中の場所） */
    ball(col, at, size, d = 1, rot) {
      const g = balls[d] ??= new THREE.IcosahedronGeometry(1, d), p = g.attributes.position.array;
      const mid = (f, k) => (p[f * 9 + k] + p[f * 9 + 3 + k] + p[f * 9 + 6 + k]) / 3;
      b.add(g, typeof col === 'function' ? (f) => col(mid(f, 0), mid(f, 1), mid(f, 2)) : col, at, rot, size);
    },
    /** 太さの変わる管。rings = [x,y,z,横の半径,縦の半径]。col = 色か (面のまん中, 何番目の輪, 何番目の面)→色 */
    tube(rings, n, col, ref = V(1, 0, 0)) {
      const P = rings.map((r) => V(r[0], r[1], r[2]));
      const R = rings.map((r, i) => {
        const T = P[min(i + 1, P.length - 1)].clone().sub(P[max(i - 1, 0)]).normalize(), S = ref.clone().addScaledVector(T, -ref.dot(T)).normalize(), N = T.clone().cross(S);
        return Array.from({ length: n }, (_, k) => { const a = ((k + 0.5) / n) * TAU; return P[i].clone().addScaledVector(S, cos(a) * r[3]).addScaledVector(N, sin(a) * (r[4] ?? r[3])).toArray(); });
      });
      const tone = (i, k, ...q) => (typeof col === 'function' ? C(col([0, 1, 2].map((j) => q.reduce((s, v) => s + v[j], 0) / q.length), i, k)) : C(col));
      for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < n; k++) { const q = [R[i][k], R[i][(k + 1) % n], R[i + 1][(k + 1) % n], R[i + 1][k]]; b.quad(tone(i, k, ...q), ...q); }
      for (const i of [0, R.length - 1]) for (let k = 0; k < n; k++) b.tri(tone(i ? i - 1 : 0, k, R[i][k], R[i][(k + 1) % n], P[i].toArray()), R[i][k], R[i][(k + 1) % n], P[i].toArray());
    },
    /** 色つきの形を、そのまま置く */
    graft(g, at, rot, size) { b.add(g, (f) => C().fromBufferAttribute(g.attributes.color, f * 3), at, rot, size); },
  });
}
/** だ円の球 [rx,ry,rz] の表面に、顔の絵を貼る。x・y で場所、lift で浮かせる高さ */
function sticker(b, [rx, ry, rz], [ox, oy, oz] = [0, 0, 0]) {
  const on = (x, y, lift) => [ox + x, oy + y, oz + rz * sqrt(max(0, 1 - (x / rx) ** 2 - (y / ry) ** 2)) + lift];
  return {
    /** 丸。cut・slope = まぶたの線（まん中からの高さ・傾き）。line を渡すと別の中心の線で切る */
    disc(col, x, y, w, h, lift, { cut = 9, slope = 0, cx = x, cy = y, n = 12 } = {}) {
      const lid = (px) => cy + cut + slope * (px - cx), p = Array.from({ length: n }, (_, i) => { const a = (i / n) * TAU, px = x + cos(a) * w; return on(px, min(y + sin(a) * h, lid(px)), lift); }), m = on(x, min(y, lid(x) - 0.01), lift);
      for (let i = 0; i < n; i++) b.tri(C(col), m, p[i], p[(i + 1) % n]);
    },
    /** 折れ線の帯。pts = [x,y,幅] */
    line(col, pts, lift) {
      const e = pts.map(([x, y, w], i) => { const a = pts[max(0, i - 1)], c = pts[min(pts.length - 1, i + 1)], dx = c[0] - a[0], dy = c[1] - a[1], l = Math.hypot(dx, dy) || 1, k = w / 2 / l; return [on(x - dy * k, y + dx * k, lift), on(x + dy * k, y - dx * k, lift)]; });
      for (let i = 0; i < e.length - 1; i++) b.quad(C(col), e[i][0], e[i][1], e[i + 1][1], e[i + 1][0]);
    },
  };
}
const PINK = '#ff8fa3', INK = '#2a2030';

/** ねこの頭。横の半径 1、+Z 向き。fur = (x,y,z)→色 */
function catHead({ fur, ear, white = '#fff6ea', eyes, iris, back = false, whisker = '#ffffff', extra }) {
  const b = kit(), size = [1, 0.82, 0.8], s = sticker(b, size);
  b.ball(fur, [0, 0, 0], size, 2);
  for (const k of [-1, 1]) {
    b.ball(fur, [k * 0.56, -0.28, 0.2], [0.46, 0.4, 0.46], 1); // ほっぺ
    // 耳：外は三角すい、内はピンク。back = 後ろへ伏せる
    const tip = back ? [k * 1.12, 0.72, -0.62] : [k * 0.78, 1.2, -0.02], e = [[k * 0.22, 0.7, 0.2], [k * 0.94, 0.3, 0.16], [k * 0.6, 0.45, -0.35]];
    b.tri(C(ear), e[0], e[1], tip); b.tri(C(ear), e[1], e[2], tip); b.tri(C(ear), e[2], e[0], tip);
    const mid = [0, 1, 2].map((j) => (e[0][j] + e[1][j] + tip[j]) / 3), inn = (p) => p.map((v, j) => mid[j] + (v - mid[j]) * 0.62 + (j === 2 ? 0.035 : 0));
    b.tri(C(PINK), inn(e[0]), inn(e[1]), inn(tip));
    b.ball(white, [k * 0.17, -0.34, 0.72], [0.25, 0.2, 0.2], 1); // 口もと
    for (const [y, dy] of [[-0.24, 0.12], [-0.34, -0.03], [-0.44, -0.18]]) b.tri(C(whisker), [k * 0.3, y + 0.022, 0.86], [k * 0.3, y - 0.022, 0.86], [k * 1.16, y + dy * 0.8, 0.74]);
    // 目
    const x = k * 0.42, y = 0.1;
    if (eyes === 'wide') { s.disc(INK, x, y, 0.36, 0.38, 0.03); s.disc(iris, x, y, 0.32, 0.34, 0.05); s.disc('#120c18', x - k * 0.05, y - 0.02, 0.15, 0.19, 0.07); s.disc('#ffffff', x - k * 0.05 - 0.06, y + 0.09, 0.06, 0.07, 0.09, { n: 7 }); }
    if (eyes === 'smug') { const lid = { cut: 0.03, slope: -k * 0.12, cx: x, cy: y }; s.disc(iris, x, y, 0.27, 0.25, 0.04, lid); s.disc('#120c18', x + 0.07, y, 0.12, 0.2, 0.06, lid); s.line(INK, [[x - 0.32, y + 0.03 + k * 0.04, 0.05], [x, y + 0.05, 0.09], [x + 0.32, y + 0.03 - k * 0.04, 0.05]], 0.08); }
    if (eyes === 'calm') { s.disc(INK, x, y, 0.29, 0.31, 0.03); s.disc(iris, x, y, 0.25, 0.27, 0.05); s.disc('#120c18', x, y, 0.13, 0.23, 0.07); s.disc('#ffffff', x - 0.07, y + 0.11, 0.06, 0.06, 0.09, { n: 7 }); }
    if (eyes === 'angry') { const lid = { cut: 0.08, slope: k * 0.62, cx: x, cy: y }; s.disc(INK, x, y, 0.35, 0.3, 0.03, lid); s.disc(iris, x, y - 0.01, 0.3, 0.25, 0.05, lid); s.disc('#120c18', x - k * 0.03, y - 0.04, 0.065, 0.2, 0.07, lid); s.line(INK, [[x - k * 0.34, y - 0.11, 0.13], [x, y + 0.13, 0.17], [x + k * 0.36, y + 0.32, 0.06]], 0.1); }
  }
  b.ball(PINK, [0, -0.2, 0.87], [0.12, 0.08, 0.07], 0);
  extra?.(b, s);
  return b.done();
}
const mouthLine = (b, col, w, y, z, d) => { for (const k of [-1, 1]) { const p = [[0, y + 0.06], [k * w * 0.45, y - d * 0.4], [k * w, y + d]]; for (let i = 0; i < 2; i++) b.quad(C(col), [p[i][0], p[i][1] + 0.03, z], [p[i][0], p[i][1] - 0.03, z], [p[i + 1][0], p[i + 1][1] - 0.03, z - 0.02], [p[i + 1][0], p[i + 1][1] + 0.03, z - 0.02]); } };

const paint = paintMaterial(0.28), once = (f) => { let g; return () => (g ??= f()); };
const e4 = new THREE.Euler(), q4 = new THREE.Quaternion(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3(), m4 = new THREE.Matrix4();
const place = (m, i, x, y, z, rx, ry, rz, sx, sy = sx, sz = sx) => m.setMatrixAt(i, m4.compose(p4.set(x, y, z), q4.setFromEuler(e4.set(rx, ry, rz)), s4.set(sx, sy, sz)));
const part = (parent, geo, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geo, paint); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
const many = (parent, geo, n) => { const m = new THREE.InstancedMesh(geo, paint, n); m.castShadow = true; m.frustumCulled = false; parent.add(m); return m; };
const rig = () => { const group = new THREE.Group(), body = new THREE.Group(); group.add(body); return { group, body }; };

// ── slow：お掃除ロボットに乗る茶トラ ──
const ORANGE = '#ff9a2e', RUST = '#d9620f', CREAM = '#fff0d6';
const robotGeo = once(() => {
  const b = kit(), disc = (r0, r1, h, y, c) => b.add(new THREE.CylinderGeometry(r0, r1, h, 24), c, [0, y, 0], undefined, [1.05, 1, 1.75]);
  disc(1, 0.95, 0.24, 0.13, '#262a40'); disc(0.97, 1, 0.05, 0.275, '#f6f8ff'); disc(0.87, 0.9, 0.03, 0.31, '#0fa9c4'); disc(0.8, 0.82, 0.03, 0.325, '#f6f8ff');
  // 後ろの面の、にこにこ顔のランプ
  for (const k of [-1, 1]) b.add(new THREE.CylinderGeometry(0.085, 0.085, 0.06, 8), '#3df0ff', [k * 0.27, 0.155, 1.67], [Math.PI / 2, 0, 0]);
  b.add(new THREE.BoxGeometry(0.2, 0.04, 0.06), '#3df0ff', [0, 0.09, 1.7]);
  for (const k of [-1, 1]) b.add(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8), k < 0 ? '#ff4d5e' : '#2ee07a', [k * 0.12, 0.34, 1.42]); // 上のボタン
  // ねこの体（香箱座り）
  const stripe = (p, i) => (p[1] < 0.44 ? CREAM : i % 2 ? RUST : ORANGE), rings = [];
  const prof = [[1.22, 0.24], [1.14, 0.5], [0.95, 0.7], [0.82, 0.76], [0.6, 0.81], [0.46, 0.82], [0.2, 0.81], [0.06, 0.8], [-0.2, 0.77], [-0.34, 0.74], [-0.6, 0.68], [-0.72, 0.63], [-0.92, 0.5], [-1.0, 0.36], [-1.06, 0.16]];
  for (const [z, r] of prof) rings.push([0, 0.33 + r * 0.33, z, r * 0.96, r * 0.36]);
  b.tube(rings, 12, stripe);
  for (const k of [-1, 1]) b.ball(CREAM, [k * 0.4, 0.42, 1.1], [0.2, 0.11, 0.24], 1); // 後ろ足の先
  return b.done();
});
const loafHead = once(() => catHead({ fur: (x, y) => (y < -0.3 && abs(x) < 0.5 ? CREAM : ORANGE), ear: RUST, eyes: 'smug', iris: '#b7f04a', extra(b, s) {
  s.line(RUST, [[0, 0.42, 0.09], [0, 0.72, 0.13]], 0.05); for (const k of [-1, 1]) { s.line(RUST, [[k * 0.2, 0.45, 0.08], [k * 0.24, 0.7, 0.12]], 0.05); s.line(RUST, [[k * 0.74, 0.02, 0.05], [k * 0.94, 0.1, 0.12]], 0.05); }
  mouthLine(b, INK, 0.3, -0.38, 0.94, 0.09);
} }));
const loafTail = once(() => { const b = kit(), r = []; for (let i = 0; i <= 9; i++) { const u = i / 9; r.push([sin(u * 2.6) * 0.62, 0.1 - u * 0.1 + sin(u * 3.1) * 0.12 + u * u * 0.5, 0.05 + sin(u * 2.2) * 0.5, 0.13 - u * 0.03]); } b.tube(r, 6, (p, i) => (i > 7 ? CREAM : i % 2 ? RUST : ORANGE)); return b.done(); });
const whisk = once(() => { const b = builder(); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; b.tri(C('#ffd23f'), [0, 0, 0], [cos(a) * 0.3, 0, sin(a) * 0.3], [cos(a + 0.35) * 0.3, 0, sin(a + 0.35) * 0.3]); } return b.done(); });
function slow() {
  const { group, body } = rig(); part(body, robotGeo());
  const head = part(body, loafHead(), 0, 1.01, 0.62); head.scale.setScalar(0.47);
  const tail = part(body, loafTail(), 0.2, 0.44, 1.12), brush = part(body, whisk(), 0.8, 0.05, 1.25);
  return { group, update(t, { slide = 0 } = {}) {
    body.rotation.y = sin(t * 1.7) * 0.07 - slide * 0.25; body.position.y = abs(sin(t * 9)) * 0.012;
    head.rotation.set(-0.06 + sin(t * 1.3) * 0.04, -body.rotation.y * 0.8, sin(t * 1.7 + 0.6) * 0.09);
    tail.rotation.set(0, sin(t * 2.6) * 0.45, sin(t * 2.6 + 0.8) * 0.12); brush.rotation.y = t * 12;
  } };
}

// ── truck：びよーんと長い三毛 ──
const WHITE = '#fffaf2', TAN = '#ff9d3d', BLACK = '#33283a';
const calico = (p) => { const [x, y, z] = p; if (z > LONG * 2 - 0.35) return WHITE; const n = sin(z * 1.55 + x * 1.1 + 0.6) + 0.7 * sin(x * 2.4 - y * 1.7 + z * 0.8); return y < 0.62 ? WHITE : n > 0.72 ? TAN : n < -0.78 ? BLACK : WHITE; };
const LONG = 3.45;
const longBody = once(() => { // 原点は前足の所。後ろ（+Z）へ伸びる
  const b = kit(), r = [], N = 26, len = LONG * 2;
  r.push([0, 1.05, len + 0.62, 0.3, 0.26], [0, 1.02, len + 0.5, 0.62, 0.52], [0, 1.0, len + 0.2, 0.86, 0.66]);
  for (let i = 0; i <= N; i++) { const u = 1 - i / N; r.push([0, 0.78 + 0.2 * u ** 2, len * u, 0.64 + 0.22 * u * u, 0.42 + 0.2 * u * u]); }
  r.push([0, 0.8, -0.3, 0.62, 0.42], [0, 0.84, -0.52, 0.44, 0.32], [0, 0.86, -0.62, 0.2, 0.15]);
  b.tube(r, 12, calico);
  // おしりのハート
  const s = sticker(b, [0.95, 0.78, 0.66], [0, 1.02, len + 0.02]);
  for (const k of [-1, 1]) s.disc(TAN, k * 0.17, 0.06, 0.21, 0.19, 0.09, { n: 10 });
  s.line(TAN, [[0, 0.06, 0.68], [0, -0.1, 0.46], [0, -0.32, 0.02]], 0.09);
  return b.done();
});
const longHead = once(() => { const b = kit(); // 首が上へ伸びて、振り返る
  b.tube([[0, -1.75, 0.3, 0.7, 0.66], [0, -1.3, -0.12, 0.72, 0.66], [0, -0.8, -0.24, 0.64, 0.58], [0, -0.2, -0.16, 0.58, 0.5]], 10, (p) => (p[2] < -0.5 ? TAN : WHITE));
  b.graft(catHead({ fur: (x, y) => (x > 0.12 && y > -0.12 ? TAN : x < -0.2 && y > -0.05 ? BLACK : WHITE), ear: TAN, eyes: 'calm', iris: '#4fd0ff', extra(b2) { mouthLine(b2, INK, 0.2, -0.38, 0.94, 0.05); b2.ball('#ff6f8b', [0, -0.5, 0.86], [0.09, 0.13, 0.05], 0); } }), [0, 0, 0]);
  return b.done(); });
const longTail = once(() => { const b = kit(), r = []; for (let i = 0; i <= 10; i++) { const u = i / 10; r.push([sin(u * 5) * 0.2 * u, u * 1.0, 0.12 + sin(u * 3) * 0.22, 0.17 - u * 0.05]); } b.tube(r, 7, (p, i) => (i > 7 ? BLACK : i > 3 ? TAN : WHITE)); return b.done(); });
const paw = (sock, leg) => { const b = kit(); b.tube([[0, 0.05, 0, 0.23, 0.23], [0, -0.25, 0, 0.19, 0.19], [0, -0.5, 0, 0.18, 0.18]], 7, (p, i) => (i ? sock : leg)); b.ball(sock, [0, -0.52, -0.08], [0.22, 0.12, 0.29], 1); return b.done(); };
const longPaw = once(() => paw(WHITE, WHITE));
function truck() {
  const { group, body } = rig(), trunk = part(body, longBody(), 0, 0, -LONG), head = part(body, longHead(), 0, 1.77, -LONG + 0.2), tail = part(body, longTail(), 0, 1.4, 0), feet = many(body, longPaw(), 4);
  head.scale.setScalar(0.6);
  return { group, update(t, { slide = 0 } = {}) {
    const k = 0.955 + sin(t * 3.2) * 0.045; trunk.scale.z = k; trunk.position.y = abs(sin(t * 6.4)) * 0.05; // のびちぢみ
    const end = -LONG + LONG * 2 * k; tail.position.set(0, 1.42 + trunk.position.y, end + 0.24); tail.rotation.z = sin(t * 3.2) * 0.3 - slide * 0.3;
    head.position.x = sin(t * 1.6) * 0.12; head.rotation.set(0, sin(t * 1.6) * 0.18, sin(t * 1.6 + 1) * 0.12);
    for (let i = 0; i < 4; i++) { const a = t * 11 + (i === 0 || i === 3 ? 0 : Math.PI); place(feet, i, (i % 2 ? 1 : -1) * 0.5, 0.62 + max(0, sin(a)) * 0.16, (i < 2 ? -LONG + 0.1 : end - 0.1) + cos(a) * 0.2, cos(a) * 0.45, 0, 0, 1); }
    feet.instanceMatrix.needsUpdate = true;
  } };
}

// ── oncoming：夜中の運動会。はちまきの黒白 ──
const NIGHT = '#2b2740', RED = '#ff2f45';
const dashBody = once(() => { const b = kit();
  b.tube([[0, 0.95, -1.6, 0.2, 0.2], [0, 0.93, -1.45, 0.46, 0.42], [0, 0.9, -1.0, 0.62, 0.52], [0, 0.88, -0.4, 0.55, 0.45], [0, 0.9, 0.2, 0.6, 0.5], [0, 0.95, 0.8, 0.55, 0.5]], 10, (p) => (p[1] < 0.62 ? WHITE : NIGHT));
  // 逆立ってふくらんだしっぽ
  const r = []; for (let i = 0; i <= 8; i++) { const u = i / 8; r.push([0, 1.05 + sin(u * 1.5) * 0.8, -1.35 - u * 0.62 + u * u * 0.25, (i % 2 ? 0.4 : 0.24) * sin(0.45 + u * 2.4)]); } b.tube(r, 7, (p, i) => (i > 5 ? WHITE : i % 2 ? '#4b4470' : NIGHT));
  return b.done(); });
const dashHead = once(() => catHead({ fur: (x, y) => (y < 0.3 && abs(x) < 0.16 + max(0, 0.1 - y) * 0.9 ? WHITE : NIGHT), ear: NIGHT, eyes: 'wide', iris: '#e9ff3d', back: true, extra(b, s) {
  b.ball('#7a1230', [0, -0.58, 0.72], [0.26, 0.24, 0.14], 1); b.ball('#ff6f8b', [0, -0.68, 0.82], [0.17, 0.12, 0.1], 1); // 開いた口
  for (const k of [-1, 1]) b.tri(C('#ffffff'), [k * 0.12, -0.42, 0.9], [k * 0.22, -0.42, 0.88], [k * 0.17, -0.58, 0.9]);
  const band = []; for (let i = 0; i <= 16; i++) { const a = (i / 16) * TAU; band.push([cos(a) * 0.86, 0.5 + sin(a) * 0.03, sin(a) * 0.68]); }
  for (let i = 0; i < 16; i++) b.quad(C(RED), band[i], band[i + 1], [band[i + 1][0] * 0.86, 0.68, band[i + 1][2] * 0.86], [band[i][0] * 0.86, 0.68, band[i][2] * 0.86]);
  s.disc('#ffffff', 0, 0.57, 0.11, 0.09, 0.09, { n: 8 });
  for (const k of [-1, 1]) b.quad(C(RED), [k * 0.1, 0.62, -0.6], [k * 0.14, 0.45, -0.6], [k * 0.75, 0.85, -1.15], [k * 0.6, 1.05, -1.15]); // 結び目のひらひら
} }));
const dashLeg = once(() => { const b = kit(); b.tube([[0, 0, 0, 0.16], [0, -0.36, 0, 0.12]], 6, NIGHT); b.ball(WHITE, [0, -0.45, 0.06], [0.16, 0.13, 0.2], 1); return b.done(); });
const puff = once(() => new THREE.IcosahedronGeometry(1, 0)), puffGeo = once(() => { const b = builder(); b.add(puff(), '#fff3dd', [0, 0, 0]); return b.done(); });
const HIP = [[-0.56, 0.62], [0.56, 0.62], [-0.6, -1.1], [0.6, -1.1]];
function oncoming() {
  const { group, body } = rig(); part(body, dashBody()); const head = part(body, dashHead(), 0, 1.12, 1.15); head.scale.setScalar(0.84);
  const legs = many(body, dashLeg(), 12), dust = many(group, puffGeo(), 7);
  return { group, update(t) {
    const g = t * 15; body.position.y = abs(sin(g * 0.5)) * 0.14; body.rotation.x = sin(g * 0.5) * 0.07;
    head.rotation.set(-sin(g * 0.5) * 0.1, 0, sin(g * 0.25) * 0.08);
    for (let i = 0; i < 12; i++) { const [x, z] = HIP[i >> 2 === 3 ? 3 : i % 4]; place(legs, i, x, 0.56, z, g + (i >> 2) * (TAU / 3) + (i % 2) * 1.05, 0, 0, 1); } // 1つの付け根に3本。風車のように回る
    for (let i = 0; i < 7; i++) { const u = (t * 1.9 + i / 7) % 1; place(dust, i, sin(i * 2.4) * 0.75, 0.15 + u * 0.55, -1.2 - u * 1.4, i, u * 3, 0, 0.06 + sin(u * Math.PI) * 0.26); }
    legs.instanceMatrix.needsUpdate = dust.instanceMatrix.needsUpdate = true;
  } };
}

// ── barrier：おどかすきゅうり ──
const cukeGeo = once(() => {
  const b = kit(), r = [], N = 14, at = (u) => [(u - 0.5) * 2.42, 0.56 + (2 * u - 1) ** 2 * 0.14, 0], rad = (u) => 0.46 * (1 - abs(2 * u - 1) ** 5) ** 0.5 * (0.92 + 0.08 * u) + 0.05;
  for (let i = 0; i <= N; i++) { const u = i / N; r.push([...at(u), rad(u), rad(u) * 1.06]); }
  b.tube(r, 14, (p, i, k) => (k % 7 === 2 ? '#a5e84f' : k % 2 ? '#2fa534' : '#23882f'), V(0, 0, 1));
  for (let i = 0; i < 52; i++) { const u = 0.07 + ((i * 0.7549) % 1) * 0.86, a = i * 0.5698 * TAU, c = at(u), q = rad(u) * 0.97, y = c[1] + sin(a) * q * 1.06, z = cos(a) * q; if (z > 0.1 && abs(c[0]) < 0.62 && y > 0.3) continue; b.ball('#d8f58a', [c[0], y, z], [0.055, 0.055, 0.055], 0); }
  // すました顔
  const s = sticker(b, [3.2, 0.53, 0.49], [0, 0.57, 0]);
  for (const k of [-1, 1]) { s.disc('#ffffff', k * 0.27, 0.13, 0.19, 0.21, 0.03); s.disc('#17121f', k * 0.27 + 0.05, 0.1, 0.1, 0.12, 0.05); s.disc('#ffffff', k * 0.27 + 0.02, 0.17, 0.04, 0.04, 0.07, { n: 6 }); s.line('#0f4a1c', [[k * 0.1, 0.4, 0.05], [k * 0.3, 0.42, 0.07], [k * 0.46, 0.34, 0.04]], 0.04); }
  s.line('#0f4a1c', [[-0.2, -0.14, 0.03], [-0.08, -0.22, 0.06], [0.1, -0.22, 0.06], [0.24, -0.1, 0.03]], 0.04);
  // へた
  b.tube([[-1.18, 0.7, 0, 0.1], [-1.3, 0.86, 0, 0.07]], 6, '#7bbf3a', V(0, 0, 1));
  return b.done();
});
const cukeFlower = once(() => { const b = kit(); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.ball(i % 2 ? '#ffd91f' : '#ffe94d', [cos(a) * 0.22, sin(a) * 0.22, 0], [0.19, 0.13, 0.07], 0, [0, 0, a]); } b.ball('#ff9d1f', [0, 0, 0.05], [0.12, 0.12, 0.1], 0); return b.done(); });
function barrier() {
  const { group, body } = rig(); part(body, cukeGeo()); const flower = part(body, cukeFlower(), 1.06, 1.12, 0.12);
  return { group, update(t) {
    const u = (t * 1.1) % 1, h = u < 0.45 ? sin((u / 0.45) * Math.PI) : 0, sq = u > 0.45 && u < 0.7 ? sin(((u - 0.45) / 0.25) * Math.PI) * 0.12 : 0; // びょん、ぺた
    body.position.y = h * 0.32; body.rotation.z = h * 0.1; body.scale.set(1 + sq * 0.3, 1 - sq + h * 0.05, 1 + sq * 0.5);
    flower.rotation.set(-0.35, 0.1, t * 1.2);
  } };
}

// ── monster：2車線をふさぐ、ごきげんななめのでぶねこ ──
const SMOKE = '#6d86b8', DEEP = '#33406f', FOG = '#e6ecff';
const fatBody = once(() => {
  const b = kit(), r = [], prof = [[2.72, 0.45], [2.55, 0.78], [2.2, 1.0], [1.95, 1.07], [1.55, 1.14], [1.25, 1.15], [0.8, 1.13], [0.5, 1.1], [0.05, 1.05], [-0.25, 1.01], [-0.75, 0.96], [-1.05, 0.92], [-1.6, 0.86], [-1.9, 0.8], [-2.4, 0.64], [-2.65, 0.48], [-2.8, 0.22]];
  for (const [z, k] of prof) { const h = z > 1.6 ? 0.7 : z > 0.9 ? 0.74 : 0.8; r.push([0, h * k + 0.02, z, 2.25 * k, h * k]); }
  b.tube(r, 20, (p, i) => (p[1] < 0.42 ? FOG : i % 2 && abs(p[0]) > 0.25 ? DEEP : SMOKE));
  b.ball(SMOKE, [0, 1.35, 0.4], [1.55, 0.75, 1.2], 2); // 首の肉
  for (const k of [-1, 1]) {
    b.ball(SMOKE, [k * 1.95, 0.72, 1.5], [0.72, 0.72, 1.05], 2); // もも
    b.ball(FOG, [k * 1.55, 0.44, 2.75], [0.56, 0.44, 0.34], 2); // こちらに向いた足のうら
    b.ball(PINK, [k * 1.55, 0.36, 3.04], [0.27, 0.19, 0.1], 1); for (const j of [-1, 0, 1]) b.ball(PINK, [k * 1.55 + j * 0.27, 0.64 - abs(j) * 0.08, 3.01], [0.11, 0.11, 0.09], 0);
    b.ball(FOG, [k * 1.1, 0.24, -2.75], [0.5, 0.24, 0.6], 1);
  }
  return b.done();
});
const fatHead = once(() => catHead({ fur: (x, y) => (y < -0.36 && abs(x) < 0.55 ? FOG : SMOKE), ear: DEEP, white: FOG, eyes: 'angry', iris: '#ffc21a', extra(b, s) {
  s.line(DEEP, [[0, 0.42, 0.12], [0, 0.74, 0.16]], 0.04); for (const k of [-1, 1]) { s.line(DEEP, [[k * 0.22, 0.5, 0.1], [k * 0.28, 0.72, 0.14]], 0.04); b.ball(SMOKE, [k * 0.68, -0.42, 0.22], [0.5, 0.36, 0.44], 1); for (const y of [-0.25, -0.45]) b.tri(C(DEEP), [k * 1.17, y + 0.08, 0.3], [k * 1.17, y - 0.08, 0.3], [k * 0.86, y, 0.6]); }
  mouthLine(b, INK, 0.36, -0.46, 0.95, -0.12); for (const k of [-1, 1]) b.tri(C('#ffffff'), [k * 0.16, -0.5, 0.95], [k * 0.3, -0.54, 0.93], [k * 0.24, -0.7, 0.97]);
  const n = 16; for (let i = 0; i < n; i++) { const p = (j, y, r) => [cos((j / n) * TAU) * r, y, sin((j / n) * TAU) * r * 0.82]; b.quad(C('#ff2f78'), p(i, -0.86, 0.98), p(i + 1, -0.86, 0.98), p(i + 1, -0.68, 1.0), p(i, -0.68, 1.0)); }
  b.ball('#ffd52e', [0, -0.92, 0.84], [0.17, 0.17, 0.13], 1);
} }));
const fatTail = once(() => { const b = kit(), r = []; for (let i = 0; i <= 12; i++) { const u = i / 12; r.push([sin(u * 1.75) * 1.85, 0.1 + sin(u * Math.PI) * 0.12 + u ** 4 * 0.35, 0.1 + sin(u * 1.9) * 0.72, 0.4 - 0.04 * u - (i === 12 ? 0.2 : 0)]); } b.tube(r, 9, (p, i) => (i > 9 ? '#ffffff' : i % 2 ? DEEP : '#8fa6d6'), V(0, 0, 1)); return b.done(); });
const bang = once(() => { const b = builder(); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU, d = 0.17; b.tri(C(i % 2 ? '#ffffff' : '#ffe14d'), [cos(a - d) * 0.55, 0, sin(a - d) * 0.3], [cos(a + d) * 0.55, 0, sin(a + d) * 0.3], [cos(a) * 1.15, 0.5, sin(a) * 0.5]); } return b.done(); });
function monster() {
  const { group, body } = rig(), trunk = part(body, fatBody()), head = part(body, fatHead(), 0, 2.12, 0.95), tail = part(body, fatTail(), 0.6, 0.6, 2.3), star = part(group, bang(), 1.75, 0.1, 3.25);
  head.scale.set(1.5, 1.2, 1.25);
  return { group, update(t, { slide = 0 } = {}) {
    const u = (t * 1.5) % 1, up = u < 0.6 ? sin((u / 0.6) * Math.PI * 0.5) : u < 0.72 ? 1 - ((u - 0.6) / 0.12) ** 2 : 0, hit = max(0, u - 0.72) / 0.28, jelly = u > 0.72 ? sin(hit * 14) * (1 - hit) * 0.035 : 0; // ゆっくり上げて、ばん
    tail.rotation.set(-up * 0.12, 0, up * 0.72 - 0.1); star.scale.setScalar(u > 0.72 ? 0.5 + hit * 0.6 : 0.001);
    trunk.scale.set(1 + jelly + sin(t * 2) * 0.008, 1 - jelly + sin(t * 2) * 0.012, 1); head.position.y = 2.12 - jelly * 2;
    head.rotation.set(-0.1, sin(t * 0.9) * 0.14 + slide * 0.2, sin(t * 0.9 + 0.5) * 0.06 - slide * 0.1);
  } };
}

export const props = { slow, truck, oncoming, barrier, monster };
