import * as THREE from 'three';
import { builder, paintMaterial } from './builder.js';
import { FLY } from './plane-run.js';

// 飛行機の近道の絵：雲の下から浮かび上がる巨大な旅客機。背中が3車線の滑走路になっている。ルールは plane-run.js
// 原点は背中のまん中、尾の側の始まり。機首は -Z。背中の長さは走りの速さで少し変わるので、胴だけ伸び縮みさせる
const LEN = 200, C = (c) => new THREE.Color(c);
const smooth = (k) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };
const RAINBOW = ['#ff6f91', '#ffa066', '#ffdd66', '#6fdcae', '#5aa9ff', '#a884f0'];
const BODY = '#e6def0', SHADE = '#b9b8e6', DECK = '#7f8ddc', DECK2 = '#8c99e3', GLASS = '#34509e', CORAL = '#ff6b7a', LEMON = '#ffe27a';
// 胴の輪切り（右半分）。上は平ら、肩から丸く落ちる。[x, y, その下の面の色]
const RIB = [[0, 0, DECK], [5.45, 0, CORAL], [5.85, 0, BODY], [6.75, -0.55, BODY], [7.35, -1.5, BODY], [7.55, -2.7, RAINBOW[0]], [7.6, -3.1, RAINBOW[1]], [7.6, -3.5, RAINBOW[2]], [7.58, -3.9, RAINBOW[3]], [7.5, -4.3, RAINBOW[4]], [7.4, -4.7, RAINBOW[5]], [7.25, -5.1, SHADE], [6.3, -7.2, SHADE], [3.8, -8.9, SHADE], [0, -9.5, SHADE]];

/** 輪切りをつないだ筒。cuts = [z, 太さ, 下がり] */
function tube(b, cuts, tint = (c) => c) {
  const at = ([z, k, drop], [x, y], side) => [side * x * k, -4.75 + (y + 4.75) * k - drop, z];
  for (let i = 0; i < cuts.length - 1; i++) for (let j = 0; j < RIB.length - 1; j++) for (const side of [-1, 1]) {
    b.quad(tint(C(RIB[j][2]), i, j), at(cuts[i], RIB[j], side), at(cuts[i], RIB[j + 1], side), at(cuts[i + 1], RIB[j + 1], side), at(cuts[i + 1], RIB[j], side));
  }
}
const slab = (b, color, x, y, z, w, h, d, rot) => b.add(new THREE.BoxGeometry(1, 1, 1), color, [x, y, z], rot, [w, h, d]);
/** 上から見た形 [x, z] を厚みのある板にする */
function plate(b, pts, y, thick, top, side = SHADE) {
  const p = (i, h) => [pts[i % pts.length][0], y + h + (pts[i % pts.length][2] || 0), pts[i % pts.length][1]];
  for (let i = 1; i < pts.length - 1; i++) { b.tri(C(top), p(0, thick), p(i, thick), p(i + 1, thick)); b.tri(C(side), p(0, 0), p(i, 0), p(i + 1, 0)); }
  for (let i = 0; i < pts.length; i++) b.quad(C(side), p(i, 0), p(i + 1, 0), p(i + 1, thick), p(i, thick));
}

