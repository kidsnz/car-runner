import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { CFG } from '../src/config.js';
import { LOOP } from '../src/bend.js';
import { clearance, sight } from '../src/sight.js';
import { mountain } from '../src/stages/mountain.js';
import { river } from '../src/stages/river.js';
import { volcano } from '../src/stages/volcano.js';

const ROAD = CFG.laneW * 1.5 + 1.2, NEED = 126; // 105 m 見えれば避けられる ＋ 気づくまでの 0.35 秒ぶん
const half = (fov, aspect) => Math.atan(Math.tan(fov * Math.PI / 360) * aspect);

for (const stage of [mountain, volcano, river]) {
const what = stage === mountain ? '山' : stage === river ? '川' : '火山';
test(`${what}：坂の頂上でも、スマホの狭い画面でも、先が見える`, () => {
  const w = sight(stage.path, { wall: 1e9, half: half(66, 500 / 980) });
  console.log(`${what} いちばん見えにくい所：坂 ${w.crest} m・画面の端 ${w.edge} m`);
  assert.ok(Math.min(w.crest, w.edge) >= NEED);
  const wild = sight({ x: [[26, 0], [20, 2], [9, 0.5]], y: [12, 2] }, { wall: 1e9, half: half(66, 500 / 980) });
  assert.ok(Math.min(wild.crest, wild.edge) < NEED, '曲げすぎても通るなら、この検査は何も見ていない');
});

test(`${what}：景色が、カーブの先と道の上をふさがない`, () => {
  const need = clearance(stage.path), shapes = {
    box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), cylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 14).translate(0, 0.5, 0),
    cone: new THREE.ConeGeometry(0.5, 1, 14).translate(0, 0.5, 0), sphere: new THREE.SphereGeometry(0.5, 16, 12).translate(0, 0.5, 0),
  };
  let a = 7, tris = 0; const bad = {}, over = {};
  const rnd = () => ((a = (a * 16807) % 2147483647) / 2147483647);
  const m = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), e = new THREE.Euler();
  stage.build({
    THREE, LOOP, ROAD, CFG, rnd, clear: need, far() {}, shape(n, g) { shapes[n] = g; },
    put(kind, o) {
      const g = shapes[kind], pos = g.attributes.position;
      tris += (g.index ? g.index.count : pos.count) / 3;
      m.compose(new THREE.Vector3(o.x, o.y, -o.s), q.setFromEuler(e.set(...(o.rot || [0, 0, 0]))), new THREE.Vector3(o.w, o.h, o.d));
      let deep = 0, x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
      const pts = [];
      for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).applyMatrix4(m); pts.push(v.toArray()); if (v.y > 1.2 && v.y < 4.6) { x0 = Math.min(x0, v.x); x1 = Math.max(x1, v.x); z0 = Math.min(z0, v.z); z1 = Math.max(z1, v.z); } }
      const thin = x1 - x0 < 0.6 && z1 - z0 < 0.6; // 柱や標識の足は、先を隠さない
      for (const [x, y, z] of pts) {
        if (Math.abs(x) < ROAD && y > 0.05 && y < 7.4) over[kind] = (over[kind] || 0) + 1;
        if (!thin && y > 1.2 && y < 4.6) deep = Math.max(deep, need(((-z % LOOP) + LOOP) % LOOP, Math.sign(x) || 1) - Math.abs(x));
      }
      if (deep > 0.3) { const b = (bad[kind] ??= { n: 0, deep: 0, s: [] }); b.n++; b.deep = Math.max(b.deep, +deep.toFixed(1)); if (b.s.length < 6) b.s.push(Math.round(o.s)); }
    },
  });
  console.log(`${what} 三角形 ${Math.round(tris)}　先を隠す物 ${JSON.stringify(bad)}　道の上に出ている物 ${JSON.stringify(over)}`);
  assert.deepEqual(over, {}); assert.deepEqual(bad, {});
});
}
