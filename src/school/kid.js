import * as THREE from 'three';
import { builder } from '../builder.js';

// 学校の廊下の主役：ランドセルを背負った小学生。車（car.js）と同じ使い方で差し替える。前は -Z、原点は足もと。
// 体は1つの形（骨つきの SkinnedMesh）。部品ごとに骨が1本あり、骨を動かして走る・跳ぶ・滑る。
const TAU = Math.PI * 2, { sin, cos, abs, max, min } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), ease = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const V = (g) => new THREE.Color().setScalar(g); // 塗る所の濃さ：1 = 選んだ色、小さいと暗く、1 を超えた分は白く光る

// ---- 骨つきの形を作る道具（助けてくれる人 helpers-view.js でも使う）----
const CH = { fix: 0, body: 1, roof: 2, wheels: 3 }; // どの色で塗るか。fix = 決まった色
/** define(part) の中で part(名前, 親, [x,y,z], (塗る先) => …) を並べる。形は骨の位置を原点に描く */
export function rig(define) {
  const bones = [], geos = [];
  define((name, parent, at, draw) => {
    const i = bones.length, used = {};
    bones.push({ name, parent, at });
    draw?.(new Proxy({}, { get: (_, k) => (used[k] ??= builder()) }));
    for (const k in used) {
      const g = used[k].done(), n = g.attributes.position.count, fill = (size, v, T) => { const a = new T(n * size); for (let j = 0; j < n; j++) a[j * size] = v; return new THREE.BufferAttribute(a, size); };
      g.setAttribute('skinIndex', fill(4, i, Uint16Array)); g.setAttribute('skinWeight', fill(4, 1, Float32Array)); g.setAttribute('ch', fill(1, CH[k], Float32Array));
      geos.push(g);
    }
  });
  const total = geos.reduce((n, g) => n + g.attributes.position.count, 0), geo = new THREE.BufferGeometry();
  for (const k of ['position', 'color', 'skinIndex', 'skinWeight', 'ch']) {
    const { itemSize, array } = geos[0].attributes[k], all = new array.constructor(total * itemSize);
    let at = 0; for (const g of geos) { all.set(g.attributes[k].array, at); at += g.attributes[k].array.length; }
    geo.setAttribute(k, new THREE.BufferAttribute(all, itemSize));
  }
  geo.computeVertexNormals();
  const flat = bones.map(() => new THREE.Matrix4()), I = new THREE.Matrix4();
  /** 1人分。bone.名前 で骨を動かす */
  return (material) => {
    const mesh = new THREE.SkinnedMesh(geo, material), bone = {}, list = bones.map(({ name, parent, at }) => {
      const b = bone[name] = new THREE.Bone(); b.position.set(...at); b.home = b.position.clone(); (parent ? bone[parent] : mesh).add(b); return b;
    });
    mesh.bind(new THREE.Skeleton(list, flat), I);
    mesh.castShadow = true; mesh.frustumCulled = false; // 骨で動くので、元の形の大きさでは画面に入るか決められない
    return { mesh, bone };
  };
}
/** rig の形を塗る材料。paint = { body, roof, wheels }（THREE.Color）。街と同じ光と霞を受ける */
export function rigMaterial(paint, glow = 0.4) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: 0.6 });
  const put = (s, k, more) => { if (!s.includes(k)) throw new Error(`three の ${k} が無い`); return s.replace(k, `${k}\n${more}`); };
  m.onBeforeCompile = (s) => {
    for (const k of ['body', 'roof', 'wheels']) s.uniforms[`p_${k}`] = { value: paint[k] };
    s.vertexShader = put(put(s.vertexShader, '#include <common>', 'attribute float ch; uniform vec3 p_body, p_roof, p_wheels; varying vec4 vTint;'),
      '#include <color_vertex>', 'vTint = ch < 0.5 ? vec4( 1.0, 1.0, 1.0, 0.0 ) : vec4( ch < 1.5 ? p_body : ch < 2.5 ? p_roof : p_wheels, 1.0 );');
    s.fragmentShader = put(put(put(s.fragmentShader, '#include <common>', 'varying vec4 vTint;'),
      '#include <color_fragment>', 'if ( vTint.a > 0.5 ) diffuseColor.rgb = vTint.rgb * min( vColor.rgb, 1.0 ) + max( vColor.rgb - 1.0, 0.0 );'),
      '#include <emissivemap_fragment>', `totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(2)};`);
  };
  m.customProgramCacheKey = () => `rig${glow}`;
  return m;
}
const BOX = new THREE.BoxGeometry(1, 1, 1);
export const box = (b, c, w, h, d, x, y, z, rot) => b.add(BOX, c, [x, y, z], rot, [w, h, d]);
export const tube = (b, c, r0, r1, y0, y1, x = 0, z = 0, n = 6) => b.add(new THREE.CylinderGeometry(r1, r0, y1 - y0, n), c, [x, (y0 + y1) / 2, z]); // y0 で r0、y1 で r1
export const ball = (b, c, x, y, z, rx, ry = rx, rz = rx, [n, m] = [7, 5]) => b.add(new THREE.SphereGeometry(1, n, m), c, [x, y, z], [0, 0.3, 0], [rx, ry, rz]);
/** 角を落とした四角を積んだ形。rings = [[y, 幅, 奥行き, 前後のずれ, 左右のずれ], …]。色は 色 か (段, 面) → 色 */
export function loft(b, col, rings, cut = 0.3) {
  const C = (i, k) => new THREE.Color(typeof col === 'function' ? col(i, k) : col), P = ([y, w, d, z = 0, x = 0], k) => {
    const a = w / 2, e = d / 2, c = min(a, e) * 2 * cut, q = [[a - c, -e], [a, -e + c], [a, e - c], [a - c, e], [-a + c, e], [-a, e - c], [-a, -e + c], [-a + c, -e]][k % 8]; return [x + q[0], y, z + q[1]];
  };
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < 8; k++) b.quad(C(i, k), P(rings[i], k), P(rings[i + 1], k), P(rings[i + 1], k + 1), P(rings[i], k + 1)); // k: 7 = 前、1 = 右、3 = 後ろ、5 = 左
  for (const i of [0, rings.length - 1]) for (let k = 1; k < 7; k++) b.tri(C(i ? i - 1 : 0, 8), P(rings[i], 0), P(rings[i], k), P(rings[i], k + 1));
}
/** 顔に付ける丸い板。z 向き dir（前 -1）へ少しふくらむ */
export function disc(b, col, x, y, z, rx, ry = rx, thick = 0.03, dir = -1, n = 8) {
  const c = new THREE.Color(col), p = (k, q, o) => { const a = ((k + 0.5) / n) * TAU; return [x + cos(a) * rx * q, y + sin(a) * ry * q, z + dir * o]; };
  for (let k = 0; k < n; k++) { b.quad(c, p(k, 1, 0), p(k + 1, 1, 0), p(k + 1, 0.86, thick), p(k, 0.86, thick)); b.tri(c, [x, y, z + dir * thick], p(k, 0.86, thick), p(k + 1, 0.86, thick)); }
}
/** 点をつなぐ太い線（笑った目・への字口）。xy の平面に描く */
export function stroke(b, col, pts, w, z) {
  const c = new THREE.Color(col); for (let i = 0; i < pts.length - 1; i++) { const [x, y] = pts[i], [X, Y] = pts[i + 1], l = Math.hypot(X - x, Y - y), a = -(Y - y) / l * w / 2, e = (X - x) / l * w / 2, u = (X - x) / l * w * 0.2, v = (Y - y) / l * w * 0.2; b.quad(c, [x + a - u, y + e - v, z], [x - a - u, y - e - v, z], [X - a + u, Y - e + v, z], [X + a + u, Y + e + v, z]); }
}
export const arc = (x, y, rx, ry, a0, a1, n = 5) => Array.from({ length: n + 1 }, (_, i) => { const a = a0 + (a1 - a0) * i / n; return [x + cos(a) * rx, y + sin(a) * ry]; });
/** 横幅のある帯（肩ベルト・ふた）。pts = [[x,y,z], …]、w = 幅 */
const strap = (b, col, pts, w) => { for (let i = 0; i < pts.length - 1; i++) { const [x, y, z] = pts[i], [X, Y, Z] = pts[i + 1]; b.quad(V(col[i % col.length]), [x - w / 2, y, z], [x + w / 2, y, z], [X + w / 2, Y, Z], [X - w / 2, Y, Z]); } };