function cabin() { // 背中と胴
  const b = builder(), cuts = Array.from({ length: 21 }, (_, i) => [-i * LEN / 20, 1, 0]);
  tube(b, cuts, (c, i, j) => (j === 0 && i % 2 ? C(DECK2) : c));
  for (let z = 3; z < LEN; z += 8) for (const x of [-1.7, 1.7]) slab(b, '#ffffff', x, 0.02, -z - 2, 0.2, 0.03, 4);           // 車線
  for (let z = 6; z < LEN - 4; z += 3.4) for (const s of [-1, 1]) slab(b, GLASS, s * 7.28, -1.62, -z, 0.3, 0.85, 1.35, [0, 0, s * 0.3]); // 窓
  for (let z = 12; z < LEN; z += 25) for (const s of [-1, 1]) slab(b, LEMON, s * 5.62, 0.14, -z, 0.3, 0.28, 0.9);                // 縁の灯り
  return b.done();
}
function nose() { // 原点は背中の終わり。操縦室の窓と、丸い鼻
  const b = builder();
  tube(b, [[0, 1, 0], [-4, 0.99, 0.1], [-9, 0.93, 0.35], [-14, 0.8, 0.9], [-19, 0.58, 1.7], [-22.5, 0.32, 2.5], [-24, 0.06, 3.1]], (c, i, j) => (j === 0 && i === 0 ? C(DECK) : j < 2 ? C(BODY) : c));
  for (const [x, w] of [[-3.3, 1.9], [-1.1, 2], [1.1, 2], [3.3, 1.9]]) slab(b, GLASS, x, -1.15 - Math.abs(x) * 0.12, -12.2 + Math.abs(x) * 0.5, w, 0.16, 3, [-0.3, 0, -x * 0.07]);
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) slab(b, '#12cdbb', s * 0.95, 0.03, 9 - i * 3.2, 2.5, 0.04, 0.75, [0, s * 0.6, 0]); // ここから飛び降りる
  return b.done();
}
function tail() { // 原点は背中の始まり。すぼまる尾と、虹のしま入りの尾翼
  const b = builder();
  tube(b, [[24, 0.12, -2.4], [17, 0.4, -1.6], [9, 0.75, -0.6], [3, 0.95, -0.08], [0, 1, 0]], (c, i, j) => (j === 0 && i > 0 ? C(DECK2) : j < 2 ? C(BODY) : c));
  const base = [5, 21], tip = [19, 26], y0 = -0.8, H = 17, n = RAINBOW.length;
  for (let i = 0; i < n + 2; i++) {
    const k0 = i / (n + 2), k1 = (i + 1) / (n + 2), color = i === 0 || i === n + 1 ? BODY : RAINBOW[i - 1], z = (e, k) => base[e] + (tip[e] - base[e]) * k, h = (k) => y0 + H * k;
    for (const s of [-1, 1]) b.quad(C(color), [s * 0.45, h(k0), z(0, k0)], [s * 0.45, h(k0), z(1, k0)], [s * 0.45, h(k1), z(1, k1)], [s * 0.45, h(k1), z(0, k1)]);
    b.quad(C(color), [-0.45, h(k0), z(0, k0)], [0.45, h(k0), z(0, k0)], [0.45, h(k1), z(0, k1)], [-0.45, h(k1), z(0, k1)]);
  }
  for (const s of [-1, 1]) plate(b, [[s * 3, 10], [s * 10.5, 19, 0.6], [s * 10.5, 23, 0.6], [s * 3, 20]], -1.6, 0.5, BODY);
  return b.done();
}
function wings() { // 原点は翼のつけ根の前
  const b = builder();
  for (const s of [-1, 1]) {
    plate(b, [[s * 6, 0], [s * 41, 25, 2.6], [s * 41, 32, 2.6], [s * 17, 24, 0.6], [s * 6, 25]], -7, 1.1, '#d9d5f2');
    plate(b, [[s * 34, 20.5, 2.1], [s * 41.1, 25.4, 2.7], [s * 41.1, 32, 2.7], [s * 34, 29.7, 2.1]], -6.9, 1.12, CORAL);
    plate(b, [[s * 9, 21], [s * 30, 25.6, 1.7], [s * 30, 27.6, 1.7], [s * 9, 23.4]], -6.75, 1.05, '#aab0ea');
    b.quad(C(CORAL), [s * 41, -3.4, 25.4], [s * 41, -3.4, 32], [s * 43, 2.8, 35], [s * 43, 2.8, 31]); // 翼の先
    for (const [x, z, y] of [[17, 1.5, -7.6], [28.5, 10, -6.7]]) { // エンジン
      const ring = new THREE.CylinderGeometry(2.35, 2, 8.5, 14, 1).rotateX(-Math.PI / 2), lip = new THREE.CylinderGeometry(2.45, 2.45, 1.1, 14, 1).rotateX(-Math.PI / 2);
      b.add(ring, (f) => (f % 28 < 28 ? '#8fa8ff' : BODY), [s * x, y, z]); b.add(lip, BODY, [s * x, y, z - 4.2]); b.add(new THREE.ConeGeometry(1.3, 3.4, 10).rotateX(Math.PI / 2), CORAL, [s * x, y, z + 5.6]);
      slab(b, SHADE, s * x, y + 2.1, z + 4, 0.7, 1.6, 7);
    }
  }
  return b.done();
}
// 背中の上の物。どれも車線の幅いっぱい（約2.4m）に見せる
const THINGS = {
  bags() { // 荷物の山
    const b = builder(), one = (c, x, y, z, w, h, d, r = 0) => { slab(b, c, x, y + h / 2, z, w, h, d, [0, r, 0]); slab(b, '#fff3dc', x, y + h / 2, z, w * 0.14, h * 1.03, d * 1.03, [0, r, 0]); slab(b, '#3b3f7d', x, y + h + 0.06, z, w * 0.3, 0.1, 0.12, [0, r, 0]); };
    one('#ff6b7a', -0.62, 0, 0, 1.15, 0.78, 1.25, 0.12); one('#3f63d8', 0.62, 0, 0.1, 1.15, 0.7, 1.2, -0.1); one('#ffcf4d', 0.05, 0.76, -0.1, 1.3, 0.52, 0.95, 0.3);
    return b.done();
  },
  lamp() { // 赤い灯り
    const b = builder();
    for (let i = 0; i < 8; i++) slab(b, i % 2 ? '#3b3f7d' : '#ffe27a', -1.05 + i * 0.3, 0.13, 0, 0.3, 0.26, 1.5);
    b.add(new THREE.CylinderGeometry(0.72, 0.82, 0.24, 14), '#f4f1ff', [0, 0.36, 0]); b.add(new THREE.SphereGeometry(0.62, 12, 6, 0, 6.3, 0, Math.PI / 2), (f) => (f % 5 ? '#ff3d55' : '#ff8b95'), [0, 0.46, 0]);
    return b.done();
  },
  fin() { // サメの背びれの形をしたアンテナ
    const b = builder(), blade = (x, k, c) => { slab(b, '#ffe27a', x, 1.65 * k, 0.72 * k, 0.34, 0.2, 0.5); for (const s of [-1, 1]) b.quad(C(c), [x + s * 0.13, 0.2, 0.95 * k], [x + s * 0.13, 0.2, -0.95 * k], [x + s * 0.05, 1.65 * k, 0.55 * k], [x + s * 0.05, 1.65 * k, 0.95 * k]); b.quad(C(c), [x - 0.13, 0.2, 0.95 * k], [x + 0.13, 0.2, 0.95 * k], [x + 0.05, 1.65 * k, 0.95 * k], [x - 0.05, 1.65 * k, 0.95 * k]); };
    slab(b, '#5a4fb0', 0, 0.11, 0, 2.4, 0.22, 1.9); blade(0, 1, '#ff5d70'); blade(-0.85, 0.7, '#ff5d70'); blade(0.85, 0.7, '#ff5d70');
    return b.done();
  },
};

