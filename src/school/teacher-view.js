import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { builder, paintMaterial } from '../builder.js';
import { CHALK } from '../school-run.js';

// 先生たち・チョーク・抜き打ちテストの絵。ルールは school-run.js。
// 人は1人＝1つの形に骨を入れた物（SkinnedMesh）。動きは全部、時刻だけで決まる（前のコマを覚えない）。
// 向き：人は +z（遊ぶ人のほう）を向く。P = +x 側の腕と脚、N = -x 側
const clamp = (k, a = 0, b = 1) => Math.min(b, Math.max(a, k)), smooth = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); }, lerp = (a, b, k) => a + (b - a) * k;
const back = (k) => { const c = clamp(k) - 1; return 1 + c * c * (2.3 * c + 1.3); }; // 少し行きすぎて戻る
const hash = (a, b = 0) => { let t = Math.imul((a | 0) + 0x6d2b79f5 ^ Math.imul(b + 11, 0x9e3779b1), 0x85ebca6b); t ^= t >>> 13; t = Math.imul(t, 0xc2b2ae35); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
const { sin, cos, max, min, abs, PI } = Math;

// --- 形の道具 ---
/** 角を落とした箱。top = 上の面の細り */
function chunk(w, h, d, r, top = 1) {
  const g = new THREE.BoxGeometry(w, h, d, 3, 3, 3), p = g.attributes.position, H = [w / 2, h / 2, d / 2], v = new THREE.Vector3(), q = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const a = [p.getX(i), p.getY(i), p.getZ(i)].map((c, k) => (abs(c) > H[k] - 1e-4 ? c : Math.sign(c) * (H[k] - r))); // 内側の線を角の始まりへ
    v.set(...a); q.set(...a.map((c, k) => clamp(c, r - H[k], H[k] - r))); v.sub(q); if (v.lengthSq() > 0) v.setLength(r); v.add(q);
    const s = lerp(1, top, v.y / h + 0.5); p.setXYZ(i, v.x * s, v.y, v.z * s);
  }
  return g;
}
/** 面のまん中の位置から色を決める */
const by = (geo, fn) => { const p = (geo.index ? geo.toNonIndexed() : geo).attributes.position, m = (f, k) => (p.getComponent(f * 3, k) + p.getComponent(f * 3 + 1, k) + p.getComponent(f * 3 + 2, k)) / 3; return (f) => fn(m(f, 0), m(f, 1), m(f, 2)); };
const box = new THREE.BoxGeometry(1, 1, 1), ball = new THREE.IcosahedronGeometry(1, 1), nub = new THREE.IcosahedronGeometry(1, 0), eyeball = new THREE.SphereGeometry(1, 8, 6);
const tube = (a, b, h, n = 7) => new THREE.CylinderGeometry(a, b, h, n);
function starGeo(r, depth) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = PI / 2 + (i * PI) / 5, q = i % 2 ? r * 0.45 : r; s[i ? 'lineTo' : 'moveTo'](cos(a) * q, sin(a) * q); } return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false }); }

// --- 骨：[親, x, y, z] ---
const HIP = 1.15, ARM = 0.58, LEG = 0.56;
const BONES = {
  hips: [null, 0, HIP, 0], torso: ['hips', 0, 0, 0], head: ['torso', 0, 1.06, 0.02],
  armP: ['torso', 0.6, 0.86, 0], foreP: ['armP', 0, -ARM, 0], armN: ['torso', -0.6, 0.86, 0], foreN: ['armN', 0, -ARM, 0],
  legP: ['hips', 0.26, 0.02, 0], shinP: ['legP', 0, -LEG, 0], legN: ['hips', -0.26, 0.02, 0], shinN: ['legN', 0, -LEG, 0],
  eyes: ['head', 0, 0.6, 0.46], pupP: ['eyes', 0.225, 0, 0.12], pupN: ['eyes', -0.225, 0, 0.12], star: ['eyes', 0, 0, 0.18],
  browP: ['head', 0.235, 0.83, 0.52], browN: ['head', -0.235, 0.83, 0.52], mouth: ['head', 0, 0.3, 0.46], vex: ['head', 0.62, 1.22, 0.25],
};
const NAMES = Object.keys(BONES);

// --- 先生の種類 ---
const SKIN = '#f0b98d', RED = '#f27a5a', HOT = '#ea5a42', DARK = '#2c2a33';
/** 頭の毛：上と後ろをおおう帽子の形。front = おでこの線 */
const cap = (b, c, front = 0.8, side = 0.42) => { const g = chunk(1.12, 1.13, 1.08, 0.24), f = by(g, (x, y, z) => (z > 0.38 ? y > front - 0.55 : z > 0.02 ? y > front - 0.62 || (abs(x) > 0.5 && y > 0.12) : y > side - 0.56)); // 要らない面は頭の中へ縮める
  const q = g.toNonIndexed(), p = q.attributes.position; for (let i = 0; i < p.count / 3; i++) if (!f(i)) for (let k = 0; k < 3; k++) p.setXYZ(i * 3 + k, 0, 0, 0); b.add(q, c, [0, 0.56, -0.02]); };
