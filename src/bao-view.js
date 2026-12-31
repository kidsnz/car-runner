import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BAO } from './rice-run.js';

// 小籠包爆弾の絵：横の歩道から投げてくる料理人・飛んでくる小籠包・照準・破裂・画面に張りつくスープ。ルールは rice-run.js
const rnd = (() => { let a = 41; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })();
const r = (a, b) => a + (b - a) * rnd();
const smooth = (k) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };

// --- 画面のスープ（SVG）。1つずつ「びちゃっ」と出て、垂れて、消える ---
// [横%, 縦%, 大きさ（画面に対する割合）, 種類]。道の先を隠しつつ、すき間から少し見える並び
const SPLATS = [
  [33, 33, 0.62, 'soup'], [70, 40, 0.58, 'soup'], [52, 15, 0.44, 'soup'], [12, 64, 0.36, 'soup'], [90, 70, 0.34, 'soup'], [47, 60, 0.24, 'soup'],
  [27, 38, 0.27, 'skin'], [73, 30, 0.3, 'skin'], [56, 44, 0.16, 'meat'], [40, 22, 0.13, 'meat'], [84, 54, 0.13, 'meat'],
];
function blob(spikes, deep) { // 飛び散った形：外へ伸びた先が丸い
  const pts = [];
  for (let i = 0; i < spikes; i++) {
    const a = (i / spikes) * Math.PI * 2, out = 34 + rnd() * deep, w = 0.13 + rnd() * 0.05;
    for (const [da, d] of [[-0.5 * Math.PI * 2 / spikes, 25], [-w, out * 0.86], [0, out], [w, out * 0.86]]) pts.push([50 + Math.cos(a + da) * d, 50 + Math.sin(a + da) * d]);
  }
  const mid = (p, q) => `${((p[0] + q[0]) / 2).toFixed(1)} ${((p[1] + q[1]) / 2).toFixed(1)}`, f = (p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
  return `M${mid(pts.at(-1), pts[0])}${pts.map((p, i) => `Q${f(p)} ${mid(p, pts[(i + 1) % pts.length])}`).join('')}Z`;
}
const drawings = {
  soup() { // 不ぞろいな液だまり：丸を重ねた本体と、長さのまちまちな飛び散り。同じ形を、濃い色で少し太らせて縁にする
    let body = '', hi = '';
    for (let i = 0; i < 9; i++) { const a = r(0, 6.3), k = r(6, 17); body += `<circle cx="${50 + Math.cos(a) * k * 1.15}" cy="${50 + Math.sin(a) * k * 0.9}" r="${r(9, 17)}"/>`; }
    for (let i = 0, a = r(0, 1); a < 6.2; i++, a += r(0.18, 0.75)) { // 飛び散り：細い首と、先の丸い玉
      const far = i % 3 ? r(27, 38) : r(39, 50), w = r(1.6, 5), [c, n] = [Math.cos(a), Math.sin(a)];
      body += `<path d="M${50 + c * 14 - n * w * 1.6} ${50 + n * 14 + c * w * 1.6}Q${50 + c * far * 0.6} ${50 + n * far * 0.6} ${50 + c * far - n * w * 0.35} ${50 + n * far + c * w * 0.35}L${50 + c * far + n * w * 0.35} ${50 + n * far - c * w * 0.35}Q${50 + c * far * 0.6} ${50 + n * far * 0.6} ${50 + c * 14 + n * w * 1.6} ${50 + n * 14 - c * w * 1.6}Z"/><circle cx="${50 + c * far}" cy="${50 + n * far}" r="${w * r(0.7, 1.15)}"/>`;
      if (rnd() < 0.45) body += `<circle cx="${50 + c * (far + r(5, 9))}" cy="${50 + n * (far + r(5, 9))}" r="${r(0.8, 2.2)}"/>`;
    }
    for (let i = 0; i < 9; i++) { const a = r(0, 6.3), k = r(2, 21); hi += `<circle cx="${48 + Math.cos(a) * k}" cy="${47 + Math.sin(a) * k * 0.85}" r="${r(1.2, 5.5)}"/>`; }
    return `<g fill="#c06f18" stroke="#c06f18" stroke-width="2.4" stroke-linejoin="round" transform="translate(0.6 1.2)">${body}</g><g fill="#eda739">${body}</g><path fill="#f7c258" d="${blob(5, 5)}" transform="translate(47 46) scale(.7 .56) translate(-50 -50)"/><g fill="#ffdf8e">${hi}</g><path d="M33 41q3-9 13-12" fill="none" stroke="#fff6d8" stroke-width="3" stroke-linecap="round"/><circle cx="51" cy="28" r="1.6" fill="#fff6d8"/>`;
  },
  skin() { // ひだの付いた皮
    const folds = Array.from({ length: 14 }, (_, i) => { const a = (i / 14) * Math.PI * 2; return `<path d="M${50 + Math.cos(a) * 9} ${50 + Math.sin(a) * 9}Q${50 + Math.cos(a + 0.35) * 24} ${50 + Math.sin(a + 0.35) * 24} ${50 + Math.cos(a + 0.42) * 38} ${50 + Math.sin(a + 0.42) * 38}"/>`; }).join('');
    return `<path fill="#d9c08e" d="${blob(7, 9)}" transform="translate(50 52)scale(1.08)translate(-50 -50)"/><path fill="#fbf1d9" d="${blob(7, 9)}" transform="translate(50 50)scale(1.05)translate(-50 -50)"/><g fill="none" stroke="#dcc696" stroke-width="2.6" stroke-linecap="round">${folds}</g><circle cx="50" cy="50" r="7" fill="#c98b4a"/>`;
  },
  meat: () => `<path fill="#8a4a34" d="${blob(6, 8)}"/><path fill="#b56a4c" d="${blob(6, 6)}" transform="translate(47 46)scale(.7)translate(-50 -50)"/><g stroke="#69b84a" stroke-width="7" stroke-linecap="round"><path d="M34 60l12 7"/><path d="M60 34l9 9"/></g>`,
};

export function createBaoView(scene, layer) {
  // --- 立体 ---
  const mat = (color, glow = 0.3, o = {}) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.6, flatShading: true, ...o });
  const pleat = (() => { // ひだを上でねじって絞った形
    const g = new THREE.SphereGeometry(1, 36, 14), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i), up = Math.max(0, y), a = Math.atan2(z, x) + up * 0.9, d = Math.hypot(x, z);
      const w = d * (1 + 0.1 * up * Math.cos(a * 12) - 0.28 * up * up) * 1.12;
      p.setXYZ(i, Math.cos(a) * w, y > 0 ? y * 0.72 + up ** 6 * 0.22 : y * 0.62, Math.sin(a) * w);
    }
    g.computeVertexNormals(); return g;
  })();
  const dough = mat('#fbeed2', 0.34), knot = mat('#e6cf9f', 0.3), spark = new THREE.MeshBasicMaterial({ color: '#ffd23c' }), hot = new THREE.MeshBasicMaterial({ color: '#ff4a24' }), dark = mat('#2a2220', 0.2);
  const angry = mergeGeometries([-1, 1].map((s) => new THREE.BoxGeometry(0.34, 0.1, 0.08).rotateZ(s * 0.42).translate(s * 0.32, 0.12, 1.04)));
  const eyes = mergeGeometries([-1, 1].map((s) => new THREE.SphereGeometry(0.1, 8, 6).translate(s * 0.3, -0.06, 1.05)));
  const flat = (geo, material) => new THREE.Mesh(geo, material);
  const bombs = [[0, 0, 0], [-0.95, 0.24, 0.35], [0.95, 0.48, 0.2]].map(([dx, wait, dy], i) => {
    const g = new THREE.Group(), body = new THREE.Group();
    const fuse = flat(new THREE.TorusGeometry(0.24, 0.05, 5, 8, Math.PI * 0.8).translate(0.2, 0.92, 0), dark), fire = flat(new THREE.OctahedronGeometry(0.22, 0), spark), glow = flat(new THREE.OctahedronGeometry(0.32, 0), hot);
    fire.position.set(0.44, 1.02, 0); glow.position.copy(fire.position);
    body.add(flat(pleat, dough), flat(new THREE.TorusGeometry(0.17, 0.09, 5, 10).rotateX(Math.PI / 2).translate(0, 0.86, 0), knot), flat(angry, dark), flat(eyes, dark), fuse, fire, glow);
    g.add(body); g.visible = false; scene.add(g);
    return { g, body, fire, glow, dx, wait, dy, size: i ? 0.75 : 1.05 };
  });
  // 料理人：歩道に立ち、両腕でつぎつぎ投げてくる。遠くから分かるように大きめ。原点は足もと、+Z を向く
  const cook = new THREE.Group(), bend = new THREE.Group(), bamboo = mat('#d9a860', 0.28, { side: THREE.DoubleSide }), bamboo2 = mat('#a87438', 0.25, { side: THREE.DoubleSide });
  const white = mat('#f6f7f2', 0.42), skin = mat('#e3a878', 0.3), pants = mat('#2f3b46', 0.25), red = mat('#e23a2a', 0.45), hair = mat('#2b2320', 0.2);
  const cyl = (a, b, h, y, n = 12) => new THREE.CylinderGeometry(a, b, h, n).translate(0, y, 0);
  bend.add(
    flat(cyl(0.42, 0.5, 0.95, 0.5), white), flat(new THREE.BoxGeometry(0.72, 0.85, 0.1).translate(0, 0.28, 0.46), red),      // 上着・前掛け
    flat(new THREE.TorusGeometry(0.27, 0.1, 6, 12).rotateX(Math.PI / 2).translate(0, 1.0, 0), red),                          // 首の布
    flat(new THREE.SphereGeometry(0.42, 14, 10).translate(0, 1.38, 0), skin), flat(new THREE.SphereGeometry(0.1, 8, 6).translate(0, 1.34, 0.42), skin),
    flat(mergeGeometries([-1, 1].map((k) => new THREE.SphereGeometry(0.055, 8, 6).translate(k * 0.16, 1.45, 0.38))), hair),
    flat(mergeGeometries([-1, 1].map((k) => new THREE.BoxGeometry(0.2, 0.06, 0.05).rotateZ(k * 0.35).translate(k * 0.17, 1.57, 0.37))), hair),
    flat(new THREE.TorusGeometry(0.13, 0.035, 5, 10, Math.PI).rotateZ(Math.PI).translate(0, 1.25, 0.39), hair),               // にやり
    flat(cyl(0.36, 0.36, 0.28, 1.78), white), flat(new THREE.SphereGeometry(0.5, 12, 8).scale(1, 0.62, 1).translate(0, 2.08, 0), white), // コック帽
  );
  bend.position.y = 0.85;
  const arms = [-1, 1].map((k) => { // 肩から先
    const a = new THREE.Group(); a.position.set(k * 0.5, 0.86, 0);
    a.add(flat(new THREE.CylinderGeometry(0.15, 0.13, 0.75, 8).translate(0, -0.36, 0), white), flat(new THREE.SphereGeometry(0.17, 8, 6).translate(0, -0.82, 0), skin));
    bend.add(a); return a;
  });
  cook.add(bend, flat(mergeGeometries([-1, 1].map((k) => new THREE.CylinderGeometry(0.19, 0.17, 0.9, 8).translate(k * 0.23, 0.45, 0))), pants));
  // 足もとに積んだ蒸籠
  const stack = new THREE.Group(); // 道にはみ出さないように、料理人の外側と奥に置く
  for (const [x, z, n] of [[1.35, -0.1, 3], [0.35, -1.5, 2]]) for (let k = 0; k < n; k++) stack.add(flat(cyl(0.62, 0.62, 0.34, 0.2 + k * 0.42, 18).translate(x, 0, z), bamboo), flat(new THREE.TorusGeometry(0.63, 0.05, 5, 18).rotateX(Math.PI / 2).translate(x, 0.36 + k * 0.42, z), bamboo2));
  for (const g of [cook, stack]) { g.scale.setScalar(2); g.visible = false; scene.add(g); }
  for (const g of [cook, stack]) g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  // 照準：道に出る輪。追っている間は橙、止まると赤
  const aimMat = new THREE.MeshBasicMaterial({ color: '#ffab2e', transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const aim = new THREE.Group(), ring = flat(new THREE.RingGeometry(1.15, 1.42, 28).rotateX(-Math.PI / 2), aimMat);
  aim.add(ring, ...[0, 1, 2, 3].map((i) => flat(new THREE.PlaneGeometry(0.2, 0.7).rotateX(-Math.PI / 2).translate(0, 0, 1.45).rotateY(i * Math.PI / 2), aimMat)));
  aim.visible = false; aim.renderOrder = 2; scene.add(aim);
  // しぶき
  const N = 46, drops = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff' }), N), m4 = new THREE.Matrix4();
  const seeds = Array.from({ length: N }, (_, i) => { drops.setColorAt(i, new THREE.Color(['#f2ad3d', '#ffd070', '#fbeed2', '#d98526'][i % 4])); return [r(-7, 7), r(2, 9), r(-6, 5), r(0.1, 0.34)]; });
  drops.frustumCulled = false; drops.visible = false; scene.add(drops);

  // --- 画面 ---
  const splats = SPLATS.map(([x, y, size, kind], i) => {
    const el = document.createElement('div');
    el.innerHTML = `<svg viewBox="-8 -8 116 116">${drawings[kind]()}</svg>`;
    layer.append(el);
    return { el, x, y, size, wait: 0.03 * i, fall: r(5, 17) * (kind === 'meat' ? 1.7 : 1), turn: r(-25, 25), end: r(0, 0.22), sx: kind === 'soup' ? 0.13 : 0 };
  });
  layer.hidden = true;
  let dirty = false;
  const wipe = () => { layer.hidden = true; dirty = false; };
  function drawSoup(run) {
    const k = run?.soup || 0;
    if (k <= 0) { if (dirty) wipe(); return; }
    layer.hidden = false; dirty = true;
    const t = (1 - k) * BAO.blind, base = Math.sqrt(innerWidth * innerHeight), flip = run.soups % 2 ? 1 : -1;
    for (const { el, x, y, size, wait, fall, turn, end, sx } of splats) {
      const pop = Math.min(1, Math.max(0, (t - wait) / 0.12)), over = 1 + 0.18 * Math.sin(Math.min(1, pop) * Math.PI);
      const slide = Math.max(0, t - 0.7) ** 1.5, out = smooth((k - end * 0.6) / 0.3), px = size * base;
      el.style.width = el.style.height = `${px}px`;
      el.style.opacity = out * 0.97;
      const cx = (50 + (x - 50) * flip) / 100 * innerWidth - px / 2, cy = (y + slide * fall * 0.55) / 100 * innerHeight - px / 2;
      el.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px) scale(${(pop * over * (0.72 + 0.28 * out)).toFixed(3)},${(pop * over * (0.72 + 0.28 * out) * (1 + slide * sx)).toFixed(3)}) rotate(${turn}deg)`;
    }
  }

  const hide = () => { for (const { g } of bombs) g.visible = false; cook.visible = stack.visible = aim.visible = drops.visible = false; wipe(); };
  return {
    hide,
    warm(draw) { for (const { g } of bombs) g.visible = true; cook.visible = stack.visible = aim.visible = drops.visible = true; draw(); hide(); },
    sync(run, time) {
      drawSoup(run);
      const b = run?.baos?.find((q) => run.t > q.t0 - 1.2 && run.t < q.at + 0.9);
      for (const { g } of bombs) g.visible = false;
      cook.visible = stack.visible = aim.visible = drops.visible = false;
      if (!b) return;
      const t = run.t, s = t - b.t0, u = s / (b.at - b.t0), x = b.lane === null ? run.x : run.laneX(b.lane);
      // 当たる場所の少し先の歩道に立つ。道に対しては動かず、横から山なりに投げる
      const stand = run.dist(b.at) + 7, z0 = run.dist() - stand, hx = b.side * 7;
      cook.visible = stack.visible = z0 < 8;
      stack.position.set(hx, 0.14, z0); stack.scale.x = b.side * 2;
      cook.position.set(hx, 0.14 + (s > b.at - b.t0 ? Math.abs(Math.sin(time * 9)) * 0.3 : 0), z0); cook.rotation.y = -b.side * 0.75;
      const swing = (at) => { const k = (s - at) / 0.3; return k < -1.6 ? 0.3 : k < 0 ? 0.3 + 2.7 * smooth((k + 1.6) / 1.3) : 3 - 2.6 * smooth(k / 0.6); }; // 腕：振りかぶって → 振りおろす
      const throws = [swing(0), swing(0.24)];
      if (s > 0.24) throws[0] = Math.max(throws[0], swing(0.48));
      arms.forEach((a, i) => { a.rotation.x = -throws[i]; a.rotation.z = (i ? 1 : -1) * 0.25; });
      bend.rotation.set(0.28 * Math.sin(Math.max(0, Math.min(1, s / 0.6)) * Math.PI * 3), (throws[0] - throws[1]) * 0.14, 0);
      if (s > 0 && t < b.at) {
        aim.visible = true; aim.position.set(x, 0.07, -5.2);
        const near = Math.max(0, 1 - u); aim.scale.setScalar(1 + near * 1.1); aim.rotation.y = b.lane === null ? time * 3 : 0;
        aimMat.color.set(b.lane === null ? '#ffab2e' : '#ff2a1c'); aimMat.opacity = b.lane === null ? 0.85 : 0.6 + 0.4 * Math.sin(time * 40);
      }
      for (const { g, body, fire, glow, dx, wait, dy, size } of bombs) {
        const k = (s - wait) / (b.at - b.t0 - wait - (0.48 - wait) * 0.12);
        if (k < 0 || k > 1 || t > b.at) continue;
        g.visible = true; // 横は投げた手から車へ、前後は道の上の動きのまま
        const e = k * 0.7 + k * k * 0.3;
        g.position.set(hx * (1 - e) + (x + dx) * e, 4.4 * (1 - k) + (1.5 + dy) * k + 12 * k * (1 - k), z0 + 4.6 * k);
        g.scale.setScalar(size * (b.lane === null ? 1 : 1.12 + 0.12 * Math.sin(time * 45))); // 止まったら、ふくらんで震える
        body.rotation.set(0.25 + Math.sin(time * 9 + dx) * 0.25, Math.sin(time * 6 + wait * 9) * 0.4, Math.sin(time * 11 + dx * 3) * 0.3);
        fire.rotation.set(time * 13, time * 9, 0); fire.scale.setScalar(0.8 + 0.5 * Math.sin(time * 37)); glow.scale.setScalar(0.7 + 0.4 * Math.sin(time * 29 + 1)); glow.rotation.y = time * 11;
      }
      const boom = b.done ? t - b.done : -1; // 破裂。かわしたときは、もとの車線の道に落ちる
      if (boom >= 0) {
        drops.visible = true;
        const y0 = b.miss ? 0.4 : 1.5, back = b.miss ? run.dist() - run.dist(b.done) : 0;
        seeds.forEach(([vx, vy, vz, size], i) => { m4.makeScale(size, size, size).setPosition(x + vx * boom, Math.max(0.06, y0 + vy * boom - 11 * boom * boom), -2.4 + vz * boom + back); drops.setMatrixAt(i, m4); });
        drops.instanceMatrix.needsUpdate = true;
      }
    },
  };
}
