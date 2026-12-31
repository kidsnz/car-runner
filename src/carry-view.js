import * as THREE from 'three';
import { CARRY } from './carry-run.js';
import { createUnicorn } from './stages/unicorn.js';

// ユニコーンの空の旅の絵：4頭が左右の空から降りてきて、虹色の帯で車を吊り、次の雲で放して飛び去る。ルールは carry-run.js
const smooth = (k) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };
const TEAM = [ // [横, 高さ, 前後] は車から見た位置。前の2頭は低く狭く、後ろの2頭は外へ広く
  { mane: ['#ff6fae', '#ff9a8a', '#ffd76a', '#b48cff'], body: '#ffffff', at: [-2.0, 2.5, -5.6], corner: [-0.7, 1.35, -0.6], band: '#ff6f91' },
  { mane: ['#ffb84d', '#ff8fb8', '#ffe27a'], body: '#fff3dc', at: [2.0, 2.7, -5.2], corner: [0.7, 1.35, -0.6], band: '#ffb13d' },
  { mane: ['#2fc9b0', '#7fe8b8', '#5fb4ff'], body: '#e6fff6', at: [-4.3, 2.3, -1.9], corner: [-0.7, 1.35, 0.6], band: '#2fc9b0' },
  { mane: ['#4f8dff', '#7fd0ff', '#a58cff'], body: '#e9f0ff', at: [4.3, 2.5, -1.5], corner: [0.7, 1.35, 0.6], band: '#5a8cff' },
];
const SCALE = 1.9;