const MEN = {
  // 担任：オレンジのカーディガン、丸眼鏡、おだんご髪
  home: { top: '#ff8a2b', arm: '#ff8a2b', leg: '#37508f', shin: '#f0b98d', shoe: '#c2412f', skirt: ['#37508f', 0.62, 0.42], bw: 1.02, more(p) {
    cap(p.head, '#7a4526', 0.84, 0.05); p.head.add(ball, '#7a4526', [0, 1.28, -0.12], [0, 0, 0], [0.3, 0.27, 0.3]); p.head.add(nub, '#8f5430', [0.3, 0.96, 0.42], [0, 0, 0.3], [0.3, 0.15, 0.16]);
    p.torso.add(box, '#fff6e6', [0, 0.62, 0.36], [-0.08, 0, 0], [0.34, 0.92, 0.08]); for (const y of [0.3, 0.55, 0.8]) p.torso.add(nub, '#7a2f16', [0.24, y, 0.42], [0, 0, 0], [0.05, 0.05, 0.05]);
    p.torso.add(box, '#e86f16', [0, 0.06, 0], [0, 0, 0], [1.0, 0.14, 0.72]); rims(p, 10, '#c2412f'); lash(p); } },
  // 体育教師：赤いジャージ、首に笛、太い腕、つんつんの短い髪、ひげの剃りあと
  pe: { top: '#e2231a', arm: '#e2231a', leg: '#c81d17', shin: '#c81d17', shoe: '#ffffff', bw: 1.3, thick: 1.42, size: 1.08, skin: '#d98a5c', red: '#e2623f', more(p) {
    cap(p.head, DARK, 1.0, 0.5); for (let i = 0; i < 9; i++) p.head.add(new THREE.ConeGeometry(0.15, 0.34, 4), DARK, [((i % 3) - 1) * 0.32, 1.2, 0.3 - Math.floor(i / 3) * 0.32], [0.35 - Math.floor(i / 3) * 0.35, i, -((i % 3) - 1) * 0.3]);
    p.head.add(chunk(0.92, 0.3, 0.3, 0.1), '#a8705a', [0, 0.13, 0.37]);
    for (const s of [-1, 1]) { p.torso.add(box, '#ffffff', [s * 0.13, 0.62, 0.41], [-0.08, 0, s * 0.2], [0.07, 0.85, 0.05]); const a = s > 0 ? 'P' : 'N'; for (const [k, l] of [['arm', ARM], ['fore', ARM], ['leg', LEG], ['shin', LEG]]) p[k + a].add(box, '#ffffff', [s * (k === 'arm' || k === 'fore' ? 0.235 : 0.215), -l / 2, 0], [0, 0, 0], [0.05, l * 0.95, 0.12]); }
    p.torso.add(new THREE.TorusGeometry(0.34, 0.035, 4, 10), '#ffd21f', [0, 0.82, 0.22], [1.0, 0, 0]); p.torso.add(tube(0.1, 0.1, 0.2, 8), '#ffd21f', [0, 0.52, 0.5], [0, 0, PI / 2]); p.torso.add(box, '#ffd21f', [0.12, 0.6, 0.5], [0, 0, 0], [0.2, 0.08, 0.1]); } },
  // 理科の先生：白衣、爆発した髪、おでこのゴーグル、赤いシャツと試験管
  sci: { top: '#f6f8fb', arm: '#f6f8fb', leg: '#4b4f63', shin: '#4b4f63', shoe: '#6b3f2a', coat: '#e4e9f1', bw: 1.04, more(p) {
    cap(p.head, '#8d8f9c', 1.0, 0.2); for (let i = 0; i < 13; i++) { const a = (i / 13) * PI * 2, u = i % 2; p.head.add(new THREE.ConeGeometry(0.2, 0.62, 4), u ? '#a9abb8' : '#7c7e8c', [cos(a) * 0.56, 1.02 + u * 0.14 + sin(a) * 0.0, sin(a) * 0.42 - 0.14], [sin(a) * 1.0, 0, -cos(a) * 1.0]); }
    p.head.add(box, '#ff5a1f', [0, 1.0, 0.5], [0, 0, 0], [1.12, 0.1, 0.1]); for (const s of [-1, 1]) p.head.add(tube(0.17, 0.17, 0.12, 8), (f) => (f < 16 ? '#ff5a1f' : '#9fe8ff'), [s * 0.2, 1.0, 0.57], [PI / 2, 0, 0]);
    p.torso.add(box, '#e8402c', [0, 0.62, 0.36], [-0.08, 0, 0], [0.36, 0.95, 0.08]); p.torso.add(box, '#2b2d3a', [0, 0.6, 0.41], [-0.08, 0, 0], [0.12, 0.7, 0.05]);
    for (const [x, c] of [[0.28, '#38d3ff'], [0.38, '#ff6ad5']]) p.torso.add(tube(0.045, 0.045, 0.32, 6), c, [x, 0.72, 0.43]); } },
  // メモを持った厳しい先生：高いおだんご、とがった赤い眼鏡、赤紫のスーツ
  memo: { top: '#c2185b', arm: '#c2185b', leg: '#8e1145', shin: '#5a3344', shoe: '#2b1620', skirt: ['#8e1145', 0.5, 0.44], bw: 0.94, more(p) {
    cap(p.head, '#3a2233', 0.94, 0.1); p.head.add(ball, '#3a2233', [0, 1.22, -0.08], [0, 0, 0], [0.4, 0.2, 0.38]); p.head.add(ball, '#4c2f44', [0, 1.5, -0.1], [0, 0, 0], [0.27, 0.26, 0.27]); p.head.add(box, '#ffd21f', [0, 1.5, -0.1], [0, 0.4, 0.5], [0.9, 0.05, 0.05]);
    rims(p, 3, '#ff2d2d'); lash(p); p.torso.add(new THREE.ConeGeometry(0.26, 0.5, 3), '#fff6e6', [0, 0.78, 0.33], [0.1 + PI, 0, 0], [1, 1, 0.4]);
    p.foreN.add(box, '#fffdf4', [0, -ARM - 0.12, 0.2], [0.5, 0, 0], [0.62, 0.8, 0.08]); p.foreN.add(box, '#ff5a1f', [0, -ARM - 0.12, 0.13], [0.5, 0, 0], [0.68, 0.86, 0.06]); for (const y of [0, 0.16, 0.32]) p.foreN.add(box, '#d33a3a', [0, -ARM - 0.3 + y, 0.17 + y * 0.52], [0.5, 0, 0], [0.42, 0.05, 0.1]);
    p.foreP.add(tube(0.05, 0.05, 0.55, 6), '#ff2d2d', [0, -ARM - 0.42, 0.05]); p.foreP.add(new THREE.ConeGeometry(0.05, 0.14, 6), '#2b1620', [0, -ARM - 0.76, 0.05], [PI, 0, 0]); } },
  // 若い先生：腕まくりのシャツ、ゆるんだ赤いネクタイ
  young: { top: '#ffd9b8', arm: '#ffd9b8', fore: '#f0b98d', leg: '#5a4636', shin: '#5a4636', shoe: '#2f2a2a', bw: 1.08, more(p) {
    cap(p.head, '#4a2e20', 0.92, 0.36); for (let i = 0; i < 4; i++) p.head.add(new THREE.ConeGeometry(0.17, 0.42, 4), '#4a2e20', [-0.34 + i * 0.23, 1.12, 0.36], [0.9, 0, 0.5]);
    p.torso.add(box, '#ff3b2a', [0.04, 0.55, 0.42], [-0.08, 0, 0.12], [0.2, 0.72, 0.06]); p.torso.add(nub, '#d3261a', [0, 0.92, 0.42], [0, 0, 0], [0.14, 0.12, 0.08]); p.torso.add(box, '#2f2a2a', [0, 0.05, 0], [0, 0, 0], [0.86, 0.12, 0.6]); } },
  // 教頭：灰色のスーツ、薄い口ひげ、細い体、ぺたっとした七三
  vice: { top: '#8b919d', arm: '#8b919d', leg: '#737985', shin: '#737985', shoe: '#33353d', bw: 0.8, thick: 0.74, coat: '#7d838f', skin: '#efc7a4', red: '#f1b295', calm: true, more(p) {
    cap(p.head, '#5c5f69', 1.02, 0.42); p.head.add(chunk(0.8, 0.12, 0.75, 0.05), '#6d707b', [0.16, 1.12, 0.05], [0.05, 0, -0.1]);
    for (const s of [-1, 1]) p.head.add(box, '#5c5f69', [s * 0.14, 0.42, 0.53], [0, 0, -s * 0.35], [0.27, 0.05, 0.06]);
    p.head.add(new THREE.ConeGeometry(0.09, 0.26, 6), '#5cc8ff', [0.5, 0.92, 0.4]); p.head.add(nub, '#5cc8ff', [0.5, 0.79, 0.4], [0, 0, 0], [0.1, 0.1, 0.1]);
    p.torso.add(new THREE.ConeGeometry(0.22, 0.6, 3), '#ffffff', [0, 0.72, 0.3], [0.1 + PI, 0, 0], [1, 1, 0.4]); p.torso.add(box, '#a8564f', [0, 0.66, 0.39], [-0.06, 0, 0], [0.1, 0.5, 0.05]); } },
};
function rims(p, n, c) { for (const s of [-1, 1]) p.eyes.add(new THREE.TorusGeometry(n === 3 ? 0.27 : 0.215, 0.03, 4, n), c, [s * 0.225, n === 3 ? 0.03 : 0, 0.13], [0, 0, n === 3 ? (s > 0 ? 0.25 : PI - 0.25) : 0], n === 3 ? [1.05, 0.95, 1] : [1, 1, 1]); p.eyes.add(box, c, [0, 0.02, 0.14], [0, 0, 0], [0.08, 0.05, 0.05]); }
function lash(p) { for (const s of [-1, 1]) p.eyes.add(box, DARK, [s * 0.37, 0.12, 0.06], [0, 0, s * 0.6], [0.16, 0.05, 0.05]); p.mouth.add(new THREE.TorusGeometry(0.25, 0.045, 4, 9), '#d61f3a', [0, 0, 0.06], [0, 0, 0], [1, 0.72, 1]); }
const ROAD = ['pe', 'memo', 'sci', 'home', 'young'];

