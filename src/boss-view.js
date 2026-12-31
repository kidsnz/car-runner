import * as THREE from 'three';
import { ARM, createLionRig } from './lion.js';

// ボスの絵：ライオンの動きと、車線に出る合図。動きは全部「攻撃の時刻」だけで決まる
const SIZE = 6, BASE_Z = -13, FLOP_Z = -6.4;
const ease = (t, a, b) => { const p = Math.min(1, Math.max(0, (t - a) / (b - a))); return p * p * (3 - 2 * p); };
const mix = (a, b, k) => a + (b - a) * k;

export function createBossView(scene) {
  const all = new THREE.Group();
  all.visible = false;
  scene.add(all);
  const { root, torso, head, tail, arms, lids, HIP } = createLionRig();
  root.scale.setScalar(SIZE);
  all.add(root);
  const disc = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
  const flat = (geometry, color, opacity) => {
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    mesh.renderOrder = 1;
    all.add(mesh);
    return mesh;
  };
  const ground = flat(disc, '#20242b', 0.28);
  // 合図：危ない車線は濃い影と縮む輪、台の車線は青緑の矢印
  const ringGeo = new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2);
  const danger = Array.from({ length: 3 }, () => ({ shade: flat(disc, '#23160f', 0), ring: flat(ringGeo, '#ff5a36', 0) }));
  const arrow = new THREE.Shape([[-1, 0], [0, 1.3], [1, 0], [0.45, 0], [0.45, -1.3], [-0.45, -1.3], [-0.45, 0]].map(([x, y]) => new THREE.Vector2(x, y)));
  const go = flat(new THREE.ShapeGeometry(arrow).rotateX(-Math.PI / 2), '#12cdbb', 0);

  const at = new THREE.Vector3(), rest = new THREE.Vector3(), up = new THREE.Vector3(), down = new THREE.Vector3(), dir = new THREE.Vector3();
  const DOWN = new THREE.Vector3(0, -1, 0);
  let catchX = 0;

  return {
    hide() { all.visible = false; },
    /** run が無ければ（色を選ぶ画面）、奥で座って待つ */
    sync(run, time, wonFor = 0) {
      all.visible = true;
      const t = run ? run.t : 0, laneX = (l) => (l - 1) * 3.4;
      let flop = 0, spin = 0, reach = 0, lean = 0, x = 0, turn = 0;
      for (const d of danger) d.shade.material.opacity = d.ring.material.opacity = 0;
      go.material.opacity = 0;
      const hands = [null, null];
      let mark = 0;
      const warnLane = (lane, a, wide = 1) => {
        if (t < a.see || t > a.clear || mark > 2) return;
        const d = danger[mark++], k = ease(t, a.see, a.at), fade = 1 - ease(t, a.clear - 0.15, a.clear);
        d.shade.position.set(laneX(lane), 0.05, -0.6); d.shade.scale.set(1.55 * wide, 1, 3.2);
        d.shade.material.opacity = (0.25 + 0.4 * k) * fade;
        const r = mix(1.5, 1, k);
        d.ring.position.set(laneX(lane), 0.07, -0.6); d.ring.scale.set(1.6 * wide * r, 1, 3.3 * r);
        d.ring.material.opacity = Math.min(1, (t - a.see) * 6) * fade;
      };
      for (const a of run ? run.attacks : []) {
        if (a.kind === 'paw') {
          for (const h of a.hands) { hands[h.side < 0 ? 0 : 1] = { ...a, lane: h.lane }; warnLane(h.lane, a); }
          const strike = ease(t, a.at - 0.16, a.at) * (1 - ease(t, a.clear, a.clear + 0.4));
          lean += 0.3 * strike - 0.12 * ease(t, a.see, a.at - 0.2) * (1 - strike) * (t < a.clear ? 1 : 0);
          x += a.hands.reduce((s, h) => s + laneX(h.lane), 0) / a.hands.length * 0.3 * ease(t, a.see, a.at) * (1 - ease(t, a.clear, a.clear + 0.6));
        } else if (a.kind === 'flop') {
          const k = ease(t, a.at - 0.45, a.at) * (1 - ease(t, a.clear, a.clear + 0.6));
          flop = Math.max(flop, k); x += laneX(a.lane + 0.5) * ease(t, a.see, a.at) * (1 - ease(t, a.clear, a.clear + 0.8));
          warnLane(a.lane, a); warnLane(a.lane + 1, a);
        } else if (a.kind === 'sweep') {
          spin = a.dir * Math.PI * 2 * ease(t, a.at - 0.6, a.at + 0.6);
          reach = ease(t, a.at - 0.5, a.at - 0.1) * (1 - ease(t, a.at + 0.15, a.at + 0.5));
          for (const l of [0, 1, 2]) if (l !== a.pad) warnLane(l, a);
        }
        if (a.pad !== undefined && t > a.see && t < a.at - 0.4) {
          go.position.set(laneX(a.pad), 0.09, -1.2 - ((time * 5) % 2)); go.scale.set(1.1, 1, 1.3);
          go.material.opacity = Math.min(1, (t - a.see) * 5);
        }
      }
      catchX += ((run?.air && flop > 0.5 ? (run.x - x) * 0.75 : 0) - catchX) * 0.12; // 飛んだ車を頭で受け止めにいく
      x += catchX;
      const won = run?.won ? ease(wonFor, 0, 1.4) : 0;
      if (won) { flop = Math.max(flop, won); mark = 0; for (const d of danger) d.shade.material.opacity = d.ring.material.opacity = 0; go.material.opacity = 0; }

      if (won) { x = mix(x, 1.1, won); spin *= 1 - won; reach *= 1 - won; lean *= 1 - won; } // 途中だった攻撃はやめる
      const run01 = run && !run.won ? 1 - flop : 0, stride = time * 7;
      const hop = run01 * Math.abs(Math.sin(stride)) * 0.9 * (reach ? 0.3 : 1), breath = Math.sin(time * 1.8) * 0.012;
      root.position.set(x, hop, reach * 2.5 + (won ? mix(FLOP_Z, -11, won) : mix(run ? BASE_Z : -46, FLOP_Z, flop)));
      root.rotation.y = spin + (run ? 0 : Math.sin(time * 0.5) * 0.12);
      torso.position.copy(HIP); torso.position.y -= 0.11 * flop;
      torso.rotation.set(1.5 * flop + lean + run01 * 0.06 * Math.sin(stride * 2), 0, 0);
      torso.scale.set(1 + breath * (1 + won * 3), 1, 1 + breath * (1 + won * 3));
      const pet = run ? Math.max(0, 1 - (t - run.patAt) / 0.9) : 0; // なでられた：つぶれて、うっとり
      head.rotation.set(-1.45 * flop - lean * 0.8, (run ? (run.x - x) * 0.05 * (1 - flop) : 0), won * 0.25 + (run ? run.sleep * 0.12 * Math.sin(time * 2) : Math.sin(time * 0.9) * 0.05));
      head.scale.set(1 + pet * 0.12, 1 - pet * 0.2 * Math.abs(Math.cos(pet * 9)), 1 + pet * 0.12);
      const sleepy = run ? Math.max(0, (run.sleep - 0.4) / 0.6) * 0.55 : 0, blink = (time % 3.7) < 0.13 ? 1 : 0;
      const shut = Math.max(sleepy, blink, pet > 0.05 ? 1 : 0, won);
      for (const lid of lids) lid.rotation.x = mix(-1.15, 1.35, shut);
      tail.rotation.set(0, Math.sin(time * 4) * 0.5 * (1 - reach), 0);
      tail.scale.set(1 + reach * 2.4, 1 + reach * 1.4, 1 + reach * 3.6);

      root.updateMatrixWorld(true);
      arms.forEach(({ side, arm, paw }, i) => {
        // ふだんは走る足、伏せたら体の下へ
        const step = Math.sin(stride + (i ? Math.PI : 0)) * run01;
        rest.set(x + side * mix(1.75, 1.5, flop), 0.9 + hop * 0.4 + Math.max(0, step) * 1.1, root.position.z + mix(2.7, 2.2, flop) + step * 1.3);
        at.copy(rest);
        const a = hands[i];
        let hit = 0;
        if (a && !spin) {
          const { lane } = a;
          hit = ease(t, a.at - 0.16, a.at) * (1 - ease(t, a.clear, a.clear + 0.4));
          up.set(x + side * 4 + laneX(lane) * 0.2, 9.2, -9); down.set(laneX(lane), 0.85, -0.7);
          at.lerp(up, ease(t, a.see + 0.1, a.see + 0.65)).lerp(down, ease(t, a.at - 0.16, a.at)).lerp(rest, ease(t, a.clear, a.clear + 0.4));
        }
        at.lerp(rest, won); hit *= 1 - won;
        if (spin) { at.set(side * 0.3, 0.15, 0.45).multiplyScalar(1); root.localToWorld(at); }
        torso.worldToLocal(at);
        paw.position.copy(at);
        paw.scale.set(1 + hit * 0.45, 1 - hit * 0.2, 1 + hit * 0.35);
        dir.copy(at).sub(arm.position);
        arm.scale.set(1, dir.length() / ARM, 1);
        arm.quaternion.setFromUnitVectors(DOWN, dir.normalize());
      });
      ground.position.set(x, 0.03, root.position.z + flop * 3); ground.scale.set(3.2, 1, 3.4 + flop * 2.5);
    },
  };
}
