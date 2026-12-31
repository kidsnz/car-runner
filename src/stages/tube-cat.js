import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG } from '../config.js';

// スマホの中・ねこの動画：午後の居間。車はおもちゃの大きさで、長いラグの上を走る

// --- 模型の道具（tube-food・tube-lab も使う）。色ちがいの部品を1つの模型にまとめ、向き・大きさ・色を変えて何度も置く ---
// 原点は底のまん中、正面は +Z（カメラの側）。色は '#rrggbb' か 'glow:#rrggbb'（光って見える）'glass:#rrggbb'（半透明。流すのは glassFlow）
const V = (p) => new THREE.Vector3(...p);
export function sculpt(draw, whole = true) {
  const parts = new Map(), stack = [new THREE.Matrix4()];
  const mat = (at, rot, size) => new THREE.Matrix4().compose(V(at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(size));
  const geo = (color, g, at = [0, 0, 0], rot = [0, 0, 0], size = [1, 1, 1]) => {
    const flat = g.index ? g.toNonIndexed() : g.clone();
    for (const name of Object.keys(flat.attributes)) if (name !== 'position') flat.deleteAttribute(name);
    flat.applyMatrix4(mat(at, rot, size)).applyMatrix4(stack.at(-1));
    if (!parts.has(color)) parts.set(color, []);
    parts.get(color).push(flat);
  };
  draw({
    geo,
    box: (c, w, h, d, x, y, z, rot) => geo(c, new THREE.BoxGeometry(w, h, d), [x, y, z], rot),                      // 中心が (x, y, z)
    cyl: (c, top, bottom, h, x, y, z, rot, n = 10) => geo(c, new THREE.CylinderGeometry(top, bottom, h, n), [x, y, z], rot),
    ball: (c, rx, ry, rz, x, y, z, rot, fine = 1) => geo(c, new THREE.IcosahedronGeometry(1, fine), [x, y, z], rot, [rx, ry, rz]),
    ring: (c, R, r, x, y, z, rot, n = 16, m = 6, arc = Math.PI * 2, size) => geo(c, new THREE.TorusGeometry(R, r, m, n, arc), [x, y, z], rot, size),
    lathe: (c, points, x = 0, y = 0, z = 0, n = 12, rot) => geo(c, new THREE.LatheGeometry(points.map(([a, b]) => new THREE.Vector2(a, b)), n), [x, y, z], rot), // [半径, 高さ] を下から上へ
    cut: (c, points, depth, x, y, z, rot) => geo(c, new THREE.ExtrudeGeometry(new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b))), { depth, bevelEnabled: false }), [x, y, z], rot),
    face: (c, points, x, y, z, rot) => geo(c, new THREE.ShapeGeometry(new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)))), [x, y, z], rot), // 厚みのない絵
    tube: (c, points, r, n = 12, m = 6) => geo(c, new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map(V)), n, r, m)),
    within(at, rot, size, fn) { stack.push(stack.at(-1).clone().multiply(mat(at, rot || [0, 0, 0], typeof size === 'number' ? [size, size, size] : size || [1, 1, 1]))); fn(); stack.pop(); },
  });
  return [...parts].map(([key, list]) => {
    const [look, color] = key.includes(':') ? key.split(':') : ['lit', key];
    let g = mergeGeometries(list);
    g.computeVertexNormals();
    if (!whole) { // 目より低い所で真下を向いた面は見えないので抜く
      const p = g.attributes.position.array, n = g.attributes.normal.array, keep = [];
      for (let i = 0; i < p.length; i += 9) if (n[i + 1] > -0.98 || p[i + 1] > 4) for (let j = 0; j < 9; j++) keep.push(p[i + j]);
      g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(keep, 3)); g.computeVertexNormals();
    }
    return { look, color, g };
  });
}
/** 流れる街に置く模型。model(名前, 描き方) で作り、stand(名前, { x, y, s, k = 大きさ, turn = 向き, tint = { 元の色: 替える色 } }) で置く */
export function modeller({ put, shape }) {
  const made = new Map(), panes = []; // panes = 置いたガラス
  return {
    panes,
    model(name, draw, whole = false) { made.set(name, sculpt(draw, whole).map((p, i) => { shape(`${name}/${i}`, p.g); return { ...p, kind: `${name}/${i}` }; })); },
    stand(name, { x, y = 0, s, k = 1, turn = 0, tint = {}, rot }) {
      const [w, h, d] = typeof k === 'number' ? [k, k, k] : k;
      for (const p of made.get(name)) if (p.look === 'glass') panes.push({ g: p.g, s, m: new THREE.Matrix4().compose(V([x, y, 0]), new THREE.Quaternion().setFromEuler(new THREE.Euler(...(rot || [0, turn, 0]))), V([w, h, d])) });
      else put(p.kind, { x, y, s, w, h, d, rot: rot || [0, turn, 0], color: tint[p.color] || p.color, look: p.look });
    },
  };
}
/** 動く物に使う、色を塗りこんだ mesh。 */
const paint = {};
export function liveMesh(draw) {
  paint.lit ??= new THREE.MeshLambertMaterial({ vertexColors: true });
  const c = new THREE.Color(), list = sculpt(draw).map(({ color, g }) => {
    const n = g.attributes.position.count, a = new Float32Array(n * 3);
    c.set(color); for (let i = 0; i < n; i++) c.toArray(a, i * 3);
    return g.setAttribute('color', new THREE.BufferAttribute(a, 3));
  });
  return new THREE.Mesh(mergeGeometries(list), paint.lit);
}
/** 置いたガラスを 40 m ごとにまとめ、半透明で流す。戻り値を毎コマ呼ぶ */
export function glassFlow(panes, root, loop, see) {
  const material = new THREE.MeshLambertMaterial({ color: '#e6fbff', transparent: true, opacity: 0.3, depthWrite: false }), chunks = [];
  for (let from = 0; from < loop; from += 40) {
    const list = panes.filter(({ s }) => Math.floor((((s % loop) + loop) % loop) / 40) * 40 === from).map(({ g, s, m }) => g.clone().applyMatrix4(m).translate(0, 0, from - s));
    if (list.length) { const mesh = new THREE.Mesh(mergeGeometries(list), material); mesh.geometry.computeVertexNormals(); root.add(mesh); chunks.push({ mesh, from }); }
  }
  return (dist) => { for (const { mesh, from } of chunks) { mesh.position.z = flow(from, dist, loop); mesh.visible = mesh.position.z > -see - 20; } };
}
/** 1周のうち s の地点が、いま車から見てどこか（奥が -） */
export const flow = (s, dist, loop) => { let q = (((s - dist) % loop) + loop) % loop; if (q > loop - 60) q -= loop; return -q; };
/** 5つの動画に共通の空：地平線は動画の色、上は暗い部屋 */
export const roomSky = (haze, low, mid) => [[0, haze], [0.05, haze], [0.12, low], [0.23, mid], [0.36, '#3b2f5c'], [0.6, '#221c3d'], [1, '#141129']];

