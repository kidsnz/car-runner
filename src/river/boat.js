import * as THREE from 'three';
import { createLionMate } from './lion-mate.js';

// 自分の船。低く鋭い高速モーターボートが、流線形の潜水艦に変身する。前は -Z、y=0 が水面。
// dive(k)：0 = 船、1 = 潜水艦。船体・甲板・線は「船の形」と「潜水艦の形」の両方を頂点に持ち（モーフ）、間はなめらかにつながる。
//   風防 → 後ろへ伸びて、透明な丸い操縦席　　左右の縁 → 翼のようなひれ　　船外機 → 引っ込んで、大きなスクリュー　　後ろの翼 → 立ち上がって、潜望鏡つきの背びれ
// 形は全部の船で使い回し、材料だけ船ごとに作る（過去の自分は、材料の opacity で薄くなる。だからこの中では opacity を変えない）
const { lerp, clamp, smoothstep: ss } = THREE.MathUtils;
const PI = Math.PI, V = (x, y, z) => new THREE.Vector3(x, y, z);
const M = (x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)), V(sx, sy, sz));
const fr = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }; // 決まった並びの乱数

// --- 船体：前から後ろへの輪切り。COCK[0]〜COCK[1] は操縦席の穴 ---
const ZB = [-2.32, -2.2, -2.0, -1.76, -1.48, -1.2, -0.9, -0.6, -0.35, -0.1, 0.2, 0.5, 0.8, 1.05, 1.3, 1.55, 1.75];
const ZS = [-2.12, -2.07, -1.95, -1.76, -1.5, -1.22, -0.94, -0.7, -0.5, -0.22, 0.06, 0.34, 0.62, 0.88, 1.12, 1.36, 1.62];
const ST = ZB.length, COCK = [8, 13], SUB = { y: 0.72, w: 0.74, h: 0.6 }, FLOOR = { b: 0.08, s: 0.6 };
const fore = (z) => clamp((-0.5 - z) / 1.82, 0, 1);
const wBoat = (z) => (z < 0.2 ? 0.88 * (1 - ((0.2 - z) / 2.52) ** 1.6) : 0.88 - 0.07 * ((z - 0.2) / 1.55) ** 2);
const round = (z) => (z < -0.3 ? Math.sqrt(Math.max(0, 1 - ((-0.3 - z) / 1.82) ** 2.2)) : 1 - 0.82 * (Math.max(0, z + 0.3) / 1.92) ** 2.6);
const ANG = [-90, -60, -34, -18, -3, 14, 46, 90].map((a) => a * PI / 180);
/** 半分の断面。0 竜骨 → 2 角（チャイン）→ 5 船べり → 6 甲板の色の境目（操縦席では穴のふち）→ 7 真ん中の上 */
function section(i, sub) {
  if (sub) { const p = round(ZS[i]); return ANG.map((a) => [SUB.w * p * Math.cos(a), SUB.y + SUB.h * p * Math.sin(a)]); }
  const z = ZB[i], f = fore(z), w = wBoat(z), c = w * 0.84, top = 0.42 + 0.1 * f * f, kee = lerp(-0.2, 0.44, f ** 2.3), chi = lerp(-0.03, 0.46, f ** 2);
  return [[0, kee], [c * 0.5, lerp(kee, chi, 0.55)], [c, chi], [lerp(c, w, 0.55), lerp(chi, top, 0.35)], [w, lerp(chi, top, 0.72)], [w * 0.97, top], [w * 0.56, top + 0.065 * (1 - f * 0.6)], [0, top + 0.1 * (1 - f * 0.7)]];
}
const SEC = [0, 1].map((sub) => ZB.map((_, i) => section(i, sub)));
/** 船体の表面の点。i = 前後（小数でもよい）、u = 断面の番号（小数でもよい）、off = 表面から浮かせる */
function skin(i, u, off, s, sub) {
  const a = Math.min(ST - 2, Math.floor(i)), t = i - a, j = Math.min(6, Math.floor(u)), v = u - j, S = SEC[sub], q = (n) => [0, 1].map((e) => lerp(S[a][n][e], S[a + 1][n][e], t)), p = q(j), r = q(j + 1);
  const dx = r[0] - p[0], dy = r[1] - p[1], l = Math.hypot(dx, dy) || 1, Z = sub ? ZS : ZB;
  return [s * (lerp(p[0], r[0], v) + dy / l * off), lerp(p[1], r[1], v) - dx / l * off, lerp(Z[a], Z[a + 1], t)];
}
/** 甲板の上の点（番号の札や手すりを置く） */
const idx = (z) => { let i = 0; while (i < ST - 2 && ZB[i + 1] < z) i++; return i + (z - ZB[i]) / (ZB[i + 1] - ZB[i]); };
function onDeck(x, z, off, sub) {
  const i = idx(z), e = Math.abs(skin(i, 6, 0, 1, 0)[0]), r = Math.abs(x) / e, u = r <= 1 ? 7 - r : 6 - (r - 1) / 0.73;
  const p = skin(i, clamp(u, 5, 7), 0, Math.sign(x) || 1, sub); return [p[0], p[1] + off, p[2]];
}