export const SKIN = '#f0b98d', SHADE = '#d99a70', HAIR = '#2c2a33';
const SHIRT = '#f7f8fb', FOLD = '#d5dbe6', NAVY = '#34456b', DARK = '#26304c', INK = '#1d1a22', PINK = '#ff9d8c', STEEL = '#d3dbe4', DEEP = '#8a96a5';
const SIDES = [-1, 1];

// ---- 形 ----
const HIP = 0.74, KNEE = 0.34, ELBOW = 0.27; // 腰の高さ・もも・上腕の長さ
/** ランドセルのふた。側面から見た線 pts=[y,z] にそった板。縁は暗く、内がわに白い縫い目 */
function lid(b, pts, W) {
  const E = 0.065, S = 0.016, T = 0.035;
  for (let i = 0; i < pts.length - 1; i++) {
    const [y, z] = pts[i], [Y, Z] = pts[i + 1], w = W[i], X = W[i + 1], q = (g, a, c, A, C) => b.body.quad(V(g), [a, y, z], [c, y, z], [C, Y, Z], [A, Y, Z]);
    q(1, -w + E + S, w - E - S, -X + E + S, X - E - S);
    for (const s of SIDES) { q(0.62, s * w, s * (w - E), s * X, s * (X - E)); q(1.28, s * (w - E), s * (w - E - S), s * (X - E), s * (X - E - S)); b.body.quad(V(0.45), [s * w, y, z], [s * w, y - T * (i < 3 ? 1 : 0), z - T], [s * X, Y - T * (i < 3 ? 1 : 0), Z - T], [s * X, Y, Z]); }
    b.fix.quad(new THREE.Color('#e9cfa6'), [-w + 0.02, y - 0.012, z - 0.014], [w - 0.02, y - 0.012, z - 0.014], [X - 0.02, Y - 0.012, Z - 0.014], [-X + 0.02, Y - 0.012, Z - 0.014]);
  }
}
const spawn = rig((part) => {
  part('root', null, [0, 0, 0]);
  part('hip', 'root', [0, HIP, 0], (b) => {
    loft(b.fix, (i, k) => (k % 4 === 2 ? DARK : NAVY), [[-0.13, 0.42, 0.32], [0.02, 0.56, 0.42], [0.13, 0.53, 0.4]]);
    loft(b.fix, (i, k) => (k % 2 ? SHIRT : FOLD), [[0.1, 0.55, 0.42], [0.36, 0.56, 0.43], [0.54, 0.6, 0.4], [0.63, 0.34, 0.28]]);
    for (const s of SIDES) { // 襟・肩ベルト
      b.fix.tri(new THREE.Color('#ffffff'), [0, 0.6, -0.2], [s * 0.2, 0.62, -0.16], [s * 0.13, 0.47, -0.235]);
      strap(b.body, [0.8, 0.95, 0.95, 0.8, 0.6], [[s * 0.2, 0.55, 0.23], [s * 0.2, 0.645, 0.08], [s * 0.2, 0.635, -0.1], [s * 0.205, 0.5, -0.235], [s * 0.22, 0.2, -0.25], [s * 0.285, 0.08, -0.12], [s * 0.3, 0.02, 0.22]], 0.13);
      box(b.fix, STEEL, 0.15, 0.05, 0.02, s * 0.215, 0.27, -0.255);
    }
    box(b.fix, '#ffd84a', 0.12, 0.08, 0.02, -0.06, 0.38, -0.225); // 名札
  });
  part('pinch', 'hip', [0, 0.6, 0.16], (b) => loft(b.fix, (i, k) => (k % 2 ? SHIRT : FOLD), [[-0.06, 0.4, 0.16], [0.14, 0.2, 0.12, 0.05], [0.42, 0.08, 0.06, 0.1]])); // つままれた襟
  // ランドセル
  part('bag', 'hip', [0, 0.56, 0.2], (b) => {
    loft(b.body, (i, k) => V(k % 4 === 1 ? 0.72 : k % 2 ? 0.86 : 0.6), [[-0.68, 0.74, 0.4, 0.2], [-0.62, 0.82, 0.42, 0.2], [-0.02, 0.82, 0.4, 0.2]], 0.14);
    for (const s of SIDES) { box(b.fix, STEEL, 0.03, 0.09, 0.09, s * 0.425, -0.12, 0.2, [0.78, 0, 0]); box(b.body, V(0.45), 0.02, 0.5, 0.05, s * 0.418, -0.34, 0.36); }
    box(b.fix, '#7fb4e8', 0.66, 0.1, 0.07, 0, 0.01, 0.12); box(b.fix, '#f5efe0', 0.62, 0.12, 0.05, 0.02, 0.01, 0.2); box(b.fix, '#ffd27a', 0.64, 0.09, 0.07, -0.01, 0.01, 0.27); // ノート
  });
  part('test', 'bag', [0.24, 0.02, 0.3], (b) => { // かくした0点のテストが、はみ出ている
    b.fix.quad(new THREE.Color('#ffffff'), [-0.14, -0.1, 0], [0.14, -0.1, 0], [0.14, 0.36, 0], [-0.14, 0.36, 0]);
    stroke(b.fix, '#ef3b34', arc(0, 0.23, 0.065, 0.09, 0, TAU, 8), 0.03, 0.006);
  });
  part('lid', 'bag', [0, 0.05, 0], (b) => lid(b, [[0.02, -0.01], [0.1, 0.1], [0.11, 0.28], [0.04, 0.41], [-0.08, 0.45], [-0.36, 0.46]], [0.43, 0.44, 0.44, 0.44, 0.44, 0.44]));
  part('tip', 'lid', [0, -0.36, 0.46], (b) => {
    lid(b, [[0, 0], [-0.2, -0.005], [-0.29, -0.015], [-0.34, -0.03]], [0.44, 0.44, 0.4, 0.28]);
    box(b.body, V(0.5), 0.15, 0.24, 0.03, 0, -0.3, 0.005); box(b.fix, STEEL, 0.21, 0.1, 0.05, 0, -0.27, 0.02); box(b.fix, DEEP, 0.07, 0.13, 0.05, 0, -0.27, 0.04); // 留め具
    for (const s of SIDES) b.fix.add(new THREE.OctahedronGeometry(0.035), STEEL, [s * 0.33, -0.22, 0]);
  });
  part('pouch', 'bag', [-0.45, -0.14, 0.2], (b) => { // 給食袋
    for (const z of [-0.03, 0.03]) box(b.fix, '#ffffff', 0.02, 0.18, 0.02, -0.03, -0.07, z, [z * 6, 0, -0.25]);
    loft(b.fix, (i, k) => (i === 2 ? '#ffffff' : (i + k) % 2 ? '#8fc3ea' : '#eef6fc'), [[-0.47, 0.14, 0.2, 0, -0.08], [-0.38, 0.22, 0.32, 0, -0.08], [-0.22, 0.18, 0.28, 0, -0.07], [-0.15, 0.07, 0.1, 0, -0.06], [-0.1, 0.13, 0.17, 0, -0.06]], 0.26);
  });
  part('flute', 'bag', [0.45, -0.06, 0.24], (b) => { // 笛の袋
    box(b.fix, '#ffffff', 0.02, 0.12, 0.02, 0.02, -0.04, 0);
    loft(b.fix, (i, k) => (i === 1 ? '#f4e7c8' : k % 2 ? '#7a6bb0' : '#65589a'), [[-0.68, 0.08, 0.08, 0, 0.05], [-0.2, 0.12, 0.12, 0, 0.05], [-0.15, 0.12, 0.12, 0, 0.05], [-0.07, 0.09, 0.09, 0, 0.05]], 0.24);
  });
  // 頭
  part('head', 'hip', [0, 0.6, 0], (b) => {
    loft(b.fix, (i, k) => (i === 0 ? SHADE : k % 2 ? SKIN : '#e9af82'), [[0, 0.46, 0.44], [0.13, 0.8, 0.72], [0.42, 0.86, 0.78], [0.62, 0.76, 0.7]], 0.25);
    loft(b.fix, (i, k) => (k % 2 ? HAIR : '#3a3743'), [[0.08, 0.62, 0.2, 0.28], [0.18, 0.84, 0.46, 0.2], [0.44, 0.9, 0.62, 0.13], [0.5, 0.8, 0.56, 0.12]], 0.24);
    for (const s of SIDES) { ball(b.fix, SKIN, s * 0.44, 0.27, -0.03, 0.07, 0.1, 0.08, [5, 4]); b.fix.tri(new THREE.Color(HAIR), [s * 0.45, 0.5, -0.22], [s * 0.45, 0.5, 0.02], [s * 0.45, 0.24, -0.14]); b.fix.tri(new THREE.Color(HAIR), [s * 0.02, 0.53, -0.4], [s * 0.36, 0.5, -0.385], [s * 0.16, 0.45, -0.41]); b.fix.tri(new THREE.Color(HAIR), [s * 0.08, 0.12, 0.38], [s * 0.3, 0.14, 0.36], [s * 0.22, 0, 0.42]); }
    box(b.fix, SHADE, 0.07, 0.06, 0.07, 0, 0.23, -0.4);
  });
  part('hat', 'head', [0, 0.53, 0.02], (b) => {
    const r = 9, P = (k, R, y) => { const a = (k / r) * TAU; return [sin(a) * R * 1.02, y, cos(a) * R]; }, ring = (R, y, S, Y, g, h = g) => { for (let k = 0; k < r; k++) b.roof.quad(V(k % 2 ? g : h), P(k, R, y), P(k + 1, R, y), P(k + 1, S, Y), P(k, S, Y)); };
    ring(0.63, -0.05, 0.45, 0.02, 0.94, 0.86); ring(0.63, -0.05, 0.62, -0.085, 0.55); ring(0.62, -0.085, 0.42, -0.01, 0.6); // つば
    ring(0.455, 0.02, 0.45, 0.11, 0.5); ring(0.45, 0.11, 0.38, 0.28, 1, 0.9); ring(0.38, 0.28, 0.2, 0.385, 1.06, 0.97); ring(0.2, 0.385, 0, 0.41, 1.1, 1.02);
    b.roof.add(new THREE.OctahedronGeometry(0.06), V(0.6), [0, 0.42, 0]);
  });
  // 顔（前は -Z）
  const F = -0.4;
  part('eyes', 'head', [0, 0.31, F], (b) => { for (const s of SIDES) disc(b.fix, '#ffffff', s * 0.19, 0, 0, 0.135, 0.15, 0.03); });
  part('pupils', 'eyes', [0, 0, -0.033], (b) => { for (const s of SIDES) { disc(b.fix, INK, s * 0.175, 0, 0, 0.082, 0.1, 0.012); disc(b.fix, '#ffffff', s * 0.175 + 0.03, 0.04, -0.014, 0.028, 0.028, 0.004, -1, 5); } });
  part('happy', 'head', [0, 0.29, F - 0.03], (b) => { for (const s of SIDES) stroke(b.fix, INK, arc(s * 0.19, -0.03, 0.1, 0.1, 0.15, Math.PI - 0.15, 4), 0.045, 0); });
  for (const s of SIDES) {
    part(s < 0 ? 'browL' : 'browR', 'head', [s * 0.19, 0.49, F - 0.035], (b) => box(b.fix, HAIR, 0.17, 0.045, 0.03, 0, 0, 0));
    part(s < 0 ? 'cheekL' : 'cheekR', 'head', [s * 0.31, 0.155, F + 0.05], (b) => disc(b.fix, PINK, 0, 0, 0, 0.085, 0.06, 0.035));
  }
  part('smile', 'head', [0, 0.15, F - 0.012], (b) => { const m = arc(0, 0, 0.13, 0.13, Math.PI, TAU, 6), c = new THREE.Color('#8c2a2f'); for (let i = 0; i < 6; i++) b.fix.tri(c, [0, 0, 0], [...m[i], 0], [...m[i + 1], 0]); box(b.fix, '#ffffff', 0.2, 0.035, 0.012, 0, -0.018, -0.004); disc(b.fix, '#ff7d7d', 0, -0.085, -0.002, 0.06, 0.03, 0.006, -1, 6); });
  part('gasp', 'head', [0, 0.11, F - 0.01], (b) => { disc(b.fix, '#8c2a2f', 0, 0, 0, 0.085, 0.105, 0.012); disc(b.fix, '#ff7d7d', 0, -0.045, -0.013, 0.05, 0.035, 0.004, -1, 6); });
  part('sad', 'head', [0, 0.125, F - 0.02], (b) => stroke(b.fix, '#8c2a2f', [[-0.1, -0.03], [-0.05, 0.025], [0, 0], [0.05, 0.025], [0.1, -0.03]], 0.035, 0));
  part('rice', 'head', [0, 0, 0], (b) => { for (const [x, y, r] of [[-0.35, 0.2, 0.5], [-0.27, 0.12, -0.4], [0.33, 0.16, 0.2], [0.14, 0.04, 1.2]]) b.fix.add(new THREE.OctahedronGeometry(0.045), '#ffffff', [x, y, F - 0.02], [0, 0, r], [0.75, 1.25, 0.6]); });
  const drop = (b) => { b.fix.add(new THREE.OctahedronGeometry(0.06), '#8fd8ff', [0, 0, 0], [0, 0, 0], [0.8, 1.35, 0.8]); };
  part('dropL', 'head', [-0.45, 0.5, -0.2], drop); part('dropR', 'head', [0.45, 0.5, -0.2], drop);
  // 校長先生の七三のカツラ。帽子の上に乗る
  part('wig', 'hat', [0, 0.1, 0], (b) => {
    const k0 = '#17151c', k1 = '#2a2733', k2 = '#6d6a84', hair = (i, k) => (i === 2 && k % 4 < 3 && k !== 0 ? k2 : k % 2 ? k0 : k1); // k2 = つや
    loft(b.fix, (i, k) => (k % 2 ? k0 : k1), [[-0.12, 1.0, 1.0], [0.02, 1.14, 1.12], [0.2, 1.02, 1.0]], 0.27); // 全体（下のふちは1本につながる）
    loft(b.fix, hair, [[0.08, 0.8, 1.12, 0, 0.18], [0.22, 0.76, 1.02, 0, 0.17], [0.3, 0.7, 0.92, 0, 0.16], [0.37, 0.6, 0.78, 0, 0.14], [0.47, 0.34, 0.5, 0, 0.1]], 0.28); // 七
    loft(b.fix, hair, [[0.06, 0.4, 1.08, 0, -0.36], [0.18, 0.36, 0.98, 0, -0.33], [0.25, 0.32, 0.86, 0, -0.32], [0.31, 0.26, 0.72, 0, -0.31], [0.36, 0.14, 0.5, 0, -0.3]], 0.28); // 三
    box(b.fix, '#f5cfa8', 0.07, 0.1, 0.92, -0.17, 0.24, 0);  // 分け目
    box(b.fix, k0, 0.46, 0.13, 0.14, 0.1, 0.14, -0.55, [0, 0, -0.35]); // 前髪
    for (const s of SIDES) box(b.fix, k0, 0.07, 0.24, 0.16, s * 0.53, -0.12, -0.1);
  });
  // 手足
  for (const s of SIDES) {
    const n = s < 0 ? 'L' : 'R';
    part('arm' + n, 'hip', [s * 0.32, 0.53, 0], (b) => { tube(b.fix, SHIRT, 0.125, 0.12, -0.17, 0.05); tube(b.fix, FOLD, 0.13, 0.13, -0.19, -0.16); tube(b.fix, SKIN, 0.075, 0.08, -ELBOW - 0.02, -0.17); });
    part('fore' + n, 'arm' + n, [0, -ELBOW, 0], (b) => { tube(b.fix, SKIN, 0.065, 0.078, -0.22, 0.03); ball(b.fix, SKIN, 0, -0.29, 0, 0.115, 0.12, 0.115, [6, 4]); });
    part('bucket' + n, 'fore' + n, [0, -0.31, 0], (b) => { // 水の入ったバケツ
      b.fix.add(new THREE.TorusGeometry(0.2, 0.018, 3, 6, Math.PI), DEEP, [0, -0.2, 0], [0, Math.PI / 2, 0]);
      b.fix.add(new THREE.CylinderGeometry(0.21, 0.155, 0.32, 8, 1, true), (f) => (f % 4 < 2 ? '#8fb7d6' : '#7aa5c8'), [0, -0.36, 0]); b.fix.add(new THREE.CylinderGeometry(0.225, 0.225, 0.04, 8, 1, true), '#c7dcec', [0, -0.2, 0]);
      b.fix.add(new THREE.CircleGeometry(0.2, 8).rotateX(-Math.PI / 2), '#4fc3f7', [0, -0.215, 0]); b.fix.add(new THREE.CircleGeometry(0.155, 8).rotateX(Math.PI / 2), '#5f86a6', [0, -0.52, 0]);
    });
    part('leg' + n, 'hip', [s * 0.145, -0.04, 0], (b) => { tube(b.fix, NAVY, 0.155, 0.16, -0.25, 0.04); tube(b.fix, SKIN, 0.085, 0.1, -KNEE - 0.02, -0.24); });
    part('shin' + n, 'leg' + n, [0, -KNEE, 0], (b) => {
      tube(b.fix, SKIN, 0.075, 0.088, -0.13, 0.03); tube(b.fix, '#ffffff', 0.082, 0.09, -0.27, -0.11); if (s > 0) box(b.fix, '#f7e3b8', 0.13, 0.05, 0.02, 0, 0, -0.085, [0, 0, 0.5]); // ひざのばんそうこう
      loft(b.wheels, (i, k) => V(k === 7 ? 1.12 : k % 2 ? 1 : 0.8), [[-0.325, 0.23, 0.42, -0.07], [-0.26, 0.23, 0.42, -0.07], [-0.19, 0.17, 0.24, 0]], 0.22); loft(b.fix, '#ffffff', [[-0.36, 0.25, 0.45, -0.07], [-0.32, 0.25, 0.45, -0.07]], 0.22);
    });
  }
});

