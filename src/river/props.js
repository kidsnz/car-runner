import * as THREE from 'three';
import { SIDES, ball, box, clamp, cyl, ease, eye, hash, hot, model, rings, tone } from '../tube/lab.js';

// 川くだりの、水の上の障害物。白鳥＝白、いかだ＝丸太の茶に果物、カヌー＝赤、カメ＝黄緑に花、岩＝紫に赤いカニ、ワニ＝緑に黄色い目
// 原点は水面・まん中。どれも白い波の輪が付く（sea-props.js も道具を使う）

export const TAU = Math.PI * 2, C = (c) => new THREE.Color(c), wave = Math.sin;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** でこぼこの岩。shade(面の向き, 番号) → 色 */
export function rock(b, shade, at, size, { seed = 1, rot = [0, 0, 0], detail = 1, rough = 0.2 } = {}) {
  const p = new THREE.IcosahedronGeometry(1, detail).attributes.position, m = new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(...size)), q = [];
  for (let i = 0; i < p.count; i++) { const v = V().fromBufferAttribute(p, i), k = Math.round(v.x * 53) + Math.round(v.y * 97) * 3 + Math.round(v.z * 71) * 7; q.push(v.multiplyScalar(1 - rough * hash(k + seed)).applyMatrix4(m)); }
  for (let i = 0; i < q.length; i += 3) { const n = V().crossVectors(V().subVectors(q[i + 1], q[i]), V().subVectors(q[i + 2], q[i])).normalize(); b.tri(C(shade(n, i / 3)), q[i].toArray(), q[i + 1].toArray(), q[i + 2].toArray()); }
}
/** とげ。at から向き d へ、根もと c1 → 先 c2 */
export function spine(b, c1, c2, at, d, r, h, n = 4, mid = 0.55) {
  const a = V(...at), z = V(...d).normalize(), u = V().crossVectors(z, Math.abs(z.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)).normalize(), w = V().crossVectors(z, u), p = (k, q, s) => { const t = (k / n) * TAU; return a.clone().addScaledVector(z, h * q).addScaledVector(u, Math.cos(t) * r * s).addScaledVector(w, Math.sin(t) * r * s).toArray(); }, top = a.clone().addScaledVector(z, h).toArray();
  for (let k = 0; k < n; k++) { b.quad(C(k % 2 ? c1 : tone(c1, 0.14)), p(k, 0, 1), p(k + 1, 0, 1), p(k + 1, mid, 1 - mid * 0.8), p(k, mid, 1 - mid * 0.8)); b.tri(C(c2), p(k, mid, 1 - mid * 0.8), p(k + 1, mid, 1 - mid * 0.8), top); }
}
const ARC = [[-1, 0], [-0.97, 0.55], [-0.58, 0.95], [0, 1.06], [0.58, 0.95], [0.97, 0.55], [1, 0]];
/** かまぼこ形をつなぐ。list = [[z, 半幅, 高さ, 底の y], …]、flat = 平らな面の色、up = -1 で下向き */
function loft(b, list, col, flat, up = 1) {
  const P = (i, k) => { const [z, w, h, y = 0] = list[i]; return [ARC[k][0] * w, y + ARC[k][1] * h * up, z]; }, n = list.length - 1, c = (i, k) => C(typeof col === 'function' ? col(i, k) : col);
  for (let i = 0; i < n; i++) { for (let k = 0; k < 6; k++) b.quad(c(i, k), P(i, k), P(i, k + 1), P(i + 1, k + 1), P(i + 1, k)); b.quad(C(flat), P(i, 0), P(i, 6), P(i + 1, 6), P(i + 1, 0)); }
  for (const i of [0, n]) for (let k = 1; k < 6; k++) b.tri(c(Math.min(i, n - 1), k), P(i, 0), P(i, k), P(i, k + 1));
}
const WHITE = '#ffffff', AQUA = '#a9f5ea';
/** 船体のふちの細い泡（半幅 w・半分の長さ l）。面は張らず、水をそのまま見せる。e = 1 で楕円、小さいほど四角 */
const SEA = 0.06, rim = (k, n, w, l, z, e, out, y) => { const a = ((k % n) / n) * TAU, c = Math.cos(a), s = Math.sin(a); return [Math.sign(c) * Math.abs(c) ** e * (w + out), y, z + Math.sign(s) * Math.abs(s) ** e * (l + out)]; };
function foam(b, w, l, { n = 20, z = 0, high = 0.12, seed = 0, e = 1 } = {}) {
  const h = (k) => high * (0.4 + 0.9 * hash((k % n) * 3 + seed)), far = (k) => 0.2 + 0.16 * hash((k % n) * 7 + seed), p = (k, out, y) => rim(k, n, w, l, z, e, out, y);
  for (let k = 0; k < n; k++) { b.quad(C(WHITE), p(k, 0, 0.01), p(k + 1, 0, 0.01), p(k + 1, 0.1, h(k + 1)), p(k, 0.1, h(k))); b.quad(C(k % 2 ? AQUA : '#e2fff9'), p(k, 0.1, h(k)), p(k + 1, 0.1, h(k + 1)), p(k + 1, far(k + 1), 0), p(k, far(k), 0)); }
}
/** 広がっていく、とぎれた細い輪 */
function dashes(b, w, l, { n = 20, z = 0, e = 1 } = {}) { for (let k = 0; k < n; k++) if (k % 4 < 2) b.quad(C(WHITE), rim(k, n, w, l, z, e, 0, 0), rim(k + 1, n, w, l, z, e, 0, 0), rim(k + 1, n, w, l, z, e, 0.06, 0), rim(k, n, w, l, z, e, 0.06, 0)); }
/** うしろへ流れる、細い V 字の筋。z0 から dir の向きへ len */
function wake(b, w, z0, len, dir, spread = 0.4) { for (const s of SIDES) for (let i = 0; i < 3; i++) { const p = (k, o) => { const q = k / 3; return [s * (w + spread * q + o * (1 - q)), 0.01 + (o ? 0 : 0.07 * (1 - q)), z0 + dir * len * q]; }; b.quad(C(i % 2 ? '#d4fff6' : WHITE), p(i, 0), p(i + 1, 0), p(i + 1, 0.15), p(i, 0.15)); } }
const RING = 2;
function water(r, w, l, o = {}) { r.part('sea', null, [0, SEA, 0], (b) => { foam(b, w, l, o); o.wake?.(b); }); for (let i = 0; i < RING; i++) r.part('ring' + i, null, [0, SEA, 0], (b) => dashes(b, w + 0.25, l + 0.25, o)); }
function ripple(o, t, k = 1) { // 輪は広がりきると、水の下へ沈んで消える
  const q = 1 + 0.03 * k * wave(t * 5.2); o.sea.scale.set(q, 1 + 0.35 * wave(t * 6.4), q);
  for (let i = 0; i < RING; i++) { const p = (t * 0.55 + i / RING) % 1, s = 0.94 + 0.3 * p * k; o['ring' + i].scale.set(s, 1, s); o['ring' + i].position.y = p > 0.86 ? -0.3 : SEA; }
}
const drop = (r, name, c = '#dffcff', q = 0.1) => r.part(name, null, [0, -1, 0], (b) => b.add(new THREE.OctahedronGeometry(1, 0), c, [0, 0, 0], [0, 0, 0], [q, q * 1.5, q]));

