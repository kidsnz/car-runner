import * as THREE from 'three';
import { builder, paintMaterial } from '../builder.js';

// 「校長先生のカツラ」と「授業」の絵。ルールは school-run.js（sets の kind が wig / lesson）、ドアは doors.js
// 動きは全部 run.t と番号だけで決まる。同じ形は1回の描画にまとめ、数は最初に決めて使い回す。
const clamp = (k, a = 0, b = 1) => Math.min(b, Math.max(a, k)), smooth = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };
const mix = (a, b, k) => a + (b - a) * k;
const back = (k) => { const c = clamp(k) - 1; return 1 + c * c * (2.7 * c + 1.7); }; // 行きすぎて戻る
const hash = (a, b = 0) => { let t = Math.imul((a | 0) + 0x6d2b79f5 ^ Math.imul(b + 11, 0x9e3779b1), 0x85ebca6b); t ^= t >>> 13; t = Math.imul(t, 0xc2b2ae35); return ((t ^ (t >>> 16)) >>> 0) / 4294967296; };
const V = (hex) => { const c = new THREE.Color(hex); return `vec3(${c.r.toFixed(4)},${c.g.toFixed(4)},${c.b.toFixed(4)})`; };
const PI = Math.PI;

const SKIN = '#f0b98d', SKIN2 = '#d99a70', RED = '#e8392c', INK = '#2c2a33', WHITE = '#ffffff', GOLD = '#f2b632';
const FAR_BIG = { from: 28, max: 2.75 };  // 校長は 100 m 先に出る。遠いうちは大きく描いて、近づくと本当の大きさ（3.1 m）に戻す
const WIGS = 5;                          // 黒の七三・茶のもじゃもじゃ・白髪の巻き毛・金のリーゼント・ちょんまげ
export const TINT = { math: ['#2f86ff', '#8cc4ff', '#ffffff'], science: ['#22b45c', '#9df0b4', '#e9fff0'], music: ['#8a46e8', '#cfa4ff', '#ffd84a'], pe: ['#ff8a1e', '#ffd04a', '#ffffff'] };

// --- 形の部品 ---
const box = new THREE.BoxGeometry(1, 1, 1), cyl = (top, foot, h = 1, n = 8, open = false) => new THREE.CylinderGeometry(top, foot, h, n, 1, open), ico = (d = 0) => new THREE.IcosahedronGeometry(1, d);
/** 角の丸い多面体。n が大きいほど箱に近い */
const lump = (n = 3, d = 2) => { const g = ico(d), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = (Math.abs(x) ** n + Math.abs(y) ** n + Math.abs(z) ** n) ** (-1 / n); p.setXYZ(i, x * k, y * k, z * k); } return g; };
/** 平らな形に厚みを付ける（前後の中心が z=0） */
const slab = (pts, depth, hole) => { const s = new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))); if (hole) s.holes.push(new THREE.Path(hole.map((p) => new THREE.Vector2(...p)))); return new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 6 }).translate(0, 0, -depth / 2); };
const make = (fn) => { const b = builder(); fn(b); return b.done(); };
const shades = (...list) => (f) => list[(f * 7 + (f >> 2)) % list.length];

// --- カツラ：幅 1.6 くらい、裏が y=0、前が +z ---
const cap = (() => { const g = lump(2.5, 2), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, Math.max(0, p.getY(i))); return g; })();
const wigShapes = () => [
  make((b) => { // 黒の七三：てかてかの分け目
    b.add(cap, '#1f1d29', [0, 0, 0], [0, 0, 0], [0.74, 0.5, 0.68]);
    const tone = ['#34324a', '#1b1a24', '#3d3b58', '#22202c', '#34324a', '#1b1a24', '#2c2a39'];
    for (let i = 0; i < 7; i++) { // 櫛目：分け目から左右へ流れる毛の束
      const z = -0.5 + i * 0.19, h = Math.sqrt(1 - (z / 0.86) ** 2);
      b.add(lump(2.6, 1), tone[i], [-0.13, 0.5 * h + 0.03, z], [0, -0.12, 0.2], [0.42, 0.13, 0.13]); b.add(lump(2.6, 1), tone[i], [-0.6, 0.3 * h, z], [0, -0.12, 1.05], [0.32, 0.13, 0.13]); b.add(lump(2.6, 1), tone[(i + 1) % 7], [0.6, 0.3 * h, z * 0.95], [0, 0.1, -0.95], [0.36, 0.13, 0.13]);
      if (i < 6) b.add(box, '#a9aed6', [-0.3, 0.5 * h + 0.13, z], [0, -0.12, 0.34], [0.16, 0.03, 0.1]); // てかり
    }
    b.add(box, '#f0c39c', [0.31, 0.45, 0.08], [0.04, 0, -0.5], [0.07, 0.1, 1.06]);                                 // 分け目
    for (let i = 0; i < 6; i++) b.add(cyl(0.11, 0, 0.36, 5), tone[i], [-0.62 + i * 0.17, 0.24 - i * 0.015, 0.66 - Math.abs(i - 3) * 0.035], [-0.3, 0, -0.5]); // 前髪の毛先
    for (const s of [-1, 1]) b.add(cyl(0.13, 0.02, 0.4, 5), '#1b1a24', [s * 0.72, 0.0, 0.2]);                       // もみあげ
  }),
  make((b) => { // 茶のもじゃもじゃ
    const c = ['#8a4a22', '#b0642e', '#6b3416', '#c97a40'];
    for (let i = 0; i < 15; i++) { const a = i * 2.4, r = i < 8 ? 0.6 : i < 13 ? 0.36 : 0.08, y = i < 8 ? 0.26 : i < 13 ? 0.58 : 0.8, s = 0.3 + 0.08 * hash(i, 3); b.add(ico(1), c[i % 4], [Math.cos(a) * r, y, Math.sin(a) * r * 0.9], [i, i * 2, i], [s, s, s]); }
    b.add(cap, '#74391a', [0, 0, 0], [0, 0, 0], [0.7, 0.6, 0.64]);
  }),
  make((b) => { // 白髪の巻き毛
    b.add(cap, shades('#e8ebf2', '#ffffff', '#cfd2d8'), [0, 0.06, -0.04], [0, 0, 0], [0.66, 0.64, 0.66]);
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { b.add(cyl(0.19, 0.19, 0.62, 7), i % 2 ? '#ffffff' : '#bcc3d6', [s * (0.62 + i * 0.05), 0.5 - i * 0.24, 0.05], [PI / 2, 0, 0]); b.add(cyl(0.08, 0.08, 0.64, 5), '#9aa0b2', [s * (0.62 + i * 0.05), 0.5 - i * 0.24, 0.05], [PI / 2, 0, 0]); }
    for (let i = 0; i < 4; i++) b.add(cyl(0.17, 0.17, 0.36, 7), i % 2 ? '#ffffff' : '#bcc3d6', [-0.51 + i * 0.34, 0.42, 0.56], [0, 0, PI / 2]);
  }),
  make((b) => { // 金のリーゼント：前へどーん
    const c = shades('#ffc92e', '#ffdc62', '#f0a818');
    b.add(cap, c, [0, 0, -0.12], [0, 0, 0], [0.7, 0.56, 0.7]);
    b.add(lump(2.6, 2), c, [0, 0.62, 0.46], [-0.18, 0, 0], [0.5, 0.36, 0.78]);
    b.add(box, '#fff3b8', [-0.12, 0.93, 0.5], [-0.18, 0, 0.18], [0.2, 0.06, 0.7]); b.add(cyl(0.2, 0.2, 0.06, 8), '#c27a10', [0, 0.72, 1.21], [PI / 2 - 0.18, 0, 0]);
    for (const s of [-1, 1]) { b.add(lump(3, 1), c, [s * 0.62, 0.2, 0.08], [0.2, 0, 0], [0.16, 0.2, 0.62]); b.add(box, '#f0a818', [s * 0.66, -0.06, 0.28], [0, 0, 0], [0.12, 0.3, 0.26]); }
  }),
  make((b) => { // ちょんまげ
    const c = shades('#1f1d29', '#2f2c3e');
    b.add(cap, '#b9cfc9', [0, 0, 0], [0, 0, 0], [0.62, 0.54, 0.66]);
    for (const s of [-1, 1]) b.add(lump(3, 1), c, [s * 0.56, 0.22, -0.02], [0, 0, s * -0.2], [0.24, 0.32, 0.66]);
    b.add(lump(3, 1), c, [0, 0.26, -0.56], [0, 0, 0], [0.62, 0.32, 0.26]);
    b.add(cyl(0.13, 0.17, 0.44, 7), c, [0, 0.62, -0.42], [0.35, 0, 0]); b.add(cyl(0.15, 0.15, 0.1, 7), RED, [0, 0.72, -0.38], [0.35, 0, 0]);
    b.add(lump(3, 1), c, [0, 0.8, 0.06], [0.16, 0, 0], [0.16, 0.13, 0.52]);
  }),
];

