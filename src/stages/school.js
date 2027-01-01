import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HALL } from '../school-run.js';
import { closedDoor, doorSpots, WALL } from '../school/doors.js';
import { builder, paintMaterial } from '../builder.js';

// 学校の廊下：1周 480 m。左は教室と掲示板、右は校庭の見える大きな窓。まっすぐ。
// ドアは 12 + 24n m（doorSpots）。ドアとドアの間（中心 24n m、前後 7.4 m）を「区画」と呼び、区画ごとに中身を変える
const DUSK = '#ffcf94', DARK = '#0d1640';
const HAZE = '#fff3da', TOP = 9.4, HALF = 7.4, WIN = { y0: 2.1, y1: 7, half: 7.2, pane: 3.6, bar: 5.2 }; // WIN = 右の窓：下・上・前後の半分・1枚の幅・横の桟
const YARD = { x: 12.4, x0: 6.5, x1: 10.7, h: 4.6, y0: 4.3, y1: 8 }; // 昇降口：右の壁・突き当たりの開口・高い窓
const inHall = (s) => s > HALL[0] && s < HALL[1];

// 場所ごとの色。[始まり, 終わり, 壁の上, 壁の下（腰板）, 見切り]
const ZONES = [
  { to: 96, wall: '#fbeccb', low: '#e8c48c', rail: '#b98a55' },   // 低学年・図工
  { to: 168, wall: '#e6efe9', low: '#a9c8c2', rail: '#6f9a96' },  // 理科
  { to: 246, wall: '#f8eed6', low: '#d9bd92', rail: '#a47c50' },  // 昇降口
  { to: 312, wall: '#f1e6ee', low: '#c7a9b9', rail: '#8d6478' },  // 音楽
  { to: 366, wall: '#fdf0cc', low: '#cfe0d6', rail: '#8fb0a2' },  // 給食・手洗い
  { to: 432, wall: '#d9cbb8', low: '#7c5a48', rail: '#4d352c' },  // 職員室
  { to: 480, wall: '#f6ecd4', low: '#b9c9da', rail: '#7e93ab' },  // 階段
];
const zone = (s) => ZONES.find((z) => ((s % 480) + 480) % 480 < z.to);

