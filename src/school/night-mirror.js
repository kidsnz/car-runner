import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { builder, paintMaterial } from '../builder.js';
import { arc, ball, box, disc, HAIR, loft, SHADE, SKIN, stroke, tube } from './kid.js';

// 七不思議その7：鏡の中の、もう一人の自分。ルールは school-run.js（sets の kind が mirror）。
// 道に立つ古い姿見の中を、主人公そっくりの子がこちらへ走ってくる。近づくとニヤリとして、手と顔が鏡から出てくる。通り過ぎる時に割れる。
// 鏡の中の子は、鏡の面に置いた平たい絵として描く（奥行き q を、面の上の大きさに直す）。面より手前に出た所だけ、本物の立体になる。
const { sin, cos, max, min, abs, PI } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), smooth = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); }, lerp = (a, b, k) => a + (b - a) * k;
const back = (v) => { const c = clamp(v) - 1; return 1 + c * c * (2.7 * c + 1.7); };
const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b + 91, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const MAX = 30, SHARDS = 26;
const W = 1.2, Y0 = 0.36, Y1 = 2.1, ARCH = 0.34;                 // 鏡の面：半分の幅・下・上・上のふちの丸み
const top = (x) => Y1 - ARCH * (x / W) ** 2;
const HIP = 0.62, ARM = 1.12, NECK = 1.18;
const GL = { W: W.toFixed(3), Y0: Y0.toFixed(3), Y1: Y1.toFixed(3), A: ARCH.toFixed(3) };
const put = (s, k, more) => { if (!s.includes(k)) throw new Error(`three の ${k} が無い`); return s.replace(k, `${k}\n${more}`); };

