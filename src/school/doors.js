import * as THREE from 'three';
import { DOOR, HALL } from '../school-run.js';
import { builder, paintMaterial } from '../builder.js';

// 教室の引き戸。閉まった形は廊下の景色（stages/school.js）が closedDoor で並べ、
// 開くときだけ、この部品が上に重ねて描く（ガタガタ → ガラッ → 明るい教室が見える）
export const WALL = 6.6;                       // 壁の面 x = ±6.6
export const SIZE = { w: 4.4, h: 4.6 };        // 開口：幅（進む向き）・高さ
export const LOOK = { frame: '#7d5a3c', panel: '#d9b27c', edge: '#b88a55', glass: '#dff0ea', shine: '#ffffff', room: '#ffe9b0', dark: '#8a6a45' };

/** 引き戸1枚（幅 SIZE.w/2）。壁の面から廊下側へ少し出る。side = -1 左の壁・+1 右の壁。z は前後の中心 */
function panel(b, side, z, out, L = LOOK) {
  const w = SIZE.w / 2, x = side * (WALL - out), box = new THREE.BoxGeometry(1, 1, 1), at = (y, h, d, c, dz = 0, o = 0) => b.add(box, c, [x - side * o, y, z + dz], [0, 0, 0], [0.08, h, d]);
  at(1.0, 2.0, w, L.panel); at(1.0, 1.5, w - 0.5, L.edge, 0, 0.02);       // 下の板
  at(3.05, 2.1, w, L.panel); at(3.05, 1.7, w - 0.45, L.glass, 0, 0.03);   // 上のガラス
  at(3.05, 1.7, 0.08, L.panel, 0, 0.05); at(3.35, 0.18, 0.5, L.shine, -0.3, 0.045);
  at(4.2, 0.3, w, L.panel); at(1.9, 0.5, 0.14, L.dark, side * (w / 2 - 0.22), 0.05); // 取っ手
}
/** 閉まったドア一式を builder に足す（原点＝ドアのまん中の床。x は壁の位置まで入っている） */
export function closedDoor(b, side) {
  const box = new THREE.BoxGeometry(1, 1, 1), x = side * WALL, { w, h } = SIZE;
  for (const z of [-w / 2 - 0.12, w / 2 + 0.12]) b.add(box, LOOK.frame, [x, h / 2, z], [0, 0, 0], [0.3, h, 0.24]);
  b.add(box, LOOK.frame, [x, h + 0.12, 0], [0, 0, 0], [0.3, 0.24, w + 0.48]);
  panel(b, side, -w / 4, 0.06); panel(b, side, w / 4, 0.12);
}
/** 景色の1周 480 m の中で、ドアを置く位置。右の壁は昇降口（HALL）の所を抜く */
export const doorSpots = (side) => Array.from({ length: 480 / DOOR.every }, (_, i) => DOOR.first + DOOR.every * i).filter((s) => side < 0 || s < HALL[0] - 4 || s > HALL[1] + 4);

export function createDoors(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const mat = paintMaterial(0.42), glow = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), spill = new THREE.MeshBasicMaterial({ color: '#ffdf8a', transparent: true, opacity: 0.4, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const red = new THREE.MeshBasicMaterial({ color: '#ff3b30' }), geo = {};
  for (const side of [-1, 1]) {
    const p = builder(); panel(p, side, 0, 0); geo[`p${side}`] = p.done();
    const r = builder(), x = side * (WALL - 0.17), a = SIZE.w / 2, c = (h) => new THREE.Color(h); // 開いた先の明るい教室：奥の黒板と机が、平らな絵で見える
    r.quad(c(LOOK.room), [x, 0, -a], [x, 0, a], [x, SIZE.h, a], [x, SIZE.h, -a]);
    const X = side * (WALL - 0.18); r.quad(c('#2f6b52'), [X, 1.9, -1.5], [X, 1.9, 1.5], [X, 3.7, 1.5], [X, 3.7, -1.5]);
    for (const z of [-1.3, 0.1, 1.4]) r.quad(c('#c98f52'), [X, 0.9, z - 0.45], [X, 0.9, z + 0.45], [X, 1.15, z + 0.45], [X, 1.15, z - 0.45]);
    geo[`r${side}`] = r.done();
    const f = new THREE.BufferGeometry(); f.setAttribute('position', new THREE.Float32BufferAttribute([side * WALL, 0.05, -2.1, side * WALL, 0.05, 2.1, side * 2.2, 0.05, 3.4, side * WALL, 0.05, -2.1, side * 2.2, 0.05, 3.4, side * 2.2, 0.05, -3.4], 3)); geo[`f${side}`] = f;
  }
  const bang = builder(); bang.add(new THREE.CylinderGeometry(0.3, 0.12, 0.95, 6), '#fff', [0, 0.75, 0]); bang.add(new THREE.OctahedronGeometry(0.2), '#fff', [0, 0, 0]); const bangGeo = bang.done();
  const all = [-1, 1].map((side) => Array.from({ length: 6 }, () => {
    const g = new THREE.Group(), add = (k, m, o = 0) => { const q = new THREE.Mesh(geo[k + side], m); q.renderOrder = o; g.add(q); return q; };
    const d = { g, side, room: add('r', glow), a: add('p', mat), b: add('p', mat), light: add('f', spill, 1), bang: new THREE.Mesh(bangGeo, red) };
    d.bang.position.set(side * (WALL - 0.7), SIZE.h + 0.75, 0); g.add(d.bang); g.visible = false; root.add(g); return d;
  }));
  const pose = (d, t, b) => {
    const s = t - b.open, k = Math.min(1, Math.max(0, s / 0.13)), shut = Math.min(1, Math.max(0, (t - b.end - 0.6) / 0.4)), open = (1 - (1 - k) ** 3) * (1 - shut);
    const shake = s < 0 ? Math.sin(t * 70) * 0.05 : 0, w = SIZE.w / 4;
    d.a.position.set(-d.side * 0.24, 0, -w - open * SIZE.w * 0.46 + shake); d.b.position.set(-d.side * 0.3, 0, w + open * SIZE.w * 0.46 - shake);
    d.light.visible = open > 0.05; d.bang.visible = s < 0.5; d.bang.scale.setScalar(s < 0 ? 0.85 + 0.15 * Math.sin(t * 24) : 1.25);
  };
  return {
    hide() { root.visible = false; },
    sync(run, time) {
      glow.color.set(run.night ? '#8a1f2c' : '#ffffff'); spill.color.set(run.night ? '#ff3b3b' : '#ffdf8a'); mat.userData.glow.value = run.night ? 0.1 : 0.42;
      root.visible = !run.inside; if (run.inside) return;
      const n = [0, 0], { t } = run;
      for (const set of run.sets) for (const b of set.beats) {
        if (!b.door || t < b.mark || t > b.end + 1.1) continue;
        for (const side of b.side ? [b.side] : [-1, 1]) {
          const i = side < 0 ? 0 : 1, d = all[i][n[i]]; if (!d) continue; n[i]++;
          d.g.visible = true; d.g.position.z = run.dist() - b.D; pose(d, t, b);
        }
      }
      all.forEach((list, i) => list.forEach((d, k) => { if (k >= n[i]) d.g.visible = false; }));
    },
    warm(draw) {
      root.visible = true; const m = all.flat(); for (const d of m) { d.g.visible = d.light.visible = d.bang.visible = true; d.g.traverse((o) => { o.frustumCulled = false; }); }
      draw(); for (const d of m) { d.g.visible = false; d.g.traverse((o) => { o.frustumCulled = true; }); } root.visible = false;
    },
  };
}
