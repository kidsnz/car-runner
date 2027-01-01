import * as THREE from 'three';
import { arc, ball, box, disc, loft, rig, rigMaterial, stroke, tube } from './kid.js';

// 七不思議その1：トイレの花子さん。ルールは school-run.js（sets の kind が hanako）。
// 教室のドアから、うつむいたまま音もなく滑り出て、車線に来た瞬間に首がぐりんと回って顔を上げる。手にはトイレットペーパー。
// 2車線の通せんぼは、ペーパーのからまった長い髪を左右へ広げる。両側からは、鏡写しの双子。動きは全部、時刻だけで決まる。
const { sin, cos, max, min, abs, PI } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), smooth = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); }, lerp = (a, b, k) => a + (b - a) * k;
const back = (v) => { const c = clamp(v) - 1; return 1 + c * c * (2.7 * c + 1.7); }; // 少し行きすぎて戻る
const hash = (a, b) => { let h = Math.imul(a | 0, 374761393) ^ Math.imul(b + 91, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const lit = (c, k) => new THREE.Color(c).multiplyScalar(k); // 1 を超えた分は、暗い所でも光って見える
const SKIN = '#9fc0de', SKIN2 = '#7b9cc4', HAIR = '#14131f', HAIR2 = '#232442', SHEEN = '#3f55a0', WHITE = '#dfe8f8', FOLD = '#a9b9d6', RED = '#e8202f', RED2 = '#a80f24', PAPER = lit('#fffaf0', 1.05), PAPER2 = lit('#c9d8ee', 1);
const HIP = 0.86, SIDES = [-1, 1], LOCKS = 5, SEG = 0.54, RIBS = 6, RIB = 0.29;
const nm = (s) => (s < 0 ? 'N' : 'P');

const spawn = rig((part) => {
  part('root', null, [0, 0, 0]);
  part('hip', 'root', [0, HIP, 0], (b) => { // 赤いつりスカート：ひだは1枚おきに濃く
    const n = 14, P = (k, r, y) => { const a = (k / n) * PI * 2; return [sin(a) * r * 1.08, y, cos(a) * r * 0.86]; }, R = [[-0.36, 0.6], [-0.1, 0.43], [0.1, 0.3]];
    for (let i = 0; i < 2; i++) for (let k = 0; k < n; k++) { const c = new THREE.Color(k % 2 ? RED : RED2), r = (j, q) => R[j][1] * (q % 2 ? 1 : 0.9); b.fix.quad(c, P(k, r(i, k), R[i][0]), P(k + 1, r(i, k + 1), R[i][0]), P(k + 1, r(i + 1, k + 1), R[i + 1][0]), P(k, r(i + 1, k), R[i + 1][0])); }
    loft(b.fix, '#7c0a1c', [[0.06, 0.64, 0.5], [0.14, 0.62, 0.48]]);
  });
  part('chest', 'hip', [0, 0.1, 0], (b) => {
    loft(b.fix, (i, k) => (k % 2 ? WHITE : FOLD), [[0, 0.56, 0.42], [0.22, 0.6, 0.44], [0.4, 0.62, 0.4], [0.5, 0.34, 0.28]]);
    for (const s of SIDES) {
      box(b.fix, RED, 0.1, 0.42, 0.04, s * 0.17, 0.2, 0.225); box(b.fix, RED2, 0.1, 0.05, 0.44, s * 0.17, 0.43, 0); box(b.fix, lit('#ffd75a', 1.2), 0.07, 0.07, 0.03, s * 0.17, 0.07, 0.25);
      b.fix.tri(lit('#ffffff', 1), [0, 0.5, 0.2], [s * 0.25, 0.5, 0.17], [s * 0.15, 0.34, 0.26]); // 丸えり
    }
    tube(b.fix, SKIN2, 0.11, 0.1, 0.42, 0.58);
  });
  for (const s of SIDES) {
    part('leg' + nm(s), 'hip', [s * 0.16, -0.22, 0], (b) => { tube(b.fix, SKIN, 0.07, 0.09, -0.34, 0.1); tube(b.fix, WHITE, 0.075, 0.085, -0.5, -0.3); loft(b.fix, RED, [[-0.6, 0.17, 0.34, 0.05], [-0.49, 0.14, 0.24, 0.02]], 0.22); });
    part('arm' + nm(s), 'chest', [s * 0.33, 0.4, 0], (b) => { ball(b.fix, WHITE, s * 0.02, -0.05, 0, 0.17, 0.17, 0.17, [7, 4]); tube(b.fix, FOLD, 0.1, 0.14, -0.2, -0.08); tube(b.fix, SKIN, 0.06, 0.066, -0.36, -0.18); });
    part('fore' + nm(s), 'arm' + nm(s), [0, -0.34, 0], (b) => { tube(b.fix, SKIN, 0.05, 0.062, -0.34, 0.03); });
    part('hand' + nm(s), 'fore' + nm(s), [0, -0.34, 0], (b) => { ball(b.fix, SKIN, 0, -0.05, 0, 0.1, 0.09, 0.06, [6, 4]); for (let i = 0; i < 4; i++) box(b.fix, i % 2 ? SKIN : SKIN2, 0.036, 0.19, 0.04, (i - 1.5) * 0.052, -0.18, 0.01, [-0.15, 0, (i - 1.5) * 0.14]); });
  }
  // 頭：前は +Z
  part('head', 'chest', [0, 0.52, 0], (b) => {
    loft(b.fix, (i, k) => (i === 0 ? SKIN2 : k % 2 ? SKIN : '#90b2d4'), [[0, 0.42, 0.4], [0.12, 0.78, 0.7], [0.45, 0.86, 0.78], [0.7, 0.8, 0.72]], 0.25);
    loft(b.fix, (i, k) => (i === 1 && k % 4 !== 2 ? SHEEN : k % 2 ? HAIR : HAIR2), [[0.56, 0.96, 0.9, -0.02], [0.7, 1.0, 0.94, -0.02], [0.78, 0.96, 0.9, -0.02], [0.93, 0.74, 0.7, -0.03], [1.0, 0.36, 0.34, -0.03]], 0.27);
    loft(b.fix, (i, k) => (k % 2 ? HAIR : HAIR2), [[0.0, 0.78, 0.3, -0.26], [0.3, 0.92, 0.48, -0.2], [0.58, 0.95, 0.56, -0.17]], 0.24); // 後ろ頭
    for (let i = 0; i < 7; i++) box(b.fix, i % 2 ? HAIR2 : HAIR, 0.122, 0.17, 0.07, (i - 3) * 0.118, 0.53, 0.405 - abs(i - 3) * 0.012); // まっすぐな前髪
    for (const s of SIDES) disc(b.fix, '#4a5c94', s * 0.2, 0.33, 0.385, 0.185, 0.19, 0.01, 1, 9); // 目のまわりの影
    for (const s of SIDES) disc(b.fix, '#f39ab8', s * 0.33, 0.15, 0.33, 0.075, 0.05, 0.03, 1, 6);
  });
  part('eyes', 'head', [0, 0.33, 0.4], (b) => { for (const s of SIDES) disc(b.fix, lit('#f6fbff', 2.1), s * 0.2, 0, 0, 0.155, 0.17, 0.03, 1, 9); });
  part('pup', 'eyes', [0, 0, 0.034], (b) => { for (const s of SIDES) { disc(b.fix, lit('#ff2438', 1.5), s * 0.19, 0, 0, 0.068, 0.074, 0.01, 1, 7); disc(b.fix, '#12060c', s * 0.19, 0, 0.012, 0.032, 0.036, 0.006, 1, 6); } });
  part('hush', 'head', [0, 0.12, 0.4], (b) => stroke(b.fix, '#6b4a6e', [[-0.07, 0], [0, 0.012], [0.07, 0]], 0.03, 0));
  part('grin', 'head', [0, 0.14, 0.385], (b) => { // にたあ。歯が1本ぬけている
    const n = 10, top = (x) => 0.05 + 0.1 * (x / 0.3) ** 2, low = (x) => 0.05 + 0.1 - 0.25 * (1 - (x / 0.3) ** 2), X = (i) => -0.3 + 0.6 * i / n, c = lit('#4a0a22', 1);
    for (let i = 0; i < n; i++) b.fix.quad(c, [X(i), low(X(i)), 0.02], [X(i + 1), low(X(i + 1)), 0.02], [X(i + 1), top(X(i + 1)), 0.02], [X(i), top(X(i)), 0.02]);
    disc(b.fix, '#ff5c86', 0, -0.045, 0.022, 0.11, 0.045, 0.01, 1, 7);
    for (let i = 1; i < n - 1; i++) if (i !== 6) b.fix.quad(lit('#ffffff', 1.6), [X(i) + 0.006, top(X(i)) - 0.06, 0.034], [X(i + 1) - 0.006, top(X(i + 1)) - 0.06, 0.034], [X(i + 1) - 0.006, top(X(i + 1)), 0.034], [X(i) + 0.006, top(X(i)), 0.034]);
  });
  part('gasp', 'head', [0, 0.1, 0.4], (b) => { disc(b.fix, '#4a0a22', 0, 0, 0, 0.1, 0.13, 0.012, 1, 8); disc(b.fix, '#ff5c86', 0, -0.06, 0.013, 0.055, 0.035, 0.005, 1, 6); });
  // おかっぱの横と後ろ。ふわっと広がる
  for (const s of SIDES) part('side' + nm(s), 'head', [s * 0.43, 0.62, -0.04], (b) => { for (let i = 0; i < 4; i++) loft(b.fix, (q, k) => (q === 1 ? SHEEN : (k + i) % 2 ? HAIR : HAIR2), [[-0.7 + (i % 2) * 0.05, 0.13, 0.17, 0.27 - i * 0.19], [-0.34, 0.17, 0.2, 0.25 - i * 0.18], [-0.24, 0.17, 0.2, 0.25 - i * 0.18], [0.06, 0.13, 0.2, 0.22 - i * 0.16]], 0.2); });
  part('nape', 'head', [0, 0.62, -0.38], (b) => { for (let i = 0; i < 5; i++) loft(b.fix, i % 2 ? HAIR : HAIR2, [[-0.74, 0.16, 0.12, 0, (i - 2) * 0.18], [0.06, 0.18, 0.16, 0, (i - 2) * 0.17]], 0.2); });
  // 通せんぼの長い髪：横へのびる房に、たれた毛先と、からまったペーパー
  for (const s of SIDES) for (let i = 0; i < LOCKS; i++) part(`lock${nm(s)}${i}`, i ? `lock${nm(s)}${i - 1}` : 'chest', i ? [s * SEG, 0, 0] : [s * 0.3, 0.8, -0.12], (b) => {
    const w = 0.36 - i * 0.035, Q = (x, y, z) => [s * x, y, z];
    for (const [z, c, d] of [[0.06, HAIR2, 0], [-0.06, HAIR, 0]]) b.fix.quad(new THREE.Color(c), Q(-0.05, w / 2, z), Q(SEG + 0.05, w / 2 - 0.02, z), Q(SEG + 0.05, -w / 2 + 0.02, z), Q(-0.05, -w / 2 - d, z));
    b.fix.quad(new THREE.Color(SHEEN), Q(-0.03, w * 0.32, 0.075), Q(SEG + 0.03, w * 0.32 - 0.02, 0.075), Q(SEG + 0.03, w * 0.12, 0.075), Q(-0.03, w * 0.12, 0.075));
    for (let k = 0; k < 3; k++) { const x = (k + 0.5) * SEG / 3, l = (1.2 - i * 0.07) * (0.8 + 0.35 * hash(i * 3 + k, 7)), z = k % 2 ? 0.05 : -0.03, e = 0.14; b.fix.tri(new THREE.Color(k % 2 ? HAIR : HAIR2), Q(x - e, 0, z), Q(x + e, 0, z), Q(x + 0.1, -l, z + 0.06)); b.fix.tri(new THREE.Color(SHEEN), Q(x - 0.02, -0.1, z + 0.02), Q(x + 0.05, -0.1, z + 0.02), Q(x + 0.085, -l * 0.8, z + 0.07)); }
    const a = [-0.04, -0.06], m = [SEG / 2, -0.24], e = [SEG + 0.04, -0.06], h = 0.17; // たるんだペーパー
    b.fix.quad(PAPER, Q(a[0], a[1], 0.14), Q(m[0], m[1], 0.17), Q(m[0], m[1] - h, 0.17), Q(a[0], a[1] - h, 0.14)); b.fix.quad(PAPER2, Q(m[0], m[1], 0.17), Q(e[0], e[1], 0.14), Q(e[0], e[1] - h, 0.14), Q(m[0], m[1] - h, 0.17));
    if (i === LOCKS - 1) for (let k = 0; k < 4; k++) b.fix.tri(new THREE.Color(k % 2 ? SHEEN : HAIR2), Q(SEG - 0.06, 0.12 - k * 0.07, 0.03), Q(SEG - 0.06, 0.02 - k * 0.07, 0.03), Q(SEG + 0.34 - abs(k - 1.5) * 0.07, 0.2 - k * 0.15, 0.1)); // 指のような毛先
  });
  // トイレットペーパー
  part('roll', 'handP', [0, -0.2, 0.06], (b) => { const g = new THREE.CylinderGeometry(0.17, 0.17, 0.26, 10).rotateZ(PI / 2); b.fix.add(g, (f) => (f % 4 < 2 ? PAPER : PAPER2), [0, 0, 0]); b.fix.add(new THREE.CylinderGeometry(0.065, 0.065, 0.27, 6).rotateZ(PI / 2), '#a9845a', [0, 0, 0]); });
  for (let i = 0; i < RIBS; i++) part('rib' + i, i ? 'rib' + (i - 1) : 'roll', i ? [RIB, 0, 0] : [0.02, 0.02, 0.16], (b) => { const h = 0.11, e = i === RIBS - 1 ? 0.06 : 0; b.fix.quad(i % 2 ? PAPER2 : PAPER, [-0.02, h, 0], [RIB + 0.02, h, 0], [RIB + 0.02 - e, -h, 0], [-0.02, -h, 0]); b.fix.quad(new THREE.Color('#9db4d8'), [RIB - 0.012, h, 0.004], [RIB, h, 0.004], [RIB, -h, 0.004], [RIB - 0.012, -h, 0.004]); });
});

function ghostMaterial() {
  const c = new THREE.Color('#ffffff'), m = rigMaterial({ body: c, roof: c, wheels: c }, 0.42), base = m.onBeforeCompile;
  Object.assign(m, { transparent: true, forceSinglePass: true, roughness: 1 });
  const put = (s, k, more) => { if (!s.includes(k)) throw new Error(`three の ${k} が無い`); return s.replace(k, `${k}\n${more}`); };
  m.onBeforeCompile = (s) => {
    base(s);
    s.vertexShader = put(put(s.vertexShader, '#include <common>', 'varying float vHigh;'), '#include <skinning_vertex>', 'vHigh = transformed.y;');
    s.fragmentShader = put(put(put(s.fragmentShader, '#include <common>', 'varying float vHigh;'), '#include <color_fragment>', 'diffuseColor.a *= smoothstep( 0.1, 0.68, vHigh );'), // 足もとは透ける
      '#include <emissivemap_fragment>', 'float rim = 1.0 - abs( dot( normal, normalize( vViewPosition ) ) ); totalEmissiveRadiance += vec3( 0.22, 0.42, 0.85 ) * ( rim * rim * 0.55 + 0.03 );'); // 青白いふち
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'outgoingLight = min( outgoingLight, diffuseColor.rgb * 1.15 + totalEmissiveRadiance );\n#include <opaque_fragment>'); // 懐中電灯が当たっても、黒い髪と青い肌が白く飛ばない
  };
  m.customProgramCacheKey = () => 'hanako';
  return m;
}
/** 床の光の輪：外は明るい輪、中はうっすら。黒 = 見えない */
function ringGeo() {
  const n = 28, R = [[0, 0.1], [0.72, 0.16], [0.86, 1], [0.93, 1], [1.08, 0]], pos = [], col = [], V = (k, [r, v]) => { const a = (k / n) * PI * 2; pos.push(sin(a) * r, 0, cos(a) * r); col.push(v, v, v); };
  for (let i = 0; i < R.length - 1; i++) for (let k = 0; k < n; k++) { V(k, R[i]); V(k + 1, R[i]); V(k + 1, R[i + 1]); V(k, R[i]); V(k + 1, R[i + 1]); V(k, R[i + 1]); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); return g;
}

export function createHanakoView(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const mat = ghostMaterial(), cast = [];
  const add = () => { const p = spawn(mat); p.mesh.castShadow = false; p.mesh.visible = false; p.mesh.renderOrder = 2; root.add(p.mesh); cast.push(p); return p; };
  for (let i = 0; i < 9; i++) add();
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(), GLOW = new THREE.Color('#4f9dff');
  const many = (geo, material, n, order) => { const m = new THREE.InstancedMesh(geo, material, n); m.setColorAt(0, C.set('#fff')); m.frustumCulled = false; m.count = 0; m.renderOrder = order; root.add(m); return m; };
  const rings = many(ringGeo(), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }), 40, 1);
  const bits = many(new THREE.PlaneGeometry(0.2, 0.22), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), 160, 0); // ちぎれたペーパー
  const put = (m, x, y, z, rx, ry, rz, sx, sy, sz, c) => { if (m.count >= m.instanceMatrix.count) return; m.setMatrixAt(m.count, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz))); m.setColorAt(m.count++, c); };
  let used = 0;
  const begin = () => { used = 0; rings.count = bits.count = 0; };
  const end = () => { cast.forEach((p, i) => { p.mesh.visible = i < used; }); for (const m of [rings, bits]) { m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true; } };
  const show = (b, x, y = x, z = 1) => b.scale.set(max(x, 1e-4), max(y, 1e-4), x > 1e-3 ? z : 1e-4);

  /** s = 気づく合図からの秒、T = 道の上に来るまでの秒 */
  function ghost(run, now, b, o, side, x1, wide, twin) {
    const { t } = run, s = t - b.open, T = b.land - b.open, u = s / T, hit = wide ? b.list.find((c) => c.smash) : o.smash ? o : null, h = hit ? t - hit.smash.t : -1;
    let z = -run.gapTo(o); if (s < 0 || h > 1.05 || (z > 9 && !hit)) return;
    const p = cast[used] || add(); used++; const B = p.bone, seed = hash(b.list[0].id, 3) * 6.28, dir = -side, f = twin && side > 0 ? -1 : 1; // f = 双子の片方は、形ごと鏡写し
    const gap = -z, look = clamp((run.x - x1) / 3.4, -1.2, 1.2), go = smooth((u - 0.26) / 0.62), dash = sin(PI * clamp((u - 0.26) / 0.62)), up = back((u - 0.9) / 0.26), on = smooth((u - 0.88) / 0.14), pop = on * (1 - smooth((u - 1.15) / 0.5));
    const laugh = on * (0.6 + 0.4 * sin(now * 3 + seed)), jit = sin(now * 31 + seed) * laugh, sway = sin(now * 2.6 + seed), near = smooth((9 - gap) / 8) * on, over = smooth((run.y - 0.8) / 0.5) * smooth((14 - gap) / 6) * (abs(run.x - x1) < (wide ? 3.5 : 1.8) ? 1 : 0);
    let x = lerp(side * 5.7, x1, go + 0.1 * sin(PI * clamp((u - 0.8) / 0.35))), y = 0.13 + 0.07 * sin(now * 3.4 + seed) + 0.16 * pop, yaw = dir * 0.75 * (1 - smooth((u - 0.55) / 0.35)), roll = -dir * 0.5 * dash + sway * 0.06 * on, pitch = 0.3 * dash + (wide ? 0.05 : 0.14) * on, size = 1;
    // 頭：うつむき → 首が1回転しながら、ぐりんと上がる → こくん、こくんと傾く
    const tick = back((now * 1.7 + seed) % 1 / 0.22), step = Math.floor(now * 1.7 + seed) % 2 ? 1 : -1, tilt = lerp(-step, step, tick) * 0.24;
    let hx = lerp(0.95, -0.16 + 0.05 * jit, up) - 0.5 * over, hy = look * 0.55 * on * (1 + near * 0.5), hz = lerp(-PI * 2, 0, smooth((u - 0.86) / 0.26)) * (u > 0.86 ? 1 : 0) + tilt * on, head = 1 + 0.3 * pop + 0.1 * on, eye = on * (1.05 + 0.35 * pop), grin = on * (1 + 0.25 * jit + 0.35 * pop), gasp = 0;
    // 腕：だらり → がばっと前へ。通せんぼは横いっぱい
    const wave = sin(now * 9 + seed), A = on * (wide ? 0.15 : 1.25 + 0.35 * pop + 0.12 * wave), O = wide ? lerp(0.15, 1.5 + 0.1 * wave, on) : lerp(0.14, 0.42 + 0.5 * pop, on);
    let aP = -A - 0.25 * dash, aN = -A * (wide ? 1 : 0.9) - 0.25 * dash, oP = O + 0.5 * dash * (1 - on), oN = O + 0.5 * dash * (1 - on), flare = 0.1 + 0.55 * on + 0.5 * pop + 0.12 * sin(now * 5 + seed) * on + 0.25 * dash, long = wide ? back((u - 0.84) / 0.3) * on : 0, fly = 0;
    if (near && !wide) { aN = lerp(aN, -2.5, near); oN = 0.5 + 0.35 * sin(now * 14); } // すれ違うとき、ペーパーを持たないほうの手をふる（ペーパーが空いた車線へ出ないように）
    if (run.over && abs(z) < 12) { aN = -2.7 - 0.35 * sin(now * 11); oN = 0.5; y += abs(sin(now * 7)) * 0.2; }
    if (hit) { // 無敵で当たった：目を丸くして、ペーパーをほどきながら、くるくる飛んでいく
      const d = hit.smash.side, k = 1 - Math.exp(-3.2 * h); fly = smooth(h / 0.1);
      x = clamp(x1 + d * 4.6 * k, -5.4, 5.4); z = min(z, -1.8) * Math.exp(-6 * h) - 3 * k - 20 * h + 10 * h * h; y = 0.15 + 1.1 * sin(PI * clamp(h / 0.8)); yaw = d * (h * 17 - h * h * 5); roll = -d * 0.5; pitch = -0.25; size = 1 - smooth((h - 0.75) / 0.3);
      hx = -0.2; hy = 0; hz = 0.3 * sin(h * 30); eye = 1.55; grin = 0; gasp = 1.25; aP = aN = -2.4; oP = 0.9 + 0.5 * sin(h * 34); oN = 0.9 - 0.5 * sin(h * 34); flare = 1.5; long *= 1 - smooth(h / 0.35); head = 1.25;
      const sid = hit.id; for (let i = 0; i < 18; i++) { const r = (q) => hash(sid * 31 + i, q), a = r(1) * 6.28, v = 1.5 + r(2) * 3.5, q = 1.1 - smooth((h - 0.6) / 0.4); put(bits, clamp(x1 + d * (1 + r(5) * 3.4) * k + cos(a) * v * h * 0.5, -6, 6), max(0.1, 1.2 + (2 + r(3) * 3.5) * h - 5 * h * h), -2 - (12 + r(4) * 12) * h, h * 9 + i, h * 7 * r(6), i, q, q, 1, C.set(i % 3 ? '#ffffff' : '#cfe2ff')); }
    }
    p.mesh.position.set(x, 0, z); p.mesh.scale.set(size * f, size, size); B.root.position.y = y; B.root.rotation.set(pitch, yaw * f, roll * f);
    B.hip.rotation.set(0, 0, 0.1 * sway); B.chest.rotation.set(0.25 * (1 - on) - 0.12 * pop, 0, -0.08 * sway + 0.02 * jit);
    B.head.rotation.set(hx, hy * f, hz, 'YXZ'); B.head.scale.setScalar(head); show(B.eyes, eye, eye * (now * 0.37 % 1 < 0.03 && !hit ? 0.1 : 1)); B.pup.position.set(look * f * 0.05 * on, -0.02 * near, 0.034); B.pup.scale.setScalar(hit ? 0.55 : 1 - 0.35 * pop);
    show(B.grin, grin > 0 ? min(1.35, 1 + 0.25 * pop) * on : 0, grin); show(B.hush, hit ? 0 : 1 - on); show(B.gasp, gasp);
    for (const k of SIDES) {
      const n = nm(k), w = sin(now * 5.5 + k + seed) * 0.07; B['side' + n].rotation.set(0.35 * hx * (1 - on), 0, k * flare + w - roll * f * 0.4); B['leg' + n].rotation.set(0.25 + 0.5 * dash + 0.12 * sin(now * 3 + k * 1.4), 0, k * 0.05 + roll * f * 0.4);
      const a = k > 0 ? aP : aN, q = k > 0 ? oP : oN; B['arm' + n].rotation.set(a, 0, k * q); B['fore' + n].rotation.x = -0.25 - 0.25 * on * (wide ? 0.2 : 1); B['hand' + n].rotation.set(wide ? 0 : 0.95 - 0.35 * pop + 0.2 * sin(now * 7 + k), 0, 0);
      for (let i = 0; i < LOCKS; i++) { const l = B[`lock${n}${i}`]; l.rotation.set(0, 0, k * ((i ? -0.1 : 0.13) + 0.13 * sin(now * 6 - i * 0.9 + seed) + (1 - clamp(long)) * 0.5)); if (!i) show(l, long); }
    }
    B.nape.rotation.x = flare * 0.8;
    // ペーパーは、進むときは後ろへ、止まると足もとへ波打つ
    const A0 = lerp(dir * f > 0 ? PI : 0, -1.15, smooth((u - 0.7) / 0.4)) - oP * (wide ? 0.9 : 0.4);
    for (let i = 0; i < RIBS; i++) B['rib' + i].rotation.set(0, i ? 0 : hit ? 0 : 0.2, i ? 0.42 * sin(now * 7 - i * 1.05 + seed) * (hit ? 2 : 1) + (hit ? 0.5 : 0) : A0);

  }
  return {
    hide() { root.visible = false; },
    sync(run, now) {
      const sets = run.inside ? [] : run.sets.filter((s) => s.kind === 'hanako');
      root.visible = !!sets.length; if (!sets.length) return;
      begin(); const { t } = run;
      for (const set of sets) for (const b of set.beats) {
        if (t < b.open || t > b.end + 1.6) continue;
        const wide = b.form === 'wide', o = b.list[0], xs = b.list.map((q) => run.laneX(q.lane));
        // 立つ所の輪。ドアが開いた時から、ふさがる車線だけに出す
        const on = smooth((t - b.open) / 0.15), beatK = t < b.land ? 0.7 + 0.3 * sin(t * 38) : 0.85 + 0.15 * sin(now * 6), thud = clamp((t - b.land) / 0.35);
        b.list.forEach((q, i) => {
          const z = -run.gapTo(q); if (z > 7 || b.list.some((c) => c.smash && (wide || c === q))) return; if (wide && i) return;
          const x = wide ? (xs[0] + xs[1]) / 2 : xs[i], w = wide ? 3.05 : 1.45;
          put(rings, x, 0.06, z, 0, 0, 0, w * lerp(0.6, 1, back(on)), 1, 1.35, C.copy(GLOW).multiplyScalar(on * beatK)); if (thud > 0 && thud < 1) put(rings, x, 0.07, z, 0, 0, 0, w * thud, 1, 1.35 * thud, C.copy(GLOW).multiplyScalar(1 - thud));
        });
        if (b.form === 'pair') b.list.forEach((q, i) => ghost(run, now, b, q, q.lane - 1, xs[i], false, true));
        else ghost(run, now, b, o, b.side, wide ? (xs[0] + xs[1]) / 2 : xs[0], wide, false);
      }
      end();
    },
    warm(draw) {
      begin(); used = cast.length; cast.forEach((p, i) => p.mesh.position.set((i % 5) * 2 - 4, 0, -12 - i)); put(rings, 0, 0.06, -12, 0, 0, 0, 1, 1, 1, GLOW); put(bits, 0, 1, -12, 0, 0, 0, 1, 1, 1, GLOW); end();
      root.visible = true; draw(); begin(); end(); root.visible = false;
    },
    /** 確認用 */
    count: () => ({ tri: cast[0].mesh.geometry.attributes.position.count / 3, used, rings: rings.count, bits: bits.count }),
  };
}
