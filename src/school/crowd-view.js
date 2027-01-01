import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { builder } from '../builder.js';
import { arc, ball, box, disc, HAIR, loft, SHADE, SKIN, stroke, tube } from './kid.js';

// 下校ラッシュ：こちらへ走ってくる、帰る子の大群。ルールは school-run.js（sets の kind が rush）。
// 1人ずつの形は軽くして3種類だけ。色・背の高さ・走る調子・手の上げ方を1人ずつ変え、まとめて描く。手足は頂点の計算で動かす。
const { sin, cos, abs, max, min, PI } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), smooth = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const hash = (a, b) => { let h = Math.imul(a, 374761393) ^ Math.imul(b + 91, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const HIP = 0.62, ARM = 1.1, MAX = 110, FAR = 42; // 足の付け根・肩の高さ・1種類あたりの人数の上限
const ROW = 1.9, SIDE = 0.74;
const SWATCH = (list) => list.map((c) => new THREE.Color(c));
const BAG = SWATCH(['#e0322c', '#2c2b36', '#2f6fdc', '#ff86b4', '#8a5230', '#35b8a6', '#8a5fd0', '#e0322c', '#2c2b36', '#f29a1e']);
const SHIRT = SWATCH(['#ffffff', '#ffd23c', '#6cc4f4', '#ff8f6b', '#8fd66a', '#ffffff', '#c7a4f2', '#ff6f8f']);
const CLOTH = SWATCH(['#2f477f', '#3f6fb8', '#7a4b9c', '#37424f', '#c43d4e', '#2f7f6a']);

/** ch … 塗る先：0 決まった色・1 ランドセル・2 服・3 ズボンや帽子　limb … 動く所：0 体・1/2 足・3/4 腕 */
function shape(kind) {
  const list = [], part = (ch, limb, draw) => {
    const b = builder(); draw(b); const g = b.done(), n = g.attributes.position.count;
    g.setAttribute('ch', new THREE.BufferAttribute(new Float32Array(n).fill(ch), 1)); g.setAttribute('limb', new THREE.BufferAttribute(new Float32Array(n).fill(limb), 1)); list.push(g);
  };
  const girl = kind === 1, cap = kind !== 1;
  // 体
  part(2, 0, (b) => loft(b, (i, k) => (k % 2 ? '#ffffff' : '#d9dbe4'), [[0.6, 0.5, 0.36], [1.02, 0.54, 0.38], [1.2, 0.34, 0.26]]));
  part(3, 0, (b) => loft(b, (i, k) => (k % 2 ? '#ffffff' : '#c9ccd8'), girl ? [[0.44, 0.78, 0.66], [0.66, 0.5, 0.36]] : [[0.5, 0.5, 0.38], [0.68, 0.53, 0.38]]));
  part(1, 0, (b) => { // 後ろのランドセル。肩の上と両わきに見える。ベルトは前
    loft(b, (i, k) => (k % 2 ? '#e8e8e8' : '#b4b4b4'), [[0.52, 0.74, 0.36, -0.38], [1.2, 0.78, 0.38, -0.38], [1.28, 0.7, 0.3, -0.38]], 0.16);
    for (const s of [-1, 1]) box(b, '#ffffff', 0.09, 0.5, 0.03, s * 0.18, 0.94, 0.2, [0.06, 0, 0]);
  });
  // 頭と、大きく笑った顔（前は +Z）
  part(0, 0, (b) => {
    loft(b, (i, k) => (i === 0 ? SHADE : k % 2 ? SKIN : '#e9af82'), [[1.18, 0.44, 0.4], [1.3, 0.76, 0.68], [1.58, 0.82, 0.74], [1.78, 0.7, 0.64]], 0.25);
    loft(b, (i, k) => (k % 2 ? HAIR : '#3a3743'), [[1.3, 0.8, 0.4, -0.2], [1.62, 0.88, 0.62, -0.1], [1.84, 0.66, 0.6, -0.04]], 0.24);
    if (girl) { // 前髪と、はねるおさげ
      box(b, HAIR, 0.7, 0.13, 0.1, 0, 1.7, 0.34, [-0.3, 0, 0]);
      for (const s of [-1, 1]) { ball(b, HAIR, s * 0.58, 1.5, -0.1, 0.17, 0.27, 0.17, [6, 4]); ball(b, '#ff5d7a', s * 0.47, 1.66, -0.1, 0.09, 0.09, 0.09, [5, 3]); }
    }
    for (const s of [-1, 1]) {
      if (kind === 2) stroke(b, '#1d1a22', arc(s * 0.18, 1.5, 0.095, 0.1, 0.15, PI - 0.15, 4), 0.05, 0.395); // にっこり
      else { disc(b, '#ffffff', s * 0.18, 1.53, 0.36, 0.125, 0.14, 0.02, 1, 7); disc(b, '#1d1a22', s * 0.17, 1.53, 0.385, 0.075, 0.095, 0.01, 1, 6); }
      disc(b, '#ff9d8c', s * 0.29, 1.38, 0.33, 0.075, 0.05, 0.02, 1, 6);
    }
    const m = arc(0, 1.42, 0.14, 0.15, PI, PI * 2, 5), c = new THREE.Color('#8c2a2f'); for (let i = 0; i < 5; i++) b.tri(c, [0, 1.42, 0.37], [...m[i], 0.37], [...m[i + 1], 0.37]);
    box(b, '#ffffff', 0.2, 0.035, 0.01, 0, 1.4, 0.375);
  });
  if (cap) part(kind === 2 ? 3 : 0, 0, (b) => { // 黄色い通学帽・色つきの帽子
    const A = kind === 2 ? '#ffffff' : '#ffd21f', B = kind === 2 ? '#c9ccd8' : '#eab308';
    b.add(new THREE.CylinderGeometry(0.34, 0.45, 0.24, 8), (f) => (f % 2 ? A : B), [0, 1.84, -0.02]); b.add(new THREE.CylinderGeometry(0.1, 0.34, 0.1, 8), A, [0, 2.0, -0.02]);
    b.add(new THREE.CylinderGeometry(0.56, 0.6, 0.05, 8), B, [0, 1.73, 0.03]);
  });
  // 手足。体のわきの荷物は、腕といっしょに振れる
  for (const s of [-1, 1]) {
    const leg = s < 0 ? 1 : 2, arm = s < 0 ? 3 : 4, x = s * 0.15, X = s * 0.33;
    part(0, leg, (b) => { tube(b, SKIN, 0.075, 0.09, 0.16, HIP, x); box(b, '#ffffff', 0.15, 0.12, 0.15, x, 0.16, 0); box(b, '#f4f4f8', 0.17, 0.1, 0.3, x, 0.05, 0.05); box(b, kind === 1 ? '#ff6f8f' : '#3f7fe0', 0.175, 0.05, 0.1, x, 0.06, 0.16); });
    part(2, arm, (b) => tube(b, '#ffffff', 0.11, 0.11, ARM - 0.22, ARM + 0.04, X, 0, 5));
    part(0, arm, (b) => { tube(b, SKIN, 0.06, 0.07, ARM - 0.46, ARM - 0.2, X, 0, 5); ball(b, SKIN, X, ARM - 0.5, 0, 0.1, 0.1, 0.1, [5, 4]); });
  }
  if (kind === 1) part(0, 4, (b) => { box(b, '#8fc3ea', 0.3, 0.3, 0.14, 0.36, ARM - 0.82, 0); box(b, '#ffffff', 0.03, 0.2, 0.03, 0.36, ARM - 0.6, 0); }); // 体操着の袋
  if (kind === 2) part(0, 3, (b) => { box(b, '#4a90d8', 0.07, 0.74, 0.07, -0.36, ARM - 0.76, 0.06); box(b, '#f4e7c8', 0.09, 0.08, 0.09, -0.36, ARM - 0.42, 0.06); }); // 笛の袋
  return mergeGeometries(list);
}
/** 遠くの子：箱だけの軽い形。色と動きは同じ */
function farShape(kind) {
  const list = [], part = (ch, limb, c, ...a) => { const b = builder(); box(b, c, ...a); const g = b.done(), n = g.attributes.position.count; g.setAttribute('ch', new THREE.BufferAttribute(new Float32Array(n).fill(ch), 1)); g.setAttribute('limb', new THREE.BufferAttribute(new Float32Array(n).fill(limb), 1)); list.push(g); };
  part(2, 0, '#ececf2', 0.54, 0.6, 0.36, 0, 0.92, 0); part(3, 0, '#e6e8ee', kind === 1 ? 0.7 : 0.52, 0.2, 0.4, 0, 0.56, 0); part(1, 0, '#cccccc', 0.76, 0.74, 0.34, 0, 0.9, -0.38);
  part(0, 0, SKIN, 0.78, 0.56, 0.66, 0, 1.48, 0.02); part(0, 0, HAIR, 0.86, 0.46, 0.5, 0, 1.58, -0.14); part(0, 0, '#3a2226', 0.5, 0.07, 0.02, 0, 1.54, 0.36); part(0, 0, '#8c2a2f', 0.24, 0.12, 0.02, 0, 1.35, 0.36);
  if (kind === 1) for (const s of [-1, 1]) part(0, 0, HAIR, 0.26, 0.44, 0.26, s * 0.56, 1.5, -0.1);
  else { const c = kind === 2 ? '#ffffff' : '#ffd21f'; part(kind === 2 ? 3 : 0, 0, c, 0.76, 0.3, 0.74, 0, 1.88, -0.02); part(kind === 2 ? 3 : 0, 0, c, 1.06, 0.05, 1.06, 0, 1.73, 0.03); }
  for (const s of [-1, 1]) { part(0, s < 0 ? 1 : 2, SKIN, 0.15, 0.56, 0.15, s * 0.15, 0.34, 0); part(0, s < 0 ? 1 : 2, '#f4f4f8', 0.17, 0.12, 0.3, s * 0.15, 0.06, 0.05); part(2, s < 0 ? 3 : 4, '#ffffff', 0.18, 0.5, 0.18, s * 0.34, ARM - 0.22, 0); }
  return mergeGeometries(list);
}
function kidMaterial(time, still) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: 0.6 });
  const put = (s, k, more) => { if (!s.includes(k)) throw new Error(`three の ${k} が無い`); return s.replace(k, `${k}\n${more}`); };
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time; s.uniforms.uStill = still;
    s.vertexShader = put(put(put(s.vertexShader, '#include <common>', `uniform float uTime, uStill; attribute float ch, limb; attribute vec3 cBag, cShirt, cCloth; attribute vec2 gait; // gait = 走る調子・手の上げ方
      vec3 about( vec3 p, float y, float a ) { float c = cos( a ), s = sin( a ); p.y -= y; return vec3( p.x, p.y * c - p.z * s + y, p.y * s + p.z * c ); }`),
    '#include <color_vertex>', 'vColor.rgb *= ch < 0.5 ? vec3( 1.0 ) : ch < 1.5 ? cBag : ch < 2.5 ? cShirt : cCloth;'),
    '#include <begin_vertex>', `float w = uTime * ( 13.0 + sin( gait.x * 7.0 ) * 1.6 ) + gait.x, sw = sin( w ), go = 1.0 - uStill;
      if ( limb > 2.5 ) { float side = limb < 3.5 ? 1.0 : -1.0; float up = gait.y > 1.5 ? 1.0 : gait.y > 0.5 && side > 0.0 ? 1.0 : uStill;
        transformed = about( transformed, ${ARM.toFixed(2)}, mix( side * sw * 0.95 * go, - 2.75 + 0.28 * sin( w + side ), up ) ); }
      else if ( limb > 0.5 ) transformed = about( transformed, ${HIP.toFixed(2)}, ( limb < 1.5 ? - 1.0 : 1.0 ) * sw * 0.95 * go );
      transformed.z += transformed.y * 0.13 * go; transformed.x += transformed.y * sin( w ) * 0.05 * go;
      transformed.y += abs( cos( w ) ) * ( 0.13 + 0.12 * uStill );`);
    s.fragmentShader = put(s.fragmentShader, '#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * 0.4;');
  };
  m.customProgramCacheKey = () => 'crowd';
  return m;
}
export function createCrowdView(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const time = { value: 0 }, still = { value: 0 }, mat = kidMaterial(time, still), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3();
  const kinds = [0, 1, 2, 3, 4, 5].map((k) => { // 0〜2 は近く、3〜5 は FAR m より遠く
    const geo = k < 3 ? shape(k) : farShape(k - 3), mesh = new THREE.InstancedMesh(geo, mat, MAX), at = {};
    for (const [name, size] of [['cBag', 3], ['cShirt', 3], ['cCloth', 3], ['gait', 2]]) { at[name] = new THREE.InstancedBufferAttribute(new Float32Array(MAX * size), size); at[name].setUsage(THREE.DynamicDrawUsage); geo.setAttribute(name, at[name]); }
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.count = 0; root.add(mesh); return { mesh, at };
  });
  const blob = new THREE.InstancedMesh(new THREE.CircleGeometry(0.5, 10).rotateX(-PI / 2), new THREE.MeshBasicMaterial({ color: '#4a2a1c', transparent: true, opacity: 0.26, depthWrite: false }), MAX * 3);
  blob.frustumCulled = false; blob.count = 0; root.add(blob);
  const pick = (list, a, b) => list[Math.floor(hash(a, b) * list.length)];
  /** i = その子の番号（色と形が決まる） */
  function put(i, x, y, z, size, turn = 0, tip = 0, wave = hash(i, 9) < 0.2 ? 2 : hash(i, 9) < 0.5 ? 1 : 0) {
    const r = hash(i, 1), { mesh, at } = kinds[(r < 0.42 ? 0 : r < 0.75 ? 1 : 2) + (z < -FAR ? 3 : 0)], n = mesh.count;
    if (n >= MAX) return;
    mesh.setMatrixAt(n, m.compose(P.set(x, y, z), q.setFromEuler(e.set(0, turn, tip)), S.setScalar(size))); mesh.count++;
    pick(BAG, i, 2).toArray(at.cBag.array, n * 3); pick(SHIRT, i, 3).toArray(at.cShirt.array, n * 3); pick(CLOTH, i, 4).toArray(at.cCloth.array, n * 3);
    at.gait.array[n * 2] = hash(i, 5) * 6.28; at.gait.array[n * 2 + 1] = wave;
    blob.setMatrixAt(blob.count++, m.compose(P.set(x, 0.045, z), q.identity(), S.set(0.95 * size, 1, 0.8 * size)));
  }
  function flush() {
    for (const { mesh, at } of kinds) { mesh.instanceMatrix.needsUpdate = true; for (const k in at) at[k].needsUpdate = true; }
    blob.instanceMatrix.needsUpdate = true;
  }
  const begin = () => { for (const { mesh } of kinds) mesh.count = 0; blob.count = 0; };
  return {
    hide() { root.visible = false; },
    sync(run, now) {
      const sets = run.inside ? [] : run.sets.filter((s) => s.kind === 'rush');
      root.visible = !!sets.length; if (!sets.length) return;
      begin(); time.value = now; still.value += ((run.over ? 1 : 0) - still.value) * 0.2;
      const { t } = run;
      for (const set of sets) for (const b of set.beats) for (const o of b.list) {
        const d = run.gapTo(o); if (d > 185 || d < -28) continue;
        const X = run.laneX(o.lane), one = o.type === 'late', rows = one ? 1 : Math.round(o.len / ROW), s = o.smash ? t - o.smash.t : -1;
        for (let j = 0; j < (one ? 1 : rows * 2); j++) {
          const i = o.id * 53 + j, r = (k) => hash(i, k) - 0.5, back = one ? 0 : -o.len / 2 + 0.5 + (j >> 1) * ROW + r(6) * 0.9, z = -(d - o.len / 2) - back - o.len / 2; // 手前から奥へ
          if (z > 9 || z < -182) continue;
          let x = X + (one ? 0 : (j % 2 ? 1 : -1) * SIDE + r(7) * 0.5) + sin(now * 2.2 + i) * 0.07, y = 0, turn = r(8) * 0.35, tip = 0;
          // 給食パワー（無敵）で突っ込むと、左右の壁ぎわへ飛びのいて道をあける
          const part = max(s >= 0 ? smooth((s + 0.1) / 0.22) : 0, run.ram && abs(run.x - X) < 1.7 ? smooth((34 + z) / 20) : 0);
          if (part > 0) { const way = o.lane === 1 ? Math.sign(x - X) || 1 : o.lane - 1, goal = way * (5.3 + hash(i, 11) * 0.7); x += (goal - x) * part; y = sin(part * PI) * 1.1; tip = -way * sin(part * PI) * 0.5; turn -= way * 0.5 * part; }
          put(i, x, y, z, one ? 0.95 : 0.84 + hash(i, 10) * 0.2, turn, tip, one || part > 0.3 ? 2 : undefined);
        }
      }
      flush();
    },
    warm(draw) { // 走ってきた瞬間に止まらないよう、先に全員を1回描いておく
      begin(); for (let i = 0; i < MAX * 2; i++) put(i, (i % 7) - 3, 0, -8 - i * 0.3, 1); flush();
      root.visible = true; draw(); root.visible = false; begin();
    },
  };
}