// --- ねこ ---
const FUR = '#f2a659', STRIPE = '#c8703a', MILK = '#fff2e0', NOSE = '#f08a94', INK = '#3b2c3a', EYE = '#f7d64a';
const COATS = [
  {},                                                       // 茶トラ
  { [FUR]: '#9aa3bb', [STRIPE]: '#66708d' },                // さば
  { [FUR]: '#524a66', [STRIPE]: '#443c57', [MILK]: '#fff2e0', [INK]: '#f2d25a' }, // 黒
  { [FUR]: '#fff0dc', [STRIPE]: '#e79a5a' },                // 白に茶
];
// 頭。半径およそ 1、中心が原点
function head({ box, ball, ring, geo }, eye, fine = 0) {
  ball(FUR, 1.18, 0.95, 0.92, 0, 0, 0, undefined, 2);
  const ear = new THREE.ConeGeometry(0.5, 0.95, 4).rotateY(Math.PI / 4);
  for (const k of [-1, 1]) {
    geo(FUR, ear, [k * 0.7, 0.98, -0.05], [0, 0, -k * 0.3], [1, 1, 0.6]);
    geo(NOSE, ear, [k * 0.69, 0.93, 0.13], [0, 0, -k * 0.3], [0.62, 0.72, 0.42]);
    ball(MILK, 0.38, 0.3, 0.32, k * 0.23, -0.3, 0.74, [0, 0, k * 0.3], fine);
    if (eye === 'sleep') ring(INK, 0.22, 0.05, k * 0.5, 0.14, 0.82, [0, k * 0.5, Math.PI], 5, 3, Math.PI);
    else {
      geo(EYE, new THREE.CylinderGeometry(0.29, 0.31, 0.16, 9).rotateX(Math.PI / 2), [k * 0.48, 0.1, 0.8], [0, k * 0.5, 0]);
      box('#2b2130', 0.17, 0.42, 0.1, k * 0.47, 0.08, 0.87, [0, k * 0.5, 0]);
      if (eye === 'smug') box(FUR, 0.66, 0.3, 0.3, k * 0.48, 0.3, 0.79, [0.1, k * 0.5, k * 0.16]); // 半分とじた、まぶた
    }
    for (const j of [-0.8, 0.6]) box('glow:#fffaf0', 0.85, 0.028, 0.028, k * 0.98, -0.26 + j * 0.12, 0.72, [0, k * 0.35, k * j * 0.16]);
    box(STRIPE, 0.36, 0.1, 0.12, k * 1.0, 0.1, 0.38, [0, k * 1, 0]);
  }
  for (const k of [-1, 0, 1]) box(STRIPE, 0.12, 0.44, 0.1, k * 0.26, 0.63, 0.63, [-0.75, 0, -k * 0.18]);
  ball(NOSE, 0.17, 0.11, 0.1, 0, -0.1, 1.0, undefined, 0);
}
// 胴をまわる、しま
const bands = ({ ring }, [rx, ry, rz], [x, y, z], at) => at.forEach((u) => { const f = Math.sqrt(1 - u * u) * 1.015; ring(STRIPE, 1, 0.09, x + u * rx, y, z, [0, Math.PI / 2, 0], 9, 3, Math.PI, [rz * f, ry * f, rx * 0.8]); });