function personGeo(spec) {
  const p = Object.fromEntries(NAMES.map((n) => [n, builder()])), { bw, thick = 1, skin = SKIN, red = RED } = spec, bd = 0.7 * (bw > 1.2 ? 1.1 : bw < 0.9 ? 0.85 : 1);
  // 頭：顔の前と上ほど赤い
  const h = chunk(1.0, 1.05, 0.96, 0.2, 1.03); p.head.add(h, by(h, (x, y, z) => (spec.calm ? (z > 0.3 ? red : skin) : z > 0.3 ? (y > 0.12 ? HOT : red) : y > 0.1 ? red : skin)), [0, 0.525, 0]);
  p.head.add(nub, spec.calm ? '#e79f80' : '#d8432f', [0, 0.45, 0.52], [0, 0.4, 0], [0.11, 0.12, 0.13]); for (const s of [-1, 1]) p.head.add(nub, red, [s * 0.54, 0.5, 0], [0, 0, 0], [0.12, 0.18, 0.13]);
  if (!spec.calm) for (const s of [-1, 1]) p.head.add(nub, '#ff4a36', [s * 0.37, 0.38, 0.42], [0, 0, 0], [0.13, 0.09, 0.09]);
  // 目・眉・口
  for (const s of [-1, 1]) p.eyes.add(eyeball, '#ffffff', [s * 0.225, 0, 0], [0, 0, 0], [0.18, 0.18, 0.12]);
  p.pupP.add(eyeball, '#17141c', [0, 0, 0], [0, 0, 0], [0.09, 0.09, 0.05]); p.pupN.add(eyeball, '#17141c', [0, 0, 0], [0, 0, 0], [0.09, 0.09, 0.05]);
  for (const s of [-1, 1]) p.star.add(starGeo(0.25, 0.06), '#ffcf1a', [s * 0.24, 0, 0]);
  const brow = spec.calm ? '#5c5f69' : DARK; p.browP.add(box, brow, [0, 0, 0], [0, 0, 0], [0.42, spec.calm ? 0.08 : 0.14, 0.1]); p.browN.add(box, brow, [0, 0, 0], [0, 0, 0], [0.42, spec.calm ? 0.08 : 0.14, 0.1]);
  p.mouth.add(tube(0.25, 0.25, 0.1, 9), '#6d0f16', [0, 0, 0.03], [PI / 2, 0, 0], [1, 1, 0.72]); p.mouth.add(box, '#ffffff', [0, 0.115, 0.075], [0, 0, 0], [0.33, 0.07, 0.04]); p.mouth.add(nub, '#ff6f7d', [0, -0.08, 0.07], [0, 0, 0], [0.15, 0.07, 0.04]);
  // 怒りの印：4つの曲がり角
  if (!spec.calm) for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2, x = cos(a) * 0.2, y = sin(a) * 0.2, sx = Math.sign(x), sy = Math.sign(y); p.vex.add(box, '#ff1f1f', [x + sx * 0.12, y - sy * 0.07, 0], [0, 0, 0], [0.26, 0.095, 0.1]); p.vex.add(box, '#ff1f1f', [x - sx * 0.07, y + sy * 0.12, 0], [0, 0, 0], [0.095, 0.26, 0.1]); }
  // 胴と腕と脚
  p.torso.add(chunk(bw, 1.12, bd, 0.2, bw > 1.2 ? 1.12 : 0.94), spec.top, [0, 0.52, 0]); p.hips.add(chunk(bw * 0.84, 0.36, bd * 0.86, 0.12), spec.skirt ? spec.skirt[0] : spec.leg, [0, -0.02, 0]);
  if (spec.skirt) p.hips.add(tube(bw * 0.42, spec.skirt[1], spec.skirt[2] + 0.2, 9), spec.skirt[0], [0, -spec.skirt[2] / 2, 0], [0, 0, 0], [1, 1, 0.8]);
  if (spec.coat) p.hips.add(new THREE.CylinderGeometry(bw * 0.5, bw * 0.66, 0.8, 9, 1, true, 0.5, PI * 2 - 1), spec.coat, [0, -0.3, 0], [0, 0, 0], [1, 1, 0.78]);
  for (const s of ['P', 'N']) {
    const a = 0.17 * thick, l = 0.2 * (thick > 1 ? 1.15 : thick < 1 ? 0.75 : 1);
    p['arm' + s].add(nub, spec.arm, [0, 0, 0], [0, 0, 0], [a * 1.25, a * 1.25, a * 1.25]); p['arm' + s].add(tube(a * 1.1, a, ARM), spec.arm, [0, -ARM / 2, 0]);
    p['fore' + s].add(tube(a * 1.02, a * 0.92, ARM), spec.fore ?? spec.arm, [0, -ARM / 2, 0]); p['fore' + s].add(ball, red, [0, -ARM - 0.1, 0], [0, 0, 0], [0.2, 0.2, 0.2]);
    p['leg' + s].add(tube(l * 1.1, l, LEG), spec.leg, [0, -LEG / 2, 0]); p['shin' + s].add(tube(l * 0.95, l * 0.85, LEG), spec.shin, [0, -LEG / 2, 0]);
    p['shin' + s].add(chunk(0.36, 0.24, 0.62, 0.08), spec.shoe, [0, -LEG + 0.07, 0.12]);
  }
  p.foreP.add(tube(0.06, 0.075, 0.26, 6), red, [0, -ARM - 0.36, 0]); // 指さす指
  spec.more(p);
  return mergeGeometries(NAMES.flatMap((n, i) => { let g; try { g = p[n].done(); } catch { return []; } if (!g) return []; const c = g.attributes.position.count; g.setAttribute('skinIndex', new THREE.Uint8BufferAttribute(new Uint8Array(c * 4).map((_, k) => (k % 4 ? 0 : i)), 4)); g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(new Float32Array(c * 4).map((_, k) => (k % 4 ? 0 : 1)), 4)); return [g]; }));
}

// --- 姿勢：数字の組。a・e = P の腕とひじ、b・f = N の腕とひじ、l・k = P の脚とひざ、m・n = N の脚とひざ（x = 前後、z = 外へ開く） ---
const KEYS = ['y', 'pitch', 'roll', 'yaw', 'tx', 'ty', 'tz', 'hx', 'hy', 'hz', 'ax', 'az', 'ex', 'bx', 'bz', 'fx', 'lx', 'lz', 'kx', 'mx', 'mz', 'nx', 'eye', 'pup', 'brow', 'mouth', 'wide', 'head', 'star', 'vex'];
const pose = (o) => ({ ...Object.fromEntries(KEYS.map((k) => [k, 0])), az: 0.2, bz: 0.2, eye: 1.12, pup: 0.9, brow: 1, mouth: 1, wide: 1, head: 1.14, vex: 1, ...o });
const blend = (out, A, B, k) => { for (const q of KEYS) out[q] = A[q] + (B[q] - A[q]) * k; return out; };
/** [秒, 姿勢] を順にたどる */
const keys = (out, list, s) => { let i = 0; while (i < list.length - 2 && s > list[i + 1][0]) i++; return blend(out, list[i][1], list[i + 1][1], smooth((s - list[i][0]) / (list[i + 1][0] - list[i][0]))); };
const FLIP = [['ax', 'bx'], ['az', 'bz'], ['ex', 'fx'], ['lx', 'mx'], ['lz', 'mz'], ['kx', 'nx']], NEG = ['roll', 'yaw', 'ty', 'tz', 'hy', 'hz'];
const mirror = (o) => { for (const [a, b] of FLIP) { const q = o[a]; o[a] = o[b]; o[b] = q; } for (const a of NEG) o[a] = -o[a]; return o; };

const BURST = pose({ y: 0.45, pitch: 0.5, tx: 0.15, hx: -0.55, ax: -2.5, az: 0.65, ex: -0.3, bx: -2.5, bz: 0.65, fx: -0.3, lx: -1.2, kx: 0.7, mx: 0.7, nx: 0.9, eye: 1.7, pup: 0.5, brow: 1.5, mouth: 2, wide: 1.5, head: 1.62, vex: 1.7 }); // 飛び出した瞬間
const SKID = pose({ y: -0.12, tx: -0.1, hx: 0.05, ax: -0.4, az: 1.5, ex: -0.4, bx: -0.4, bz: 1.5, fx: -0.4, lx: -0.5, lz: 0.55, kx: 0.25, mx: -0.2, mz: 0.35, nx: 0.7, eye: 1.45, pup: 0.7, brow: 1.2, mouth: 1.5, wide: 1.2, head: 1.35, vex: 1.4 });
const FROG = pose({ y: -0.2, tx: 1.3, hx: -0.85, ax: -1.5, az: 0.12, ex: 0.2, bx: -1.5, bz: 0.12, fx: 0.2, lx: -0.6, lz: 0.25, kx: 0.9, mx: -0.6, mz: 0.25, nx: 0.9, eye: 1.6, pup: 0.45, brow: -1, mouth: 0.7, wide: 0.6, head: 1.05, vex: 0 }); // 馬とびの馬
const BUM = pose({ y: -0.82, tx: -0.25, hx: 0.1, ax: -1.2, az: 1.1, ex: -0.5, bx: -1.2, bz: 1.1, fx: -0.5, lx: -1.5, lz: 0.4, kx: 0.1, mx: -1.5, mz: 0.4, nx: 0.1, eye: 1.3, brow: -1.2, mouth: 0.9, wide: 0.7, head: 1.12, star: 1, vex: 0 });  // 尻もち

