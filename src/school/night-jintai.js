import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { builder } from '../builder.js';
import { arc, ball, box, disc, loft, stroke, tube } from './kid.js';

// 七不思議「走る人体模型」：理科室の人体模型と、相棒の骨格標本が、本気のフォームで走ってくる。ルールは school-run.js（sets の kind が jintai）。
// 前半は、骨つきの人形をまとめて描く道具（二宮金次郎 night-kinjiro.js でも使う）。後半が、2体の形と動き。
const { sin, cos, abs, max, min, hypot, atan2, acos, PI } = Math, TAU = PI * 2;
export const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), ease = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
export const hash = (a, b) => { let h = Math.imul(a + 7, 374761393) ^ Math.imul(b + 91, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

// ---- 人形をまとめて描く道具 ----
// 骨の向きは、1体を1行にした絵（DataTexture）で渡す。何体いても、骨が何本あっても、描画は1回
/** define の中で part(名前, 親, [x,y,z], (b) => …, 散る?) を並べる。b(光) がその明るさの builder。光 1 = 自分で光る、0 = 光らない。散る = smash で別々に飛ぶ部品 */
export function troupe(scene, MAX, define, { rim = '#8fb0ff', rimPower = 0.5, glow = 0.16, keep = 0.3, roughness = 0.45, matte = 1 } = {}) {
  const bones = [], geos = [], index = {};
  define((name, parent, at, draw, loose = false) => {
    const i = index[name] = bones.length, used = {};
    bones.push({ name, up: parent ? index[parent] : -1, home: new THREE.Vector3(...at), loose, r: new THREE.Euler(), p: new THREE.Vector3(), q: new THREE.Quaternion(), aim: false, s: new THREE.Vector3(1, 1, 1), fixed: new THREE.Matrix4(), out: new THREE.Matrix4() });
    draw?.((lit = 0) => (used[lit] ??= builder()));
    for (const k in used) { const g = used[k].done(), n = g.attributes.position.count, a = new Float32Array(n * 2); for (let j = 0; j < n; j++) { a[j * 2] = i; a[j * 2 + 1] = +k; } g.setAttribute('bone', new THREE.BufferAttribute(a, 2)); geos.push(g); }
  });
  const geo = mergeGeometries(geos), N = bones.length, data = new Float32Array(N * 3 * 4 * MAX), tex = new THREE.DataTexture(data, N * 3, MAX, THREE.RGBAFormat, THREE.FloatType);
  tex.needsUpdate = true;
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness });
  const put = (s, k, more, before = '') => { if (!s.includes(k)) throw new Error(`three の ${k} が無い`); return s.replace(k, `${before}${k}\n${more}`); };
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uBones: { value: tex }, uRim: { value: new THREE.Color(rim).multiplyScalar(rimPower) } });
    s.vertexShader = put(put(s.vertexShader, '#include <common>', 'uniform highp sampler2D uBones; attribute vec2 bone; varying float vLit;'),
      '#include <begin_vertex>', `{ int bx = int( bone.x + 0.5 ) * 3; vec4 bp = vec4( position, 1.0 ); vLit = bone.y;
        transformed = vec3( dot( texelFetch( uBones, ivec2( bx, gl_InstanceID ), 0 ), bp ), dot( texelFetch( uBones, ivec2( bx + 1, gl_InstanceID ), 0 ), bp ), dot( texelFetch( uBones, ivec2( bx + 2, gl_InstanceID ), 0 ), bp ) ); }`);
    s.fragmentShader = put(put(put(s.fragmentShader, '#include <common>', 'uniform vec3 uRim; varying float vLit;'),
      '#include <emissivemap_fragment>', `{ float edge = 1.0 - abs( dot( normalize( normal ), normalize( vViewPosition ) ) );
        totalEmissiveRadiance += vColor.rgb * mix( ${glow.toFixed(3)}, 1.0, vLit ) + uRim * edge * edge * ( 1.0 - vLit ); diffuseColor.rgb *= ${matte.toFixed(2)} * ( 1.0 - 0.75 * vLit ); }`),
      '#include <fog_fragment>', `gl_FragColor.rgb = mix( gl_FragColor.rgb, nearColor, mix( ${keep.toFixed(2)}, 0.9, vLit ) );`, 'vec3 nearColor = gl_FragColor.rgb;\n'); // 遠くの闇にも沈まない
  };
  mat.customProgramCacheKey = () => `troupe${glow}/${keep}/${matte}`;
  const mesh = new THREE.InstancedMesh(geo, mat, MAX), I = new THREE.Matrix4(); for (let i = 0; i < MAX; i++) mesh.setMatrixAt(i, I);
  mesh.frustumCulled = false; mesh.count = 0; scene.add(mesh);
  const J = {}; for (const b of bones) J[b.name] = b;
  const root = new THREE.Matrix4(), local = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(), A = new THREE.Vector3(), B = new THREE.Vector3(), R = new THREE.Quaternion();
  return {
    mesh, J, tris: geo.attributes.position.count / 3,
    begin() { mesh.count = 0; },
    flush() { tex.needsUpdate = mesh.count > 0; mesh.visible = mesh.count > 0; },
    /** 姿勢を元へ戻す */
    rest() { for (const b of bones) { b.r.set(0, 0, 0); b.p.set(0, 0, 0); b.s.set(1, 1, 1); b.aim = false; } },
    hide(...names) { for (const n of names) J[n].s.setScalar(0); },
    /** 腕（2本の骨）の先を、親の骨から見た (x,y,z) へのばす */
    reach(arm, fore, a, b, x, y, z) {
      B.set(x, y, z).sub(J[arm].home); const d = clamp(B.length(), abs(a - b) + 0.02, a + b - 0.01), e = PI - acos(clamp((a * a + b * b - d * d) / (2 * a * b), -1, 1));
      A.set(0, -a - b * cos(e), b * sin(e)).normalize(); J[arm].q.setFromUnitVectors(A, B.normalize()); J[arm].aim = true; J[fore].r.set(-e, 0, 0);
    },
    /** いまの姿勢の1体を置く。fling(骨, 番号, P, E) があれば、散る部品の場所 P と回転 E を書きかえる */
    stamp(x, y, z, ry = 0, rz = 0, size = 1, fling = null, rx = 0) {
      const n = mesh.count; if (n >= MAX) return; mesh.count++;
      root.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.setScalar(size));
      for (let i = 0; i < N; i++) {
        const b = bones[i], up = b.up < 0 ? null : bones[b.up];
        local.compose(P.copy(b.home).add(b.p), b.aim ? b.q : Q.setFromEuler(b.r), b.s);
        b.fixed.multiplyMatrices(up ? up.fixed : root, local);
        if (!fling) b.out.copy(b.fixed);
        else if (b.loose || !up) { b.fixed.decompose(P, Q, S); E.set(0, 0, 0); fling(b, i, P, E, S); b.out.compose(P, R.setFromEuler(E).multiply(Q), S); }
        else b.out.multiplyMatrices(up.out, local);
        const m = b.out.elements, o = (n * N + i) * 12; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) data[o + r * 4 + c] = m[c * 4 + r];
      }
    },
  };
}
/** ぼんやりした光の玉。床にも、体の後ろにも置く。glow(x, y, z, 幅, 高さ, 色, 濃さ, 床に寝かせる?) */
export function halos(scene, MAX) {
  const pos = [], col = [], n = 14, ring = [[0, 1], [0.3, 0.62], [0.62, 0.2], [1, 0]];
  for (let k = 0; k < n; k++) for (let i = 0; i < 3; i++) { const p = (q, j) => { const a = (j / n) * TAU; pos.push(cos(a) * ring[q][0] * 0.5, sin(a) * ring[q][0] * 0.5, 0); const c = ring[q][1]; col.push(c, c, c); }; p(i, k); p(i + 1, k); p(i + 1, k + 1); p(i, k); p(i + 1, k + 1); p(i, k + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide }), MAX);
  const m = new THREE.Matrix4(), P = new THREE.Vector3(), S = new THREE.Vector3(), up = new THREE.Quaternion(), flat = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -PI / 2), C = new THREE.Color();
  mesh.setColorAt(0, C); mesh.frustumCulled = false; mesh.count = 0; scene.add(mesh);
  return {
    mesh, begin() { mesh.count = 0; },
    glow(x, y, z, w, h, color, k, lie = false) { const i = mesh.count; if (i >= MAX || k <= 0.003) return; mesh.count++; mesh.setMatrixAt(i, m.compose(P.set(x, y, z), lie ? flat : up, S.set(w, h, 1))); mesh.setColorAt(i, C.copy(color).multiplyScalar(k)); },
    flush() { mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true; mesh.visible = mesh.count > 0; },
  };
}
/** 奥の闇から、だんだん現れる */
export const appear = (d) => ease((172 - d) / 26);

