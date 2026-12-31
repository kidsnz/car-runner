import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG } from './config.js';

// チャーハン封鎖の絵：ロボットアームの巨大な中華鍋・飛んでくる具・道をふさぐ山・湯気。ルールは rice-run.js
const rnd = (() => { let a = 77; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })();
const r = (a, b) => a + (b - a) * rnd();
const FLY = 0.75, SPREAD = 0.38;                 // 1粒が飛ぶ時間・粒ごとのずれ（秒）。最後の粒が、ルールの「落ちた」時刻に着く
const WOK = { y: 9.2, back: 10 };                // 鍋の高さ・山からどれだけ奥か
const DOME = { x: 2.35, y: 1.8, z: 2.3 };        // 1車線ぶんの山の半径
const smooth = (k) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };

export function createRiceView(scene) {
  const root = new THREE.Group(), wokRoot = new THREE.Group();
  root.visible = wokRoot.visible = false; scene.add(root, wokRoot);
  const mat = (color, glow = 0.28, o = {}) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.7, ...o });

  // --- 具：[形, 色の候補, 1車線あたりの数, 大きさ, 山の外へ出す量] ---
  const oct = (d) => new THREE.OctahedronGeometry(1, d);
  const shrimp = mergeGeometries([new THREE.TorusGeometry(0.36, 0.15, 6, 10, Math.PI * 1.35), new THREE.ConeGeometry(0.2, 0.34, 5).toNonIndexed().translate(0.36, -0.14, 0)].map((g) => { const n = g.index ? g.toNonIndexed() : g; return n; }));
  const kinds = [
    [oct(1).scale(0.13, 0.13, 0.3), ['#fff3cf', '#fbe3a4', '#f6d27e', '#ffeec0', '#efc264'], 250, 1, 0.05],
    [new THREE.IcosahedronGeometry(0.36, 0).scale(1.2, 0.5, 0.9), ['#ffd23c', '#ffc21f', '#ffe06a'], 26, 1, 0.08],  // 卵
    [oct(1).scale(0.17, 0.17, 0.17), ['#5fbf3a', '#7ad04e'], 20, 1, 0.1],                                          // グリーンピース
    [new THREE.BoxGeometry(0.36, 0.3, 0.36), ['#b4402c', '#c95a3c', '#8f2f22'], 16, 1, 0.08],                        // チャーシュー
    [new THREE.TorusGeometry(0.17, 0.06, 5, 10), ['#4fae48', '#a6dc7c'], 16, 1, 0.08],                                // ねぎ
    [shrimp, ['#ff9068', '#ffa888'], 4, 1.25, 0.22],                                                                // えび
  ];
  const bits = [];
  const q = new THREE.Quaternion(), q2 = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3(), m4 = new THREE.Matrix4(), axis = new THREE.Vector3();
  const addBit = (mesh, i, lane, size, out) => {
    const a = r(0, Math.PI * 2), up = Math.sqrt(rnd()) * 0.98 + 0.02, side = Math.sqrt(1 - up * up);
    const n = [Math.cos(a) * side, up, Math.sin(a) * side];
    const b = r(0, Math.PI * 2), d = Math.sqrt(rnd()) * 2.3;
    const loose = rnd() < 0.13; // こぼれて、まわりの道に散らばる分
    bits.push({
      mesh, i, lane, size: size * r(0.85, 1.2),
      at: loose ? [n[0] * r(2.4, 3) / side, 0.12, n[2] * r(2.6, 5) / side] : [n[0] * DOME.x + n[0] * out, n[1] * DOME.y + out * n[1], n[2] * DOME.z + n[2] * out],
      wok: [Math.cos(b) * d, 0.35 + (1 - d / 2.4) * 0.9 + r(0, 0.15), Math.sin(b) * d],
      rot: new THREE.Quaternion().setFromEuler(e.set(r(0, 6.3), r(0, 6.3), r(0, 6.3))),
      spin: new THREE.Vector3(r(-1, 1), r(-1, 1), r(-1, 1)).normalize(), turns: r(6, 16),
      wait: rnd() * SPREAD, high: r(3, 8),
      push: [n[0] * r(4, 11) + r(-2, 2), r(5, 13), -r(4, 22)],
    });
  };
  const meshes = kinds.map(([geo, colors, n, size, out]) => {
    const mesh = new THREE.InstancedMesh(geo, mat('#ffffff', 0, { emissive: '#4a3a20', emissiveIntensity: 0.55, flatShading: true }), n * 3);
    mesh.frustumCulled = false; mesh.castShadow = false;
    for (let i = 0; i < n * 3; i++) {
      mesh.setColorAt(i, new THREE.Color(colors[Math.floor(rnd() * colors.length)]));
      addBit(mesh, i, Math.floor(i / n), size, out);
    }
    root.add(mesh);
    return mesh;
  });
  // 山の下地
  const lump = new THREE.IcosahedronGeometry(1, 3), p = lump.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)], k = 0.95 + 0.05 * Math.sin(x * 7 + z * 5) * Math.cos(y * 6 + x * 3);
    p.setXYZ(i, x * k, Math.max(-0.05, y * k), z * k);
  }
  lump.computeVertexNormals();
  const base = [0, 1, 2].map((lane) => { const m = new THREE.Mesh(lump, mat('#e9b856', 0.25, { flatShading: true })); m.castShadow = true; m.position.x = (lane - 1) * CFG.laneW; root.add(m); return m; });
  const spots = [0, 1, 2].map((lane) => { // 落ちてくる所の影
    const m = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#07100f', transparent: true, opacity: 0.6, depthWrite: false }));
    m.position.set((lane - 1) * CFG.laneW, 0.05, 0); m.renderOrder = 1; root.add(m); return m;
  });
  // 突き刺さる蓮華（れんげ）となると
  const china = mat('#f4f7f2', 0.35), blue = mat('#2f63c8', 0.5), pink = mat('#ff6f9d', 0.5);
  const spoon = new THREE.Group();
  spoon.add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 2.7, 0.2).translate(0, 1.5, 0), china), new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.24, 0.23).translate(0, 2.6, 0), blue), new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 8).scale(1, 1.1, 0.5), china));
  root.add(spoon);
  const swirl = mergeGeometries(Array.from({ length: 15 }, (_, i) => { const a = i * 0.62, d = 0.07 + i * 0.028; return new THREE.BoxGeometry(0.24, 0.11, 0.04).rotateZ(a + Math.PI / 2).translate(Math.cos(a) * d, Math.sin(a) * d, 0.12); }));
  const narutos = [0, 1, 2].map(() => { const g = new THREE.Group(); g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.62, 0.2, 14).rotateX(Math.PI / 2), china), new THREE.Mesh(swirl, pink)); root.add(g); return g; });
  // 湯気
  const steam = new THREE.MeshBasicMaterial({ color: '#e6efe2', transparent: true, opacity: 0.16, depthWrite: false });
  const puffs = Array.from({ length: 12 }, (_, i) => { const m = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), steam); root.add(m); return { m, x: ((i % 3) - 1) * CFG.laneW + r(-1.2, 1.2), k: i / 12, lane: i % 3 }; });

  // --- 中華鍋とロボットアーム ---
  const iron = new THREE.MeshStandardMaterial({ color: '#59646a', emissive: '#2a1a0e', emissiveIntensity: 0.9, roughness: 0.45, metalness: 0.3, side: THREE.DoubleSide });
  const shell = mat('#c8d2cb', 0.15), joint = mat('#22302f', 0.1), amber = new THREE.MeshBasicMaterial({ color: '#ffab2e' });
  const wok = new THREE.Group();
  const bowl = new THREE.LatheGeometry(Array.from({ length: 11 }, (_, i) => { const a = (i / 10) * 1.25; return new THREE.Vector2(Math.sin(a) * 3.1 / Math.sin(1.25), (1 - Math.cos(a)) * 2.3 - 1.4); }), 28);
  wok.add(new THREE.Mesh(bowl, iron), new THREE.Mesh(new THREE.TorusGeometry(3.12, 0.12, 6, 28).rotateX(Math.PI / 2).translate(0, 0.17, 0), amber));
  wokRoot.add(wok);
  const beam = (w, d, material) => new THREE.Mesh(new THREE.BoxGeometry(w, 1, d).translate(0, 0.5, 0), material); // 長さ1の棒。link で両端を合わせる
  const upper = beam(0.9, 0.9, shell), fore = beam(0.7, 0.7, shell), stripe = beam(0.96, 0.96, amber);
  const knobs = [0.95, 0.8, 0.6].map((n) => new THREE.Mesh(new THREE.IcosahedronGeometry(n, 1), joint));
  wokRoot.add(upper, fore, stripe, ...knobs);
  const UP = new THREE.Vector3(0, 1, 0), A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), dir = new THREE.Vector3();
  const link = (m, a, b, from = 0, to = 1) => { dir.subVectors(b, a); const len = dir.length(); m.position.copy(a).addScaledVector(dir, from); m.scale.set(1, len * (to - from), 1); m.quaternion.setFromUnitVectors(UP, dir.normalize()); };
  const fire = ['#ff5a1e', '#ff9a2a', '#ffd76a'].map((color) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false }));
  const flames = Array.from({ length: 11 }, (_, i) => { const m = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2, 6).translate(0, 1, 0), fire[i % 3]); const a = i * 2.4; m.position.set(Math.cos(a) * 1.9 * Math.sqrt(i / 11), -3.1, Math.sin(a) * 1.9 * Math.sqrt(i / 11)); wokRoot.add(m); return m; });

  const burner = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 1.7, 0.5, 16), joint), ring = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.09, 6, 24).rotateX(Math.PI / 2), amber), pole = beam(0.5, 0.5, shell);
  burner.position.y = -3.3; ring.position.y = -3.08; wokRoot.add(burner, ring, pole); // こんろも腕で支える

  let shown = null, still = false;
  const hide = () => { root.visible = wokRoot.visible = false; shown = null; };
  return {
    hide,
    warm(draw) { root.visible = wokRoot.visible = true; draw(); hide(); }, // 初めて出た瞬間に止まらないよう、選んだときに1回描いておく
    sync(run, time) {
      const w = run?.walls?.find((o) => run.dist(o.ta) - run.dist() > -25), d = w ? run.dist(w.ta) - run.dist() : 999;
      if (d > CFG.view) { hide(); return; }
      if (shown !== w) { // 新しい山：ふさぐ車線だけ出す
        shown = w; still = false;
        w.blocks = [0, 1, 2].map((l) => w.full || l !== w.way);
        const far = w.way === 2 ? 0 : 2; // 蓮華は、通り道から遠い端に刺す
        spoon.userData.to = [(far - 1) * (CFG.laneW + 0.5), 1.35, -0.3]; spoon.userData.tilt = far ? -0.42 : 0.42;
      }
      root.visible = true; wokRoot.visible = d > -8;
      root.position.z = -d;
      const t = run.t, s = t - w.toss, gone = w.burst ? t - w.burst : -1, side = w.way === 0 ? 1 : -1;
      const landed = smooth((t - w.land + 0.5) / 0.5);
      // 鍋：沈んでから、手前へ跳ね上げる
      const dip = smooth((s + 0.45) / 0.4) * (1 - smooth(s / 0.12)), flick = smooth(s / 0.16) * (1 - smooth((s - 0.35) / 0.6));
      wokRoot.position.set(0, WOK.y, -d - WOK.back);
      wok.position.set(0, -dip * 0.9 + flick * 1.3, 0); wok.rotation.set(-dip * 0.35 + flick * 0.95, 0, Math.sin(time * 7) * 0.03);
      A.set(side * 13, 5, -1); B.set(side * 8.2, 5.6 + flick * 1.2 - dip * 0.6, -1.5); C.set(side * 3.1, wok.position.y + 0.2, 0);
      link(upper, A, B); link(fore, B, C); link(stripe, A, B, 0.35, 0.5);
      link(pole, dir.set(side * 13, 3, -1).clone(), v.set(side * 2, -3.3, 0));
      knobs[0].position.copy(A); knobs[1].position.copy(B); knobs[2].position.copy(C);
      flames.forEach((m, i) => { m.scale.set(1, 0.65 + 0.45 * Math.sin(time * 17 + i * 1.9) + flick * 1.3, 1); m.rotation.z = 0.16 * Math.sin(time * 11 + i); });
      // 影・山
      base.forEach((m, l) => { m.visible = w.blocks[l] && landed > 0.02 && gone < 0; m.scale.set(DOME.x, DOME.y * Math.max(0.02, landed), DOME.z); });
      spots.forEach((m, l) => { const k = smooth(s / (w.land - w.toss)); m.visible = w.blocks[l] && s > 0 && gone < 0; m.scale.set(0.4 + 1.6 * k, 1, 0.4 + 2 * k); });
      puffs.forEach(({ m, x, k, lane }) => { const u = (k + time * 0.35) % 1; m.visible = w.blocks[lane] && landed > 0.9 && gone < 0; m.position.set(x + Math.sin(u * 5 + k * 9) * 0.4, 1.3 + u * 3.6, 0); m.scale.setScalar((0.5 + u * 1.1) * Math.sin(u * Math.PI)); });
      const big = (g, to, tilt, wait) => {
        const u = Math.min(1, Math.max(0, (s - wait) / (w.land - w.toss - wait))), fly = 1 - u;
        g.visible = u > 0 && gone < 1.2;
        g.position.set(to[0] * u, WOK.y * fly + to[1] * u + 14 * u * fly, -WOK.back * fly + to[2]); g.rotation.set(fly * 9, fly * 5, tilt + fly * 7);
        if (gone > 0) { g.position.x += Math.sign(to[0] || 1) * gone * 9; g.position.y += gone * 11 - gone * gone * 12; g.position.z -= gone * 16; g.rotation.x -= gone * 9; }
      };
      big(spoon, spoon.userData.to, spoon.userData.tilt, 0.15);
      narutos.forEach((g, l) => { if (w.blocks[l]) big(g, [(l - 1) * CFG.laneW + 0.35 * (l - 1.2), 1.35, 1.5], 0.4 * l, 0.1 * l); else g.visible = false; if (g.visible && gone < 0 && t > w.land) g.rotation.x = -0.35; });
      // 粒：鍋の中 → 弧を描いて → 山の上。落ち着いたら動かさない
      const settled = gone < 0 && t > w.land + 0.05;
      if (settled && still) return;
      still = settled;
      for (const b of bits) {
        const { mesh, i, lane, at, rot, spin, turns, wait, high, push } = b;
        if (!w.blocks[lane] || gone > 1.3) { m4.makeScale(0, 0, 0); mesh.setMatrixAt(i, m4); continue; }
        const x = (lane - 1) * CFG.laneW + at[0], fly = Math.min(FLY, w.land - w.toss - SPREAD - 0.08), u = Math.min(1, Math.max(0, (s - 0.08 - wait) / fly));
        if (u <= 0) {
          v.fromArray(b.wok).applyQuaternion(wok.quaternion).add(wok.position);
          v.y += WOK.y; v.z -= WOK.back; q2.copy(rot);
        } else {
          const k = 1 - u;
          v.set(b.wok[0] * k + x * u, (WOK.y + 1.4) * k + at[1] * u + high * 4 * u * k, (-WOK.back + 2) * k + at[2] * u);
          q2.copy(rot).multiply(q.setFromAxisAngle(spin, turns * k));
        }
        if (gone > 0) { v.x += push[0] * gone; v.y = Math.max(0.1, v.y + push[1] * gone - 14 * gone * gone); v.z += push[2] * gone; q2.multiply(q.setFromAxisAngle(spin, turns * gone)); }
        mesh.setMatrixAt(i, m4.compose(v, q2, s3.setScalar(b.size * (1 + 1.1 * Math.sin(u * Math.PI)))));
      }
      for (const m of meshes) m.instanceMatrix.needsUpdate = true;
    },
  };
}
