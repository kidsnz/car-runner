import * as THREE from 'three';
import { builder, paintMaterial } from '../builder.js';
import { DIVE } from '../river-run.js';

// 渦の近道の絵：水面の渦と浮き、誘う矢印、吸い込まれる水しぶき、海の中の泡と出口の光、飛び出す水柱。ルールは river-run.js
// 粒はどれも「時刻から場所が決まる」式で動かす。何も覚えないので、止めても巻き戻しても同じ絵になる
const R = 5, DEEP = 3, FAR = 175, TAU = Math.PI * 2;
const C = (c) => new THREE.Color(c);
const clamp = (k) => Math.min(1, Math.max(0, k));
const smooth = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };
const rnd = (() => { let a = 23; return () => ((a = (a * 16807) % 2147483647) / 2147483647); })();
const seeds = (n) => Array.from({ length: n }, () => [rnd(), rnd(), rnd(), rnd()]);

/** 渦の水面。平らな円盤の上で、視線をすり鉢の底まで追って描く（川の水に隠れずに深く見える） */
function whirlMaterial() {
  const m = new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -8 });
  const u = m.userData.u = { uOpen: { value: 0 }, uTime: { value: 0 }, uRim: { value: C('#1187a6') }, uMid: { value: C('#0a4f8c') }, uDeep: { value: C('#041a48') }, uGlow: { value: C('#4dffe2') }, uFoam: { value: C('#f4fffb') } };
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vAt, vMid;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        vAt = bendWorld( ( modelMatrix * vec4( transformed, 1.0 ) ).xyz );
        vMid = bendWorld( ( modelMatrix * vec4( 0.0, 0.0, 0.0, 1.0 ) ).xyz );`);
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vAt, vMid;
        uniform float uOpen, uTime; uniform vec3 uRim, uMid, uDeep, uGlow, uFoam;
        float bowl( float r ) { float k = clamp( 1.0 - r, 0.0, 1.0 ); return -${DEEP.toFixed(1)} * uOpen * k * k * ( 1.6 - 0.6 * k ); }
        float cell( vec2 p ) { return fract( sin( dot( p, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 ); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec3 q = vAt - vMid, ray = normalize( vAt - cameraPosition );
        float r0 = length( q.xz ) / ${R.toFixed(1)};
        if ( r0 < 1.0 && uOpen > 0.01 ) {
          float go = 2.0 * ${R.toFixed(1)} / 26.0 / max( length( ray.xz ), 0.35 );
          for ( int i = 0; i < 26; i ++ ) { if ( q.y <= bowl( length( q.xz ) / ${R.toFixed(1)} ) ) break; q += ray * go; }
          for ( int i = 0; i < 7; i ++ ) { go *= 0.5; q += ray * ( q.y <= bowl( length( q.xz ) / ${R.toFixed(1)} ) ? - go : go ); } // 当たった所を細かく詰める
        }
        float r = length( q.xz ) / ${R.toFixed(1)}, a = atan( q.z, q.x ) / 6.2831853;
        // 角ばった面の色むら。回りながら内へ流れる
        float turn = a + uTime * 0.42 + 0.3 * log( r + 0.06 );
        vec2 g = vec2( turn * 22.0, r * 8.0 ); vec2 id = floor( g ), f = fract( g ); id.x = mod( id.x, 22.0 );
        float tone = cell( id + step( 1.0, f.x + f.y ) * 31.0 ) - 0.5;
        vec3 col = mix( uRim, uMid, smoothstep( 1.0, 0.62, r ) ); col = mix( col, uDeep, smoothstep( 0.7, 0.25, r ) );
        col *= 1.0 + tone * 0.42;
        float pulse = 0.85 + 0.15 * sin( uTime * 5.0 );
        col = mix( col, uGlow * pulse, smoothstep( 0.46, 0.12, r ) );
        // 白い泡の腕
        float arm = fract( turn * 4.0 + 0.55 * log( r + 0.06 ) ), wide = mix( 0.1, 0.36, smoothstep( 0.2, 1.0, r ) ) + tone * 0.1;
        float foam = step( arm, wide ) * smoothstep( 0.1, 0.2, r );
        float thin = step( abs( arm - 0.62 ), 0.035 + tone * 0.03 ) * step( 0.3, r );
        col = mix( col, uFoam, max( max( foam * 0.95, thin * 0.6 ), step( 0.93 + tone * 0.05, r ) ) ); // 白いふちで、川の色から切り離す
        float edge = step( 1.0, r0 ), tail = ( 1.0 - smoothstep( 1.0, 1.32, r0 ) ) * foam;
        float on = mix( smoothstep( 0.0, 0.25, uOpen ), tail * uOpen, edge );
        // 巻く前：静かな輪
        float ring = step( 0.8, fract( r0 * 3.2 - uTime * 0.45 ) ) * ( 1.0 - smoothstep( 0.5, 1.25, r0 ) ) * ( 1.0 - smoothstep( 0.0, 0.3, uOpen ) );
        diffuseColor = vec4( mix( uFoam, col, step( ring, on ) ), max( on, ring * 0.7 ) );
        if ( diffuseColor.a < 0.01 ) discard;`);
  };
  m.customProgramCacheKey = () => 'whirl';
  return m;
}
function buoyGeometry() { // 浮きと、潜水艦の絵の丸い旗
  const b = builder(), cyl = (r0, r1, h, c, y, n = 10) => b.add(new THREE.CylinderGeometry(r0, r1, h, n), c, [0, y, 0]);
  cyl(1.15, 0.9, 0.5, '#ff6b52', 0.15); cyl(0.95, 1.15, 0.28, '#fff6e6', 0.54); cyl(0.4, 0.9, 0.7, '#ff6b52', 1.02); cyl(0.09, 0.09, 2.4, '#fff6e6', 2.1, 6);
  const disc = (r, z, c, x = 0, y = 4.1) => b.add(new THREE.CylinderGeometry(r, r, 0.14, 20).rotateX(Math.PI / 2), c, [x, y, z]);
  disc(1.45, 0, '#fff6e6'); disc(1.26, 0.06, '#0b7fa3');
  const box = (x, y, w, h, c, z = 0.18) => b.add(new THREE.BoxGeometry(w, h, 0.12), c, [x, y + 4.1, z]);
  b.add(new THREE.SphereGeometry(1, 12, 8), '#ffd23f', [0, 3.98, 0.15], [0, 0, 0], [0.82, 0.4, 0.14]);
  box(0.05, 0.42, 0.42, 0.32, '#ffd23f'); box(0.12, 0.7, 0.1, 0.34, '#ffd23f'); box(0.24, 0.84, 0.3, 0.1, '#ffd23f'); box(-0.88, -0.12, 0.16, 0.56, '#ff6b52');
  for (const x of [-0.32, 0.06, 0.44]) disc(0.13, 0.26, '#0b4f7a', x, 4.0);
  return b.done();
}
const shape = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
const TEAL = '#12cdbb', WHITE = '#f6fffc';
function chevronGeometry() { // 水の上でも読めるよう、白いふち
  const b = builder(), V = (e) => new THREE.ShapeGeometry(shape([[-1 - e, -0.55 - e * 1.5], [0, 0.45 - e * 0.9], [1 + e, -0.55 - e * 1.5], [1 + e, 0.15 + e * 0.7], [0, 1.15 + e * 1.5], [-1 - e, 0.15 + e * 0.7]])).rotateX(-Math.PI / 2);
  b.add(V(0.18), WHITE, [0, 0, 0]); b.add(V(0), TEAL, [0, 0.05, 0]);
  return b.done();
}
function downGeometry() { // 下向きの矢印。先が原点
  const b = builder(), A = (e, d) => new THREE.ExtrudeGeometry(shape([[0, -e * 1.5], [1.25 + e * 2, 1.25 + e], [0.5 + e, 1.25 + e], [0.5 + e, 2.5 + e], [-0.5 - e, 2.5 + e], [-0.5 - e, 1.25 + e], [-1.25 - e * 2, 1.25 + e]]), { depth: d, bevelEnabled: false });
  b.add(A(0.16, 0.4), WHITE, [0, 0, -0.2]); b.add(A(0, 0.6), TEAL, [0, 0, -0.3]);
  return b.done();
}
function crownGeometry() { // 王冠形の水しぶき。半径1・高さ1
  const b = builder(), n = 20, at = (i, r, y) => [Math.cos((i / n) * TAU) * r, y, Math.sin((i / n) * TAU) * r];
  for (let i = 0; i < n; i++) {
    const h = i % 2 ? 1 : 0.72, blue = C(i % 2 ? '#8fe9ea' : '#b9f4f0'), white = C('#ffffff');
    b.quad(blue, at(i, 0.62, 0), at(i + 1, 0.62, 0), at(i + 1, 0.8, 0.42), at(i, 0.8, 0.42));
    b.tri(white, at(i + 0.12, 0.8, 0.4), at(i + 0.88, 0.8, 0.4), at(i + 0.5, 1.02, h));
    b.add(new THREE.IcosahedronGeometry(0.035), '#ffffff', at(i + 0.5, 1.08, h + 0.09));
  }
  return b.done();
}
function beamGeometry() { // 上から差す光。足し算で光らせるので、黒＝見えない
  const pos = [], col = [], lit = C('#9ffff0'), dim = C('#1d6f74'), put = (p, c, k) => { pos.push(...p); col.push(c.r * k, c.g * k, c.b * k); };
  const cone = (x, z, r0, r1, k, n) => {
    for (let i = 0; i < n; i++) {
      const q = k * (i % 2 ? 1 : 0.55), rows = [[0, r0, dim, 0.3], [13, (r0 + r1) / 2, lit, 1], [30, r1, lit, 0]]; // 高さ・半径・色・明るさ。上の端は空へ溶かす
      const p = (e, [y, r]) => [x * (1 - y / 40) + Math.cos((e / n) * TAU) * r, y, z + Math.sin((e / n) * TAU) * r];
      for (let h = 0; h < 2; h++) for (const [e, o] of [[i, 0], [i + 1, 0], [i + 1, 1], [i, 0], [i + 1, 1], [i, 1]]) { const w = rows[h + o]; put(p(e, w), w[2], q * w[3]); }
    }
  };
  cone(0, 0, 4.6, 2.6, 0.13, 14); cone(0, 0, 2.6, 1.5, 0.1, 10); cone(-6, -3, 1.3, 0.6, 0.12, 6); cone(6.4, -2, 1.5, 0.7, 0.12, 6);
  for (let i = 0; i < 18; i++) for (const [j, r] of [[0, 0], [i, 4.8], [i + 1, 4.8]]) put([Math.cos((j / 18) * TAU) * r, 0.1, Math.sin((j / 18) * TAU) * r], lit, r ? 0 : 0.35); // 床の明るい輪
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
const SNOW = C('#f2fffd'), SNOW2 = C('#b4f3ee'), GOLD = C('#ffe06a'), GOLD2 = C('#ffb92e');
// 上向きの矢印を作る泡の並び [x, y]
const ARROW = [...Array.from({ length: 5 }, (_, i) => [[-i * 0.62, -i * 0.62], [i * 0.62, -i * 0.62]]).flat().slice(1), [0, -0.8], [0, -1.6], [0, -2.4], [0, -3.2], [0, -4]];

export function createDiveView(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const paint = paintMaterial(0.35), lit = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false });
  const part = (geo, mat, order = 0) => { const m = new THREE.Mesh(geo, mat); m.renderOrder = order; m.frustumCulled = false; root.add(m); return m; };
  const water = whirlMaterial(), { uOpen, uTime } = water.userData.u;
  const whirl = part(new THREE.CircleGeometry(R * 1.32, 40).rotateX(-Math.PI / 2), water, 1);
  const buoy = part(buoyGeometry(), paint), down = part(downGeometry(), lit, 3), crown = part(crownGeometry(), paintMaterial(0.5, { transparent: true, opacity: 0.8 }), 3);
  const ring = part(new THREE.RingGeometry(0.8, 1, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: WHITE, transparent: true, depthWrite: false }), 2);
  const beam = part(beamGeometry(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), 2);

  // 粒：水しぶき（白い角ばった粒）と、泡（ふちだけ光る玉）
  const many = (geo, mat, n, order) => { const m = new THREE.InstancedMesh(geo, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; m.renderOrder = order; root.add(m); return { m, n: 0 }; };
  const dropMat = new THREE.MeshStandardMaterial({ color: SNOW, emissive: SNOW2, emissiveIntensity: 0.55, roughness: 0.4 });
  const bubbleMat = new THREE.MeshStandardMaterial({ color: '#dffffb', emissive: '#8ff5ea', emissiveIntensity: 0.55, roughness: 0.2, transparent: true, depthWrite: false });
  bubbleMat.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float rim = 1.0 - abs( dot( normalize( vNormal ), normalize( vViewPosition ) ) );
    diffuseColor.a *= 0.16 + 0.84 * smoothstep( 0.3, 0.75, rim );\n#include <opaque_fragment>`); };
  bubbleMat.customProgramCacheKey = () => 'bubble';
  const bead = new THREE.IcosahedronGeometry(1, 0); bead.setAttribute('normal', bead.attributes.position.clone()); // 氷に見えないよう、丸い陰に
  const drops = many(bead, dropMat, 230, 0), bubbles = many(new THREE.IcosahedronGeometry(1, 1), bubbleMat, 110, 4), arrows = many(chevronGeometry(), lit, 5, 2);
  const S = seeds(230), m4 = new THREE.Matrix4(), pos = new THREE.Vector3(), rot = new THREE.Quaternion(), size = new THREE.Vector3(), turn = new THREE.Euler();
  const put = (set, x, y, z, s, ry = 0, tall = 1, deep = 1) => {
    if (s < 0.01 || set.n >= set.m.instanceMatrix.count) return;
    set.m.setMatrixAt(set.n++, m4.compose(pos.set(x, y, z), rot.setFromEuler(turn.set(0, ry, 0)), size.set(s, s * tall, s * deep)));
  };
  const all = [whirl, buoy, down, crown, ring, beam], sets = [drops, bubbles, arrows];
  const clear = () => { for (const m of all) m.visible = false; for (const s of sets) { s.n = 0; s.m.visible = false; } };
  const flush = () => { for (const s of sets) { s.m.count = s.n; s.m.visible = s.n > 0; if (s.n) s.m.instanceMatrix.needsUpdate = true; } };
  let now0 = null, seen = 0, out = null; // 見ている run・数えた近道の数・飛び出した渦

  function mouth(run, g, now) { // 川の上の渦
    const { t } = run, d = g.d - run.dist(), x = DIVE.mouth, z = -d, s = g.boom ? t - g.boom : -1, open = smooth(s / 1.5);
    whirl.visible = true; whirl.position.set(x, 0.07, z); uOpen.value = open; uTime.value = now % 1000;
    // 浮き：巻き始めると、回りながら吸い込まれる
    const sink = smooth((s - 2.3) / 0.9), rr = R * 0.95 * smooth(s / 0.9) * (1 - sink), a = 1.6 - Math.max(0, s) * 2.6 - sink * 3, big = 1.1 + Math.max(0, d) / 130; // 遠いうちは大きめ
    buoy.visible = sink < 0.98; buoy.scale.setScalar(big * (1 - sink * 0.75));
    buoy.position.set(x + Math.cos(a) * rr, Math.sin(now * 2.1) * 0.1 - sink * 1.5, z + Math.sin(a) * rr);
    buoy.rotation.set(0, sink * 9 + Math.sin(now * 0.9) * 0.22, Math.sin(now * 1.7) * 0.07 + sink * 0.35);
    if (s < 0) return;
    for (let i = 0; i < 62; i++) { // ふちを回る泡のかたまり
      const [p, q, r, w] = S[i], k = (p + now * (0.22 + r * 0.1)) % 1, rr = R * (1.12 - k * 0.3), a = q * TAU - k * 5.5 - now * 1.1;
      put(drops, x + Math.cos(a) * rr, 0.1 + w * 0.5 * Math.sin(k * Math.PI), z + Math.sin(a) * rr, (0.2 + w * 0.4) * Math.sin(k * Math.PI) * open * (1 + Math.max(0, d) / 120), a, 0.8);
    }
    if (s < 1.1) for (let i = 62; i < 120; i++) { // 巻き始めの水柱
      const [p, q, r, w] = S[i], v = 7 + w * 9, y = v * s - 11 * s * s, a = q * TAU, rr = 0.6 + s * (1.5 + r * 5);
      if (y > -0.2) put(drops, x + Math.cos(a) * rr, y, z + Math.sin(a) * rr, 0.14 + p * 0.34, a, 1.4);
    }
    if (run.taking || t > g.tE) return;
    down.visible = true; down.position.set(x, 3.6 + Math.abs(Math.sin(now * 6)) * 0.8, z); down.rotation.y = Math.sin(now * 3) * 0.45; down.scale.setScalar(open * (1 + Math.max(0, d) / 110));
    for (let i = 0; i < 5; i++) { // 右の車線から渦へ
      const k = (i / 5 + now * 0.8) % 1, side = x - 3.4, e = clamp((k - 0.25) / 0.75);
      put(arrows, 3.4 + side * 0.82 * e * e * (3 - 2 * e), 0.16, z + 33 - k * 31, 1.25 * Math.min(1, k * 8, (1 - k) * 8) * open, -Math.atan2(side * 0.82 * 6 * e * (1 - e), 31) * 1.25, 1, 2);
    }
  }
  function sucked(run, now) { // 船のまわりを回りながら上がる水と泡
    const k = run.leaping, power = 0.25 + 0.75 * k * k, { x } = run, y = Math.max(run.y, -1.2);
    for (let i = 120; i < 230; i++) {
      const [p, q, r, w] = S[i], u = (p + now * (1.1 + r * 0.7)) % 1, a = q * TAU - u * 5 - now * 5, rr = (1.9 + r * 1.1) * (1 + u * 0.5 * power);
      if (w < power) put(drops, x + Math.cos(a) * rr, y - 0.3 + u * (1.4 + 3.6 * power), Math.sin(a) * rr * 1.25, (0.05 + r * r * 0.17) * (1 - u * 0.7) * (0.6 + power * 0.6), a, 1.3);
    }
    for (let i = 0; i < 60; i++) {
      const [p, q, r, w] = S[i], u = (p + now * 0.9) % 1, a = q * TAU - u * 4 - now * 4;
      if (w < power) put(bubbles, x + Math.cos(a) * (1.7 + r), y + u * 3 * power, Math.sin(a) * (2.2 + r), (0.14 + r * 0.26) * Math.sin(u * Math.PI), a);
    }
    ring.visible = true; ring.position.set(x, 0.13, 0); ring.scale.setScalar(2.2 + ((now * 1.6) % 1) * 2.4); ring.material.opacity = (1 - ((now * 1.6) % 1)) * 0.8 * power;
  }
  function under(run, now) {
    const { inside, t } = run, s = t - inside.t0, left = inside.t1 - t;
    if (s < 1.25) for (let i = 0; i < 110; i++) { // 入った直後：泡が上と後ろへ散る
      const [p, q, r, w] = S[i], u = s / (0.7 + w * 0.55), a = q * TAU, rr = 1 + u * (1.2 + r * 3.4);
      if (u < 1) put(bubbles, run.x + Math.cos(a) * rr + Math.sin(now * 7 + i) * 0.12, 0.4 + p * 1.2 + u * (1.5 + w * 5), Math.sin(a) * rr * 1.3 + u * 2 - 0.5, (0.14 + r * r * 0.5) * (1 - u ** 3), 0);
    }
    if (left > 2.5) return;
    const z = -(run.dist(inside.t1) - run.dist()), on = smooth((2.5 - left) / 0.5);
    beam.visible = true; beam.position.set(0, 0, z); beam.rotation.y = now * 0.25; beam.material.opacity = on * (0.34 + 0.05 * Math.sin(now * 4)) * Math.min(1, Math.max(0, (-z - 6) / 40)); // 近づいたら消す（縁が四角く見えるため）
    const lift = (now * 1.5) % 1, hop = Math.sin(lift * Math.PI);
    for (const [ax, ay] of ARROW) put(drops, ax * 1.15, 7 + ay * 1.05 + hop * 0.9, z + 5.2, 0.45 * on * smooth((-z - 16) / 22), now * 2 + ax); // 近づいたら消して、潜水艦を隠さない
    for (let i = 0; i < 46; i++) { // 光の中を昇る泡
      const [p, q, r, w] = S[i], u = (p + now * (0.3 + r * 0.35)) % 1, a = q * TAU + u * 2, rr = 1.4 + r * 3.2;
      put(bubbles, Math.cos(a) * rr, u * 13, z + Math.sin(a) * rr, (0.14 + w * 0.32) * on * Math.min(1, (1 - u) * 5), 0);
    }
  }
  function burst(run, g) { // 飛び出した場所に残る水柱と、船について飛ぶしぶき
    const s = run.t - g.tB, gone = run.dist() - run.dist(g.tB);
    if (s < 0 || s > 1.2) return;
    const grow = 1 - (1 - clamp(s / 0.28)) ** 3, fall = smooth((s - 0.3) / 0.6);
    crown.visible = fall < 1; crown.position.set(run.x, -0.1, gone - 4); crown.scale.set(2.4 + grow * 2.4 + fall, (0.6 + grow * 2.7) * (1 - fall) + 0.01, 2.4 + grow * 2.4 + fall);
    ring.visible = true; ring.position.set(run.x, 0.13, gone - 3); ring.scale.setScalar(3 + s * 11); ring.material.opacity = 0.9 * (1 - s / 1.2);
    for (let i = 0; i < 170; i++) {
      const [p, q, r, w] = S[i], follow = i % 2 ? 0.55 + r * 0.4 : r * 0.25, v = 5 + w * 10, y = v * s - 10 * s * s, a = q * TAU, rr = 1.6 + s * (2 + p * 6);
      const z = gone * (1 - follow) - 2 + Math.sin(a) * rr;
      if (y > -0.3) put(drops, run.x + Math.cos(a) * rr, y, z, (0.06 + p * p * 0.26) * (1 - s * 0.5) * clamp((7 - z) / 7), a, 1.35); // カメラの前では小さく
    }
  }

  return {
    hide() { root.visible = false; now0 = out = null; },
    warm(draw) {
      const was = root.visible;
      root.visible = true; for (const m of all) m.visible = true;
      for (const s of sets) { s.n = 0; put(s, 0, 1, -20, 1); }
      flush(); draw(); clear(); root.visible = was;
    },
    sync(run, now) {
      clear(); root.visible = !!run;
      if (!run) return;
      if (now0 !== run) { now0 = run; seen = 0; out = null; }
      if ((run.cuts || 0) > seen) { seen = run.cuts; out = run.gates.filter((g) => g.tB <= run.t + 1e-6).at(-1) || null; }
      dropMat.color.copy(run.inside ? GOLD : SNOW); dropMat.emissive.copy(run.inside ? GOLD2 : SNOW2); // 海の中の粒は、出口の矢印だけ
      if (run.inside) under(run, now);
      else {
        const at = run.dist();
        const g = run.gates?.find((q) => q.d - at < FAR && q.d - at > -18);
        if (g) mouth(run, g, now);
        if (run.taking) sucked(run, now);
        if (out) burst(run, out);
      }
      flush();
      root.visible = sets.some((s) => s.n) || all.some((m) => m.visible);
    },
  };
}
