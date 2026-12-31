import * as THREE from 'three';

// カーブと坂。ルールの中では道はまっすぐのまま、見える世界のほうを道なりに曲げる。
// 全部の形が通る「画面へ写す計算」に足すので、車もコインも影も景色も同じ道に沿う。
//
// 道の形は、景色1周（LOOP）でちょうど元へ戻る波の足し算。だからカーブはいつも景色の同じ場所に来る。
//   path: { x: [[高さ m, ずれ], …3つまで], y: [高さ m, ずれ] }  n 番目の波は1周に n 回うねる。y は1周に1回
// 曲げたくない材料（空・遠景）は material.defines = { NO_BEND: '' }
export const LOOP = 480;
const W = (Math.PI * 2) / LOOP;
const size = { x: 0, y: 0, z: 0, w: 0 }, phase = { x: 0, y: 0, z: 0, w: 0 }; // THREE の型でないので、全部の材料が同じ物を見る
let path = null, at = 0;

const { ShaderChunk, ShaderLib } = THREE;
ShaderChunk.clipping_planes_pars_vertex += /* glsl */`
#ifndef NO_BEND
uniform vec4 bendSize, bendPhase;
vec3 bendWorld( vec3 p ) {
	float d = - p.z;
	vec4 w = vec4( 1.0, 2.0, 3.0, 1.0 ) * ${W.toFixed(9)};
	vec4 o = bendSize * ( sin( bendPhase + w * d ) - sin( bendPhase ) - w * d * cos( bendPhase ) );
	return p + vec3( o.x + o.y + o.z, o.w, 0.0 );
}
#endif`;
const swap = (name, from, to) => {
  if (!ShaderChunk[name].includes(from)) throw new Error(`three の ${name} が変わっていて、道を曲げられない`);
  ShaderChunk[name] = ShaderChunk[name].replace(from, to);
};
swap('project_vertex', 'mvPosition = modelViewMatrix * mvPosition;', `#ifdef NO_BEND
	mvPosition = modelViewMatrix * mvPosition;
#else
	mvPosition = modelMatrix * mvPosition;
	mvPosition.xyz = bendWorld( mvPosition.xyz );
	mvPosition = viewMatrix * mvPosition;
#endif`);
swap('worldpos_vertex', 'worldPosition = modelMatrix * worldPosition;', `worldPosition = modelMatrix * worldPosition;
	#ifndef NO_BEND
		worldPosition.xyz = bendWorld( worldPosition.xyz );
	#endif`);
for (const { uniforms } of Object.values(ShaderLib)) Object.assign(uniforms, { bendSize: { value: size }, bendPhase: { value: phase } });

// 曲げると、元の場所では「画面に入るか」を決められない。曲がる道では全部描く（遠い景色は world.js が距離で外す）
const seen = THREE.Frustum.prototype.intersectsObject;
THREE.Frustum.prototype.intersectsObject = function (o) { return !!path || seen.call(this, o); };

const KEYS = ['x', 'y', 'z'];
export function setPath(p) {
  path = p || null;
  KEYS.forEach((k, i) => { size[k] = path?.x[i]?.[0] || 0; });
  size.w = path?.y?.[0] || 0;
  moveTo(at);
}
export function moveTo(dist) {
  at = dist % LOOP;
  KEYS.forEach((k, i) => { phase[k] = W * (i + 1) * at + (path?.x[i]?.[1] || 0); });
  phase.w = W * at + (path?.y?.[1] || 0);
}
/** いまの場所の道。d メートル先のずれ x・y、向き turn・slope（傾き）、曲がり curve（＋で右、1/半径） */
export function road(d = 0) {
  const out = { x: 0, y: 0, turn: 0, slope: 0, curve: 0 };
  if (!path) return out;
  KEYS.forEach((k, i) => {
    const w = W * (i + 1), f = phase[k], A = size[k];
    out.x += A * (Math.sin(f + w * d) - Math.sin(f) - w * d * Math.cos(f));
    out.turn += A * w * Math.cos(f + w * d);
    out.curve -= A * w * w * Math.sin(f + w * d);
  });
  out.y = size.w * (Math.sin(phase.w + W * d) - Math.sin(phase.w) - W * d * Math.cos(phase.w));
  out.slope = size.w * W * Math.cos(phase.w + W * d);
  return out;
}
