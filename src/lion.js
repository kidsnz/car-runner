import * as THREE from 'three';

// ライオンのぬいぐるみ。写真から寸法を取った。高さは約1.8、足もとが y=0、正面は +Z。
// 作り方：丸い形をなめらかにつないだ1つの体 → 表面にタオル地の粒 → たてがみの房 → 目・刺しゅう・糸

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HEAD = [0, 1.39, 0.17], MUZZLE = [0, 1.255, 0.545];
const COLORS = { body: '#c4a873', face: '#cfb57f', muzzle: '#b8a596', bridge: '#c98a45', nose: '#1b1a1b', mane: '#70482a' };

// --- 形（内側が負の距離） ---
const smin = (a, b, k) => { const h = Math.max(0, k - Math.abs(a - b)) / k; return Math.min(a, b) - h * h * k * 0.25; };
const ball = (x, y, z, [cx, cy, cz], [rx, ry, rz]) => {
  const a = (x - cx) / rx, b = (y - cy) / ry, c = (z - cz) / rz, k0 = Math.hypot(a, b, c);
  const k1 = Math.hypot(a / rx, b / ry, c / rz);
  return k1 ? k0 * (k0 - 1) / k1 : -Math.min(rx, ry, rz);
};
const limb = (x, y, z, a, b, ra, rb) => {
  const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2], px = x - a[0], py = y - a[1], pz = z - a[2];
  const t = Math.min(1, Math.max(0, (px * bx + py * by + pz * bz) / (bx * bx + by * by + bz * bz)));
  return Math.hypot(px - bx * t, py - by * t, pz - bz * t) - (ra + (rb - ra) * t);
};
const TAIL = [[0, 0.3, -0.42], [0.03, 0.17, -0.62], [0.1, 0.075, -0.82]];
function headDist(x, y, z) {
  const skull = ball(x, y, z, HEAD, [0.36, 0.375, 0.37]);
  const snout = ball(x, y, z, MUZZLE, [0.24, 0.215, 0.255]);
  const ridge = limb(x, y, z, [0, 1.47, 0.42], [0, 1.365, 0.68], 0.11, 0.1); // 鼻すじ
  return smin(smin(skull, snout, 0.1), ridge, 0.1);
}
function torsoDist(x, y, z, arms = false) {
  const ax = Math.abs(x);
  let d = limb(x, y, z, [0, 0.95, 0.08], [0, 0.42, -0.13], 0.205, 0.33);
  d = smin(d, ball(x, y, z, [0, 0.34, -0.14], [0.36, 0.33, 0.34]), 0.1);
  if (arms) d = smin(d, limb(ax, y, z, [0.17, 0.72, 0.15], [0.29, 0.17, 0.47], 0.135, 0.142), 0.035);  // 前足
  d = smin(d, limb(ax, y, z, [0.25, 0.27, -0.13], [0.42, 0.14, 0.2], 0.225, 0.135), 0.03);     // 後ろ足
  return d;
}
const tailDist = (x, y, z) => smin(limb(x, y, z, TAIL[0], TAIL[1], 0.052, 0.048), limb(x, y, z, TAIL[1], TAIL[2], 0.048, 0.044), 0.02);
function withEars(d, x, y, z) {
  const ax = Math.abs(x);
  // 耳：頭の横の上に、薄く立つ
  const ex = ax - 0.345, ey = y - 1.6, c = Math.cos(0.45), s = Math.sin(0.45);
  return smin(d, ball(ex * c - ey * s, ex * s + ey * c, z - 0.03, [0, 0, 0], [0.05, 0.15, 0.1]), 0.02);
}
const skullDist = (x, y, z) => withEars(headDist(x, y, z), x, y, z);
const dist = (x, y, z) => withEars(smin(smin(torsoDist(x, y, z, true), tailDist(x, y, z), 0.04), headDist(x, y, z), 0.05), x, y, z);
const E = 0.004;
const normalOf = (dist) => (p) => V(
  dist(p.x + E, p.y, p.z) - dist(p.x - E, p.y, p.z),
  dist(p.x, p.y + E, p.z) - dist(p.x, p.y - E, p.z),
  dist(p.x, p.y, p.z + E) - dist(p.x, p.y, p.z - E),
).normalize();