// チョークの投げ方。時刻は 0 = ドアが開く、0.45 = 投げる。P の手で投げる
const W = CHALK.windup, THROW = {
  home: [[0, BURST], [0.16, pose({ tx: -0.2, ty: -0.7, hy: 0.5, ax: -3.5, az: 0.35, ex: -0.9, bx: -1.5, bz: 0.2, lx: 0.2, mx: -0.7, nx: 0.5, eye: 1.4, mouth: 1.3, head: 1.3 })], [0.33, pose({ tx: -0.28, ty: -0.9, hy: 0.6, ax: -3.7, az: 0.35, ex: -1.1, bx: -1.6, bz: 0.2, lx: 0.3, mx: -0.8, nx: 0.4, eye: 1.3, mouth: 1.2, head: 1.22 })],
    [W, pose({ tx: 0.3, ty: 0.25, ax: -2.2, az: 0.15, bx: 0.3, lx: 0.4, mx: -0.5, kx: 0.4, mouth: 1.8, eye: 1.4, head: 1.25 })], [W + 0.14, pose({ tx: 0.6, ty: 0.6, hx: -0.4, ax: -0.7, az: -0.2, bx: 0.7, bz: 0.4, lx: 0.5, mx: -0.6, kx: 0.6, mouth: 1.5, head: 1.18 })], [W + 0.5, pose({ tx: 0.1, ax: -0.4, bx: -2.4, bz: 0.4, fx: -0.9, mouth: 1.2 })]],
  // 野球の投手：足を高く上げて、大きくふみこむ
  pe: [[0, BURST], [0.13, pose({ tx: -0.15, ty: -0.9, hy: 0.8, ax: -1.0, az: -0.3, ex: -1.25, bx: -1.0, bz: -0.3, fx: -1.25, mx: -2.1, nx: 2.0, eye: 1.5, brow: 1.5, mouth: 0.8, wide: 1.4, head: 1.3 })], [0.28, pose({ pitch: -0.28, tx: -0.35, ty: -1.2, hy: 1.0, ax: -3.6, az: 0.9, ex: -0.8, bx: -1.6, bz: 0.4, mx: -2.3, nx: 1.2, eye: 1.6, brow: 1.6, mouth: 1.4, wide: 1.4, head: 1.35 })],
    [W, pose({ y: -0.3, pitch: 0.15, tx: 0.45, ty: 0.4, hx: -0.5, ax: -2.5, az: 0.25, bx: 0.8, bz: 0.7, mx: -1.05, nx: 0.75, lx: 0.95, kx: 0.35, eye: 1.7, brow: 1.6, mouth: 2.1, wide: 1.5, head: 1.45 })], [W + 0.13, pose({ y: -0.32, pitch: 0.2, tx: 0.95, ty: 0.9, hx: -0.8, ax: -0.5, az: -0.5, bx: 1.3, bz: 0.6, mx: -1.0, nx: 0.8, lx: 1.4, kx: 0.9, eye: 1.6, brow: 1.6, mouth: 1.9, wide: 1.5, head: 1.35 })],
    [W + 0.42, pose({ y: -0.2, tx: 0.7, ty: 0.7, hx: -0.6, ax: -0.4, az: -0.4, bx: 1.0, bz: 0.6, mx: -0.8, nx: 0.7, lx: 0.9, kx: 0.9, mouth: 1.4, wide: 1.4, head: 1.2 })], [W + 0.75, pose({ y: -0.06, tx: -0.1, ax: -2.9, az: 0.5, ex: -0.2, bx: -0.2, bz: 0.75, fx: -1.7, lz: 0.3, mz: 0.3, mouth: 1.7, wide: 1.5, brow: 1.4 })]],
  // 教頭：ひざががくがく。下からぽーいと放る
  vice: [[0, pose({ y: 0.2, pitch: 0.35, hx: -0.3, ax: -2.4, az: 0.7, bx: -2.4, bz: 0.7, lx: -0.8, kx: 0.6, mx: 0.4, eye: 1.6, pup: 0.5, brow: -0.8, mouth: 1.3, wide: 0.8, head: 1.35 })], [0.26, pose({ y: -0.12, tx: 0.45, ax: 0.9, az: 0.25, ex: -0.1, bx: -0.6, bz: 0.5, lx: -0.5, kx: 0.9, mx: -0.4, nx: 0.8, eye: 1.3, pup: 0.7, brow: -0.9, mouth: 0.5, wide: 0.7, head: 1.2 })],
    [W, pose({ y: 0.1, tx: -0.3, hx: -0.25, ax: -2.4, az: 0.2, ex: -0.1, bx: 0.5, bz: 0.7, lx: -0.1, mx: 0.4, nx: 0.9, eye: 1.4, pup: 0.6, brow: -1.1, mouth: 1.1, wide: 0.7, head: 1.22 })], [W + 0.4, pose({ y: 0.0, tx: -0.15, hx: -0.3, ax: -2.8, az: 0.3, ex: -0.2, bx: 0.2, bz: 0.5, eye: 1.35, pup: 0.6, brow: -1.1, mouth: 0.7, wide: 0.7 })], [W + 0.9, pose({ y: -0.2, tx: 0.95, hx: -0.75, ax: -1.2, bx: -1.2, lx: -0.6, kx: 0.95, mx: -0.6, nx: 0.95, eye: 1.05, pup: 0.7, brow: -1.2, mouth: 1.1, wide: 0.6 })]],
};

const CHALKS = ['#ffffff', '#ffd92e', '#ff6fae'].map((c) => new THREE.Color(c)), WHITE = new THREE.Color('#ffffff'), DUST = new THREE.Color('#efe3cf'), POWDER = ['#b9dcff', '#ffd92e', '#ff6fae'].map((c) => new THREE.Color(c)); // 白い粉は、クリーム色の壁で消えないよう水色に寄せる
const MAX = { puff: 200, paper: 48, chalk: 8, mark: 20, star: 16, stack: 6 };

/** テストの紙と出席簿の絵（canvas 1枚） */
function drawTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const g = c.getContext('2d'), F = (n, w = 900) => { g.font = `${w} ${n}px "Hiragino Sans","Hiragino Maru Gothic ProN",sans-serif`; };
  const cross = (x, y, r, w) => { g.strokeStyle = '#e8141c'; g.lineWidth = w; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - r, y - r); g.lineTo(x + r, y + r); g.moveTo(x + r, y - r); g.lineTo(x - r, y + r); g.stroke(); };
  g.textBaseline = 'middle';
  // 答案（640×738）
  g.fillStyle = '#fffdf6'; g.fillRect(0, 0, 640, 738); g.strokeStyle = '#38405c'; g.lineWidth = 8; g.strokeRect(20, 20, 600, 698);
  g.fillStyle = '#232a44'; F(64); g.fillText('ぬきうちテスト', 44, 76); g.fillRect(20, 128, 600, 7);
  F(74); g.fillText('① 7×8=54', 44, 420); g.fillText('② 1+1=11', 44, 530); g.fillText('③ 犬=ねこ', 44, 640); for (const y of [420, 530, 640]) cross(552, y, 34, 17);
  g.fillStyle = '#e8141c'; F(210); g.fillText('0点', 150, 262); g.strokeStyle = '#e8141c'; g.lineWidth = 14; g.beginPath(); g.moveTo(150, 358); g.lineTo(540, 346); g.moveTo(170, 376); g.lineTo(530, 366); g.stroke();
  // 束の前（640×272）
  g.fillStyle = '#fffdf6'; g.fillRect(0, 752, 640, 272); g.strokeStyle = '#38405c'; g.lineWidth = 8; g.strokeRect(12, 764, 616, 248);
  g.fillStyle = '#e8141c'; F(230); g.fillText('0点', 40, 892); cross(530, 888, 72, 34);
  // 出席簿（352×480）
  g.fillStyle = '#23283a'; g.fillRect(660, 0, 364, 500); g.fillStyle = '#ff5a1f'; g.fillRect(660, 0, 54, 500); g.fillStyle = '#fffdf6'; g.fillRect(760, 46, 220, 410); g.fillStyle = '#23283a'; F(118); g.textAlign = 'center'; ['出', '席', '簿'].forEach((s, i) => g.fillText(s, 870, 122 + i * 128));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const UV = { sheet: [0, 0, 640, 738], front: [0, 752, 640, 272], book: [660, 0, 364, 500] };
/** 絵の一部を貼った板。verts は左下・右下・右上・左上 */
function decal(area, ...quads) { const g = new THREE.BufferGeometry(), pos = [], uv = [], [x, y, w, h] = area.map((v) => v / 1024); for (const [a, b, c, d] of quads) { pos.push(...a, ...b, ...c, ...a, ...c, ...d); const L = x, R = x + w, T = 1 - y, B = 1 - y - h; uv.push(L, B, R, B, R, T, L, B, R, T, L, T); } g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g; }