// ---------- 文字と絵。canvas 2枚に全部描いて、切り取って貼る ----------
const FONT = '"Hiragino Sans","Hiragino Maru Gothic ProN",sans-serif';
const PLATES = ['一年一組', '一年二組', '二年一組', '図工室', '理科室', '理科準備室', '家庭科室', '保健室', '児童会室', '放送室', '音楽室', '楽器室', '図書室', '給食室', '配膳室', '職員室', '校長室', '職員室', '六年一組', '六年二組'];
const cell = {}; // 名前 → { sheet, x, y, w, h }
function paper(draw) { const c = document.createElement('canvas'); c.width = c.height = 1024; draw(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
function sheets() {
  const at = (g, sheet, name, x, y, w, h, bg, fn) => { cell[name] = { sheet, x, y, w, h }; g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); } fn(g, w, h); g.restore(); };
  const text = (g, s, x, y, px, color, weight = 900, wide) => { g.font = `${weight} ${px}px ${FONT}`; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y, wide); };
  const tall = (g, s, x, y0, y1, px, color, weight) => [...s].forEach((c, i, a) => text(g, c, x, y0 + (y1 - y0) * (i + 0.5) / a.length, px, color, weight));
  const dot = (g, x, y, r, c, ry = r) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, r, ry, 0, 0, 7); g.fill(); };
  const poly = (g, c, ...p) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.closePath(); g.fill(); };
  const line = (g, c, w, ...p) => { g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); };
  const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };

  const words = paper((g) => {
    PLATES.forEach((s, i) => { const red = i >= 15 && i < 18; at(g, 0, `plate${i}`, i % 14 * 72, Math.floor(i / 14) * 150, 72, 150, red ? '#c4201c' : '#fffdf4', (c, w, h) => { c.strokeStyle = red ? '#5d0f10' : '#3f6d5a'; c.lineWidth = 9; c.strokeRect(0, 0, w, h); tall(c, s, w / 2, 10, h - 10, s.length > 4 ? 27 : 33, red ? '#fff3d8' : '#22302b'); }); });
    ['元気', '友だち', '走るな', '給食', '昼休み', '努力', 'にげろ'].forEach((s, i) => at(g, 0, `shodo${i}`, i * 104, 300, 104, 172, '#fffefa', (c, w) => { tall(c, s, w / 2 + 6, 8, 158, s.length > 2 ? 47 : 66, '#1d1b20'); if (i % 3 !== 1) { c.strokeStyle = '#ee6a4c'; c.lineWidth = 5; for (const r of [30, 22, 13]) { c.beginPath(); c.arc(24, 146, r * 0.62, 0, 7); c.stroke(); } } }));
    at(g, 0, 'eye', 728, 300, 104, 172, '#ffffff', (c, w) => { [[34], [22, 22], [15, 15, 15], [10, 10, 10, 10], [6, 6, 6, 6]].forEach((row, j) => row.forEach((r, i) => { c.strokeStyle = '#26262c'; c.lineWidth = r * 0.3; const a = i * 1.57 + j; c.beginPath(); c.arc(w * (i + 0.5) / row.length, [26, 68, 102, 130, 153][j], r * 0.62, a + 0.5, a + 5.8); c.stroke(); })); });
    at(g, 0, 'gym', 832, 300, 192, 172, '#ffe45c', (c, w, h) => { text(c, 'そうじ当番', w / 2, 26, 30, '#3a2c20'); dot(c, w / 2, 105, 58, '#fff'); ['床', 'ほうき', '黒板', '窓'].forEach((s, i) => text(c, s, w / 2 + Math.cos(i * 1.57 + 0.78) * 34, 105 + Math.sin(i * 1.57 + 0.78) * 30, 20, '#3a2c20')); line(c, '#e8503a', 4, w / 2 - 58, 105, w / 2 + 58, 105); line(c, '#e8503a', 4, w / 2, 47, w / 2, 163); });
    at(g, 0, 'norun', 0, 472, 256, 350, '#ffffff', (c, w, h) => {
      rect(c, '#e5342b', 0, 0, w, 72); text(c, 'ろうかは', w / 2, 38, 50, '#fff');
      dot(c, 128, 168, 88, '#e5342b'); dot(c, 128, 168, 70, '#fff');
      dot(c, 146, 128, 19, '#2b2b33'); line(c, '#2b2b33', 22, 136, 156, 118, 188); line(c, '#2b2b33', 12, 137, 156, 165, 172, 182, 158); line(c, '#2b2b33', 12, 133, 156, 104, 158, 92, 176); line(c, '#2b2b33', 14, 119, 188, 146, 204, 142, 226); line(c, '#2b2b33', 14, 117, 188, 98, 210, 74, 206);
      line(c, '#e5342b', 17, 76, 116, 180, 220); text(c, '走らない！', w / 2, 304, 47, '#e5342b', 900, 240);
    });
    at(g, 0, 'menu', 256, 472, 256, 175, '#fff', (c, w) => { rect(c, '#ff9a3c', 0, 0, w, 42); text(c, '今日の給食', w / 2, 22, 30, '#fff'); dot(c, 60, 116, 40, '#f4d9a0'); dot(c, 60, 112, 31, '#8a4a22'); dot(c, 48, 106, 9, '#e8883a'); dot(c, 70, 118, 8, '#f2cf5a'); dot(c, 142, 122, 30, '#e8e8ee'); dot(c, 142, 120, 23, '#b8dc7a'); rect(c, '#4a90d8', 192, 78, 38, 66); poly(c, '#eef4fb', 192, 78, 211, 58, 230, 78); text(c, '牛乳', 211, 112, 17, '#fff'); text(c, 'カレー', 60, 163, 17, '#5a3a22'); });
    at(g, 0, 'table', 256, 647, 256, 175, '#fffbe8', (c, w) => { text(c, '時間わり', w / 2, 18, 24, '#2d5a88'); const D = ['月', '火', '水', '木', '金'], K = ['国', '算', '理', '体', '音', '図', '社', '道']; for (let i = 0; i < 5; i++) { text(c, D[i], 38 + i * 46, 46, 20, '#e5532b'); for (let j = 0; j < 5; j++) { rect(c, ['#ffd9d2', '#d5ebff', '#dcf3cf', '#fff0b4', '#eadcff'][(i * 3 + j * 2) % 5], 17 + i * 46, 59 + j * 22, 42, 20); text(c, K[(i * 3 + j * 5) % 8], 38 + i * 46, 70 + j * 22, 17, '#33333c'); } } });
    at(g, 0, 'quiet', 512, 472, 256, 175, '#c4201c', (c, w, h) => { c.strokeStyle = '#ffdf8a'; c.lineWidth = 7; c.strokeRect(10, 10, w - 20, h - 20); text(c, 'しずかに！', w / 2, 62, 45, '#fff6dc'); text(c, '先生が見ています', w / 2, 122, 26, '#ffdf8a'); });
    at(g, 0, 'stop', 512, 647, 256, 175, '#fff2dc', (c, w, h) => { rect(c, '#c4201c', 0, 0, w, 60); text(c, '職員室', w / 2, 32, 46, '#fff'); text(c, 'ノックを三回', w / 2, 92, 33, '#7c1414'); text(c, 'かくごを一回', w / 2, 138, 33, '#c4201c'); });
    at(g, 0, 'goal', 768, 472, 256, 175, '#e8f6e4', (c, w) => { rect(c, '#4e9a5c', 0, 0, w, 44); text(c, '今週のめあて', w / 2, 23, 30, '#fff'); text(c, 'わすれ物', w / 2, 84, 42, '#2d5136'); text(c, 'ゼロ！', w / 2, 137, 48, '#e5532b'); });
    at(g, 0, 'wash', 768, 647, 256, 175, '#d8f0ff', (c, w) => { text(c, '手をあらおう', w / 2, 30, 35, '#1f5f9a'); dot(c, 100, 112, 34, '#f3bf95', 26); dot(c, 152, 118, 34, '#f0b98d', 26); for (let i = 0; i < 9; i++) { dot(c, 60 + i * 18, 92 + (i * 37) % 52, 8 + i % 3 * 5, '#ffffffcc'); } });
    [['昇 降 口', '#2f6f9e', '#fff'], ['ろうかは しずかに 歩こう', '#e8503a', '#fff'], ['おいしい給食 のこさず食べよう', '#ffb52e', '#5a3310'], ['↑ 右側通行 ↑', '#3f8f6b', '#fff']].forEach(([s, bg, fg], i) => at(g, 0, `wide${i}`, i % 2 * 512, 822 + (i >> 1) * 100, 512, 100, bg, (c, w, h) => text(c, s, w / 2, h / 2 + 3, i ? 42 : 66, fg, 900, 480)));
  });

  const pictures = paper((g) => {
    const face = (c, x, y, r, skin = '#f6c49a') => { dot(c, x, y, r, skin); dot(c, x - r * 0.36, y, r * 0.13, '#222'); dot(c, x + r * 0.36, y, r * 0.13, '#222'); c.strokeStyle = '#c8382c'; c.lineWidth = r * 0.16; c.beginPath(); c.arc(x, y + r * 0.15, r * 0.45, 0.3, 2.85); c.stroke(); };
    const KIDS = [
      (c) => { rect(c, '#86c96a', 0, 74, 128, 22); dot(c, 106, 20, 14, '#ff6a3a'); rect(c, '#ffe08a', 34, 46, 42, 34); poly(c, '#e8503a', 28, 48, 55, 22, 82, 48); rect(c, '#8a5a3a', 48, 60, 13, 20); },
      (c) => { dot(c, 60, 58, 32, '#5cb85c', 22); dot(c, 98, 34, 17, '#5cb85c', 13); line(c, '#5cb85c', 15, 82, 52, 94, 38); line(c, '#5cb85c', 13, 32, 60, 10, 78); rect(c, '#5cb85c', 46, 70, 10, 20); rect(c, '#5cb85c', 70, 70, 10, 20); dot(c, 102, 31, 3, '#111'); for (let i = 0; i < 4; i++) poly(c, '#ffb52e', 34 + i * 13, 41, 41 + i * 13, 25, 47 + i * 13, 40); },
      (c) => { face(c, 34, 42, 19); face(c, 74, 36, 23, '#f0b98d'); face(c, 106, 58, 14); rect(c, '#e8503a', 20, 61, 28, 40); rect(c, '#3f7fd0', 56, 60, 36, 40); rect(c, '#ffd23c', 95, 72, 22, 30); poly(c, '#33303a', 12, 34, 34, 14, 56, 34); poly(c, '#33303a', 50, 26, 74, 6, 98, 26); },
      (c) => { rect(c, '#26356e', 0, 0, 128, 96); for (let i = 0; i < 9; i++) dot(c, (i * 47) % 128, (i * 31) % 90, 2.5, '#ffe98a'); poly(c, '#f4f4f0', 52, 66, 52, 32, 64, 8, 76, 32, 76, 66); dot(c, 64, 38, 7, '#58b8ea'); poly(c, '#e8503a', 52, 50, 38, 70, 52, 66); poly(c, '#e8503a', 76, 50, 90, 70, 76, 66); poly(c, '#ffb52e', 54, 68, 64, 94, 74, 68); },
      (c) => { dot(c, 64, 52, 34, '#f5a04a', 30); poly(c, '#f5a04a', 32, 40, 34, 6, 58, 26); poly(c, '#f5a04a', 96, 40, 94, 6, 70, 26); face(c, 64, 54, 26, '#ffd9a4'); for (const k of [-1, 1]) for (const y of [56, 64]) line(c, '#5a3a22', 3, 64 + k * 24, y, 64 + k * 56, y + (y - 60)); },
      (c) => { rect(c, '#7cd0ee', 0, 0, 128, 96); dot(c, 60, 50, 32, '#ff7a5c', 20); poly(c, '#ff7a5c', 86, 50, 116, 30, 116, 70); dot(c, 44, 44, 7, '#fff'); dot(c, 43, 44, 3.5, '#111'); for (let i = 0; i < 4; i++) dot(c, 14 + i * 5, 34 - i * 9, 4, '#ffffff'); },
      (c) => { ['#e8503a', '#ffa02e', '#ffe04a', '#5cb85c', '#4a90d8', '#8a5cc8'].forEach((k, i) => { c.strokeStyle = k; c.lineWidth = 9; c.beginPath(); c.arc(64, 92, 78 - i * 8.6, 3.14, 6.29); c.stroke(); }); },
      (c) => { dot(c, 64, 54, 36, '#f07a5c', 34); poly(c, '#ffe04a', 34, 32, 30, 4, 52, 24); poly(c, '#ffe04a', 94, 32, 98, 4, 76, 24); dot(c, 50, 48, 10, '#fff'); dot(c, 78, 48, 10, '#fff'); dot(c, 51, 50, 4, '#111'); dot(c, 77, 50, 4, '#111'); line(c, '#2b2b33', 6, 36, 32, 58, 42); line(c, '#2b2b33', 6, 92, 32, 70, 42); rect(c, '#7c1414', 42, 68, 44, 13); for (let i = 0; i < 4; i++) poly(c, '#fff', 44 + i * 11, 68, 53 + i * 11, 68, 48 + i * 11, 76); },
    ];
    KIDS.forEach((fn, i) => at(g, 1, `kid${i}`, i * 128, 0, 128, 96, ['#fffdf5', '#e3f4ff', '#fff3d6', '#fff'][i % 4], fn));
    // 肖像画：目は光るので、あとで上に重ねる（目の中心は左右 0.36 / 0.64・上から 0.43）
    [['#e9e4da', 'curl'], ['#7a4a2c', 'wild'], ['#33303a', 'flat'], ['#c9ccd4', 'wild'], ['#d8a04a', 'curl'], ['#55423a', 'beard']].forEach(([hair, kind], i) => at(g, 1, `face${i}`, i * 160, 96, 160, 208, '#8a6428', (c, w, h) => {
      rect(c, '#e2b85a', 5, 5, w - 10, h - 10); rect(c, ['#3d4a3a', '#4a3340', '#33435a'][i % 3], 15, 15, w - 30, h - 30);
      if (kind === 'curl') for (let k = 0; k < 12; k++) dot(c, 80 + Math.cos(k * 0.36 - 3.55) * 46, 88 + Math.sin(k * 0.36 - 3.55) * 50 + (k < 2 || k > 9 ? 24 : 0), 19, hair);
      if (kind === 'wild') for (let k = 0; k < 13; k++) { const a = k * 0.33 - 3.55; poly(c, hair, 80 + Math.cos(a - 0.35) * 34, 88 + Math.sin(a - 0.35) * 40, 80 + Math.cos(a) * 66, 88 + Math.sin(a) * 68, 80 + Math.cos(a + 0.35) * 34, 88 + Math.sin(a + 0.35) * 40); }
      poly(c, '#25222c', 18, 193, 34, 160, 80, 146, 126, 160, 142, 193); poly(c, '#f7f2e6', 62, 150, 98, 150, 88, 180, 80, 162, 72, 180);
      dot(c, 80, 96, 36, '#eeb98f', 46); if (kind === 'flat') { poly(c, hair, 40, 92, 42, 46, 80, 34, 118, 46, 120, 92, 108, 66, 60, 62); } if (kind === 'beard') { dot(c, 80, 130, 30, hair, 26); poly(c, hair, 44, 84, 50, 46, 110, 46, 116, 84, 100, 62, 60, 62); }
      dot(c, 80, 106, 6, '#d9976a', 9); line(c, '#8c3a2c', 5, 68, 126 - (i % 2) * 3, 80, 123, 92, 126 - (i % 2) * 3);
      line(c, i === 0 ? '#a49c90' : '#3a2a26', 7, 46, 74, 70, 82); line(c, i === 0 ? '#a49c90' : '#3a2a26', 7, 114, 74, 90, 82);
    }));
    // 職員室のすりガラス：先生たちの影
    at(g, 1, 'staff', 0, 304, 512, 250, '#f0b45c', (c, w, h) => {
      const q = c.createLinearGradient(0, 0, 0, h); q.addColorStop(0, '#ffdf94'); q.addColorStop(1, '#d9793c'); rect(c, q, 0, 0, w, h);
      [[70, 96, 1], [205, 74, 1.2], [335, 104, 0.95], [450, 84, 1.12]].forEach(([x, y, k], i) => { const S = '#4a2320'; dot(c, x, y, 36 * k, S, 40 * k); poly(c, S, x - 66 * k, h, x - 50 * k, y + 46 * k, x + 50 * k, y + 46 * k, x + 66 * k, h); if (i === 1) for (let j = 0; j < 5; j++) poly(c, S, x - 40 + j * 16, y - 26, x - 38 + j * 19, y - 66, x - 18 + j * 16, y - 26); if (i === 2) dot(c, x, y - 40, 20, S); if (i === 0) line(c, S, 13, x + 50, y + 60, x + 62, y - 6, x + 58, y - 60); for (const m of [-1, 1]) poly(c, '#ffe9a0', x + m * 6 * k, y + 2, x + m * 25 * k, y - 11 * k, x + m * 24 * k, y + 6 * k); });
    });
    at(g, 1, 'planets', 512, 304, 256, 250, '#1f2d63', (c) => { text(c, '太陽のなかま', 128, 26, 28, '#ffe98a'); dot(c, 0, 150, 58, '#ff9a3c'); [[80, 112, 9, '#c9b8a4'], [112, 176, 14, '#f2cf7a'], [148, 106, 15, '#4aa0e8'], [184, 180, 11, '#e8603a'], [214, 116, 25, '#e2b88c']].forEach((p) => dot(c, ...p)); line(c, '#f6e3a8', 5, 180, 126, 250, 106); for (let i = 0; i < 16; i++) dot(c, (i * 61) % 250, 50 + (i * 43) % 190, 1.8, '#fff'); });
    at(g, 1, 'body', 768, 304, 256, 250, '#f5fbff', (c) => { text(c, '人のからだ', 128, 24, 28, '#2a6a8a'); dot(c, 128, 74, 26, '#f3bf95', 30); poly(c, '#f3bf95', 84, 112, 172, 112, 160, 240, 96, 240); dot(c, 108, 144, 16, '#f28a9a', 26); dot(c, 148, 144, 16, '#f28a9a', 26); dot(c, 132, 150, 11, '#d8303a'); dot(c, 128, 200, 30, '#e8a05a', 24); line(c, '#c8703a', 5, 106, 194, 148, 196, 108, 206, 150, 210); });
    at(g, 1, 'clock', 0, 560, 160, 160, null, (c) => { dot(c, 80, 80, 80, '#3c5a6e'); dot(c, 80, 80, 68, '#fffef6'); for (let i = 0; i < 12; i++) line(c, '#22303a', i % 3 ? 4 : 9, 80 + Math.sin(i / 1.9099) * 60, 80 - Math.cos(i / 1.9099) * 60, 80 + Math.sin(i / 1.9099) * 52, 80 - Math.cos(i / 1.9099) * 52); line(c, '#22303a', 10, 80, 80, 48, 60); line(c, '#22303a', 7, 80, 80, 112, 38); line(c, '#e5342b', 3, 72, 92, 116, 26); });
    at(g, 1, 'exit', 160, 560, 256, 100, '#19a05a', (c) => { rect(c, '#fff', 14, 12, 70, 76); rect(c, '#19a05a', 26, 22, 46, 66); dot(c, 70, 30, 9, '#fff'); line(c, '#fff', 11, 64, 44, 54, 62, 70, 74, 66, 88); line(c, '#fff', 9, 54, 62, 40, 76, 28, 74); line(c, '#fff', 7, 63, 46, 82, 54); text(c, '非常口', 170, 52, 46, '#fff'); });
    at(g, 1, 'notes', 416, 560, 512, 120, null, (c, w) => { rect(c, '#f1e6ee', 0, 0, 512, 120); for (let i = 0; i < 5; i++) line(c, '#8d6478', 3, 0, 28 + i * 16, w, 28 + i * 16); [[50, 76], [120, 60], [190, 84], [262, 52], [334, 68], [404, 44], [470, 76]].forEach(([x, y], i) => { const k = ['#d8488a', '#4a78c8', '#e88a2c'][i % 3]; dot(c, x, y, 13, k, 10); line(c, k, 5, x + 11, y, x + 11, y - 42); if (i % 2) line(c, k, 6, x + 11, y - 42, x + 28, y - 30); }); });
    at(g, 1, 'craft', 0, 724, 512, 150, '#fff6e0', (c) => { for (let i = 0; i < 6; i++) { const x = 46 + i * 84, k = ['#ff9a7a', '#8ad0a0', '#8ab8f0', '#ffd45c', '#d0a0e8', '#ff9ac0'][i]; dot(c, x, 76, 38, k, 50); dot(c, x - 14, 62, 9, '#fff', 11); dot(c, x + 14, 62, 9, '#fff', 11); dot(c, x - 12, 64, 4, '#222'); dot(c, x + 12, 64, 4, '#222'); i % 2 ? dot(c, x, 98, 12, '#a8283a', 14) : line(c, '#a8283a', 6, x - 15, 92, x, 102, x + 15, 92); poly(c, k, x - 34, 44, x - 30, 8, x - 10, 32); poly(c, k, x + 34, 44, x + 30, 8, x + 10, 32); } });
    at(g, 1, 'map', 512, 690, 512, 220, '#a8d8f0', (c) => { const L = '#8ac07a'; poly(c, L, 40, 50, 130, 30, 170, 70, 130, 100, 110, 130, 60, 100); poly(c, L, 130, 130, 180, 150, 160, 205, 140, 200); poly(c, '#f0cf7a', 230, 100, 290, 96, 310, 130, 280, 190, 256, 150); poly(c, L, 236, 40, 440, 26, 476, 70, 420, 120, 370, 130, 320, 84, 240, 84); poly(c, '#f0a86a', 408, 150, 466, 154, 460, 190, 414, 186); poly(c, '#e8503a', 462, 66, 472, 74, 458, 98, 450, 92); });
  });
  return [words, pictures];
}