// --- 布の色分け ---
function partAt({ x, y, z }) {
  const ax = Math.abs(x);
  if (z < TAIL[2][2] + 0.06) return 'mane';
  if (Math.hypot((ax - 0.35) / 0.12, (y - 1.62) / 0.16, (z - 0.03) / 0.12) < 1 && ax > 0.315 + Math.max(0, 1.6 - y) * 0.4) return 'face'; // 耳
  if (headDist(x, y, z) > 0.03 || y < 0.98) return 'body';
  // 鼻：上が広い逆三角
  const up = (y - 1.245) / 0.155;
  if (z > 0.66 && up > 0 && up < 1 && ax < 0.135 * Math.pow(up, 0.6) * (up > 0.88 ? 1 - (up - 0.88) * 1.6 : 1)) return 'nose';
  if (z > 0.42 && y >= 1.35 && ax < 0.15 * Math.sqrt(Math.max(0, 1 - ((y - 1.36) / 0.215) ** 2))) return 'bridge';
  if (z > 0.42 && Math.hypot(x / 0.27, (y - 1.235) / 0.235, (z - 0.58) / 0.27) < 1.02) return 'muzzle';
  // 顔の面と、たてがみの境目
  if (y < 1.1) return 'mane'; // あごの下にも回る
  const dx = x - HEAD[0], dy = y - HEAD[1], dz = z - HEAD[2];
  return (dz + dy * 0.1) / Math.hypot(dx, dy, dz) > 0.02 ? 'face' : 'mane';
}

// --- 面づくり（surface nets） ---
function skin(dist, cell, [lo, size]) {
  const n = size.map((s) => Math.ceil(s / cell) + 1);
  const at = (i, j, k) => i + n[0] * (j + n[1] * k);
  const f = new Float32Array(n[0] * n[1] * n[2]);
  for (let k = 0; k < n[2]; k++) for (let j = 0; j < n[1]; j++) for (let i = 0; i < n[0]; i++) {
    f[at(i, j, k)] = dist(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell);
  }
  const id = new Int32Array(f.length).fill(-1), pos = [], index = [];
  const edges = [];
  for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) edges.push([a, a | b]);
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    let c = 0, x = 0, y = 0, z = 0;
    for (const [a, b] of edges) {
      const fa = f[at(i + (a & 1), j + (a >> 1 & 1), k + (a >> 2))], fb = f[at(i + (b & 1), j + (b >> 1 & 1), k + (b >> 2))];
      if ((fa < 0) === (fb < 0)) continue;
      const t = fa / (fa - fb), mix = (s) => (a >> s & 1) + ((b >> s & 1) - (a >> s & 1)) * t;
      x += mix(0); y += mix(1); z += mix(2); c++;
    }
    if (!c) continue;
    id[at(i, j, k)] = pos.length / 3;
    pos.push(lo[0] + (i + x / c) * cell, lo[1] + (j + y / c) * cell, lo[2] + (k + z / c) * cell);
  }
  const step = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) {
    const inside = f[at(i, j, k)] < 0;
    for (let a = 0; a < 3; a++) {
      const s = step[a];
      if (inside === f[at(i + s[0], j + s[1], k + s[2])] < 0) continue;
      const u = step[(a + 1) % 3], v = step[(a + 2) % 3];
      const q = [at(i, j, k), at(i - u[0], j - u[1], k - u[2]), at(i - u[0] - v[0], j - u[1] - v[1], k - u[2] - v[2]), at(i - v[0], j - v[1], k - v[2])].map((e) => id[e]);
      if (!inside) q.reverse();
      index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  }
  return { pos, index };
}

