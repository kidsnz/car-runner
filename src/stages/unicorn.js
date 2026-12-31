import * as THREE from 'three';

// 翼のあるユニコーン：-Z を向いて空を駆ける。骨つきの1枚の形＋光る角の、2メッシュだけ
const PASTEL = ['#ff8fc4', '#ffd76a', '#7fdcd0', '#a98bff'];
const GOLD = ['#ffe9a0', '#ffc23d'], HOOF = '#ffb84a', PINK = '#ffb3cf', EYE = '#3b2a6b';

// --- 骨：名前 → [親, x, y, z]。L は左(-X)、R は右(+X) ---
const JOINTS = {
  body: [null, 0, 0, 0],
  neck: ['body', 0, 0.12, -0.36], neck2: ['neck', 0, 0.52, -0.6], head: ['neck2', 0, 0.87, -0.74],
  tail0: ['body', 0, 0.17, 0.58], tail1: ['tail0', 0, 0.34, 0.76], tail2: ['tail1', 0, 0.36, 0.98], tail3: ['tail2', 0, 0.23, 1.2], tail4: ['tail3', 0, 0.14, 1.38],
};
const MANE = [['neck2', 0.92, -0.62], ['neck2', 0.68, -0.48], ['neck', 0.42, -0.3]]; // たてがみの束の根もと
MANE.forEach(([parent, y, z], i) => {
  JOINTS[`mane${i}a`] = [parent, 0, y, z + 0.06];
  JOINTS[`mane${i}b`] = [`mane${i}a`, 0, y - 0.06, z + 0.26];
});
for (const [S, s] of [['L', -1], ['R', 1]]) Object.assign(JOINTS, {
  [`arm${S}`]: ['body', s * 0.13, 0.17, -0.2], [`wrist${S}`]: [`arm${S}`, s * 0.55, 0.17, -0.34], [`hand${S}`]: [`wrist${S}`, s * 0.86, 0.17, -0.24],
  [`fore${S}`]: ['body', s * 0.12, -0.1, -0.36], [`knee${S}`]: [`fore${S}`, s * 0.12, -0.5, -0.38], [`foot${S}`]: [`knee${S}`, s * 0.12, -0.82, -0.37],
  [`hip${S}`]: ['body', s * 0.15, 0, 0.4], [`stifle${S}`]: [`hip${S}`, s * 0.15, -0.28, 0.32], [`hock${S}`]: [`stifle${S}`, s * 0.15, -0.53, 0.56], [`toe${S}`]: [`hock${S}`, s * 0.15, -0.84, 0.5],
});
const NAMES = Object.keys(JOINTS), ID = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const INVERSE = NAMES.map((n) => new THREE.Matrix4().makeTranslation(-JOINTS[n][1], -JOINTS[n][2], -JOINTS[n][3]));

// --- 形の道具 ---
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const col = (c) => new THREE.Color(c);
const mix = (a, b, t) => col(a).lerp(col(b), t);
// 骨の列に沿った重み：t = 0..1 → [骨, 次の骨, 次の割合]
const chain = (bones, t) => {
  const k = Math.min(0.9999, Math.max(0, t)) * (bones.length - 1), i = Math.floor(k);
  return [ID[bones[i]], ID[bones[i + 1]], k - i];
};
const solid = (bone) => [ID[bone], 0, 0];