// ---- 形 ----
const HIP = 0.86, LEG = 0.4, SHIN = 0.4, ARM = 0.34, FORE = 0.34, NECK = 0.74, SH = 0.64; // 腰の高さ・もも・すね・上腕・前腕・首・肩
const SKIN = '#f6bd8e', SKIN2 = '#e5a273', RED = '#f0453a', RED2 = '#ff7d6a', CREAM = '#ffeccb', PINK = '#ff8fb4', BLUE = '#3f9dff', YEL = '#ffd02e', INK = '#1a1620', HAIR = '#33303e';
const stud = (b, c, x, y, z, r = 0.05) => b.add(new THREE.CylinderGeometry(r, r, 0.05, 6), c, [x, y, z], [PI / 2, 0, 0]); // ブロックのぽっち

/** 人体模型。左（画面の左）半分は肌色の人形、右半分は塗り分けた教材。前は +Z */
function model(part) {
  part('root', null, [0, 0, 0]);
  part('hips', 'root', [0, HIP, 0], (b) => { loft(b(), (i, k) => (k % 2 ? CREAM : '#eed3a6'), [[-0.14, 0.34, 0.3], [-0.04, 0.58, 0.4], [0.07, 0.6, 0.42]]); for (const s of [-1, 1]) stud(b(), '#9aa4b4', s * 0.2, -0.02, 0.2, 0.05); }, true);
  part('torso', 'hips', [0, 0.08, 0], (b) => {
    loft(b(), (i, k) => (k % 2 ? SKIN : SKIN2), [[0, 0.3, 0.42, 0, -0.15], [0.3, 0.36, 0.46, 0, -0.18], [0.58, 0.44, 0.46, 0, -0.22], [0.7, 0.26, 0.34, 0, -0.13]]);
    loft(b(), (i, k) => ((i + k) % 2 ? RED : RED2), [[0, 0.3, 0.42, 0, 0.15], [0.15, 0.33, 0.44, 0, 0.165], [0.3, 0.36, 0.46, 0, 0.18], [0.44, 0.41, 0.46, 0, 0.205], [0.58, 0.44, 0.46, 0, 0.22], [0.7, 0.26, 0.34, 0, 0.13]]);
    // 前の窓：白いふちの箱に、ブロックの部品がはまっている
    box(b(), '#5a2b52', 0.5, 0.56, 0.04, 0.02, 0.34, 0.235);
    for (const s of [-1, 1]) { box(b(0.25), CREAM, 0.05, 0.64, 0.1, 0.02 + s * 0.27, 0.34, 0.25); box(b(0.25), CREAM, 0.58, 0.05, 0.1, 0.02, 0.34 + s * 0.3, 0.25); }
    tube(b(), CREAM, 0.1, 0.1, 0.66, NECK + 0.06);
  }, true);
  const organ = (name, at, draw) => part(name, 'torso', at, draw, true);
  organ('lungs', [0.02, 0.5, 0.29], (b) => { for (const s of [-1, 1]) { loft(b(0.3), (i, k) => (k % 2 ? PINK : '#ff6f9c'), [[-0.11, 0.2, 0.14, 0, s * 0.125], [0.02, 0.2, 0.14, 0, s * 0.125], [0.12, 0.12, 0.1, 0, s * 0.11]]); stud(b(0.3), PINK, s * 0.125, -0.02, 0.09); } });
  organ('heart', [0.03, 0.4, 0.37], (b) => { const g = b(0.55); for (const s of [-1, 1]) ball(g, '#ff2338', s * 0.055, 0.03, 0, 0.085, 0.085, 0.08, [6, 4]); g.add(new THREE.ConeGeometry(0.125, 0.18, 6), '#ff2338', [0, -0.08, 0], [PI, 0, 0], [1, 1, 0.65]); tube(b(0.3), BLUE, 0.03, 0.03, 0.08, 0.18, 0.03, 0, 5); box(b(0.8), '#ffffff', 0.04, 0.05, 0.02, -0.06, 0.05, 0.075); });
  organ('liver', [-0.08, 0.27, 0.3], (b) => { loft(b(0.3), (i, k) => (k % 2 ? '#ff8a2b' : '#e86f16'), [[-0.07, 0.16, 0.13], [0.05, 0.28, 0.15]]); stud(b(0.3), '#ff8a2b', -0.05, 0, 0.09); stud(b(0.3), '#ff8a2b', 0.05, 0, 0.09); });
  organ('tummy', [0.15, 0.26, 0.31], (b) => { loft(b(0.3), (i, k) => (k % 2 ? YEL : '#eab308'), [[-0.08, 0.16, 0.13], [0.0, 0.2, 0.15], [0.07, 0.12, 0.12]]); stud(b(0.3), YEL, 0, -0.01, 0.1); });
  organ('gut', [0.02, 0.12, 0.3], (b) => { for (let i = 0; i < 3; i++) box(b(0.3), i % 2 ? '#7cc0ff' : BLUE, 0.42 - i * 0.05, 0.055, 0.12, (i % 2 ? 1 : -1) * 0.02, 0.055 - i * 0.055, 0.01 * i); });
  part('head', 'torso', [0, NECK, 0.02], (b) => {
    const ring = (s) => [[0, 0.2, 0.42, 0.02, s * 0.1], [0.12, 0.37, 0.66, 0, s * 0.185], [0.42, 0.41, 0.7, 0, s * 0.205], [0.6, 0.34, 0.6, -0.01, s * 0.17], [0.68, 0.18, 0.36, -0.01, s * 0.09]];
    loft(b(), (i, k) => (i === 0 ? SKIN2 : k % 2 ? SKIN : '#eeb083'), ring(-1)); loft(b(), (i, k) => ((i + k) % 2 ? RED : RED2), ring(1));
    box(b(0.3), CREAM, 0.03, 0.62, 0.72, 0, 0.35, 0.005); // まん中の継ぎ目
    // 肌色の側：きっちり分けた髪・ねむそうな目・耳
    loft(b(), (i, k) => (k % 2 ? HAIR : '#454150'), [[0.34, 0.24, 0.42, -0.17, -0.25], [0.5, 0.42, 0.6, -0.06, -0.215], [0.66, 0.36, 0.56, -0.03, -0.185], [0.73, 0.2, 0.36, -0.03, -0.11]]);
    disc(b(0.5), '#ffffff', -0.19, 0.34, 0.345, 0.1, 0.1, 0.02, 1); disc(b(), INK, -0.18, 0.325, 0.37, 0.045, 0.055, 0.01, 1, 6); box(b(), SKIN2, 0.22, 0.07, 0.05, -0.19, 0.405, 0.36); box(b(), HAIR, 0.2, 0.04, 0.04, -0.19, 0.48, 0.36, [0, 0, 0.16]);
    ball(b(), SKIN2, -0.41, 0.3, 0, 0.06, 0.1, 0.08, [5, 4]); box(b(), SKIN2, 0.07, 0.09, 0.1, -0.025, 0.25, 0.37);
    // 教材の側：白いすじ・むき出しの白い歯（板のおもちゃ）・目のくぼみ
    for (const [y, r] of [[0.52, 0.25], [0.2, -0.3]]) box(b(0.2), CREAM, 0.26, 0.03, 0.03, 0.2, y, 0.345, [0, 0, r]);
    disc(b(), '#5a2b52', 0.19, 0.35, 0.34, 0.15, 0.15, 0.015, 1);
    stroke(b(), '#8c2a2f', arc(-0.02, 0.17, 0.17, 0.07, PI, PI * 1.5, 4), 0.035, 0.365);
    box(b(), '#5a2b52', 0.24, 0.11, 0.02, 0.12, 0.11, 0.33); for (let i = 0; i < 4; i++) box(b(0.5), '#ffffff', 0.05, 0.08, 0.03, 0.035 + i * 0.056, 0.11, 0.345);
  }, true);
  part('eye', 'head', [0.19, 0.35, 0.36], (b) => { tube(b(0.2), '#ff9a8a', 0.03, 0.03, -0.01, 0.01); ball(b(0.85), '#ffffff', 0, 0, 0.1, 0.155, 0.155, 0.155, [9, 7]); disc(b(0.6), BLUE, 0, 0, 0.235, 0.085, 0.085, 0.022, 1, 8); disc(b(), INK, 0, 0, 0.258, 0.045, 0.045, 0.01, 1, 6); disc(b(1), '#ffffff', 0.035, 0.04, 0.265, 0.018, 0.018, 0.006, 1, 5); }, true);
  part('spring', 'head', [0.19, 0.35, 0.34], (b) => { for (let i = 0; i < 5; i++) b(0.35).add(new THREE.TorusGeometry(0.055, 0.014, 3, 7), i % 2 ? YEL : '#ffb52e', [0, 0, 0.1 + i * 0.2]); }); // 目がのびるばね。z = 1 が長さ1m
  part('brain', 'head', [0.16, 0.62, -0.02], (b) => { for (const [x, z] of [[-0.06, 0.1], [0.07, 0.09], [-0.05, -0.08], [0.08, -0.09]]) ball(b(0.3), x < 0 ? PINK : '#ff78a6', x, 0.03, z, 0.11, 0.1, 0.12, [6, 4]); b(0.3).add(new THREE.CylinderGeometry(0.05, 0.05, 0.06, 6), PINK, [0, 0.14, 0]); }, true);
  for (const s of [-1, 1]) {
    const n = s < 0 ? 'L' : 'R', T = s > 0, c0 = T ? RED : SKIN, c1 = T ? RED2 : SKIN2, two = (f) => (f % 4 < 2 ? c0 : c1);
    const limb = (b, r0, r1, L) => { tube(b(), two, r1, r0, -L, 0.02); if (T) { box(b(0.3), BLUE, 0.03, L * 0.8, 0.03, 0.03, -L / 2, r0 - 0.005); box(b(0.3), YEL, 0.025, L * 0.7, 0.03, -0.035, -L / 2, r0 - 0.005); } };
    part('arm' + n, 'torso', [s * 0.47, SH, 0], (b) => { ball(b(0.15), CREAM, 0, 0, 0, 0.125, 0.125, 0.125, [7, 5]); limb(b, 0.1, 0.085, ARM); }, true);
    part('fore' + n, 'arm' + n, [0, -ARM, 0], (b) => { ball(b(0.15), CREAM, 0, 0, 0, 0.095, 0.095, 0.095, [6, 4]); limb(b, 0.085, 0.07, FORE - 0.06); ball(b(), c0, 0, -FORE - 0.02, 0, 0.1, 0.12, 0.075, [6, 4]); box(b(), c1, 0.05, 0.11, 0.05, -s * 0.09, -FORE + 0.02, 0.03, [0, 0, -s * 0.5]); }, true);
    part('leg' + n, 'hips', [s * 0.17, -0.06, 0], (b) => { ball(b(0.15), CREAM, 0, 0, 0, 0.13, 0.13, 0.13, [7, 5]); limb(b, 0.13, 0.1, LEG); }, true);
    part('shin' + n, 'leg' + n, [0, -LEG, 0], (b) => { ball(b(0.15), CREAM, 0, 0, 0, 0.11, 0.11, 0.11, [6, 4]); limb(b, 0.1, 0.075, SHIN - 0.04); loft(b(), (i, k) => (k % 2 ? c0 : c1), [[-SHIN - 0.06, 0.2, 0.36, 0.07], [-SHIN + 0.02, 0.17, 0.26, 0.04]], 0.24); }, true);
  }
  part('stand', 'shinR', [0, -SHIN - 0.08, 0.02], (b) => { // 理科室の台座。足に付けたまま走る
    b().add(new THREE.CylinderGeometry(0.4, 0.46, 0.11, 10), (f) => (f % 4 < 2 ? '#9a6236' : '#7d4c28'), [0, -0.05, 0]); b(0.35).add(new THREE.CylinderGeometry(0.405, 0.405, 0.02, 10), '#d99a55', [0, 0.01, 0]);
    box(b(0.5), CREAM, 0.34, 0.07, 0.02, 0, -0.045, 0.43, [-0.3, 0, 0]); tube(b(0.15), '#8d97a8', 0.03, 0.03, 0, 0.6, 0, -0.22, 5); });
}
/** 骨格標本。頭のてっぺんに、つるすための輪。骨は暗闇でうっすら青緑 */
function bonesOf(part) {
  const W = '#d9fff0', W2 = '#a4ecd6', G = 0.42, D = '#0b2a2e', c = (f) => (f % 4 < 2 ? W : W2);
  const shaft = (b, L, r = 0.045) => { tube(b(G), c, r, r, -L, 0, 0, 0, 5); for (const y of [0, -L]) for (const s of [-1, 1]) ball(b(G), W, s * r * 0.9, y, 0, r * 1.35, r * 1.2, r * 1.35, [5, 3]); };
  part('root', null, [0, 0, 0]);
  part('hips', 'root', [0, HIP, 0], (b) => { for (const s of [-1, 1]) { disc(b(G), W, s * 0.15, 0.02, 0.05, 0.16, 0.13, 0.05, 1, 7); disc(b(G), W2, s * 0.15, 0.02, 0.05, 0.16, 0.13, 0.05, -1, 7); disc(b(), D, s * 0.13, -0.02, 0.1, 0.05, 0.05, 0.01, 1, 6); } box(b(G), W2, 0.12, 0.18, 0.12, 0, 0, 0); }, true);
  part('torso', 'hips', [0, 0.08, 0], (b) => {
    for (let i = 0; i < 5; i++) box(b(G), i % 2 ? W : W2, 0.11 - i * 0.005, 0.085, 0.11, 0, 0.04 + i * 0.135, -0.1);
    for (let i = 0; i < 4; i++) { const y = 0.28 + i * 0.115, w = [0.25, 0.3, 0.31, 0.25][i], z = 0.19 - abs(i - 1.5) * 0.02, C = i % 2 ? W : W2;
      for (const s of [-1, 1]) { box(b(G), C, 0.05, 0.055, 0.3, s * w, y, 0.01, [0.14, 0, 0]); box(b(G), C, w - 0.04, 0.055, 0.045, s * (w / 2 + 0.03), y - 0.03, z, [0, -s * 0.18, -s * 0.12]); box(b(G), W2, w, 0.05, 0.045, s * w / 2, y + 0.03, -0.14); } }
    box(b(G), W, 0.09, 0.4, 0.05, 0, 0.44, 0.21); for (const s of [-1, 1]) box(b(G), W, 0.4, 0.05, 0.06, s * 0.22, 0.69, 0.08, [0, s * 0.15, s * 0.08]);
  }, true);
  part('neck', 'torso', [0, 0.68, -0.05], (b) => { for (let i = 0; i < 3; i++) box(b(G), i % 2 ? W2 : W, 0.1, 0.055, 0.1, 0, 0.02 + i * 0.07, 0); });
  part('head', 'torso', [0, NECK + 0.08, 0], (b) => {
    loft(b(G), (i, k) => (k % 2 ? W : W2), [[0.12, 0.44, 0.44, 0.04], [0.22, 0.66, 0.62, 0], [0.42, 0.74, 0.7, -0.01], [0.58, 0.58, 0.56, -0.02], [0.66, 0.28, 0.3, -0.02]], 0.28);
    for (const s of [-1, 1]) { disc(b(), D, s * 0.17, 0.32, 0.3, 0.135, 0.145, 0.03, 1, 8); ball(b(1), '#5dffe0', s * 0.16, 0.31, 0.335, 0.05, 0.05, 0.03, [6, 4]); }
    b().tri(new THREE.Color(D), [-0.045, 0.16, 0.335], [0.045, 0.16, 0.335], [0, 0.245, 0.335]);
    for (let i = 0; i < 5; i++) box(b(0.6), '#f6fffb', 0.062, 0.08, 0.05, (i - 2) * 0.072, 0.085, 0.24);
    b(0.3).add(new THREE.TorusGeometry(0.07, 0.016, 4, 8), '#ffd27a', [0, 0.74, 0]); tube(b(0.3), '#ffd27a', 0.03, 0.02, 0.65, 0.69, 0, 0, 5); // つるす輪
  }, true);
  part('jaw', 'head', [0, 0.14, -0.06], (b) => { box(b(G), W, 0.4, 0.07, 0.1, 0, -0.13, 0.26); for (const s of [-1, 1]) box(b(G), W2, 0.06, 0.13, 0.32, s * 0.2, -0.09, 0.11, [0.25, 0, 0]); for (let i = 0; i < 4; i++) box(b(0.6), '#f6fffb', 0.062, 0.06, 0.04, (i - 1.5) * 0.072, -0.075, 0.285); }, true);
  const hand = (b) => { box(b(G), W, 0.1, 0.07, 0.05, 0, -FORE - 0.02, 0); for (let i = 0; i < 3; i++) box(b(G), W2, 0.024, 0.12, 0.03, (i - 1) * 0.045, -FORE - 0.1, 0, [0, 0, (i - 1) * 0.22]); };
  for (const s of [-1, 1]) {
    const n = s < 0 ? 'L' : 'R';
    part('arm' + n, 'torso', [s * 0.42, 0.67, 0.02], (b) => shaft(b, ARM), true);
    part('fore' + n, 'arm' + n, [0, -ARM, 0], (b) => { for (const k of [-1, 1]) tube(b(G), c, 0.026, 0.026, -FORE, 0, k * 0.035, 0, 4); hand(b); }, true);
    part('leg' + n, 'hips', [s * 0.17, -0.06, 0.02], (b) => shaft(b, LEG, 0.055), true);
    part('shin' + n, 'leg' + n, [0, -LEG, 0], (b) => { shaft(b, SHIN - 0.03, 0.045); ball(b(G), W, 0, 0.01, 0.07, 0.055, 0.06, 0.03, [5, 3]); box(b(G), W2, 0.13, 0.06, 0.14, 0, -SHIN - 0.02, 0); for (let i = 0; i < 3; i++) box(b(G), W, 0.036, 0.05, 0.2, (i - 1) * 0.05, -SHIN - 0.03, 0.15, [0.1, (i - 1) * 0.12, 0]); }, true);
  }
  part('baton', 'foreR', [0, -FORE - 0.04, 0.02], (b) => { for (const k of [-1, 1]) tube(b(G), c, 0.026, 0.026, -0.1, FORE, k * 0.035, 0, 4); box(b(G), W, 0.1, 0.07, 0.05, 0, FORE + 0.02, 0); for (let i = 0; i < 4; i++) box(b(0.6), W, 0.026, 0.15, 0.03, (i - 1.5) * 0.045, FORE + 0.12, 0, [0, 0, -(i - 1.5) * 0.25]); }); // はずれた自分の腕
}