/** 2つの形を持つ部品を集める。c = 色（数なら、塗る色への掛け算） */
function kit() {
  const A = [], B = [], C = [], col = new THREE.Color();
  const put = (c, a, b = a) => { typeof c === 'number' ? col.setRGB(c, c, c) : col.set(c); a.forEach((p, i) => { A.push(...p); B.push(...b[i]); C.push(col.r, col.g, col.b); }); };
  return {
    tri: put,
    quad(c, a, b = a) { put(c, [a[0], a[1], a[2]], [b[0], b[1], b[2]]); put(c, [a[0], a[2], a[3]], [b[0], b[2], b[3]]); },
    /** 2つの形を関数で：f(sub) が4つの点を返す */
    both(c, f) { this.quad(c, f(0), f(1)); },
    add(geo, c, ma = M(), mb = ma) {
      const g = geo.index ? geo.toNonIndexed() : geo, p = g.attributes.position, pick = (m, i) => V(0, 0, 0).fromBufferAttribute(p, i).applyMatrix4(m).toArray();
      for (let i = 0; i < p.count; i += 3) put(typeof c === 'function' ? c(i / 3) : c, [0, 1, 2].map((j) => pick(ma, i + j)), [0, 1, 2].map((j) => pick(mb, i + j)));
    },
    /** 細い棒を点から点へ。a・b = 船の形と潜水艦の形での道すじ */
    pipe(c, a, b, r) {
      const ring = (P) => P.map((p, i) => { const d = V(...P[Math.min(P.length - 1, i + 1)]).sub(V(...P[Math.max(0, i - 1)])).normalize(), s = V(0, 1, 0.01).cross(d).normalize(), t = d.clone().cross(s); return [0, 1, 2, 3].map((j) => { const q = j * PI / 2; return [p[0] + r * (s.x * Math.cos(q) + t.x * Math.sin(q)), p[1] + r * (s.y * Math.cos(q) + t.y * Math.sin(q)), p[2] + r * (s.z * Math.cos(q) + t.z * Math.sin(q))]; }); });
      const X = ring(a), Y = ring(b);
      for (let i = 0; i < a.length - 1; i++) for (let j = 0; j < 4; j++) { const e = (j + 1) % 4, f = (R) => [R[i][j], R[i + 1][j], R[i + 1][e], R[i][e]]; this.quad(c, f(X), f(Y)); }
    },
    done(morph = true) {
      const g = new THREE.BufferGeometry(), f = (a) => new THREE.Float32BufferAttribute(a, 3);
      g.setAttribute('position', f(A)); g.setAttribute('color', f(C)); if (morph) g.morphAttributes.position = [f(B)];
      g.computeVertexNormals(); return g;
    },
  };
}
/** 厚みのある板。pts = [x, z] の輪郭 */
function plate(k, pts, t, m, c = 1) {
  const at = (y) => pts.map(([x, z]) => V(x, y, z).applyMatrix4(m).toArray()), up = at(t), dn = at(-t), n = pts.length;
  for (let i = 1; i < n - 1; i++) { k.tri(c, [up[0], up[i + 1], up[i]]); k.tri(c * 0.8, [dn[0], dn[i], dn[i + 1]]); }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; k.quad(c * 0.9, [up[i], up[j], dn[j], dn[i]]); }
}
const DARK = '#1b2230', STEEL = '#dfe8ee';
/** 風防の点。s = 前→後ろ、u = 右→左。潜水艦では、そのまま丸い天蓋になる */
function glassAt(s, u, sub) {
  const a = PI * u;
  if (sub) { const r = Math.sin(PI * clamp(s, 0.02, 0.985)); return [0.54 * r * Math.cos(a), 1.09 + 0.5 * r * Math.sin(a), 0.19 - 0.76 * Math.cos(PI * s)]; }
  const x = Math.cos(a), b = Math.abs(x) ** 2.2; return [x * lerp(0.54, 0.47, s), 0.45 + 0.04 * (1 - b) + s * lerp(0.3, 0.17, b), -0.62 + s * 0.34 + b * lerp(0.62, 0.52, s)];
}

