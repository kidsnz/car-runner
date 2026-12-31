import * as THREE from 'three';
import { builder, paintMaterial } from './builder.js';

// 虹の種と、種から生える虹の道。道は種を取った所から先へ伸び、両わきに虹色の幹の木と花が次々に芽ぶく。
// 高さは carry-run.js の rideAt。形は種を取ったときに1回だけ道なりに並べ、あとは生えた分だけ見せる
const BANDS = ['#ff7f9f', '#ffb27f', '#ffe98a', '#8fe6bd', '#7fb8ff', '#b594f7'], HALF = 5.4, N = 96;
const C = (c) => new THREE.Color(c);
const smooth = (k) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };
const spring = (k) => { const c = Math.min(1, Math.max(0, k)); return c <= 0 ? 0 : 1 + 2.4 * (c - 1) ** 3 + 1.4 * (c - 1) ** 2; }; // 少し行きすぎて戻る
const GROW = 2.5; // 端から端まで生える秒数

function seedShape() { // しずく形。下から上へ虹色
  const prof = [[0, 0], [0.26, 0.1], [0.42, 0.32], [0.4, 0.56], [0.24, 0.84], [0.09, 1.06], [0, 1.2]], b = builder(), n = 8;
  for (let i = 0; i < prof.length - 1; i++) for (let k = 0; k < n; k++) {
    const p = ([r, y], q) => [Math.cos((q / n) * Math.PI * 2 + y * 1.2) * r, y - 0.6, Math.sin((q / n) * Math.PI * 2 + y * 1.2) * r];
    b.quad(C(BANDS[(i + k) % BANDS.length]), p(prof[i], k), p(prof[i], k + 1), p(prof[i + 1], k + 1), p(prof[i + 1], k));
  }
  return b.done();
}
function treeShape() { // 虹の6本がねじれた幹。原点は道の高さ、根は下の雲の海。上は道の外側で花の雲になる
  const b = builder(), top = 5.4, root = -34, S = 26;
  BANDS.forEach((c, k) => {
    const at = (i) => { const u = i / S, y = root + (top - root) * u, a = k * Math.PI / 3 + u * 9, r = 0.5 + 0.9 * (1 - u) ** 2; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
    for (let i = 0; i < S; i++) { const p = at(i), q = at(i + 1), w = 0.34; b.quad(C(c), [p[0] - w, p[1], p[2]], [p[0] + w, p[1], p[2]], [q[0] + w, q[1], q[2]], [q[0] - w, q[1], q[2]]); b.quad(C(c), [p[0], p[1], p[2] - w], [p[0], p[1], p[2] + w], [q[0], q[1], q[2] + w], [q[0], q[1], q[2] - w]); }
  });
  [[0, 6.4, 0, 1.9, 4], [1.5, 5.6, 0.4, 1.35, 3], [-1.35, 5.7, -0.3, 1.3, 0], [0.4, 5.5, 1.4, 1.2, 1], [0.1, 7.8, -0.3, 1.25, 5], [-0.5, 5.3, -1.4, 1.1, 2]].forEach(([x, y, z, r, k]) => {
    b.add(new THREE.IcosahedronGeometry(r, 1), '#' + C(BANDS[k]).lerp(C('#ffffff'), 0.32).getHexString(), [x, y, z], undefined, [1, 0.82, 1]);
  });
  return b.done();
}
function sproutShape() { // 道のふちの芽：巻いた茎と2枚の葉
  const b = builder(), leaf = (s, y, c) => { b.tri(C(c), [0, y, 0], [s * 0.55, y + 0.42, 0.18], [s * 0.28, y + 0.05, -0.1]); b.tri(C(c), [s * 0.55, y + 0.42, 0.18], [0, y, 0], [s * 0.2, y + 0.42, 0.05]); };
  b.add(new THREE.CylinderGeometry(0.05, 0.09, 1, 5).translate(0, 0.5, 0), '#43c79a', [0, 0, 0]); leaf(1, 0.25, '#7be3b2'); leaf(-1, 0.45, '#58d3a4');
  return b.done();
}
function flowerShape() { // 5枚の花びら
  const b = builder();
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.add(new THREE.IcosahedronGeometry(0.24, 0), '#ffffff', [Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0], undefined, [1, 1, 0.55]); }
  b.add(new THREE.IcosahedronGeometry(0.17, 0), '#fff09a', [0, 0, 0.12]);
  return b.done();
}