export function createPlaneView(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const skin = paintMaterial(0.1), loud = paintMaterial(0.25);
  const part = (geo) => { const m = new THREE.Mesh(geo, skin); m.receiveShadow = true; root.add(m); return m; };
  const body = part(cabin()), front = part(nose()), wing = part(wings()); part(tail());
  const shapes = Object.fromEntries(Object.entries(THINGS).map(([k, f]) => [k, f()]));
  const pool = Array.from({ length: 30 }, () => { const m = new THREE.Mesh(shapes.lamp, loud); m.castShadow = true; root.add(m); return m; });

  // 雲を割って出てくるしぶき
  const puffMat = new THREE.MeshStandardMaterial({ color: '#ffffff', emissive: '#e9e2ff', emissiveIntensity: 0.45, roughness: 1 }), N = 44;
  const puffs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), puffMat, N), m4 = new THREE.Matrix4();
  let a = 11; const rnd = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  const seeds = Array.from({ length: N }, () => [rnd(), rnd(), rnd(), rnd()]);
  puffs.frustumCulled = false; puffs.visible = false; scene.add(puffs);

  // 合図：右の車線から背中へ弧を描く矢印と、背中の上で跳ねる矢印
  const teal = new THREE.MeshBasicMaterial({ color: '#12cdbb', side: THREE.DoubleSide, fog: false });
  const chevron = new THREE.ShapeGeometry(new THREE.Shape([[-0.5, -0.9], [0.5, 0], [-0.5, 0.9], [0.15, 0.9], [1.15, 0], [0.15, -0.9]].map(([x, y]) => new THREE.Vector2(x, y))));
  const flow = Array.from({ length: 6 }, () => { const m = new THREE.Mesh(chevron, teal); scene.add(m); return m; });
  const down = new THREE.Mesh(new THREE.ConeGeometry(0.95, 1.5, 4).rotateX(Math.PI), teal); scene.add(down);

  const hide = () => { root.visible = puffs.visible = down.visible = false; for (const m of flow) m.visible = false; };
  let left = null; // 飛び降りた飛行機と、その時の距離
  return {
    hide() { hide(); left = null; },
    warm(draw) { root.visible = puffs.visible = down.visible = true; for (const m of flow) m.visible = true; draw(); hide(); },
    /** 道の景色を、どれだけ横と下へずらすか（背中に乗っている間は、飛行機のほうを動かさない） */
    shift(run) {
      if (!run?.inside) return { x: 0, y: 0 };
      const k = (run.t - run.inside.t0) / (run.inside.t1 - run.inside.t0), up = smooth(k / 0.3), dn = smooth((k - 0.66) / 0.34);
      return { x: -FLY.mouth * (1 - smooth(k / 0.8)), y: -(FLY.deck + (FLY.lift - FLY.deck) * up) * (1 - dn) - FLY.exitY * dn };
    },
    sync(run, time) {
      const t = run?.t, inside = run?.inside;
      if (inside) left = { g: inside.g, dist: 0, run };
      const gone = left?.run === run && !inside ? run.dist() - (left.g.d + left.g.len) : -1; // 降りてから進んだ距離
      const g = inside?.g || (gone >= 0 && gone < 60 ? left.g : run?.gates?.find((q) => t > q.boomAt && t < q.tE + 3));
      hide();
      if (!g) return;
      root.visible = true;
      let x = 0, y = 0, z = 0, roll = 0;
      const s = (t - g.boomAt) / (FLY.come - FLY.open[0] - 0.15), bob = Math.sin(time * 1.7) * 0.12;
      if (inside) { z = run.insideDist; y = bob * 0.25; roll = Math.sin(time * 1.1) * 0.006; }
      else if (gone >= 0 && gone < 60) { z = g.deck + gone; y = FLY.exitY - gone * 0.05; x = gone * 0.12; roll = -gone * 0.004; }
      else if (t <= g.tE) { // 後ろの雲の下から追いついてくる
        const k = Math.min(1, Math.max(0, s)), near = 1 - (1 - k) ** 2.1;
        x = FLY.mouth + 5 * (1 - smooth(k)); y = FLY.deck - 17 * (1 - smooth(k * 1.08)) + (run.taking ? 0 : bob); z = 262 * (1 - near); roll = 0.09 * Math.sin(k * Math.PI);
      } else { const u = t - g.tE; x = FLY.mouth + 3.5 * u * u; y = FLY.deck + 1.5 * u + 7 * u * u; z = -10 * u - 30 * u * u; roll = -0.12 * smooth(u); } // 乗らなければ、先へ飛び去る
      root.position.set(x, y, z); root.rotation.set(!inside && gone < 0 && t > g.tE ? 0.06 * smooth(t - g.tE) : 0, 0, roll);
      body.scale.z = g.deck / LEN; front.position.z = -g.deck; wing.position.z = -g.deck * 0.42;
      const base = run.dist(g.tE);
      pool.forEach((m, i) => {
        const o = g.list[i]; m.visible = !!o && !(o.smash && t - o.smash.t > 1.1); if (!m.visible) return;
        const q = o.smash ? t - o.smash.t : 0;
        m.geometry = shapes[o.type];
        m.position.set(run.laneX(o.lane) + (o.smash ? o.smash.side * q * 15 : 0), q * 9 - q * q * 9, -(run.dist(o.ta) - base) - q * 22); m.rotation.set(q * 7, q * 4, q * 5);
      });
      // 雲のしぶき：胴の左のふちに沿って
      const foam = !inside && gone < 0 && t < g.tE + 0.4 ? smooth(s * 2.2) * (1 - smooth((t - g.tE) / 0.4)) : 0;
      puffs.visible = foam > 0.02;
      if (puffs.visible) {
        seeds.forEach(([p, q, r, w], i) => { const k = (q + time * (0.5 + r * 0.5)) % 1, size = (0.6 + w * 1.5) * Math.sin(k * Math.PI) * foam * (1 - 0.4 * smooth(s)); puffs.setMatrixAt(i, m4.makeScale(size, size * 0.8, size).setPosition(x - 7.4 - r * 1.2 - k * 0.5, 0.2 + k * (1.6 - smooth(s)), 6 - p * 120)); });
        puffs.instanceMatrix.needsUpdate = true;
      }
      // 矢印
      const [open, close] = FLY.open, on = !inside && gone < 0 && !run.taking && t > g.tE - open - 0.35 && t < g.tE - close;
      down.visible = on; down.position.set(FLY.mouth - 2, FLY.deck + 3.4 + Math.abs(Math.sin(time * 6)) * 0.8, -11); down.rotation.y = time * 3;
      flow.forEach((m, i) => {
        m.visible = on; const k = (i / flow.length + time * 0.8) % 1, px = 4.8 + (FLY.mouth - 9) * k, arc = FLY.deck * k + 4 * 2 * k * (1 - k) + 0.6;
        m.position.set(px, arc, -7 - k * 3); m.rotation.z = Math.atan2(FLY.deck + 8 * (1 - 2 * k), FLY.mouth - 9); m.scale.setScalar(0.75 + 0.25 * Math.sin(k * Math.PI));
      });
    },
  };
}