function models({ model }) {
  // 丸まって寝る（幅 8・高さ 4）
  model('curl', (t) => {
    t.ball(FUR, 3.9, 2.35, 2.9, 0, 1.75, -0.3, undefined, 2);
    bands(t, [3.9, 2.35, 2.9], [0, 1.75, -0.3], [-0.05, 0.25, 0.55]);
    t.ball(FUR, 1.7, 1.5, 1.6, 2.4, 1.3, 1);
    t.tube(FUR, [[3.6, 0.7, -0.6], [3.7, 0.6, 1.8], [1.8, 0.55, 3], [-0.4, 0.55, 3.1]], 0.55, 10); t.ball(MILK, 0.62, 0.58, 0.6, -0.6, 0.55, 3.1);
    t.within([-2.3, 1.6, 1.9], [0.12, -0.12, 0.16], 1.6, () => head(t, 'sleep'));
  });
  // 段ボール箱から、耳と目だけ
  model('carton', (t) => {
    const A = '#d3a06a', B = '#b98350', D = '#8a5c3a';
    t.box(A, 9, 5.6, 0.3, 0, 2.8, 3.2); t.box(A, 9, 5.6, 0.3, 0, 2.8, -3.2); t.box(B, 0.3, 5.6, 6.4, -4.4, 2.8, 0); t.box(B, 0.3, 5.6, 6.4, 4.4, 2.8, 0);
    t.box(D, 8.8, 0.2, 6.2, 0, 3.4, 0);
    t.box('#e0b382', 9, 0.25, 2.8, 0, 5.1, 4.45, [0.62, 0, 0]);
    for (const k of [-1, 1]) t.box('#e0b382', 2.8, 0.25, 6.2, k * 5.6, 6.2, 0, [0, 0, k * 0.5]);
    t.box('#f0dcb4', 1.3, 3.2, 0.08, 0, 1.8, 3.38);
    t.within([-2.6, 2, 3.4], undefined, 1, () => { for (const [x, y, r] of [[0, 0, 0.5], [-0.55, 0.62, 0.23], [-0.2, 0.86, 0.23], [0.2, 0.86, 0.23], [0.55, 0.62, 0.23]]) t.cyl(D, r, r, 0.12, x, y, 0, [Math.PI / 2, 0, 0], 6); });
    t.within([0.3, 6.35, 1.4], [-0.05, 0, 0.05], 2, () => head(t, 'open'));
  });
  // 高い所に寝そべって見下ろす（幅 10）。前足が垂れる
  model('lounge', (t) => {
    t.ball(FUR, 4.2, 1.55, 1.5, 1, 1.4, 0, undefined, 2);
    bands(t, [4.2, 1.55, 1.5], [1, 1.4, 0], [-0.3, 0, 0.3, 0.6]);
    t.ball(FUR, 1.6, 1.5, 1.3, 4, 1.2, 0.5);
    for (const x of [-3.2, -0.7]) { t.cyl(FUR, 0.48, 0.42, 3, x, -0.7, 1.75, [-0.1, 0, 0], 7); t.ball(MILK, 0.6, 0.55, 0.7, x, -2.2, 2, undefined, 0); }
    t.within([-2, 1.7, 1.7], [0.3, 0.1, 0.06], 1.55, () => head(t, 'smug'));
  });
  // すわる（高さ 7）
  model('sit', (t) => {
    t.lathe(FUR, [[0, 0], [2, 0.1], [2.2, 1.2], [1.6, 3.2], [1.05, 4.4], [0, 4.7]], 0, 0, 0, 10);
    t.ball(MILK, 1, 1.5, 0.7, 0, 3, 1);
    for (const k of [-1, 1]) { t.cyl(FUR, 0.42, 0.48, 2.8, k * 0.6, 1.4, 1.55, undefined, 7); t.ball(MILK, 0.6, 0.4, 0.78, k * 0.6, 0.36, 1.9, undefined, 0); t.ball(FUR, 0.9, 1.1, 1.4, k * 1.6, 1, 0.5); }
    t.tube(FUR, [[1.2, 0.5, -1], [3, 0.45, 0], [2.8, 0.45, 1.8], [1.6, 0.45, 2.3]], 0.4, 8);
    t.within([0, 5.3, 0.35], [0.1, 0, 0], 1.55, () => head(t, 'open'));
  });
  // 道をまたいで、のびるねこ（腹の下 9.6 m）
  model('longcat', (t) => {
    const top = 12.6;
    t.tube(FUR, [[-14, top + 0.6, 0], [-9, top + 0.8, 0], [-3, top + 0.1, 0], [3, top, 0], [9, top + 0.7, 0], [14.5, top + 0.2, 0]], 2.4, 22, 10);
    t.ball(MILK, 11, 1.7, 1.75, 1, top - 1, 0.35, undefined, 2);
    for (let x = -8; x <= 10; x += 2.6) t.ring(STRIPE, 2.44, 0.13, x, top + 0.55 - 0.5 * Math.exp(-x * x / 30), 0, [0, Math.PI / 2, 0], 10, 3, Math.PI, [1, 1, 5]);
    t.ball(FUR, 3.2, 3, 2.9, 14.4, top - 0.4, 0);
    for (const z of [-1.2, 2]) { t.cyl(FUR, 0.9, 0.75, 5, 14.6, top - 3.4, z, [0, 0, 0.06], 8); t.ball(MILK, 1.3, 0.7, 1, 14.2, top - 5.7, z + 0.2); }
    for (const z of [0.6, 2.4]) { t.cyl(FUR, 0.75, 0.7, 4.4, -15.6, top - 2.4, z, [0, 0, -0.12], 8); t.ball(MILK, 0.95, 0.8, 0.9, -15.3, top - 4.6, z + 0.2); }
    t.within([-9.4, top + 1.3, 1.9], [0.3, 0.12, 0.07], 3, () => head(t, 'smug', 1));
  });

  // --- 家具 ---
  const SOFA = '#e58f8a', SEAT = '#f2aaa0';
  model('sofa', (t) => { // 幅 34・奥行き 12・背 10.5
    t.box(SOFA, 34, 3.4, 11.6, 0, 2.7, 0); t.box(SOFA, 33, 7, 3, 0, 7, -4.2); t.cyl(SOFA, 1.5, 1.5, 33, 0, 10.4, -4.2, [0, 0, Math.PI / 2], 8);
    for (const k of [-1, 1]) {
      t.box(SOFA, 3, 5, 11.6, k * 16, 5, 0); t.cyl(SEAT, 1.9, 1.9, 11.8, k * 16, 7.6, 0, [Math.PI / 2, 0, 0], 8);
      for (const z of [-4.5, 4.5]) t.cyl('#8a5a43', 0.7, 0.45, 1.4, k * 15, 0.7, z, undefined, 6);
    }
    for (const k of [-1, 0, 1]) { t.box(SEAT, 9.2, 1.7, 8.6, k * 9.6, 5.1, 1.5); t.box(SEAT, 9, 5, 1.6, k * 9.6, 7.9, -2.2, [-0.12, 0, 0]); }
  });
  model('cushion', (t) => { t.ball('#7cc4c0', 3, 3, 1.25, 0, 2.5, 0, [0, 0, Math.PI / 4 + 0.35]); t.ball(MILK, 0.5, 0.5, 0.3, 0, 2.5, 1.15); });
  model('lamp', (t) => { // 高さ 22
    t.cyl('#6b5570', 3, 3.3, 0.7, 0, 0.35, 0, undefined, 12); t.cyl('#6b5570', 0.28, 0.28, 17, 0, 8.5, 0, undefined, 6);
    t.cyl('glow:#ffe9ad', 2.6, 4.3, 5, 0, 19, 0, undefined, 12); t.cyl('glow:#ffd27c', 4.36, 4.5, 0.5, 0, 16.6, 0, undefined, 12); t.cyl('glow:#ffd27c', 2.6, 2.7, 0.4, 0, 21.4, 0, undefined, 12);
    t.box(MILK, 0.08, 3.4, 0.08, 1.6, 15, 1); t.ball(MILK, 0.35, 0.35, 0.35, 1.6, 13.2, 1);
  });
  const leaf = new THREE.BufferGeometry(), L = [[0, 0, 0], [-1, 2, 0.35], [0, 2, 0], [1, 2, 0.35], [0, 4.4, -0.5]], F = [[0, 2, 1], [0, 3, 2], [1, 2, 4], [2, 3, 4]];
  leaf.setAttribute('position', new THREE.Float32BufferAttribute(F.flatMap(([a, b, c]) => [L[a], L[b], L[c], L[a], L[c], L[b]]).flat(), 3));
  model('plant', (t) => { // 高さ 17
    t.cyl('#f6efe4', 3.4, 2.5, 4.6, 0, 2.3, 0, undefined, 10); t.cyl('#e9d9c8', 3.7, 3.7, 0.9, 0, 4.7, 0, undefined, 10); t.cyl('#7a5144', 3.2, 3.2, 0.2, 0, 5.15, 0, undefined, 10);
    for (let i = 0; i < 13; i++) {
      const a = i * 2.4, up = 7 + (i % 5) * 1.75, r = 2.2 + (i % 3) * 1.1, x = Math.cos(a) * r, z = Math.sin(a) * r;
      t.tube('#5c8a55', [[0, 5, 0], [x * 0.4, up * 0.75, z * 0.4], [x, up, z]], 0.14, 3, 4);
      t.geo(i % 2 ? '#4f9a6b' : '#79b86a', leaf, [x, up, z], [0.95 + (i % 3) * 0.2, Math.PI / 2 - a, 0, 'YXZ'], [1.35, 1.1, 1.2]);
    }
  });
  const ROPE = '#dcb98a', PLUSH = '#bfa4d6';
  const post = (t, x, z, y0, y1) => { t.cyl(ROPE, 1.05, 1.05, y1 - y0, x, (y0 + y1) / 2, z, undefined, 9); for (let y = y0 + 0.6; y < y1; y += 1.3) t.cyl('#c39a68', 1.14, 1.14, 0.42, x, y, z, undefined, 9); };
  model('tower', (t) => { // キャットタワー。高さ 19
    t.box(PLUSH, 14, 1.2, 10, 0, 0.6, 0); post(t, -4, -1, 1.2, 12); post(t, 4, 0, 1.2, 18); post(t, -1, -3, 9, 18);
    t.box(PLUSH, 8, 0.9, 7.5, -3.6, 12.4, 0); t.box(PLUSH, 9.5, 0.9, 7.5, 2, 18.4, -0.6);
    t.box('#d3bde6', 7, 6, 6.4, 3.6, 8, 0.2); t.cyl('#5a4568', 2, 2, 0.2, 3.6, 7.8, 3.45, [Math.PI / 2, 0, 0], 12);
    t.box(MILK, 0.09, 3, 0.09, -6, 10.6, 3); t.ball('#f08a94', 0.7, 0.7, 0.7, -6, 8.9, 3);
  });
  model('gate', (t) => { for (const k of [-1, 1]) { t.cyl(PLUSH, 4.2, 4.5, 0.9, k * 15, 0.45, 0.5, undefined, 12); post(t, k * 15, 0.5, 0.9, 6.2); t.cyl(PLUSH, 4, 4, 0.9, k * 15, 6.6, 0.5, undefined, 12); } });
  const BOOKS = ['#e58f8a', '#6fb0b8', '#f3c873', '#8f7fb8', '#f6ead6', '#7fae83', '#d8707c'];
  model('shelf', (t) => { // 本棚。幅 20・高さ 23・奥行き 5
    t.box('#8d5f4b', 20, 23, 0.5, 0, 11.5, -2.3);
    for (const x of [-9.8, 9.8]) t.box('#b07a58', 0.8, 23, 5, x, 11.5, 0);
    for (const y of [0.5, 6, 11.5, 17, 22.7]) t.box('#b07a58', 20, 0.8, 5, 0, y, 0);
    for (let row = 0; row < 4; row++) for (let x = -8.6, i = row * 3; x < 8.6 && !(row === 2 && x > 1); i++) {
      const w = 0.9 + ((i * 7) % 5) * 0.2, h = 3.3 + ((i * 5) % 4) * 0.42;
      t.box(BOOKS[(i * 3 + row) % 7], w - 0.08, h, 3.4, x + w / 2, 0.9 + row * 5.5 + h / 2, 0.4, i % 6 === 5 ? [0, 0, 0.16] : undefined); x += w + (i % 6 === 5 ? 0.6 : 0);
    }
  });
  // --- 小物 ---
  const WOOL = '#ef7f8f', WOOL2 = '#ffb0b4';
  const yarn = (fine, turns, n) => (t) => { // 直径 2
    t.ball(WOOL, 1, 1, 1, 0, 1, 0, undefined, fine);
    for (let i = 0; i < turns; i++) t.ring(i % 3 ? WOOL2 : '#d9627a', 0.97, 0.075, 0, 1, 0, [i * 0.9, i * 1.35, 0], n, 3);
  };
  model('yarn', yarn(1, 3, 8)); model('bigyarn', yarn(2, 5, 11));
  model('mouse', (t) => { // おもちゃのねずみ。長さ 2.6
    t.ball('#a9adc4', 0.75, 0.7, 1.25, 0, 0.65, 0); for (const k of [-1, 1]) { t.cyl(NOSE, 0.36, 0.36, 0.14, k * 0.45, 1.25, 0.5, [Math.PI / 2, 0, 0], 7); t.ball(INK, 0.12, 0.12, 0.12, k * 0.32, 0.85, 1, undefined, 0); }
    t.ball(NOSE, 0.16, 0.16, 0.16, 0, 0.65, 1.25, undefined, 0); t.tube(NOSE, [[0, 0.5, -1.1], [0.5, 0.3, -1.8], [-0.2, 0.4, -2.5]], 0.09, 4, 3);
  });
  model('fish', (t) => { // けりぐるみの魚。高さ 1.7
    t.ball('#6fc0c4', 1.35, 0.72, 0.42, 0, 0.8, 0); t.cut('#f3c873', [[0, 0], [0.9, 0.65], [0.9, -0.65]], 0.3, 1.1, 0.8, -0.15); t.ball(MILK, 0.2, 0.2, 0.1, -0.75, 0.95, 0.36, undefined, 0); t.ball(INK, 0.1, 0.11, 0.1, -0.77, 0.95, 0.42, undefined, 0);
    for (const x of [-0.2, 0.3]) t.box(MILK, 0.14, 1.1, 0.88, x, 0.8, 0);
  });
  model('bell', (t) => { t.ball('#f3c14f', 0.75, 0.75, 0.75, 0, 0.75, 0); t.box('#8a5a2c', 1.1, 0.12, 0.16, 0, 0.6, 0.68); t.ring('#f7dc8c', 0.76, 0.07, 0, 0.78, 0, [Math.PI / 2, 0, 0], 8, 3); });
  model('biscuit', (t) => { t.cut('#f3d49a', [[-1.2, 0], [-0.7, 0.5], [0, 0.62], [0.6, 0.3], [1.2, 0.7], [1.1, 0], [1.2, -0.7], [0.6, -0.3], [0, -0.62], [-0.7, -0.5]], 0.4, 0, 0.72, -0.2); t.face('#8c5230', [[-0.13, 0], [0, -0.13], [0.13, 0], [0, 0.13]], -0.72, 0.85, 0.22); for (const x of [-0.2, 0.25]) t.face('#d9a45e', [[-0.06, -0.3], [0.06, -0.3], [0.06, 0.3], [-0.06, 0.3]], x, 0.72, 0.22); });
  model('bowl', (t) => { // えさ皿。直径 8
    t.lathe('#6fc0c4', [[0, 0], [4, 0], [3.3, 2.4], [2.9, 2.4], [2.7, 1.6]], 0, 0, 0, 14); t.ball('#a9643f', 2.8, 1.5, 2.8, 0, 1.7, 0);
    for (let i = 0; i < 16; i++) { const a = i * 2.4, r = 0.55 * Math.sqrt(i); t.box(i % 2 ? '#c8804e' : '#8c4f33', 0.7, 0.45, 0.7, Math.cos(a) * r, 3.15 - r * r * 0.17, Math.sin(a) * r, [i, i * 2, 0]); }
    t.within([0, 1.25, 3.72], [-0.28, 0, 0], 1, () => { t.ball(MILK, 1, 0.55, 0.1, -0.1, 0, 0); t.cut(MILK, [[0, 0], [0.75, 0.5], [0.75, -0.5]], 0.1, 0.65, 0, -0.05); });
  });
  model('scratcher', (t) => { t.box('#8fc7b8', 5, 0.8, 5, 0, 0.4, 0); post(t, 0, 0, 0.8, 8.5); t.ball('#8fc7b8', 1.5, 1, 1.5, 0, 9, 0); for (const k of [-1, 0, 1]) t.box('#8a6440', 0.14, 2.6, 0.1, k * 0.4, 5.6, 1.15, [0, 0, 0.12]); });
  model('frame', (t) => { // 額の絵：肉球
    t.box('#f8ead2', 13, 11, 0.8, 0, 0, 0); t.box('#86c2bd', 11, 9, 0.3, 0, 0, 0.4);
    for (const [x, y, r] of [[0, -1, 2], [-2.6, 1.4, 0.95], [-0.95, 2.6, 0.95], [0.95, 2.6, 0.95], [2.6, 1.4, 0.95]]) t.cyl('#f7a8a0', r, r, 0.2, x, y, 0.6, [Math.PI / 2, 0, 0], 10);
  });
  model('window', (t) => { // 午後の窓。幅 26・高さ 17
    t.box('#fff6e6', 27, 19, 0.8, 0, 0, 0); t.box('glow:#ffefb8', 25, 17, 0.4, 0, 0, 0.4); t.box('glow:#ffdf96', 25, 6, 0.4, 0, -5.5, 0.5);
    for (const x of [-4.2, 4.2]) t.box('#fff6e6', 0.7, 17, 0.6, x, 0, 0.7); t.box('#fff6e6', 25, 0.7, 0.6, 0, 2, 0.7);
    for (const k of [-1, 1]) for (let i = 0; i < 4; i++) t.box(i % 2 ? '#f6b7a6' : '#f9c8b6', 1.8, 21, 1 + (i % 2) * 0.6, k * (10.2 + i * 1.7), -0.8, 1.2);
    t.box('#b07a58', 36, 0.7, 0.9, 0, 10, 1.6);
  });
}