export function createRainbowView(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const paint = paintMaterial(0.45), glow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });

  // 種：2つ分
  const halo = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide });
  const light = new THREE.MeshBasicMaterial({ color: '#fff6c8', transparent: true, opacity: 0.34, depthWrite: false, side: THREE.DoubleSide, fog: false }), beamGeo = new THREE.CylinderGeometry(0.75, 0.4, 26, 10, 1, true);
  const seedGeo = seedShape(), ringGeo = new THREE.TorusGeometry(1.05, 0.055, 6, 28);
  const seeds = [0, 1].map(() => {
    const g = new THREE.Group(), core = new THREE.Mesh(seedGeo, glow); core.scale.setScalar(1.9);
    const rings = [0, 1].map(() => { const m = new THREE.Mesh(ringGeo, halo); g.add(m); return m; });
    const beam = new THREE.Mesh(beamGeo, light); beam.position.y = -7; g.add(core, beam); g.visible = false; scene.add(g); return { g, core, rings };
  });

  // 道：6色の帯＋両側の白いふち＋下の面。奥へ向かう順に面を並べ、生えた分だけ描く
  const strips = []; // [左の x, 右の x, 左の高さ, 右の高さ, 色]
  BANDS.forEach((c, i) => { const w = (HALF * 2) / 6; strips.push([-HALF + i * w, -HALF + (i + 1) * w, 0, 0, c]); });
  for (const s of [-1, 1]) strips.push([s * HALF, s * (HALF + 0.32), 0, 0.16, '#ffffff'], [s * (HALF + 0.32), s * (HALF + 0.25), 0.16, -0.75, s < 0 ? BANDS[0] : BANDS[5]]);
  strips.push([HALF + 0.25, -HALF - 0.25, -0.75, -0.75, '#c9b8ff']);
  for (const s of [-1, 1]) strips.push([s * 1.7 - 0.1, s * 1.7 + 0.1, 0.025, 0.025, 'dash']);
  const pos = new Float32Array(N * strips.length * 12), col = new Float32Array(pos.length), index = [];
  for (let i = 0; i < N; i++) strips.forEach(([, , , , c], j) => {
    const v = (i * strips.length + j) * 4, tone = C(c === 'dash' ? '#ffffff' : c);
    if (c !== 'dash' && i % 2) tone.lerp(C('#ffffff'), 0.07); // うっすら横じま。速さが見える
    for (let k = 0; k < 4; k++) tone.toArray(col, (v + k) * 3);
    index.push(v, v + 1, v + 2, v + 1, v + 3, v + 2);
  });
  const roadGeo = new THREE.BufferGeometry();
  roadGeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); roadGeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); roadGeo.setIndex(index);
  const road = new THREE.Mesh(roadGeo, glow); road.frustumCulled = false; root.add(road);
  // 伸びていく先っぽの光
  const tip = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#ffffff' })); root.add(tip);
  // 木と芽と花
  const TREES = 10, treeGeo = treeShape();
  const trees = Array.from({ length: TREES }, () => { const m = new THREE.Mesh(treeGeo, paint); m.frustumCulled = false; root.add(m); return m; });
  const BUDS = 110, m4 = new THREE.Matrix4(), q4 = new THREE.Quaternion(), e4 = new THREE.Euler(), p4 = new THREE.Vector3(), s4 = new THREE.Vector3();
  const stems = new THREE.InstancedMesh(sproutShape(), paint, BUDS), blooms = new THREE.InstancedMesh(flowerShape(), paint, BUDS);
  for (const m of [stems, blooms]) { m.frustumCulled = false; root.add(m); }
  for (let i = 0; i < BUDS; i++) blooms.setColorAt(i, C(['#ff9fbd', '#ffffff', '#ffd76a', '#b99cf5', '#8fd0ff'][(i * 3) % 5]));
  // 車の影
  const shade = new THREE.Mesh(new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#4a2f8a', transparent: true, opacity: 0.32, depthWrite: false })); shade.scale.set(1.25, 1, 2.3); scene.add(shade);

  let laid = null, drawn = -1;
  function lay(run, r) { // 道なりに並べる
    laid = r; drawn = -1;
    const len = r.de - r.da, at = (i) => r.da + (len * i) / N;
    for (let i = 0; i < N; i++) {
      const d0 = at(i), d1 = at(i + 1), y0 = run.rideAt(r, d0), y1 = run.rideAt(r, d1);
      strips.forEach(([x0, x1, h0, h1, c], j) => {
        const end = c === 'dash' && i % 3 === 2 ? d0 : d1, ye = end === d0 ? y0 : y1; // 3つに1つは空けて破線に
        pos.set([x0, y0 + h0, -(d0 - r.da), x1, y0 + h1, -(d0 - r.da), x0, ye + h0, -(end - r.da), x1, ye + h1, -(end - r.da)], (i * strips.length + j) * 12);
      });
    }
    roadGeo.attributes.position.needsUpdate = true;
  }
  const hide = () => { root.visible = shade.visible = false; for (const s of seeds) s.g.visible = false; };
  return {
    hide,
    warm(draw) { root.visible = shade.visible = true; for (const s of seeds) s.g.visible = true; draw(); hide(); },
    sync(run, time, car) {
      hide();
      if (run.inside) return;
      const t = run.t, me = run.dist();
      const L = run.lifts.find((q) => t > q.t0 - 3 && t < q.t1 + 2);
      if (!L) return;
      if (!L.ride) L.seeds.forEach((s, i) => {
        const d = run.dist(s.ta) - me, v = seeds[i];
        v.g.visible = d > -12 && d < 170; if (!v.g.visible) return;
        v.g.position.set(run.laneX(s.lane), s.y + 1.5 + 0.12 * Math.sin(time * 4 + i), -d);
        v.core.rotation.y = time * 3; v.core.rotation.z = 0.2 * Math.sin(time * 5);
        v.rings.forEach((m, k) => { const p = (time * 0.9 + k * 0.5) % 1; m.scale.setScalar(0.9 + p * 1.1); m.visible = p < 0.85; });
      });
      const r = L.ride;
      if (!r) return;
      if (laid !== r) lay(run, r);
      const len = r.de - r.da, k = Math.min(1, (t - r.t) / GROW), front = len * (1 - (1 - k) ** 1.6), z = me - r.da;
      root.visible = true; root.position.z = z;
      roadGeo.setDrawRange(0, Math.floor((front / len) * N) * strips.length * 6);
      tip.visible = k < 1; tip.position.set(Math.sin(time * 9) * 2.5, run.rideAt(r, r.da + front) + 0.8 + Math.sin(time * 13) * 0.5, -front); tip.rotation.set(time * 7, time * 9, 0); tip.scale.setScalar(0.8 + 0.3 * Math.sin(time * 20));
      shade.visible = run.riding === 1 && !!run.carry; shade.position.set(car.x, car.y + 0.05, 0); shade.rotation.x = 0;
      const since = t - r.t; // 芽ぶき終わったら動かさない
      if (drawn === 1) return;
      drawn = since > GROW + 1.2 ? 1 : 0;
      const pop = (d) => spring((front - d) / 22 + (k >= 1 ? (since - GROW) * 1.4 : 0));
      trees.forEach((m, i) => {
        const side = i % 2 ? 1 : -1, d = len * (0.1 + 0.84 * (Math.floor(i / 2) + (i % 2) * 0.5) / (TREES / 2)), g = pop(d);
        m.visible = g > 0; m.position.set(side * (HALF + 3.1), run.rideAt(r, r.da + d) - (1 - Math.min(1, g)) * 12, -d); m.scale.set(g, Math.max(0.01, g), g); m.rotation.y = i * 1.3;
      });
      for (let i = 0; i < BUDS; i++) {
        const side = i % 2 ? 1 : -1, d = (len * (i + 0.5)) / BUDS, g = Math.max(0, pop(d)), h = 0.75 + ((i * 7) % 5) * 0.16, x = side * (HALF + 0.35 + ((i * 3) % 4) * 0.1), y = run.rideAt(r, r.da + d);
        q4.setFromEuler(e4.set(0, i * 2.1, -side * 0.22));
        stems.setMatrixAt(i, m4.compose(p4.set(x, y, -d), q4, s4.set(g, g * h, g)));
        const f = g * (i % 3 ? 0.85 : 1.25);
        blooms.setMatrixAt(i, m4.compose(p4.set(x + side * 0.22 * h * g, y + h * g, -d), q4.setFromEuler(e4.set(-0.25, 0, i)), s4.set(f, f, f)));
      }
      stems.instanceMatrix.needsUpdate = blooms.instanceMatrix.needsUpdate = true;
    },
  };
}