class Shape {
  pos = []; col = []; bone = []; weight = [];
  // 点は { p, c, s }：場所・色・骨の重み
  tri(...points) {
    for (const { p, c, s } of points) {
      this.pos.push(p.x, p.y, p.z); this.col.push(c.r, c.g, c.b);
      this.bone.push(s[0], s[1], 0, 0); this.weight.push(1 - s[2], s[2], 0, 0);
    }
  }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }
  // 輪をつないだ筒。ring = { p, w, h, s, c(高さ -1..1) }。輪は進む向きに直角、x 方向はそのまま
  tube(rings, sides, turn = 0) {
    const grow = turn ? 1 / Math.cos(Math.PI / sides) : 1;
    const loops = rings.map(({ p, w, h, s, c }, i) => {
      const a = rings[Math.max(0, i - 1)].p, b = rings[Math.min(rings.length - 1, i + 1)].p;
      const t = b.clone().sub(a).setX(0).normalize(), up = V(0, -t.z, t.y);
      return Array.from({ length: sides }, (_, k) => {
        const q = (k / sides) * Math.PI * 2 + turn, sin = Math.sin(q) * grow;
        return { p: p.clone().add(V(Math.cos(q) * grow * w, 0, 0)).addScaledVector(up, sin * h), c: c(sin), s };
      });
    });
    for (let i = 0; i < loops.length - 1; i++) for (let k = 0; k < sides; k++) {
      const n = (k + 1) % sides;
      this.quad(loops[i][k], loops[i + 1][k], loops[i + 1][n], loops[i][n]);
    }
    for (const [loop, ring] of [[loops[0], rings[0]], [loops.at(-1), rings.at(-1)]])
      for (let k = 0; k < sides; k++) this.tri(loop[k], loop[(k + 1) % sides], { p: ring.p, c: ring.c(0), s: ring.s });
  }
  // 毛の束：道に沿って先の細くなる、ひし形の断面。flat は薄い方向
  lock(path, width, thick, flat, from, to, skin, steps = 5, start = 0.16) {
    const curve = new THREE.CatmullRomCurve3(path.map((p) => V(...p))), n = V(...flat).normalize();
    const loops = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps, p = curve.getPoint(t), side = curve.getTangent(t).cross(n).normalize();
      const r = Math.sin(Math.PI * (start + t * (1 - start))) ** 0.75, c = mix(from, to, t), s = skin(t);
      loops.push([[side, width * r], [n, thick * r], [side, -width * r], [n, -thick * r]].map(([d, k]) => ({ p: p.clone().addScaledVector(d, k), c, s })));
    }
    for (let i = 0; i < steps; i++) for (let k = 0; k < 4; k++) {
      const a = loops[i], b = loops[i + 1], m = (k + 1) % 4;
      if (i === steps - 1) this.tri(a[k], b[0], a[m]); else this.quad(a[k], b[k], b[m], a[m]);
    }
  }
  // 羽根：まん中で少し折れた葉の形。angle 0 = 外向き、90° = 後ろ向き
  feather(side, u, y, z, angle, length, width, from, to, s) {
    const dir = V(Math.cos(angle) * side, 0, Math.sin(angle)), wide = V(-Math.sin(angle) * side, 0, Math.cos(angle));
    const at = (t, w, lift, sk = s) => ({ p: V(side * u, y, z).addScaledVector(dir, length * t - 0.05).addScaledVector(wide, width * w).add(V(0, lift, 0)), c: mix(from, to, t ** 1.4), s: sk });
    const root = at(0, 0, 0), a1 = at(0.4, -0.85, -0.012), a2 = at(0.82, -0.8, -0.016), b1 = at(0.4, 0.85, 0.004), b2 = at(0.82, 0.62, 0.002);
    const m1 = at(0.4, 0, 0.016), m2 = at(0.82, 0, 0.012), tip = at(1, 0.1, -0.008);
    this.tri(root, a1, m1); this.quad(a1, a2, m2, m1); this.tri(a2, tip, m2);
    this.tri(root, m1, b1); this.quad(m1, m2, b2, b1); this.tri(m2, tip, b2);
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(this.bone, 4));
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(this.weight, 4));
    g.computeVertexNormals();
    return g;
  }
}

