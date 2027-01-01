import * as THREE from 'three';
import { builder, paintMaterial } from '../builder.js';

// 0点のテスト（敵）・踏んだ時の100点・昇降口のガラス戸・校庭のボールとハードル。ルールは school-run.js
//   敵     … 答案用紙のお化け。赤ペンの「0」が2つ、怒った目になっている。遠くでは頭の上の札が「0点」と読める
//   100点  … 踏むと、目だった 0 0 の前に「1」が書き足されて100点になり、紙飛行機になって昇降口の鍵へ飛ぶ
//   昇降口 … 480 m ごとにある。鍵が開いた周だけ、光と桜があふれて矢印が出る
const DOOR = { x: 8.6, w: 4.2, h: 4.6, first: 240, every: 480 };
const FAR = 185, TAU = Math.PI * 2, RED = '#e3172b', TEAL = '#12cdbb', PAPER = '#fffdf3';
const FONT = '"Hiragino Sans","Hiragino Maru Gothic ProN",sans-serif';
const C = (c) => new THREE.Color(c), clamp = (k) => Math.min(1, Math.max(0, k)), mix = (a, b, k) => a + (b - a) * k;
const smooth = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };
const pop = (k) => { const c = clamp(k); return c <= 0 ? 0 : 1 + 2.7 * (c - 1) ** 3 + 1.7 * (c - 1) ** 2; }; // 少し行きすぎて戻る
const hash = (n) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };
const box = new THREE.BoxGeometry(1, 1, 1);