// --- 授業の道具：1車線ぶん（幅 2.4・長さ 2.8・高さ 1.6 くらい。細い先だけ少し高い） ---
const CELL = { '7×8=56': [0, 0, 512, 256], '9×9=81': [512, 0, 512, 256], '6×7=42': [0, 256, 512, 256], N: [512, 256, 128, 128], S: [640, 256, 128, 128], 1: [512, 384, 128, 128], 2: [640, 384, 128, 128], 3: [768, 384, 128, 128], 4: [896, 384, 128, 128], '!': [768, 256, 128, 128] };
function atlas() {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = 512; const g = cv.getContext('2d'), font = '"Hiragino Maru Gothic ProN","Hiragino Sans",sans-serif';
  g.textAlign = 'center'; g.textBaseline = 'middle';
  for (const [text, [x, y, w, h]] of Object.entries(CELL)) {
    const wide = w > 200, [paper, ink] = wide ? ['#ffffff', '#1c4fc4'] : text === '!' ? ['#ffd23c', '#c4161c'] : 'NS'.includes(text) ? ['#dfe5ec', '#c4161c'] : ['#ffffff', '#d8480c'];
    g.fillStyle = paper; g.fillRect(x, y, w, h); g.fillStyle = ink;
    if (wide) { g.fillRect(x, y, w, 20); g.fillRect(x, y + h - 20, w, 20); g.fillRect(x, y, 20, h); g.fillRect(x + w - 20, y, 20, h); }
    g.font = `900 ${wide ? 138 : 108}px ${font}`; g.lineWidth = wide ? 9 : 6; g.strokeStyle = ink; g.lineJoin = 'round';
    if (wide) { const [q, a] = text.split('='); const wq = 250, wa = 170, x0 = x + 34; g.strokeText(q, x0 + wq / 2, y + h / 2 + 6, wq); g.fillText(q, x0 + wq / 2, y + h / 2 + 6, wq); g.fillStyle = g.strokeStyle = RED; g.strokeText('=', x0 + wq + 22, y + h / 2 + 2, 44); g.fillText('=', x0 + wq + 22, y + h / 2 + 2, 44); g.strokeText(a, x0 + wq + 48 + wa / 2, y + h / 2 + 6, wa - 24); g.fillText(a, x0 + wq + 48 + wa / 2, y + h / 2 + 6, wa - 24); }
    else { g.strokeText(text, x + w / 2, y + h / 2 + 6); g.fillText(text, x + w / 2, y + h / 2 + 6); }
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
/** 文字の札だけを集めた形。list = [文字, 位置, 回転, 幅, 高さ] */
function labels(list) {
  const pos = [], uv = [], m = new THREE.Matrix4(), v = new THREE.Vector3();
  for (const [text, at, rot, w, h] of list) {
    const [x, y, cw, ch] = CELL[text], e = 3; m.makeRotationFromEuler(new THREE.Euler(...rot)).setPosition(...at);
    for (const [a, b] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) { v.set((a - 0.5) * w, (b - 0.5) * h, 0).applyMatrix4(m); pos.push(v.x, v.y, v.z); uv.push((x + e + a * (cw - 2 * e)) / 1024, 1 - (y + ch - e - b * (ch - 2 * e)) / 512); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
const frustum = (b, c, r0, r1, y0, y1, n = 10) => b.add(cyl(r1, r0, y1 - y0, n), c, [0, (y0 + y1) / 2, 0], [0, PI / n, 0]);

const toolShapes = () => ({
  math: [
    { geo: make((b) => { // 三角定規の2枚組
      const one = (z, flip, c, edge, lean) => { const f = flip ? -1 : 1, rot = [lean, 0, 0];
        const P = flip ? [[1.2, 0], [-1.2, 1.9], [-1.2, 0]] : [[-1.2, 0], [1.2, 0], [1.2, 1.9]]; // 直角は外側
        const H = flip ? [[0.05, 0.42], [-0.78, 0.42], [-0.78, 1.08]] : [[-0.05, 0.42], [0.78, 1.08], [0.78, 0.42]];
        b.add(slab(P, 0.3, H), (i) => (i % 5 === 1 ? edge : c), [0, 0, z], rot);
        for (let i = 0; i < 9; i++) b.add(box, WHITE, [-1.0 + i * 0.25, i % 4 ? 0.12 : 0.17, z + 0.16], rot, [0.05, i % 4 ? 0.18 : 0.3, 0.05]);
        b.add(box, RED, [0, 0.03, z], rot, [2.44, 0.1, 0.38]); b.add(box, RED, [f * 1.21, 0.95, z], rot, [0.1, 1.9, 0.36]); };
      one(0.95, false, '#3d97ff', '#1f6fe0', -0.12); one(-0.55, true, '#86c8ff', '#4aa0f0', -0.12);
    }) },
    { geo: make((b) => { // コンパス
      const turn = 0.5, leg = (s, r0, r1, c, from, to) => { const L = (to - from), a = Math.atan2(0.98, 1.85), len = 2.1; const mid = (from + to) / 2 * len, y = 2.0 - Math.cos(a) * mid, x = s * Math.sin(a) * mid; b.add(cyl(r0, r1, L * len, 6), c, [x * Math.cos(turn), y, -x * Math.sin(turn)], [0, turn, s * a]); };
      for (const s of [-1, 1]) leg(s, 0.23, 0.2, shades('#dfe6ee', '#b5c0cd', '#f4f8fc'), 0, 0.55);
      leg(-1, 0.2, 0.17, '#2f86ff', 0.5, 0.68); leg(-1, 0.13, 0.02, '#8e99a8', 0.68, 0.98);
      leg(1, 0.27, 0.27, '#2f86ff', 0.46, 0.62); leg(1, 0.2, 0.2, shades('#ffc53a', '#f0a51e'), 0.5, 0.84); leg(1, 0.2, 0.03, '#f3d2a6', 0.84, 0.97); leg(1, 0.05, 0.02, RED, 0.95, 1.0);
      b.add(cyl(0.36, 0.36, 0.5, 8), '#2f86ff', [0, 1.95, 0], [PI / 2, 0, -turn]); b.add(cyl(0.18, 0.18, 0.6, 6), RED, [0, 1.95, 0], [PI / 2, 0, -turn]); b.add(cyl(0.12, 0.12, 0.4, 6), '#dfe6ee', [0, 2.4, 0]);
      b.add(new THREE.TorusGeometry(1.05, 0.07, 4, 18), '#2f86ff', [0, 0.06, 0], [PI / 2, 0, 0], [1, 1.2, 1]); // 描いた円
    }) },
    { geo: make((b) => { // 九九の札
      for (const [y, z, a, r] of [[0.78, 0.95, -0.2, 0.05], [0.86, 0.1, -0.28, -0.09], [0.8, -0.8, -0.2, 0.06]]) { b.add(box, '#1c4fc4', [0, y, z], [a, 0, r], [2.4, 1.36, 0.14]); b.add(box, '#cfe3ff', [0, y, z - 0.12], [a, 0, r], [2.3, 1.26, 0.14]); }
      for (const s of [-1, 1]) b.add(box, RED, [s * 1.1, 0.1, 0], [0, 0, 0], [0.16, 0.2, 2.6]);
    }), label: labels([['7×8=56', [0, 0.795, 1.03], [-0.2, 0, 0.05], 2.3, 1.27], ['9×9=81', [0, 0.885, 0.18], [-0.28, 0, -0.09], 2.3, 1.27], ['6×7=42', [0, 0.815, -0.72], [-0.2, 0, 0.06], 2.3, 1.27]]) },
  ],
  science: [
    { geo: make((b) => { // 泡立つフラスコ
      frustum(b, shades('#1fc45a', '#38da72', '#17a94c'), 1.12, 1.2, 0, 0.16); frustum(b, shades('#1fc45a', '#38da72', '#17a94c'), 1.2, 0.8, 0.16, 0.74);
      frustum(b, '#c8ff8a', 0.86, 0.78, 0.72, 0.82); frustum(b, shades('#a6dff0', '#d2f3fb', '#8fd0e6'), 0.77, 0.27, 0.82, 1.3); frustum(b, shades('#a6dff0', '#d2f3fb', '#8fd0e6'), 0.27, 0.27, 1.3, 1.92); frustum(b, RED, 0.4, 0.4, 1.86, 2.0);
      for (let i = 0; i < 9; i++) { const a = i * 2.4, r = i < 6 ? 0.27 : 0.08, s = 0.13 + 0.09 * hash(i, 1); b.add(ico(0), i % 3 ? '#9df0b4' : '#38da72', [Math.cos(a) * r, 2.04 + (i < 6 ? 0 : 0.18), Math.sin(a) * r], [i, i, 0], [s, s, s]); }
      for (let i = 0; i < 6; i++) b.add(ico(0), '#d6ffb0', [Math.sin(i * 1.9) * 0.8, 0.25 + (i % 3) * 0.14, 1.0 - (i % 3) * 0.12], [i, 0, 0], [0.09, 0.09, 0.06]);
      b.add(box, WHITE, [-0.42, 1.08, 0.5], [-0.55, 0, 0.35], [0.1, 0.42, 0.05]);
      b.add(slab([[-0.42, 0], [0.42, 0], [0, 0.72]], 0.08), RED, [0.12, 0.16, 1.08], [-0.55, 0, 0]);
    }), label: labels([['!', [0.12, 0.36, 1.03], [-0.55, 0, 0], 0.3, 0.32]]) },
    { geo: make((b) => { // アルコールランプ（炎は別の部品）
      const oil = shades('#7f7af0', '#9a96ff', '#6a64dc'), glassy = shades('#dcdcff', '#f2f1ff', '#c2c1f4');
      frustum(b, oil, 0.62, 1.08, 0.08, 0.36); frustum(b, oil, 1.08, 1.2, 0.36, 0.7); frustum(b, glassy, 1.2, 1.0, 0.7, 0.98); frustum(b, glassy, 1.0, 0.5, 0.98, 1.2);
      frustum(b, WHITE, 0.56, 0.52, 1.2, 1.36); frustum(b, '#22b45c', 0.36, 0.28, 1.36, 1.5); frustum(b, '#f7ecd2', 0.13, 0.13, 1.5, 1.64, 6);
      b.add(box, WHITE, [-0.62, 0.84, 0.9], [-0.6, -0.55, 0], [0.14, 0.26, 0.05]);
      frustum(b, RED, 1.0, 1.0, 0, 0.1, 10);
    }), flame: 1.56 },
    { geo: make((b) => { // U字の磁石
      const arc = (r, n = 8) => Array.from({ length: n + 1 }, (_, i) => { const a = PI + (i / n) * PI; return [Math.cos(a) * r, 1.15 + Math.sin(a) * r]; });
      b.add(slab([[-1.15, 1.35], ...arc(1.15), [1.15, 1.35], [0.45, 1.35], ...arc(0.45).reverse(), [-0.45, 1.35]], 0.9), shades('#f0392c', '#ff5546', '#d42a20'), [0, 0, 0]);
      for (const s of [-1, 1]) b.add(box, shades('#dfe6ee', '#f7fbff', '#bcc7d3'), [s * 0.8, 1.6, 0], [0, 0, 0], [0.7, 0.52, 0.9]);
      for (const z of [-0.2, 0.2]) b.add(slab([[-0.42, 1.78], [-0.1, 2.02], [-0.02, 1.84], [0.42, 1.98], [0.1, 1.72], [0.02, 1.9]], 0.08), '#ffe14a', [0, 0, z]);
      b.add(box, '#22b45c', [0, 0.06, 0], [0, 0, 0], [1.7, 0.12, 1.5]);
      for (const s of [-1, 1]) for (let i = 0; i < 3; i++) b.add(cyl(0.05, 0.05, 0.42, 5), '#aab4c0', [s * (1.0 - i * 0.2), 1.98 + (i % 2) * 0.05, 0.25 - i * 0.24], [0.4 * (i - 1), 0, s * 0.5 * (1 - i)]); // くっついた釘
    }), label: labels([['N', [-0.8, 1.6, 0.46], [0, 0, 0], 0.5, 0.46], ['S', [0.8, 1.6, 0.46], [0, 0, 0], 0.5, 0.46]]) },
  ],
  music: [
    { geo: make((b) => { // ティンパニ
      frustum(b, shades('#8a46e8', '#a666ff', '#7234cc'), 0.5, 0.98, 0.36, 0.72, 12); frustum(b, shades('#8a46e8', '#a666ff', '#7234cc'), 0.98, 1.16, 0.72, 1.28, 12);
      frustum(b, shades('#f2b632', '#ffd666'), 1.22, 1.22, 1.26, 1.42, 12); frustum(b, '#fff6e2', 1.12, 1.1, 1.42, 1.47, 12);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * PI * 2 + 0.26; b.add(box, RED, [Math.cos(a) * 1.2, 1.24, Math.sin(a) * 1.2], [0, -a, 0], [0.12, 0.36, 0.16]); }
      for (let i = 0; i < 3; i++) { const a = (i / 3) * PI * 2 + PI / 6; b.add(box, '#5b4a78', [Math.cos(a) * 0.72, 0.28, Math.sin(a) * 0.72], [0, -a, 0.75], [0.16, 0.86, 0.16]); }
      for (const s of [-1, 1]) { b.add(cyl(0.05, 0.05, 1.15, 5), '#e0a55c', [s * 0.42, 1.78, 0.1], [0.3, 0, s * -1.0]); b.add(ico(1), RED, [s * -0.02 + s * 0.02, 1.62 - 0.02, 0.0 + s * 0.24], [0, 0, 0], [0.2, 0.2, 0.2]); }
    }) },
    { geo: make((b) => { // リコーダーの山
      const one = (y, z, yaw, flip) => { const at = (u) => [u * flip * Math.cos(yaw), y, z - u * flip * Math.sin(yaw)], put = (r0, r1, u0, u1, c) => b.add(cyl(r1, r0, u1 - u0, 8), c, at((u0 + u1) / 2), [0, yaw, -flip * PI / 2]);
        const cream = shades('#fff0cf', '#ffe2ae', '#fff8e6'); put(0.3, 0.36, -1.22, -0.98, '#5c3420'); put(0.38, 0.38, -0.98, 0.42, cream); put(0.45, 0.45, 0.34, 0.6, '#5c3420'); put(0.36, 0.32, 0.6, 0.92, cream); put(0.2, 0.1, 0.92, 1.26, '#5c3420');
        for (let i = 0; i < 5; i++) { const p = at(-0.82 + i * 0.25); b.add(cyl(0.075, 0.075, 0.06, 6), INK, [p[0], y + 0.26, p[2] + 0.27], [0.8, 0, 0]); } const p = at(0.72); b.add(box, INK, [p[0], y + 0.26, p[2] + 0.22], [0.8, yaw, 0], [0.22, 0.06, 0.12]); };
      one(0.42, 0.62, 0.08, 1); one(0.42, -0.42, -0.06, -1); one(1.16, 0.12, 0.16, 1);
      for (const s of [-1, 1]) b.add(new THREE.TorusGeometry(0.9, 0.07, 4, 10), '#8a46e8', [s * 0.12, 0.72, 0.1], [0, PI / 2, 0], [1.12, 0.92, 1]);
    }) },
    { geo: make((b) => { // 大きな音符
      const c = shades('#8a46e8', '#a666ff', '#7a3ad8');
      for (const x of [-0.72, 0.62]) { b.add(lump(2.2, 1), c, [x, 0.4, 0.4], [0, 0, 0.35], [0.56, 0.4, 0.52]); b.add(box, c, [x + 0.42, 1.18 + (x > 0 ? 0.12 : 0), 0.4], [0, 0, 0], [0.2, 1.5, 0.34]); }
      b.add(box, RED, [0.37, 1.86, 0.4], [0, 0, 0.09], [1.56, 0.36, 0.4]); b.add(box, c, [0.37, 1.44, 0.4], [0, 0, 0.09], [1.4, 0.2, 0.34]);
      b.add(lump(2.2, 1), '#ffd84a', [-0.1, 0.36, -0.85], [0, 0, 0.35], [0.52, 0.36, 0.44]); b.add(box, '#ffd84a', [0.3, 1.0, -0.85], [0, 0, 0], [0.18, 1.3, 0.28]); b.add(slab([[0, 0], [0.62, -0.42], [0.5, -0.78], [0.1, -0.38]], 0.24), '#ffd84a', [0.34, 1.66, -0.85]);
    }) },
  ],
  pe: [
    { geo: make((b) => { // とび箱
      const w = (y) => mix(1.2, 0.86, y / 1.7), tier = (y0, y1, c, o = 0) => { const a = w(y0) + o, d = w(y1) + o, L = 1.35 + o, C = c.map((k) => new THREE.Color(k));
        b.quad(C[0], [-a, y0, L], [a, y0, L], [d, y1, L], [-d, y1, L]); b.quad(C[1], [a, y0, L], [a, y0, -L], [d, y1, -L], [d, y1, L]); b.quad(C[1], [-a, y0, -L], [-a, y0, L], [-d, y1, L], [-d, y1, -L]); b.quad(C[1], [a, y0, -L], [-a, y0, -L], [-d, y1, -L], [d, y1, -L]); b.quad(C[2], [-d, y1, L], [d, y1, L], [d, y1, -L], [-d, y1, -L]); };
      const wood = ['#f0a950', '#d58a34', '#ffc678'], gap = ['#7a4a20', '#6a3e1a', '#7a4a20'];
      tier(0, 0.1, [RED, '#c42a20', RED], 0.03); tier(0.1, 1.24, gap, -0.05); for (let i = 0; i < 3; i++) tier(0.1 + i * 0.39, 0.45 + i * 0.39, wood);
      tier(1.27, 1.36, ['#ff7a1a', '#e2620c', '#ff7a1a'], 0.03); b.add(lump(5, 2), shades('#ffffff', '#f1f4fa', '#e3e8f2'), [0, 1.52, 0], [0, 0, 0], [0.96, 0.22, 1.4]);
      for (let i = 0; i < 3; i++) for (const s of [-1, 1]) b.add(box, '#5c3414', [s * (w(0.3 + i * 0.39) - 0.32), 0.28 + i * 0.39, 1.36], [0, 0, 0], [0.26, 0.11, 0.04]);
    }), label: labels([['3', [0, 0.275, 1.37], [0, 0, 0], 0.3, 0.29], ['2', [0, 0.665, 1.37], [0, 0, 0], 0.3, 0.29], ['1', [0, 1.055, 1.37], [0, 0, 0], 0.3, 0.29]]) },
    { geo: make((b) => { // 大玉
      const g = new THREE.SphereGeometry(1, 12, 8).toNonIndexed(), p = g.attributes.position;
      b.add(g, (f) => { const a = Math.atan2(p.getZ(f * 3) + p.getZ(f * 3 + 1) + p.getZ(f * 3 + 2), p.getX(f * 3) + p.getX(f * 3 + 1) + p.getX(f * 3 + 2)); return Math.floor((a / PI + 1) * 3.0001) % 2 ? RED : f % 3 ? '#ffffff' : '#f3ece6'; }, [0, 0, 0], [0.5, 0.3, 0.35]);
    }), ball: 1 },
    { geo: make((b) => { // フープとコーン
      frustum(b, RED, 0.62, 0.62, 0, 0.12, 8); for (let i = 0; i < 5; i++) frustum(b, i % 2 ? WHITE : '#ff6a1a', 0.5 - i * 0.085, 0.5 - (i + 1) * 0.085, 0.12 + i * 0.3, 0.12 + (i + 1) * 0.3, 8);
      const hoop = (c, at, rot, r = 1.02) => b.add(new THREE.TorusGeometry(r, 0.115, 5, 16), (f) => (Math.floor(f / 10) % 4 ? c : WHITE), at, rot);
      hoop('#ff8a1e', [0.05, 0.98, 1.0], [-0.12, 0.12, 0.2]); hoop('#ffcf2e', [-0.1, 0.98, -0.95], [0.14, -0.14, 0.8]); hoop('#2fb7e8', [0, 0.62, 0], [PI / 2 - 0.34, 0.24, 0], 1.0); hoop(RED, [0.02, 0.98, 0], [PI / 2 + 0.3, -0.2, 0.4], 0.9);
    }) },
  ],
});

// 散らばる小物。色は1つずつ付ける
const crumbShapes = () => {
  const sign = (list) => make((b) => { for (const [x, y, w, h, r = 0] of list) b.add(box, WHITE, [x, y, 0], [0, 0, r], [w, h, 0.26]); });
  const star = Array.from({ length: 10 }, (_, i) => { const a = PI / 2 + i * PI / 5, r = i % 2 ? 0.26 : 0.6; return [Math.cos(a) * r, Math.sin(a) * r]; });
  return {
    plus: sign([[0, 0, 0.9, 0.26], [0, 0, 0.26, 0.9]]), seven: sign([[0, 0.38, 0.7, 0.24], [0.12, -0.08, 0.25, 1.0, -0.35]]), three: sign([[0, 0.42, 0.6, 0.2], [0.06, 0, 0.48, 0.2], [0, -0.42, 0.6, 0.2], [0.28, 0, 0.2, 1.0]]),
    bubble: make((b) => { b.add(ico(1), WHITE, [0, 0, 0], [0, 0, 0], [0.42, 0.42, 0.42]); }),
    note: make((b) => { b.add(ico(0), WHITE, [-0.16, -0.4, 0], [0, 0, 0.4], [0.32, 0.24, 0.2]); b.add(box, WHITE, [0.12, 0.1, 0], [0, 0, 0], [0.12, 1.0, 0.16]); b.add(box, WHITE, [0.32, 0.42, 0], [0, 0, -0.7], [0.5, 0.2, 0.16]); }),
    star: make((b) => { b.add(slab(star, 0.24), WHITE, [0, 0, 0]); }),
    chip: make((b) => { b.add(new THREE.TetrahedronGeometry(0.6), WHITE, [0, 0, 0]); }),
    puff: make((b) => { b.add(ico(1), WHITE, [0, 0, 0]); }),
    drop: make((b) => { b.add(cyl(0, 0.34, 0.7, 6), WHITE, [0, 0.3, 0]); b.add(ico(0), WHITE, [0, -0.12, 0], [0, 0, 0], [0.36, 0.32, 0.36]); }),
  };
};
const CRUMBS = { math: ['plus', 'seven', 'three'], science: ['bubble', 'bubble', 'star'], music: ['note', 'note', 'note'], pe: ['star', 'star', 'bubble'] };

// --- 校長先生：丸い体、三つぞろい、白い口ひげ。前が +z、足の裏が y=0、つるつる頭のてっぺんが 3.1 ---
const HIP = 0.62, HEAD = 1.28, ARM = 1.22; // 腰の高さ・腰から頭のつけ根まで・腕の長さ
function principalParts(paint, shine) {
  const mesh = (fn, m = paint) => { const q = new THREE.Mesh(make(fn), m); q.castShadow = true; return q; };
  const suit = shades('#2b3f7a', '#34498a', '#253668'), g = new THREE.Group(), waist = new THREE.Group(), head = new THREE.Group();
  g.add(mesh((b) => { for (const s of [-1, 1]) { b.add(cyl(0.3, 0.26, 0.6, 7), suit, [s * 0.36, 0.42, 0]); b.add(lump(2.6, 1), '#1e1c26', [s * 0.38, 0.13, 0.12], [0, s * 0.25, 0], [0.27, 0.14, 0.42]); } }));
  waist.position.y = HIP; g.add(waist);
  waist.add(mesh((b) => { // 原点＝腰
    b.add(lump(2.3, 2), suit, [0, 0.56, 0], [0, 0, 0], [0.98, 0.78, 0.82]);
    b.add(lump(2.3, 2), shades('#e8b84a', '#f4ca62', '#d9a636'), [0, 0.5, 0.1], [0, 0, 0], [0.62, 0.7, 0.8]);          // チョッキ
    b.add(slab([[-0.27, 0.42], [0.27, 0.42], [0, -0.2]], 0.1), WHITE, [0, 0.82, 0.72], [-0.38, 0, 0]);                     // シャツ
    b.add(slab([[-0.08, 0.3], [0.08, 0.3], [0.13, -0.12], [0, -0.3], [-0.13, -0.12]], 0.1), RED, [0, 0.86, 0.8], [-0.38, 0, 0]); b.add(box, '#b82218', [0, 1.14, 0.7], [-0.38, 0, 0], [0.22, 0.16, 0.14]);
    for (const s of [-1, 1]) { b.add(slab([[0, 0.5], [s * 0.3, 0.42], [s * 0.38, 0.02], [s * 0.12, -0.42]], 0.1), '#4a62ac', [s * 0.2, 0.78, 0.72], [-0.28, s * 0.42, 0]); }
    for (let i = 0; i < 3; i++) b.add(cyl(0.065, 0.065, 0.08, 6), '#fff2c0', [0, 0.52 - i * 0.22, 0.9 - i * 0.05], [PI / 2, 0, 0]);
    b.add(slab([[-0.14, 0], [0.14, 0], [0.12, 0.16], [0, 0.08], [-0.08, 0.2]], 0.06), WHITE, [0.56, 0.86, 0.6], [-0.3, 0.6, 0]);  // 胸ポケット
    b.add(new THREE.TorusGeometry(0.3, 0.03, 4, 8, PI), GOLD, [0.3, 0.42, 0.82], [0, 0.35, PI]);                          // 懐中時計の鎖
  }));
  head.position.y = HEAD; waist.add(head); // 原点＝あごの下
  head.add(mesh((b) => {
    b.add(lump(3.2, 2), shades(SKIN, '#f4c298', '#eab084'), [0, 0.52, 0], [0, 0, 0], [0.58, 0.52, 0.52]);
    for (const s of [-1, 1]) { b.add(lump(2.4, 1), SKIN2, [s * 0.6, 0.46, 0], [0, 0, 0], [0.11, 0.17, 0.12]); b.add(lump(3, 1), '#c3c7d0', [s * 0.55, 0.68, -0.14], [0, 0, 0], [0.11, 0.2, 0.34]); } // 耳と、横にだけ残った毛
    b.add(ico(1), '#e59a76', [0, 0.44, 0.56], [0, 0, 0], [0.13, 0.12, 0.13]);
    for (const s of [-1, 1]) { b.add(lump(2.4, 1), shades('#e8ebf2', '#ffffff'), [s * 0.22, 0.28, 0.56], [0, 0, s * -0.22], [0.27, 0.12, 0.12]); b.add(cyl(0, 0.1, 0.36, 5), WHITE, [s * 0.54, 0.35, 0.54], [0, 0, s * -0.8]); } // 口ひげ
  }));
  const dome = mesh((b) => { b.add(cap, shades('#ffcf9f', '#ffdcb4', '#ffc794'), [0, 0, 0], [0, 0, 0], [0.56, 0.46, 0.52]); b.add(box, WHITE, [-0.2, 0.41, 0.2], [0.5, 0, 0.35], [0.22, 0.04, 0.12]); b.add(box, WHITE, [-0.34, 0.29, 0.3], [0.8, 0, 0.8], [0.09, 0.04, 0.09]); }, shine);
  dome.position.y = 0.78; head.add(dome);
  const calm = mesh((b) => { for (const s of [-1, 1]) { b.add(box, INK, [s * 0.24, 0.58, 0.52], [0, 0, s * -0.12], [0.24, 0.06, 0.06]); b.add(box, '#aeb3be', [s * 0.26, 0.76, 0.52], [0, 0, s * -0.12], [0.32, 0.11, 0.1]); } });
  const shock = mesh((b) => {
    for (const s of [-1, 1]) { b.add(ico(1), WHITE, [s * 0.24, 0.62, 0.48], [0, 0, 0], [0.2, 0.23, 0.13]); b.add(ico(0), '#15131a', [s * 0.22, 0.61, 0.6], [0, 0, 0], [0.075, 0.085, 0.05]); b.add(box, '#aeb3be', [s * 0.27, 0.95, 0.47], [0, 0, s * -0.5], [0.34, 0.12, 0.1]); b.add(lump(2, 1), '#ff8a78', [s * 0.43, 0.4, 0.46], [0, s * 0.5, 0], [0.13, 0.08, 0.06]); }
    b.add(lump(2.4, 1), '#7a1d22', [0, 0.1, 0.5], [0, 0, 0], [0.24, 0.16, 0.1]); b.add(lump(2.4, 1), '#ff7a70', [0, 0.02, 0.55], [0, 0, 0], [0.13, 0.06, 0.07]);
  });
  head.add(calm, shock);
  const arms = [-1, 1].map((s) => { const a = mesh((b) => { b.add(cyl(0.22, 0.17, ARM - 0.34, 7), suit, [0, -(ARM - 0.34) / 2, 0]); b.add(cyl(0.15, 0.15, 0.12, 7), WHITE, [0, -(ARM - 0.3), 0]); b.add(lump(2.4, 1), SKIN, [0, -ARM + 0.08, 0], [0, 0, 0], [0.2, 0.2, 0.2]); b.add(ico(1), suit, [0, 0, 0], [0, 0, 0], [0.24, 0.24, 0.24]); }); a.position.set(s * 0.82, 1.0, 0.05); waist.add(a); return a; });
  return { g, waist, head, dome, calm, shock, arms };
}

export function createLessonView(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const clock = { value: 0 }, pools = [];
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p3 = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color(), colors = {};
  const hue = (hex) => (colors[hex] ??= new THREE.Color(hex));
  /** 同じ形をまとめて描く。extra = 'color'（色を1つずつ）か 'data'（4つの数を1つずつ） */
  const pool = (geo, material, max, { extra, shadow = false, order = 0 } = {}) => {
    const mesh = new THREE.InstancedMesh(geo, material, max); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.castShadow = shadow; mesh.renderOrder = order; mesh.count = 0; mesh.visible = false; root.add(mesh);
    let data = null;
    if (extra === 'color') { mesh.setColorAt(0, col.set('#fff')); mesh.instanceColor.setUsage(THREE.DynamicDrawUsage); }
    if (extra === 'data') { data = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); data.setUsage(THREE.DynamicDrawUsage); geo.setAttribute('aI', data); }
    const p = {
      mesh, n: 0,
      put(x, y, z, sx, sy, sz, rx, ry, rz, a, b, c, d) {
        if (p.n >= max) return;
        mesh.setMatrixAt(p.n, m4.compose(p3.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz)), s3.set(sx, sy, sz)));
        if (data) data.setXYZW(p.n, a, b, c, d); else if (extra) mesh.setColorAt(p.n, a);
        p.n++;
      },
      done() { mesh.count = p.n; mesh.visible = p.n > 0; if (p.n) { mesh.instanceMatrix.needsUpdate = true; if (data) data.needsUpdate = true; if (extra === 'color') mesh.instanceColor.needsUpdate = true; } p.n = 0; },
    };
    pools.push(p); return p;
  };

  const solid = paintMaterial(0.34), shine = paintMaterial(0.5, { roughness: 0.18 }), crumbPaint = paintMaterial(0.5);
  const hair = paintMaterial(0.32), base = hair.onBeforeCompile;
  hair.onBeforeCompile = (s) => { // 床では毛虫のようにうねる（頭の上の分は動かさない）
    base(s); s.uniforms.uT = clock;
    s.vertexShader = `uniform float uT;\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
	float ph = instanceMatrix[3][0] * 1.7, hump = sin(position.x * 3.6 - uT * 10. + ph);
	transformed.y = position.y * (1. + .1 * hump) + .055 * (hump + 1.); transformed.z += .07 * sin(position.x * 3. + uT * 8. + ph);
#endif`);
  };
  hair.customProgramCacheKey = () => 'school-wig';
  const map = atlas(), paper = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: '#ffffff', emissiveIntensity: 0.38, roughness: 0.7, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1 });

  // --- 床の印と光。aI = 種類, 進み, 半分の幅, 半分の長さ ---
  const bendU = () => { const { bendSize, bendPhase } = THREE.ShaderLib.basic.uniforms; return bendSize ? { bendSize, bendPhase } : {}; };
  const glass = (head, vert, frag, more) => new THREE.ShaderMaterial({
    uniforms: { uT: clock, ...bendU() }, side: THREE.DoubleSide, fog: false, transparent: true, depthWrite: false, ...more,
    vertexShader: `#include <common>\n#include <clipping_planes_pars_vertex>\nuniform float uT; attribute vec4 aI; varying vec4 vI; ${head}\nvoid main(){ vec3 transformed=position; vI=aI; ${vert}\n#include <project_vertex>\n}`,
    fragmentShader: `uniform float uT; varying vec4 vI; ${head}\nvoid main(){ vec3 color=vec3(1.); float a=1.; ${frag}\n if(a<.004) discard; gl_FragColor=vec4(color,a);\n#include <colorspace_fragment>\n}`,
  });
  const mark = pool(new THREE.PlaneGeometry(2, 2).rotateX(-PI / 2), glass('varying vec2 vP;', 'vP=position.xz*aI.zw;', /* glsl */`
    float k=vI.y; vec2 H=vI.zw;
    if(vI.x<.5){ // 授業：落ちる車線。赤い縁＋流れる斜めの帯＋濃くなる影
      vec2 d=H-abs(vP); float ed=min(d.x,d.y), px=fwidth(ed); float rim=1.-smoothstep(.2,.2+px,ed);
      float st=step(.5,fract((vP.x+vP.y)*.42-uT*1.6)); vec2 g=H*mix(1.,.2,k); vec2 b=abs(abs(vP)-g); float run=(1.-smoothstep(.0,.1,min(abs(max(abs(vP.x)-g.x,abs(vP.y)-g.y)),1.)));
      color=mix(${V('#ff3a26')},${V('#ffd23c')},run*.9*(1.-rim)); a=max(rim*.95,max(st*mix(.3,.62,k),run*.9))*step(0.,ed); a=max(a,.22*step(0.,ed));
    } else if(vI.x<1.5){ // 授業：着地したあと。赤と白の縁が残る
      vec2 d=H-abs(vP); float ed=min(d.x,d.y), px=fwidth(ed); float rim=(1.-smoothstep(.26,.26+px,ed))*step(0.,ed); float st=step(.5,fract((vP.x+vP.y)*.7));
      color=mix(${V('#ff3a26')},${V('#fff4ea')},st*rim); a=max(rim*.95,.2*step(0.,ed))*k;
    } else if(vI.x<2.5){ // カツラ：落ちる所の影と、縮む赤い輪
      float r=length(vP/H), px=fwidth(r)*1.2; float dark=(1.-smoothstep(.25,.72,r))*mix(.15,.6,k); float R=mix(1.7,.8,k); float ring=1.-smoothstep(.09,.09+px,abs(r-R)); ring*=step(r,1.);
      float rim=1.-smoothstep(.06,.06+px,abs(r-.92)); float g=max(ring,rim*(.6+.4*step(0.,sin(atan(vP.y,vP.x)*8.+uT*7.))));
      color=mix(${V('#2a1420')},mix(${V('#ff3a26')},${V('#ffc53a')},ring*.6),g); a=max(dark,g*.95);
    } else { // カツラのまわりの、ぬれて光る床
      float an=atan(vP.y,vP.x), r=length(vP/H)/(.86+.07*sin(an*3.+k*9.)+.05*sin(an*5.-k*4.)), px=fwidth(r)*1.2;
      float wet=1.-smoothstep(.86,.86+px,r), rim=wet*smoothstep(.74-px,.74,r), warn=(1.-smoothstep(.98,.98+px,r))*smoothstep(.88-px,.88,r);
      float gl=smoothstep(.9,.98,sin(vP.x*2.2+vP.y*3.4+uT*3.))*.9+smoothstep(.93,.99,sin(vP.x*5.-vP.y*2.+uT*2.1+k))*.6; float beat=.75+.25*sin(uT*9.);
      color=mix(${V('#5fd0f5')},${V('#ffffff')},clamp(gl+rim,0.,1.)); color=mix(color,${V('#ff3a26')},warn); a=max(wet*mix(.55,.95,clamp(gl+rim,0.,1.)),warn*beat); }`,
  { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 24, { extra: 'data', order: 1 });
  // 印から立ち上がる赤い光（遠くでは床の印が細い線になるので）。aI = 強さ
  const fence = pool(new THREE.BoxGeometry(2, 1, 2).translate(0, 0.5, 0), glass('varying float vH;', 'vH=position.y;', `color=mix(${V('#ff2f1c')},${V('#ffb03a')},smoothstep(.12,.0,vH)); a=(pow(1.-vH,1.7)*.62+step(vH,.06)*.4)*vI.x*step(vH,.995);`), 8, { extra: 'data', order: 3 });
  // キラーン：十字の星。aI = 濃さ
  const star = pool(new THREE.PlaneGeometry(2, 2), glass('varying vec2 vP;', 'vP=position.xy;', /* glsl */`
    vec2 d=abs(vP), r2=abs(vec2(vP.x+vP.y,vP.x-vP.y))*.7071*1.9; float s=pow(pow(d.x,.52)+pow(d.y,.52),1./.52), t=pow(pow(r2.x,.6)+pow(r2.y,.6),1./.6), r=length(vP); float f=min(s,t*1.05);
    float core=1.-smoothstep(.5,.62,f), edge=1.-smoothstep(.93,1.,f), halo=pow(clamp(1.-r*1.25,0.,1.),2.);
    color=mix(mix(${V('#ffcf3a')},${V('#ff9a12')},edge),${V('#ffffff')},core); a=max(edge,halo*.75)*vI.x;`, { depthTest: false }), 4, { extra: 'data', order: 6 });

  const wigGeo = wigShapes(), wigs = wigGeo.map((g) => pool(g, hair, 4, { shadow: true }));
  const tools = Object.fromEntries(Object.entries(toolShapes()).map(([k, list]) => [k, list.map((d) => ({ ...d, body: pool(d.geo, solid, 6, { shadow: true }), text: d.label && pool(d.label, paper, 6) }))]));
  const flame = pool(make((b) => { b.add(cyl(0, 0.34, 0.75, 7), '#ff7a1a', [0, 0.62, 0]); b.add(cyl(0.34, 0.12, 0.28, 7), '#ff5a14', [0, 0.12, 0]); b.add(cyl(0, 0.2, 0.5, 6), '#fff0a0', [0, 0.4, 0.2]); }), paintMaterial(1.1), 6);
  const crumbs = Object.fromEntries(Object.entries(crumbShapes()).map(([k, g]) => [k, pool(g, crumbPaint, k === 'puff' ? 40 : k === 'chip' ? 70 : 60, { extra: 'color' })]));

  const man = principalParts(solid, shine); root.add(man.g); man.g.traverse((o) => { o.frustumCulled = false; });
  const onHead = wigGeo.map((g) => { const w = new THREE.Mesh(g, hair); w.castShadow = true; w.frustumCulled = false; w.position.set(0, 0.8, 0); man.head.add(w); return w; });

  // --- 粒 ---
  /** 投げ上げた粒を1つ。age 秒目。床で1回はねる */
  const toss = (name, id, age, life, x, y, z, vx, vy, vz, size, c, g = 17) => {
    if (age < 0 || age > life) return;
    let py = y + vy * age - g / 2 * age * age, ag = age; const T = (vy + Math.sqrt(vy * vy + 2 * g * Math.max(0, y - 0.25))) / g;
    if (age > T) { const b = age - T, u = 0.38 * Math.sqrt(vy * vy + 2 * g * y); py = Math.max(0.25, 0.25 + u * b - g / 2 * b * b); ag = T + Math.min(b, 2 * u / g) * 0.6; }
    const s = size * smooth(age / 0.08) * (1 - smooth((age / life - 0.72) / 0.28)); if (s < 0.02) return;
    const flat = name === 'puff' || name === 'bubble' || name === 'drop', w = flat ? 0 : (hash(id, 9) - 0.5) * 10 * ag;
    crumbs[name].put(x + vx * ag, py, z + vz * ag, s, s, s, flat ? 0 : Math.sin(w) * 0.35, flat ? 0 : Math.cos(w * 0.8) * 0.45, name === 'chip' ? w : Math.sin(w * 0.7) * 0.6, c);
  };
  const dust = (id, n, age, life, x, y, z, rx, rz, size, c = '#ffffff') => { // 足もとへ広がる、もくもく
    if (age < 0 || age > life) return; const k = age / life, o = 1 - (1 - k) ** 2;
    for (let i = 0; i < n; i++) { const a = (i / n) * PI * 2 + id, s = size * (0.6 + 0.7 * hash(id, i)) * smooth(k / 0.15) * (1 - smooth((k - 0.4) / 0.6)); if (s > 0.02) crumbs.puff.put(x + Math.cos(a) * rx * o, y + s * 0.5 + k * 0.6, z + Math.sin(a) * rz * o, s, s * 0.85, s, i, a, 0, hue(c)); }
  };

  // --- 校長先生 ---
  let last = null, act = null, pops = [], kinds = [], slide = 0;
  const cast = (set) => { // この出来事の配役（1回だけ）
    act = set; const base2 = Math.floor(hash(Math.round(set.beats[0].D), 5) * (WIGS - 1)); pops = []; kinds = set.wigs.map((w, i) => (i ? 1 + (base2 + i) % (WIGS - 1) : 0));
    set.wigs.forEach((w, i) => { if (!pops[w.k]) pops[w.k] = { t: w.pop, kind: kinds[i] }; });
    slide = clamp(set.beats[0].D - set.wigs.at(-1).D - 7, 0, 18); // おじぎのまま、こちらへすべってくる
  };
  const sizeAt = (ahead) => clamp((ahead + 8) / FAR_BIG.from, 1, FAR_BIG.max);
  const spotD = (b, t) => b.D - slide * (1 - (1 - clamp((t - b.open - 0.2) / 0.95)) ** 2);
  const spotX = (b, s) => b.side * Math.min(5, 6.5 - 1.05 * s);
  const bowAt = (t, p0) => (t < p0 + 0.24 ? 1.22 * smooth((t - p0 + 0.42) / 0.3) : mix(1.22, 0.3, back((t - p0 - 0.24) / 0.3)));
  const glint = (x, y, z, size, a, turn) => { const d = 8 - z; star.put(x, y, z, size * d, size * d, 1, 0, 0, turn, a, 0, 0, 0); };

  function principal(run, set, t) {
    const b = set.beats[0], here = run.dist(), D = spotD(b, t), z = here - D, p0 = pops[0].t, g = man.g; g.visible = t > b.open && z < 9; if (!g.visible) return;
    const s = sizeAt(-z), out = smooth((t - b.open - 0.02) / 0.4), X = spotX(b, s), x = mix(b.side * (6.6 + 1.1 * s), X, out);
    let near = 9, next = null, since = 9; for (const p of pops) { const d = t - p.t; if (d >= 0) since = d; else if (!next) { next = p; near = -d; } }
    const hop = since < 0.3 ? Math.sin(since / 0.3 * PI) * 0.22 : 0, shiver = since < 9 && near < 0.35 ? Math.sin(t * 75) * 0.05 : 0, panic = t > p0 + 0.24;
    g.position.set(x + shiver * s, (Math.abs(Math.sin(t * 16)) * 0.16 * (1 - out) + hop) * s, z);
    g.scale.set(s * (1 + 0.07 * Math.exp(-since * 7)), s * (1 - 0.16 * Math.exp(-since * 9) + 0.06 * (near < 0.3 && panic ? 1 - near / 0.3 : 0)), s);
    g.rotation.set(0, (panic ? -b.side * 0.24 + Math.sin(t * 7) * 0.22 * smooth((t - p0 - 0.4) / 0.3) : -b.side * mix(1.1, 0.1, out)), (1 - out) * Math.sin(t * 16) * 0.12);
    const bow = t < p0 - 0.42 ? 0 : bowAt(t, p0); man.waist.rotation.x = bow; man.head.rotation.x = t < p0 + 0.24 ? bow * 0.22 : 0.12; man.head.rotation.z = panic ? Math.sin(t * 9) * 0.1 : 0;
    man.calm.visible = !panic; man.shock.visible = panic;
    // 腕：おじぎは気をつけ → 飛ぶたびに、ばっと開いて、また頭を押さえる
    const hold = panic ? smooth((since - (since === t - p0 ? 0.26 : 0.1)) / 0.16) : 0, fling = panic || since < 0.4 ? Math.exp(-since * 6) : 0;
    man.arms.forEach((a, i) => { const m = i ? 1 : -1, up = mix(0.16, 2.93, hold) - fling * (hold ? 0.9 : -1.6); a.rotation.set(-0.1 * (1 - hold) + 0.16 * hold, 0, m * (up + (hold ? Math.sin(t * 22 + i * 2) * 0.05 : 0))); });
    // 頭の上：最初の七三か、次に生えてくるカツラ
    for (let i = 0; i < WIGS; i++) onHead[i].visible = false;
    if (next) {
      const first = next === pops[0], k = first ? 1 : back((0.36 - near) / 0.3), w = onHead[next.kind];
      if (k > 0.02) { w.visible = true; const f = 0.8 * k; w.scale.set(f, f * (near < 0.12 ? 1.35 : 1), f); w.position.y = first ? 0.84 : 0.92; w.rotation.y = first ? 0 : (1 - clamp(k)) * 3; w.rotation.z = first ? Math.sin(t * 60) * 0.05 * smooth((0.3 - near) / 0.2) : 0; }
    }
    // 頭のてっぺん（画面の座標）
    const a = man.waist.rotation.x, len = (HEAD + 1.1) * s, hx = x, hy = g.position.y + (HIP + 0) * s + Math.cos(a) * len, hz = z + Math.sin(a) * len;
    if (since < 9) {
      const k = since === t - p0 ? since : since - 0.02, big = since === t - p0 ? 1 : 0.72;
      const pulse = k < 0.07 ? back(k / 0.07) : k < 0.55 ? mix(1, 0.5, smooth((k - 0.07) / 0.2)) : 0; // ポンッの瞬間にキラーン!
      if (pulse > 0 && !(k > 0.36 && next && near < 0.3)) glint(hx - 0.42 * s, hy + 0.12 * s, hz + 0.5, 0.15 * big * pulse, 1 - smooth((k - 0.42) / 0.12), k * 0.5);
      const c = (t - p0) * 1.25 % 1, n = Math.floor((t - p0) * 1.25); if (since > 0.5 && c < 0.45 && !(next && near < 0.34)) glint(hx + (n % 2 ? 0.4 : -0.4) * s, hy - 0.05 * s, hz + 0.5, 0.085 * Math.sin(c / 0.45 * PI), 1, c * 1.4); // その後も、ときどき光る
      for (let i = 0; i < 7; i++) { const an = (i / 7) * PI * 2 + 0.3, r = (0.4 + since * 5) * s; if (since < 0.32) crumbs.puff.put(hx + Math.cos(an) * r * 0.75, hy + Math.sin(an) * r * 0.6, hz - 0.3, 0.3 * s * (1 - since / 0.32), 0.3 * s * (1 - since / 0.32), 0.3 * s * (1 - since / 0.32), i, an, 0, hue('#ffffff')); }
      if (panic) for (let i = 0; i < 6; i++) { const c2 = t * 1.7 + i / 6, f = c2 % 1, sd = i % 2 ? 1 : -1, w = 0.34 * s * (1 - f * 0.5); crumbs.drop.put(hx + sd * (0.75 + f * 1.1) * s, hy + (-0.35 + 1.1 * f - 1.7 * f * f + (i % 3) * 0.14) * s, hz, w * 0.6, w * 0.8, w * 0.6, 0, 0, sd * -(0.9 - f), hue('#4fc0f5')); } // 汗
    }
    dust(3, 6, t - b.open - 0.1, 0.5, b.side * 5.6, 0, here - b.D, 1.6, 1.8, 0.7);
    if (t > b.open + 0.3 && t < p0 + 0.1) for (let i = 0; i < 6; i++) { const f = (t * 3 + i / 6) % 1; crumbs.puff.put(x + (hash(i, 2) - 0.5) * 1.6 * s, 0.2 * s, z - f * 5, 0.32 * s * (1 - f), 0.26 * s * (1 - f), 0.32 * s * (1 - f), i, 0, 0, hue('#ffffff')); } // すべる足もとの煙
  }

  function wig(run, set, w, i, t) {
    if (t < w.pop || w.worn) return;
    const here = run.dist(), kind = wigs[kinds[i]], x1 = run.laneX(w.lane), z1 = here - w.D, seed = w.id * 3 + 1;
    if (w.blown != null) { const g = t - w.blown; if (g > 1) return; const dir = w.lane === 1 ? (w.id % 2 ? 1 : -1) : w.lane - 1, k = 1 - smooth((g - 0.75) / 0.25); kind.put(run.x + dir * 9 * g, 0.5 + 11 * g - 9 * g * g, -2 - 20 * g, k, k, k, g * 14, g * 9, g * 7); return; }
    if (z1 > 9) return;
    const u = clamp((t - w.pop) / (w.land - w.pop)), a = t - w.land;
    if (a < 0) {
      const b = set.beats[0], D0 = spotD(b, w.pop), S = sizeAt(D0 - run.dist(w.pop)), first = w.k === 0, bow = first ? 1.22 : 0.3, len = (HEAD + 1.2) * S, y0 = HIP * S + Math.cos(bow) * len, zz = Math.sin(bow) * len;
      const s = mix(0.85 * S, 1, u) + 1.0 * Math.sin(u * PI), way = u * (0.72 + 0.28 * u), y = mix(y0, 0.05, u) + 4 * Math.min(3.6, 8.3 - (y0 + 0.1) / 2) * u * (1 - u);
      const D = mix(D0 - zz, w.D + 1.7, way), turn = (1 - u) * PI * 4;
      kind.put(mix(spotX(b, S), x1, way), y, here - D, s, s, s, turn, turn * 0.35 * (i % 2 ? 1 : -1), Math.sin(u * PI * 3) * 0.5);
      for (let j = 1; j < 6; j++) { const uu = u - j * 0.045; if (uu < 0) break; const ww = uu * (0.72 + 0.28 * uu), r = 0.34 * s * (1 - j / 6.5); crumbs.puff.put(mix(spotX(b, S), x1, ww), mix(y0, 0.05, uu) + 4 * Math.min(3.6, 8.3 - (y0 + 0.1) / 2) * uu * (1 - uu), here - mix(D0 - zz, w.D + 1.7, ww) - 0.4, r, r, r, j, i, 0, hue('#ffffff')); }
      mark.put(x1, 0.05, z1, 1.75, 1, 2.1, 0, 0, 0, 2, u, 1.75, 2.1);
      return;
    }
    const glide = 1.7 * (1 - clamp(a / 0.45)) ** 2, squash = Math.exp(-a * 8) * Math.cos(a * 26) * 0.45, tick = Math.max(0, Math.sin(t * 5.3 + seed)) ** 6; // ときどき、ぴくっ
    kind.put(x1 + Math.sin(t * 3.1 + seed) * 0.05, 0.1 + tick * 0.16, z1 - glide, 1.08 * (1 + squash * 0.5 - tick * 0.1), 1.12 * (1 - squash + tick * 0.25), 1.08 * (1 + squash * 0.4), tick * -0.25, Math.sin(t * 2.3 + seed) * 0.35 + (i % 2 ? 0.25 : -0.25), Math.sin(t * 6 + seed) * 0.07);
    const k = back(a / 0.25); mark.put(x1, 0.05, z1, 1.65 * k, 1, 2.0 * k, 0, 0, 0, 3, hash(seed, 2), 1.65, 2.0);
    for (let j = 0; j < 9; j++) { const an = (j / 9) * PI * 2 + i; toss('drop', seed + j, a, 0.5, x1, 0.2, z1, Math.cos(an) * 3.6, 3.4 + hash(seed, j) * 2, Math.sin(an) * 3.6, 0.42, hue(j % 2 ? '#8fe0ff' : '#ffffff')); } // ぺちゃっ
    const c = (t * 0.9 + hash(seed, 4)) % 1; if (a > 0.3 && c < 0.4) glint(x1 + (hash(seed + Math.floor(t * 0.9 + hash(seed, 4)), 6) - 0.5) * 2.2, 0.35, z1 + 1.2, 0.022 * Math.sin(c / 0.4 * PI), 0.95, 0.2);
  }

  // --- 授業 ---
  const kindOf = (o, beat, i) => (Math.floor(hash(Math.round(beat.set.beats[0].D), 8) * 3) + beat.k + i) % 3; // 波ごとに違う道具。並ぶ2つも違う
  function tool(subject, d, x, y, z, k, sy, rx, ry, rz, t, id) {
    const lift = d.ball ? 0.96 * k * sy : 0; d.body.put(x, y + lift, z, k * (d.ball ? 0.96 : 1), k * sy * (d.ball ? 0.96 : 1), k * (d.ball ? 0.96 : 1), rx, ry, rz); d.text?.put(x, y, z, k, k * sy, k, rx, ry, rz);
    if (d.flame) { const f = 1 + 0.16 * Math.sin(t * 23 + id) + 0.1 * Math.sin(t * 37); p3.set(0, d.flame * sy * k, 0).applyEuler(e.set(rx, ry, rz)); flame.put(x + p3.x, y + p3.y, z + p3.z, k * 1.4, k * 1.25 * f, k * 1.4, rx, ry, rz + Math.sin(t * 9) * 0.1); }
  }
  function lesson(run, set, beat, t) {
    if (t < beat.open) return; const here = run.dist(), z = here - beat.D, tint = TINT[set.subject], names = CRUMBS[set.subject]; if (z > 12 && t > beat.end + 1) return;
    const u = clamp((t - beat.open) / (beat.land - beat.open)), a = t - beat.land, broke = beat.list.every((o) => o.smash);
    // 赤い印。隣り合う2車線は1枚につなぐ
    const wide = beat.form === 'wide', one = wide ? 1 : beat.list.length, live = smooth((t - beat.open) / 0.08);
    if (z < 8 && !broke) for (let i = 0; i < one; i++) {
      const x = wide ? (run.laneX(beat.list[0].lane) + run.laneX(beat.list[1].lane)) / 2 : run.laneX(beat.list[i].lane), hw = wide ? 3.15 : 1.5; if (!wide && beat.list[i].smash) continue;
      mark.put(x, 0.05, z, hw, 1, 1.75, 0, 0, 0, a < 0 ? 0 : 1, a < 0 ? u : 1, hw, 1.75);
      if (a < 0.25) fence.put(x, 0.05, z, hw, mix(2.6, 0.9, u), 1.75, 0, 0, 0, live * (0.75 + 0.25 * Math.sin(t * 24)) * (1 - smooth(a / 0.25)), 0, 0, 0);
    }
    for (const [i, o] of beat.list.entries()) {
      const d = tools[set.subject][kindOf(o, beat, i)], side = beat.side || (o.lane ? 1 : -1), x1 = run.laneX(o.lane), way = -side, seed = o.id * 7;
      if (o.smash) { // 砕けて飛ぶ
        const g = t - o.smash.t; if (g > 1) continue; const s = o.smash.side, k = 1 - smooth((g - 0.55) / 0.35);
        if (k > 0.02) tool(set.subject, d, x1 + s * 7 * g, 0.4 + 10 * g - 8 * g * g, -2.4 - 17 * g, k, 1, -g * 7, g * 3, -s * g * 9, t, o.id);
        for (let j = 0; j < 22; j++) { const h = (n) => hash(seed + j, n); toss(j % 2 ? 'chip' : names[j % 3], seed + j, g, 0.95, x1 + (h(1) - 0.5) * 2, 0.5 + h(2) * 1.3, -2.4 - h(3), s * 3 + (h(4) - 0.5) * 17, 3 + h(5) * 9, -6 - h(6) * 18, 0.34 + h(7) * 0.4, hue(j % 5 ? tint[j % 3] : RED)); }
        dust(seed, 8, g, 0.45, x1, 0.6, -2.6 - g * 8, 2.4, 1.6, 0.55); continue;
      }
      if (a < 0) { // ドアから転がり出て、はねて、車線の上へ
        const far = Math.abs(side * 6 - x1) > 4.5, start = 0.05 + (wide && !far ? 0.16 : 0), k = clamp((u - start) / (1 - start)); if (k <= 0) continue;
        const hop = k < 0.36 ? Math.abs(Math.sin(k / 0.36 * PI)) * 0.7 : 4 * 3.4 * ((k - 0.36) / 0.64) * (1 - (k - 0.36) / 0.64), xk = k < 0.36 ? 0.42 * (k / 0.36) : mix(0.42, 1, (k - 0.36) / 0.64), roll = (1 - k) * PI * 2 * (far ? 1.5 : 1);
        const cx = mix(side * 8, x1, xk), big = 1 + 0.3 * Math.sin(k * PI), hang = 0.85 * big; // 回るのは、まん中を軸に
        p3.set(0, -hang, 0).applyEuler(e.set(0.35 * Math.sin(k * PI * 2), 0, side * roll)); const oy = p3.y, ox = p3.x, oz = p3.z;
        tool(set.subject, d, cx + ox, hop + hang + oy, z + oz, big, 1, 0.35 * Math.sin(k * PI * 2), 0, side * roll, t, o.id);
        for (let j = 0; j < 4; j++) { const f = (t * 7 + j / 4) % 1; crumbs.puff.put(cx + side * (0.8 + f * 1.8), 0.4 + hop * 0.6, z + (hash(j, 1) - 0.5) * 1.6, 0.4 * (1 - f), 0.4 * (1 - f), 0.4 * (1 - f), j, 0, 0, hue('#ffffff')); }
      } else if (z < 9) {
        const sq = Math.exp(-a * 8) * Math.cos(a * 27) * 0.38, wob = Math.exp(-a * 3) * Math.sin(a * 19) * 0.12, beatIt = 1 + 0.03 * Math.sin(t * 9 + seed), rock = d.ball ? Math.sin(t * 3.4 + seed) * 0.22 : 0;
        tool(set.subject, d, x1 - rock * 0.9, 0, z, 1 + sq * 0.32, (1 - sq) * beatIt, 0, 0, wob + rock, t, o.id);
        dust(seed, 10, a, 0.5, x1, 0, z, 2.5, 2.7, 0.62);
        for (let j = 0; j < 9; j++) { const an = (j / 9) * PI * 2 + seed, h = hash(seed, j); toss(names[j % 3], seed + j, a, 0.95, x1, 0.8, z, Math.cos(an) * (3 + 3 * h), 6 + 4 * h, Math.sin(an) * 4 + 2, 0.62, hue(tint[j % 3])); }
        for (let j = 0; j < 4; j++) { const c = t * 0.75 + j / 4 + h01(seed), f = c % 1, n = Math.floor(c), s = 0.38 * Math.sin(Math.min(1, f * 1.15) * PI) ** 0.6; if (a > 0.25 && s > 0.03) crumbs[names[j % 3]].put(x1 + (hash(seed + n, j) - 0.5) * 1.8 + Math.sin(t * 4 + j) * 0.15, 2.2 + f * 1.4, z + (hash(n, j) - 0.5) * 1.4, s, s, s, 0, 0, Math.sin(t * 5 + j) * 0.35, hue(tint[(j + n) % 3])); } // 上へ立ちのぼる
      }
    }
    // ドアからあふれる数字・泡・音符・星
    if (z < 9) for (const side of beat.side ? [beat.side] : [-1, 1]) for (let j = 0; j < (beat.side ? 26 : 15); j++) {
      const id = beat.k * 97 + j + (side > 0 ? 500 : 0), h = (n) => hash(id, n);
      toss(names[j % 3], id, t - beat.open - 0.02 - h(1) * 0.5, 1.15, side * 6.2, 0.6 + h(2) * 3, z + (h(3) - 0.5) * 3, -side * (2.5 + h(4) * 9), 2 + h(5) * 6, 1 + h(6) * 7, 0.55 + 0.4 * h(7), hue(tint[j % 3]));
    }
  }
  const h01 = (n) => hash(n, 77);

  const hide = () => { root.visible = false; };
  return {
    hide,
    warm(draw) {
      const parts = [man.g, man.calm, man.shock, ...onHead]; root.visible = true;
      for (const p of pools) { p.mesh.visible = true; p.mesh.count = Math.max(1, p.mesh.count); }
      for (const p of parts) p.visible = true;
      draw(); for (const p of pools) { p.mesh.count = 0; p.mesh.visible = false; } man.g.visible = false; hide();
    },
    sync(run, time) {
      if (!run?.sets || run.inside) { hide(); return; }
      if (run !== last) { last = run; act = null; }
      root.visible = true; clock.value = time % 600; man.g.visible = false;
      const { t } = run;
      for (const set of run.sets) {
        if (t < set.start) continue;
        if (set.kind === 'wig') { if (act !== set) cast(set); principal(run, set, t); set.wigs.forEach((w, i) => wig(run, set, w, i, t)); }
        else if (set.kind === 'lesson') for (const b of set.beats) lesson(run, set, b, t);
      }
      for (const p of pools) p.done();
    },
  };
}