function buildBody(mane, body) {
  const g = new Shape(), white = col(body), shade = mix(body, '#a99be8', 0.42), blush = mix(body, PINK, 0.75);
  const coat = (k) => (h) => shade.clone().lerp(white, Math.min(1, Math.max(0, h * 0.75 + k)));
  const M = (i) => mane[((i % mane.length) + mane.length) % mane.length];

  // 胴：後ろ → 前
  g.tube([[0.66, 0.09, 0.05, 0.06], [0.62, 0.07, 0.15, 0.15], [0.52, 0.045, 0.225, 0.225], [0.36, 0.02, 0.245, 0.255], [0.14, 0, 0.19, 0.215], [-0.1, -0.02, 0.21, 0.245], [-0.34, 0.01, 0.215, 0.275], [-0.51, -0.05, 0.17, 0.185], [-0.585, -0.06, 0.095, 0.1]]
    .map(([z, y, w, h]) => ({ p: V(0, y, z), w, h, s: solid('body'), c: coat(0.55) })), 10);

  // 首：弓なり
  g.tube([[-0.3, 0.02, 0.165, 0.27, 0], [-0.49, 0.19, 0.152, 0.245, 0.1], [-0.59, 0.41, 0.12, 0.188, 0.42], [-0.645, 0.62, 0.092, 0.148, 0.65], [-0.69, 0.78, 0.082, 0.125, 0.9], [-0.76, 0.87, 0.06, 0.085, 1]]
    .map(([z, y, w, h, t], i) => ({ p: V(0, y, z), w, h, s: i ? chain(['neck', 'neck2', 'head'], t) : solid('body'), c: coat(0.75) })), 8);

  // 頭
  const muzzle = (k) => (h) => coat(0.8)(h).lerp(blush, k);
  const HEAD = [[-0.7, 0.9, 0.055, 0.075, 0], [-0.77, 0.845, 0.107, 0.145, 0], [-0.88, 0.755, 0.092, 0.132, 0], [-0.985, 0.65, 0.07, 0.095, 0], [-1.075, 0.555, 0.062, 0.074, 0.45], [-1.145, 0.485, 0.068, 0.076, 0.9], [-1.18, 0.45, 0.044, 0.046, 1]];
  g.tube(HEAD.map(([z, y, w, h, k]) => ({ p: V(0, y, z), w, h, s: solid('head'), c: muzzle(k) })), 8, Math.PI / 8);
  // 顔の上の点：a = 鼻先へ、b = ひたいへ
  const H = solid('head'), dot = (x, a, b, c) => ({ p: V(x, 0.8 - a * 0.66 + b * 0.75, -0.83 - a * 0.75 - b * 0.66), c: col(c), s: H });
  for (const s of [-1, 1]) {
    // 目：アーモンド形＋光の点＋まつげ
    const eye = (a, b, c, up = 0) => dot(s * (0.107 - a * 0.1 + up), a, b, c), ring = [[-0.07, 0.004], [-0.05, 0.056], [0.012, 0.074], [0.064, 0.036], [0.054, -0.024], [-0.01, -0.05]];
    ring.forEach((e, i) => g.tri(eye(0, 0.012, EYE, 0.004), eye(...e, EYE), eye(...ring[(i + 1) % 6], EYE)));
    g.quad(...[[0.042, 0.036], [0.02, 0.06], [-0.002, 0.036], [0.02, 0.012]].map((e) => eye(...e, '#fff', 0.007)));
    g.tri(eye(-0.03, 0.055, EYE), eye(-0.066, 0.012, EYE), eye(-0.1, 0.06, EYE, 0.018));
    g.tri(dot(s * 0.069, 0.4, -0.012, '#d9709c'), dot(s * 0.069, 0.435, -0.016, '#d9709c'), dot(s * 0.069, 0.41, -0.042, '#d9709c'));
    // 耳
    const top = { p: V(s * 0.15, 1.12, -0.74), c: white, s: H }, base = [[0.015, 0.95, -0.8], [0.108, 0.9, -0.78], [0.1, 0.9, -0.68], [0.03, 0.94, -0.66]].map(([a, b, c]) => ({ p: V(s * a, b, c), c: white, s: H }));
    base.forEach((b, i) => { const c = i ? white : col(PINK), e = base[(i + 1) % 4]; g.tri({ ...b, c }, { ...e, c }, { ...top, c }); });
  }

  // 脚：付け根の輪（t < 0）は胴にも引かれて、すき間なく曲がる
  for (const [S, s] of [['L', -1], ['R', 1]]) {
    const leg = (rows, bones, side) => g.tube(rows.map(([z, y, w, h, t, x = 0]) => ({ p: V(s * (side + x), y, z), w, h, s: t < 0 ? [ID.body, ID[bones[0]], 1 + t] : chain(bones, t), c: coat(0.72) })), 6);
    leg([[-0.34, 0.06, 0.07, 0.13, -1, -0.02], [-0.355, -0.13, 0.086, 0.14, -0.4, 0.004], [-0.375, -0.34, 0.058, 0.075, 0], [-0.38, -0.5, 0.052, 0.058, 0.5], [-0.375, -0.6, 0.038, 0.042, 0.5], [-0.37, -0.76, 0.036, 0.04, 0.5], [-0.37, -0.82, 0.048, 0.052, 0.8], [-0.4, -0.9, 0.042, 0.046, 1]], ['fore' + S, 'knee' + S, 'foot' + S], 0.12);
    leg([[0.42, 0.1, 0.07, 0.13, -1, -0.03], [0.41, -0.08, 0.1, 0.19, -0.45, -0.005], [0.38, -0.27, 0.085, 0.135, 0.333], [0.46, -0.42, 0.06, 0.082, 0.333], [0.55, -0.53, 0.048, 0.058, 0.5], [0.54, -0.63, 0.038, 0.042, 0.667], [0.51, -0.78, 0.036, 0.04, 0.667], [0.5, -0.84, 0.048, 0.052, 0.85], [0.46, -0.92, 0.042, 0.046, 1]], ['hip' + S, 'stifle' + S, 'hock' + S, 'toe' + S], 0.15);
    for (const [z, y, bone, x] of [[-0.4, -0.88, 'foot', 0.12], [0.46, -0.9, 'toe', 0.15]])
      g.tube([[0, 0, 0.048], [-0.035, -0.1, 0.074]].map(([dz, dy, r]) => ({ p: V(s * x, y + dy, z + dz), w: r, h: r * 1.1, s: solid(bone + S), c: () => col(HOOF) })), 6);
  }

  // 翼：腕・風切り羽・おおい羽
  for (const [S, s] of [['L', -1], ['R', 1]]) {
    const bones = ['arm' + S, 'wrist' + S, 'hand' + S], line = (t) => (t < 0.58 ? [0.13 + 0.42 * (t / 0.58), -0.2 - 0.14 * (t / 0.58)] : [0.55 + 0.31 * ((t - 0.58) / 0.42), -0.34 + 0.1 * ((t - 0.58) / 0.42)]);
    const skin = (t) => chain(bones, t < 0.45 ? 0 : t < 0.72 ? ((t - 0.45) / 0.27) * 0.5 : 0.5 + ((t - 0.72) / 0.28) * 0.5);
    const pale = (i, k) => mix(body, M(i), k);
    g.lock([[s * 0.08, 0.15, -0.16], [s * 0.3, 0.18, -0.27], [s * 0.55, 0.18, -0.345], [s * 0.74, 0.175, -0.3], [s * 0.95, 0.17, -0.2]], 0.075, 0.05, [0, 1, 0], white, white, skin, 6);
    for (let i = 0; i < 7; i++) { // 初列
      const k = i / 6, [u, z] = line(1 - k * 0.42);
      g.feather(s, u, 0.165 - i * 0.004, z, 0.16 + k * 1.02, 0.78 - k * 0.12, 0.1, white, pale(3, 0.85), skin(1 - k * 0.42));
    }
    for (let i = 0; i < 6; i++) { // 次列
      const k = i / 5, [u, z] = line(0.55 - k * 0.5);
      g.feather(s, u, 0.14 - i * 0.004, z, 1.3 + k * 0.34, 0.64 - k * 0.12, 0.1, white, pale(0, 0.75), skin(0.55 - k * 0.5));
    }
    for (const y of [0.195, 0.125]) for (let i = 0; i < 7; i++) { // おおい羽：上と下
      const k = i / 6, [u, z] = line(0.95 - k * 0.87);
      g.feather(s, u, y, z, 0.5 + Math.min(1, k * 1.5) * 1.05, 0.34, 0.085, white, pale(0, 0.35), skin(0.95 - k * 0.87));
    }
  }

  // たてがみ：太い束を左右にずらして重ねる
  const N = 10;
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1), s = i % 2 ? 1 : -1, y = 0.95 - k * 0.68, z = -0.62 + k * 0.42 - Math.sin(k * Math.PI) * 0.06;
    const b = Math.min(2, Math.floor(k * 3)), root = chain(['neck', 'neck2'], 1 - k), L = 0.34 + Math.sin(k * Math.PI) * 0.1, c = M((i >> 1) + (i % 2) * 2);
    g.lock([[0, y - 0.04, z - 0.09], [s * 0.06, y + 0.06, z + 0.03], [s * 0.115, y - 0.04, z + 0.2], [s * 0.13, y - 0.24, z + L]], 0.115, 0.06, [1, 0, 0.1], c, mix(c, '#ffffff', 0.25),
      (t) => (t < 0.25 ? root : chain([`mane${b}a`, `mane${b}b`], (t - 0.25) / 0.45)));
  }
  for (const s of [-1, 1]) g.lock([[0, 0.96, -0.7], [s * 0.045, 0.985, -0.82], [s * 0.08, 0.89, -0.93]], 0.055, 0.035, [1, 0.3 * s, 0], M(s + 2), M(s + 2), () => H, 3); // 前髪

  // 尾：根もとは1つ、先へ行くほど広がる
  const T = ['tail0', 'tail1', 'tail2', 'tail3', 'tail4'];
  [[0, 0.08, 1, 0.11, 0], [-0.13, 0.03, 0.95, 0.1, 1], [0.13, 0.03, 0.95, 0.1, 2], [-0.07, -0.11, 0.88, 0.095, 2], [0.07, -0.11, 0.88, 0.095, 1], [-0.2, -0.05, 0.74, 0.075, 3], [0.2, -0.05, 0.74, 0.075, 3]].forEach(([x, dy, len, w, i]) => {
    const path = [[0.15, 0.13, 0.54], [0.36, 0.29, 0.7], [0.68, 0.38, 0.94], [1, 0.24, 1.18], [1.2, 0.13, 1.4], [1.35, 0.24, 1.64]];
    g.lock(path.map(([fan, y, z], j) => [x * fan, y + dy * (j / 3), 0.54 + (z - 0.54) * len]), w, 0.06, [x * 1.5, 1, 0], M(i), mix(M(i), '#ffffff', 0.3), (t) => chain(T, t * len), 7, 0.1);
  });
  return g.build();
}