/** 床の赤い印。kind 0 = チョークの来る線、1 = テストの落ちる四角、2 = 先生の立つ所。d = [種類, 濃さ, 幅, 長さ]、e = 流れ */
function markMaterial() {
  const m = new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aD; attribute vec2 aE; varying vec4 vD; varying vec2 vE; varying vec2 vQ;').replace('#include <begin_vertex>', '#include <begin_vertex>\n vD=aD; vE=aE; vQ=position.xz;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vD; varying vec2 vE; varying vec2 vQ;').replace('#include <color_fragment>', /* glsl */`
      vec2 p=vQ*vD.zw, h=vD.zw*.5; float e=min(h.x-abs(p.x),h.y-abs(p.y)); vec3 col=vec3(1.,.035,.02); float a=0.;
      if(vD.x<.5){ float w=abs(p.x)/h.x, v=fract((p.y-vE.x)/vE.y+w*.45*h.x/vE.y); a=(1.-smoothstep(.82,1.,w))*(.38+.62*step(.5,v)); a*=smoothstep(0.,3.,h.y-abs(p.y)); }
      else if(vD.x<1.5){ float r=length(max(abs(p)-h*.35,0.)/(h*.65)); float sh=(1.-smoothstep(.55,1.,r))*vE.x; float f=step(.0,e)*step(e,.24); float x=min(abs(p.x*h.y-p.y*h.x),abs(p.x*h.y+p.y*h.x))/length(h); f=max(f,step(x,.17)*step(.45,e)*vE.y); a=max(sh*.72,max(f,.2*vD.y)); col=mix(col,vec3(.05,.01,.03),sh*(1.-f)); }
      else { float c=step(e,.17)*step(.55,max(abs(p.x)/h.x,0.)*step(.5,abs(p.y)/h.y)+step(.5,abs(p.x)/h.x)*step(.5,abs(p.y)/h.y)); a=max(c,.24*step(.0,e)); }
      diffuseColor=vec4(col,a*vD.y);`);
  };
  m.customProgramCacheKey = () => 'schoolMark'; return m;
}

export function createTeacherView(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const paint = paintMaterial(0.42), tex = drawTexture(), paper = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }), v = new THREE.Vector3(), q = new THREE.Quaternion(), eu = new THREE.Euler(), s3 = new THREE.Vector3(), m4 = new THREE.Matrix4(), col = new THREE.Color();
  // --- 数が多い小さな物 ---
  const pools = [];
  const pool = (geo, mat, n, { color = false, shadow = false, order = 0 } = {}) => {
    const mesh = new THREE.InstancedMesh(geo, mat, n); mesh.frustumCulled = false; mesh.castShadow = shadow; mesh.renderOrder = order; if (color) mesh.setColorAt(0, WHITE);
    const p = { mesh, n: 0, max: n, put(x, y, z, rx, ry, rz, sx, sy, sz, c) { if (p.n >= n) return -1; m4.compose(v.set(x, y, z), q.setFromEuler(eu.set(rx, ry, rz)), s3.set(sx, sy, sz)); mesh.setMatrixAt(p.n, m4); if (c) mesh.setColorAt(p.n, c); return p.n++; }, end() { mesh.count = p.n; mesh.visible = p.n > 0; mesh.instanceMatrix.needsUpdate = true; if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true; } };
    root.add(mesh); pools.push(p); return p;
  };
  const one = (fn) => { const b = builder(); fn(b); return b.done(); };
  const puffs = pool(one((b) => b.add(nub, '#ffffff', [0, 0, 0])), paintMaterial(0.55), MAX.puff, { color: true }); const puff = (x, y, z, r, c = WHITE, a = 0) => { if (r > 0.02) puffs.put(x, y, z, a, a * 1.7, 0, r, r, r, c); };
  const papers = pool(decal(UV.sheet, [[-0.44, 0, 0.5], [0.44, 0, 0.5], [0.44, 0, -0.5], [-0.44, 0, -0.5]]), paper, MAX.paper);
  const chalks = pool(one((b) => { b.add(tube(0.175, 0.172, 0.44, 8), '#ffffff', [0, 0, 0.07], [PI / 2, 0, 0]); b.add(tube(0.2, 0.19, 0.32, 8), '#ff3d24', [0, 0, -0.29], [PI / 2, 0, 0]); b.add(tube(0.1, 0.175, 0.16, 8), '#e9e9e9', [0, 0, 0.37], [PI / 2, 0, 0]); }), paintMaterial(0.6), MAX.chalk, { color: true, shadow: true });
  const flames = pool(one((b) => { // 剛速球の尾：外は橙、中は白
    for (const [n, r, L, c, z] of [[7, 0.5, 5.2, '#ff7a1f', 0], [7, 0.4, 4.4, '#ffd34a', 0.05], [7, 0.3, 3.6, '#ffffff', 0.1]]) { b.add(new THREE.ConeGeometry(r, L, n, 1, true), c, [0, 0, -L / 2 + z], [-PI / 2, 0, 0]); }
    b.add(new THREE.SphereGeometry(0.42, 7, 4, 0, PI * 2, 0, PI / 2), '#ffb12e', [0, 0, 0.02], [PI / 2, 0, 0], [1.18, 1, 1.18]);
  }), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide }), 4);
  const arrows = pool(one((b) => { b.add(new THREE.ConeGeometry(0.85, 1.05, 4), '#ff2a1f', [0, 0.52, 0], [PI, 0, 0], [1, 1, 0.45]); b.add(box, '#ff2a1f', [0, 1.5, 0], [0, 0, 0], [0.55, 1.0, 0.3]); }), new THREE.MeshBasicMaterial({ vertexColors: true }), 6); // 上から来る印
  const stars = pool(one((b) => b.add(starGeo(0.24, 0.08), '#ffcf1a', [0, 0, -0.04])), paintMaterial(0.7), MAX.star);
  const marks = (() => { const g = new THREE.PlaneGeometry(1, 1, 1, 24).rotateX(-PI / 2), d = new THREE.InstancedBufferAttribute(new Float32Array(MAX.mark * 4), 4), e = new THREE.InstancedBufferAttribute(new Float32Array(MAX.mark * 2), 2); g.setAttribute('aD', d); g.setAttribute('aE', e); const p = pool(g, markMaterial(), MAX.mark, { order: 2 });
    return { add(kind, x, z, w, l, power, a = 0, b = 1) { if (power <= 0.01 || l <= 0.2) return; const i = p.put(x, 0.07 + kind * 0.01, z, 0, 0, 0, w, 1, l); if (i < 0) return; d.setXYZW(i, kind, power, w, l); e.setXY(i, a, b); d.needsUpdate = e.needsUpdate = true; } }; })();

  // --- 通せんぼの道具 ---
  const squareGeo = one((b) => { // 大きな三角定規：幅 6.4
    const o = [[-3.2, 0], [3.2, 0], [0, 3.2]], i = [[-1.72, 0.6], [1.72, 0.6], [0, 2.32]], C = (c) => new THREE.Color(c);
    for (let k = 0; k < 3; k++) { const n = (k + 1) % 3; for (const [z, c] of [[0.07, '#ffb01f'], [-0.07, '#e88a10']]) b.quad(C(c), [...o[k], z], [...o[n], z], [...i[n], z], [...i[k], z]); b.quad(C('#d9720c'), [...o[k], 0.07], [...o[n], 0.07], [...o[n], -0.07], [...o[k], -0.07]); b.quad(C('#d9720c'), [...i[k], 0.07], [...i[n], 0.07], [...i[n], -0.07], [...i[k], -0.07]); }
    for (let x = -12; x <= 12; x++) b.add(box, '#7a2a08', [x * 0.22, x % 5 ? 0.12 : 0.2, 0.09], [0, 0, 0], [0.05, x % 5 ? 0.2 : 0.36, 0.02]);
  });
  const bookGeo = one((b) => { b.add(box, '#23283a', [0, 0, 0], [0, 0, 0], [1.7, 2.3, 0.16]); b.add(box, '#fffdf6', [0.05, 0, 0], [0, 0, 0], [1.66, 2.2, 0.1]); }), coverGeo = decal(UV.book, [[-0.85, -1.15, 0.1], [0.85, -1.15, 0.1], [0.85, 1.15, 0.1], [-0.85, 1.15, 0.1]]);

  // --- 人 ---
  const cast = {}, all = [];
  const make = (who, geo, tools) => {
    const g = new THREE.Group(), B = {}, spec = MEN[who];
    for (const n of NAMES) { const [up, x, y, z] = BONES[n], b = (B[n] = new THREE.Bone()); b.position.set(x * (/^arm/.test(n) ? spec.bw * 0.93 : /^leg/.test(n) ? min(1.15, spec.bw) : 1), y, z); (up ? B[up] : g).add(b); }
    g.rotation.order = 'ZYX'; const mesh = new THREE.SkinnedMesh(geo, paint); mesh.frustumCulled = false; mesh.castShadow = true; g.add(mesh); mesh.bind(new THREE.Skeleton(NAMES.map((n) => B[n]), NAMES.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    const p = { who, g, B, mesh, size: spec.size ?? 1, used: false }; p.square = p.books = null;
    if (tools) {
      p.square = new THREE.Mesh(squareGeo, paint); p.square.castShadow = true; B.torso.add(p.square);
      p.books = [1, -1].map((s) => { const m = new THREE.Mesh(bookGeo, paint), c = new THREE.Mesh(coverGeo, paper); m.castShadow = true; m.add(c); m.frustumCulled = c.frustumCulled = false; B[s > 0 ? 'foreP' : 'foreN'].add(m); m.position.set(0, -ARM - 0.62, 0.14); m.rotation.z = -s * PI / 2; return m; });
      p.square.frustumCulled = false;
    }
    g.visible = false; root.add(g); all.push(p); return p;
  };
  for (const who of Object.keys(MEN)) { const geo = personGeo(MEN[who]); cast[who] = Array.from({ length: who === 'vice' ? 1 : 2 }, () => make(who, geo, who !== 'vice')); }
  const take = (who) => { const p = cast[who].find((c) => !c.used) ?? all.find((c) => !c.used && c.square); if (!p) return null; p.used = true; p.g.visible = true; tool(p, 0, 0); return p; };
  const tool = (p, kind, k) => { if (!p.square) return; p.square.visible = kind === 1 && k > 0.02; for (const b of p.books) b.visible = kind === 2 && k > 0.02; if (kind === 1) { p.square.position.set(0, -0.12, -0.42); p.square.scale.setScalar(max(k, 0.02)); p.square.rotation.z = (1 - k) * 2.2; } else if (kind === 2) for (const b of p.books) b.scale.setScalar(max(k, 0.02)); };
  /** 姿勢を骨へ。look = 見る向き（遊ぶ人の x） */
  const wear = (p, o, x, z, look = 0, scale = 1) => {
    const { g, B } = p, e = o.eye;
    g.position.set(x, o.y, z); g.rotation.set(o.pitch, o.yaw, o.roll); g.scale.setScalar(scale * p.size);
    B.torso.rotation.set(o.tx, o.ty, o.tz); B.head.rotation.set(o.hx, o.hy, o.hz); B.head.scale.setScalar(o.head);
    B.armP.rotation.set(o.ax, 0, o.az); B.armN.rotation.set(o.bx, 0, -o.bz); B.foreP.rotation.x = o.ex; B.foreN.rotation.x = o.fx;
    B.legP.rotation.set(o.lx, 0, o.lz); B.legN.rotation.set(o.mx, 0, -o.mz); B.shinP.rotation.x = o.kx; B.shinN.rotation.x = o.nx;
    const st = o.star > 0.5 ? 1 : 0; B.eyes.scale.setScalar(e); B.star.scale.setScalar(max(st, 0.001)); for (const s of ['P', 'N']) { const b = B['pup' + s], a = s === 'P' ? 1 : -1, w = B['brow' + s]; b.scale.setScalar(st ? 0.001 : o.pup / e * 1.25); b.position.x = a * 0.225 + clamp(look, -1, 1) * 0.06; w.rotation.z = a * o.brow * 0.52; w.position.y = 0.83 + (e - 1) * 0.16 - o.brow * 0.035; }
    B.mouth.scale.set(o.wide, max(0.12, o.mouth), 1); B.mouth.position.y = 0.3 - (o.mouth - 1) * 0.045; B.vex.scale.setScalar(max(o.vex, 0.001));
  };
  const O = pose({}), R = pose({}), S = pose({});
  /** どなりながら、指さして足を踏み鳴らす */
  const scold = (o, time, seed, look, wide) => {
    const c = sin(time * 11 + seed), jab = sin(time * 15 + seed), L = max(0, c), M = max(0, -c), j = max(0, 1 - abs(c) * 3);
    Object.assign(o, S); o.y = -j * 0.05 + 0.02; o.lx = -L * 1.05; o.kx = L * 1.35; o.mx = -M * 1.05; o.nx = M * 1.35; o.lz = o.mz = 0.12;
    o.tx = 0.2 + jab * 0.07; o.tz = c * 0.06; o.hx = -0.12 + sin(time * 23) * 0.09; o.hz = -c * 0.1; o.mouth = 1.35 + 0.45 * sin(time * 21 + seed); o.wide = 1.2; o.head = 1.2 + 0.03 * c; o.eye = 1.22; o.brow = 1.25; o.vex = 1.15 + 0.2 * sin(time * 13);
    if (wide) { o.ax = o.bx = 0; o.az = 1.52 + c * 0.05; o.bz = 1.52 - c * 0.05; o.ex = o.fx = 0; o.lz = o.mz = 0.42; o.y -= 0.08; o.tx = 0.04; o.tz = c * 0.04; o.lx *= 0.7; o.mx *= 0.7; }
    else { o.ax = -1.85 + jab * 0.18; o.az = clamp(0.3 + look * 0.2, 0, 0.6); o.ex = -0.08 + jab * 0.05; o.ty = 0; o.bx = -2.75 + jab * 0.35; o.bz = 0.95; o.fx = -0.5; }
    return o;
  };
  const steam = (x, y, z, t, seed, power = 1) => { // 頭のてっぺんと両耳から
    for (let i = 0; i < 8; i++) { const k = (t * 1.7 + i / 8 + seed * 0.37) % 1, jet = i % 4, s = jet === 0 || jet === 2 ? 0 : jet - 2, r = sin(PI * min(1, k * 1.15 + 0.08)) * 0.33 * power; puff(x + s * (0.66 + k * 1.1) + sin(k * 9 + i) * 0.07, y + (s ? -0.42 + k * 0.55 : 0.05 + k * 1.25), z - 0.1, r, WHITE, i + k * 2); }
  };
  const poof = (x, z, s, seed, dir, n = 9) => { if (s < 0 || s > 0.75) return; const k = s / 0.75; for (let i = 0; i < n; i++) { const a = hash(seed, i), b = hash(seed, i + 40); puff(x + dir * (0.3 + a * 2.4 * back(k)) + (b - 0.5) * 0.9, 0.18 + a * 0.9 * k, z + 0.35 + (b - 0.3) * 0.9, (0.2 + b * 0.22) * sin(PI * min(1, 0.22 + k * 0.78)), DUST, i + k * 3); } };

  /** 道へ飛び出す先生。x1 = 立つ所 */
  function teacher(run, time, b, o, j, side, x1, wide) {
    const { t } = run, z = -run.gapTo(o), s = t - b.open, seed = o.id + j;
    if (s < 0 || (z > 9 && !o.smash)) return;
    const hit = b.list.find((c) => c.smash && (wide || c === o)), first = b.set.beats[0].list[0].id, who = ROAD[(first + b.k * 2 + j) % 5];
    if (hit && t - hit.smash.t > 1.35) return;
    const p = take(who); if (!p) return;
    const T = b.land - b.open, u = s / T, kind = wide ? 1 + ((first + b.k) % 2) : 0, look = clamp((run.x - x1) / 3.4, -1.5, 1.5);
    if (hit) { // 吹き飛ぶ：くるくる回って尻もちで滑っていく
      const h = t - hit.smash.t, d = hit.smash.side, up = max(0, 1.7 * sin(PI * clamp(h / 0.4))), x = clamp(x1 + d * 5 * (1 - Math.exp(-2.6 * h)), -5.2, 5.2), zz = min(z, -2.5) * Math.exp(-6 * h) - (1 - Math.exp(-6 * h)) * 3 - 24 * h + 15 * h * h;
      Object.assign(O, BUM); O.y += up; O.yaw = d * (h * 13 - h * h * 2.6); O.lx += sin(h * 26) * 0.2; O.mx -= sin(h * 26) * 0.2; O.az += sin(h * 20) * 0.35; O.bz -= sin(h * 20) * 0.35;
      wear(p, O, x, zz, 0, 1 - smooth((h - 1.1) / 0.25)); tool(p, kind, kind ? max(0, 1 - h * 5) : 0);
      for (let i = 0; i < 4; i++) { const a = h * 7 + i * PI / 2; stars.put(x + cos(a) * 0.95, 2.75 + up + sin(a * 2) * 0.1, zz + sin(a) * 0.95, 0, h * 6 + i, 0, 1, 1, 1); }
      if (h > 0.35) for (let i = 0; i < 5; i++) { const k = (h * 3 + i / 5) % 1; puff(x - d * k * 1.3, 0.2 + k * 0.5, zz + 0.5 + k * 2.2, 0.32 * (1 - k), DUST, i + k); }
      return;
    }
    const x0 = side * 6.9, x = lerp(x0, x1, back(u / 0.9)), dir = -side;
    scold(R, time, seed, look, wide);
    if (u < 1.35) { // 飛び出し → つんのめる → 急停止
      const run1 = smooth((u - 0.08) / 0.2), skid = smooth((u - 0.42) / 0.16), calm = smooth((u - 0.88) / 0.42), f = sin(s * 24);
      Object.assign(O, BURST); O.yaw = dir * 0.95; O.hy = -dir * 0.75; O.roll = -dir * 0.22;
      O.lx = lerp(O.lx, f * 1.15, run1); O.mx = lerp(O.mx, -f * 1.15, run1); O.kx = lerp(O.kx, 0.5 - f * 0.5, run1); O.nx = lerp(O.nx, 0.5 + f * 0.5, run1); O.y = lerp(O.y, 0.08 + abs(cos(s * 24)) * 0.12, run1); O.pitch = lerp(0.35, 0.72, run1); O.ax += f * 0.4; O.bx -= f * 0.4; O.head = lerp(1.65, 1.42, run1);
      if (skid > 0) { Object.assign(S, SKID); S.roll = dir * 0.42 * (1 - calm * 0.7); S.yaw = dir * 0.35; S.hy = -dir * 0.3; S.hz = -dir * 0.25; if (dir < 0) { const a = S.lx; S.lx = S.mx; S.mx = a; const c = S.kx; S.kx = S.nx; S.nx = c; } blend(O, O, S, skid); Object.assign(S, BASE); }
      if (calm > 0) blend(O, O, R, calm);
    } else Object.assign(O, R);
    // 真上を飛び越えるとき：馬とび
    const gap = -z, under = run.y > 0.8 && abs(run.x - x1) < (wide ? 3.6 : 1.9) ? smooth((run.y - 0.8) / 0.5) * smooth((15 - gap) / 6) * smooth((gap + 7) / 3) : 0;
    if (under > 0) { blend(O, O, FROG, under); if (wide) { O.az = O.bz = lerp(O.az, 1.3, under); O.ax = O.bx = lerp(O.ax, -0.6, under); } }
    wear(p, O, x, z, look, 1 + 0.16 * (1 - smooth(u / 0.5))); if (kind) tool(p, kind, back((u - 0.4) / 0.45));
    if (under < 0.4 && u > 0.1) steam(x + (O.roll ? -sin(O.roll) * 3 : 0), 3.35 * p.size + O.y + (O.head - 1.1) * 0.9, z, time, seed, smooth((u - 0.3) / 0.4));
    poof(side * 6.0, z, s, seed, dir, 7); poof(x1 + dir * 0.2, z, s - T * 0.42, seed + 5, dir, 11); if (u > 1) { const c = (time * 11 + seed) / PI, k = c % 1, f = Math.floor(c) % 2 ? 1 : -1; for (let i = 0; i < 3; i++) puff(x + f * (0.3 + (wide ? 0.4 : 0)) + (i - 1) * (0.2 + k * 0.7), 0.12 + k * 0.25, z + 0.5, 0.17 * (1 - k), DUST, i); }
  }

  const BASE = pose({}), rel = {};
  const aim = (who, side, s, time, seed, look) => { // 投げる人の姿勢
    keys(O, THROW[who], s); const rest = smooth((s - W - (who === 'pe' ? 0.6 : 0.7)) / 0.3);
    if (rest > 0) { const c = sin(time * (who === 'vice' ? 7 : 12) + seed); O.mouth += c * 0.35 * rest; if (who === 'vice') { O.tx += c * 0.1 * rest; O.hx -= c * 0.08 * rest; } else { O.lx -= max(0, c) * 0.8 * rest; O.kx += max(0, c) * 1.1 * rest; O.hz += c * 0.1 * rest; if (who === 'home') O.bx += sin(time * 17) * 0.35 * rest; else O.ax += c * 0.3 * rest; } }
    if (who === 'vice') { const w = sin(s * 38) * 0.05; O.tz += w; O.lz += w; O.mz -= w; }
    O.yaw += 0.3; if (side > 0) mirror(O); return O;
  };
  /** 投げる手の位置 */
  const hand = (p, side, out) => { p.g.updateMatrixWorld(true); return out.set(0, -ARM - 0.38, 0.05).applyMatrix4(p.B[side < 0 ? 'foreP' : 'foreN'].matrixWorld); };
  for (const who of ['home', 'pe', 'vice']) { rel[who] = {}; for (const side of [-1, 1]) { const p = cast[who][0]; aim(who, side, W, 0, 0, 0); wear(p, O, side * 5.3, 0); rel[who][side] = hand(p, side, new THREE.Vector3()).clone(); } }

  const H = new THREE.Vector3(), plump = (gap) => 1.3 + 0.9 * smooth((gap - 10) / 40), grow = (gap) => 1 + 0.85 * smooth((gap - 22) / 55); // 遠くの投げ手とチョークは、見えるように大きくする
  function thrower(run, time, b) {
    const { t } = run, { who, side } = b, s = t - b.open, z = run.dist() - b.D, C = CHALK[who], seed = b.list[0].id;
    let p = null; H.set(side * 4.8, 2.8, z);
    if (s >= 0 && z < 9) {
      const home = smooth((t - b.end - 0.25) / 0.35); // 投げ終わったら、教室へ引っこむ
      p = home < 1 ? take(who) : null;
      if (p) {
        aim(who, side, s, time, seed, 0); const x = side * lerp(lerp(7.4, 5.3, back(s / 0.17)), 7.4, home);
        wear(p, O, x, z, clamp(-side, -1, 1), grow(-z) * (1 + 0.18 * (1 - smooth(s / 0.35)))); if (s < W) hand(p, side, H);
        if (who !== 'vice') steam(x, (3.35 + (O.head - 1.1) * 0.9) * p.size * grow(-z) + O.y, z, time, seed, smooth(s / 0.3) * (who === 'pe' ? 1.25 : 0.9));
        poof(side * 6.0, z, s, seed, -side, 8); if (who === 'pe') poof(side * 4.8, z + 0.6, s - W + 0.05, seed + 3, -side, 8);
      }
    }
    b.list.forEach((o, i) => {
      const gone = o.smash ? t - o.smash.t : 0, zc = -run.gapTo(o), lx = run.laneX(o.lane), tone = (o.id + b.k) % 3, color = CHALKS[tone], dust = POWDER[tone];
      if (gone > 0.6) return;
      if (o.smash) { for (let k = 0; k < 8; k++) { const a = hash(o.id, k), c = hash(o.id, k + 20); puff(lx + o.smash.side * gone * (3 + a * 9), 1 + gone * (4 + c * 7) - gone * gone * 12, -2 - gone * 18 * c, 0.24 * (1 - gone / 0.6), color, k + gone * 9); } return; }
      if (s < 0) return;
      if (t < o.tSee) { // 投げる前：手に持っている。床の線はもう見える
        const g = i - (b.list.length - 1) / 2; const big = plump(-z); if (p) chalks.put(H.x + g * 0.5, H.y + abs(g) * 0.1, H.z + 0.1, s * 3, g * 0.6, 0, big, big, big, color);
      } else {
        if (zc > 8) return;
        const a = t - o.tSee, k = a / (o.ta - o.tSee), e = 1 - (1 - clamp(k / 0.25)) ** 2, r0 = rel[who][side], G = grow(b.D - run.dist(b.land)), h0 = H.set(side * 5.3 + (r0.x - side * 5.3) * G, r0.y * G, r0.z * G), x = lerp(h0.x, lx, e), y0 = h0.y, zz = zc + h0.z * (1 - e), big = plump(-zc);
        if (who === 'pe') { const y = lerp(y0, 0.95, smooth(k * 1.1)), w = 1 + 0.16 * sin(t * 90); chalks.put(x, y, zz, 0, (1 - e) * (lx - h0.x) * 0.06, t * 30, big, big, big, color); flames.put(x, y, zz - 0.1, 0.05, (1 - e) * (lx - h0.x) * 0.06, t * 20, w * big, w * big, 1 + 0.2 * sin(t * 63)); for (let n = 0; n < 7; n++) { const q0 = (t * 6 + n / 7) % 1; puff(x + sin(n * 2.4) * 0.4 * q0, y + cos(n * 2.4) * 0.4 * q0 + q0 * 0.2, zz - 2 - q0 * 7, 0.26 * (1 - q0), dust, n); } }
        else if (who === 'home') { const y = lerp(y0, 0.95, k) + 4 * 0.55 * k * (1 - k); chalks.put(x, y, zz, t * 13, 0, 0.35, big, big, big, color); for (let n = 0; n < 7; n++) { const q0 = (t * 2.6 + n / 7) % 1, d = q0 * 3.4; puff(x + sin(n * 5 + o.id) * 0.2 * q0, y + 0.1 - q0 * 0.25, zz - 0.3 - d, 0.3 * (1 - q0) + 0.03, dust, n); } }
        else { const y = max(0.6, lerp(y0, 0.95, min(1, k)) + 4 * 2.7 * k * (1 - k)), wob = sin(a * 5.5 + o.id) * 0.4 * (1 - 0.7 * smooth(k)), sp = a * 5.5; chalks.put(x + wob, y, zz, 1.2 + sin(sp) * 0.7, sp, cos(sp * 0.8) * 0.9, big, big, big, color); for (let n = 0; n < 8; n++) { const q0 = (a * 0.9 + n / 8) % 1, ak = a - q0 * 0.8; if (ak < 0) continue; const kk = ak / (o.ta - o.tSee), ee = 1 - (1 - clamp(kk / 0.25)) ** 2; puff(lerp(h0.x, lx, ee) + sin(ak * 5.5 + o.id) * 0.4 + cos(ak * 9) * 0.12, max(0.2, lerp(y0, 0.95, kk) + 10.8 * kk * (1 - kk) - q0 * 0.7), zz - C.u * q0 * 0.8, 0.19 * (1 - q0) + 0.03, dust, n); } }
      }
      // 床の線：遊ぶ人の前から、チョークの下まで
      const far = t < o.tSee ? z : zc, near = 3, len = near - far; if (len < 0.5) return;
      const on = smooth((s + 0.0) / 0.14), blink = t < o.tSee ? 0.75 + 0.25 * sin(t * 50) : 1, pe = who === 'pe', w = pe ? 0.95 : who === 'home' ? 0.6 : 0.42;
      marks.add(0, lx, (near + far) / 2, w, len, on * blink * (pe ? 0.92 : 0.72), (t * C.u * 0.55) % 1000 - (near + far) / 2, pe ? 5 : who === 'home' ? 2.6 : 1.3);
    });
  }

  // --- 抜き打ちテスト ---
  const stackGeo = one((b) => { for (let i = 0; i < 9; i++) { const y = 0.06 + i * 0.12, g = new THREE.BoxGeometry(2.6, 0.108, 3); b.add(g, i % 3 === 1 ? '#ffd9d2' : i % 3 ? '#fffaf0' : '#dfe6f2', [(hash(i, 3) - 0.5) * 0.2, y, (hash(i, 4) - 0.5) * 0.18], [0, (hash(i, 5) - 0.5) * 0.12, 0]); }
    b.add(box, '#2b2d3a', [0, 1.02, -1.38], [0, 0, 0], [0.9, 0.36, 0.34]); b.add(new THREE.TorusGeometry(0.2, 0.04, 4, 8), '#c9ced9', [0, 1.28, -1.3], [0.6, 0, 0]); });
  const faceGeo = mergeGeometries([decal(UV.sheet, [[-1.3, 1.1, 1.5], [1.3, 1.1, 1.5], [1.3, 1.1, -1.5], [-1.3, 1.1, -1.5]]), decal(UV.front, [[-1.33, 0.02, 1.72], [1.33, 0.02, 1.72], [1.33, 1.1, 1.52], [-1.33, 1.1, 1.52]])]);
  const flipGeo = (() => { const g = new THREE.PlaneGeometry(2.5, 2.9, 1, 5), p = g.attributes.position, u = g.attributes.uv, [x, y, w, h] = UV.sheet; for (let i = 0; i < p.count; i++) { const k = p.getY(i) / 2.9 + 0.5; p.setXYZ(i, p.getX(i), k * 2.9, sin(k * PI) * 0.3); u.setXY(i, (x + u.getX(i) * w) / 1024, 1 - (y + (1 - u.getY(i)) * h) / 1024); } return g; })(); // 根もと（y=0）を軸に起き上がる紙
  const stacks = Array.from({ length: MAX.stack }, () => { const g = new THREE.Group(), body = new THREE.Mesh(stackGeo, paint), face = new THREE.Mesh(faceGeo, paper), flips = [0, 1].map(() => new THREE.Mesh(flipGeo, paper)); body.castShadow = true; g.add(body, face, ...flips); g.traverse((m) => { m.frustumCulled = false; }); g.visible = false; root.add(g); return { g, flips, used: false }; });
  function test(run, time, b, o) {
    const { t } = run, z = -run.gapTo(o), x = run.laneX(o.lane), s = t - b.land, FALL = 0.42;
    if (t < b.mark || (z > 9 && !o.smash)) return;
    const gone = o.smash ? t - o.smash.t : -1; if (gone > 1.1) return;
    const near = clamp((t - b.open) / (b.land - b.open)), on = smooth((t - b.mark) / 0.18);
    if (gone < 0) marks.add(1, x, z, 3.0, 3.4, on * (t < b.open ? 0.62 : 1) * (s < 0 ? 0.86 + 0.14 * sin(t * lerp(16, 60, near)) : 1), t < b.open ? 0.35 : lerp(0.5, 1, near), s < 0 ? 1 : 0);
    if (gone < 0 && s < -0.1) { const w = on * (1 + 0.5 * smooth((-z - 25) / 45)) * (t < b.open ? 0.85 : 1.1 + 0.12 * sin(t * 40)); arrows.put(x, 1.1 + 0.7 * abs(sin(t * 9)), z, 0, 0, 0, w, w, w); }
    if (s < -FALL) { // 天井からぱらぱら紙が先に落ちる
      if (t > b.open) for (let i = 0; i < 3; i++) { const k = ((t - b.open) * 1.5 + i / 3) % 1; papers.put(x + sin(k * 7 + i * 2) * 0.8, 9.6 - k * 7, z + cos(i * 3) * 0.8, sin(k * 8 + i) * 0.9, i * 2 + k, cos(k * 7) * 0.7, 0.9, 1, 0.9); }
      return;
    }
    const d = stacks.find((c) => !c.used); if (!d) return; d.used = true; d.g.visible = true;
    if (gone >= 0) { const h = gone, q0 = o.smash.side; d.g.position.set(x + q0 * h * 11, 0.3 + 11 * h - 11 * h * h, min(z, -3) - h * 20); d.g.rotation.set(-h * 6, h * 4 * q0, h * 5); d.g.scale.setScalar(1 - smooth((h - 0.7) / 0.4)); }
    else { const f = clamp(1 + s / FALL), sq = s > 0 ? Math.exp(-s * 9) * cos(s * 30) : 0; d.g.position.set(x, s < 0 ? 9.8 * (1 - f * f) + 0.02 : 0.02 + abs(sin(s * 15)) * 0.35 * Math.exp(-s * 9), z); d.g.rotation.set(s < 0 ? 0.16 * (1 - f) : 0, (hash(o.id) - 0.5) * 0.16, s < 0 ? sin(f * 5) * 0.1 : 0); d.g.scale.set(1 + sq * 0.22, s < 0 ? 1.15 : 1 - sq * 0.38, 1 + sq * 0.16); }
    d.flips.forEach((m, i) => { const c = ((time * 0.8 + i * 0.5 + hash(o.id, 9)) % 1), up = sin(PI * smooth(c)); m.visible = s > 0 || gone >= 0; m.position.set(0, 1.12 + i * 0.02, -1.42); m.rotation.set(PI / 2 - up * 1.75, 0, sin(time * 9 + i) * 0.03 * up); }); // 奥を軸に、ぺらっと起きて、また伏せる
    const a = gone >= 0 ? gone : s; if (a < 0 || a > 1.7) return;
    for (let i = 0; i < 13; i++) { const h1 = hash(o.id, i), h2 = hash(o.id, i + 30), an = (i / 13) * PI * 2 + h1, r = (1.6 + h2 * 2.6) * (1 - Math.exp(-3.2 * a)), y = 0.6 + (4 + h1 * 7) * (1 - Math.exp(-3 * a)) / 2 - max(0, a - 0.25) * (1.3 + h2); if (y < 0.05) continue; papers.put(x + cos(an) * r + sin(a * 6 + i) * 0.3, y, (gone >= 0 ? min(z, -3) - gone * 18 : z) + sin(an) * r * 0.8, sin(a * 5 + i * 2) * 1.1 + 0.6, an + a * 2, cos(a * 6 + i) * 0.9, 0.95, 1, 0.95); }
    if (gone < 0) for (let i = 0; i < 16; i++) { const an = (i / 16) * PI * 2, k = clamp(a / 0.6); if (k < 1) puff(x + cos(an) * (1.4 + back(k) * 1.5), 0.22 + k * 0.35, z + sin(an) * (1.6 + back(k) * 1.3), 0.42 * (1 - k) + 0.03, DUST, i + k * 2); }
  }

  const begin = () => { for (const p of pools) p.n = 0; for (const p of all) p.used = false; for (const d of stacks) d.used = false; };
  const finish = () => { for (const p of pools) p.end(); for (const p of all) if (!p.used) p.g.visible = false; for (const d of stacks) if (!d.used) d.g.visible = false; };
  return {
    hide() { root.visible = false; },
    sync(run, time) {
      root.visible = !run.inside; if (run.inside) return;
      begin(); const { t } = run;
      for (const set of run.sets) for (const b of set.beats) {
        if (t < b.mark || t > b.end + 2.5) continue;
        if (set.kind === 'chalk') { thrower(run, time, b); continue; }
        if (set.kind === 'test') { for (const o of b.list) test(run, time, b, o); continue; }
        if (set.kind !== 'teacher' && set.kind !== 'staff') continue;
        // 立つ所の印。出てくる前から、どの車線がふさがるかを見せる
        const on = smooth((t - b.open) / 0.12) * (t < b.land ? 0.8 + 0.2 * sin(t * 40) : 0.75);
        for (const o of b.list) if (!b.list.some((c) => c.smash) && t > b.open && -run.gapTo(o) < 6) marks.add(2, run.laneX(o.lane), -run.gapTo(o), 3.1, 3.0, on);
        if (b.form === 'pair') b.list.forEach((o, j) => teacher(run, time, b, o, j, o.lane - 1, run.laneX(o.lane), false));
        else { const w = b.form === 'wide'; teacher(run, time, b, b.list[0], 0, b.side, w ? (run.laneX(b.list[0].lane) + run.laneX(b.list[1].lane)) / 2 : run.laneX(b.list[0].lane), w); }
      }
      finish();
    },
    warm(draw) {
      root.visible = true; begin();
      all.forEach((p, i) => { p.used = p.g.visible = true; wear(p, BASE, (i % 5) * 2 - 4, -12 - i); if (p.square) { p.square.visible = true; for (const b of p.books) b.visible = true; } });
      stacks.forEach((d, i) => { d.used = d.g.visible = true; for (const m of d.flips) m.visible = true; d.g.position.set(i - 3, 0, -20); });
      for (const p of pools) p.put(0, 1, -15, 0, 0, 0, 1, 1, 1, p.mesh.instanceColor ? WHITE : undefined);
      for (const p of pools) p.end();
      draw(); begin(); finish(); root.visible = false;
    },
    /** 確認用：形ごとの三角形の数 */
    count: () => ({ ...Object.fromEntries(Object.entries(cast).map(([k, [p]]) => [k, p.mesh.geometry.attributes.position.count / 3])), stack: (stackGeo.attributes.position.count + faceGeo.attributes.position.count) / 3 + 20 }),
  };
}