export function createCarryView(scene) {
  const team = TEAM.map((u) => {
    const model = createUnicorn({ mane: u.mane, body: u.body, scale: SCALE });
    model.group.rotation.order = 'YXZ'; model.group.visible = false; scene.add(model.group);
    const bands = [0, 1].map(() => { // 胴の両わきから車の屋根の角へ
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1, 0.085).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: u.band }));
      m.visible = false; scene.add(m); return m;
    });
    return { ...u, model, bands, p: new THREE.Vector3(), was: new THREE.Vector3(), yaw: 0, tilt: 0 };
  });
  // 途切れた道の両はしを、もこもこの雲で丸める
  const N = 30, lump = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: '#f4f0ff' }), N * 2), m4 = new THREE.Matrix4();
  let a = 5; const rnd = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  const seeds = Array.from({ length: N }, (_, i) => { const r = 1.3 + rnd() * 1.4; return [(i / (N - 1) - 0.5) * 17, -r * 0.8 - 0.12 - (i % 3) * 1.1, rnd() * 2.6, r]; });
  lump.frustumCulled = false; lump.visible = false; scene.add(lump);

  const up = new THREE.Vector3(0, 1, 0), from = new THREE.Vector3(), to = new THREE.Vector3(), dir = new THREE.Vector3();
  let last = null, slowX = 0;
  const hide = () => { lump.visible = false; for (const u of team) { u.model.group.visible = false; for (const b of u.bands) b.visible = false; } };
  return {
    hide,
    warm(draw) { lump.visible = true; for (const u of team) { u.model.group.visible = true; for (const b of u.bands) b.visible = true; } draw(); hide(); },
    /** 道の途切れ・色あい・手伝いの出入りを、景色へ伝える */
    scenery(run) {
      const L = run.lifts.find((q) => run.t > q.t0 - CARRY.come - 1 && run.t < q.t1 + 3);
      return { gaps: run.lifts, mood: run.mood, herd: L ? smooth((run.t - L.t0 + CARRY.come + 1) / 1.5) * smooth((L.t1 + 3 - run.t) / 1.5) : 0 };
    },
    sync(run, time, car) {
      const t = run.t, me = run.roadDist;
      hide();
      // 雲の端
      const near = run.lifts.find((q) => q.d1 > me - 30 && q.d0 < me + 340);
      if (near) {
        lump.visible = true;
        const sink = run.inside ? this.sink : { x: 0, y: 0 };
        seeds.forEach(([x, y, z, r], i) => {
          lump.setMatrixAt(i, m4.makeScale(r, r * 0.8, r).setPosition(x + sink.x, y + sink.y, -(near.d0 + z - 1.2 - me)));
          lump.setMatrixAt(N + i, m4.makeScale(r, r * 0.8, r).setPosition(x + sink.x, y + sink.y, -(near.d1 - z + 1.2 - me)));
        });
        lump.instanceMatrix.needsUpdate = true;
      }
      const L = run.lifts.find((q) => t > q.t0 - CARRY.come && t < q.t1 + 2.4);
      if (!L || run.inside) { last = null; return; }
      const fresh = last !== L; last = L;
      slowX = fresh ? run.x : slowX + (run.x - slowX) * 0.2;
      const free = L.ride ? smooth((t - L.ride.on + 0.15) / 1.1) : 0; // 虹に降ろしたら、両わきを一緒に走る
      const come = (t - L.t0 + CARRY.come) / CARRY.come, away = Math.max(0, t - L.t1);
      const slim = innerWidth < innerHeight; // 縦長の画面では、外の2頭を前の上へ寄せる
      team.forEach((u, i) => {
        const [bx, by, bz] = slim && i > 1 ? [u.at[0] * 0.62, u.at[1] + 2.2, u.at[2] - 3.4] : slim ? [u.at[0] * 0.72, u.at[1] - 0.2, u.at[2]] : u.at;
        const lerp = (a, b) => a + (b - a) * free, side = Math.sign(u.at[0]);
        const ax = lerp(bx, side * (slim ? 6.6 : 7.4) + (i > 1 ? side * 1.6 : 0)), ay = lerp(by, i > 1 ? 1.6 : 3.4), az = lerp(bz, (i > 1 ? -12 : -21) - (slim ? 7 : 0));
        const k = smooth(Math.min(1, come * 1.12 - (i % 2) * 0.06 - (i > 1 ? 0.05 : 0))), far = 1 - k;
        const flap = 0.14 * Math.sin(time * 3.1 + i * 1.7);
        u.was.copy(u.p);
        u.p.set(
          (run.carry ? car.x * 0.65 + slowX * 0.35 : slowX) + ax + side * (far * 26 + away * away * 6),
          car.y + ay + flap + far * 13 - Math.sin(Math.min(1, k) * Math.PI) * 1.2 + away * 2 + away * away * 4,
          az - far * 30 - away * 9 - away * away * 9,
        );
        const vx = fresh ? 0 : (u.p.x - u.was.x), vy = fresh ? 0 : (u.p.y - u.was.y);
        u.yaw += (THREE.MathUtils.clamp(-vx * 2.2, -0.9, 0.9) - u.yaw) * 0.15; u.tilt += (THREE.MathUtils.clamp(vy * 2.4, -0.4, 0.5) - u.tilt) * 0.12;
        const g = u.model.group; g.visible = true; g.position.copy(u.p); g.rotation.set(u.tilt, u.yaw, u.yaw * 0.35);
        u.model.update(time * 1.25 + i * 0.31);
        // 帯：持ち上げる少し前に伸び、降ろすと縮む
        const hold = smooth((t - L.t0 + 0.4) / 0.35) * (1 - smooth(away / 0.25)) * (1 - smooth(free / 0.2));
        u.bands.forEach((b, j) => {
          b.visible = hold > 0.02; if (!b.visible) return;
          from.set(u.p.x + (j ? 0.3 : -0.3), u.p.y + SCALE * 0.5, u.p.z - 0.1);
          to.set(car.x + u.corner[0], car.y + u.corner[1], u.corner[2]);
          dir.subVectors(to, from); const len = dir.length() * hold;
          b.position.copy(from); b.quaternion.setFromUnitVectors(up, dir.normalize()); b.scale.set(1, len, 1);
        });
      });
    },
    sink: { x: 0, y: 0 },
  };
}