// 角：ねじれた溝。光って見えるよう明かりを受けない
const HORN = (() => {
  const g = new Shape(), sides = 6, steps = 10, s = solid('head'), axis = V(0, 0.86, -0.51).normalize(), back = V(0, 0.51, 0.86).normalize();
  const at = (i, k) => {
    const t = i / steps, a = (k / sides) * Math.PI * 2 + t * 5.5, r = 0.058 * (1 - t) * (k % 2 ? 0.86 : 1.06);
    return { p: V(0, 0.88, -0.885).addScaledVector(axis, t * 0.52).add(V(Math.cos(a) * r, 0, 0)).addScaledVector(back, Math.sin(a) * r), s, c: null };
  };
  for (let i = 0; i < steps; i++) for (let k = 0; k < sides; k++) {
    const c = col(GOLD[k % 2]).lerp(col('#fffbe6'), (i / steps) * 0.6);
    g.quad(...[at(i, k), at(i + 1, k), at(i + 1, k + 1), at(i, k + 1)].map((v) => ({ ...v, c })));
  }
  return g.build();
})();

// 形と材質は全部の個体で使い回す
const skinMaterial = new THREE.MeshLambertMaterial({ color: '#e3e3e3', vertexColors: true, flatShading: true, side: THREE.DoubleSide });
skinMaterial.onBeforeCompile = (shader) => { // 陰でも濁らないよう、自分の色を少し足す
  shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.24;');
};
const hornMaterial = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
const cache = new Map();
const BOUND = new THREE.Sphere(new THREE.Vector3(0, 0.1, 0.1), 2.1); // 羽ばたいても はみ出さない