// ---- 動き ----
const STEP = 2.6; // 1歩で進む長さ（m）
const KEYS = ['y', 'yaw', 'rx', 'ry', 'rz', 'legL', 'legR', 'kneeL', 'kneeR', 'armL', 'armR', 'outL', 'outR', 'elbowL', 'elbowR', 'hx', 'hy', 'hz', 'lid', 'tip', 'bagX', 'swing', 'swingZ', 'brow', 'browY'];
const NONE = {};
export function createKid() {
  const group = new THREE.Group(), chassis = new THREE.Group(); group.add(chassis); // 傾きは、外から chassis にも付けられる
  const paint = { body: new THREE.Color('#e8432e'), roof: new THREE.Color('#ffd84a'), wheels: new THREE.Color('#ffffff') };
  const { mesh, bone: B } = spawn(rigMaterial(paint)); chassis.add(mesh);
  const P = {}; let phase = 0, w = 1;
  const to = (k, v) => { P[k] += (v - P[k]) * w; };           // いまの重さ w で、姿勢を混ぜる
  const both = (k, v) => { to(k + 'L', v); to(k + 'R', v); };
  const show = (b, on, s = 1) => { b.scale.setScalar(on ? s : 0.0001); };

  function apply(o) {
    const t = o.time || 0, air = ease((o.air || 0) * 4), vy = o.vy || 0, slip = o.slip ?? -1, dash = clamp(o.dash || 0), lean = o.lean || 0, crash = ease(o.crash || 0), { caught, idle, wig } = o;
    for (const k of KEYS) P[k] = 0;
    // 走る：足と腕を大きく回し、体が弾む
    const s = sin(phase), c = cos(phase), flip = sin(phase * 2 - 0.9);
    w = 1; P.y = 0.15 * abs(s) - 0.03; P.rx = -0.2; P.ry = s * 0.2; P.rz = -lean * 0.42;
    P.legL = 0.3 + s * 1.12; P.legR = 0.3 - s * 1.12; P.kneeL = -0.22 - 1.45 * max(0, c); P.kneeR = -0.22 - 1.45 * max(0, -c);
    P.armL = -0.1 - s * 1.35; P.armR = -0.1 + s * 1.35; P.outL = 0.3 + 0.12 * c; P.outR = 0.3 - 0.12 * c; P.elbowL = 1.5 - 0.5 * s; P.elbowR = 1.5 + 0.5 * s;
    P.hx = 0.14 + 0.06 * flip; P.hy = -s * 0.14; P.hz = -lean * 0.25; P.lid = 0.09 + 0.3 * max(0, flip); P.tip = 0.12 - 0.3 * sin(phase * 2 - 2); P.bagX = 0.07 * flip; P.swing = 0.7 * sin(phase - 0.6); P.swingZ = 0.25 + 0.25 * flip;
    if (dash) { // ごはんパワー：両腕を後ろへ伸ばして、つっこむ
      w = dash; to('rx', -0.5); both('arm', -1.25 + 0.08 * sin(t * 38)); both('out', 0.8); both('elbow', 0.05); to('hx', 0.42); to('hy', 0); to('ry', s * 0.1); to('lid', 0.5 + 0.12 * sin(t * 31)); to('tip', 0.35 + 0.2 * sin(t * 31 - 1)); to('swing', 1.0 + 0.2 * sin(t * 27)); to('brow', -0.35); to('browY', -0.03);
    }
    if (idle) { // その場で足ぶみ。時々こちらへ手を振る
      const a = t * 5.2, q = sin(a), k = t % 4.4, wave = ease(k / 0.25) * ease((1.9 - k) / 0.3); let g = (Math.PI - group.rotation.y) % TAU; if (g > Math.PI) g -= TAU; if (g < -Math.PI) g += TAU; // カメラ（+Z）のほうへ顔を向ける角度
      const look = clamp(g, -0.75, 0.75) * ease((2.5 - abs(g)) / 0.6);
      w = 1; for (const n of KEYS) P[n] = 0;
      P.y = 0.045 * abs(cos(a)); P.rz = 0.045 * q; P.legL = 0.85 * max(0, q); P.legR = 0.85 * max(0, -q); P.kneeL = -1.25 * max(0, q); P.kneeR = -1.25 * max(0, -q); P.armL = -0.55 * q; P.armR = 0.55 * q; P.outL = P.outR = 0.22; P.elbowL = P.elbowR = 0.55; P.hy = look * 0.7; P.hz = -0.05 * q; P.lid = 0.05 + 0.08 * max(0, cos(a * 2)); P.swing = 0.22 * q; P.swingZ = 0.12;
      w = wave; to('armR', 0.15); to('outR', 2.25 + 0.32 * sin(t * 13)); to('elbowR', 0.25); to('hy', look); to('hz', 0.16); to('rz', 0.07);
    }
    if (air) { // 両手を上げてジャンプ。上りは片ひざを上げ、下りは足を前へ
      const up = clamp(vy / 7, -1, 1), f = sin(t * 24);
      w = air; to('y', 0); to('ry', 0.06 * f); to('rx', 0.02 + 0.12 * -up); to('legL', 1.15 + 0.35 * up); to('legR', 0.35 - 0.85 * up); to('kneeL', -1.0 - 0.6 * up); to('kneeR', -0.65 - 0.45 * up);
      to('armL', 0.15); to('armR', 0.15); to('outL', 2.16 + 0.14 * f); to('outR', 2.16 - 0.14 * f); both('elbow', 0.12); to('hx', 0.16 + 0.12 * up); to('lid', 0.55 - 0.45 * up); to('tip', 0.25 - 0.3 * up); to('bagX', 0.1 - 0.1 * up); to('swing', 0.2 * f); to('swingZ', 1.0 - 0.7 * up);
    }
    const down = slip >= 0 ? ease(slip / 0.13) * ease((1 - slip) / 0.24) : 0;
    if (slip >= 0) { // つるっ：足が上がり、尻もちで回りながら滑って、最後に立つ
      const f = t * 17, pop = sin(Math.PI * clamp(slip / 0.26)), k = clamp((slip - 0.06) / 0.8);
      w = down; to('y', -0.4 + 0.62 * pop); to('rx', 0.3 + 0.75 * pop); to('ry', 0); to('rz', 0.16 * sin(slip * 14)); to('legL', 1.35 + 0.3 * sin(f)); to('legR', 1.35 - 0.3 * sin(f)); to('kneeL', -0.25 - 0.25 * sin(f)); to('kneeR', -0.25 + 0.25 * sin(f));
      to('armL', 0.3 + 0.4 * sin(f)); to('armR', 0.3 - 0.4 * sin(f)); to('outL', 1.9 + 0.5 * cos(f)); to('outR', 1.9 - 0.5 * cos(f)); both('elbow', 0.2); to('hx', -0.12); to('hz', 0.2 * sin(f * 0.6)); to('lid', 0.25 + 0.5 * pop); to('tip', 0.1); to('swingZ', 0.8); to('browY', 0.05);
      P.yaw = TAU * 2 * (1 - (1 - k) ** 1.8);
    }
    if (crash) { // えり首を持ち上げられて、足をバタバタ。ぐるりとこちらを向く
      const f = t * 15, g = sin(t * 5);
      w = crash; to('y', 0.62 + 0.05 * g); to('yaw', 2.35 + 0.45 * sin(t * 2.1)); to('rx', -0.12 + 0.08 * g); to('ry', 0); to('rz', 0.13 * sin(t * 3.7)); to('legL', 0.25 + 1.05 * sin(f)); to('legR', 0.25 - 1.05 * sin(f)); to('kneeL', -0.6 - 0.5 * cos(f)); to('kneeR', -0.6 + 0.5 * cos(f));
      to('armL', 0.5 * cos(f)); to('armR', -0.5 * cos(f)); to('outL', 1.35 + 0.5 * sin(f)); to('outR', 1.35 - 0.5 * sin(f)); both('elbow', 0.35); to('hx', -0.1); to('hy', 0.25 * sin(t * 6)); to('lid', 0.12); to('swing', 0.35 * g); to('swingZ', 0.3); to('brow', 0.35); to('browY', 0.05);
    }
    if (caught) { // 廊下に立たされる。両手に水の入ったバケツ
      const g = sin(t * 1.7), q = sin(t * 23) * (0.4 + 0.6 * max(0, sin(t * 0.9)));
      w = 1; for (const n of KEYS) P[n] = 0;
      P.yaw = Math.PI - 0.42; P.y = -0.035 + 0.012 * g; P.rx = -0.05; P.rz = 0.025 * sin(t * 0.8) + 0.006 * q; P.legL = 0.24; P.legR = 0.2; P.kneeL = -0.46 + 0.02 * q; P.kneeR = -0.4 - 0.02 * q; P.outL = 0.36 + 0.012 * q; P.outR = 0.36 - 0.012 * q; P.hx = 0.16 - 0.05 * g; P.hz = 0.12; P.hy = 0.1 * sin(t * 0.6); P.swing = 0.05 * g; P.swingZ = 0.08; P.brow = 0.5; P.browY = -0.005;
    }
    // 骨へ
    B.root.position.y = 0; B.root.rotation.y = P.yaw; B.hip.position.y = HIP + P.y; B.hip.rotation.set(P.rx, P.ry, P.rz);
    for (const [n, k] of [['L', -1], ['R', 1]]) { B['leg' + n].rotation.set(P['leg' + n], 0, k * (0.03 + down * 0.3)); B['shin' + n].rotation.x = P['knee' + n]; B['arm' + n].rotation.set(P['arm' + n], 0, k * P['out' + n]); B['fore' + n].rotation.x = P['elbow' + n]; }
    B.head.rotation.set(P.hx, P.hy, P.hz); B.hat.rotation.x = caught || crash > 0.1 ? 0.36 : 0.13; B.hat.position.y = 0.53 + 0.07 * air * clamp(-vy / 7) + 0.05 * P.lid;
    B.bag.rotation.set(P.bagX, 0, 0); B.lid.rotation.x = -P.lid; B.tip.rotation.x = -P.tip; B.test.rotation.z = -0.14 + 0.3 * P.swing * 0.3; B.test.position.y = 0.02 + 0.12 * min(1, P.lid * 1.6);
    B.pouch.rotation.set(P.swing, 0, -P.swingZ); B.flute.rotation.set(-0.12 + P.swing * 0.7, 0, P.swingZ * 0.8);
    // 顔
    const waving = idle && t % 4.4 < 2 && t % 4.4 > 0.15, shock = slip >= 0 || crash > 0.1, blink = t % 3.1 < 0.11 && !shock;
    show(B.eyes, !waving); show(B.happy, waving); B.eyes.scale.y *= blink ? 0.12 : shock ? 1.12 : 1; B.pupils.scale.setScalar(shock ? 0.62 : 1);
    B.pupils.position.set(caught ? 0.02 * sin(t * 0.6) : 0, caught ? -0.045 : shock ? 0.01 * sin(t * 30) : 0, -0.033);
    show(B.smile, !shock && !caught && dash < 0.5); show(B.gasp, shock || (dash >= 0.5 && !caught), shock ? 1.25 : 0.55 + 0.2 * sin(t * 16)); show(B.sad, !!caught);
    if (idle && !waving) B.smile.scale.set(0.75, 0.6, 1);
    const puff = 1 + dash * (0.7 + 0.15 * sin(t * 16)); B.cheekL.scale.set(puff, puff, 1 + dash * 1.6); B.cheekR.scale.set(puff, puff, 1 + dash * 1.6); show(B.rice, dash > 0.2);
    for (const [n, k] of [['L', -1], ['R', 1]]) {
      B['brow' + n].rotation.z = -k * P.brow; B['brow' + n].position.y = 0.49 + P.browY;
      const d = B['drop' + n], q = (t * (caught ? 0.55 : 2.2) + (k > 0 ? 0.5 : 0)) % 1; show(d, shock || caught, caught ? min(1, q * 4) * 0.9 : 1.1 * (1 - q)); // 冷や汗・涙
      if (caught) d.position.set(k * 0.23, 0.2 - q * q * 0.5, -0.46); else d.position.set(k * (0.5 + q * 0.4), 0.45 + q * 0.5 - q * q * 0.35, -0.2);
      const u = B['bucket' + n]; show(u, !!caught); u.rotation.set(0.05 * sin(t * 1.7 + k), 0, -k * P['out' + n] * 0.96);
    }
    show(B.pinch, crash > 0.05, max(0.01, crash)); show(B.wig, !!wig, 0.88); B.wig.rotation.set(-0.06 + 0.06 * flip, 0.1, -0.24 + 0.05 * sin(phase * 2)); B.wig.position.set(0.09, 0.1 + 0.03 * max(0, flip), 0);
  }
  apply(NONE);
  return {
    group, chassis,
    setPaint(p) { for (const k in paint) if (p?.[k]) paint[k].set(p[k]); },
    roll(distance) { phase = (phase + (distance / STEP) * Math.PI) % (TAU * 60); },
    pose(o = NONE) { apply(o); },
  };
}