// ---- 白鳥の足こぎボート ----
const slow = model((r) => {
  const W = '#ffffff', S = '#dfe6fb', O = '#ff8a1a', K = '#241a33';
  water(r, 0.86, 1.95, { wake: (b) => wake(b, 0.62, 1.75, 1.5, 1) });
  r.part('body', null, [0, 0, 0], (b) => {
    rings(b, [[[0, 0.62, -2.05], 0.02, 0.02], [[0, 0.5, -1.85], 0.4, 0.34], [[0, 0.42, -1.1], 0.8, 0.48], [[0, 0.42, 0.2], 0.9, 0.5], [[0, 0.46, 1.2], 0.76, 0.46], [[0, 0.6, 1.75], 0.44, 0.32], [[0, 0.84, 2.1], 0.02, 0.02]], 12, (i, k) => (k > 6 && k < 11 ? '#ff6f9f' : k === 6 || k === 11 ? '#ffc4d6' : (i + k) % 2 ? W : '#f2f5ff'), 'z');
    for (let i = 0; i < 5; i++) b.add(new THREE.ConeGeometry(0.2, 0.75, 4), i % 2 ? S : W, [(i - 2) * 0.2, 0.98 - Math.abs(i - 2) * 0.07, 1.78], [0.62, 0, -(i - 2) * 0.3], [1, 1, 0.5]); // ぴんと上がった尾
    box(b, '#ff4f8b', 0, 0.94, 0.25, 0.95, 0.14, 0.8); // 座席と、ハートの背もたれ
    for (const s of SIDES) { ball(b, '#ff4f8b', s * 0.16, 1.2, 0.68, 0.21, 0.2, 0.09, 1); ball(b, '#ffd23a', s * 0.36, 1.02, 0.2, 0.17, 0.2, 0.2, 1); ball(b, '#ffd23a', s * 0.36, 1.3, 0.16, 0.16, 0.16, 0.16, 1); } b.add(new THREE.ConeGeometry(0.34, 0.4, 4), '#ff4f8b', [0, 0.99, 0.68], [Math.PI, 0, 0], [1, 1, 0.22]);
  });
  for (const s of SIDES) r.part(s < 0 ? 'wl' : 'wr', 'body', [s * 0.72, 0.72, -0.55], (b) => { // つばさ
    for (let i = 0; i < 4; i++) ball(b, [W, '#eef2ff', '#cfdaf8', '#b4c4f0'][i], s * (0.17 - i * 0.015), 0.26 + i * 0.03, 0.35 + i * 0.36, 0.14, 0.36 - i * 0.035, 0.62 - i * 0.05, 1, [-0.28, s * 0.1, 0]);
  });
  r.part('wheel', null, [0, 0.32, 1.72], (b) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; box(b, i % 2 ? O : '#ffc23a', 0, Math.sin(a) * 0.26, Math.cos(a) * 0.26, 0.8, 0.07, 0.34, [-a, 0, 0]); } });
  r.part('n1', 'body', [0, 0.72, -1.5]); r.part('n2', 'n1', [0, 0.4, -0.2]);
  r.part('head', 'n2', [0, 0.34, 0.12], (b) => {
    ball(b, W, 0, 0.06, -0.05, 0.25, 0.23, 0.31, 1); ball(b, K, 0, 0.04, -0.31, 0.14, 0.12, 0.1, 1); b.add(new THREE.ConeGeometry(0.15, 0.44, 5), O, [0, -0.02, -0.52], [-Math.PI / 2 - 0.15, 0, 0], [1, 1, 0.7]);
    for (const s of SIDES) { ball(b, K, s * 0.205, 0.1, -0.14, 0.06, 0.075, 0.07, 1); ball(b, W, s * 0.25, 0.13, -0.16, 0.02, 0.025, 0.025, 0); }
    for (let i = 0; i < 3; i++) b.add(new THREE.ConeGeometry(0.07, 0.24, 4), i === 1 ? '#ffe14a' : '#ffc23a', [(i - 1) * 0.11, 0.3, 0], [0, 0, -(i - 1) * 0.35]); // 王冠
  });
  r.tube([['body', [0, 0.45, -1.35], 0.42, 0.4], ['n1', [0, 0, 0], 0.32, 0.31], ['n1', [0, 0.22, -0.15], 0.25, 0.25], ['n2', [0, 0, 0], 0.21, 0.21], ['n2', [0, 0.2, 0.02], 0.19, 0.19], ['head', [0, 0, 0], 0.2, 0.2]], 8, (i, k) => (k % 2 ? W : '#eef2ff'));
  for (let i = 0; i < 5; i++) drop(r, 'd' + i);
}, (o, t, { slide = 0 }) => {
  ripple(o, t); o.head.scale.setScalar(1.2); const b = o.body; b.position.y = 0.05 * wave(t * 3.3); b.rotation.set(0.035 * wave(t * 3.3 + 1), 0.04 * wave(t * 1.9), 0.06 * wave(t * 2.6) - slide * 0.12);
  const turn = wave(t * 1.5); o.n1.rotation.set(0.1 + 0.12 * wave(t * 3), 0, 0.14 * wave(t * 1.5 - 0.5)); o.n2.rotation.set(-0.12 - 0.1 * wave(t * 3 + 0.4), turn * 0.5, 0.1 * turn); o.head.rotation.set(0.1 * wave(t * 3), turn * 0.95, 0.1 * wave(t * 3.4));
  o.wl.rotation.z = -0.12 - 0.12 * Math.abs(wave(t * 4)); o.wr.rotation.z = -o.wl.rotation.z; o.wheel.rotation.x = -t * 9;
  for (let i = 0; i < 5; i++) { const p = (t * 1.9 + i / 5) % 1, d = o['d' + i]; d.position.set((hash(i) - 0.5) * 1.1, 0.3 + 1.5 * p - 1.7 * p * p, 1.9 + 0.9 * p); d.scale.setScalar(1.2 - 0.7 * p); }
});