// ---------- 1周の景色を 60 m ごとの塊で流す（world.js の街と同じやり方。模様や頂点の色を使う物のため） ----------
const flow = (s, dist) => { let q = (((s - dist) % 480) + 480) % 480; if (q > 390) q -= 480; return q; };
function stream(root, items, material, order = 0) { // items = [{ s, geo }] geo は s を原点に置いた形
  const by = new Map();
  for (const { s, geo } of items) { const n = Math.floor(s / 60) * 60; if (!by.has(n)) by.set(n, []); by.get(n).push(geo.clone().translate(0, 0, n - s)); }
  const list = [...by].map(([start, parts]) => { const mesh = new THREE.Mesh(mergeGeometries(parts), material); mesh.renderOrder = order; root.add(mesh); return { mesh, start }; });
  return (dist) => { for (const { mesh, start } of list) { const q = flow(start, dist); mesh.position.z = -q; mesh.visible = q < 215; } };
}

let pics = []; // 貼る絵の一覧。build が書き、live が形にする

export const school = {
  id: 'school', name: '学校の廊下', dark: false,
  sky: [[0, HAZE], [0.022, HAZE], [0.05, '#d3ecf5'], [0.12, '#86ccf2'], [0.4, '#4fa9e6'], [1, '#3a8fd6']],
  fog: [HAZE, 62, 172],
  road: { ground: '#ecd6a4', asphalt: null, line: '#f7f0df', center: '#5fa37c' },
  light: { hemi: ['#fff9f0', '#f6e8d2', 2.4], sun: ['#fff0d2', 1.35, [21, 22, -9]] },
  moods: [{ // 下校時間の夕焼け（school-run.js の HOME）
    sky: [[0, DUSK], [0.022, DUSK], [0.05, '#ffb45e'], [0.12, '#ff8a55'], [0.4, '#d9637f'], [1, '#6a4a9c']], fog: [DUSK],
    light: { hemi: ['#ffc890', '#f09a72', 1.75], sun: ['#ff8a3c', 2.3] }, far: () => DUSK,
  }, { // 夜の学校（school-run.js の NIGHT）。月明かりと懐中電灯だけ
    sky: [[0, DARK], [0.022, DARK], [0.05, '#16245c'], [0.12, '#1a2f78'], [0.4, '#0f1b52'], [1, '#070c2c']], fog: [DARK], lamp: '#27346b',
    light: { hemi: ['#7488dc', '#31346e', 0.58], sun: ['#9db8ff', 0.95] }, far: () => DARK,
  }],

  build({ put, shape, rnd, LOOP }) {
    pics = [];
    const P = (rot) => { const g = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0); return rot(g); };
    shape('L', P((g) => g.rotateY(Math.PI / 2))); shape('R', P((g) => g.rotateY(-Math.PI / 2))); shape('F', P((g) => g)); // 左の壁・右の壁・こちら向き
    shape('up', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)); shape('down', new THREE.PlaneGeometry(1, 1).rotateX(Math.PI / 2));
    const facet = (g) => { const f = g.index ? g.toNonIndexed() : g; f.computeVertexNormals(); return f; };
    shape('blob', facet(new THREE.IcosahedronGeometry(0.5, 1).translate(0, 0.5, 0))); shape('gem', facet(new THREE.IcosahedronGeometry(0.5, 0).translate(0, 0.5, 0)));
    shape('post', facet(new THREE.CylinderGeometry(0.5, 0.5, 1, 6).translate(0, 0.5, 0))); shape('pot', facet(new THREE.CylinderGeometry(0.5, 0.36, 1, 7).translate(0, 0.5, 0))); shape('bag', facet(new THREE.CylinderGeometry(0.2, 0.5, 1, 6).translate(0, 0.5, 0)));

    const box = (color, x, y, s, w, h, d, more) => put('box', { x, y, s, w, h, d, color, ...more });
    const face = (side, color, s0, s1, y0, y1, x = WALL, more) => put(side < 0 ? 'L' : 'R', { x: side * x, y: y0, s: (s0 + s1) / 2, w: 1, h: y1 - y0, d: s1 - s0, color, ...more });
    const front = (color, x0, x1, y0, y1, s, more) => put('F', { x: (x0 + x1) / 2, y: y0, s, w: x1 - x0, h: y1 - y0, d: 1, color, ...more });
    const floor = (color, x0, x1, s0, s1, y = 0, more) => put('up', { x: (x0 + x1) / 2, y, s: (s0 + s1) / 2, w: x1 - x0, h: 1, d: s1 - s0, color, look: 'floor', ...more });
    const pic = (name, side, s, y, w, h, off = 0.04, x = WALL) => pics.push({ name, side, s, y, w, h, x: side * (x - off) }); // side 0 = こちら向き（x は中心そのもの）
    const sign = (name, x, s, y, w, h) => pics.push({ name, side: 0, s, y, w, h, x });
    /** 壁：幅木・腰板・見切り・上 */
    const wall = (side, s0, s1, x = WALL, y1 = TOP, from = 0) => {
      const z = zone((s0 + s1) / 2), rows = [[0, 0.32, '#8a6a4c'], [0.32, 2, z.low], [2, 2.14, z.rail], [2.14, y1, z.wall]];
      for (const [a, b, c] of rows) if (b > from && a < y1) face(side, c, s0, s1, Math.max(a, from), Math.min(b, y1), x);
    };
    const mix = (c, k) => `#${new THREE.Color(c).offsetHSL(0, 0, k).getHexString()}`;

    // 床：市松に近い木の板。天井：白い板。梁・蛍光灯
    for (let s = 0; s < LOOP; s += 6) {
      const n = 12, hall = inHall(s + 3), dim = s >= 372 && s < 432, wood = dim ? '#b09778' : s >= 102 && s < 162 ? '#c6b699' : '#cdb592', white = dim ? '#d3c5b0' : '#f3ead8';
      for (let i = 0; i < n; i++) for (const k of [0, 3]) floor(mix(wood, ((i * 7 + (s + k) / 3 * 5) % 11) * 0.0052 - 0.03), -WALL + (i * WALL * 2) / n, -WALL + ((i + 1) * WALL * 2) / n, s + k, s + k + 3);
      if (hall) for (let i = 0; i < 3; i++) floor(mix('#c9bfae', ((i + s / 6) % 2) * 0.025), WALL + i * 1.94, WALL + (i + 1) * 1.94, s, s + 6);
      for (let i = 0; i < 3; i++) put('down', { x: (i - 1) * 4.4, y: TOP, s: s + 3, w: 4.4, h: 1, d: 6, color: mix(white, -((i + s / 6) % 2) * 0.014), look: 'glow' });
      if (hall) put('down', { x: 9.5, y: TOP, s: s + 3, w: 5.8, h: 1, d: 6, color: '#f1e8d6', look: 'glow' });
    }
    for (let s = 0; s < LOOP; s += 24) { box(s > 370 && s < 434 ? '#b5a288' : '#e8dcc4', 0, 9.12, s, WALL * 2, 0.28, 0.5); for (const x of [-1, 1]) box('#dccfb4', x * 6.45, 7.4, s, 0.3, 2, 0.5); }
    for (let s = 4; s < LOOP; s += 8) for (const x of [-2.7, 2.7]) { box('#e4e2da', x, 9.24, s, 0.8, 0.16, 3.9); const dim = s > 372 && s < 430 && (s / 4) % 4 === (x > 0 ? 1 : 3); box(dim ? '#d8c08a' : '#ffffff', x, 9.16, s, 0.42, 0.09, 3.7, { look: dim ? 'blink' : 'glow' }); }

    for (const s of [102, 162, 372, 432]) floor('#a08a66', -WALL, WALL, s - 0.14, s + 0.14, 0.012); // 床の色の境の金具

    // ドアの前後の壁（平ら）と、教室の札（廊下に突き出す。高さ 7.45 より上）
    for (const side of [-1, 1]) for (const s of doorSpots(side)) {
      wall(side, s - 4.6, s + 4.6);
      const n = (s - 12) / 24, i = side < 0 ? n : (n + 3) % 20 === 15 ? 9 : (n >= 15 && n < 18 ? n : (n * 7 + 3) % 15);
      sign(`plate${i}`, side * 6.14, s - 2.5, 7.5, 0.82, 1.62); box('#5a5048', side * 6.14, 9.1, s - 2.56, 0.1, 0.3, 0.1); box('#d8cdb8', side * 6.14, 7.46, s - 2.4, 0.9, 1.7, 0.1);
    }

    // ---------- 右の窓と、窓の下 ----------
    const SASH = '#f7f7f2', bays = Array.from({ length: 20 }, (_, i) => i * 24);
    const COLOR = ['#e8604c', '#f3b53c', '#58a9dc', '#6bb56a', '#b784d0', '#f08fae'];
    for (const c of bays) {
      if (c >= 192 && c <= 240) continue;
      const z = zone(c), { y0, y1, half, pane } = WIN, dim = c > 372 && c < 432;
      face(1, '#8a6a4c', c - HALF, c + HALF, 0, 0.32); face(1, z.low, c - HALF, c + HALF, 0.32, y0); face(1, z.wall, c - HALF, c + HALF, y1, TOP);
      for (const k of [-1, 1]) face(1, z.wall, c + k * HALF - (k > 0 ? 0.2 : 0), c + k * HALF + (k < 0 ? 0.2 : 0), y0, y1);
      box('#fffaf0', 6.6, y0 - 0.02, c, 0.6, 0.12, half * 2); box(SASH, 6.66, y1 - 0.1, c, 0.2, 0.18, half * 2); box(SASH, 6.68, WIN.bar - 0.06, c, 0.12, 0.12, half * 2);
      for (let k = 0; k <= 4; k++) box(SASH, 6.68, y0, c - half + k * pane, 0.2, y1 - y0, k % 4 ? 0.16 : 0.24);
      // ガラスの斜めの照り
      for (let k = 0; k < 4; k++) for (const [d, w] of [[-0.5, 0.5], [0.35, 0.18]]) put('R', { x: 6.74, y: y0 + 0.4, s: c - half + pane * (k + 0.5) + d, w: 1, h: 4.4, d: w, color: '#15191b', look: 'add', rot: [0.32, 0, 0] });
      // カーテン：両はしに束ねる。職員室は半分しまって暗い赤
      const cloth = dim ? '#8c2f2f' : z.to === 312 ? '#c88aa0' : c < 96 ? '#ffe3a0' : c < 168 ? '#bfe0dc' : '#fff1d0';
      for (const k of [-1, 1]) for (let j = 0; j < (dim ? 9 : 3); j++) box(mix(cloth, (j % 2) * 0.045 - 0.02), 6.5 - (j % 2) * 0.05, y0 + 0.16, c + k * (half - 0.16 - j * 0.3), 0.1, y1 - y0, 0.32);
      // 窓の下
      if (c < 96) { box('#fff6e2', 6.52, 1.62, c, 0.14, 0.16, 13); for (let k = 0; k < 11; k++) { const s = c - 6 + k * 1.2, h = 0.8 + rnd() * 0.25, q = COLOR[(k * 5 + c) % 6]; put('bag', { x: 6.46, y: 1.55 - h, s, w: 0.28, h, d: 0.85, color: q }); box('#fff', 6.45, 1.55, s, 0.06, 0.12, 0.3); } }
      else if (c < 180) { for (let k = 0; k < 6; k++) { box('#e9f0ea', 6.46, 0.34, c - 5.75 + k * 2.3, 0.3, 1.6, 2.2); box('#6f9a96', 6.335, 1.1, c - 5 + k * 2.3, 0.06, 0.12, 0.4); } }
      else if (c < 312) { for (let k = 0; k < 4; k++) pic('notes', 1, c - 5.4 + k * 3.6, 0.62, 3.6, 1.05); }
      else if (c < 370) { for (let k = 0; k < 8; k++) { box(k % 3 ? '#9fcbe8' : '#ffd45c', 6.46, 0.34, c - 5.6 + k * 1.6, 0.3, 0.72, 1.4); if (k % 2) box('#eef4fb', 6.46, 1.06, c - 5.6 + k * 1.6, 0.28, 0.6, 1.2); } }
      else if (dim) { for (let k = 0; k < 7; k++) { box('#8c8f92', 6.46, 0, c - 6 + k * 2, 0.3, 1.96, 1.92); for (const y of [0.5, 1.1, 1.65]) box('#5d6063', 6.33, y, c - 6 + k * 2, 0.05, 0.08, 0.7); } }
      else for (let k = 0; k < 3; k++) pic(['goal', 'wash', 'table'][k], 1, c - 4 + k * 4, 0.45, 2.2, 1.45);
      // 窓辺：植木ばち・フラスコ
      for (let k = 0; k < 4 && !dim; k++) { const s = c - 5.4 + k * 3.6 + rnd() * 0.5 - 0.2, q = COLOR[(k + c / 24) % 6]; if (c >= 96 && c < 168) { put('post', { x: 6.46, y: 2.2, s, w: 0.26, h: 0.62, d: 0.34, color: q }); put('gem', { x: 6.46, y: 2.18, s: s + 0.6, w: 0.28, h: 0.5, d: 0.5, color: COLOR[(k + 3) % 6] }); } else { put('pot', { x: 6.48, y: 2.2, s, w: 0.3, h: 0.42, d: 0.5, color: '#d9774a' }); put('gem', { x: 6.5, y: 2.55, s, w: 0.36, h: 0.6, d: 0.7, color: '#5aa05a' }); put('gem', { x: 6.44, y: 2.95, s: s + 0.1, w: 0.26, h: 0.34, d: 0.36, color: q }); } }
    }

    // ---------- 左の区画。中身は廊下に出っぱらない（|x| ≧ 6.3） ----------
    /** 壁に四角い穴をあけ、奥行きのある小部屋にする */
    const niche = (c, h, y0, y1, depth, back, sideC, floorC) => {
      if (h < HALF) { wall(-1, c - HALF, c - h); wall(-1, c + h, c + HALF); }
      if (y0 > 0) wall(-1, c - h, c + h, WALL, y0); wall(-1, c - h, c + h, WALL, TOP, y1);
      const x = -WALL - depth; face(-1, back, c - h, c + h, y0, y1, WALL + depth); front(sideC, x, -WALL, y0, y1, c + h);
      put('up', { x: -WALL - depth / 2, y: y0 + 0.002, s: c, w: depth, h: 1, d: h * 2, color: floorC }); put('down', { x: -WALL - depth / 2, y: y1, s: c, w: depth, h: 1, d: h * 2, color: '#fff4dc' });
    };
    const board = (c, w, y0, y1, color = '#c99a5e') => { box('#94683c', -6.56, y0, c, 0.1, y1 - y0, w); face(-1, color, c - w / 2 + 0.16, c + w / 2 - 0.16, y0 + 0.16, y1 - 0.16, 6.5); };
    const high = (c, color = '#e9f6f4') => { for (let k = 0; k < 4; k++) { const s = c - 5.4 + k * 3.6; box('#f7f3e6', -6.56, 6, s, 0.1, 1.3, 3.4); face(-1, color, s - 1.55, s + 1.55, 6.12, 7.18, 6.5, { look: 'glow' }); } }; // 高い窓
    const fire = (s, x = -6.44) => { put('post', { x, y: 0.12, s, w: 0.27, h: 0.95, d: 0.4, color: '#e0322a' }); box('#2b2b30', x, 1.05, s, 0.16, 0.24, 0.24); box('#fff', x + 0.13, 0.45, s, 0.02, 0.3, 0.24); };
    const rags = (c, w) => { box('#b9c4c8', -6.44, 1.55, c, 0.08, 0.08, w); for (let k = 0; k * 0.95 < w - 0.6; k++) { const s = c - w / 2 + 0.5 + k * 0.95; box(['#e8e4da', '#cfd8dc', '#f2d9c8', '#d8e4cc'][k % 4], -6.4, 0.75 + (k % 3) * 0.08, s, 0.07, 0.85 - (k % 3) * 0.08, 0.72); box('#58a9dc', -6.38, 1.5, s, 0.1, 0.18, 0.12); } };
    const tape = (c, y, w, n) => { for (let k = 0; k < n; k++) box(COLOR[k % 6], -6.52, y - Math.sin((k / (n - 1)) * Math.PI * 3) ** 2 * 0.35, c - w / 2 + (k * w) / (n - 1), 0.08, 0.36, 0.36, { rot: [0.78, 0, 0] }); };
    const sheet = (names, c, y, w, h, step) => names.forEach((n, k) => { const s = c + (k - (names.length - 1) / 2) * step; pic(n, -1, s, y, w, h, 0.16); box(COLOR[(k * 2 + 1) % 6], -6.42, y + h - 0.06, s, 0.06, 0.12, 0.12); });
    const kids = (c, y, from, n = 5) => sheet(Array.from({ length: n }, (_, k) => `kid${(from + k * 3) % 8}`), c, y, 2.3, 1.72, 2.6);
    const plain = (c) => wall(-1, c - HALF, c + HALF);

    // 0〜96 低学年と図工：絵
    for (const c of [0, 24, 48]) { plain(c); high(c); board(c, 14, 2.4, 5.7, c === 24 ? '#8fc0a0' : '#e0b676'); }
    kids(0, 3.15, 0); tape(0, 5.6, 13.4, 23); rags(0, 12); kids(24, 3.75, 5, 5); sheet(['goal', 'table', 'gym', 'menu'], 24, 2.55, 1.9, 1.1, 3); tape(24, 5.75, 13.4, 23); for (let k = 0; k < 10; k++) put('bag', { x: -6.46, y: 0.6, s: 18.6 + k * 1.2, w: 0.28, h: 0.95, d: 0.85, color: COLOR[(k * 5 + 2) % 6] });
    sheet(['craft', 'craft'], 48, 2.75, 6.3, 2.4, 6.6); rags(48, 12); fire(54.9); fire(6.9);
    // 72 図工：たなに並んだ工作
    niche(72, 6.6, 0.3, 5.4, 1.4, '#f6d99c', '#e9c27c', '#c08a50');
    for (const y of [1.9, 3.6]) box('#a8743f', -7.2, y, 72, 1.3, 0.14, 13.2);
    for (let k = 0; k < 24; k++) { const y = [0.3, 2.04, 3.74][k % 3], s = 66.4 + Math.floor(k / 3) * 1.6 + (k % 3) * 0.2, q = COLOR[(k * 7) % 6], h = 0.8 + rnd() * 0.5; if (k % 4 === 0) { put('blob', { x: -7, y, s, w: 0.9, h, d: 1.1, color: q }); for (const m of [-1, 1]) { put('gem', { x: -6.55, y: y + h * 0.5, s: s + m * 0.22, w: 0.1, h: 0.26, d: 0.26, color: '#fff' }); put('gem', { x: -6.48, y: y + h * 0.56, s: s + m * 0.2, w: 0.06, h: 0.13, d: 0.13, color: '#222' }); put('cone', { x: -7, y: y + h * 0.8, s: s + m * 0.32, w: 0.3, h: 0.45, d: 0.3, color: q }); } } else if (k % 4 === 1) { box(q, -7, y, s, 0.8, h * 0.7, 0.9); put('cone', { x: -7, y: y + h * 0.7, s, w: 1.2, h: 0.5, d: 1.2, color: '#e8604c' }); } else if (k % 4 === 2) { put('pot', { x: -7, y, s, w: 0.9, h, d: 0.9, color: q }); put('gem', { x: -7, y: y + h * 0.8, s, w: 0.7, h: 0.6, d: 0.7, color: '#fff' }); } else { box('#e8d8b0', -7, y, s, 0.7, 1.3, 0.9); put('gem', { x: -6.62, y: y + 0.55, s, w: 0.1, h: 0.5, d: 0.5, color: q }); } }
    pic('wide3', -1, 72, 5.75, 6.4, 1.25);

    // 96〜168 理科：図・骨の影・標本だな
    plain(96); high(96, '#d2f0ec'); board(96, 14, 2.4, 5.7, '#6f9f98'); sheet(['planets', 'body', 'map'], 96, 2.75, 3, 2.6, 4.4); rags(96, 11); fire(102.8);
    plain(120); box('#5a7a78', -6.55, 0.5, 120, 0.12, 6.4, 12.4); for (let k = 0; k < 4; k++) face(-1, k % 2 ? '#b8f0dc' : '#a4e8d2', 114 + k * 3, 117 + k * 3, 0.7, 6.7, 6.48, { look: 'glow' }); for (let k = 1; k < 4; k++) box('#5a7a78', -6.45, 0.6, 114 + k * 3, 0.1, 6.2, 0.14);
    for (const [s, w, h] of [[115, 0.9, 1.2], [116.3, 0.6, 1.8], [124.4, 1.2, 1], [125.6, 0.5, 1.6]]) { put('post', { x: -6.44, y: 0.7, s, w: 0.03, h: h * 0.5, d: w, color: '#2f6a62' }); put('post', { x: -6.44, y: 0.7 + h * 0.4, s, w: 0.03, h, d: w * 0.35, color: '#2f6a62' }); }
    niche(144, 6.4, 1.6, 6.2, 1.3, '#4c7f80', '#7fb0ae', '#d8e6e0');
    box('#dbe8e4', -7.2, 3.8, 144, 1.2, 0.12, 12.8);
    for (let k = 0; k < 14; k++) { const s = 138.4 + Math.floor(k / 2) * 1.85, y = k % 2 ? 3.92 : 1.62, q = ['#8af0c0', '#ffd45c', '#ff9ab8', '#8ac8ff'][k % 4]; put('post', { x: -7, y, s, w: 0.9, h: 1.35, d: 0.95, color: q, look: k % 3 ? 'lit' : 'glow' }); box('#3d5a5a', -7, y + 1.35, s, 0.95, 0.2, 1); put('blob', { x: -6.56, y: y + 0.3, s, w: 0.12, h: 0.6, d: 0.5, color: '#3f7a5c' }); }
    pic('planets', 1, 149, 7.15, 2, 2);

    // 168〜246 昇降口：左は時計・トロフィー・かさ立て、右はげた箱
    plain(168); high(168); board(168, 14, 2.4, 5.7); sheet(['wash', 'eye', 'body', 'goal'], 168, 2.8, 2.8, 2.4, 3.4); fire(174.8);
    niche(192, 6.6, 0.5, 5.6, 1.4, '#7a2f38', '#93424a', '#a8743f'); for (const y of [2.2, 3.9]) box('#caa06a', -7.2, y, 192, 1.3, 0.12, 13.2);
    for (let k = 0; k < 18; k++) { const y = [0.52, 2.32, 4.02][k % 3], s = 186.6 + Math.floor(k / 3) * 2.15, q = k % 4 === 3 ? '#cfd6dc' : '#ffcf4a'; box('#3f2a24', -7, y, s, 0.7, 0.28, 0.8); put('post', { x: -7, y: y + 0.28, s, w: 0.2, h: 0.3, d: 0.2, color: q }); put('pot', { x: -7, y: y + 0.5, s, w: 0.8, h: 0.8, d: 0.8, color: q }); for (const m of [-1, 1]) box(q, -7, y + 0.8, s + m * 0.5, 0.1, 0.4, 0.14); }
    pic('clock', -1, 192, 5.85, 1.5, 1.5);
    plain(216); high(216); board(216, 14, 2.4, 5.7, '#8fc0a0'); sheet(['norun', 'kid2', 'table', 'norun'], 216, 2.7, 2.3, 2.6, 3.4);
    for (const s of [212, 220]) { box('#7f8c94', -6.45, 0.15, s, 0.28, 0.12, 5.4); box('#7f8c94', -6.45, 0.95, s, 0.28, 0.1, 5.4); for (let k = 0; k < 8; k++) { const u = s - 2.3 + k * 0.66; put('bag', { x: -6.45, y: 1.3, s: u, w: 0.3, h: 1.05, d: 0.42, color: COLOR[(k * 5 + s) % 6], rot: [Math.PI, 0, 0] }); box('#6b4a34', -6.42, 1.28, u, 0.07, 0.35, 0.07); box('#6b4a34', -6.42, 1.6, u + 0.07, 0.07, 0.07, 0.2); } }
    plain(240); high(240); board(240, 14, 2.4, 5.7); pic('wide1', -1, 240, 4, 8, 1.4, 0.16); sheet(['kid0', 'kid4', 'kid6', 'kid7'], 240, 2.6, 1.8, 1.3, 2.6); rags(240, 11); fire(246.8);

    { // げた箱の広間
      const X = YARD.x, z = zone(200), [a, b] = HALL;
      wall(1, 184.6, a); front('#d9cfbc', WALL, X + 0.3, 0, TOP, a); // 184.6〜186 の壁と、外から見える外壁
      face(1, z.low, a, b, 0, YARD.y0, X); face(1, z.wall, a, b, YARD.y1, TOP, X); for (const s of [a, b - 2]) face(1, z.wall, s, s + 2, YARD.y0, YARD.y1, X);
      for (let s = a + 2; s <= b - 2; s += 5) box(SASH, X + 0.05, YARD.y0, s, 0.2, YARD.y1 - YARD.y0, 0.2); box(SASH, X + 0.05, YARD.y1 - 0.1, 213, 0.24, 0.2, 50); box('#fffaf0', X, YARD.y0 - 0.1, 213, 0.5, 0.14, 50);
      const from = 189, n = 38, w = 1.2; // げた箱：4段
      box('#c08e54', 11.95, 0, from + (n * w) / 2, 0.9, 3.9, n * w); box('#8f6438', 11.95, 3.9, from + (n * w) / 2, 1.1, 0.14, n * w + 0.2);
      for (let k = 0; k < n; k++) for (let j = 0; j < 4; j++) { const s = from + (k + 0.5) * w, y = 0.18 + j * 0.92; face(1, '#5f4026', s - 0.5, s + 0.5, y, y + 0.76, 11.49); if ((k * 5 + j * 3) % 7) { const q = (k * 3 + j) % 5 ? '#ffffff' : COLOR[(k + j) % 6]; for (const m of [-1, 1]) { box(q, 11.4, y, s + m * 0.2, 0.3, 0.26, 0.28); box(['#e8604c', '#4a90d8', '#5aa05a'][Math.floor(k / 7) % 3], 11.24, y, s + m * 0.2, 0.06, 0.13, 0.28); } } }
      // 突き当たり：開口は x 6.5〜10.7・高さ 4.6
      front(z.wall, WALL, X, YARD.h, TOP, b); front(z.wall, YARD.x1, X, 0, YARD.h, b); front('#8a6a4c', YARD.x1, X, 0, 0.32, b - 0.01);
      sign('wide0', 8.8, b - 0.12, 5.6, 4, 0.96); box('#25597f', 8.8, 5.52, b, 4.2, 1.12, 0.12); sign('exit', 8.8, b - 0.1, 7.1, 2.4, 0.95); sign('clock', 11.65, b - 0.08, 5.4, 1.2, 1.2); sign('goal', 11.55, b - 0.08, 2.4, 1.4, 1.1);
      wall(1, b, 247.4);
      // 開口の外：明るい校庭の光
      floor('#fff0c4', 6.62, 13, b, b + 7, 0.01, { look: 'glow' }); front('#f3dca8', 6.7, 14, 0, 1.3, b + 7, { look: 'glow' }); front('#fffbea', 6.7, 14, 1.3, 2.4, b + 7, { look: 'glow' }); front('#e2f5fc', 6.7, 14, 2.4, 6, b + 7, { look: 'glow' });
      for (const [x, y, r, q] of [[7.5, 2.9, 1.4, '#ffc4d8'], [8.4, 3.5, 1.7, '#ffd4e2'], [11, 3.1, 1.6, '#ffc4d8'], [10, 3.8, 1.4, '#ffdbe7']]) put('blob', { x, y, s: b + 6.6, w: r, h: r * 0.8, d: 0.4, color: q, look: 'glow' }); for (const x of [7.95, 10.6]) box('#b98a78', x, 0.8, b + 6.7, 0.24, 2.6, 0.2, { look: 'glow' });
    }

    // 246〜312 音楽：肖像画（目は live で光る）と五線
    for (const c of [264, 288]) { plain(c); face(-1, '#6b4458', c - 7.2, c + 7.2, 2.5, 6.9, 6.57); box('#d9ab52', -6.52, 6.9, c, 0.12, 0.14, 14.4); box('#d9ab52', -6.52, 2.4, c, 0.12, 0.14, 14.4); for (let k = 0; k < 4; k++) pic('notes', -1, c - 5.4 + k * 3.6, 0.62, 3.6, 1.05); }
    PORTRAITS.forEach(({ s, n }) => pic(`face${n}`, -1, s, 3, 2.7, 3.51, 0.12)); fire(294.9);
    // 312 図書・手洗い場、336 給食室
    niche(312, 6.4, 0.9, 5.6, 1.5, '#d7eef2', '#bcdde4', '#eef6f6');
    box('#8fd0dc', -7.3, 0.92, 312, 1.5, 0.34, 12.8); box('#e6f4f6', -6.52, 0.9, 312, 0.24, 0.75, 12.8); for (let k = 0; k < 9; k++) { const s = 306.6 + k * 1.35; box('#5c7078', -7.9, 2.5, s, 0.5, 0.14, 0.14); box('#5c7078', -7.6, 2.2, s, 0.14, 0.34, 0.14); put('gem', { x: -7.8, y: 2.6, s, w: 0.3, h: 0.28, d: 0.4, color: k % 3 ? '#58a9dc' : '#e8604c' }); if (k % 3 === 1) { put('blob', { x: -7.5, y: 1.55, s: s + 0.62, w: 0.4, h: 0.55, d: 0.4, color: '#ffe06a' }); box('#f08a3c', -7.5, 2.1, s + 0.62, 0.08, 0.5, 0.08); } }
    for (let k = 0; k < 3; k++) face(-1, '#f4fdff', 307 + k * 3.6, 309.8 + k * 3.6, 3.1, 5.2, 8.05, { look: 'glow' }); pic('wash', -1, 312, 5.8, 2.4, 1.6);
    niche(336, 6.6, 1.8, 5.8, 3.4, '#ffdf96', '#ffd27a', '#dfe6e6'); box('#c8d2d6', -6.75, 1.7, 336, 0.9, 0.2, 13.2);
    for (let k = 0; k < 4; k++) { const s = 331 + k * 3.2; put('cylinder', { x: -8, y: 1.9, s, w: 2.1, h: 1.7, d: 2.1, color: k % 2 ? '#b8c4ca' : '#cdd8dc' }); put('cylinder', { x: -8, y: 3.55, s, w: 1.9, h: 0.1, d: 1.9, color: ['#a85a24', '#f7f2e2', '#e8a03c', '#8cc46a'][k] }); box('#5c7078', -7.6, 3.2, s, 0.1, 1.9, 0.12, { rot: [0.3, 0, 0.25] }); }
    for (let k = 0; k < 12; k++) { box('#ffffff', -6.75, 1.9, 330 + k * 1.1, 0.4, 0.62, 0.4); box('#4a90d8', -6.54, 2.05, 330 + k * 1.1, 0.02, 0.25, 0.4); put('cone', { x: -6.75, y: 2.52, s: 330 + k * 1.1, w: 0.4, h: 0.22, d: 0.4, color: '#e4eefa' }); }
    for (let k = 0; k < 7; k++) box(k % 2 ? '#ffffff' : '#f0663c', -6.5, 5.3, 336 - 5.7 + k * 1.9, 0.12, 0.75, 1.86); pic('wide2', -1, 336, 6.2, 7.6, 1.5); pic('menu', -1, 336, 0.35, 2, 1.3); fire(342.9);
    plain(360); high(360, '#fff2c4'); board(360, 14, 2.4, 5.7, '#e0b676'); sheet(['menu', 'gym', 'kid5', 'menu'], 360, 2.75, 2.9, 2.4, 3.4);
    for (let k = 0; k < 9; k++) { const s = 354.6 + k * 1.35; box('#ffffff', -6.42, 0.6, s, 0.16, 1.05, 0.9); put('gem', { x: -6.42, y: 1.5, s, w: 0.22, h: 0.4, d: 0.8, color: '#ffffff' }); } // 給食当番の白衣

    // 366〜432 職員室：すりガラスに先生の影、赤い札
    for (const c of [384, 408]) { plain(c); box('#3d2a22', -6.55, 2.2, c, 0.14, 4.6, 14.2); for (const k of [-1, 1]) pic('staff', -1, c + k * 3.45, 2.4, 6.6, 4.2, 0.16); for (let k = 0; k < 3; k++) pic(['quiet', 'stop', 'quiet'][k], -1, c - 4.6 + k * 4.6, 0.42, 2.1, 1.44); for (const k of [-1, 0, 1]) { put('post', { x: -6.45, y: 7.7, s: c + k * 6.4, w: 0.28, h: 0.5, d: 0.5, color: '#ff3b2c', look: 'blink' }); box('#3d2a22', -6.45, 7.55, c + k * 6.4, 0.3, 0.16, 0.7); } }
    plain(432); board(432, 14, 2.4, 5.9, '#a8683c'); sheet(['norun', 'quiet', 'stop', 'norun'], 432, 2.7, 2.6, 2.9, 3.4); pic('wide1', -1, 432, 6.2, 9, 1.6); fire(438.8);

    { // 456 階段：左へのぼる
      const c = 456, h = 5.4, n = 12, rise = 0.42, run = 0.5; niche(c, h, 0, 7.6, 10, '#fff1cf', '#fbe9c4', '#d2b184');
      face(-1, '#d8f0fa', c - 3.4, c + 3.4, 4.9, 7.2, WALL + 9.95, { look: 'glow' });
      for (let k = 0; k < n; k++) { const x = -7.4 - k * run; box(k % 2 ? '#caa26c' : '#d8b47e', x - run / 2, k * rise * 0.98, c + 2.6, run, rise, 5.2); box('#4f9a6b', x - 0.04, k * rise * 0.98 + rise, c + 2.6, 0.12, 0.03, 5.2); box('#f7f3e6', x - run / 2, (k + 1) * rise, c - 0.05, 0.1, 1.5, 0.1); }
      box('#d8b47e', -15, 0, c, 3.2, n * rise, 10.6); box('#8a5a34', -10.4, (n * rise) / 2 + 1.55, c - 0.05, 7.9, 0.2, 0.22, { rot: [0, 0, -Math.atan(rise / run)] });
      sign('norun', -9.6, c + h - 0.05, 3.9, 2.4, 3.28); // 階段の奥の壁
    }

    // ---------- 窓の外：校庭と桜 ----------
    const tree = (x, s, k) => { put('post', { x, y: -0.05, s, w: 0.7 * k, h: 4.4 * k, d: 0.7 * k, color: '#8a5f52' }); for (const [dx, y, ds, r, q] of [[0, 3.4, 0, 5, '#ffb7cd'], [-1.5, 4.6, 1.6, 3.6, '#ffcfdd'], [1.6, 4.2, -1.8, 3.8, '#ffc2d4']]) put('blob', { x: x + dx * k, y: y * k, s: s + ds * k, w: r * k, h: r * 0.78 * k, d: r * k, color: q }); };
    for (let s = 5; s < LOOP; s += 15) { const hall = s > 174 && s < 262; tree((hall ? 19 : 13.6) + rnd() * 3, s + rnd() * 4, 0.95 + rnd() * 0.3); }
    for (let s = 0; s < LOOP; s += 30) { put('blob', { x: 44, y: -2, s, w: 15, h: 11, d: 26, color: s % 60 ? '#8fc487' : '#a4d190' }); box('#f4e6c8', 40, 0, s, 0.4, 2.2, 28); }
    for (const x of [22, 25, 28]) for (let s = 0; s < LOOP; s += 60) put('up', { x, y: 0, s: s + 30, w: 0.18, h: 1, d: 60, color: '#fffaf0' }); // 走路の線
    const bars = (s, q) => { for (let k = 0; k < 4; k++) { for (const x of [10.5, 12.5]) box(q, x, 0, s + k * 1.6, 0.14, 4.2, 0.14); for (const y of [1.4, 2.8, 4.1]) box(q, 11.5, y, s + k * 1.6, 2, 0.12, 0.12); } for (const y of [1.4, 2.8, 4.1]) for (const x of [10.5, 12.5]) box(q, x, y, s + 2.4, 0.12, 0.12, 4.8); };
    bars(66, '#4a90d8'); bars(330, '#e8604c'); bars(438, '#f3b53c');
    for (const s of [38, 296]) { box('#fff', 18, 0, s, 0.2, 3.6, 0.2); box('#fff', 24, 0, s, 0.2, 3.6, 0.2); box('#fff', 21, 3.5, s, 6.2, 0.2, 0.2); }
    for (const s of [130, 344]) { box('#f7eeda', 34, 0, s, 12, 12, 44); for (let k = 0; k < 6; k++) for (const y of [1.6, 5.2, 8.6]) front('#9fd4ee', 28.6 + k * 1.9, 30 + k * 1.9, y, y + 2, s - 22.1); for (let k = 0; k < 8; k++) for (const y of [1.6, 5.2, 8.6]) put('L', { x: 27.95, y, s: s - 18 + k * 5, w: -1, h: 2, d: 3.6, color: '#9fd4ee' }); } // 向かいの校舎
  },

  far({ far }) { far(new THREE.PlaneGeometry(40, 34), { color: HAZE, z: -300 }); }, // 廊下の奥の光。壁と天井の切れ目を、霧と同じ色で包む

  live({ root, calm }) {
    const updates = [], [words, pictures] = sheets();
    // 絵と文字
    const cut = ({ name, side, s, y, w, h, x }) => {
      const { sheet, x: u, y: v, w: a, h: b } = cell[name], g = new THREE.PlaneGeometry(w, h).translate(0, h / 2, 0), uv = g.attributes.uv, e = 1.5;
      for (let i = 0; i < 4; i++) uv.setXY(i, (u + (uv.getX(i) ? a - e : e)) / 1024, 1 - (v + (uv.getY(i) ? e : b - e)) / 1024);
      if (side) g.rotateY((-side * Math.PI) / 2);
      return { sheet, s: ((s % 480) + 480) % 480, geo: g.translate(x, y, 0) };
    };
    const all = pics.map(cut);
    const prints = [words, pictures].map((map) => new THREE.MeshLambertMaterial({ map, emissive: '#fff', emissiveMap: map, emissiveIntensity: 0.22, alphaTest: 0.5 })), wood = paintMaterial(0.42);
    prints.forEach((material, k) => updates.push(stream(root, all.filter((p) => p.sheet === k), material)));
    // 閉まった教室のドア。開く部品（doors.js）と同じ形・同じ材料
    const doors = [-1, 1].flatMap((side) => { const b = builder(); closedDoor(b, side); const geo = b.done(); geo.computeVertexNormals(); return doorSpots(side).map((s) => ({ s, geo })); });
    updates.push(stream(root, doors, wood));

    // 床のつや：窓と蛍光灯の映りこみと、窓の形の日ざし。床に重ねた1枚の光で、目の位置から計算する
    const gloss = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { dist: { value: 0 }, night: { value: 0 } },
      vertexShader: 'varying vec3 p; void main(){ p = (modelMatrix * vec4(position, 1.)).xyz; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }',
      fragmentShader: /* glsl */`
        uniform float dist, night; varying vec3 p;
        float span(float v, float a, float b, float e){ return smoothstep(a - e, a + e, v) * (1. - smoothstep(b - e, b + e, v)); }
        bool hall(float s){ return s > ${HALL[0]}. && s < ${HALL[1]}.; }
        // 右の壁のどこに当たるか → 窓の明るさ。o = 床の点、d = 進む向き（x は＋）
        float window(vec3 o, vec3 d, float e){
          float t = (${WALL} - o.x) / d.x, s = mod(dist - o.z - d.z * t, 480.);
          if (hall(s) || o.x > ${WALL}) { t = (${YARD.x} - o.x) / d.x; s = mod(dist - o.z - d.z * t, 480.); float m = abs(mod(s - ${HALL[0] + 2}., 5.) - 2.5); return hall(s) ? span(o.y + d.y * t, ${YARD.y0}, ${YARD.y1}., e) * (1. - smoothstep(2.38 - e, 2.4 + e, m)) : 0.; }
          float n = floor(s / 24. + .5), q = s - n * 24., y = o.y + d.y * t; n = mod(n, 20.);
          if (n > 7.5 && n < 10.5) return 0.;
          float m = abs(mod(q + ${WIN.half}, ${WIN.pane}) - ${WIN.pane / 2});
          float k = span(q, -${WIN.half - 0.9}, ${WIN.half - 0.9}, e) * span(y, ${WIN.y0}, ${WIN.y1}., e) * (1. - smoothstep(${WIN.pane / 2 - 0.12} - e, ${WIN.pane / 2 - 0.08} + e, m)) * (1. - .8 * span(y, ${WIN.bar - 0.08}, ${WIN.bar + 0.08}, e));
          return n > 15.5 && n < 17.5 ? k * step(abs(q), 4.4) * .5 : k;
        }
        void main(){
          float at = mod(dist - p.z, 480.); if (p.x > ${WALL} && !hall(at)) discard;
          vec3 v = normalize(p - cameraPosition), r = vec3(v.x, -v.y, v.z); float far = length(p - cameraPosition);
          float shine = mix(.03, .4, pow(1. - r.y, 2.8)), blur = .2 + far * .006;
          vec3 c = vec3(0.);
          if (r.x > .001) c += vec3(.62, .8, .92) * window(p, r, blur) * shine;
          vec3 up = p + r * ((9.16 - p.y) / r.y); float s = mod(dist - up.z, 8.);
          c += vec3(1., .97, .88) * span(abs(up.x), 2.45, 2.95, .12 + blur) * span(s, 2.1, 5.9, .3) * shine * .95 * (1. - night);
          float t = (dist - p.z - ${HALL[1]}. ); t = mod(-t, 480.) / -r.z; vec3 g = p + r * t; // 昇降口の戸の外の光
          if (r.z < 0. && at < ${HALL[1]}.) c += vec3(1., .94, .78) * span(g.x, ${YARD.x0}, ${YARD.x1}, blur) * step(g.y, ${YARD.h}) * shine * 1.2 * step(mod(${HALL[1]}. - at, 480.), 90.);
          c *= mix(vec3(1.), vec3(.42, .55, 1.), night);
          c += mix(vec3(.13, .115, .08), vec3(.07, .12, .3), night) * window(p, normalize(vec3(21., 22., -9.)), .05);
          c *= 1. - smoothstep(60., 150., far);
          gl_FragColor = vec4(c, 1.);
        }`,
    });
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(19, 230).rotateX(-Math.PI / 2).translate(YARD.x - 9.5, 0.028, -95), gloss); glow.renderOrder = 1; glow.frustumCulled = false; root.add(glow);
    updates.push((dist) => { gloss.uniforms.dist.value = ((dist % 480) + 480) % 480; });

    // 音楽室の肖像画の目：遠くでは光り、黒目が走る子を追う
    const eyeWhite = new THREE.CircleGeometry(0.21, 10).rotateY(Math.PI / 2), pupil = new THREE.CircleGeometry(0.1, 8).rotateY(Math.PI / 2);
    const pair = (g) => mergeGeometries([g.clone().translate(0, 0, -0.38), g.clone().translate(0, 0, 0.38)]), whites = pair(eyeWhite), blacks = pair(pupil), lamp = new THREE.MeshBasicMaterial({ color: '#fff27a' }), ink = new THREE.MeshBasicMaterial({ color: '#c01818' });
    const eyes = PORTRAITS.map(({ s }, i) => { const g = new THREE.Group(), b = new THREE.Mesh(blacks, ink); g.add(new THREE.Mesh(whites, lamp), b); b.position.x = 0.02; g.position.set(-6.44, 3 + 3.51 * 0.565, 0); root.add(g); return { g, b, s, i }; });
    updates.push((dist, time) => { for (const { g, b, s, i } of eyes) { const q = flow(s, dist); g.visible = q > -12 && q < 130; g.position.z = -q; const a = Math.max(-1, Math.min(1, q / 9)); b.position.z = a * 0.09; b.position.y = -0.04; g.scale.y = Math.sin(time * 1.3 + i * 1.7) > 0.985 && !calm ? 0.1 : 1; } });

    // 理科室の骨格標本の影：手をふって、カタカタゆれる
    const dark = new THREE.MeshBasicMaterial({ color: '#23484a', side: THREE.DoubleSide }), bone = (fn) => { const b = builder(); fn((x, y, w, h, r = 0) => b.add(new THREE.BoxGeometry(0.02, 1, 1), '#23484a', [0, y, -x], [r, 0, 0], [1, h, w]), (x, y, rx, ry, c = '#23484a', o = 0) => b.add(new THREE.CircleGeometry(1, 10).rotateY(Math.PI / 2), c, [o, y, -x], [0, 0, 0], [1, ry, rx])); return new THREE.Mesh(b.done(), dark); };
    const skull = new THREE.Group(), light = new THREE.MeshBasicMaterial({ color: '#b8f0dc' });
    const body = bone((r, o) => { o(0, 5.55, 0.62, 0.66); r(0, 4.98, 0.6, 0.4); r(0, 3.6, 0.2, 2.6); for (let i = 0; i < 5; i++) r(0, 4.35 - i * 0.32, 1.7 - i * 0.16, 0.15); r(0, 4.6, 2, 0.16); r(0, 2.45, 1.1, 0.42); for (const k of [-1, 1]) { r(k * 0.42, 1.75, 0.18, 1.1); r(k * 0.46, 0.75, 0.16, 1); o(k * 0.44, 1.22, 0.17, 0.17); r(k * 0.6, 0.2, 0.55, 0.16); } r(1.05, 3.9, 0.16, 1.3, -0.12); r(1.2, 2.8, 0.14, 1.1, 0.05); o(1.2, 2.15, 0.2, 0.26); });
    const arm = bone((r, o) => { r(0, 0.55, 0.16, 1.2); o(0, 1.15, 0.15, 0.15); r(0.2, 1.65, 0.14, 1.15, -0.37); o(0.42, 2.3, 0.24, 0.3); for (let i = -1; i < 2; i++) r(0.46 + i * 0.16, 2.6, 0.08, 0.4, -i * 0.3 - 0.2); }); arm.position.set(0, 4.55, 1);
    const holes = [-0.24, 0.24].map((z) => { const m = new THREE.Mesh(new THREE.CircleGeometry(0.17, 8).rotateY(Math.PI / 2), light); m.position.set(0.03, 5.55, z); return m; }), teeth = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.09).rotateY(Math.PI / 2), light); teeth.position.set(0.03, 5.02, 0);
    skull.add(body, arm, teeth, ...holes); skull.position.set(-6.42, 0.75, 0); skull.scale.setScalar(0.8); root.add(skull);
    updates.push((dist, time) => { const q = flow(120, dist), k = calm ? 0.3 : 1; skull.visible = q > -14 && q < 150; skull.position.z = -q + Math.sin(time * 23) * 0.03 * k; arm.rotation.x = 0.5 + Math.sin(time * 6) * 0.38 * k; });

    // 窓から舞いこむ花びら
    const N = calm ? 14 : 44, petal = new THREE.InstancedMesh(new THREE.CircleGeometry(0.12, 5).scale(1, 0.7, 1), new THREE.MeshBasicMaterial({ color: '#ffb9cf', side: THREE.DoubleSide }), N), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1); petal.frustumCulled = false; root.add(petal);
    updates.push((dist, time) => { for (let i = 0; i < N; i++) { const k = (time * (0.09 + (i % 5) * 0.012) + i * 0.618) % 1, s = i * 11.7, z = ((((s - dist) % 88) + 88) % 88) - 6; m.compose(v.set(6.3 - k * (3 + (i % 7)) + Math.sin(time * 1.4 + i) * 0.35, 6.4 * (1 - k) ** 1.2 + 0.06, -z), q.setFromEuler(e.set(time * 1.7 + i, i, time * 1.1)), one); petal.setMatrixAt(i, m); } petal.instanceMatrix.needsUpdate = true; });

    let was = -1; const day = new THREE.Color('#ffb9cf'), wisp = new THREE.Color('#7fe6ff'), dayBone = new THREE.Color('#b8f0dc'), nightBone = new THREE.Color('#3f9c8c');
    return (time, dist, car, herd, [a = 0, b = 0, k = 0] = []) => {
      const n = (a === 2 ? 1 - k : 0) + (b === 2 ? k : 0);
      if (n !== was) { // 夜：絵もドアも自分では光らない。花びらは人魂のような青い光になり、肖像画の目だけが残る
        was = n; for (const m of prints) m.emissiveIntensity = 0.22 - 0.19 * n; wood.userData.glow.value = 0.42 - 0.36 * n;
        gloss.uniforms.night.value = n; petal.material.color.copy(day).lerp(wisp, n); light.color.copy(dayBone).lerp(nightBone, n);
      }
      for (const f of updates) f(dist, time);
    };
  },
};
// 音楽室の肖像画（区画 264 と 288）
const PORTRAITS = [264, 288].flatMap((c, j) => [-5.1, -1.7, 1.7, 5.1].map((d, i) => ({ s: c + d, n: (i + j * 4) % 6 })));
