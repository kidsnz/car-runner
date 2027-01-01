import * as THREE from 'three';
import { CFG } from '../config.js';
import { MOON, THINGS } from '../moon-run.js';
import { lively } from './lively.js';
import { solid } from './solid.js';

// 月に出る物の置き場：障害物（lively・solid）と、3×3マスの照準。
//   部品の約束：{ 種類: () => ({ group, update(t, { gap }), setHoles?(穴のマス) }) }  原点は、ふさぐマス全体の底のまん中（正面は +Z）
const MAKE = { ...lively, ...solid };
const { rowH } = MOON, laneW = CFG.laneW;

export function createMoonView(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const free = new Map(), active = new Map();
  let current = null, frame = 0;
  const take = (type) => { const list = free.get(type) || free.set(type, []).get(type); if (list.length) return list.pop(); const made = MAKE[type](); root.add(made.group); return { type, ...made }; };
  const release = (e) => { e.group.visible = false; e.group.rotation.set(0, 0, 0); e.group.scale.setScalar(1); active.delete(e.id); free.get(e.type).push(e); };
  const clear = () => { for (const e of [...active.values()]) release(e); };

  // 照準：次の並びの手前に出る、細い 3×3 の枠。いま居るマスだけ、通れるなら青緑、ふさがっていれば赤
  const aim = new THREE.Group(); root.add(aim);
  const line = new THREE.MeshBasicMaterial({ color: '#dff6ff', transparent: true, opacity: 0.3, depthWrite: false, fog: false });
  const bar = (x, y, w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), line); m.position.set(x, y, 0); aim.add(m); };
  for (let i = 0; i < 4; i++) { bar(0, i * rowH + (i ? 0 : 0.03), laneW * 3, 0.07); bar((i - 1.5) * laneW, rowH * 1.5, 0.07, rowH * 3); }
  const cellMat = new THREE.MeshBasicMaterial({ color: '#35f0d0', transparent: true, opacity: 0.2, depthWrite: false, fog: false });
  const edgeMat = new THREE.MeshBasicMaterial({ color: '#35f0d0', transparent: true, opacity: 0.95, depthWrite: false, fog: false });
  const cell = new THREE.Group(), pane = new THREE.Mesh(new THREE.PlaneGeometry(laneW * 0.94, rowH * 0.92), cellMat); cell.add(pane); aim.add(cell);
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) for (const [w, h] of [[1.0, 0.17], [0.17, 0.85]]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), edgeMat); m.position.set(sx * (laneW * 0.47 - w / 2), sy * (rowH * 0.46 - h / 2), 0.01); cell.add(m); }
  aim.traverse((o) => { o.renderOrder = 6; });
  // 足もとの印：浮いているとき、真下の地面に輪と点線
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.62, 0.8, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#35f0d0', transparent: true, opacity: 0.8, depthWrite: false }));
  const dots = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 0.2, 0.07), new THREE.MeshBasicMaterial({ color: '#bff9ee', transparent: true, opacity: 0.55, depthWrite: false }), 14);
  dots.frustumCulled = false; root.add(ring, dots);
  const m4 = new THREE.Matrix4(), OK = new THREE.Color('#35f0d0'), NG = new THREE.Color('#ff4d5e');
  let shade = 0;

  function marks(run, body) {
    let near = Infinity;
    for (const o of run.obstacles) if (!o.smash && o.tHit > run.t && o.tHit < near) near = o.tHit;
    const d = near - run.t, show = near < Infinity && d < 2.6, list = show ? run.obstacles.filter((o) => !o.smash && Math.abs(o.tHit - near) < 0.45 && o.tHit > run.t) : [];
    aim.visible = show;
    if (show) {
      aim.position.z = -Math.max(3, Math.min(...list.map((o) => run.gapTo(o) - o.len / 2)) - 0.6);
      const k = Math.min(1, (2.6 - d) * 3) * Math.min(1, d * 6 + 0.2), bad = list.some((o) => o.cells.includes(run.cell));
      shade += ((bad ? 1 : 0) - shade) * 0.35;
      cell.position.set(body.x, body.y + rowH / 2, 0.02);
      cellMat.color.lerpColors(OK, NG, shade); edgeMat.color.copy(cellMat.color);
      line.opacity = 0.5 * k; cellMat.opacity = (0.2 + 0.2 * shade) * k; edgeMat.opacity = 0.95 * k;
    }
    const up = body.y > 0.5; ring.visible = dots.visible = up;
    if (up) { ring.position.set(body.x, 0.05, 0); for (let i = 0; i < dots.count; i++) { const y = 0.3 + i * 0.45; dots.setMatrixAt(i, m4.makeScale(1, y < body.y - 0.1 ? 1 : 0.0001, 1).setPosition(body.x, y, 0)); } dots.instanceMatrix.needsUpdate = true; }
  }
  return {
    hide() { root.visible = false; clear(); },
    sync(run, time) {
      root.visible = true; frame++;
      if (run !== current) { clear(); current = run; }
      if (!run) { aim.visible = ring.visible = dots.visible = false; return; }
      for (const o of run.obstacles) {
        const s = o.smash ? run.t - o.smash.t : 0, d = run.gapTo(o);
        if (s > 1.1 || d > CFG.view || d < (o.holes ? -1.4 : -12)) continue;
        if (d < -o.len / 2 - 0.4 && Math.abs(run.laneX(o.lane + (o.w - 1) / 2) - run.x * 0.5) < o.w * 1.7 + 1 && (o.row + o.h) * rowH > run.y * 0.84 + 3.4) continue; // 抜けた物がカメラにかぶさる前に消す
        let e = active.get(o.id);
        if (!e) { e = take(o.type); e.id = o.id; e.group.visible = true; e.setHoles?.(o.holes); active.set(o.id, e); }
        e.seen = frame;
        const g = e.group, { w } = THINGS[o.type];
        g.position.set(run.laneX(o.lane + (w - 1) / 2), run.rowY(o.row), -d); g.rotation.set(0, 0, 0);
        e.update(time + (o.id % 7) * 0.37, { gap: Math.max(0, d) });
        if (o.smash) { g.position.x += o.smash.side * s * 9; g.position.y += 9 * s; g.position.z = Math.min(g.position.z, -4) - s * 26; g.rotation.set(-s * 5, s * 4 * o.smash.side, s * 3); g.scale.setScalar(Math.max(0.01, 1 - s * 0.7)); }
      }
      for (const e of [...active.values()]) if (e.seen !== frame) release(e);
      marks(run, { x: run.x, y: run.y });
    },
    warm(draw) { // 初めて出る瞬間に止まらないように、全部を先に1回描く
      root.visible = aim.visible = ring.visible = dots.visible = true;
      const made = Object.keys(MAKE).flatMap((type) => [take(type), take(type)]), culled = [];
      for (const e of made) { e.group.visible = true; e.setHoles?.([4]); e.group.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } }); }
      draw();
      for (const o of culled) o.frustumCulled = true;
      for (const e of made) { e.group.visible = false; free.get(e.type).push(e); }
      root.visible = false;
    },
  };
}