// ---- 果物を積んだ、大きないかだ。船長はかわうそ ----
const LOG = ['#a8683a', '#bf7d48', '#96582f', '#c98a52'];
const FRUIT = {
  pine: (b, x, y, z, s, r = [0, 0, 0]) => { ball(b, (f) => (f % 3 ? '#ffb01f' : '#e58a12'), x, y, z, 0.25 * s, 0.34 * s, 0.25 * s, 1, r); for (let i = 0; i < 5; i++) { const a = i * 1.26; b.add(new THREE.ConeGeometry(0.07 * s, 0.4 * s, 3), i % 2 ? '#2fa84a' : '#55cf52', [x + Math.cos(a) * 0.09 * s, y + 0.46 * s, z + Math.sin(a) * 0.09 * s], [Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5]); } },
  banana: (b, x, y, z, s, turn = 0) => { for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) { const a = -0.75 + i * 0.75, q = turn + (j - 1.5) * 0.16; box(b, i === 2 ? '#ffe96a' : '#ffd91f', x + (j - 1.5) * 0.13 * s, y - Math.cos(a) * 0.3 * s + 0.3 * s, z + Math.sin(a) * 0.36 * s, 0.13 * s, 0.13 * s, 0.3 * s, [-a * 0.9, q, 0]); } },
  round: (b, c, x, y, z, s) => { b.add(new THREE.DodecahedronGeometry(1, 0), (f) => (f % 9 < 6 ? c : tone(c, 0.2)), [x, y, z], [x * 9, z * 7, 0], [s, s * 0.94, s]); },
};
const truck = model((r) => {
  water(r, 1.2, 4.15, { n: 28, e: 0.4, wake: (b) => wake(b, 1.05, 4.3, 1.6, 1, 0.3) });
  r.part('body', null, [0, 0, 0], (b) => {
    for (let i = 0; i < 6; i++) { const x = -1.0 + i * 0.4, l = 4.0 + 0.25 * hash(i + 2), q = 0.235; cyl(b, LOG[i % 4], x, 0.28, 0, q, q, l * 2, 7, [Math.PI / 2, i, 0]); for (const s of SIDES) { b.add(new THREE.CircleGeometry(q * 0.97, 7), '#ffdca0', [x, 0.28, s * (l + 0.012)], [0, s < 0 ? Math.PI : 0, i]); b.add(new THREE.RingGeometry(q * 0.35, q * 0.55, 7), '#c98a52', [x, 0.28, s * (l + 0.022)], [0, s < 0 ? Math.PI : 0, i]); } }
    for (const z of [-3.3, -1.1, 1.1, 3.5]) { box(b, '#ffe9b0', 0, 0.5, z, 2.5, 0.1, 0.17); box(b, '#e8c67a', 0, 0.5, z + 0.19, 2.5, 0.09, 0.13); }
    const crate = (x, y, z, w, h, d, ry = 0, post = false) => { box(b, '#d99a54', x, y + h / 2, z, w, h, d, [0, ry, 0]); for (const q of [0.08, h - 0.08]) box(b, '#a5652f', x, y + q, z, w + 0.06, 0.13, d + 0.06, [0, ry, 0]); if (post) for (const s of SIDES) for (const e of SIDES) { const c = Math.cos(ry), n = Math.sin(ry), X = s * w / 2, Z = e * d / 2; box(b, '#a5652f', x + X * c + Z * n, y + h / 2, z - X * n + Z * c, 0.12, h, 0.12, [0, ry, 0]); } };
    crate(-0.52, 0.52, -2.5, 1.05, 0.95, 1.1, 0.08); crate(0.55, 0.52, -2.6, 0.95, 0.8, 1, -0.1); crate(0.1, 1.42, -2.5, 0.85, 0.7, 0.8, 0.35, true);
    for (const [x, z, c] of [[-0.72, -1.15, '#3fa7e8'], [0.72, -1.25, '#ff6a4a']]) { rings(b, [[[x, 0.52, z], 0.3], [[x, 0.72, z], 0.38], [[x, 0.84, z], 0.41], [[x, 1.2, z], 0.41], [[x, 1.32, z], 0.38], [[x, 1.52, z], 0.3], [[x, 1.5, z], 0.01]], 9, (i, k) => (i === 5 ? '#ffe0a0' : i === 1 || i === 3 ? '#ffe14a' : k % 2 ? c : tone(c, 0.18))); }
    // 果物の山（うしろから見える所に）
    crate(0.22, 0.52, 0.95, 1.75, 0.62, 2.0, 0, true);
    [['#ff3f8f', -0.35, 1.3, 1.6, 0.3], ['#ff8a1a', 0.2, 1.28, 1.72, 0.27], ['#3fbf4a', 0.72, 1.32, 1.35, 0.36], ['#ff8a1a', -0.4, 1.32, 1.0, 0.28], ['#ff4f3f', 0.1, 1.62, 1.3, 0.27], ['#ffb52a', 0.75, 1.3, 0.65, 0.28], ['#ff3f8f', 0.45, 1.66, 0.85, 0.28], ['#3fbf4a', -0.3, 1.5, 0.45, 0.36], ['#ff8a1a', 0.4, 1.3, 0.25, 0.3]].forEach(([c, ...a]) => FRUIT.round(b, c, ...a));
    FRUIT.pine(b, 0.62, 1.75, 1.35, 0.95, [0, 0, 0]); FRUIT.pine(b, 0.05, 1.95, 0.75, 0.95); FRUIT.banana(b, -0.05, 1.28, 1.98, 1.1, 0.2);
  });
  r.part('otter', 'body', [-0.68, 0.52, 2.95], (b) => {
    const F = '#8b5630', L = '#f6dcae';
    rings(b, [[[0, 0, 0], 0.3, 0.28], [[0, 0.22, 0], 0.37, 0.33], [[0, 0.6, 0], 0.31, 0.27], [[0, 0.95, 0], 0.22, 0.2]], 8, (i, k) => (k === 1 || k === 2 ? L : k % 2 ? F : '#7c4a28'));
    for (const s of SIDES) ball(b, '#6b3f22', s * 0.2, 0.05, 0.28, 0.15, 0.09, 0.22, 0);
    rings(b, [[[0, 0.14, -0.25], 0.14], [[-0.2, 0.1, -0.55], 0.12], [[-0.34, 0.14, -0.8], 0.07], [[-0.4, 0.2, -0.95], 0.01]], 5, '#7c4a28', 'z');
    b.add(new THREE.ConeGeometry(0.28, 0.24, 5), '#ff3b47', [0, 0.84, 0.08], [Math.PI, 0, 0]);
  });
  r.part('oh', 'otter', [0, 1.06, 0.02], (b) => {
    const F = '#8b5630'; ball(b, F, 0, 0.12, 0, 0.34, 0.28, 0.3, 1); ball(b, '#f6dcae', 0, 0.03, 0.2, 0.25, 0.15, 0.16, 1); ball(b, '#2a1a22', 0, 0.12, 0.35, 0.08, 0.055, 0.05, 0);
    for (const s of SIDES) { ball(b, '#241a2e', s * 0.16, 0.2, 0.27, 0.06, 0.07, 0.045, 0); ball(b, WHITE, s * 0.14, 0.23, 0.3, 0.02, 0.02, 0.015, 0); ball(b, '#7c4a28', s * 0.31, 0.26, -0.03, 0.08, 0.08, 0.05, 0); }
    cyl(b, WHITE, 0, 0.46, -0.02, 0.33, 0.25, 0.15, 9); cyl(b, '#22408c', 0, 0.36, 0, 0.26, 0.27, 0.09, 9); box(b, '#16264f', 0, 0.335, 0.27, 0.34, 0.035, 0.16, [0.3, 0, 0]); ball(b, '#ffd23a', 0, 0.45, 0.28, 0.06, 0.06, 0.03, 0);
  });
  r.part('arm', 'otter', [-0.26, 0.82, 0.04], (b) => { cyl(b, '#7c4a28', 0, 0.24, 0, 0.07, 0.1, 0.5, 5); ball(b, '#6b3f22', 0, 0.5, 0.02, 0.11, 0.11, 0.09, 0); });
  r.part('oar', 'body', [-0.1, 1.15, 3.1], (b) => { cyl(b, '#ffe0a0', 0, -0.25, 0.5, 0.045, 0.045, 2.3, 5, [-1.1, 0, 0]); box(b, '#ff5a3c', 0, -0.82, 1.62, 0.34, 0.09, 0.75, [0.47, 0, 0]); cyl(b, '#7c4a28', -0.2, 0, 0, 0.07, 0.08, 0.5, 5, [0, 0, 1.3]); });
  r.part('flag', 'body', [0.95, 1.3, 3.4], (b) => { cyl(b, '#ffe0a0', 0, -0.3, 0, 0.035, 0.045, 2.0, 5); b.tri(C('#ff3f8f'), [0, 0.68, 0], [0, 0.18, 0], [0.5, 0.43, 0.12]); b.tri(C('#ffe14a'), [0, 0.52, 0.01], [0, 0.34, 0.01], [0.2, 0.43, 0.07]); });
}, (o, t, { slide = 0 }) => {
  ripple(o, t, 0.4); o.body.position.y = 0.05 * wave(t * 2.4); o.body.rotation.set(0.014 * wave(t * 2.4 + 1), 0.012 * wave(t * 1.3), 0.035 * wave(t * 1.9) - slide * 0.08);
  o.otter.rotation.set(0, 0.15 * wave(t * 1.6), 0.09 * wave(t * 3.2)); o.oh.rotation.set(0.06 * wave(t * 6.4), 0.35 * wave(t * 1.4), 0.1 * wave(t * 3.2 + 1)); o.arm.rotation.z = 0.55 + 0.45 * wave(t * 8);
  o.oar.rotation.y = 0.32 * wave(t * 3.2); o.flag.rotation.y = 0.35 * wave(t * 5); o.flag.rotation.z = 0.06 * wave(t * 3);
});

