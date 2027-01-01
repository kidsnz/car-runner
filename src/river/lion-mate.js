import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ARM, createLionRig } from '../lion.js';

// 助手席のライオン。ボスと同じ形・同じ顔を小さく作り、動く所ごとに1つの形へまとめる（粒も房も頂点の色にする）。
// 形は全部の船で使い回し、材料だけ船ごとに作る（過去の自分は opacity で薄くなる）
const ss = THREE.MathUtils.smoothstep, { lerp } = THREE.MathUtils;
const DOWN = new THREE.Vector3(0, -1, 0), SEAT = { boat: [0.37, 0.36, 0.5, 0.8], sub: [0.2, 0.66, 0.34, 0.68] }; // 右・上・後ろ・大きさ

/** node の下を1つの形に。skip の下は含めない */
function bake(node, skip = []) {
  node.updateWorldMatrix(true, true);
  const inv = node.matrixWorld.clone().invert(), list = [], m = new THREE.Matrix4(), q = new THREE.Matrix4(), c = new THREE.Color(), k = new THREE.Color();
  const walk = (o) => {
    if (skip.includes(o)) return;
    if (o.isMesh) {
      const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, n = src.attributes.position.count, vc = o.material.vertexColors && src.attributes.color;
      m.multiplyMatrices(inv, o.matrixWorld);
      for (let i = 0; i < (o.isInstancedMesh ? o.count : 1); i++) {
        const g = new THREE.BufferGeometry(), col = new Float32Array(n * 3);
        g.setAttribute('position', src.attributes.position.clone()); g.setAttribute('normal', src.attributes.normal.clone());
        c.copy(o.material.color);
        if (o.isInstancedMesh) { o.getMatrixAt(i, q); g.applyMatrix4(q.premultiply(m)); if (o.instanceColor) { o.getColorAt(i, k); c.multiply(k); } } else g.applyMatrix4(m);
        for (let j = 0; j < n; j++) { col[j * 3] = c.r * (vc ? vc.getX(j) : 1); col[j * 3 + 1] = c.g * (vc ? vc.getY(j) : 1); col[j * 3 + 2] = c.b * (vc ? vc.getZ(j) : 1); }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        list.push(g);
      }
    }
    o.children.forEach(walk);
  };
  walk(node);
  return mergeGeometries(list);
}

let PARTS = null;
/** 動く所ごとにまとめた、軽いライオン（月の src/moon/lion-astro.js も使う） */
export function parts() {
  if (PARTS) return PARTS;
  const { torso, head, tail, arms, lids, HIP } = createLionRig({ small: true });
  for (const a of arms) { a.arm.add(a.paw); a.paw.position.set(0, -ARM, 0.02); }
  const hinge = lids.map((l) => l.parent);
  PARTS = {
    HIP, neck: head.position.clone(), rump: tail.position.clone(), arms: arms.map((a) => ({ side: a.side, at: a.arm.position.clone(), g: null, a })),
    lids: hinge.map((h) => { h.updateWorldMatrix(true, false); head.updateWorldMatrix(true, false); const m = head.matrixWorld.clone().invert().multiply(h.matrixWorld), p = new THREE.Vector3(), r = new THREE.Quaternion(); m.decompose(p, r, new THREE.Vector3()); return { p, r, g: bake(h) }; }),
  };
  PARTS.head = bake(head, hinge); PARTS.tail = bake(tail);
  for (const q of PARTS.arms) { q.g = bake(q.a.arm); delete q.a; }
  PARTS.torso = bake(torso, [head, tail, ...arms.map((a) => a.arm)]);
  return PARTS;
}

