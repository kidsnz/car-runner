import * as THREE from 'three';
import { ARM } from '../lion.js';
import { createCloth, createGlass, parts } from '../river/lion-mate.js';

// 月の主役：ライオンのぬいぐるみに、宇宙服のヘルメット。月の重力で、ぽーんと跳ねて進む。前は -Z。
//   塗る所 … body = ヘルメットの金具、roof = アンテナの玉、wheels = 首の輪
const ss = THREE.MathUtils.smoothstep, { clamp, lerp } = THREE.MathUtils, DOWN = new THREE.Vector3(0, -1, 0), SIZE = 1.05;

export function createAstroLion() {
  const P = parts(), group = new THREE.Group(), chassis = new THREE.Group(), spring = new THREE.Group(), lion = new THREE.Group(), torso = new THREE.Group(), head = new THREE.Group(), tail = new THREE.Group();
  group.add(chassis); chassis.add(spring); spring.add(lion); lion.rotation.y = Math.PI; lion.scale.setScalar(SIZE); lion.add(torso);
  const cloth = createCloth(), put = (g, parent, mat = cloth, shadow = false) => { const m = new THREE.Mesh(g, mat); m.castShadow = shadow; m.frustumCulled = false; parent.add(m); return m; };
  torso.position.copy(P.HIP); put(P.torso, torso, cloth, true);
  head.position.copy(P.neck); torso.add(head); put(P.head, head, cloth, true);
  tail.position.copy(P.rump); torso.add(tail); put(P.tail, tail);
  const lids = P.lids.map(({ p, r, g }) => { const h = new THREE.Group(); h.position.copy(p); h.quaternion.copy(r); head.add(h); return put(g, h); });
  const arms = P.arms.map(({ side, at, g }) => { const a = new THREE.Group(); a.position.copy(at); torso.add(a); put(g, a); return { side, a }; });
  // ヘルメット：透明な丸い鉢＋首の輪＋耳の金具＋アンテナ。たてがみと耳がまるごと入る
  const paint = { body: new THREE.MeshStandardMaterial({ roughness: 0.35, flatShading: true }), roof: new THREE.MeshStandardMaterial({ roughness: 0.3, flatShading: true }), wheels: new THREE.MeshStandardMaterial({ roughness: 0.35, flatShading: true }) };
  for (const m of Object.values(paint)) m.emissiveIntensity = 0.28;
  const white = new THREE.MeshStandardMaterial({ color: '#f4f6fa', roughness: 0.4, flatShading: true, emissive: '#8a93a8', emissiveIntensity: 0.25 }), shine = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const hat = new THREE.Group(); hat.position.set(0, 0.34, 0.06); head.add(hat);
  const R = 0.68, bowl = put(new THREE.SphereGeometry(R, 28, 20), hat, createGlass()); bowl.renderOrder = 4;
  put(new THREE.TorusGeometry(0.42, 0.075, 8, 22).rotateX(Math.PI / 2), hat, white).position.y = -0.53;
  put(new THREE.TorusGeometry(0.47, 0.06, 7, 22).rotateX(Math.PI / 2), hat, paint.wheels).position.y = -0.62;
  put(new THREE.TorusGeometry(R + 0.005, 0.03, 6, 30, Math.PI).translate(0, 0, 0), hat, paint.body); // 頭の上を渡る帯
  for (const s of [-1, 1]) {
    const c = put(new THREE.CylinderGeometry(0.17, 0.2, 0.12, 12).rotateZ(Math.PI / 2), hat, white); c.position.x = s * (R + 0.02);
    const d = put(new THREE.CylinderGeometry(0.1, 0.13, 0.1, 10).rotateZ(Math.PI / 2), hat, paint.body); d.position.x = s * (R + 0.1);
  }
  const mast = new THREE.Group(); mast.position.set(0.3, R * 0.9, 0); mast.rotation.z = -0.25; hat.add(mast);
  put(new THREE.CylinderGeometry(0.018, 0.03, 0.34, 6).translate(0, 0.17, 0), mast, white);
  put(new THREE.IcosahedronGeometry(0.085, 1), mast, paint.roof).position.y = 0.38;
  for (const [a, b, l] of [[0.5, 2.7, 0.75], [0.25, 2.2, 0.3]]) { const g = put(new THREE.TorusGeometry(R * 0.9, 0.022, 5, 14, l), hat, shine); g.rotation.set(-a, Math.PI + 0.35, b - 1.2); } // つや（後ろから見える側）

  // 砂ぼこり（着地）と星くず（上下の動き）
  const dust = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshLambertMaterial({ color: '#e9eaf2', emissive: '#6d7080' }), 18), spark = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ color: '#fff0a8' }), 16);
  dust.frustumCulled = spark.frustumCulled = false; dust.visible = spark.visible = false; group.add(dust, spark);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s3 = new THREE.Vector3(), want = new THREE.Vector3(), aim = new THREE.Vector3();
  const set = (mesh, i, x, y, z, r, a) => mesh.setMatrixAt(i, m.compose(p.set(x, y, z), q.setFromEuler(e.set(a, a * 1.3, 0)), s3.setScalar(Math.max(0.0001, r))));
  let hitT = -9, puffT = -9, dirY = 1, hop = 0, up = 0, turn = 0, was = 0;

  return {
    group, chassis,
    setPaint(c) { for (const n in paint) if (c[n]) { paint[n].color.set(c[n]); paint[n].emissive.set(c[n]); } },
    roll() {},
    land(time) { hitT = time; },
    puff(time, dir) { puffT = time; dirY = dir; },
    /** y … 地面からの高さ  vy … 上下の速さ  idle … 色を選ぶ画面  dash 0〜1  crash 0〜1 */
    float({ time, y = 0, vy = 0, lean = 0, idle = false, dash = 0, crash = 0, happy = false, speed = 0 }) {
      const dt = clamp(time - was, 0, 0.05); was = time; const go = (v, to, k) => v + (to - v) * Math.min(1, dt * k + (dt ? 0 : 1));
      const ground = !idle && y < 0.06, beat = time * (idle ? 1.9 : 3.3 + speed * 1.2), b = Math.abs(Math.sin(beat));
      hop = go(hop, ground || idle ? 1 : 0, 10); up = go(up, clamp(vy / 11, -1, 1), 12);
      const since = time - hitT, land = since < 0.5 ? Math.exp(-since * 9) * Math.cos(since * 24) : 0; // 着地で、ぺしゃっとつぶれて戻る
      const squash = hop * (0.1 * (1 - ss(b, 0, 0.35))) + 0.24 * land, stretch = 0.13 * Math.abs(up);
      spring.position.y = hop * b * (idle ? 0.3 : 0.5) + (1 - hop) * 0.07 * Math.sin(time * 2.4);
      spring.scale.set(1 + squash * 0.7 - stretch * 0.5, 1 - squash + stretch, 1 + squash * 0.7 - stretch * 0.5);
      spring.rotation.set(-0.16 * up - 0.5 * dash + crash * -5.5, 0, 0); if (crash) { spring.position.y += Math.sin(Math.PI * Math.min(1, crash)) * 1.6; }
      turn = go(turn, happy ? 1 : 0, 5);
      torso.rotation.set(-0.04, turn * 2.6, lean * 0.3);
      head.rotation.set(0.06 - 0.25 * up + 0.05 * Math.sin(beat * 2), 0.2 * Math.sin(time * 0.9) * (1 - turn) * (idle ? 1 : 0.5), -lean * 0.25 + 0.06 * Math.sin(beat));
      const shut = crash > 0.02 ? 1 : time % 3.1 < 0.13 ? 1 : 0; for (const l of lids) l.rotation.x = lerp(-1.15, 1.35, shut);
      const spread = Math.max(1 - hop, Math.abs(up), dash);
      for (const { side, a } of arms) {
        want.set(side * (0.35 + 0.1 * b), -0.5 + 0.5 * b, 0.9).lerp(aim.set(side * 1.1, 0.25 + up * 0.5 + 0.12 * Math.sin(time * 5 + side), 0.35), spread); // 浮くと両手を広げる
        want.lerp(aim.set(side * 0.35, 0.5, 1.4), dash * 0.9); if (turn) want.lerp(aim.set(side * 0.7, 1, 0.3 + 0.2 * Math.sin(time * 8)), turn);
        a.quaternion.setFromUnitVectors(DOWN, want.normalize());
      }
      tail.rotation.set(0.5 - 0.5 * up, 0.5 * Math.sin(time * 4.2), 0); mast.rotation.x = 0.14 * Math.sin(beat * 2) + 0.3 * up;
      dust.visible = since < 0.75; // 真空の月の砂：弧を描いて、すとんと落ちる
      if (dust.visible) { const k = since / 0.75; for (let i = 0; i < dust.count; i++) { const a = i / dust.count * 6.283, v = 1.1 + (i * 0.37 % 1) * 1.3; set(dust, i, Math.cos(a) * (0.5 + v * k), 0.06 + 3.4 * (0.4 + i * 0.61 % 1 * 0.6) * k * (1 - k) - y, Math.sin(a) * (0.5 + v * k) + 5 * k, 0.15 * (1 - k * k), i); } dust.instanceMatrix.needsUpdate = true; }
      const sp = (time - puffT) / 0.5; spark.visible = sp < 1;
      if (spark.visible) { for (let i = 0; i < spark.count; i++) { const a = i * 2.4, r = 0.35 + 0.7 * sp * (0.5 + i * 0.37 % 1); set(spark, i, Math.cos(a) * r, (dirY > 0 ? 0.1 : 2.2) - dirY * sp * (0.6 + i * 0.61 % 1 * 1.3), Math.sin(a) * r, 0.11 * (1 - sp), i + time * 4); } spark.instanceMatrix.needsUpdate = true; }
    },
  };
}