const HAZE = '#ffd9bd', RUG = '#4c7a83';
const TOWER = 108, LONG = 226, YARN = 322, BOXES = 412;

export const catVideo = {
  id: 'tube-cat', name: 'ねこの動画', dark: true,
  sky: roomSky(HAZE, '#ffbfae', '#b97a9c'),
  fog: [HAZE, 70, CFG.view],
  road: { ground: '#cf9a68', asphalt: RUG, line: '#eef6f2', center: '#cfcfd8' },
  light: { hemi: ['#fff0e2', '#d99f8c', 1.9], sun: ['#ffdca8', 2.3, [17, 19, 9]] },
  traffic: '#e8b64c',

  build(kit) {
    const { put, rnd, LOOP, ROAD } = kit, m = modeller(kit), { stand } = m;
    models(m);
    kit.shape('flat', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    kit.shape('beam', new THREE.ShapeGeometry(new THREE.Shape([[-0.5, -0.5], [0.5, -0.1], [0.5, 0.5], [-0.5, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(-Math.PI / 2));
    const r = (a, b) => a + (b - a) * rnd(), pick = (a) => a[Math.floor(rnd() * a.length)];
    const box = (x, y, s, w, h, d, color, look) => put('box', { x, y, s, w, h, d, color, look });
    const face = (side) => -side * Math.PI / 2;
    const cat = (kind, x, y, s, k, turn, coat) => stand(kind, { x, y, s, k, turn, tint: COATS[coat] });

    // 床板：長い板を互いちがいに。継ぎ目が後ろへ飛ぶ
    const WOOD = ['#d6a372', '#c88f5e', '#dcae80', '#c1875a'];
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++) for (let s = 0; s < LOOP; s += 20) {
      put('flat', { x: side * (ROAD + 2 + i * 4.2), y: 0, s: s + 10 + (i % 3) * 6.5, w: 4.05, h: 1, d: 19.8, color: WOOD[(i * 5 + s / 20 * 3) % 4] });
    }
    // ラグのふさと、ふちの模様
    for (let s = 0.75; s < LOOP; s += 1.5) for (const side of [-1, 1]) put('flat', { x: side * (ROAD + 0.45), y: 0.03, s, w: 0.9, h: 1, d: 0.7, color: '#f4e3c8' });
    for (let s = 2; s < LOOP; s += 4) for (const side of [-1, 1]) put('flat', { x: side * 5.8, y: 0.012, s, w: 0.62, h: 1, d: 2.2, color: s % 8 === 2 ? '#e9a79a' : '#8fc4bf', look: 'floor' });
    for (let s = 20; s < LOOP; s += 40) put('flat', { x: 0, y: 0.008, s, w: 10, h: 1, d: 9, color: '#547f87', look: 'floor' });

    for (const side of [-1, 1]) { // 道を向いた面と、手前と、上だけの箱
      const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), a = [...g.index.array]; g.setIndex([...(side > 0 ? a.slice(6, 12) : a.slice(0, 6)), ...a.slice(12, 18)]); kit.shape(`wall${side}`, g);
    }
    // 壁：桃色の壁紙・腰板・額・窓
    for (const side of [-1, 1]) for (let s = 10; s < LOOP; s += 20) {
      const x = side * 47;
      const box = (x, y, s, w, h, d, color) => put(`wall${side}`, { x, y, s, w, h, d, color });
      box(x, 0, s, 2, 7, 20, '#fff0dd'); box(x, 7, s, 2, 17, 20, s % 40 === 10 ? '#f6b9ae' : '#f9c6b8'); box(x - side * 0.5, 6.8, s, 2.4, 0.8, 20, '#fff8ea'); box(x - side * 0.5, 24, s, 2.6, 1.2, 20, '#fff8ea');
      box(x - side * 1, 1.2, s, 0.8, 4.4, 15, '#f8dcc4');
    }
    for (let s = 34; s < LOOP; s += 60) {
      stand('window', { x: 45.6, y: 14.5, s, turn: face(1) });
      stand('frame', { x: -45.4, y: 15, s: s + 22, turn: face(-1), k: 0.9, tint: pick([{}, { '#86c2bd': '#f3cf86' }, { '#86c2bd': '#a898cf' }]) });
      put('beam', { x: 24, y: 0.03, s, w: 34, h: 1, d: 22, color: '#ffd691', look: 'glow' });  // 床に落ちる窓の光
      put('beam', { x: 0, y: 0.014, s: s + 14, w: 10, h: 1, d: 16, color: '#6b9695', look: 'floor' });
    }

    // 道ぎわの拍子：8 m おきに、おもちゃ
    const TOYS = ['yarn', 'mouse', 'fish', 'bell'], WOOLS = [{}, { '#ef7f8f': '#5fb3b8', '#ffb0b4': '#98d6d2', '#d9627a': '#3f8f98' }, { '#ef7f8f': '#f0b64e', '#ffb0b4': '#fad98c', '#d9627a': '#cf8f32' }, { '#ef7f8f': '#9a84c8', '#ffb0b4': '#c6b5e6', '#d9627a': '#7660a8' }];
    for (let s = 4, i = 0; s < LOOP; s += 8, i++) for (const side of [-1, 1]) {
      const kind = i % 2 === (side > 0 ? 1 : 0) ? 'biscuit' : TOYS[((i >> 1) + (side > 0 ? 2 : 0)) % 4];
      stand(kind, { x: side * (ROAD + 2.4 + (i % 2) * 0.7), s: s + (side > 0 ? 4 : 0), k: kind === 'yarn' ? 0.85 : 0.95, turn: kind === 'yarn' ? i : side * -0.5, tint: kind === 'yarn' ? WOOLS[(i >> 3) % 4] : {} });
    }

    // 家具：左右に大きく。見せ場の場所は空ける
    const sofa = (side, s, tint, coat, at = -4) => {
      stand('sofa', { x: side * 24, s, turn: face(side), tint });
      cat('lounge', side * 28.4, 11.6, s + at, 1.15, face(side) + side * 0.5, coat);
      stand('cushion', { x: side * 24, y: 5.9, s: s + 9, turn: face(side) + 0.3 * side, tint: { '#7cc4c0': '#f7d58a' } });
    };
    const TEAL = { '#e58f8a': '#5fa3a8', '#f2aaa0': '#7dbdbd' }, MAUVE = { '#e58f8a': '#a48cc4', '#f2aaa0': '#bba6d8' };
    // 1. はじまり：ソファの上から見下ろすねこ
    sofa(-1, 46, {}, 1); stand('lamp', { x: -20, s: 72 }); stand('plant', { x: 19, s: 22, turn: 1 });
    stand('shelf', { x: 21, s: 52, turn: face(1) + 0.25 }); cat('curl', 21, 23.1, 52, 1, face(1) + 0.6, 0);
    cat('curl', 15.5, 0, 74, 1, -0.5, 3); stand('bowl', { x: -16, s: 18 });
    // 2. キャットタワーの集まり
    stand('tower', { x: -20, s: TOWER, turn: 0.45 }); cat('sit', -22.8, 12.8, TOWER - 1, 0.85, 0.5, 2); cat('curl', -18.2, 18.9, TOWER - 1, 0.9, 0.4, 0);
    stand('tower', { x: 20, s: TOWER + 16, turn: -0.6, tint: { '#bfa4d6': '#8fc7b8', '#d3bde6': '#b2ded0' } }); cat('sit', 21.5, 18.9, TOWER + 16, 0.9, -0.4, 3); cat('lounge', 16.8, 12.9, TOWER + 17.6, 0.75, -0.6, 1);
    stand('scratcher', { x: 15, s: TOWER - 6 }); stand('scratcher', { x: -15, s: TOWER + 22, tint: { '#8fc7b8': '#e9a79a' } });
    stand('plant', { x: -24, s: 142, turn: 2 }); stand('lamp', { x: 24, s: 152 });
    sofa(1, 180, TEAL, 0, 3); stand('shelf', { x: -22, s: 172, turn: face(-1) - 0.25 }); cat('curl', -15.5, 0, 192, 1.05, 0.5, 1);
    // 3. 道をまたぐ、のびるねこ
    stand('gate', { x: 0, s: LONG }); cat('longcat', 0, 0, LONG, 1, 0, 0);
    stand('plant', { x: 27, s: LONG + 10, turn: 3 }); stand('plant', { x: -27, s: LONG + 14, turn: 5 });
    stand('bowl', { x: 15.5, s: 252 }); stand('bowl', { x: -16, s: 260, tint: { '#6fc0c4': '#ef8f8f' } }); cat('sit', -23, 0, 262, 1.7, 0.6, 3);
    sofa(1, 284, MAUVE, 2, -2); stand('lamp', { x: -22, s: 288 });
    // 4. 巨大な毛糸玉の山と、もぐって寝るねこ
    const pile = [[-19, 0, 0, 5.6], [-17, 0, 12, 4], [-28, 0, 8, 6.4], [-24, 7.6, 5, 4.6], [18, 0, 4, 4.8], [26, 0, 0, 6.6], [17, 0, 16, 3.6], [22, 7, 5, 3.8]];
    pile.forEach(([x, y, d, k], i) => stand('bigyarn', { x, y, s: YARN + d, k, turn: i * 1.3, tint: WOOLS[i % 4] }));
    cat('curl', 25.5, 12, YARN + 0.5, 1.25, -0.5, 2); cat('sit', -19, 10.6, YARN + 0.5, 1, 0.5, 0);
    stand('shelf', { x: 22, s: 362, turn: face(1) + 0.25 }); sofa(-1, 368, TEAL, 3, 5); stand('plant', { x: 18, s: 384, turn: 4 });
    // 5. 段ボール箱の町
    [[-17, 0, 1, 0.5, 0], [17, 5, 1.1, -0.55, 1], [-26, 14, 1.5, 0.4, 2], [-15.5, 24, 0.85, 0.7, 3], [27, 20, 1.6, -0.4, 0], [15.8, 28, 0.9, -0.6, 2]].forEach(([x, d, k, turn, coat]) => cat('carton', x, 0, BOXES + d, k, turn, coat));
    stand('lamp', { x: 25, s: 454 }); stand('shelf', { x: -22, s: 462, turn: face(-1) - 0.25 }); cat('curl', -15.5, 0, 446, 1, 0.4, 0); stand('scratcher', { x: 16, s: 466 });
  },

  // 動く物：道の上でゆれるねこじゃらしと、ゆれるしっぽ
  live({ root, LOOP, calm }) {
    const slow = calm ? 0.35 : 1;
    const wand = () => liveMesh((t) => {
      t.box('#fff2e0', 0.1, 14, 0.1, 0, -7, 0); t.ball('#f3c14f', 0.7, 0.7, 0.7, 0, -14, 0);
      for (let i = 0; i < 7; i++) t.within([0, -14.4, 0], [0.55, i * 0.9, 0, 'YXZ'], 1, () => t.ball(['#f08a94', '#6fc0c4', '#f7d58a'][i % 3], 0.42, 1.5, 0.12, 0, -1.4, 0));
    });
    const toys = [148, 390].map((s, i) => { const mesh = wand(); mesh.position.set(i ? -2 : 2, 26, 0); root.add(mesh); return { mesh, s, i }; });
    const tail = (c, dark) => liveMesh((t) => { t.tube(c, [[0, 0, 0], [0.3, -2.4, 0.4], [-0.2, -4.8, 0.7], [0.7, -6.6, 1]], 0.62, 10, 7); for (const y of [-1.6, -3.3, -5]) t.ring(dark, 0.66, 0.13, y < -4 ? -0.1 : 0.2, y, 0.5 + y * -0.03, [Math.PI / 2, 0, 0], 8, 4); });
    const tails = [['#f2a659', '#c8703a', 16.8, 11.6, LONG, 1.25], ['#9aa3bb', '#66708d', -25.6, 12.4, 38.5, 1], ['#f2a659', '#c8703a', 25.6, 12.4, 178.5, 1]].map(([c, dark, x, y, s, k], i) => {
      const mesh = tail(c, dark); mesh.position.set(x, y, 0); mesh.scale.setScalar(k); root.add(mesh); return { mesh, s, i };
    });
    return (time, dist) => {
      for (const { mesh, s, i } of toys) { mesh.position.z = flow(s, dist, LOOP); mesh.rotation.set(0.12 * Math.sin(time * 2.3 * slow), time * 0.8 * slow, 0.3 * Math.sin(time * 1.7 * slow + i)); }
      for (const { mesh, s, i } of tails) { mesh.position.z = flow(s, dist, LOOP) + 1; mesh.rotation.set(0.1, 0, 0.32 * Math.sin(time * 1.9 * slow + i * 2)); }
    };
  },

  // 遠景：部屋の奥の壁と、低い家具の影
  far({ far }) {
    const box = (x, w, h, color, z = -300) => far(new THREE.BoxGeometry(w, h, 4).translate(0, h / 2, 0), { color, x, z });
    box(0, 700, 17, '#ffd2b6', -330); box(0, 700, 1.2, '#ffe2c8', -326);
    box(-34, 40, 10, '#f3b8a6'); box(-34, 46, 5, '#f0ae9f', -296); box(38, 16, 15, '#f4bda6'); box(56, 10, 10, '#f2b4a2');
  },
};