export function createUnicorn({ mane = PASTEL, body = '#ffffff', scale = 1, phase = 0 } = {}) {
  const key = [body, ...mane].join();
  if (!cache.has(key)) cache.set(key, buildBody(mane, body));

  const B = {}, bones = NAMES.map((name) => {
    const [parent, x, y, z] = JOINTS[name], bone = (B[name] = new THREE.Bone()), up = parent ? JOINTS[parent] : [0, 0, 0, 0];
    bone.position.set(x - up[1], y - up[2], z - up[3]);
    if (parent) B[parent].add(bone);
    return bone;
  });
  const group = new THREE.Group(), skeleton = new THREE.Skeleton(bones, INVERSE);
  for (const [geometry, material] of [[cache.get(key), skinMaterial], [HORN, hornMaterial]]) {
    const mesh = new THREE.SkinnedMesh(geometry, material);
    mesh.bind(skeleton, new THREE.Matrix4());
    mesh.boundingSphere = BOUND.clone();
    group.add(mesh);
  }
  B.body.scale.setScalar(0.92);
  group.add(B.body);
  group.scale.setScalar(scale);

  // phase は 0..1 で一周。time は秒
  function update(time) {
    const a = (time * 1.25 + phase) * Math.PI * 2, { sin, cos } = Math;
    B.body.position.y = 0.05 * sin(a - 0.6);
    B.body.rotation.x = 0.05 + 0.07 * sin(a + 0.6);
    B.neck.rotation.x = -0.17 - 0.06 * sin(a + 0.2); B.neck2.rotation.x = -0.06 * sin(a - 0.2); B.head.rotation.x = 0.13 + 0.08 * sin(a - 0.5);

    // 脚：左前＋右後ろ、右前＋左後ろの組
    for (const [S, half] of [['L', 0], ['R', Math.PI]]) {
      const f = a + half, h = f + Math.PI + 0.25, bend = (q) => (0.5 + 0.5 * cos(q - 0.45)) ** 2; // 前へ運ぶ間だけ曲げる
      B['fore' + S].rotation.x = 0.42 + 0.62 * sin(f); B['knee' + S].rotation.x = -0.2 - 1.45 * bend(f); B['foot' + S].rotation.x = -0.15 - 0.75 * bend(f);
      B['hip' + S].rotation.x = -0.12 + 0.52 * sin(h); B['stifle' + S].rotation.x = -0.1 - 0.75 * bend(h); B['hock' + S].rotation.x = 0.05 + 0.75 * bend(h); B['toe' + S].rotation.x = -0.35 - 0.7 * bend(h);
    }
    // 翼：根もとから先へ遅れて打つ
    for (const [S, s] of [['L', -1], ['R', 1]]) {
      B['arm' + S].rotation.set(0.22 + 0.16 * cos(a), 0, s * (0.48 + 0.52 * sin(a)));
      B['wrist' + S].rotation.set(0, 0, s * (0.08 + 0.38 * sin(a - 0.9)));
      B['hand' + S].rotation.set(0, 0, s * (0.05 + 0.32 * sin(a - 1.5)));
    }
    for (let i = 0; i < 3; i++) {
      const q = a - i * 0.6;
      B[`mane${i}a`].rotation.set(0.14 * sin(q), 0.16 * sin(q * 0.5 + i), 0); B[`mane${i}b`].rotation.set(0.24 * sin(q - 1), 0.2 * sin(q * 0.5 + i - 0.8), 0);
    }
    for (let i = 0; i < 5; i++) B['tail' + i].rotation.set((0.07 + i * 0.03) * sin(a - i * 0.75), (0.07 + i * 0.05) * sin(a * 0.5 - i * 0.6), 0);
  }
  update(0);
  return { group, update };
}
