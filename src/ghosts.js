import * as THREE from 'three';
import { createCar } from './car.js';
import { createBoat } from './river/boat.js';
import { createAstroLion } from './moon/lion-astro.js';
import { createKid } from './school/kid.js';
import { TA, ghostAt } from './timeattack.js';

// 過去の自分（半透明の車）と、スタート・ゴールの門
export function createGhosts(scene) {
  const make = (build) => Array.from({ length: TA.keep }, () => {
    const car = build();
    const mats = new Set();
    car.group.traverse((o) => { if (o.isMesh) { o.castShadow = false; mats.add(o.material); } });
    for (const m of mats) m.transparent = true;
    car.group.visible = false;
    scene.add(car.group);
    return { ...car, mats, lastX: 0, lastD: 0 };
  });
  let cars = make(createCar);
  const sets = { car: cars };

  const black = new THREE.MeshStandardMaterial({ color: '#1c1d1f', roughness: 0.8 });
  const white = new THREE.MeshStandardMaterial({ color: '#f5f5f2', roughness: 0.8 });
  const unit = new THREE.BoxGeometry(1, 1, 1);
  const gate = (banner) => { // スタートは路面の線だけ（幕があると時間の文字が読めない）
    const g = new THREE.Group();
    const add = (m, w, h, d, x, y, z) => {
      const b = new THREE.Mesh(unit, m);
      b.scale.set(w, h, d); b.position.set(x, y, z); g.add(b);
    };
    if (banner) for (const x of [-6.2, 6.2]) add(black, 0.4, 8.6, 0.4, x, 4.3, 0);
    for (let i = 0; i < 12; i++) for (let j = 0; j < 2; j++) {
      const m = (i + j) % 2 ? black : white;
      if (banner) add(m, 1, 0.8, 0.3, i - 5.5, 7.4 + j * 0.8, 0);       // 上の幕
      if (i > 0 && i < 11) add(m, 1, 0.02, 1, i - 5.5, 0.02, j); // 路面
    }
    g.visible = false;
    scene.add(g);
    return g;
  };
  const start = gate(false), goal = gate(true);

  return {
    /** 学校では、過去の自分も小学生になる */
    as(kind) { for (const c of cars) c.group.visible = false; cars = sets[kind] ??= make(kind === 'boat' ? createBoat : kind === 'lion' ? createAstroLion : createKid); },
    setRecords(records) { cars.forEach((c, i) => { c.rec = records[i]; if (c.rec) c.setPaint(c.rec.paint); }); },
    hide() { start.visible = goal.visible = false; for (const c of cars) c.group.visible = false; },
    sync(ta) {
      const me = ta.run.dist();
      start.position.z = me - 3; goal.position.z = me - TA.goal;
      start.visible = start.position.z < 20; goal.visible = goal.position.z > -175 && goal.position.z < 20;
      for (const c of cars) {
        const g = c.rec && ghostAt(c.rec, ta.time);
        const z = g ? me - ta.run.dist(g.t) : 0;
        c.group.visible = !!g && z < 14 && z > -175 && g.inside === !!ta.run.inside; // 近道の中と外では、互いに見えない
        if (!c.group.visible) continue;
        c.group.position.set(g.x, g.y, z);
        c.group.rotation.y = -THREE.MathUtils.clamp((g.x - c.lastX) * 1.2, -0.25, 0.25);
        c.lastX = g.x; c.dive?.(g.inside ? 1 : 0); c.float?.({ time: ta.time, y: g.y }); // 近道の中では潜水艦
        if (c.pose) { const at = ta.run.dist(g.t); c.roll(Math.max(0, at - c.lastD)); c.lastD = at; c.pose({ time: ta.time, air: g.y > 0.05 ? 1 : 0 }); }
        // 自分と重なるほど薄くして、前が見えなくならないようにする
        const near = Math.hypot(z / 5, (g.x - ta.run.x) / 2.5);
        const opacity = 0.5 * Math.min(1, near);
        c.group.visible = opacity > 0.06;
        for (const m of c.mats) m.opacity = opacity;
      }
    },
  };
}