let SHAPES = null;
function shapes() {
  if (SHAPES) return SHAPES;
  const g = {}, sides = [1, -1];
  const hole = (i) => i >= COCK[0] && i < COCK[1];
  // 船体（船べりの内側まで）と、甲板・座席
  {
    const k = kit(), d = kit(), tone = [0.68, 0.74, 0.9, 1, 1, 0.97, 1];
    for (const s of sides) for (let i = 0; i < ST - 1; i++) for (let j = 0; j < 7; j++) {
      const f = (b) => [skin(i, j, 0, s, b), skin(i + 1, j, 0, s, b), skin(i + 1, j + 0.9999, 0, s, b), skin(i, j + 0.9999, 0, s, b)];
      if (j < 6) k.both(tone[j] - 0.03 * (i & 1), f); else if (!hole(i)) d.both(1 - 0.06 * (i & 1), f);
    }
    for (const s of sides) for (let j = 0; j < 7; j++) { const p = (b) => [skin(ST - 1, j, 0, s, b), skin(ST - 1, j + 0.9999, 0, s, b), [0, b ? SUB.y : 0.2, b ? 1.68 : 1.76]]; k.tri(0.86, p(0), p(1)); } // 船尾の板
    g.hull = k.done();
    // 2人乗りの座席
    const box = new THREE.BoxGeometry(1, 1, 1), seat = (y, z, rx, sx, sy, sz, c) => { for (const x of [-0.235, 0.235]) d.add(box, c, M(x, FLOOR.b + y, z, rx, 0, 0, sx, sy, sz), M(x * 0.95, FLOOR.s + y * 0.92, z - 0.1, rx, 0, 0, sx, sy, sz)); };
    seat(0.17, 0.5, -0.08, 0.38, 0.14, 0.46, (f) => (f >> 1 === 2 ? 1 : 0.8)); seat(0.42, 0.77, 0.2, 0.39, 0.5, 0.11, (f) => (f >> 1 === 4 ? 1 : 0.85)); seat(0.7, 0.83, 0.2, 0.22, 0.12, 0.1, 0.95);
    g.deck = d.done();
  }
  // 速さの線：横腹を走るくさび形の帯と、甲板の両わきの線。濃い縁取りは金物の側（何色でも線が見える）
  const line = kit(), trim = kit();
  const strip = (k, c, off, u0, u1, i0, i1, step = 1) => { for (const s of sides) for (let i = i0; i < i1; i += step) k.both(c, (b) => [skin(i, u0(i), off, s, b), skin(i + step, u0(i + step), off, s, b), skin(i + step, u1(i + step), off, s, b), skin(i, u1(i), off, s, b)]); };
  const sp = (i) => i / (ST - 1), lo = (i) => 4.15 - 0.95 * sp(i) ** 0.8, hi = (i) => 4.62 + 0.1 * sp(i); // 船べりの下で、後ろほど太い
  for (const [a, b] of [[lo, () => 4], [() => 4, hi]]) { const A = (i) => Math.min(a(i), 3.9999), B = (i) => Math.min(b(i), 3.9999); if (b(0) === 4) { strip(line, 1, 0.016, A, B, 1, ST - 1); strip(trim, DARK, 0.008, (i) => A(i) - 0.22, B, 1, ST - 1); } else { strip(line, 1, 0.016, () => 4, hi, 1, ST - 1); strip(trim, DARK, 0.008, () => 4, (i) => hi(i) + 0.16, 1, ST - 1); } }
  strip(line, 1, 0.014, () => 5.62, () => 5.94, 1, ST - 1); strip(trim, DARK, 0.007, () => 5.54, () => 5.9999, 1, ST - 1);
  for (const s of sides) for (let i = 1; i < ST - 1; i++) if (!hole(i)) trim.both(DARK, (b) => [skin(i, 6, 0.007, s, b), skin(i + 1, 6, 0.007, s, b), skin(i + 1, 6.06, 0.007, s, b), skin(i, 6.06, 0.007, s, b)]);
  g.line = line.done();
  {
    const k = trim, lerp3 = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
    // 操縦席の中：壁・床・計器盤
    const edge = (i, s, b) => skin(i, 5.9999, 0, s, b), base = (i, s, b) => { const p = edge(i, s, b); return [p[0] * 0.94, b ? FLOOR.s : FLOOR.b, p[2]]; };
    for (let i = COCK[0]; i < COCK[1]; i++) { for (const s of sides) k.both(i & 1 ? '#3b4558' : '#414c60', (b) => [edge(i, s, b), edge(i + 1, s, b), base(i + 1, s, b), base(i, s, b)]); k.both('#58647a', (b) => [base(i, 1, b), base(i + 1, 1, b), base(i + 1, -1, b), base(i, -1, b)]); }
    for (const i of COCK) for (const s of sides) k.both('#2c3547', (b) => [edge(i, s, b), base(i, s, b), [0, b ? FLOOR.s : FLOOR.b, (b ? ZS : ZB)[i]], skin(i, 6.9999, 0, s, b)]);
    // ハンドルと、運転する人（ヘルメットで顔は見えない）
    const at = (x, y, z, ...r) => [M(x, FLOOR.b + y, z, ...r), M(x * 0.95, FLOOR.s + y * 0.92, z - 0.1, ...r)], X = -0.235;
    k.add(new THREE.TorusGeometry(0.115, 0.02, 4, 10), '#11151d', ...at(X, 0.46, 0.0, -0.45));
    k.add(new THREE.CylinderGeometry(0.19, 0.15, 0.36, 7), (f) => (f & 2 ? '#2b3a5c' : '#324468'), ...at(X, 0.4, 0.55, 0.12, 0, 0, 1, 1, 0.75));
    for (const s of sides) { k.add(new THREE.CylinderGeometry(0.05, 0.06, 0.48, 5), '#2b3a5c', ...at(X + s * 0.15, 0.48, 0.28, PI / 2 - 0.1, 0, s * 0.14)); k.add(new THREE.IcosahedronGeometry(0.06), '#f5f7fa', ...at(X + s * 0.11, 0.49, 0.03)); }
    k.add(new THREE.SphereGeometry(0.175, 10, 7), (f) => { const r = f < 10 ? 0 : 1 + Math.floor((f - 10) / 20); return r < 1 ? '#ff5a3c' : '#fbfcff'; }, ...at(X, 0.74, 0.5, 0.5));
    k.add(new THREE.SphereGeometry(0.182, 8, 3, PI * 1.5 - 1.1, 2.2, 1.15, 0.62), '#16202e', ...at(X, 0.74, 0.495));
    k.add(new THREE.BoxGeometry(0.06, 0.05, 0.2), '#ff5a3c', ...at(X, 0.9, 0.52));
    // 金属の手すり：舳先の両わきと、風防の枠
    for (const s of sides) {
      const zs = [-1.72, -1.6, -1.25, -0.95, -0.72, -0.62], up = [0, 0.1, 0.12, 0.12, 0.1, 0], path = (b) => zs.map((z, i) => { const p = skin(idx(z), 5.3, 0, s, b); return [p[0] * (b ? 0.94 : 1), p[1] + up[i] * (b ? -0.5 : 1), p[2]]; });
      k.pipe(STEEL, path(0), path(1), 0.019);
      const a = (i, b) => path(b)[i]; for (const i of [2, 3]) k.pipe(STEEL, [a(i, 0), [a(i, 0)[0], a(i, 0)[1] - 0.12, a(i, 0)[2] + 0.02]], [a(i, 1), [a(i, 1)[0], a(i, 1)[1] - 0.06, a(i, 1)[2] + 0.02]], 0.014);
    }
    const arch = (s, sub) => Array.from({ length: 13 }, (_, i) => { const p = glassAt(s, i / 12, sub); return [p[0] * 1.01, p[1] + 0.008, p[2]]; });
    k.pipe(STEEL, arch(1, 0), arch(0.56, 1), 0.022); k.pipe(STEEL, arch(0, 0), arch(0.2, 1), 0.018);
    // 甲板の番号札（1つだけ）。後ろから読める向き
    const Z = -1.06, disc = Array.from({ length: 14 }, (_, i) => [0.25 * Math.sin(i / 14 * PI * 2), Z + 0.3 * Math.cos(i / 14 * PI * 2)]);
    const lay = (c, off, p) => { const f = (b) => p.map(([x, z]) => onDeck(x, z, off, b)); k.tri(c, f(0), f(1)); };
    for (let i = 0; i < 14; i++) lay('#ffffff', 0.014, [[0, Z], disc[i], disc[(i + 1) % 14]]);
    const four = (c, off, p) => { lay(c, off, [p[0], p[1], p[2]]); lay(c, off, [p[0], p[2], p[3]]); };
    four(DARK, 0.022, [[-0.12, Z - 0.17], [0, Z - 0.17], [0, Z - 0.1], [-0.12, Z - 0.1]]); four(DARK, 0.022, [[0, Z - 0.17], [0.13, Z - 0.17], [0.13, Z - 0.1], [0, Z - 0.1]]); four(DARK, 0.022, [[0.04, Z - 0.1], [0.13, Z - 0.1], [0.0, Z + 0.18], [-0.09, Z + 0.18]]);
    // 船尾：空気の取り入れ口、赤い尾灯、翼の支え
    for (let i = 0; i < 3; i++) { const z = 1.2 + i * 0.13; for (const s of sides) four('#232b3a', 0.014, [[s * 0.05, z], [s * 0.34, z + 0.03], [s * 0.34, z + 0.09], [s * 0.05, z + 0.06]]); }
    for (const s of sides) {
      k.both('#ff3b30', (b) => (b ? [[s * 0.1, 0.9, 1.55], [s * 0.2, 0.86, 1.5], [s * 0.2, 0.8, 1.52], [s * 0.1, 0.83, 1.57]] : [[s * 0.42, 0.36, 1.77], [s * 0.72, 0.34, 1.77], [s * 0.7, 0.25, 1.77], [s * 0.42, 0.27, 1.77]]));
      k.add(new THREE.BoxGeometry(0.035, 0.66, 0.15), '#2a3242', M(s * 0.36, 0.77, 1.42, 0.16), M(s * 0.03, 0.9, 1.1, 0, 0, 0, 0.4));
    }
    g.trim = k.done();
  }
  // 風防／天蓋のガラス
  { const k = kit(), a = 7, n = 12; for (let i = 0; i < a; i++) for (let j = 0; j < n; j++) k.both(1 - 0.12 * ((i + j) & 1), (b) => [glassAt(i / a, j / n, b), glassAt((i + 1) / a, j / n, b), glassAt((i + 1) / a, (j + 1) / n, b), glassAt(i / a, (j + 1) / n, b)]); g.glass = k.done(); }
  // 左右の縁（付け根が原点、+X へ）。船では細長い張り出し、潜水艦では翼のひれ
  { const k = kit(); plate(k, [[-0.12, -1.05], [0.03, -0.85], [0.15, -0.35], [0.19, 0.3], [0.19, 0.82], [0.1, 0.95], [-0.12, 0.95]], 0.05, M()); g.fin = k.done(false); }
  // 後ろの翼の右半分（付け根が原点）。先に小さな縦の板
  { const k = kit(); plate(k, [[0, -0.15], [0.66, -0.07], [0.68, 0.2], [0, 0.17]], 0.03, M(0, 0, 0, 0.0)); plate(k, [[-0.1, -0.16], [0.12, -0.1], [0.12, 0.22], [-0.1, 0.24]], 0.02, M(0.68, 0, 0, 0, 0, PI / 2), 0.92); g.wing = k.done(false); }
  // 船外機（付け根が原点）：角ばったカバーと、濃い脚
  {
    const k = kit(), d = kit(), ring = (w, z0, z1, y, c = 0.09) => [[w - c, z0], [w, z0 + c], [w * 0.9, z1 - c], [w * 0.9 - c, z1], [-w * 0.9 + c, z1], [-w * 0.9, z1 - c], [-w, z0 + c], [-w + c, z0]].map(([x, z]) => [x, y, z]);
    const stack = (o, c, L) => { for (let l = 0; l < L.length - 1; l++) for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; o.quad(c(l, i), [L[l][i], L[l + 1][i], L[l + 1][j], L[l][j]]); } const T = L[L.length - 1]; for (let i = 1; i < 7; i++) o.tri(c(9, 0), [T[0], T[i + 1], T[i]]); };
    stack(k, (l, i) => (l === 9 ? 1 : 0.95 - 0.07 * (i & 1)), [ring(0.25, -0.1, 0.42, 0.06), ring(0.28, -0.14, 0.5, 0.2), ring(0.26, -0.1, 0.46, 0.4), ring(0.17, 0.0, 0.3, 0.5, 0.06)]);
    stack(d, () => '#2a3242', [ring(0.1, 0, 0.26, -0.72, 0.03), ring(0.12, 0, 0.3, -0.1, 0.03), ring(0.23, -0.08, 0.4, 0.0), ring(0.25, -0.1, 0.43, 0.07)]);
    d.add(new THREE.BoxGeometry(0.4, 0.035, 0.035), STEEL, M(0, 0.24, 0.49)); d.add(new THREE.BoxGeometry(0.28, 0.035, 0.035), STEEL, M(0, 0.31, 0.475)); d.add(new THREE.BoxGeometry(0.3, 0.03, 0.34), '#39445a', M(0, -0.42, 0.18));
    g.cover = k.done(false); g.leg = d.done(false);
  }
  // スクリュー（軸は Z）。反った5枚羽根
  {
    const k = kit(), gold = ['#ffd66b', '#e8ac3a'];
    k.add(new THREE.CylinderGeometry(0.1, 0.13, 0.2, 8).rotateX(PI / 2), '#e8ac3a'); k.add(new THREE.ConeGeometry(0.1, 0.2, 8).rotateX(PI / 2), '#ffe49a', M(0, 0, 0.2));
    const blade = new THREE.SphereGeometry(0.5, 7, 4).scale(0.25, 0.38, 0.05);
    for (let i = 0; i < 5; i++) k.add(blade, (f) => gold[f & 1], new THREE.Matrix4().makeRotationZ(i * PI * 0.4).multiply(M(0, 0.25, 0, 0, 0.6, -0.25)));
    g.screw = k.done(false);
  }
  // 潜望鏡
  {
    const k = kit(), t = (c, geo, ...m) => k.add(geo, c, M(...m));
    t(STEEL, new THREE.CylinderGeometry(0.045, 0.055, 0.5, 7, 1, true), 0, -0.25, 0); t(STEEL, new THREE.SphereGeometry(0.07, 7, 5), 0, 0.01, 0); t('#f4f7f8', new THREE.CylinderGeometry(0.095, 0.065, 0.15, 8).rotateX(-PI / 2), 0, 0.02, -0.08);
    t(DARK, new THREE.CircleGeometry(0.083, 8).rotateY(PI), 0, 0.02, -0.158); t('#6fe3ff', new THREE.CircleGeometry(0.06, 8).rotateY(PI), 0, 0.02, -0.162);
    g.scope = k.done(false);
  }
  // 潜水艦の横の丸窓（軸は +X）：金属の枠と、灯りのともったガラス
  { const k = kit(); k.add(new THREE.TorusGeometry(0.105, 0.028, 5, 12).rotateY(PI / 2), '#eef4f7'); k.add(new THREE.SphereGeometry(0.1, 10, 2, 0, PI * 2, 0, PI / 2).scale(1, 0.35, 1).rotateZ(-PI / 2), (f) => (f & 1 ? '#ffe27a' : '#fff1a8')); g.port = k.done(false); }
  // 前の2灯。船では細い切れ長、潜水艦では丸いライト
  {
    const k = kit(), dome = new THREE.SphereGeometry(0.13, 10, 3, 0, PI * 2, 0, PI / 2).scale(1, 0.6, 1).rotateX(-PI / 2);
    for (const s of sides) { const p = skin(3.3, 4.75, 0.02, s, 0); k.add(dome, 1, M(p[0], p[1], p[2], 0, -s * 0.62, 0, 1.25, 0.42, 0.5), M(s * 0.3, 0.72, -1.88, 0, -s * 0.25, 0)); }
    g.lens = k.done();
  }
  // 光の円すい。細く長く、先へ行くほど消える（足し算で重ねる）
  {
    const pos = [], col = [], n = 12, L = [[0, 0.11, 0.085], [2, 0.24, 0.05], [5, 0.42, 0.02], [9.5, 0.68, 0]], c = new THREE.Color('#ffeeb0');
    const at = (s, l, j) => { const [z, r, b] = L[l], a = j / n * PI * 2; pos.push(s * (0.3 + z * 0.045) + r * Math.cos(a), 0.72 - z * 0.03 + r * Math.sin(a), -1.95 - z); col.push(c.r * b, c.g * b, c.b * b); };
    for (const s of sides) for (let l = 0; l < 3; l++) for (let j = 0; j < n; j++) for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) at(s, l + a, j + b);
    g.beam = new THREE.BufferGeometry(); g.beam.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.beam.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
  g.puff = new THREE.IcosahedronGeometry(1);
  // 水の面。長さ・高さを1で作り、速さで伸ばす：V の航跡、船尾の泡の道、両わきの薄い水の翼、船尾から弧を描く2すじの水の尾
  {
    const sheet = (rows) => {
      const pos = [], col = [], v = (p) => { pos.push(p[0], p[1], p[2]); col.push(1, 1, 1, p[3]); };
      for (const { n, at, both = true } of rows) for (const s of both ? sides : [1]) for (let i = 0; i < n; i++) { const a = at(i / n, i, s), b = at((i + 1) / n, i + 1, s); for (let e = 0; e < a.length - 1; e++) for (const p of [a[e], b[e], b[e + 1], a[e], b[e + 1], a[e + 1]]) v(p); }
      const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); o.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); o.computeVertexNormals(); return o;
    };
    g.wake = sheet([
      { n: 16, at: (t, i, s) => { const x = 0.72 + 0.3 * Math.min(1, t * 5) + t * 1.9, f = (1 - t) ** 1.3 * Math.min(1, t * 9), w = 0.15 + 0.32 * t + 0.07 * (i & 1); return [[s * (x - w * 1.9), 0, t, 0], [s * (x - w * 0.4), 0, t, 0.45 * f], [s * x, 0, t, 0.9 * f]]; } },
      { n: 12, both: false, at: (t, i) => { const w = 0.5 + 0.5 * t + 0.07 * (i & 1), f = 0.6 * (1 - t) ** 1.2, z = 0.3 + 0.7 * t; return [[-w, 0, z, 0], [-w * 0.5, 0, z, f], [w * 0.5, 0, z, f], [w, 0, z, 0]]; } },
    ]);
    g.spray = sheet([
      { n: 9, at: (t, i, s) => { const r = Math.sin(PI * Math.min(1, t * 0.9 + 0.06)) * (i & 1 ? 1 : 0.84), z = -0.95 + t * 2.7, a = (1 - t) ** 0.7; return [[s * 0.78, 0.0, z, 0.7 * a], [s * (0.9 + 0.5 * r), 0.3 * r, z + 0.22, 0.5 * a], [s * (1.0 + 0.95 * r), 0.36 * r, z + 0.5, 0.06 * a]]; } },
      { n: 12, at: (t, i, s) => { const x = 0.2 + 1.35 * t, y = 4 * t * (1 - t), w = 0.05 + 0.2 * t + 0.03 * (i & 1), z = 1.95 + t * 2.2, a = 0.75 * (1 - t * t); return [[s * (x - w), y * 0.8, z, 0.15 * a], [s * x, y, z, a], [s * (x + w), y * 0.82, z, 0.15 * a]]; } },
    ]);
  }
  return (SHAPES = g);
}