export function createCloth() {
  const cloth = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  cloth.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.22;'); }; // 座席の影でも顔が沈まない
  cloth.customProgramCacheKey = () => 'lion-mate';
  return cloth;
}
/** ヘルメットのガラス：真ん中は透き通り、縁だけ光る */
export function createGlass() {
  const glassy = new THREE.MeshLambertMaterial({ color: '#dffaff', emissive: '#9be8f5', emissiveIntensity: 0.5, transparent: true, opacity: 0.95, depthWrite: false });
  glassy.onBeforeCompile = (q) => { q.fragmentShader = q.fragmentShader.replace('#include <opaque_fragment>', 'float rim = 1.0 - abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) ); diffuseColor.a *= 0.07 + 0.93 * rim * rim * rim;\n#include <opaque_fragment>'); }; // 真ん中は透き通り、縁だけ光る
  glassy.customProgramCacheKey = () => 'lion-helmet';
  return glassy;
}
export function createLionMate() {
  const P = parts(), group = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group(), tail = new THREE.Group();
  const cloth = createCloth();
  const put = (g, parent) => { const m = new THREE.Mesh(g, cloth); m.frustumCulled = false; parent.add(m); return m; };
  group.rotation.y = Math.PI; // ぬいぐるみの正面は +Z、船の前は -Z
  group.add(torso); torso.position.copy(P.HIP); put(P.torso, torso);
  head.position.copy(P.neck); torso.add(head); put(P.head, head);
  tail.position.copy(P.rump); torso.add(tail); put(P.tail, tail);
  const lids = P.lids.map(({ p, r, g }) => { const h = new THREE.Group(); h.position.copy(p); h.quaternion.copy(r); head.add(h); return put(g, h); });
  const arms = P.arms.map(({ side, at, g }) => { const a = new THREE.Group(); a.position.copy(at); torso.add(a); put(g, a); return { side, a, dir: new THREE.Vector3(0, -0.5, 1) }; });
  // 潜水艦では、丸いガラスの潜水ヘルメット（金の輪つき）
  const helmet = new THREE.Group(), glassy = createGlass();
  const shell = new THREE.Mesh(new THREE.SphereGeometry(0.64, 20, 14), glassy);
  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.055, 6, 18).rotateX(Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#ffc94a', emissive: '#6b4400' }));
  const glint = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.03, 4, 10, 0.8), new THREE.MeshBasicMaterial({ color: '#ffffff' }));
  for (const m of [shell, collar, glint]) { m.frustumCulled = false; helmet.add(m); }
  shell.renderOrder = 4; collar.position.y = -0.5; glint.rotation.set(-0.3, Math.PI, 0.7); glint.position.z = -0.24; // つやは、後ろから見える側に
  helmet.position.set(0, 1.4, 0.1).sub(P.HIP); torso.add(helmet);
  const want = new THREE.Vector3();
  let last = 0, back = 0, up = 0, shake = 0;

  /** back = 振り返り具合、up = ばんざい、shake = 水を振り払う */
  function pose(time, lean, wave, calm) {
    torso.rotation.set(-0.06 - 0.1 * up, -1.2 * back, lean * 0.35 + 0.03 * Math.sin(time * 2.1));
    head.rotation.set(lerp(0.04, -0.3, back) - 0.2 * up + (calm ? 0 : 0.035 * Math.sin(time * 9)), -1.72 * back + 0.5 * shake * Math.sin(time * 30), -lean * 0.3 + 0.1 * back * Math.sin(time * 2.6) + 0.12 * shake * Math.sin(time * 30 + 1));
    const blink = time % 3.3 < 0.13 ? 1 : 0;
    for (const l of lids) l.rotation.x = lerp(-1.15, 1.35, Math.max(blink, shake > 0.15 ? 1 : 0));
    for (const { side, a, dir } of arms) {
      want.set(side * 0.1, -0.35, 1); // ふだんは前の手すりに
      if (side < 0) want.lerp(dir.set(-0.75 + 0.45 * Math.sin(time * 9) * wave, 1, 0.25), back * Math.max(0.15, wave)); // 外側の手を振る
      want.lerp(dir.set(side * (0.55 + 0.15 * Math.sin(time * 14)), 1, 0.1), up);
      a.quaternion.setFromUnitVectors(DOWN, want.normalize());
    }
    tail.rotation.set(0.9, 0.5 * Math.sin(time * (3 + 5 * Math.max(back, up))), 0);
  }
  pose(1, 0, 0, true);

  return {
    group,
    /** k：0 = 船の助手席、1 = 潜水艦の丸い操縦席 */
    sit(k) { const f = (i) => lerp(SEAT.boat[i], SEAT.sub[i], k); group.position.set(f(0), f(1), f(2)); group.scale.setScalar(f(3)); const h = ss(k, 0.45, 1); helmet.visible = h > 0; helmet.scale.setScalar(Math.max(0.001, h * (1 + 0.25 * Math.sin(Math.PI * h)))); },
    /** 後ろを振り返って手を振り、ときどき前を見る。跳んだらばんざい、水をかぶったらぶるぶる */
    ride({ time, lean = 0, air = false, idle = false, inside = false, wet = 0 }) {
      const dt = Math.min(0.05, Math.max(0, time - last)) || (Math.abs(time - last) > 0.05 ? 1 : 0), go = (v, to, s) => v + (to - v) * Math.min(1, dt * s); last = time;
      const c = time % 6.5, turn = idle ? 1 : ss(c, 0, 0.5) * (1 - ss(c, 4.4, 4.9));
      back = go(back, turn, 7); up = go(up, air && !inside ? 1 : 0, 12); shake = go(shake, wet > 0.45 ? 1 : 0, 10);
      pose(time, lean, idle ? ss(Math.sin(time * 0.9), -0.2, 0.3) : ss(c, 0.5, 0.9) * (1 - ss(c, 2.6, 3.1)), idle || inside);
    },
  };
}