/** 鏡のふちの点。grow = 外へ広げる量 */
function rim(grow) {
  const p = [[-W - grow, Y0 - grow], [W + grow, Y0 - grow]], n = 8;
  for (let i = 0; i <= n; i++) { const x = W * (1 - 2 * i / n); p.push([x * (1 + grow / W), top(x) + grow * (i === 0 || i === n ? 0.55 : 0.95)]); }
  return p;
}
function frameGeo() {
  const b = builder(), C = (c) => new THREE.Color(c), rings = [[0.25, -0.34, '#3b1f1c'], [0.25, 0.02, '#7a4128'], [0.17, 0.11, '#93532f'], [0.12, 0.05, '#ffcf5c'], [0.05, 0.09, '#d99a2b'], [0, 0, '#8a5a1e'], [0, -0.3, '#5b3a18']];
  for (let i = 0; i < rings.length - 1; i++) { const A = rim(rings[i][0]), B = rim(rings[i + 1][0]), n = A.length; for (let k = 0; k < n; k++) { const q = (k + 1) % n, c = C(rings[i + 1][2]).multiplyScalar(k % 2 ? 1 : 0.86); b.quad(c, [...A[k], rings[i][1]], [...A[q], rings[i][1]], [...B[q], rings[i + 1][1]], [...B[k], rings[i + 1][1]]); } }
  const R = rim(0.25); for (let k = 1; k < R.length - 1; k++) b.tri(C('#2a1614'), [...R[0], -0.34], [...R[k], -0.34], [...R[k + 1], -0.34]); // 裏板
  // てっぺんの飾り・角の金具・ねこ足
  disc(b, '#ffcf5c', 0, Y1 + 0.2, 0.1, 0.24, 0.17, 0.08, 1, 8); disc(b, '#ff3d4f', 0, Y1 + 0.2, 0.19, 0.1, 0.09, 0.05, 1, 6);
  for (const s of [-1, 1]) {
    for (let i = 0; i < 3; i++) b.add(new THREE.ConeGeometry(0.075, 0.34 - i * 0.05, 4), i % 2 ? '#d99a2b' : '#ffcf5c', [s * (0.27 + i * 0.15), Y1 + 0.2 - i * 0.035, 0.08], [0, 0, -s * (1.15 + i * 0.2)]);
    b.add(new THREE.OctahedronGeometry(0.15), '#ffcf5c', [s * (W + 0.12), Y0 - 0.1, 0.1], [0, 0, 0], [1, 1, 0.6]); b.add(new THREE.OctahedronGeometry(0.12), '#ffcf5c', [s * (W + 0.12), top(W) + 0.1, 0.1], [0, 0, 0], [1, 1.3, 0.6]);
    box(b, '#6a3722', 0.24, 0.2, 0.86, s * (W - 0.02), 0.12, -0.12); ball(b, '#d99a2b', s * (W - 0.02), 0.12, 0.33, 0.16, 0.13, 0.17, [6, 4]); ball(b, '#8f5b1c', s * (W - 0.02), 0.12, -0.56, 0.15, 0.12, 0.15, [5, 4]);
  }
  return b.done();
}
function glassGeo() {
  const R = rim(0.01), pos = []; for (let k = 1; k < R.length - 1; k++) pos.push(...R[0], -0.29, ...R[k], -0.29, ...R[k + 1], -0.29);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); return g;
}
/** 鏡の中：青白い廊下が、奥から流れてくる。iGlass = 近さ（ニヤリ）・ひび・割れた後・種 */
function glassMaterial(time) {
  const m = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time;
    s.vertexShader = put(put(s.vertexShader, '#include <common>', 'attribute vec4 iGlass; varying vec4 vG; varying vec2 vL;'), '#include <begin_vertex>', 'vG = iGlass; vL = position.xy;');
    s.fragmentShader = put(put(s.fragmentShader, '#include <common>', `uniform float uTime; varying vec4 vG; varying vec2 vL; float h1( float n ) { return fract( sin( n * 91.7 + vG.w * 17.3 ) * 4375.5 ); }`),
      '#include <color_fragment>', `vec2 d = vL - vec2( 0.0, 1.42 ); float fl = - d.y / 1.05, wa = abs( d.x ) / 1.25, ce = d.y / 0.72, r = max( max( fl, wa ), ce ) + 0.02, z = 1.0 / r;
      vec3 c = mix( vec3( 0.42, 0.86, 1.0 ), vec3( 0.03, 0.17, 0.42 ), smoothstep( 0.12, 0.95, r ) );
      float run = z * 1.6 + uTime * 5.0;
      if ( fl > wa && fl > ce ) c *= 0.85 + 0.4 * step( 0.5, fract( run * 0.5 ) ); else if ( wa > ce ) c *= 0.7 + 0.75 * step( 0.55, fract( run * 0.5 ) ) * step( abs( d.y / wa ) , 0.5 ); else c *= 0.7;
      float e = min( min( ${GL.W} - abs( vL.x ), vL.y - ${GL.Y0} ), ${GL.Y1} - ${GL.A} * vL.x * vL.x / ( ${GL.W} * ${GL.W} ) - vL.y );
      c += vec3( 0.25, 0.75, 1.0 ) * exp( - max( e, 0.0 ) * 11.0 ) * ( 0.85 + 0.15 * sin( uTime * 5.0 + vG.w ) );   // ふちが光る
      c = mix( c, c * vec3( 1.25, 0.35, 0.95 ) + vec3( 0.16, 0.0, 0.1 ), vG.x * 0.55 );
      float sh = fract( ( vL.x + vL.y * 0.6 ) * 0.28 - uTime * 0.35 ); c += 0.35 * smoothstep( 0.05, 0.0, abs( sh - 0.5 ) - 0.02 ) * ( 1.0 - vG.z ); // つや
      vec2 k = vL - vec2( h1( 3.0 ) * 0.8 - 0.4, 1.35 ); float a = atan( k.y, k.x ) * 11.0 / 6.2832, l = length( k ), i = floor( a ), w = abs( fract( a + 0.22 * sin( l * 9.0 + h1( 5.0 ) * 6.0 ) ) - 0.5 );
      float line = smoothstep( 0.022, 0.0, ( 0.5 - w ) * l * 0.57 ) + smoothstep( 0.02, 0.0, abs( l - 0.3 - 0.22 * h1( i ) ) ) + smoothstep( 0.02, 0.0, abs( l - 0.8 - 0.3 * h1( i + 20.0 ) ) );
      c = mix( c, vec3( 0.015, 0.02, 0.06 ) + 0.5 * vec3( 0.1, 0.3, 0.5 ) * exp( - max( e, 0.0 ) * 9.0 ), vG.z );
      c += vec3( 0.9, 1.0, 1.0 ) * min( line, 1.0 ) * vG.y * step( l, vG.y * 2.4 ) * ( 1.0 - vG.z * 0.75 );
      diffuseColor.rgb = c;`);
  };
  m.customProgramCacheKey = () => 'mirror-glass';
  return m;
}
/** 主人公そっくりの子（前は +Z）。ch … 塗る先 0 決まった色・1 ランドセル・2 帽子・3 くつ　limb … 0 体・1/2 足・3/4 腕・5 頭　mood … 0 いつも・1 ふつうの顔・2 ニヤリ・3 光る目（割れても残る） */
function kidGeo() {
  const list = [], L = new THREE.Vector3(-0.35, 0.75, 0.6).normalize(), A = new THREE.Vector3(), B = new THREE.Vector3(), N = new THREE.Vector3();
  const part = (ch, limb, mood, draw) => {
    const b = builder(); draw(b); const g = b.done(), p = g.attributes.position, c = g.attributes.color, n = p.count;
    if (mood < 1) for (let f = 0; f < n; f += 3) { // 影を焼きこむ（鏡の中は、廊下の暗さと関係なく明るい）
      A.fromBufferAttribute(p, f); B.fromBufferAttribute(p, f + 1).sub(A); N.fromBufferAttribute(p, f + 2).sub(A); N.crossVectors(B, N).normalize(); if (N.z < -0.01) N.negate();
      const k = 0.62 + 0.42 * max(0, N.dot(L)); for (let v = f; v < f + 3; v++) c.setXYZ(v, c.getX(v) * k, c.getY(v) * k, c.getZ(v) * k);
    }
    const one = (v) => new THREE.BufferAttribute(new Float32Array(n).fill(v), 1); g.setAttribute('ch', one(ch)); g.setAttribute('limb', one(limb)); g.setAttribute('mood', one(mood)); list.push(g);
  };
  const INK = '#1d1a22', lit = (c, k) => new THREE.Color(c).multiplyScalar(k);
  part(0, 0, 0, (b) => {
    loft(b, (i, k) => (k % 2 ? '#3a4e7c' : '#26304c'), [[0.46, 0.46, 0.34], [0.58, 0.58, 0.42], [0.7, 0.54, 0.4]]);
    loft(b, (i, k) => (k % 2 ? '#f7f8fb' : '#d5dbe6'), [[0.68, 0.56, 0.42], [0.95, 0.57, 0.43], [1.12, 0.6, 0.4], [1.2, 0.34, 0.28]]);
    box(b, '#ffd84a', 0.12, 0.08, 0.02, -0.06, 0.94, 0.235); // 名札。鏡なので左右が逆
  });
  part(1, 0, 0, (b) => { for (const s of [-1, 1]) { box(b, '#ffffff', 0.13, 0.46, 0.04, s * 0.21, 0.93, 0.225); box(b, '#b0b0b0', 0.07, 0.6, 0.34, s * 0.42, 0.85, -0.3); } box(b, '#8a8a8a', 0.8, 0.62, 0.3, 0, 0.86, -0.36); });
  part(0, 5, 0, (b) => {
    loft(b, (i, k) => (i === 0 ? SHADE : k % 2 ? SKIN : '#e9af82'), [[1.18, 0.46, 0.44], [1.31, 0.8, 0.72], [1.6, 0.86, 0.78], [1.8, 0.76, 0.7]], 0.25);
    loft(b, (i, k) => (k % 2 ? HAIR : '#3a3743'), [[1.3, 0.84, 0.3, -0.24], [1.62, 0.9, 0.62, -0.1], [1.72, 0.8, 0.6, -0.08]], 0.24);
    for (const s of [-1, 1]) { ball(b, SKIN, s * 0.44, 1.45, 0.03, 0.07, 0.1, 0.08, [5, 3]); b.tri(new THREE.Color(HAIR), [s * 0.02, 1.71, 0.4], [s * 0.38, 1.69, 0.385], [s * 0.17, 1.6, 0.41]); disc(b, '#ff9d8c', s * 0.31, 1.335, 0.345, 0.085, 0.06, 0.03, 1, 6); }
    box(b, SHADE, 0.07, 0.06, 0.07, 0, 1.41, 0.4);
  });
  part(2, 5, 0, (b) => { // 通学帽
    b.add(new THREE.CylinderGeometry(0.38, 0.46, 0.26, 9), (f) => (f % 2 ? '#ffffff' : '#dadada'), [0, 1.84, -0.01]); b.add(new THREE.CylinderGeometry(0.12, 0.38, 0.12, 9), '#ffffff', [0, 2.02, -0.01]); b.add(new THREE.CylinderGeometry(0.58, 0.63, 0.06, 9), '#d2d2d2', [0, 1.72, 0.03]);
  });
  for (const s of [-1, 1]) {
    const leg = s < 0 ? 1 : 2, arm = s < 0 ? 3 : 4, x = s * 0.15, X = s * 0.33;
    part(0, leg, 0, (b) => { tube(b, '#3a4e7c', 0.15, 0.155, 0.42, HIP + 0.06, x); tube(b, SKIN, 0.08, 0.09, 0.2, 0.44, x); tube(b, '#ffffff', 0.085, 0.09, 0.08, 0.24, x); });
    part(3, leg, 0, (b) => box(b, '#ffffff', 0.22, 0.12, 0.4, x, 0.06, 0.06));
    part(0, arm, 0, (b) => { tube(b, '#f7f8fb', 0.125, 0.12, ARM - 0.2, ARM + 0.05, X); tube(b, SKIN, 0.068, 0.078, ARM - 0.5, ARM - 0.18, X); ball(b, SKIN, X, ARM - 0.55, 0, 0.115, 0.1, 0.1, [6, 4]); for (let i = 0; i < 4; i++) box(b, i % 2 ? SKIN : '#e9af82', 0.045, 0.16, 0.05, X + (i - 1.5) * 0.058, ARM - 0.68, 0.01, [0.15, 0, (i - 1.5) * 0.2]); });
  }
  const F = 0.4;
  part(0, 5, 1, (b) => {
    for (const s of [-1, 1]) { disc(b, '#ffffff', s * 0.19, 1.5, F, 0.135, 0.15, 0.03, 1); disc(b, INK, s * 0.175, 1.5, F + 0.033, 0.082, 0.1, 0.012, 1); disc(b, '#ffffff', s * 0.175 - 0.03, 1.54, F + 0.047, 0.028, 0.028, 0.004, 1, 5); }
    const m = arc(0, 1.33, 0.13, 0.13, PI, PI * 2, 6), c = new THREE.Color('#8c2a2f'); for (let i = 0; i < 6; i++) b.tri(c, [0, 1.33, F + 0.012], [...m[i], F + 0.012], [...m[i + 1], F + 0.012]); box(b, '#ffffff', 0.2, 0.035, 0.012, 0, 1.312, F + 0.018);
  });
  part(0, 5, 2, (b) => { // 耳までさけたようなニヤリ。ギザギザの歯
    const n = 12, X = (i) => -0.37 + 0.74 * i / n, up = (x) => 1.24 + 0.16 * (x / 0.37) ** 2, lo = (x) => 1.4 - 0.33 * (1 - (x / 0.37) ** 2), z = (x) => F + 0.035 - 0.1 * (x / 0.37) ** 4;
    for (let i = 0; i < n; i++) { const a = X(i), e = X(i + 1), m = (a + e) / 2; b.quad(new THREE.Color('#5c0f2c'), [a, lo(a), z(a)], [e, lo(e), z(e)], [e, up(e), z(e)], [a, up(a), z(a)]); if (i && i < n - 1) { b.tri(lit('#ffffff', 1.15), [a, up(a), z(a) + 0.012], [e, up(e), z(e) + 0.012], [m, up(m) - 0.075, z(m) + 0.012]); b.tri(lit('#e8f4ff', 1), [a, lo(a), z(a) + 0.01], [e, lo(e), z(e) + 0.01], [m, lo(m) + 0.055, z(m) + 0.01]); } }
  });
  part(0, 5, 3, (b) => { // つり上がって光る目
    for (const s of [-1, 1]) { disc(b, '#3d1030', s * 0.2, 1.5, F + 0.005, 0.18, 0.155, 0.02, 1, 8); disc(b, lit('#ffe45c', 1.5), s * 0.2, 1.495, F + 0.03, 0.145, 0.12, 0.02, 1, 8); disc(b, '#d9122f', s * 0.175, 1.49, F + 0.055, 0.05, 0.075, 0.01, 1, 6); stroke(b, '#1d1a22', [[s * 0.03, 1.55], [s * 0.37, 1.69]], 0.075, F + 0.07); }
  });
  return mergeGeometries(list);
}
function kidMaterial(time, paint) {
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = time; for (const k in paint) s.uniforms['p_' + k] = { value: paint[k] };
    s.vertexShader = put(put(put(s.vertexShader, '#include <common>', `uniform float uTime; uniform vec3 p_body, p_roof, p_wheels; attribute float ch, limb, mood; attribute vec4 iKid, iFace; varying vec3 vIn; // iKid = 奥行き・走る調子・ニヤリ・手をのばす　iFace = 見る向き・割れた・頭の傾き・大きさ
      vec3 about( vec3 p, float y, float a ) { float c = cos( a ), s = sin( a ); p.y -= y; return vec3( p.x, p.y * c - p.z * s + y, p.y * s + p.z * c ); }`),
    '#include <color_vertex>', 'vColor.rgb *= ch < 0.5 ? vec3( 1.0 ) : ch < 1.5 ? p_body : ch < 2.5 ? p_roof : p_wheels;'),
    '#include <begin_vertex>', `float w = uTime * 14.0 + iKid.y, sw = sin( w ), grin = iKid.z, out1 = iKid.w, gone = iFace.y; vec3 p = transformed;
      float on = mood < 0.5 ? 1.0 - gone : mood < 1.5 ? step( grin, 0.5 ) * ( 1.0 - gone ) : mood < 2.5 ? step( 0.5, grin ) * ( 1.0 - gone ) : step( 0.5, grin );
      if ( mood > 1.5 ) { float q = mood < 2.5 ? 1.36 : 1.5; p.y = q + ( p.y - q ) * ( 0.25 + 0.75 * grin ) * ( 1.0 + 0.12 * sin( uTime * 23.0 ) * out1 ); }
      if ( limb > 4.5 ) { p = vec3( 0.0, ${NECK.toFixed(2)}, 0.0 ) + ( p - vec3( 0.0, ${NECK.toFixed(2)}, 0.0 ) ) * ( 1.0 + 0.22 * grin );
        float a = iFace.z, c0 = cos( a ), s0 = sin( a ); p.y -= ${NECK.toFixed(2)}; p.xy = vec2( p.x * c0 - p.y * s0, p.x * s0 + p.y * c0 ); p.y += ${NECK.toFixed(2)};
        float b = iFace.x, c1 = cos( b ), s1 = sin( b ); p.xz = vec2( p.x * c1 + p.z * s1, - p.x * s1 + p.z * c1 ); }
      else if ( limb > 2.5 ) { float side = limb < 3.5 ? 1.0 : - 1.0, far = 1.0 + 0.8 * out1; p.y = ${ARM.toFixed(2)} + ( p.y - ${ARM.toFixed(2)} ) * far;
        p = about( p, ${ARM.toFixed(2)}, mix( side * sw * 1.05, - 1.9 + 0.22 * sin( uTime * 12.0 + side ), out1 ) ); p.x -= side * 0.26 * out1; }
      else if ( limb > 0.5 ) p = about( p, ${HIP.toFixed(2)}, ( limb < 1.5 ? - 1.0 : 1.0 ) * sw * 1.05 );
      p.z += p.y * 0.14; p.x += p.y * sw * 0.04; p.y += abs( cos( w ) ) * 0.11 * ( 1.0 - 0.6 * out1 );
      p *= iFace.w; p.y += 0.1;
      float q = iKid.x - p.z, s = q > 0.0 ? 3.2 / ( 3.2 + q ) : 1.0;       // 鏡の中の遠近
      p.xy = vec2( 0.0, 1.38 ) + ( p.xy - vec2( 0.0, 1.38 ) ) * s; vIn = vec3( p.xy, q );
      p.z = q > 0.0 ? - q * 0.045 : - q; transformed = p * on + vec3( 0.0, 1.38, - 0.25 ) * ( 1.0 - on );`);
    s.fragmentShader = put(put(s.fragmentShader, '#include <common>', 'varying vec3 vIn;'), '#include <color_fragment>', `if ( vIn.z > 0.0 && ( abs( vIn.x ) > ${GL.W} || vIn.y < ${GL.Y0} || vIn.y > ${GL.Y1} - ${GL.A} * vIn.x * vIn.x / ( ${GL.W} * ${GL.W} ) ) ) discard;
      diffuseColor.rgb = mix( diffuseColor.rgb, diffuseColor.rgb * vec3( 0.62, 0.9, 1.1 ) + vec3( 0.0, 0.03, 0.07 ), 0.3 + 0.35 * clamp( vIn.z / 3.0, 0.0, 1.0 ) );`);
  };
  m.customProgramCacheKey = () => 'mirror-kid';
  return m;
}
/** 床の光。手前へのびて消える。黒 = 見えない */
function poolGeo() {
  const X = [-1.55, -1.25, -0.5, 0.5, 1.25, 1.55], Z = [-0.5, 0, 1.2, 4.2], v = (i, j) => (i === 0 || i === 5 ? 0 : 1) * [0, 1, 0.6, 0][j], pos = [], col = [], P = (i, j) => { pos.push(X[i], 0, Z[j]); const k = v(i, j); col.push(k, k, k); };
  for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) { P(i, j); P(i, j + 1); P(i + 1, j + 1); P(i, j); P(i + 1, j + 1); P(i + 1, j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}

export function createMirrorView(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const time = { value: 0 }, paint = { body: new THREE.Color('#e8432e'), roof: new THREE.Color('#f6f1e6'), wheels: new THREE.Color('#ffffff') };
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
  const many = (geo, material, n, names = [], colored = false, order = 0) => {
    const mesh = new THREE.InstancedMesh(geo, material, n), at = {}; mesh.frustumCulled = false; mesh.count = 0; mesh.renderOrder = order; mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (colored) mesh.setColorAt(0, C.set('#fff'));
    for (const k of names) { at[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); at[k].setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, at[k]); }
    root.add(mesh); return { mesh, at, n };
  };
  const frames = many(frameGeo(), paintMaterial(0.5), MAX), glass = many(glassGeo(), glassMaterial(time), MAX, ['iGlass']), kids = many(kidGeo(), kidMaterial(time, paint), MAX, ['iKid', 'iFace']);
  const shardGeo = new THREE.BufferGeometry(); shardGeo.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.4, 0, 0.5, -0.25, 0, 0.05, 0.6, 0, -0.5, -0.4, 0, 0.05, 0.6, 0, -0.35, 0.25, 0.08], 3));
  const shards = many(shardGeo, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }), SHARDS * 9, [], true);
  const pools = many(poolGeo(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }), MAX, [], true, 1);
  const all = [frames, glass, kids, shards, pools];
  const begin = () => { for (const q of all) q.mesh.count = 0; };
  const end = () => { for (const { mesh, at } of all) { mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; for (const k in at) at[k].needsUpdate = true; } };
  const place = (q, color) => { const i = q.mesh.count; if (i >= q.n) return; q.mesh.setMatrixAt(i, M); if (color) q.mesh.setColorAt(i, color); q.mesh.count++; };
  const mat = (x, y, z, rx, ry, rz, sx, sy = sx, sz = sx) => M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz));

  function mirror(run, now, b, o) {
    const { t } = run, gap = run.gapTo(o), hit = o.smash ? t - o.smash.t : -1, x0 = run.laneX(o.lane), seed = hash(o.id, 1) * 6.28, left = o.ta - t, hold = run.over && abs(gap) < 9;
    let z = -gap; if (gap > 200 || hit > 1 || (hit < 0 && z > 12)) return;
    const rise = back((t - b.mark) / 0.35), grin = smooth((1.05 - left) / 0.2), reach = hold ? 1 : back((0.72 - left) / 0.3) * smooth((0.72 - left) / 0.12), sB = hit >= 0 ? hit : hold ? -1 : t - (o.ta - 0.05); // sB = 割れてからの秒
    const broke = sB >= 0 ? 1 : 0, crack = broke ? 1 : hold ? 0.5 : smooth((0.5 - left) / 0.3) * 0.75, shake = grin * (1 - broke) * 0.03 * sin(now * 47 + seed), zone = clamp((run.x - x0) / 3.4, -1, 1) * smooth((60 - gap) / 50);
    let x = x0, y = 0, rx = -0.03, ry = 0, rz = shake, size = 1;
    if (hit >= 0) { const d = o.smash.side, k = 1 - Math.exp(-3 * hit); x = clamp(x0 + d * 4.2 * k, -5, 5); z = min(z, -1.8) * Math.exp(-6 * hit) - 3 * k - 22 * hit + 11 * hit * hit; y = 1.1 * sin(PI * clamp(hit / 0.75)); rx = -hit * 5; ry = d * hit * 4; rz = -d * hit * 7; size = 1 - smooth((hit - 0.65) / 0.3); }
    else if (broke) { rx -= 0.25 * smooth(sB / 0.25); rz += 0.05 * sin(sB * 40) * Math.exp(-5 * sB); }
    mat(x, y, z, rx, ry, rz, size, size * max(0.01, rise), size); const i = glass.mesh.count; if (i >= MAX) return;
    place(frames); place(glass); glass.at.iGlass.setXYZW(i, grin, crack, broke, seed);
    // 中の子：奥から走ってきて、最後は面をつきぬけて、手と顔を出す
    const q = broke ? 0.75 : lerp(0.3 + 2.9 * clamp((left - 0.7) / 2.4), -0.22, clamp(reach)), nod = grin * 0.2 * sin(now * 5 + seed) + (1 - grin) * 0.05 * sin(now * 7);
    place(kids); kids.at.iKid.setXYZW(i, q, seed, grin, max(0, reach) * (1 - broke)); kids.at.iFace.setXYZW(i, zone * 0.55, broke, nod, 0.93);
    if (hit < 0) { mat(x, 0.055, z, 0, 0, 0, 1); place(pools, C.set('#3fa8ff').lerp(HOT, grin * 0.6).multiplyScalar(0.5 * clamp(rise) * (broke ? 0.25 : 1))); }
    if (sB < 0 || sB > 0.95) return;
    // 破片：空いた車線の反対側へ飛ばす。そちら側へ行くのは小さい物だけ
    const big = hit >= 0, away = big ? o.smash.side : b.gap >= 0 ? Math.sign(o.lane - b.gap) || 1 : 0, z0 = big ? -2 : min(1, -run.gapTo(o, o.ta - 0.05));
    for (let j = 0; j < SHARDS; j++) {
      const r = (k) => hash(o.id * 41 + j, k), px = (r(1) * 2 - 1) * W, py = Y0 + r(2) * (top(px) - Y0), stray = !big && r(3) < 0.3, v = (stray ? -0.6 : 1) * (1 + r(4) * 3.4), sz = (stray ? 0.1 : 0.2 + r(5) * (big ? 0.42 : 0.34)) * (1 - smooth((sB - 0.55) / 0.4)), f = sin(sB * (16 + r(6) * 14) + j);
      const yy = py + (1 + r(7) * 2.6) * sB - 7 * sB * sB; if (yy < 0.05 || sz < 0.01) continue;
      mat(clamp(x0 + px * (1 + sB) + away * v * sB * 1.5, -6.2, 6.2), yy, z0 + 0.15 - (5 + r(8) * 17) * sB, sB * 11 * r(9) + j, sB * 13 * r(10), j + sB * 6, sz); place(shards, C.set(j % 4 ? '#7fd0ff' : '#ffffff').multiplyScalar(0.65 + 0.9 * f * f));
    }
  }
  const HOT = new THREE.Color('#d04cff');
  return {
    hide() { root.visible = false; },
    /** 主人公の色（文字列）をうつす */
    setPaint(p) { for (const k in paint) if (p?.[k]) paint[k].set(p[k]); },
    sync(run, now) {
      const sets = run.inside ? [] : run.sets.filter((s) => s.kind === 'mirror');
      root.visible = !!sets.length; if (!sets.length) return;
      begin(); time.value = now % 1000;
      for (const set of sets) for (const b of set.beats) if (run.t > b.mark) for (const o of b.list) mirror(run, now, b, o);
      end();
    },
    warm(draw) {
      begin(); for (const q of all) { mat(0, 0, -14, 0, 0, 0, 1); place(q, q.mesh.instanceColor ? C.set('#fff') : undefined); } kids.at.iKid.setXYZW(0, 1, 0, 1, 1); kids.at.iFace.setXYZW(0, 0, 0, 0, 1); end();
      root.visible = true; draw(); begin(); root.visible = false;
    },
    /** 確認用 */
    count: () => ({ mirrors: frames.mesh.count, shards: shards.mesh.count, tri: all.reduce((n, { mesh }) => n + mesh.geometry.attributes.position.count / 3 * mesh.count, 0), kid: kids.mesh.geometry.attributes.position.count / 3, frame: frames.mesh.geometry.attributes.position.count / 3 }),
  };
}