/** つやのある塗り。影の側でも色が沈みきらないように、少しだけ自分で光る */
function gloss(color, glow = 0.16, more) {
  const m = new THREE.MeshStandardMaterial({ color, vertexColors: true, flatShading: true, side: THREE.DoubleSide, roughness: 0.28, ...more });
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * ${glow.toFixed(2)};`); };
  m.customProgramCacheKey = () => `boat${glow}`;
  return m;
}

// 並べる物の置き方を計算する入れ物（毎コマ作らない）
const pv = V(0, 0, 0), sv = V(1, 1, 1), qt = new THREE.Quaternion(), eu = new THREE.Euler(), mx = new THREE.Matrix4();
const place = (mesh, i, x, y, z, s, rx = 0, ry = 0, rz = 0, sy = s, sz = s) => mesh.setMatrixAt(i, mx.compose(pv.set(x, y, z), qt.setFromEuler(eu.set(rx, ry, rz)), sv.set(s, sy, sz)));
const TINY = 0.001, PUFF = { v: 24, side: 20, tail: 36 }, PUFFS = PUFF.v + PUFF.side + PUFF.tail, DROPS = 22, PORTS = 4;

export function createBoat() {
  const g = shapes(), group = new THREE.Group(), chassis = new THREE.Group(), bob = new THREE.Group(), water = new THREE.Group(), motor = new THREE.Group();
  group.add(chassis, water); chassis.add(bob); bob.add(motor); // chassis の傾きは main.js。船のゆれは bob
  const paint = { body: gloss('#fff'), roof: gloss('#fff'), wheels: gloss('#fff', 0.24) }, detail = gloss('#fff', 0.2);
  const plain = (o) => new THREE.MeshBasicMaterial(o), foam = (c, glow) => gloss(c, glow, { vertexColors: false, roughness: 0.9 });
  const put = (geo, mat, parent = bob, shadow = false) => { const m = new THREE.Mesh(geo, mat); m.castShadow = shadow; m.frustumCulled = false; parent.add(m); return m; };
  const many = (geo, mat, n, parent = bob) => { const m = new THREE.InstancedMesh(geo, mat, n); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.frustumCulled = false; parent.add(m); return m; };

  const morphs = [put(g.hull, paint.body, bob, true), put(g.deck, paint.roof), put(g.line, paint.wheels), put(g.trim, detail), put(g.lens, plain({ color: '#fff6cf' }))];
  const fins = many(g.fin, paint.wheels, 2), wings = many(g.wing, paint.wheels, 2), ports = many(g.port, gloss('#fff', 0.6), PORTS);
  put(g.cover, paint.wheels, motor, true); put(g.leg, detail, motor);
  const screw = put(g.screw, detail), scope = put(g.scope, detail);
  const glass = put(g.glass, gloss('#a9ecff', 0.3, { transparent: true, opacity: 0.42, depthWrite: false, roughness: 0.08 }));
  const beamMat = plain({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }), beam = put(g.beam, beamMat);
  const sheetMat = plain({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), wake = put(g.wake, sheetMat, water), spray = put(g.spray, sheetMat, water);
  const puffs = many(g.puff, foam('#ffffff', 0.7), PUFFS, water), drops = many(g.puff, foam('#d2f8ff', 0.6), DROPS, water);
  wake.renderOrder = 2; spray.renderOrder = 3; glass.renderOrder = 4; beam.renderOrder = 5;
  wake.visible = spray.visible = puffs.visible = drops.visible = false; // 航跡と泡は sail() が呼ばれた船だけ

  const mate = createLionMate(); bob.add(mate.group); // 助手席のライオン
  let k = -1, flap = 0, wasAir = false, landed = -9;
  function setFins() { // 縁：いったん跳ね上がってから、翼の形に開く
    const o = ss(k, 0.15, 0.9), lift = Math.sin(PI * o) * 0.75;
    for (const s of [1, -1]) place(fins, s > 0 ? 0 : 1, s * lerp(0.8, 0.64, o), lerp(0.1, 0.68, o), lerp(0.72, 0.38, o), lerp(1, 1.85, o), 0, s > 0 ? 0 : PI, lerp(-0.1, 0.16, o) + lift + flap, 1, s * lerp(1, 0.62, o)); // 左は半回転させ、前後を裏返して鏡にする
    fins.instanceMatrix.needsUpdate = true;
  }

  function dive(v) {
    v = clamp(v, 0, 1); if (v === k) return; k = v;
    const h = ss(k, 0.06, 0.74), w = ss(k, 0.22, 0.86), m = ss(k, 0.04, 0.5);
    for (const o of morphs) o.morphTargetInfluences[0] = h;
    const shut = ss(k, 0.14, 0.82); glass.morphTargetInfluences[0] = shut; glass.position.y = 0.16 * Math.sin(PI * shut);
    setFins(); mate.sit(h);
    // 後ろの翼：左右が真上へ折れて、1枚の背びれに
    for (const s of [1, -1]) place(wings, s > 0 ? 0 : 1, s * 0.012 * w, lerp(1.1, 1.02, w) + 0.1 * Math.sin(PI * w), lerp(1.42, 1.22, w), lerp(1, 0.84, w), 0, s > 0 ? 0 : PI, lerp(0.05, PI / 2, w), 1, s * lerp(1, 1.45, w));
    wings.instanceMatrix.needsUpdate = true;
    motor.visible = m < 1; motor.position.set(0, lerp(0.38, 0.6, m), lerp(1.76, 1.0, m)); motor.scale.setScalar(lerp(1, 0.35, m));
    const q = ss(k, 0.36, 0.88), tuck = ss(k, 0.02, 0.34); screw.visible = k < 0.34 || k > 0.37;
    if (k < 0.35) { screw.position.set(0, lerp(-0.26, 0.3, tuck), lerp(2.1, 1.5, tuck)); screw.scale.setScalar(Math.max(TINY, 0.34 * (1 - tuck))); }
    else { screw.position.set(0, lerp(0.42, SUB.y, h), 1.8 + 0.12 * Math.sin(PI * q)); screw.scale.setScalar(Math.max(TINY, q * (1 + 0.2 * Math.sin(PI * q)))); }
    const peep = ss(k, 0.66, 1); scope.visible = k > 0.5; scope.position.set(0, lerp(1.2, 1.86, peep) + 0.05 * Math.sin(PI * peep), 1.2); scope.scale.setScalar(Math.max(TINY, ss(k, 0.5, 0.75))); scope.rotation.y = lerp(2.4, 0, peep);
    const open = ss(k, 0.62, 0.95); ports.visible = open > 0;
    if (ports.visible) { for (let i = 0; i < PORTS; i++) { const s = i % 2 ? -1 : 1, z = i > 1 ? -0.72 : -1.12, a = 0.36, r = round(z); place(ports, i, s * (SUB.w * r * Math.cos(a) + 0.005), SUB.y + SUB.h * r * Math.sin(a), z, Math.max(TINY, open), 0, s > 0 ? 0.12 : PI - 0.12, 0.45); } ports.instanceMatrix.needsUpdate = true; }
    const ray = ss(k, 0.62, 1); beam.visible = ray > 0; beamMat.color.setScalar(ray);
  }

  function sail({ time = 0, speed = 0, lean = 0, air = false, inside = false, taking = false, idle = false, wet: soaked = 0 }) {
    mate.ride({ time, lean, air: air && !taking, idle, inside, wet: soaked });
    const sub = ss(k, 0.3, 1), dry = 1 - sub, v = clamp(speed, 0, 1.3), plane = ss(v, 0, 0.8);
    if (idle) { flap = 0; bob.position.y = 0.035 * Math.sin(time * 1.9) + 0.015 * Math.sin(time * 3.1); bob.rotation.set(0.03 * Math.sin(time * 1.5), 0, 0.045 * Math.sin(time * 1.25)); motor.rotation.y = 0.25 * Math.sin(time * 0.9); }
    else {
      // 滑走：舳先が持ち上がり、船尾だけが水をつかむ。細かく水面を叩いて跳ねる。曲がるときは内側へ深く傾く
      const hit = air ? 0 : dry * (0.35 + 0.65 * v), slap = Math.abs(Math.sin(time * 8.3)) * 0.6 + Math.abs(Math.sin(time * 13.1 + 1)) * 0.4, swim = sub * 0.05 * Math.sin(time * 2.6);
      const nose = dry * (0.035 + 0.1 * plane + (air ? 0.05 : 0)) + hit * 0.035 * (slap - 0.5) + sub * 0.025 * Math.sin(time * 2.6 + 1);
      bob.position.y = dry * 0.1 * plane + hit * 0.05 * slap + swim;
      bob.rotation.set(nose, 0, -lean * (0.13 + 0.3 * dry + 0.22 * sub) + hit * 0.02 * Math.sin(time * 6.1));
      motor.rotation.y = lean * 0.5;
    }
    if (k > 0.5) { // 潜望鏡：見て、止まって、また見る
      const c = time * 0.55, n = Math.floor(c), p = ss(c - n, 0, 0.28), look = (i) => (i % 3 === 0 ? 0 : (fr(i) - 0.5) * 3.6);
      scope.rotation.y = lerp(2.4, lerp(look(n - 1), look(n), p), ss(k, 0.68, 1));
      flap = 0.1 * Math.sin(time * 3.4) * sub; setFins(); beamMat.color.setScalar(ss(k, 0.62, 1) * (0.95 + 0.05 * Math.sin(time * 7)));
    } else if (flap) { flap = 0; setFins(); }
    // --- 水面に残る物 ---
    water.position.y = inside || idle ? 0 : -group.position.y; // 跳ねても、水の物は水面に
    if (wasAir && !air) landed = time; wasAir = air;
    const wet = !idle && !air && !inside ? 1 - ss(k, 0.05, 0.5) : 0, splash = 1 + 0.9 * Math.exp(-Math.max(0, time - landed) * 5), go = 0.5 + 0.5 * v;
    wake.visible = spray.visible = puffs.visible = wet > 0;
    if (wet > 0) {
      const L = (5.5 + 5.5 * v) * wet, bend = (a) => -lean * a * a * 1.6; // 曲がると、航跡が外へ残る
      wake.scale.set(0.85 + 0.15 * go, 1, L); wake.position.set(0, 0.04, -1.3); wake.rotation.y = lean * -0.06;
      const H = Math.min(1.4, (0.65 + 0.75 * v) * splash) * wet, far = 1.7 + 0.5 * v; // 水の尾の高さは 1.6m まで
      spray.scale.set(1, H * (0.94 + 0.06 * Math.sin(time * 17)), 0.75 + 0.25 * v); spray.position.set(0, 0.05, 0.25 * (1 - Math.min(1, v))); spray.rotation.y = lean * -0.1;
      let n = 0;
      for (let i = 0; i < PUFF.v; i++) { // V の字に流れる泡
        const s = i % 2 ? 1 : -1, a = (time * (0.8 + 0.7 * v) + fr(i) * 0.06 + (i >> 1) / (PUFF.v / 2)) % 1, r = wet * splash * go * 0.12 * (0.6 + 0.6 * fr(i + 40)) * ss(a, 0, 0.1) * (1 - a) ** 0.8;
        place(puffs, n++, s * (1.0 + a * 1.75 + 0.14 * fr(i + 9)) + bend(a), 0.03, -0.9 + a * L * 0.86, Math.max(TINY, r), i, a * 4, 0, Math.max(TINY, r * 0.55));
      }
      for (let i = 0; i < PUFF.side; i++) { // 両わきの水の翼のしぶき
        const s = i % 2 ? 1 : -1, a = (time * (1.9 + v) + (i >> 1) / (PUFF.side / 2) + fr(i) * 0.08) % 1, q = fr(i + 60), r = wet * splash * (0.045 + 0.05 * v) * (0.6 + 0.7 * q) * Math.sin(PI * Math.min(1, a + 0.1));
        place(puffs, n++, s * (0.84 + (0.8 + 0.6 * q) * a), 0.05 + (0.5 + 0.5 * q) * H * 0.5 * 4 * a * (1 - a), -0.95 + 1.5 * q + a * 1.4, Math.max(TINY, r), i * 2, a * 5, 0);
      }
      for (let i = 0; i < PUFF.tail; i++) { // 船尾から弧を描く水の尾（2すじ。真ん中は開けて、船尾を見せる）
        const s = i % 2 ? 1 : -1, a = (time * (1.5 + 0.6 * v) + (i >> 1) / (PUFF.tail / 2) + fr(i) * 0.05) % 1, q = fr(i + 20), r = wet * go * (0.045 + 0.06 * a) * (0.6 + 0.7 * q) * ss(a, 0, 0.06) * (1 - ss(a, 0.75, 1));
        place(puffs, n++, s * (0.2 + 1.35 * a) + (fr(i + 5) - 0.5) * (0.1 + 0.4 * a) + bend(a * 0.6), 0.02 + H * 4 * a * (1 - a) * (0.75 + 0.3 * q), 1.95 + a * far * (0.9 + 0.25 * q), Math.max(TINY, r), a * 6, i, 0);
      }
      puffs.instanceMatrix.needsUpdate = true;
    }
    // 跳んでいる間は船底からしずく、海の中ではスクリューから泡の列
    const deep = inside || (k > 0.6 && !idle); drops.visible = (air || deep) && !idle;
    if (drops.visible) {
      if (!deep) water.position.y = 0;
      for (let i = 0; i < DROPS; i++) {
        if (deep) {
          const a = (time * (0.8 + 0.5 * v) + i / DROPS) % 1, turn = i * 2.4 + time * 4, w = 0.14 + 0.3 * a, r = (0.03 + 0.06 * fr(i + 3)) * ss(a, 0, 0.1) * (1 - ss(a, 0.75, 1)) * (1 + a * 0.5);
          place(drops, i, Math.cos(turn) * w - lean * a * a * 1.2, SUB.y + Math.sin(turn) * w * 0.8 + a * a * 1.0, 2.05 + a * (2.4 + 2.6 * v), Math.max(TINY, r), a * 3, i);
        } else {
          const a = (time * 2.1 + fr(i) + i / DROPS) % 1, r = (0.03 + 0.035 * fr(i + 3)) * ss(a, 0, 0.12) * (1 - ss(a, 0.7, 1));
          place(drops, i, (fr(i + 8) - 0.5) * 1.3, -0.12 - a * a * 1.9, -1.1 + 2.8 * fr(i + 15) + a * (0.6 + v), Math.max(TINY, r), 0, i, 0, Math.max(TINY, r * 1.8));
        }
      }
      drops.instanceMatrix.needsUpdate = true;
    }
  }

  dive(0);
  return {
    group,
    chassis,
    setPaint(p) { for (const n in paint) if (p[n]) paint[n].color.set(p[n]); },
    roll(distance) { screw.rotation.z -= distance * 0.9; },
    dive,
    sail,
  };
}