// ---- アライグマ2匹が必死に漕ぐカヌー（こちら +Z 向き） ----
const CREW = [['a', 0.62, 0], ['c', -0.78, Math.PI]];
const oncoming = model((r) => {
  const R = '#ff3b2f', Y = '#ffd83a';
  water(r, 0.58, 1.95, { wake: (b) => { wake(b, 0.3, -1.85, 1.5, -1); for (const s of SIDES) for (let i = 0; i < 3; i++) b.tri(C(i % 2 ? AQUA : WHITE), [s * 0.1, 0.02, 2.3 - i * 0.28], [s * (0.5 + i * 0.16), 0.02, 1.95 - i * 0.3], [s * (0.5 + i * 0.1), 0.5 - i * 0.1, 2.15 - i * 0.3]); } });
  r.part('boat', null, [0, 0, 0], (b) => {
    const L = [[-2.1, 0.03, 0.86], [-1.8, 0.24, 0.68], [-1.1, 0.5, 0.54], [0, 0.6, 0.5], [1.1, 0.5, 0.54], [1.8, 0.24, 0.7], [2.1, 0.03, 0.92]], p = (i, s, q) => { const [z, w, h] = L[i]; return q === 0 ? [0, 0, z * 0.9] : q === 1 ? [s * w * 0.9, h * 0.45, z * 0.97] : q === 2 ? [s * w, h * 0.74, z] : q === 3 ? [s * w, h, z] : [s * w * 0.8, h, z * 0.97]; };
    for (let i = 0; i < 6; i++) { for (const s of SIDES) [[0, 1, '#c8201c'], [1, 2, R], [2, 3, Y], [3, 4, '#fff3cf']].forEach(([u, v, c]) => b.quad(C(u === 1 && i % 2 ? '#ff5340' : c), p(i, s, u), p(i + 1, s, u), p(i + 1, s, v), p(i, s, v))); const e = (j, s) => [s * L[j][1] * 0.8, 0.3, L[j][0] * 0.95]; b.quad(C('#8c3a1c'), e(i, -1), e(i, 1), e(i + 1, 1), e(i + 1, -1)); }
    for (const s of SIDES) { ball(b, WHITE, s * 0.24, 0.62, 1.72, 0.1, 0.15, 0.13, 1); ball(b, '#1c1030', s * 0.29, 0.62, 1.79, 0.055, 0.085, 0.07, 0); } // 舟の目
  });
  for (const [n, z] of CREW) {
    r.part(n, 'boat', [0, 0.4, z], (b) => {
      const G = '#8f97b3', D = '#6d7594';
      rings(b, [[[0, -0.05, 0], 0.34, 0.3], [[0, 0.2, 0], 0.34, 0.3], [[0, 0.5, 0], 0.22, 0.2]], 8, (i, k) => (k === 1 || k === 2 ? '#eef0fa' : k % 2 ? G : D)); box(b, n === 'a' ? '#ff9a1f' : '#35c6ff', 0, 0.24, 0.02, 0.6, 0.34, 0.5); box(b, '#ffffff', 0, 0.25, 0.28, 0.12, 0.3, 0.03); // 救命胴衣
      rings(b, [[[0.1, 0.1, -0.25], 0.1], [[0.2, 0.3, -0.42], 0.16], [[0.27, 0.48, -0.48], 0.17], [[0.33, 0.66, -0.5], 0.14], [[0.37, 0.84, -0.5], 0.02]], 6, (i) => (i % 2 ? '#2a2440' : '#aab2cc'));
    });
    r.part(n + 'h', n, [0, 0.66, 0.06], (b) => {
      ball(b, (f) => (f % 5 ? '#9aa2bd' : '#8890ac'), 0, 0.08, 0, 0.35, 0.29, 0.29, 1); ball(b, '#f4f5ff', 0, -0.02, 0.19, 0.21, 0.15, 0.17, 1); ball(b, '#1c1428', 0, 0.05, 0.36, 0.065, 0.05, 0.05, 0);
      ball(b, '#7a1830', 0, -0.1, 0.31, 0.1, 0.07, 0.07, 0); // 開いた口
      for (const s of SIDES) { ball(b, '#2a2440', s * 0.18, 0.12, 0.2, 0.17, 0.1, 0.11, 1, [0, 0, -s * 0.35]); box(b, '#ffffff', s * 0.17, 0.25, 0.22, 0.25, 0.06, 0.1, [0, 0, -s * 0.3]); ball(b, WHITE, s * 0.15, 0.13, 0.3, 0.07, 0.07, 0.04, 1); ball(b, '#120a1c', s * 0.14, 0.13, 0.34, 0.032, 0.035, 0.02, 0); b.add(new THREE.ConeGeometry(0.12, 0.22, 4), '#6d7594', [s * 0.24, 0.37, 0], [0, 0, -s * 0.35]); }
    });
    r.part(n + 'p', n, [0, 0.38, 0.32], (b) => { // 両手とパドル
      cyl(b, '#ffe0a0', 0, 0, 0, 0.035, 0.035, 1.75, 5, [0, 0, Math.PI / 2]); for (const s of SIDES) { box(b, n === 'a' ? '#ffd83a' : '#ff6fae', s * 0.9, 0, 0, 0.42, 0.28, 0.05); cyl(b, '#6d7594', s * 0.27, 0.0, -0.16, 0.075, 0.09, 0.36, 5, [1.3, 0, s * 0.2]); ball(b, '#2a2440', s * 0.3, 0, 0, 0.085, 0.085, 0.085, 0); }
    });
  }
  for (let i = 0; i < 8; i++) drop(r, 'd' + i, i % 2 ? WHITE : '#bff6ff', 0.09);
}, (o, t, { slide = 0 }) => {
  ripple(o, t); const w = t * 11; o.boat.position.y = 0.04 * Math.abs(wave(w)) + 0.02; o.boat.rotation.set(-0.05 + 0.03 * wave(w), 0.05 * wave(w / 2), 0.07 * wave(w / 2 + 0.4) - slide * 0.1);
  for (const [n, , lag] of CREW) { const a = w / 1.6 + lag; o[n].rotation.set(0.16 + 0.14 * Math.abs(wave(a)), 0.2 * wave(a), 0.1 * wave(a)); o[n + 'h'].rotation.set(-0.16 + 0.08 * wave(w), -0.15 * wave(a), 0.12 * wave(a + 0.6)); o[n + 'p'].rotation.set(0.5 * Math.cos(a), 0.5 * Math.cos(a), 0.62 * wave(a)); }
  for (let i = 0; i < 8; i++) { const p = (t * 2.2 + i / 8) % 1, s = i % 2 ? 1 : -1, d = o['d' + i]; d.position.set(s * (0.72 + 0.25 * p), 0.1 + 2.1 * p - 2.3 * p * p, (i % 4 < 2 ? 0.95 : -0.45) - 0.5 * p); d.scale.setScalar(1.3 - p * 0.9); }
});