// ---- 動き ----
// 走り方：lean 前のめり・swing 足の振り・knee ひざの曲げ・hop 跳ぶ高さ・rate 1秒の回転・out ひじの開き
const FORMS = [
  { lean: 0.3, swing: 1.05, knee: 1.75, hop: 0.1, rate: 14, arm: 1.15, out: 0.14, elbow: 1.55 },  // 短距離の選手
  { lean: 0.02, swing: 1.0, knee: 2.0, hop: 0.2, rate: 12, arm: 1.3, out: 0.3, elbow: 1.35 },     // ももを高く上げる
  { lean: 0.55, swing: 1.15, knee: 1.5, hop: 0.06, rate: 16, arm: 0.9, out: 0.45, elbow: 1.7 },    // 頭からつっこむ
  { lean: 0.12, swing: 1.3, knee: 1.1, hop: 0.34, rate: 9.5, arm: 1.5, out: 0.5, elbow: 0.8 },     // 大またで跳ぶ
  { lean: -0.16, swing: 0.72, knee: 1.3, hop: 0.07, rate: 18, arm: 0.5, out: 1.0, elbow: 1.9 },    // あごを上げてドタバタ
];
const WARM = new THREE.Color('#ff7a4a'), MINT = new THREE.Color('#38f5cc');