function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 1つの部品を作る：なめらかな体 + タオル地の粒 + 縮れた房
// nubs = 粒の数、tufts = 房の数、grainSize = 粒の大きさ、light = ゲーム用の軽い作り
const WHOLE = [[-0.62, -0.04, -0.95], [1.24, 1.98, 1.85]];
function buildPart({ dist, partAt, box = WHOLE, cell, nubs, tufts, grainSize = 1, light = false, tuftSize = 1 }) {
  const group = new THREE.Group(), rnd = seeded(8), normalAt = normalOf(dist);
  const cloth = clothFor(light);
  const tint = Object.fromEntries(Object.entries(COLORS).map(([k, c]) => [k, new THREE.Color(c)]));

  // 体
  const { pos, index } = skin(dist, cell, box);
  const nor = [], col = [], p = V(), q = V(), c = new THREE.Color();
  for (let i = 0; i < pos.length; i += 3) {
    p.fromArray(pos, i);
    normalAt(p).toArray(nor, i);
    const part = partAt(p);
    c.copy(tint[part]).multiplyScalar(part === 'muzzle' || part === 'bridge' ? 0.95 : 0.8).toArray(col, i); // 粒のすき間は暗く
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(index);
  const body = new THREE.Mesh(geo, cloth({ vertexColors: true }));
  body.castShadow = body.receiveShadow = !light;
  group.add(body);

  // 表面から、面積に比例して点を拾う
  const area = [0], A = V(), B = V(), C = V();
  for (let i = 0; i < index.length; i += 3) {
    A.fromArray(pos, index[i] * 3); B.fromArray(pos, index[i + 1] * 3); C.fromArray(pos, index[i + 2] * 3);
    area.push(area.at(-1) + B.sub(A).cross(C.sub(A)).length() / 2);
  }
  const pick = () => {
    const w = rnd() * area.at(-1);
    let lo = 0, hi = area.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (area[m] <= w) lo = m; else hi = m; }
    let u = rnd(), v = rnd(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
    A.fromArray(pos, index[lo * 3] * 3); B.fromArray(pos, index[lo * 3 + 1] * 3); C.fromArray(pos, index[lo * 3 + 2] * 3);
    return V().copy(A).addScaledVector(B.sub(A), u).addScaledVector(C.sub(A), v);
  };
  const instances = (geometry, material, list) => {
    const mesh = new THREE.InstancedMesh(geometry, material, list.length);
    list.forEach(([m, color], i) => { mesh.setMatrixAt(i, m); mesh.setColorAt(i, color); });
    mesh.castShadow = mesh.receiveShadow = !light;
    mesh.frustumCulled = !light;
    group.add(mesh);
  };
  const turn = new THREE.Quaternion(), spin = new THREE.Quaternion(), UP = V(0, 1, 0);

  // タオル地の粒
  const grain = [];
  for (let i = 0; i < nubs; i++) {
    const at = pick(), part = partAt(at);
    if (part === 'mane') continue;
    const n = normalAt(at), fine = part === 'muzzle' || part === 'nose' || part === 'bridge' ? 0.62 : 1;
    turn.setFromUnitVectors(UP, n).multiply(spin.setFromAxisAngle(UP, rnd() * 6.3));
    const s = fine * grainSize * (0.75 + rnd() * 0.5);
    grain.push([
      new THREE.Matrix4().compose(at.addScaledVector(n, 0.003 * fine), turn, q.set(0.0125 * s, 0.0085 * s, 0.0075 * s)),
      tint[part].clone().multiplyScalar(0.86 + rnd() * 0.26),
    ]);
  }
  instances(light ? new THREE.OctahedronGeometry(1.12, 0) : new THREE.IcosahedronGeometry(1, 0), cloth(), grain);

  // たてがみとしっぽの先：くるっと縮れた房
  const shapes = Array.from({ length: 6 }, () => {
    const r = 0.3 + rnd() * 0.3, speed = 3.5 + rnd() * 3, from = rnd() * 6.3;
    const curve = new THREE.CatmullRomCurve3(Array.from({ length: 7 }, (_, i) => {
      const t = i / 6, a = from + t * speed;
      return V((Math.cos(a) - Math.cos(from)) * r, t * 1.1 - 0.1, (Math.sin(a) - Math.sin(from)) * r);
    }));
    return new THREE.TubeGeometry(curve, tuftSize > 1 ? 3 : light ? 5 : 9, light ? 0.2 : 0.14, light ? 3 : 4, false);
  });
  const locks = shapes.map(() => []);
  for (let i = 0, made = 0; made < tufts && i < tufts * 12; i++) {
    const at = pick();
    if (partAt(at) !== 'mane') continue;
    made++;
    const n = normalAt(at), tail = at.z < -0.7;
    const way = (tail ? V(0.15, 0.05, -1.02).sub(at) : n.clone().multiplyScalar(0.55).add(V(0, -0.45, -0.3)).add(V(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).multiplyScalar(1.3))).normalize();
    turn.setFromUnitVectors(UP, way).multiply(spin.setFromAxisAngle(UP, rnd() * 6.3));
    const fat = (light && !tail ? 1.7 : 1) * tuftSize, len = fat * (tail ? 0.11 : 0.062) * (0.7 + rnd() * 0.6);
    locks[i % 6].push([
      new THREE.Matrix4().compose(at, turn, q.set(fat * (tail ? 0.04 : 0.056), len, fat * (tail ? 0.04 : 0.056))),
      tint.mane.clone().multiplyScalar(0.75 + rnd() * 0.5),
    ]);
  }
  if (tufts) shapes.forEach((g, i) => { if (locks[i].length) instances(g, cloth({ side: THREE.DoubleSide }), locks[i]); });
  return group;
}

// 目・刺しゅう・糸。まぶたの向きを返す（0 = 開く、1 = 閉じる）
function addFace(group, dist, light = false, low = false) {
  const normalAt = normalOf(dist), cloth = clothFor(light), turn = new THREE.Quaternion(), lids = [];

  // 正面から見た位置 (x, y) を、顔の表面へ
  const onFace = (x, y, lift = 0.008) => {
    let z = 1.1;
    for (let i = 0; i < 60; i++) { const d = dist(x, y, z); if (d < 0.001) break; z -= Math.max(0.001, d * 0.7); }
    const at = V(x, y, z);
    return at.addScaledVector(normalAt(at), lift);
  };
  const add = (geometry, material, at) => {
    const mesh = new THREE.Mesh(geometry, material);
    if (at) mesh.position.copy(at);
    mesh.castShadow = !light;
    group.add(mesh);
    return mesh;
  };

  // 目：こげ茶の縁と、つやのある黒い玉
  const glass = light ? new THREE.MeshBasicMaterial({ color: '#0b0706' }) : new THREE.MeshPhysicalMaterial({ color: '#0b0706', roughness: 0.06, clearcoat: 1 });
  const rim = light ? new THREE.MeshLambertMaterial({ color: '#7a4420' }) : new THREE.MeshPhysicalMaterial({ color: '#5a2f14', roughness: 0.15, clearcoat: 1 });
  for (const s of [-1, 1]) {
    const at = onFace(s * 0.22, 1.435, 0), n = normalAt(at);
    const out = turn.setFromUnitVectors(V(0, 0, 1), n).clone();
    const ring = add(new THREE.SphereGeometry(0.08, low ? 12 : 28, low ? 8 : 18), rim, at.clone().addScaledVector(n, -0.008));
    ring.quaternion.copy(out); ring.scale.z = 0.55;
    const eye = add(new THREE.SphereGeometry(0.059, low ? 12 : 28, low ? 8 : 18), glass, at.clone().addScaledVector(n, 0.013));
    eye.quaternion.copy(out); eye.scale.z = 0.75;
    if (light) { // つや
      add(new THREE.SphereGeometry(0.015, low ? 6 : 10, low ? 4 : 8), new THREE.MeshBasicMaterial({ color: '#fff' }), at.clone().addScaledVector(n, 0.05).add(V(0.014, 0.022, 0)));
    }
    if (light) { // まぶた：上半分の皿を、目の中心で回して下ろす
      const hinge = new THREE.Group();
      hinge.position.copy(at); hinge.quaternion.copy(out);
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.09, low ? 10 : 20, low ? 5 : 10, 0, Math.PI * 2, 0, Math.PI / 2), cloth({ color: COLORS.face, side: THREE.DoubleSide }));
      hinge.add(lid); group.add(hinge); lids.push(lid);
    }
  }

  // 刺しゅう：鼻の下の縦線、口、ひげの点
  const thread = cloth({ color: '#161415', roughness: 0.8 });
  const stitch = (pts, r = 0.0065) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(([x, y]) => onFace(x, y))), low ? 7 : 28, low ? r * 1.7 : r, low ? 3 : 6), thread);
  stitch([[0, 1.25], [0.002, 1.215], [0, 1.175]]);
  for (const s of [-1, 1]) stitch([[0, 1.175], [s * 0.04, 1.145], [s * 0.1, 1.135], [s * 0.15, 1.155]]);
  for (const [x, y] of [[0.17, 1.305], [0.085, 1.205], [-0.17, 1.305], [-0.09, 1.2]]) {
    add(new THREE.SphereGeometry(0.0145, low ? 6 : 12, low ? 4 : 8), thread, onFace(x, y, 0.002));
  }
  // 右の口もとから垂れた、ほつれた糸
  const knot = onFace(-0.165, 1.165, 0.01);
  add(new THREE.SphereGeometry(0.011, low ? 6 : 10, low ? 4 : 8), thread, knot);
  add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([
    knot, knot.clone().add(V(-0.012, -0.07, 0.035)), knot.clone().add(V(0.022, -0.17, 0.045)), knot.clone().add(V(0.012, -0.25, 0.035)), knot.clone().add(V(-0.014, -0.3, 0.05)),
  ]), low ? 8 : 32, low ? 0.01 : 0.0055, low ? 3 : 6), thread);
  return { lids };
}
const clothFor = (light) => (extra) => (light ? new THREE.MeshLambertMaterial((({ roughness, ...rest }) => rest)(extra || {})) : new THREE.MeshStandardMaterial({ roughness: 1, ...extra }));

