import * as THREE from 'three';
import { CFG } from './config.js';

// 道の障害物を、ステージ専用の形で描く（スマホの中・火山の中）。traffic.js の代わり。
//   sets … [{ slow, truck, oncoming, barrier, monster }, …]  どれも () => ({ group, update(t, { gap, slide }) })
export function createProps(scene, sets) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const free = new Map(), active = new Map();
  let current = null, frame = 0;
  const take = (key) => {
    const list = free.get(key) || free.set(key, []).get(key);
    if (list.length) return list.pop();
    const [set, type] = key.split(':'), made = sets[set][type]();
    root.add(made.group); return { key, ...made, seen: 0 };
  };
  const release = (e) => { e.group.visible = false; e.group.rotation.set(0, 0, 0); active.delete(e.id); free.get(e.key).push(e); };
  const clear = () => { for (const e of [...active.values()]) release(e); };
  return {
    hide() { root.visible = false; clear(); },
    /** setOf(o) … その物に使う組の番号。描かないなら -1 */
    sync(run, time, setOf = () => 0) {
      root.visible = true; frame++;
      if (run !== current) { clear(); current = run; }
      if (!run) return;
      const { t } = run;
      for (const o of run.obstacles) {
        if (o.shadow) continue;
        const s = o.smash ? t - o.smash.t : 0, d = run.gapTo(o);
        if (s > 1.1 || d < -25 || d > CFG.view) continue;
        const set = setOf(o); if (set < 0 || !sets[set][o.type]) continue;
        let e = active.get(o.id);
        if (!e) { e = take(`${set}:${o.type}`); e.id = o.id; e.group.visible = true; active.set(o.id, e); }
        e.seen = frame;
        const g = e.group, enemy = o.type === 'monster', sliding = enemy && o.slide && t > o.slide.at - 0.25 && t < o.slide.end, side = o.slide ? Math.sign(o.lane - o.slide.from) : 0;
        g.position.set(enemy ? run.monsterX(o) : run.laneX(o.lane), 0, -d);
        g.rotation.set(0, sliding ? -side * 0.14 : 0, sliding ? side * 0.07 : 0);
        e.update(time + (o.id % 7) * 0.37, { gap: Math.max(0, d), slide: sliding ? side : 0 });
        if (o.smash) { g.position.x += o.smash.side * s * 11; g.position.y = 11 * s - 10 * s * s; g.position.z = Math.min(g.position.z, -4) - s * 22; g.rotation.set(-s * 7, s * 5 * o.smash.side, s * 4); }
      }
      for (const e of [...active.values()]) if (e.seen !== frame) release(e);
    },
    /** 全種類を2つずつ見せて draw() を呼び、初めて出る瞬間に止まらないようにする */
    warm(draw) {
      root.visible = true;
      const made = sets.flatMap((p, i) => Object.keys(p).flatMap((type) => [take(`${i}:${type}`), take(`${i}:${type}`)])), culled = [];
      for (const e of made) { e.group.visible = true; e.group.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } }); }
      draw();
      for (const o of culled) o.frustumCulled = true;
      for (const e of made) { e.group.visible = false; free.get(e.key).push(e); }
      root.visible = false;
    },
  };
}