export function createJintaiView(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const MAX = 20, M = troupe(root, MAX, model, { rim: '#9db6ff', rimPower: 0.45, glow: 0.36, keep: 0.45, roughness: 0.32 }), K = troupe(root, MAX, bonesOf, { rim: '#4dffd8', rimPower: 0.5, glow: 0.3, keep: 0.5 }), halo = halos(root, MAX * 4);
  let overAt = -1, seed = 0, age = 0, way = 1;
  /** ばらばらになった教材：ぽーんと飛んで、床で1回はねる */
  const fling = (b, i, P, E, S) => {
    const r = (k) => hash(seed * 31 + i, k), s = age, up = 2.5 + r(1) * 5.5, y = P.y + up * s - 9 * s * s;
    P.x = clamp(P.x + (way * (1.2 + r(2) * 4.2) + (r(3) - 0.5) * 5) * s, -6.2, 6.2); P.z -= (3 + r(4) * 12) * s; P.y = y > 0.12 ? y : 0.12 + min(0.7, (0.12 - y) * 0.45) * (1 - clamp(s - 0.7) * 2);
    E.set((r(5) - 0.5) * 22 * s, (r(6) - 0.5) * 16 * s, (r(7) - 0.5) * 22 * s); S.multiplyScalar(1 - ease((s - 0.85) / 0.25));
  };
  /** 走る。足が床に着くように、腰の高さを決める */
  function run1(T, F, w, stiff = 0) {
    const { J } = T, s = sin(w), c = cos(w), legs = [s, -s], knees = [c, -c]; let low = 0;
    for (let k = 0; k < 2; k++) {
      const n = k ? 'R' : 'L', a = -(0.28 + F.lean * 0.3 + legs[k] * F.swing), e = 0.2 + F.knee * max(0, knees[k]) ** 1.3 * (k ? 1 - stiff : 1);
      J['leg' + n].r.set(a, 0, (k ? 1 : -1) * (F.out > 0.9 ? 0.28 : 0.04)); J['shin' + n].r.x = e; low = max(low, LEG * cos(a) + SHIN * cos(a + e) + (k && stiff ? 0.2 : 0.08));
      J['arm' + n].r.set(F.lean * 0.5 + legs[k] * F.arm + 0.1, 0, (k ? 1 : -1) * F.out); J['fore' + n].r.x = -F.elbow - 0.35 * legs[k];
    }
    const y = low + 0.06 - HIP + F.hop * (1 - abs(s)) ;
    J.hips.p.y = y; J.hips.r.set(0, -s * 0.22, 0); J.torso.r.set(F.lean, s * 0.4, c * 0.05); J.head.r.set(-F.lean * 0.75, -s * 0.18, 0);
  }
  const lure = (T, a, b, x, y, z) => { T.reach('armL', 'foreL', ARM, FORE, x - 0.1 + a, y, z); T.reach('armR', 'foreR', ARM, FORE, x + 0.1 + b, y, z); };
  const turnTo = (dx, z) => clamp(atan2(dx, max(1.5, -z)), -1.1, 1.1);

  /** 人体模型。q = ぶつかるまでの秒数、look = 主人公のほうへの向き */
  function plastic(o, now, q, look, won) {
    const { J } = M, gag = Math.floor(hash(o.id, 3) * 4), F = FORMS[gag === 1 ? 4 : Math.floor(hash(o.id, 4) * 4)], w = now * F.rate + hash(o.id, 5) * 6, near = ease((0.55 - q) / 0.3), jig = sin(now * 31 + o.id);
    M.rest(); run1(M, F, w, gag === 1 ? 0.75 : 0);
    J.heart.s.setScalar(1 + 0.16 * max(0, sin(now * 14))); J.gut.p.y = 0.012 * jig; J.tummy.r.z = 0.12 * jig; J.liver.r.z = -0.1 * jig; J.brain.p.y = 0.05 * max(0, sin(w * 2 - 0.6)); J.brain.r.z = 0.12 * sin(w);
    // 飛び出た目：ばねのように遅れてゆれる。すれ違うときに、びよーんとのびて主人公を見る
    J.eye.p.set(0.02 * sin(w - 1), 0.05 * sin(w * 2 - 1), 0.05 + 0.05 * sin(w * 2) + 0.24 * near); J.eye.r.set(0.25 * sin(w * 2 - 1) * (1 - near) + 0.2 * near, look * near, 0); J.eye.s.setScalar(1.05 + 0.4 * near);
    J.spring.s.z = max(0.01, J.eye.p.z); J.spring.r.y = atan2(J.eye.p.x, J.eye.p.z);
    J.head.r.y += look * 0.8 * near; J.head.r.z = 0.22 * near * (look > 0 ? -1 : 1);
    if (gag !== 1) M.hide('stand');
    if (won) { const h = abs(sin(now * 9 + o.id)); J.hips.p.y = 0.35 * h; for (const n of ['L', 'R']) { const k = n === 'L' ? -1 : 1; J['leg' + n].r.set(-0.5 * h, 0, k * 0.25); J['shin' + n].r.x = 1.0 * h; J['arm' + n].r.set(0, 0, k * (2.6 + 0.3 * sin(now * 18))); J['fore' + n].r.x = -0.2; } J.torso.r.set(0, 0, 0.12 * sin(now * 9)); J.head.r.set(-0.1, look, 0.2 * sin(now * 9)); return; }
    if (gag === 0 || gag === 3) { // 部品が1つ外れて、あわててつかむ：宙に浮く → お手玉 → 胸にだく
      const name = gag === 0 ? 'heart' : 'tummy', b = J[name], p = clamp((1.5 - q) / 0.95), fly = sin(PI * min(1, p * 1.0)) ** 0.8, hold = ease((p - 0.9) / 0.1), on = ease(p / 0.12);
      if (p > 0) {
        const x = 0.16 * sin(p * 17) * (1 - hold), y = 0.62 * fly + 0.12 * abs(sin(p * 14)) * fly, z = 0.34 * fly + 0.14; b.p.set(x, y, z * on); b.r.set(p * 9 * (1 - hold), p * 7 * (1 - hold), 0); b.s.setScalar(1 + 0.75 * on);
        const g = 0.2 * sin(now * 26) * (1 - hold); lure(M, g, g, b.home.x + x, b.home.y + y - 0.1 - 0.14 * (1 - hold) * (1 + sin(now * 26)) / 2, b.home.z + z + 0.02); J.head.r.x = mix(J.head.r.x, -0.45 * fly + 0.15, on); J.eye.s.multiplyScalar(1 + 0.25 * fly);
      }
    } else if (gag === 2) { // 頭がぽんと外れて、両手で押さえる
      const p = clamp((1.45 - q) / 0.9), fly = sin(PI * p), on = ease(p / 0.15);
      if (p > 0) { J.head.p.set(0.07 * sin(p * 20) * fly, 0.34 * fly, 0.06 * fly); J.head.r.y += 1.1 * sin(p * TAU) * fly; J.head.r.z += 0.35 * sin(p * 15) * fly; const y = NECK + 0.3 + 0.34 * fly - 0.25 * (1 - p) * abs(sin(now * 20)); M.reach('armL', 'foreL', ARM, FORE, -0.44, y, 0.16); M.reach('armR', 'foreR', ARM, FORE, 0.44, y, 0.16); if (on < 1) { J.armL.aim = J.armR.aim = on > 0.5; } }
    }
  }
  /** 骨格標本。カタカタゆれて、頭は遅れてついてくる */
  function rattle(o, now, q, look, won) {
    const { J } = K, gag = Math.floor(hash(o.id, 3) * 3), F = FORMS[Math.floor(hash(o.id, 4) * 5)], w = now * F.rate + hash(o.id, 5) * 6, near = ease((0.55 - q) / 0.3), jig = (k) => sin(now * 47 + k * 2.1 + o.id) * 0.055;
    K.rest(); run1(K, F, w);
    for (const [i, n] of ['armL', 'armR', 'foreL', 'foreR', 'legL', 'legR', 'torso', 'hips'].entries()) J[n].r.z += jig(i);
    J.torso.r.x += jig(3); J.hips.p.x = jig(1) * 0.4;
    const clack = 0.1 + 0.34 * (0.5 + 0.5 * sin(now * 24 + o.id)); J.jaw.r.x = mix(clack, 0.62 + 0.18 * sin(now * 30), near);
    // 遅れてついてくる頭：体より後ろへ流れて、すれ違うときに前へ飛び出す
    const lag = 0.3 * (1 - near) + 0.05 * sin(w * 2 - 1.6), up = 0.07 + 0.07 * sin(w * 2 - 2.2);
    J.head.p.set(0.1 * sin(w - 1.3), up, -lag + 0.16 * near); J.head.r.set(-0.5 * (1 - near) * (0.6 + 0.4 * sin(w * 2 - 2)) - F.lean * 0.5 + 0.1, look * near, 0.3 * sin(w - 1.5) * (1 - near * 0.5)); J.neck.r.x = -(lag - 0.16 * near) * 2.4; J.neck.s.y = 1 + up * 3 + lag * 0.9;
    K.hide('baton');
    if (won) { const h = abs(sin(now * 11 + o.id)); J.hips.p.y = 0.1 * h - 0.02; J.hips.r.y = 0; J.torso.r.set(-0.12 - 0.08 * h, 0, 0); J.head.p.set(0, 0.08 * h, -0.05); J.head.r.set(-0.25 - 0.2 * h, look, 0); J.neck.r.x = 0; J.neck.s.y = 1.1; J.jaw.r.x = 0.15 + 0.6 * h; for (const n of ['L', 'R']) { const k = n === 'L' ? -1 : 1; J['leg' + n].r.set(-0.1, 0, k * 0.12); J['shin' + n].r.x = 0.15; J['arm' + n].r.set(-0.1, 0, k * 0.95); J['fore' + n].r.set(0, 0, -k * 1.75); } return; } // 腰に手をあてて大笑い
    if (gag === 1) { // 自分の頭をわきにかかえて走る
      const p = ease((1.5 - q) / 0.35), pop = sin(PI * clamp((1.5 - q) / 0.35)) * 0.4; J.head.p.set(mix(J.head.p.x, 0.5, p), mix(J.head.p.y, -0.56, p) + pop, mix(J.head.p.z, 0.32, p)); J.head.r.set(mix(J.head.r.x, -0.1, p), mix(J.head.r.y, look, p), mix(J.head.r.z, -0.2, p)); J.neck.r.x *= 1 - p; J.neck.s.y = mix(J.neck.s.y, 1, p); J.head.s.setScalar(1 - 0.12 * p);
      if (p > 0.5) { J.armR.r.set(0.15, 0, 0.75); J.foreR.r.set(-1.5, -0.5, 0); }
    } else if (gag === 2) { // 腕が外れて、反対の手でバトンのように持つ
      const p = clamp((1.5 - q) / 0.4); if (p > 0 && p < 1) { J.foreL.p.set(0.5 * p, 1.1 * sin(PI * p) * 0.7, 0.3 * p); J.foreL.r.set(p * 8, 0, p * 5); J.armR.r.set(-1.6, 0, 0.3); } else if (p >= 1) { K.hide('foreL'); J.baton.s.setScalar(1.1); J.armR.r.set(-2.5 + 0.35 * sin(now * 17), 0, 0.35 + 0.3 * sin(now * 13)); J.foreR.r.x = -0.35; J.baton.r.x = PI + 0.3; J.baton.r.z = 0.25 * sin(now * 21); }
    }
  }
  const begin = () => { M.begin(); K.begin(); halo.begin(); }, flush = () => { M.flush(); K.flush(); halo.flush(); };
  return {
    stats: { model: M.tris, bones: K.tris },
    hide() { root.visible = false; },
    sync(run, now) {
      let any = false; begin(); if (!run.over) overAt = -1; else if (overAt < 0) overAt = now;
      if (!run.inside) for (const set of run.sets) if (set.kind === 'jintai') for (const b of set.beats) for (const [i, o] of b.list.entries()) {
        const hit = o.smash, d = hit ? run.gapTo(o, hit.t) : run.gapTo(o); age = hit ? run.t - hit.t : 0;
        if (d > 174 || d < -10 || age > 1.15) continue;
        const x = run.laneX(o.lane), z = -d, skull = (b.k + i) % 2 === 1, q = o.tHit - run.t, far = appear(d), T = skull ? K : M, size = (0.97 + hash(o.id, 8) * 0.08) * (0.3 + 0.7 * far), won = overAt >= 0 && now - overAt > 0.25;
        any = true; seed = o.id; way = hit?.side || 1;
        (skull ? rattle : plastic)(o, now, hit ? 0.2 : q, turnTo(run.x - x, z), won);
        T.stamp(x, 0, z, 0, 0, size, hit ? fling : null);
        const c = skull ? MINT : WARM, k = far * (1 - ease(age / 0.3)), deep = clamp(d / 90);
        halo.glow(x, 0.05, z + 0.1, 2.7, 2.5, c, 0.42 * k, true); halo.glow(x, 1.3, z - 0.5, 2.5, 3.1, c, (0.14 + 0.3 * deep) * k); // 床の光と、遠くでも分かる後ろの光
        if (hit && age < 0.3) halo.glow(x, 1.2, z - age * 12, 2 + age * 9, 2 + age * 9, c, 0.8 * (1 - age / 0.3));
      }
      root.visible = any; flush();
    },
    warm(draw) { // 出てきた瞬間に止まらないよう、先に1回描いておく
      begin(); for (const T of [M, K]) { T.rest(); for (let i = 0; i < MAX; i++) T.stamp((i % 3) * 3.4 - 3.4, 0, -10 - i * 2); } halo.glow(0, 1, -8, 2, 2, MINT, 0.5); flush(); root.visible = true; draw(); root.visible = false; begin();
    },
  };
}