// ---- 文字と答案の絵：canvas 2枚（答案用紙2つ・赤ペンと札） ----
function canvas(paint) {
  const c = document.createElement('canvas'); c.width = c.height = 1024; paint(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const stroke = (g, w, col, ...lines) => { g.lineWidth = w; g.strokeStyle = col; g.lineCap = g.lineJoin = 'round'; for (const l of lines) { g.beginPath(); l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); } };
const SHEET = [0, 0, 1024, 504], SHEET2 = [0, 512, 1024, 504]; // 答案用紙の絵の場所 [x, y, 幅, 高さ]
function paintSheets(g) {
  for (const [good, y0] of [[false, 0], [true, 512]]) {
    g.save(); g.translate(0, y0); g.fillStyle = PAPER; g.fillRect(0, 0, 1024, 512);
    stroke(g, 5, '#9db7cf', [[30, 74], [994, 74]], [[30, 80], [994, 80]]);
    g.fillStyle = '#4a5568'; g.font = `800 40px ${FONT}`; g.textAlign = 'left'; g.fillText('さんすう テスト', 36, 56); g.fillText('なまえ', 640, 56); stroke(g, 5, '#4a5568', [[780, 62], [985, 62]]);
    const ask = ['① 3+4=', '② 9−5=', '③ 6×2=', '④ 8÷4='], bad = ['34', 'パン', '？', 'ねむい'], ok = ['7', '4', '12', '2'];
    ask.forEach((q, i) => { // 左右の端に2問ずつ。まん中は顔
      const x = i % 2 ? 770 : 24, y = 170 + (i >> 1) * 205;
      g.fillStyle = '#4a5568'; g.font = `800 40px ${FONT}`; g.fillText(q, x, y); stroke(g, 4, '#9db7cf', [[x, y + 82], [x + 215, y + 82]]);
      g.fillStyle = '#26334d'; g.font = `600 48px ${FONT}`; g.fillText((good ? ok : bad)[i], x + 45, y + 66);
      const cx = x + 120, cy = y + 28; g.globalAlpha = 0.92;
      if (good) { g.lineWidth = 15; g.strokeStyle = RED; g.beginPath(); g.ellipse(cx, cy, 92, 72, -0.2, 0, 6.1); g.stroke(); }
      else stroke(g, 24, RED, [[cx - 85, cy - 72], [cx + 78, cy + 80]], [[cx + 88, cy - 80], [cx - 76, cy + 74]]);
      g.globalAlpha = 1;
    });
    g.restore();
  }
}
const FLOWER = [0, 0, 512, 512], TEN = [512, 0, 256, 256], ZERO = [0, 512, 640, 400], PLATE = [640, 512, 384, 400];
function paintInk(g) {
  g.save(); g.translate(256, 256); // 花丸：うずまきと花びら
  g.beginPath(); for (let i = 0; i <= 160; i++) { const a = i / 160 * TAU * 2.6 - 1, r = 16 + 134 * i / 160; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.lineCap = g.lineJoin = 'round'; g.lineWidth = 30; g.strokeStyle = RED; g.stroke();
  g.beginPath(); for (let i = 0; i <= 240; i++) { const a = i / 240 * TAU, r = 168 + 66 * Math.abs(Math.sin(a * 4)); g.lineTo(Math.cos(a) * r, Math.sin(a) * r); } g.closePath(); g.stroke(); g.restore();
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = RED; g.font = `900 236px ${FONT}`; g.fillText('点', 640, 134);
  g.beginPath(); g.roundRect(0, 512, 640, 400, 70); g.fill(); g.fillStyle = '#ffffff'; g.beginPath(); g.roundRect(26, 538, 588, 348, 50); g.fill(); // 「0点」の札
  g.fillStyle = RED; g.font = `900 300px ${FONT}`; g.fillText('0', 190, 724); g.fillText('点', 432, 718); stroke(g, 16, RED, [[70, 868], [570, 860]]);
  g.fillRect(640, 512, 384, 400); g.fillStyle = '#ffffff'; g.fillRect(656, 528, 352, 368); // 戸の札
  g.fillStyle = RED; g.font = `900 132px ${FONT}`; g.fillText('100点', 832, 620, 330); g.fillStyle = '#26334d'; g.font = `900 104px ${FONT}`; g.fillText('の人だけ', 832, 786, 330);
}
/** 絵の一部を貼った板 */
function plate(w, h, [x, y, a, b], nx = 1, ny = 1) {
  const g = new THREE.PlaneGeometry(w, h, nx, ny), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (x + uv.getX(i) * a) / 1024, 1 - (y + (1 - uv.getY(i)) * b) / 1024);
  return g;
}

// ---- 敵の形。原点は2車線のまん中・地面。顔は +Z ----
const W = 4.7, H = 2.3;
/** 反った用紙。右上の角は手前へ折れ、左下はめくれる。奥行きは頂点の色で見せる */
function sheetShape(w, h, rect, curl = 1) {
  const g = plate(w, h, rect, 12, 6).toNonIndexed(), p = g.attributes.position, col = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / w * 2, y = p.getY(i) / h * 2; // -1〜1
    const low = clamp((-x - y - 1.15) / 0.85), top = clamp((x + y - 1.45) / 0.55), wave = 0.1 * Math.sin(x * 3.2 + y);
    p.setXYZ(i, p.getX(i) + (low * 0.25 - top * 0.45) * curl, p.getY(i) + (low * 0.4 - top * 0.42) * curl, (wave + low * 0.75 + top * 0.5) * curl);
    const s = 1 - (0.05 + 0.05 * Math.sin(x * 3.2 + y + 1.4) + 0.16 * low + 0.2 * top) * curl; col.set([s, s, s * 0.98], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); return g;
}
const ring = new THREE.TorusGeometry(1, 0.2, 6, 18), disk = new THREE.CylinderGeometry(1, 1, 1, 14).rotateX(Math.PI / 2);
const zero = (b, x, y, z, w, h, tilt = 0, col = RED) => b.add(ring, col, [x, y, z], [0, 0, tilt], [w, h, 0.5]);
const bar = (b, col, [x, y], [X, Y], z, w, d = 0.14) => b.add(box, col, [(x + X) / 2, (y + Y) / 2, z], [0, 0, Math.atan2(Y - y, X - x)], [Math.hypot(X - x, Y - y) + w * 0.5, w, d]);
const bend = (b, col, pts, z, w, d) => pts.slice(1).forEach((q, i) => bar(b, col, pts[i], q, z, w, d));

function bulkShape() { // 用紙の束と、上の厚い台
  const b = builder();
  [['#f3ead2', 0.03, -0.35], ['#ddd3ba', -0.045, -0.8], ['#f3ead2', 0.02, -1.25]].forEach(([c, r, z], i) => b.add(box, c, [i % 2 ? -0.06 : 0.06, 1.68, z], [0, 0, r], [W + 0.04, H, 0.07]));
  b.add(box, '#e8452f', [0, 1.62, -0.2], [0, 0, 0], [W + 0.34, H + 0.22, 0.1]); // 赤い下じき。用紙のふちどりになる
  b.add(box, '#c9331f', [0, 1.62, -1.6], [0, 0, 0], [W + 0.3, H + 0.1, 0.12]);
  ['#fffaf0', '#d9cfb6', '#fffaf0', '#cfc4a8'].forEach((c, i) => b.add(box, c, [(i % 2 - 0.5) * 0.1, 2.97 - i * 0.075, -0.72], [0, (i % 2 - 0.5) * 0.02, 0], [W + 0.42, 0.075, 2.05]));
  for (const x of [-1.35, 0, 1.35]) { const v = (px, pz) => [x + px, 3.02, -0.72 + pz], t = C(TEAL); b.tri(t, v(-0.55, -0.35), v(0.55, -0.35), v(0, 0.65)); b.quad(t, v(-0.22, -0.8), v(0.22, -0.8), v(0.22, -0.35), v(-0.22, -0.35)); } // 踏む所の印
  return b.done();
}
const TEETH = 7;
function mouthShape(open) { // ギザギザに破れた口。上下の歯は、破れた紙
  const b = builder(), w = 1.36, z = 0.22, top = [], low = [];
  for (let i = 0; i <= TEETH * 2; i++) { const k = i / TEETH - 1, e = Math.sqrt(Math.max(0, 1 - k * k)); top.push([k * w, 0.34 * e + 0.1 * k * k, z]); low.push([k * w, -open * e + 0.1 * k * k, z]); }
  for (let i = 0; i < TEETH * 2; i++) { b.quad(C(i % 2 ? '#5b0f22' : '#6d1428'), top[i], top[i + 1], low[i + 1], low[i]); bar(b, RED, top[i], top[i + 1], z, 0.1); bar(b, RED, low[i], low[i + 1], z, 0.1); }
  for (let i = 0; i < TEETH; i++) {
    const a = top[i * 2], m = top[i * 2 + 1], c = top[i * 2 + 2], L = 0.26 + 0.14 * hash(i), z1 = z + 0.12; b.tri(C(i % 2 ? '#ffffff' : '#ece6d6'), [a[0], a[1], z1], [c[0], c[1], z1], [m[0] + 0.05, m[1] - L, z1 + 0.05]);
    if (i && i < TEETH - 1) { const p = low[i * 2], q = low[i * 2 + 2], n = low[i * 2 + 1]; b.tri(C(i % 2 ? '#ece6d6' : '#ffffff'), [p[0], p[1], z1], [q[0], q[1], z1], [n[0], n[1] + 0.18 + 0.12 * hash(i + 9), z1 + 0.05]); }
  }
  b.add(disk, '#ff6f7f', [0.1, -open * 0.72, z + 0.02], [0, 0, 0], [0.55, open * 0.26, 0.06]);
  return b.done();
}
const EYE = { x: 0.82, y: 2.12, w: 0.58, h: 0.66 };
function eyesShape(sad) {
  const b = builder(), z = 0.24;
  for (const s of [-1, 1]) {
    const x = s * EYE.x;
    b.add(disk, '#ffffff', [x, EYE.y, z - 0.04], [0, 0, 0], [EYE.w, EYE.h, 0.08]); zero(b, x, EYE.y, z, EYE.w, EYE.h, -s * 0.1);
    const dx = sad ? s * 0.02 : -s * 0.12, dy = sad ? -0.14 : -0.12;
    b.add(disk, '#17151f', [x + dx, EYE.y + dy, z + 0.05], [0, 0, 0], [sad ? 0.21 : 0.24, sad ? 0.26 : 0.3, 0.08]); b.add(disk, '#ffffff', [x + dx + 0.08, EYE.y + dy + 0.12, z + 0.1], [0, 0, 0], [0.075, 0.09, 0.05]);
    // 太い眉（赤ペンの線）。怒り＝内がわが下がる、しょんぼり＝外がわが下がる
    const inner = [x - s * 0.62, EYE.y + (sad ? 0.98 : 0.36)], outer = [x + s * 0.66, EYE.y + (sad ? 0.56 : 0.92)];
    bar(b, sad ? '#8a2030' : '#a80f20', inner, outer, z + 0.16, sad ? 0.17 : 0.27, 0.2);
    if (sad) for (const [d, r] of [[0.5, 0.2], [0.95, 0.15]]) b.add(new THREE.OctahedronGeometry(1), '#5cc8ff', [x + s * 0.32, EYE.y - 0.3 - d, z + 0.18], [0, 0, 0], [r * 0.8, r * 1.4, r * 0.6]);
  }
  if (sad) bend(b, '#8a2030', [-0.7, -0.42, 0, 0.42, 0.7].map((x) => [x, 1.12 - 0.62 * x * x + 0.05 * Math.sin(x * 20)]), z, 0.15);
  return b.done();
}
function legShape() { // 鉛筆の足。上が原点、先が下
  const b = builder(), r = 0.25, L = 0.5, hex = (r0, r1, h, c, y) => b.add(new THREE.CylinderGeometry(r0, r1, h, 6), c, [0, y, 0]);
  hex(r, r, L, (f) => (f % 4 < 2 ? '#ffc21c' : '#f2a900'), -L / 2); hex(r * 1.03, r * 1.03, 0.16, '#cfd6dd', 0.08); hex(r, r, 0.2, '#ff8f9f', 0.26);
  hex(r, r * 0.38, 0.3, '#f0cf9a', -L - 0.15); hex(r * 0.38, 0.02, 0.2, '#2b2a33', -L - 0.4); return b.done();
}
function swordShape() { // 赤ペンの剣。にぎる所が原点、先は +y
  const b = builder(); b.add(new THREE.CylinderGeometry(0.2, 0.2, 1.7, 7), (f) => (f % 4 < 2 ? '#f0263a' : '#d3142a'), [0, 0.95, 0]); b.add(new THREE.CylinderGeometry(0.23, 0.23, 0.14, 7), '#ffffff', [0, 1.72, 0]);
  b.add(new THREE.CylinderGeometry(0.05, 0.2, 0.42, 7), '#ffe9e0', [0, 2.0, 0]); b.add(new THREE.CylinderGeometry(0.015, 0.06, 0.24, 5), '#a80f20', [0, 2.3, 0]);
  b.add(box, '#ffc21c', [0, 0.18, 0], [0, 0, 0], [0.8, 0.14, 0.34]); b.add(new THREE.IcosahedronGeometry(0.27, 1), PAPER, [0, -0.05, 0]); return b.done();
}
function shieldShape() { // 消しゴムの盾
  const b = builder(); b.add(box, '#ffffff', [0, 0.36, 0.1], [0, 0, 0.08], [0.72, 0.62, 0.36]); b.add(box, '#3b83ee', [0, -0.12, 0.1], [0, 0, 0.08], [0.78, 0.66, 0.42]); b.add(box, '#ffffff', [0, -0.12, 0.1], [0, 0, 0.08], [0.8, 0.14, 0.44]);
  b.add(new THREE.IcosahedronGeometry(0.25, 1), PAPER, [0.3, -0.1, -0.05]); return b.done();
}
function arrowShape() { // 青緑の下向き矢印（白いふち）。先が原点
  const b = builder(), turn = [0, Math.PI / 4, 0];
  b.add(new THREE.ConeGeometry(0.95, 1.05, 4).rotateX(Math.PI), TEAL, [0, 0.525, 0]); b.add(box, TEAL, [0, 1.4, 0], turn, [0.62, 0.7, 0.62]);
  b.add(new THREE.CylinderGeometry(1.04, 1.04, 0.14, 4), '#ffffff', [0, 1.08, 0]); b.add(box, '#ffffff', [0, 1.8, 0], turn, [0.72, 0.12, 0.72]); return b.done();
}

// ---- 100点 ----
function oneShape() { const b = builder(); bend(b, RED, [[-0.42, 0.42], [0.08, 0.86], [0.08, -0.86]], 0, 0.36, 0.22); bar(b, RED, [-0.36, -0.86], [0.5, -0.86], 0, 0.3, 0.22); return b.done(); }
function zerosShape() { const b = builder(); for (const x of [-0.78, 0.78]) zero(b, x, 0, 0, 0.56, 0.82, -0.06); return b.done(); }
function smileShape() { // 0 0 の中の笑った目と、大きな口
  const b = builder(), col = '#26222e';
  for (const x of [-0.78, 0.78]) { bend(b, col, [[-0.27, -0.12], [-0.13, 0.14], [0.13, 0.14], [0.27, -0.12]].map(([p, q]) => [x + p, q]), 0.06, 0.13); b.add(disk, '#ff9fae', [x * 1.75, -1.12, 0.04], [0, 0, 0], [0.26, 0.17, 0.05]); }
  const n = 8, P = (i) => { const a = Math.PI * (1 + i / n); return [Math.cos(a) * 0.82, -1.0 + Math.sin(a) * 0.52, 0.06]; };
  for (let i = 0; i < n; i++) b.tri(C('#8f1a2c'), [0, -1.0, 0.06], P(i), P(i + 1));
  b.add(disk, '#ff7f8f', [0, -1.3, 0.08], [0, 0, 0], [0.36, 0.15, 0.04]); b.add(box, '#ffffff', [0, -1.06, 0.08], [0, 0, 0], [1.3, 0.12, 0.05]); return b.done();
}
function burstShape(n, r0, r1, colors, z) { // 放射の光
  const b = builder();
  for (let i = 0; i < n; i++) { const p = (i / n) * TAU, w = TAU / n * 0.27, r = r1 * (i % 2 ? 0.8 : 1), at = (a, q) => [Math.cos(p + a) * q, Math.sin(p + a) * q, z]; b.quad(C(colors[i % colors.length]), at(-w * 0.3, r0), at(w * 0.3, r0), at(w, r), at(-w, r)); }
  return b.done();
}
function jetShapes() { // 紙飛行機（先は -Z）と、翼に書いてある赤い 100
  const b = builder(), n = [0, 0, -1.7], t = 1.3, d = builder();
  for (const s of [-1, 1]) { b.tri(C(s < 0 ? '#ffffff' : '#ece7da'), n, [s * 1.5, 0.22, t], [s * 0.1, 0.05, t]); b.tri(C('#d8d0bd'), n, [s * 0.1, 0.05, t], [0, -0.55, t]); }
  bar(d, RED, [-0.62, -0.26], [-0.62, 0.26], 0, 0.15, 0.03); for (const x of [-0.24, 0.42]) zero(d, x, 0, 0, 0.17, 0.25);
  return [b.done(), d.done()];
}

// ---- 昇降口。原点は開口のまん中の床、手前が +Z ----
function doorShapes() {
  const F = '#7fa3b5', F2 = '#a9c6d3', hw = DOOR.w / 2, h = DOOR.h, L = hw - 0.17, out = {}; // L = 戸1枚の幅
  const make = (k, fill) => { const b = builder(); fill(b); out[k] = b.done(); };
  make('frame', (b) => {
    for (const s of [-1, 1]) b.add(box, F, [s * (hw - 0.08), h / 2, 0], [0, 0, 0], [0.16, h, 0.4]);
    b.add(box, F, [0, h - 0.09, 0], [0, 0, 0], [DOOR.w, 0.18, 0.4]); b.add(box, '#d9b24a', [0, 0.03, 0], [0, 0, 0], [DOOR.w, 0.06, 0.5]);
  });
  make('leaf', (b) => { // 蝶番が原点、+x へのびる
    const y1 = h - 0.22, B = (x, y, w, H2, c = F2, d = 0.14) => b.add(box, c, [x, y, 0], [0, 0, 0], [w, H2, d]);
    B(0.1, y1 / 2, 0.2, y1); B(L - 0.1, y1 / 2, 0.2, y1); B(L / 2, y1 - 0.11, L, 0.22); B(L / 2, 0.4, L, 0.72); B(L / 2, 0.4, L - 0.5, 0.42, '#c5dbe4', 0.18); B(L / 2, 1.75, L, 0.14); B(L - 0.27, 2.0, 0.09, 0.9, '#ffd23c', 0.4);
  });
  make('glass', (b) => { b.add(box, '#cdeefa', [L / 2, 2.55, 0], [0, 0, 0], [L - 0.3, 3.5, 0.03]); for (const [x, w] of [[0.45, 0.22], [0.85, 0.1]]) b.quad(C('#ffffff'), [x, 2.0, 0.03], [x + w, 2.0, 0.03], [x + w + 0.6, 4.1, 0.03], [x + 0.6, 4.1, 0.03]); });
  make('yard', (b) => { // 戸のむこう：校庭の空と桜。左は廊下の壁の裏へはみ出さない
    const Z = -5, l = -1.93, r = 4.6, sand = C('#dfc58a'), sky = ['#eaf9ff', '#a9e2ff', '#63c1fb'].map(C), ys = [0.9, 2.6, 5.4];
    const ringWall = (c, y0, y1) => { b.quad(c, [l, y0, Z], [r, y0, Z], [r, y1, Z], [l, y1, Z]); b.quad(c, [l, y0, 0], [l, y0, Z], [l, y1, Z], [l, y1, 0]); b.quad(c, [hw, y0, 0], [r, y0, Z], [r, y1, Z], [hw, y1, 0]); };
    b.quad(C('#f1dba6'), [l, 0.02, 0], [hw, 0.02, 0], [r, 0.02, Z], [l, 0.02, Z]); ringWall(sand, 0, ys[0]); ringWall(sky[0], ys[0], ys[1]); ringWall(sky[1], ys[1], ys[2]); b.quad(sky[2], [l, 5.4, 0], [hw, 5.4, 0], [r, 5.4, Z], [l, 5.4, Z]);
    for (const [x, y, q] of [[-1.0, 3.1, 0.85], [0.1, 3.7, 0.8], [-0.2, 2.7, 0.7], [2.6, 2.9, 1.1], [3.6, 3.5, 0.9]]) b.add(new THREE.IcosahedronGeometry(q, 1), (f) => ['#ffb3d1', '#ffc9df', '#ffa3c6'][f % 3], [x, y, Z + 0.5], [0, 0, 0], [1, 0.85, 0.3]);
    for (const x of [-0.6, 3]) b.add(box, '#8a5a44', [x, 1.5, Z + 0.35], [0, 0, 0.06], [0.24, 2, 0.1]);
  });
  make('lock', (b) => { // 南京錠：上のつると胴
    b.add(new THREE.TorusGeometry(0.42, 0.12, 6, 12, Math.PI), '#dfe6ee', [0, 0.5, 0]); for (const s of [-1, 1]) b.add(box, '#c3ccd8', [s * 0.42, 0.42, 0], [0, 0, 0], [0.22, 0.3, 0.22]);
    b.add(new THREE.CylinderGeometry(0.78, 0.7, 1.05, 8), (f) => ['#ffc928', '#f4b400', '#ffd84f'][(f >> 1) % 3], [0, -0.18, 0], [0, 0, 0], [1, 1, 0.45]); b.add(disk, '#5a3a10', [0, -0.08, 0.36], [0, 0, 0], [0.17, 0.17, 0.08]); b.add(box, '#5a3a10', [0, -0.34, 0.35], [0, 0, 0], [0.15, 0.42, 0.08]);
  });
  make('chain', (b) => { const link = new THREE.TorusGeometry(0.17, 0.05, 4, 8); for (const s of [-1, 1]) for (let i = 0; i < 9; i++) { const k = i / 4 - 1; b.add(link, i % 2 ? '#9aa6b5' : '#c3ccd8', [k * 1.75, s * k * 0.85, 0.1], [i % 2 ? 1.2 : 0.2, 0, s * 0.45], [1.25, 0.9, 1]); } });
  { // 廊下へのびる光。先へ行くほど消える
    const pos = [], col = [], g = (k) => new THREE.Color(1, 0.93, 0.72).multiplyScalar(k).toArray(), q = (p, ks) => { for (const i of [0, 1, 2, 0, 2, 3]) { pos.push(...p[i]); col.push(...g(ks[i])); } };
    q([[-hw + 0.1, 0.07, 0.2], [hw - 0.1, 0.07, 0.2], [hw - 1.6, 0.07, 17], [-hw - 6.9, 0.07, 17]], [0.75, 0.75, 0, 0]);
    for (const [x, w, d] of [[-1.5, 0.8, -4.2], [-0.3, 0.6, -2.6], [0.8, 0.9, -1.4]]) q([[x, 4.4, 0.2], [x + w, 4.4, 0.2], [x + w * 2 + d, 0.1, 12], [x + d, 0.1, 12]], [0.42, 0.42, 0, 0]);
    out.beam = new THREE.BufferGeometry(); out.beam.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.beam.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
  make('flow', (b) => { // 床の矢印。奥向き
    const flat = (k, y, c) => b.add(new THREE.ShapeGeometry(new THREE.Shape([[-1, -0.5], [0, 0.5], [1, -0.5], [1, 0.15], [0, 1.15], [-1, 0.15]].map(([x, q]) => new THREE.Vector2(x * (k ? 1.17 : 1), (q - 0.32) * (k ? 1.28 : 1) + 0.32)))).rotateX(-Math.PI / 2), c, [0, y, 0]);
    flat(1, 0, '#ffffff'); flat(0, 0.02, TEAL);
  });
  return out;
}

// ---- 校庭 ----
function ballShapes() { // 大玉（赤白のしま）・サッカーボール・ドッジボール。原点は玉のまん中
  const R = 0.8, fine = new THREE.IcosahedronGeometry(R, 4), p = fine.attributes.position, ico = new THREE.IcosahedronGeometry(1, 0).attributes.position, tops = [];
  for (let i = 0; i < ico.count; i++) { const q = new THREE.Vector3().fromBufferAttribute(ico, i); if (!tops.some((t) => t.distanceTo(q) < 0.01)) tops.push(q); }
  const mid = (f) => { const v = new THREE.Vector3(), a = new THREE.Vector3(); for (let k = 0; k < 3; k++) v.add(a.fromBufferAttribute(p, f * 3 + k)); return v.normalize(); };
  const make = (color) => { const b = builder(); b.add(fine, color, [0, 0, 0]); return b.done(); };
  const b = builder(), n = 12, m = 7, P = (i, j) => { const a = i / n * TAU, e = j / m * Math.PI; return [Math.cos(a) * Math.sin(e) * R, Math.cos(e) * R, Math.sin(a) * Math.sin(e) * R]; };
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) { const c = C(!j || j === m - 1 ? '#ffd23c' : (i >> 1) % 2 ? '#ffffff' : '#f0263a'); if (j) b.tri(c, P(i, j), P(i + 1, j), P(i + 1, j + 1)); if (j < m - 1) b.tri(c, P(i, j), P(i + 1, j + 1), P(i, j + 1)); }
  return [b.done(), make((f) => { const q = mid(f); return tops.some((t) => t.dot(q) > 0.925) ? '#26242e' : '#ffffff'; }), make((f) => { const q = mid(f); return Math.abs(q.y) < 0.13 || Math.abs(q.x) < 0.1 ? '#fff3c4' : '#ff7a14'; })];
}
function hurdleShape() {
  const b = builder(), n = 7, w = 2.7 / n; for (let i = 0; i < n; i++) b.add(box, i % 2 ? '#ffffff' : '#f0263a', [-1.35 + w * (i + 0.5), 0.98, 0], [0, 0, 0], [w, 0.4, 0.1]);
  for (const s of [-1, 1]) { b.add(box, '#ffffff', [s * 1.2, 0.5, -0.04], [0, 0, 0], [0.12, 0.98, 0.1]); b.add(box, '#2f7de0', [s * 1.2, 0.06, 0.02], [0, 0, 0], [0.16, 0.12, 0.78]); } b.add(box, '#dfe6ee', [0, 0.45, -0.04], [0, 0, 0], [2.4, 0.08, 0.08]); return b.done();
}

export function createTestView(scene) {
  const root = new THREE.Group(), hall = new THREE.Group(), yard = new THREE.Group(); root.visible = false; root.add(hall, yard); scene.add(root);
  const flat = (more) => new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, ...more }), glowing = { vertexColors: true, transparent: true, depthWrite: false, fog: false };
  const paint = paintMaterial(0.42), clear = flat({ vertexColors: true, fog: false }), sheets = flat({ map: canvas(paintSheets), vertexColors: true }), ink = flat({ map: canvas(paintInk), transparent: true, alphaTest: 0.25, fog: false });
  const add = (to, geo, mat, cast) => { const m = new THREE.Mesh(geo, mat); m.castShadow = !!cast; to.add(m); return m; }, group = (to) => { const g = new THREE.Group(); to.add(g); return g; }, seen = (m, on) => { m.visible = on; return on; };

  // 敵
  const foe = group(hall), body = group(foe), front = group(body); front.position.y = 1.62; front.rotation.x = -0.07;
  add(front, sheetShape(W, H, SHEET), sheets, true); add(body, bulkShape(), paint, true);
  const face = group(front); face.position.y = -1.62;
  const angry = add(face, eyesShape(false), paint), sad = add(face, eyesShape(true), paint), mouth = add(face, mouthShape(0.42), paint); mouth.position.y = 1.05;
  const sword = add(body, swordShape(), paint, true), shield = add(body, shieldShape(), paint, true), legGeo = legShape();
  const legs = [[-1.6, 0], [1.6, 0], [-1.6, -1.35], [1.6, -1.35]].map(([x, z], i) => ({ m: add(foe, legGeo, paint, true), x, z, way: i % 3 ? 1 : -1 }));
  const sign = add(foe, plate(3, 1.875, ZERO), ink), arrowGeo = arrowShape(), arrow = add(foe, arrowGeo, clear);

  // 100点
  const win = group(hall), card = group(win); add(card, sheetShape(6.5, 3.25, SHEET2, 0.35), sheets);
  const back = add(card, box, flat({ color: '#ffc21c', fog: false })); back.scale.set(6.85, 3.6, 0.08); back.position.z = -0.12;
  const smile = group(card); smile.position.set(-0.1, 0.42, 0.3); add(smile, zerosShape(), clear); add(smile, smileShape(), clear);
  const one = add(card, oneShape(), clear), ten = add(card, plate(1.9, 1.9, TEN), ink), flower = add(card, plate(2.7, 2.7, FLOWER), ink), rays = add(win, burstShape(16, 1.5, 6.2, ['#ffd23c', '#fff0a0'], -0.4), flat({ ...glowing, opacity: 0.8 }));
  const jet = group(hall), [jetGeo, jetInk] = jetShapes(); add(jet, jetGeo, clear); const jetText = add(jet, jetInk, clear); jetText.rotation.x = -1.4; jetText.position.set(0, 0.22, 0.75); jetText.scale.setScalar(1.15);
  const tail = add(jet, new THREE.ConeGeometry(0.42, 7, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 4.9), flat({ color: '#ffd23c', transparent: true, opacity: 0.6, depthWrite: false, fog: false }));
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), flakeMat = flat({ fog: false });
  const flakes = (n, geo, colors) => { const m = new THREE.InstancedMesh(geo, flakeMat, n); m.frustumCulled = false; for (let i = 0; i < n; i++) { m.setColorAt(i, C(colors[i % colors.length])); m.setMatrixAt(i, M.makeScale(0, 0, 0)); } m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); hall.add(m); return m; };
  const put = (m, i, x, y, z, a, b, c, s) => m.setMatrixAt(i, M.compose(P.set(x, y, z), Q.setFromEuler(E.set(a, b, c)), S.set(s, s, s)));
  const PAPERS = 90, PETALS = 70, confetti = flakes(PAPERS, new THREE.PlaneGeometry(0.34, 0.2), ['#ff4d6d', '#ffd23c', '#3bc9ff', '#6fcf6a', '#ffffff', '#ff9a3c', '#b07bff']);
  const petals = flakes(PETALS, new THREE.CircleGeometry(0.2, 5).scale(1, 0.65, 1), ['#ffa9cb', '#ffc6dd', '#ff8fba']);

  // 昇降口
  const gate = group(hall), D = doorShapes(); gate.position.x = DOOR.x; const outside = clear.clone(); add(gate, D.yard, outside); add(gate, D.frame, paint);
  const glass = flat({ vertexColors: true, transparent: true, opacity: 0.42, depthWrite: false });
  const leaves = [-1, 1].map((s) => { const g = group(gate); g.position.x = s * (DOOR.w / 2 - 0.17); g.scale.x = -s; add(g, D.leaf, paint); add(g, D.glass, glass); return { g, s }; });
  const chain = add(gate, D.chain, paint), lock = add(gate, D.lock, paint), only = add(gate, plate(1.9, 1.9, PLATE), ink);
  const beam = add(gate, D.beam, flat({ ...glowing, blending: THREE.AdditiveBlending })), flare = add(gate, burstShape(14, 0.4, 5.2, ['#ffffff', '#fff3b8'], 0), flat(glowing)); beam.renderOrder = 2; flare.position.set(0, 2.4, 0.4);
  const hop = add(gate, arrowGeo, clear), flow = [0, 1, 2, 3, 4].map(() => add(gate, D.flow, clear));

  // 校庭
  const balls = ballShapes(), hurdle = hurdleShape(), pool = Array.from({ length: 24 }, () => { const m = add(yard, hurdle, paint, true); m.visible = false; return m; });

  let current = null, hit = null; // hit = 倒された敵（障害物の一覧から消えても、最後まで描く）

  function drawFoe(run, o, time) {
    const s = o?.smash ? run.t - o.smash.t : -1, good = s >= 0 && !!o.smash.perfect, gap = o ? run.gapTo(o) : 999;
    if (!seen(foe, !!o && (s < 0 ? gap < FAR && gap > -20 : s < (good ? 0.15 : 1.3)))) return;
    const w = time * 6.4, step = Math.abs(Math.sin(w)), lost = s >= 0 && !good, stomp = good ? clamp(s / 0.1) : 0;
    foe.position.set(run.monsterX(o), 0, -(s < 0 ? gap : run.gapTo(o, o.smash.t))); foe.rotation.set(0, 0, 0); foe.scale.set(1 + stomp * 0.22, 1 - stomp * 0.9, 1 + stomp * 0.2);
    body.position.y = step * 0.12 - 0.02; body.rotation.set(0.05 * Math.sin(w * 2), 0.07 * Math.sin(w), 0.055 * Math.sin(w));
    for (const { m, x, z, way } of legs) { const k = Math.sin(w) * way; m.rotation.x = k * 0.5; m.position.set(x, 1.0 + Math.max(0, k) * 0.2, z + k * 0.12); }
    const chop = Math.max(0, Math.sin(time * 4.3)) ** 3; // 赤ペンを振り下ろす
    sword.position.set(2.42, 1.3 + step * 0.1, 0.5); sword.rotation.set(0.25 + chop * 0.9, 0, 0.12 - 0.3 * chop); shield.position.set(-2.45, 1.35 + step * 0.08, 0.5); shield.rotation.set(0, 0.25, 0.1 * Math.sin(w));
    mouth.scale.y = 0.72 + 0.4 * Math.abs(Math.sin(time * 5)); angry.visible = mouth.visible = !lost; sad.visible = lost;
    const far = smooth((gap - 38) / 12), size = (0.85 + gap / 95) * far, near = 1 + Math.max(0, gap - 20) / 110; // 遠いほど大きく見せて、読める大きさを保つ
    if (seen(sign, s < 0 && far > 0.02)) { sign.scale.setScalar(size); sign.position.set(0, 3.35 + 0.94 * size, 0.2); sign.rotation.z = 0.05 * Math.sin(time * 5); }
    if (seen(arrow, s < 0)) { arrow.position.set(0, 3.45 + 1.95 * size + Math.abs(Math.sin(time * 6)) * 0.55, -0.4); arrow.scale.setScalar(near); arrow.rotation.y = time * 2.6; }
    if (lost) { const k = o.smash.side; foe.position.x += k * s * 5.5; foe.position.y = 9 * s - 5.5 * s * s; foe.position.z = Math.min(foe.position.z, -5) - s * 17; foe.rotation.set(-0.25 * Math.sin(s * 6), s * 8.4 * k, -s * 2.6 * k); foe.scale.setScalar(1 - 0.5 * smooth((s - 0.8) / 0.5)); }
  }
  const slam = (m, s, at, x, y, z) => { const k = clamp((s - at) / 0.08); m.visible = s > at; m.position.set(x, y, z + (1 - k) * 2.5); m.scale.setScalar(1 + (1 - k) * 1.6); }; // 手前から、ボンとはりつく
  function drawWin(run, time) {
    const o = hit, s = o?.smash.perfect ? run.t - o.smash.t : -1, on = s >= 0.05 && s < 1.9;
    win.visible = on && s < 0.72; confetti.visible = on && s > 0.12; jet.visible = false;
    if (!on) return;
    const x0 = run.monsterX(o), g = o.smash.goal, x1 = x0 * 0.55, rise = smooth((s - 0.05) / 0.13), fold = smooth((s - 0.55) / 0.1);
    const X = mix(x0, x1, rise), Y = mix(0.8, 6.75, rise), Z = mix(-run.gapTo(o, o.smash.t), -14.5, rise);
    if (win.visible) {
      win.position.set(X, Y, Z); win.rotation.x = -0.06;
      const grow = 1.32 * pop((s - 0.05) / 0.2) * (1 + 0.05 * Math.sin(time * 22) * (1 - fold));
      card.scale.set(grow * (1 - fold * 0.75), grow * (1 - fold * 0.55), 1); card.rotation.set(fold * -1.1, 0, 0.04 * Math.sin(time * 9));
      slam(one, s, 0.16, -2.35, 0.42, 0.3); slam(ten, s, 0.21, 2.35, 0.5, 0.32); slam(flower, s, 0.27, 3.55, -1.25, 0.5); flower.rotation.z = -0.15;
      rays.rotation.z = time * 0.9; rays.scale.setScalar(pop((s - 0.1) / 0.18) * (1 - fold));
    }
    if (seen(jet, s > 0.57 && s < 0.9 && !!g && !g.boom)) { // 鍵穴へまっすぐ
      const k = clamp((s - 0.61) / 0.29), e = k * k * (1.5 - 0.5 * k), gz = -(g.d - run.dist()) + 0.6, slope = Math.cos(e * Math.PI) * Math.PI * 0.8, dx = DOOR.x - X, dy = 2.8 - Y + slope, dz = gz - Z;
      jet.position.set(mix(X, DOOR.x, e), mix(Y - 0.6, 2.2, e) + Math.sin(e * Math.PI) * 0.8, mix(Z, gz, e)); jet.rotation.set(Math.atan2(dy, Math.hypot(dx, dz)), Math.atan2(-dx, -dz), 0.75 * Math.cos(k * 5), 'YXZ');
      jet.scale.setScalar(pop((s - 0.57) / 0.08) * mix(2, 2.6, e)); tail.scale.set(1, 1, 0.2 + k);
    }
    if (confetti.visible) { // 走る子が、紙吹雪の中を抜ける
      const a = s - 0.12, slide = (run.dist() - run.dist(o.smash.t + 0.12)) * 0.75, drag = (1 - Math.exp(-a * 3.2)) / 3.2, fade = clamp(a * 14) * (1 - smooth((a - 1.3) / 0.45));
      for (let i = 0; i < PAPERS; i++) { const p = hash(i) * TAU, v = (3 + hash(i + 200) * 8) * drag; put(confetti, i, x1 + Math.cos(p) * v * 2.6, Math.max(0.1, 6.35 + Math.sin(p) * v * 1.7 - 2.6 * a * a), -14 + (hash(i + 400) - 0.35) * 21 * drag + slide, a * (5 + 9 * hash(i + 60)), a * 7 * hash(i + 90), p, fade); }
      confetti.instanceMatrix.needsUpdate = true;
    }
  }
  function drawGate(run, time) {
    const dist = run.dist(), d = DOOR.first + DOOR.every * Math.max(0, Math.ceil((dist - 14 - DOOR.first) / DOOR.every)), away = d - dist;
    if (!seen(gate, away < FAR)) { petals.visible = false; return; }
    gate.position.z = -away;
    outside.color.set(run.night ? '#46549c' : '#ffffff'); glass.color.set(run.night ? '#5a6ab8' : '#ffffff'); beam.material.color.set(run.night ? '#5f7cff' : '#ffffff'); petals.material.color.set(run.night ? '#9a90e8' : '#ffffff'); // 夜は月明かり
    const g = run.gates?.find((q) => Math.abs(q.d - d) < 1), s = g?.boom ? run.t - g.boom : -1, on = s >= 0, k = Math.max(0, s);
    const swing = on ? Math.min(1.5, 1.47 * (1 - Math.exp(-s * 13) * Math.cos(s * 15))) : 0; // バーンと開いて、少しはね返る
    for (const { g: leaf, s: side } of leaves) leaf.rotation.y = -side * swing;
    if (seen(chain, s < 0.5)) { chain.position.set(0, 2.05 - 9 * k * k, 0.16 + k * 6); chain.scale.set(1 + k * 1.6, 1 + k * 1.2, 1); }
    if (seen(lock, s < 0.75)) { lock.position.set(-k * 5, Math.max(0.6, 2.05 + 6 * k - 13 * k * k), 0.4 + k * 9); lock.rotation.set(-k * 9, 0, on ? k * 7 : 0.07 * Math.sin(time * 3)); lock.scale.setScalar(1.15); }
    if (seen(only, s < 0.8)) { only.position.set(k * 4, 3.5 + 5 * k - 12 * k * k, 0.3 + k * 7); only.rotation.set(k * 6, k * 3, on ? -k * 5 : -0.05); }
    if (seen(beam, on)) beam.material.opacity = clamp(s * 12) * (0.8 + 0.12 * Math.sin(time * 5));
    if (seen(flare, on && s < 0.55)) { flare.scale.setScalar(0.3 + pop(s / 0.2)); flare.rotation.z = time * 1.6; flare.material.opacity = 0.9 * (1 - smooth((s - 0.1) / 0.45)); }
    const guide = on && !run.taking;
    if (seen(hop, guide)) { hop.position.set(0, 5.0 + Math.abs(Math.sin(time * 6)) * 0.7, 0.9); hop.scale.setScalar(1.15); hop.rotation.y = time * 3; }
    flow.forEach((m, i) => { if (!seen(m, guide)) return; const q = (i / 5 + time * 0.9) % 1; m.position.set((DOOR.x - 3.4) * (smooth(q) - 1), 0.1, 34 - q * 33); m.rotation.y = -Math.sin(q * Math.PI) * 0.35; m.scale.setScalar(smooth(q * 6) * smooth((1 - q) * 8)); });
    if (seen(petals, on)) { // 桜の花びらが廊下へ吹き込む
      for (let i = 0; i < PETALS; i++) {
        const life = 1.5 + hash(i + 7), a = s - hash(i) * 1.4, q = a < 0 ? 0 : (a % life) / life, e = 1 - (1 - q) ** 1.7;
        put(petals, i, DOOR.x + (hash(i + 30) - 0.5) * 3.4 - e * (2 + 9 * hash(i + 50)) + Math.sin(a * 4 + i) * 0.5 * q, 0.3 + hash(i + 80) * 4 + Math.sin(a * 5 + i * 2) * 0.5 * q, -away + e * (8 + 22 * hash(i + 110)), a * 5 + i, a * 4, i, q ? Math.min(1, q * 9, (1 - q) * 5) * 1.25 : 0);
      }
      petals.instanceMatrix.needsUpdate = true;
    }
  }
  function drawYard(run, time) {
    let n = 0;
    for (const o of run.obstacles) {
      const ball = o.type === 'ball'; if (!o.cut || (!ball && o.type !== 'hurdle') || n >= pool.length) continue;
      const s = o.smash ? run.t - o.smash.t : 0, gap = run.gapTo(o); if (s > 1.1 || gap < -14 || gap > FAR) continue;
      const m = pool[n++], k = o.id % 3; m.visible = true; m.geometry = ball ? balls[k] : hurdle; m.position.set(run.laneX(o.lane), 0, -gap); m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1);
      if (ball) { const h = Math.abs(Math.sin(time * 5 + o.id * 1.7)), q = 0.16 * (1 - h) ** 3; m.position.y = 0.8 - q * 0.8 + h * 0.26; m.scale.set(1 + q * 0.6, 1 - q, 1 + q * 0.6); m.rotation.set(0.35, time * 0.9 + o.id, k ? 0.3 : 0.5); }
      if (o.smash) { m.position.x += o.smash.side * s * 11; m.position.y += 11 * s - 10 * s * s; m.position.z = Math.min(m.position.z, -4) - s * 22; m.rotation.set(-s * 8, s * 5, s * 6 * o.smash.side); }
    }
    for (; n < pool.length; n++) pool[n].visible = false;
  }
  return {
    hide() { root.visible = false; },
    sync(run, time) {
      root.visible = true; if (run !== current) { current = run; hit = null; }
      const inside = !!run.inside; hall.visible = !inside; yard.visible = inside;
      if (inside) { hit = null; drawYard(run, time); return; }
      let next = null; for (const q of run.obstacles) if (q.type === 'monster' && !q.shadow) { if (q.smash) hit = q; else if (!next || q.ta < next.ta) next = q; }
      if (hit && run.t - hit.smash.t > 1.9) hit = null;
      drawFoe(run, hit && (!next || run.t - hit.smash.t < 1.3) ? hit : next, time); drawWin(run, time); drawGate(run, time);
    },
    /** 全部の絵を1回描いて、初めて出る瞬間に止まらないようにする */
    warm(draw) {
      const was = []; root.traverse((m) => { was.push([m, m.visible, m.frustumCulled]); m.visible = true; m.frustumCulled = false; });
      draw();
      for (const [m, v, f] of was) { m.visible = v; m.frustumCulled = f; } root.visible = false;
    },
  };
}