// ---- 苔と花の大きなカメ ／ 赤いカニの乗ったとがった岩（出るたびに交代） ----
const turtle = model((r) => {
  const SK = '#ffd75a', SH = ['#2f9e57', '#3fb865', '#278a50'];
  water(r, 1.0, 0.88, { n: 18 });
  r.part('body', null, [0, 0, 0], (b) => {
    const L = [[1.0, 0.1], [1.04, 0.24], [0.96, 0.5], [0.74, 0.82], [0.42, 1.03], [0.01, 1.1]], N = 12;
    rings(b, L.map(([q, y]) => [[0, y, -0.05], q, q * 0.86]), N, (i, k) => (i === 0 ? '#ffe9a8' : i === 1 ? (k % 2 ? '#ffcf4a' : '#f2b62e') : (k >> 1) % 2 === i % 2 ? SH[i % 3] : tone(SH[(i + 1) % 3], 0.22)));
    for (const [x, y, z, s] of [[-0.45, 0.92, -0.1, 0.34], [0.2, 1.05, -0.15, 0.4], [0.55, 0.78, 0.2, 0.26]]) ball(b, (f) => (f % 3 ? '#8fe04a' : '#b4f268'), x, y, z, s, s * 0.36, s * 0.8, 1); // 苔
    for (const [x, y, z, c, s] of [[-0.48, 1.1, 0.12, '#ff5fa8', 1.1], [0.14, 1.24, 0.05, '#ffffff', 1.3], [0.58, 0.93, 0.34, '#ff8a3a', 1], [-0.12, 1.02, 0.42, '#ff5fa8', 0.85], [0.44, 1.14, -0.3, '#c98aff', 1]]) { for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; ball(b, c, x + Math.cos(a) * 0.1 * s, y + Math.sin(a) * 0.1 * s, z, 0.075 * s, 0.075 * s, 0.04 * s, 0); } ball(b, '#ffe14a', x, y, z + 0.03, 0.06 * s, 0.06 * s, 0.05 * s, 0); }
  });
  r.part('head', null, [0, 0.42, 0.86], (b) => { ball(b, SK, 0, 0, 0.12, 0.36, 0.3, 0.33, 1); ball(b, '#ffe68a', 0, -0.1, 0.27, 0.27, 0.15, 0.22, 1); box(b, '#a5641c', 0, -0.07, 0.475, 0.26, 0.03, 0.03); for (const s of SIDES) { eye(b, s * 0.19, 0.15, 0.3, 0.13, { dx: -s * 0.1, pupil: 0.5 }); ball(b, '#e8b53a', s * 0.19, 0.24, 0.27, 0.15, 0.06, 0.11, 1); ball(b, '#ff9a6a', s * 0.26, -0.03, 0.33, 0.06, 0.04, 0.04, 0); } });
  for (const s of SIDES) { r.part(s < 0 ? 'fl' : 'fr', null, [s * 0.82, 0.16, 0.48], (b) => ball(b, (f) => (f % 4 ? SK : '#f2b62e'), s * 0.22, 0, 0.1, 0.42, 0.1, 0.22, 1, [0, -s * 0.5, 0])); }
}, (o, t) => {
  ripple(o, t); o.body.position.y = 0.05 * wave(t * 2.3); o.body.rotation.set(0.04 * wave(t * 2.3 + 1), 0, 0.06 * wave(t * 1.7)); o.head.position.y = 0.44 + 0.07 * wave(t * 2.3 - 0.6); o.head.rotation.set(0.1 * wave(t * 2.3), 0.35 * wave(t * 1.2), 0.1 * wave(t * 1.7));
  o.fl.rotation.set(0, 0.3 * wave(t * 3), -0.3 * wave(t * 3 + 1)); o.fr.rotation.set(0, -0.3 * wave(t * 3), 0.3 * wave(t * 3 + 1));
});
const crag = model((r) => {
  const sh = (a, z) => (n, i) => (n.y > 0.55 ? '#f0e4ff' : n.y > 0.1 ? (i % 2 ? z : tone(z, 0.14)) : a);
  water(r, 1.0, 0.62, { n: 18, high: 0.24 });
  r.part('rock', null, [0, 0, 0], (b) => {
    rock(b, sh('#5b4690', '#8a6fd0'), [0, 0.12, 0], [1.0, 0.5, 0.66], { seed: 4 });
    for (const [x, z, q, h, tx, tz, n] of [[0.08, -0.05, 0.5, 1.5, 0.1, 0, 5], [-0.58, 0.06, 0.36, 1.08, -0.32, 0.06, 5], [0.62, 0.1, 0.36, 0.95, 0.35, 0.1, 5], [-0.2, 0.4, 0.27, 0.66, -0.1, 0.4, 4], [0.32, 0.42, 0.24, 0.55, 0.2, 0.45, 4]]) spine(b, h > 1.2 ? '#6c54a8' : '#7c62bc', '#f0e4ff', [x, 0, z], [tx, 1, tz], q, h, n, 0.62);
    for (const [x, y, z] of [[-0.45, 0.3, 0.55], [0.5, 0.32, 0.56], [0.05, 0.22, 0.66]]) ball(b, '#5fd36a', x, y, z, 0.22, 0.1, 0.12, 0);
  });
  r.part('crab', null, [0.02, 0.62, 0.52], (b) => { ball(b, (f) => (f % 4 ? '#ff3b2f' : '#ff6a4a'), 0, 0, 0, 0.3, 0.19, 0.2, 1); for (const s of SIDES) { cyl(b, '#ff3b2f', s * 0.1, 0.2, 0.06, 0.025, 0.03, 0.18, 4); eye(b, s * 0.1, 0.32, 0.08, 0.085, { pupil: 0.55 }); for (let i = 0; i < 3; i++) box(b, '#d92518', s * (0.3 + i * 0.03), -0.08 - i * 0.03, 0.1 - i * 0.1, 0.24, 0.05, 0.05, [0, 0, -s * 0.6]); } box(b, '#7a1020', 0, -0.03, 0.19, 0.18, 0.03, 0.04); });
  for (const s of SIDES) r.part(s < 0 ? 'cl' : 'cr', 'crab', [s * 0.27, 0.05, 0.05], (b) => { box(b, '#d92518', s * 0.1, 0.08, 0, 0.07, 0.24, 0.07, [0, 0, -s * 0.7]); ball(b, '#ff3b2f', s * 0.2, 0.26, 0, 0.13, 0.15, 0.09, 1); for (const q of SIDES) b.add(new THREE.ConeGeometry(0.055, 0.2, 4), '#ff8a6a', [s * 0.2 + q * 0.075, 0.43, 0], [0, 0, q * 0.25]); });
  for (let i = 0; i < 5; i++) drop(r, 'd' + i, WHITE, 0.09);
}, (o, t) => {
  ripple(o, t); o.crab.position.x = 0.02 + 0.07 * wave(t * 4); o.crab.position.y = 0.62 + 0.03 * Math.abs(wave(t * 8)); o.crab.rotation.z = 0.12 * wave(t * 4); o.cl.rotation.z = 0.35 * wave(t * 7); o.cr.rotation.z = 0.35 * wave(t * 7 + 0.8);
  for (let i = 0; i < 5; i++) { const p = (t * 1.3 + i / 5) % 1, a = 0.3 + i * 0.63, d = o['d' + i]; d.position.set(Math.cos(a) * (1 + 0.25 * p), 0.1 + 1.5 * p - 1.7 * p * p, Math.sin(a) * (0.7 + 0.25 * p)); d.scale.setScalar(1.3 - p); }
});
let nth = 0, born = 0;
const barrier = () => {
  const two = [turtle(), crag()], group = new THREE.Group(); let kind = born++ % 2, last = -1;
  const show = () => two.forEach((m, i) => { m.group.visible = i === kind; });
  two.forEach((m) => group.add(m.group)); show();
  return { group, update(t, o = {}) { const gap = o.gap ?? 0; if (gap > last + 2) { kind = nth++ % 2; show(); } last = gap; two[kind].update(t, o); } };
};

