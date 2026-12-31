import * as THREE from 'three';
import { CUT, GATE } from './shortcut-run.js';

// 近道の絵：入口をふさぐ岩、飛んでいって突き刺さる敵、誘う矢印、土けむり。中の岩と丸太は traffic.js
const rnd = (() => { let a = 5; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })();
const lump = (r) => { // 角ばった岩
  const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position, seen = new Map();
  for (let i = 0; i < p.count; i++) {
    const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join();
    if (!seen.has(k)) seen.set(k, 0.8 + rnd() * 0.35);
    const s = seen.get(k); p.setXYZ(i, p.getX(i) * s, p.getY(i) * s, p.getZ(i) * s);
  }
  g.computeVertexNormals();
  return g;
};
export function createCutView(scene) {
  const root = new THREE.Group();
  root.visible = false; scene.add(root);
  const greys = ['#8b8378', '#7a7268', '#9b9283', '#6d665e'].map((color) => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }));
  const shapes = [lump(1), lump(1), lump(1)];
  // ふさぐ岩：下から積む。x は入口の中心から
  const plug = [[-1.35, 0.7, 1.05], [0.2, 0.75, 1.15], [1.5, 0.65, 0.95], [-0.7, 2.0, 1.0], [0.95, 2.05, 1.05], [-1.6, 2.35, 0.7], [0.1, 3.2, 0.95], [1.5, 3.25, 0.75], [-1.05, 3.6, 0.75], [0.5, 4.35, 0.7]].map(([x, y, r], i) => {
    const m = new THREE.Mesh(shapes[i % 3], greys[i % 4]);
    m.scale.setScalar(r); m.castShadow = true;
    root.add(m);
    return { m, x, y, r, spin: rnd() * 6, vx: (rnd() - 0.5) * 9 + 3, vy: 4 + rnd() * 6, vz: 5 + rnd() * 9 };
  });
  const puff = new THREE.MeshBasicMaterial({ color: '#cbbfae', transparent: true, depthWrite: false });
  const puffs = Array.from({ length: 9 }, (_, i) => { const m = new THREE.Mesh(shapes[i % 3], puff); root.add(m); return { m, x: (rnd() - 0.5) * 5, y: rnd() * 4, s: 1 + rnd() * 1.4 }; });
  // 矢印：路面を右奥へ流れる3つと、入口の上で跳ねる1つ
  const teal = new THREE.MeshBasicMaterial({ color: '#12cdbb', transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const chevron = new THREE.ShapeGeometry(new THREE.Shape([[-1, -0.5], [0, 0.5], [1, -0.5], [1, 0.1], [0, 1.1], [-1, 0.1]].map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(-Math.PI / 2);
  const flow = [0, 1, 2, 3, 4].map(() => { const m = new THREE.Mesh(chevron, teal); m.renderOrder = 1; root.add(m); return m; });
  const down = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.2, 4).rotateX(Math.PI), new THREE.MeshBasicMaterial({ color: '#12cdbb' }));
  root.add(down);

  return {
    hide() { root.visible = false; },
    /** dist = 走った距離。run が無いとき（色を選ぶ画面）は、ふさがったまま */
    sync(run, dist, time) {
      const n = Math.max(0, Math.ceil((dist - 20 - GATE.at) / GATE.every)), d = GATE.at + n * GATE.every - dist;
      root.visible = d < 175 && !run?.inside;
      if (!root.visible) return;
      root.position.z = -d;
      const g = run?.gates?.find((q) => q.n === n), s = g?.boom ? run.t - g.boom : -1;
      for (const { m, x, y, r, spin, vx, vy, vz } of plug) {
        const k = Math.max(0, s), fall = Math.max(r * 0.5, y + vy * k - 11 * k * k);
        const out = s < 0 ? 0 : Math.min(k, 0.9);
        m.position.set(CUT.mouth + x + (x < 0 ? -0.5 : 1) * Math.abs(vx) * out * 0.35, fall, -0.6 + (s < 0 ? 0 : -vz * out)); // 奥へ砕け散る
        m.rotation.set(spin + out * vz, spin * 2 + out * 5, spin * 3);
        m.visible = s < 0.9;
      }
      const smoke = s < 0 ? 0 : Math.max(0, 1 - s / 1.1);
      puff.opacity = smoke * 0.75;
      for (const { m, x, y, s: size } of puffs) { m.visible = smoke > 0; m.position.set(CUT.mouth + x * (1 + s), y + s * 2.5, s * 5); m.scale.setScalar(size * (0.6 + s * 2)); }
      const open = s >= 0 && !run.taking;
      down.visible = open; down.position.set(CUT.mouth, 6.2 + Math.abs(Math.sin(time * 6)) * 0.7, 0.8); down.rotation.y = time * 3;
      flow.forEach((m, i) => { // 右の車線から入口へ
        m.visible = open;
        const k = (i / 5 + time * 0.9) % 1, x = 3.4 + (CUT.mouth - 3.4) * k * k * (3 - 2 * k);
        m.position.set(x, 0.09, 34 - k * 33); m.rotation.y = -Math.sin(k * Math.PI) * 0.35;
      });
      teal.opacity = 0.9;
    },
  };
}
