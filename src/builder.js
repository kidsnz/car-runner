import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// 面ごとに色を塗った、角ばった形を作る道具（大波と飛行機で使う）
const C = (c) => new THREE.Color(c);
/** 面ごとに色を塗った部品を集めて、1つの形にする */
export function builder() {
  const list = [], m = new THREE.Matrix4(), q = new THREE.Quaternion();
  const push = (pos, col) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); list.push(g); };
  return {
    /** 三角形を直接。c = 色 */
    tri(col, ...p) { push(p.flat(), [0, 1, 2].flatMap(() => col.toArray())); },
    quad(col, a, b, c, d) { this.tri(col, a, b, c); this.tri(col, a, c, d); },
    /** 既製の形。color = 色か、面の番号→色 */
    add(geo, color, at, rot = [0, 0, 0], size = [1, 1, 1]) {
      const g = geo.index ? geo.toNonIndexed() : geo.clone(); g.applyMatrix4(m.compose(new THREE.Vector3(...at), q.setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(...size)));
      const pos = Array.from(g.attributes.position.array), col = []; for (let f = 0; f < pos.length / 9; f++) { const c = C(typeof color === 'function' ? color(f) : color).toArray(); col.push(...c, ...c, ...c); }
      push(pos, col);
    },
    done: () => mergeGeometries(list),
  };
}
/** 頂点の色で塗る材料。glow = 影の側でも残る明るさ。街と同じ光と霞を受ける */
export function paintMaterial(glow = 0.4, more = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: 0.55, ...more });
  m.userData.glow = { value: glow }; // あとから変えてよい（夜の学校で暗くする）
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * uGlow;`).replace('#include <common>', '#include <common>\nuniform float uGlow;'); s.uniforms.uGlow = m.userData.glow; };
  m.customProgramCacheKey = () => 'paint';
  return m;
}