// ---- 巨大ワニ（大きな口をこちらへ向けて、2車線をふさぐ） ----
const TAIL = 5, SPRAY = 10;
const monster = model((r) => {
  const G = ['#2f9a3c', '#3db04a', '#278534'], LIP = '#9be05a', TIP = '#ffd23a', TOOTH = '#fffdf0', skin = (i, k) => (k === 0 || k === 5 ? LIP : (i + k) % 2 ? G[0] : G[1]);
  water(r, 2.2, 3.0, { n: 30, high: 0.2, z: 0.1, e: 0.8 });
  r.part('body', null, [0, 0, 0], (b) => {
    loft(b, [[0.9, 1.35, 1.2, -0.05], [0.1, 1.75, 1.55, -0.05], [-1.0, 1.85, 1.75, -0.05], [-2.1, 1.4, 1.4, -0.05], [-2.9, 0.85, 0.95, -0.05]], skin, '#d8f08a');
    for (let i = 0; i < 6; i++) for (const x of [-0.95, -0.35, 0.35, 0.95]) { const z = 0.35 - i * 0.55, k = 1 - Math.abs(i - 2.2) * 0.1; spine(b, G[2], TIP, [x * k, (Math.abs(x) > 0.5 ? 1.4 : 1.66) * k - 0.02, z], [x * 0.35, 1, -0.45], 0.24, 0.5, 4); }
  });
  for (const s of SIDES) r.part(s < 0 ? 'pl' : 'pr', null, [s * 1.95, 0.45, 0.5], (b) => { cyl(b, G[0], s * 0.3, 0.02, 0.1, 0.32, 0.36, 1.0, 7, [0.4, 0, s * 1.15]); ball(b, G[1], s * 0.85, -0.2, 0.4, 0.46, 0.22, 0.5, 1); for (let i = 0; i < 4; i++) b.add(new THREE.ConeGeometry(0.1, 0.4, 4), TOOTH, [s * 0.85 + (i - 1.5) * 0.24, -0.2, 0.95 - Math.abs(i - 1.5) * 0.06], [Math.PI / 2 + 0.25, 0, 0]); });
  r.part('jaw', null, [0, 0.52, 0.6], (b) => { // 下あご
    loft(b, [[-0.1, 1.4, 0.45], [1.1, 1.25, 0.42], [2.2, 0.98, 0.36], [2.75, 0.62, 0.24]], (i, k) => (k === 0 || k === 5 ? LIP : '#d8f08a'), '#a81838', -1);
    ball(b, '#ff6f93', 0, 0.06, 1.2, 0.72, 0.17, 1.15, 1); box(b, '#d94a72', 0, 0.22, 1.25, 0.07, 0.04, 1.7);
    for (let i = 0; i < 6; i++) for (const s of SIDES) b.add(new THREE.ConeGeometry(0.13, 0.42 + 0.12 * (i % 2), 4), TOOTH, [s * (1.24 - i * 0.02 - i * i * 0.021), 0.18, 0.5 + i * 0.42], [0, i, 0]);
  });
  r.part('head', null, [0, 0.95, 0.5], (b) => { // 上あごと目
    loft(b, [[-0.5, 1.35, 0.7], [0.2, 1.5, 0.78], [1.1, 1.22, 0.55], [2.1, 1.0, 0.42], [2.65, 0.98, 0.5], [2.95, 0.6, 0.34]], skin, '#c81f46');
    ball(b, '#6e0c28', 0, -0.06, 0.2, 1.15, 0.5, 0.35, 1); // のどの奥
    for (let i = 0; i < 6; i++) for (const s of SIDES) b.add(new THREE.ConeGeometry(0.15, i === 4 ? 0.66 : 0.48, 4), TOOTH, [s * (i > 4 ? 0.84 : 1.3 - i * 0.08), i === 4 ? -0.28 : -0.19, 0.5 + i * 0.44], [Math.PI, i, 0]);
    for (const s of SIDES) b.add(new THREE.ConeGeometry(0.15, 0.5, 4), TOOTH, [s * 0.3, -0.2, 2.86], [Math.PI, 0, 0]);
    for (const s of SIDES) {
      ball(b, G[1], s * 0.36, 0.5, 2.62, 0.26, 0.2, 0.26, 1); ball(b, '#123a1c', s * 0.38, 0.58, 2.8, 0.11, 0.09, 0.09, 0); // 鼻
      ball(b, G[0], s * 1.14, 0.98, 0.05, 0.58, 0.62, 0.5, 1); ball(b, hot('#ffe21f', 1.45), s * 1.18, 1.08, 0.3, 0.44, 0.44, 0.34, 2); ball(b, '#14060c', s * 1.15, 1.06, 0.6, 0.09, 0.31, 0.08, 1); ball(b, WHITE, s * 1.29, 1.22, 0.58, 0.08, 0.08, 0.05, 0);
      box(b, G[2], s * 1.16, 1.42, 0.32, 1.05, 0.24, 0.62, [0.15, 0, s * 0.36]); for (let i = 0; i < 2; i++) spine(b, G[2], TIP, [s * (1.2 + i * 0.3), 1.46 - i * 0.02, -0.05], [s * (0.3 + i * 0.5), 1, -0.3], 0.17, 0.42);
    }
    for (let i = 0; i < 4; i++) for (const s of SIDES) ball(b, G[2], s * (0.34 - i * 0.02), 0.74 - i * 0.1, 0.5 + i * 0.4, 0.15, 0.1, 0.15, 0);
  });
  for (let i = 0; i < TAIL; i++) r.part('t' + i, i ? 't' + (i - 1) : null, i ? [0, 0, -0.72] : [0, 0.7, -2.5], (b) => { const q = 0.72 - i * 0.13; if (i < 4) for (const s of (i < 2 ? SIDES : [0])) spine(b, G[2], TIP, [s * 0.3, q * 0.75, -0.35], [s * 0.3, 1, -0.4], 0.24 - i * 0.015, 0.68 - i * 0.05); });
  r.tube([['t0', [0, 0, 0.2], 0.82, 0.74], ['t0', [0, 0, -0.35], 0.72, 0.64], ['t1', [0, 0, 0], 0.6, 0.55], ['t2', [0, 0, 0], 0.48, 0.44], ['t3', [0, 0, 0], 0.35, 0.34], ['t4', [0, 0, 0], 0.22, 0.24], ['t4', [0, 0, -0.8], 0.02, 0.02]], 8, (i, k) => (k > 4 && k < 7 ? '#d8f08a' : (i + k) % 2 ? G[0] : G[1]), 'z');
  r.part('bird', 'body', [0.05, 1.98, -0.55], (b) => { // 背中の鳥
    ball(b, '#ff5a8c', 0, 0.3, 0, 0.27, 0.27, 0.34, 1); ball(b, '#fff0d8', 0, 0.24, 0.14, 0.2, 0.2, 0.22, 1); for (const s of SIDES) cyl(b, '#ff9a1f', s * 0.1, 0.03, 0, 0.025, 0.025, 0.22, 4); b.add(new THREE.ConeGeometry(0.16, 0.5, 4), '#4a6cff', [0, 0.32, -0.45], [-1.8, 0, 0], [1, 1, 0.5]);
  });
  r.part('bh', 'bird', [0, 0.6, 0.12], (b) => { ball(b, '#ff5a8c', 0, 0.06, 0, 0.22, 0.21, 0.21, 1); b.add(new THREE.ConeGeometry(0.1, 0.32, 4), '#ffc21f', [0, 0.02, 0.3], [Math.PI / 2, 0, 0]); for (const s of SIDES) { ball(b, WHITE, s * 0.12, 0.11, 0.14, 0.075, 0.075, 0.06, 1); ball(b, '#14060c', s * 0.13, 0.11, 0.2, 0.035, 0.04, 0.02, 0); } for (let i = 0; i < 3; i++) b.add(new THREE.ConeGeometry(0.05, 0.28, 3), '#ffe14a', [0, 0.28, -0.02 - i * 0.08], [-0.2 - i * 0.5, 0, 0]); });
  for (const s of SIDES) r.part(s < 0 ? 'bl' : 'br', 'bird', [s * 0.22, 0.36, 0], (b) => ball(b, '#4a6cff', s * 0.08, -0.06, -0.06, 0.07, 0.17, 0.27, 1));
  for (let i = 0; i < SPRAY; i++) r.part('s' + i, null, [0, -2, 0], (b) => { ball(b, i % 3 ? WHITE : '#bff6ff', 0, 0, 0, 0.2, 0.27, 0.2, 0); ball(b, '#dffcff', 0.2, 0.2, 0.05, 0.1, 0.14, 0.1, 0); });
}, (o, t, { slide = 0 }) => {
  ripple(o, t, 0.5); o.body.scale.x = o.head.scale.x = o.jaw.scale.x = 1.18; const w = t * 3.4, on = slide ? 1 : 0, bite = clamp(1.25 * (0.5 + 0.5 * wave(t * 6.2))) ** 0.8;
  o.body.position.y = 0.05 * wave(w); o.body.rotation.set(0, 0.05 * wave(w), 0.04 * wave(w * 0.8) - slide * 0.1);
  o.head.rotation.set(-0.06 - 0.4 * bite, 0.07 * wave(w - 0.6) + slide * 0.16, 0.04 * wave(w) - slide * 0.08); o.head.position.y = 0.95 + 0.06 * wave(w); o.jaw.rotation.set(0.05 + 0.07 * bite, 0.07 * wave(w - 0.6) + slide * 0.16, 0);
  o.pl.rotation.set(0.35 * wave(w * 1.6), 0, 0.12 * wave(w * 1.6 + 1)); o.pr.rotation.set(-0.35 * wave(w * 1.6), 0, 0.12 * wave(w * 1.6 + 1));
  for (let i = 0; i < TAIL; i++) o['t' + i].rotation.set(0.3 - i * 0.02, (0.24 + 0.2 * on) * wave(t * (on ? 13 : 3.6) - i * 0.55), 0);
  o.bird.position.y = 1.98 + 0.05 * wave(w) + (0.16 + 0.3 * on) * Math.max(0, wave(t * 7)); o.bird.rotation.y = 0.5 * wave(t * 1.3); o.bh.rotation.set(0.15 * wave(t * 7 + 1), 0.5 * wave(t * 2.1), 0.15 * wave(t * 3)); const flap = (0.15 + on) * Math.abs(wave(t * 16)); o.bl.rotation.z = -flap; o.br.rotation.z = flap;
  for (let i = 0; i < SPRAY; i++) { // ふだんは前足のしぶき、横へずれる時は尾が大きくはねる
    const p = (t * (on ? 1.9 : 1.35) + i / SPRAY) % 1, q = o['s' + i], s = i % 2 ? 1 : -1;
    if (on) q.position.set(-slide * (0.8 + 1.7 * p + hash(i) * 0.4), 0.2 + (3.4 + 2 * hash(i + 3)) * p * (1 - p) * 1.4, -3.2 + hash(i + 5) * 2.6); else q.position.set(s * (2.3 + 0.5 * p), 0.1 + 2.6 * p - 2.9 * p * p, 1.0 + (hash(i) - 0.5) * 1.1);
    q.scale.setScalar((on ? 1.7 : 0.85) * (1.1 - ease(p) * 0.7)); q.rotation.y = i;
  }
});

export const props = { slow, truck, oncoming, barrier, monster };