/** 飾って見る用。細かい粒の、動かない1つの体 */
export function createLion({ cell = 0.02, nubs = 60000, tufts = 9000 } = {}) {
  const group = buildPart({ dist, partAt, cell, nubs, tufts });
  addFace(group, dist);
  return group;
}

/**
 * 動かす用。体・頭・腕・手・しっぽに分けた軽い作り。
 * torso は腰、head は首、arms[].arm は肩、tail は付け根で回る。腕は -Y へ長さ ARM、縦に伸ばしてよい
 * small = 手のひらほどの大きさで見せるとき（粒と房を大きく、少なく）
 */
export const ARM = 0.6;
export function createLionRig({ small = false } = {}) {
  const root = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group(), tail = new THREE.Group();
  const HIP = V(0, 0.25, -0.1), NECK = V(0, 1.03, 0.08);
  const part = (parent, pivot, options) => {
    const o = { cell: 0.045, tufts: 0, grainSize: 1.85, light: true, partAt: () => 'body', ...options };
    if (small) Object.assign(o, { cell: Math.max(0.06, o.cell * 1.7), nubs: Math.round(o.nubs / 22), grainSize: 5, tufts: Math.round(o.tufts / 8), tuftSize: 2 });
    const g = buildPart(o);
    g.position.copy(pivot).negate(); parent.add(g);
    return g;
  };
  root.add(torso); torso.position.copy(HIP);
  part(torso, HIP, { nubs: 7000, dist: torsoDist });
  head.position.copy(NECK).sub(HIP); torso.add(head);
  const face = part(head, NECK, { nubs: 9000, tufts: 2000, cell: 0.035, dist: skullDist, partAt });
  const { lids } = addFace(face, skullDist, true, small);
  tail.position.set(...TAIL[0]).sub(HIP); torso.add(tail);
  part(tail, V(...TAIL[0]), { nubs: 500, tufts: 200, cell: 0.03, dist: tailDist, partAt });
  const arms = [-1, 1].map((side) => {
    const arm = new THREE.Group(), paw = new THREE.Group();
    arm.position.set(side * 0.19, 0.76, 0.14).sub(HIP);
    part(arm, V(), { nubs: 1300, dist: (x, y, z) => limb(x, y, z, [0, 0, 0], [0, -ARM, 0], 0.13, 0.115), box: [[-0.2, -0.8, -0.2], [0.4, 1, 0.4]] });
    part(paw, V(), { nubs: 1100, dist: (x, y, z) => ball(x, y, z, [0, 0, 0], [0.18, 0.15, 0.2]), box: [[-0.25, -0.25, -0.25], [0.5, 0.5, 0.5]] });
    torso.add(arm, paw);
    return { side, arm, paw };
  });
  return { root, torso, head, tail, arms, lids, HIP };
}
