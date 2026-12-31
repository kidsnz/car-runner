import * as THREE from 'three';
import { model, SIDES, box, hash, tone, hot, clamp, ease } from './lab.js';

// 「ゲーム実況」の動画の障害物。全部、立方体だけでできている

const K = '#1c1030', W = '#ffffff';
/** 立方体のつぶが見える箱。u = つぶの大きさ */
const vox = (b, c, x, y, z, w, h, d, u = 0.3, rot, amp = 0.16) => {
  const n = (v) => Math.max(1, Math.round(v / u)), seed = x * 7 + y * 13 + z * 3;
  b.add(new THREE.BoxGeometry(1, 1, 1, n(w), n(h), n(d)), (f) => { const q = hash((f >> 1) + seed); return q > 0.72 ? tone(c, amp) : q < 0.24 ? tone(c, -amp) : c; }, [x, y, z], rot, [w, h, d]);
};
/** こちらを見る四角い目 */
const sq = (b, x, y, z, r, dx = 0, dy = 0, white = W, iris = K) => { box(b, white, x, y, z, r * 2, r * 2, 0.1); box(b, iris, x + dx * r, y + dy * r, z + 0.05, r, r * 1.1, 0.08); box(b, W, x + dx * r + r * 0.25, y + dy * r + r * 0.3, z + 0.08, r * 0.35, r * 0.35, 0.06); };

const FUR = '#e8892f', DEEP = '#8a4420';
const slow = model((r) => { // 四角いカピバラ。みかんとひよこを乗せてとことこ
  for (const [i, x, z] of [[0, -0.52, 1.35], [1, 0.52, 1.35], [2, -0.52, -0.95], [3, 0.52, -0.95]]) r.part('leg' + i, null, [x, 0.42, z], (b) => { box(b, DEEP, 0, -0.2, 0, 0.4, 0.42, 0.42); box(b, '#5b2a16', 0, -0.36, 0.06, 0.44, 0.12, 0.5); });
  r.part('body', null, [0, 0.66, 0], (b) => {
    vox(b, FUR, 0, 0, 0.25, 1.7, 0.78, 3.1, 0.28); vox(b, '#ffa84d', 0, 0.42, 0.2, 1.3, 0.1, 2.6, 0.28);
    box(b, '#ffc27a', 0, -0.02, 1.83, 1.1, 0.5, 0.08); box(b, DEEP, 0, 0.16, 1.92, 0.24, 0.22, 0.16); // おしり
  });
  r.part('head', 'body', [0, 0.32, -1.15], (b) => {
    vox(b, FUR, 0, 0.3, 0, 1.2, 0.86, 0.95, 0.28); vox(b, '#b8602a', 0, 0.12, 0.62, 0.86, 0.5, 0.42, 0.22); box(b, DEEP, 0, 0.3, 0.85, 0.5, 0.16, 0.06); box(b, '#5b2a16', 0, 0.02, 0.85, 0.34, 0.06, 0.06);
    for (const s of SIDES) { box(b, K, s * 0.43, 0.46, 0.5, 0.24, 0.13, 0.08); box(b, W, s * 0.37, 0.49, 0.54, 0.07, 0.06, 0.05); box(b, DEEP, s * 0.43, 0.56, 0.51, 0.32, 0.09, 0.12); box(b, DEEP, s * 0.5, 0.8, -0.18, 0.24, 0.22, 0.18); box(b, '#ff9a8a', s * 0.52, 0.24, 0.49, 0.16, 0.12, 0.05); }
  });
  r.part('mikan', 'head', [0, 0.73, 0.05], (b) => { box(b, '#ff6a00', 0, 0.17, 0, 0.44, 0.34, 0.44); box(b, '#ff8f2e', 0, 0.36, 0, 0.3, 0.05, 0.3); box(b, '#1fae4c', 0.06, 0.43, 0, 0.3, 0.07, 0.15); });
  r.part('chick', 'body', [0.5, 0.46, 1.25], (b) => { box(b, '#ffe83a', 0, 0.22, 0, 0.44, 0.4, 0.42); box(b, '#ff7414', 0, 0.2, 0.25, 0.16, 0.09, 0.12); for (const s of SIDES) { box(b, K, s * 0.13, 0.31, 0.22, 0.07, 0.09, 0.04); box(b, '#ffc400', s * 0.25, 0.18, 0, 0.07, 0.2, 0.26); } });
}, (o, t, { slide = 0 }) => {
  const w = t * 9; for (let i = 0; i < 4; i++) o['leg' + i].rotation.x = 0.6 * Math.sin(w + (i === 0 || i === 3 ? 0 : Math.PI));
  o.body.position.y = 0.66 + 0.05 * Math.abs(Math.sin(w)); o.body.rotation.set(0, 0, 0.05 * Math.sin(w) - slide * 0.12);
  o.head.rotation.set(0.05 * Math.sin(w * 2), 0.18 * Math.sin(t * 1.3), 0.04 * Math.sin(w)); o.mikan.position.y = 0.73 + 0.1 * Math.abs(Math.sin(w)); o.mikan.rotation.y = 0.2 * Math.sin(t * 3);
  o.chick.position.y = 0.46 + 0.18 * Math.abs(Math.sin(w + 0.9)); o.chick.rotation.z = 0.15 * Math.sin(w);
});

const SEG = 9, SNAKE = ['#8be62b', '#5fc41c'];
const truck = model((r) => { // 箱のヘビ。頭だけ振り返り、のみこんだ物がおなかを動いていく
  for (let i = 0; i < SEG; i++) { // 0 = しっぽ（手前）
    const k = Math.min(1, 0.45 + i * 0.16), z = 3.55 - i * 0.83;
    r.part('s' + i, null, [0, 0, z], (b) => { vox(b, SNAKE[i % 2], 0, 0.52 * k + 0.04, 0, 1.15 * k, 1.0 * k, 0.8, 0.4); box(b, i % 2 ? '#ffe14a' : '#ff4fa0', 0, 1.0 * k + 0.08, 0, 0.55 * k, 0.1, 0.5); for (const s of SIDES) box(b, i % 2 ? '#ffe14a' : '#ff4fa0', s * 0.58 * k, 0.55 * k, 0, 0.06, 0.4 * k, 0.4); });
  }
  r.part('tail', 's0', [0, 0.3, 0.42], (b) => { box(b, '#ff4fa0', 0, 0.05, 0.05, 0.42, 0.42, 0.2); box(b, '#ffe14a', 0, 0.12, 0.2, 0.32, 0.32, 0.18); box(b, '#ff4fa0', 0, 0.2, 0.34, 0.22, 0.22, 0.16); });
  r.part('neck', null, [0, 0.95, -3.35], (b) => { vox(b, SNAKE[1], 0, 0, 0, 0.95, 1.0, 0.8, 0.4); box(b, '#fff2a8', 0, 0, 0.42, 0.6, 0.98, 0.08); });
  r.part('head', 'neck', [0, 0.45, 0.1], (b) => {
    vox(b, SNAKE[0], 0, 0.42, 0.1, 1.6, 0.72, 1.35, 0.3); box(b, '#fff2a8', 0, 0.0, 0.1, 1.4, 0.16, 1.2); box(b, '#1f5c14', 0, 0.12, 0.8, 1.3, 0.09, 0.06);
    for (const s of SIDES) { box(b, SNAKE[1], s * 0.48, 0.86, 0.5, 0.6, 0.55, 0.5); sq(b, s * 0.48, 0.88, 0.78, 0.23, -s * 0.2, -0.2); box(b, '#1f5c14', s * 0.24, 0.42, 0.79, 0.1, 0.1, 0.05); box(b, W, s * 0.42, 0.0, 0.8, 0.13, 0.22, 0.08); }
    box(b, '#ff4fa0', 0, 0.8, -0.15, 0.5, 0.08, 0.6);
  });
  r.part('tongue', 'head', [0, 0.08, 0.8], (b) => { box(b, '#ff2f55', 0, 0, 0.25, 0.2, 0.07, 0.5); for (const s of SIDES) box(b, '#ff2f55', s * 0.13, 0, 0.55, 0.13, 0.07, 0.24); });
}, (o, t, { slide = 0 }) => {
  const x = (i) => 0.42 * Math.sin(t * 5 + i * 0.95), gulp = SEG - ((t * 5) % (SEG + 4));
  for (let i = 0; i < SEG; i++) { const s = o['s' + i], g = Math.exp(-((i - gulp) ** 2) * 1.1), k = Math.min(1, 0.45 + i * 0.16); s.position.x = x(i) * (0.55 + 0.45 * (1 - i / SEG)); s.rotation.y = 0.32 * Math.cos(t * 5 + i * 0.95); s.scale.set(1 + 0.3 * g / Math.max(k, 0.7), 1 + 0.42 * g, 1 + 0.06 * g); }
  o.tail.rotation.set(-0.5, 0.8 * Math.sin(t * 17), 0); o.neck.position.x = 0.5 * x(SEG); o.neck.rotation.z = 0.1 * Math.sin(t * 5 + SEG) - slide * 0.15;
  o.head.rotation.set(0.06 * Math.sin(t * 4), 0.2 * Math.sin(t * 2.1), -0.12 * Math.sin(t * 5 + SEG)); const lick = Math.max(0, Math.sin(t * 6)); o.tongue.scale.set(1, 1, 0.15 + lick); o.tongue.rotation.x = 0.3 * Math.sin(t * 30) * lick;
});

const PINK = '#ff3f9e', WINE = '#7a1465';
const oncoming = model((r) => { // 四角いコウモリおばけ。大口で飛んでくる
  r.part('body', null, [0, 1.05, 0.9], (b) => {
    vox(b, PINK, 0, 0.36, -0.1, 1.25, 0.62, 1.1, 0.26); box(b, '#3a0630', 0, -0.05, -0.35, 1.1, 0.7, 0.5); // 口の中
    for (const s of SIDES) { box(b, PINK, s * 0.46, 0.8, -0.2, 0.3, 0.32, 0.24); box(b, WINE, s * 0.46, 0.78, -0.06, 0.16, 0.24, 0.06); box(b, PINK, s * 0.54, 1.0, -0.2, 0.14, 0.18, 0.2); box(b, PINK, s * 0.56, -0.02, -0.25, 0.13, 0.4, 0.75); }
    for (const s of SIDES) { box(b, hot('#ffe92e', 1.15), s * 0.33, 0.42, 0.46, 0.42, 0.34, 0.1); box(b, K, s * 0.26, 0.38, 0.52, 0.17, 0.22, 0.06); box(b, WINE, s * 0.34, 0.62, 0.5, 0.52, 0.13, 0.14, [0, 0, s * 0.32]); }
    for (const [x, h] of [[-0.42, 0.34], [-0.16, 0.16], [0.16, 0.16], [0.42, 0.34]]) box(b, W, x, 0.06 - h / 2, 0.38, 0.18, h, 0.14);
  });
  r.part('jaw', 'body', [0, -0.2, -0.45], (b) => { vox(b, PINK, 0, -0.16, 0.42, 1.12, 0.2, 0.95, 0.26); box(b, '#3a0630', 0, -0.05, 0.4, 0.95, 0.04, 0.8); box(b, '#ff8fb5', 0, 0.02, 0.45, 0.48, 0.13, 0.85); for (const s of SIDES) box(b, W, s * 0.4, 0.06, 0.8, 0.17, 0.26, 0.14); });
  for (const s of SIDES) {
    const n = s < 0 ? 'L' : 'R';
    r.part('w' + n, 'body', [s * 0.6, 0.35, -0.2], (b) => { box(b, WINE, s * 0.26, 0, 0, 0.56, 0.14, 0.95); box(b, PINK, s * 0.26, 0.04, 0.45, 0.56, 0.18, 0.16); box(b, WINE, s * 0.16, 0, -0.55, 0.26, 0.12, 0.3); });
    r.part('v' + n, 'w' + n, [s * 0.52, 0, 0], (b) => { box(b, '#a32488', s * 0.22, 0, 0, 0.46, 0.12, 0.75); box(b, PINK, s * 0.22, 0.04, 0.36, 0.46, 0.16, 0.14); box(b, '#a32488', s * 0.12, 0, -0.45, 0.2, 0.1, 0.26); box(b, W, s * 0.45, 0.04, 0.42, 0.12, 0.12, 0.2); });
  }
  for (let i = 0; i < 4; i++) r.part('g' + i, null, [0, 1.1, 0], (b) => { const q = 0.85 - i * 0.18; vox(b, i % 2 ? '#d62f9a' : PINK, 0, 0, 0, q, q * 0.8, 0.5, 0.3); });
}, (o, t, { slide = 0 }) => {
  const f = Math.sin(t * 15), y = 1.08 - 0.12 * f; o.body.position.y = y; o.body.rotation.set(0.1, 0, 0.12 * Math.sin(t * 3.2) - slide * 0.3);
  for (const s of SIDES) { const n = s < 0 ? 'L' : 'R'; o['w' + n].scale.x = 0.78; o['w' + n].rotation.z = s * (0.45 + 0.75 * f); o['v' + n].rotation.z = s * (0.1 + 0.7 * Math.sin(t * 15 - 0.9)); }
  o.jaw.rotation.x = 0.42 + 0.3 * Math.sin(t * 7);
  for (let i = 0; i < 4; i++) o['g' + i].position.set(0.2 * (i + 1) * 0.6 * Math.sin(t * 6 - i * 0.8), 1.2 + 0.1 * Math.sin(t * 9 - i), 0.05 - i * 0.62), o['g' + i].rotation.z = 0.2 * Math.sin(t * 5 - i);
});

const WOOD = '#d8323a', GOLD = '#ffc91f';
const barrier = model((r) => { // 宝箱のふりをした怪物
  r.part('box', null, [0, 0, 0], (b) => {
    vox(b, WOOD, 0, 0.4, 0, 2.3, 0.62, 1.0, 0.36, undefined, 0.13); box(b, '#2a0a26', 0, 0.73, 0, 2.1, 0.03, 0.85); box(b, GOLD, 0, 0.12, 0, 2.5, 0.16, 1.14);
    for (const s of SIDES) { box(b, GOLD, s * 1.1, 0.42, 0, 0.26, 0.68, 1.14); box(b, GOLD, s * 0.75, 0.06, 0.45, 0.4, 0.14, 0.45); box(b, GOLD, 0, 0.72, s * 0.51, 2.3, 0.1, 0.1); }
    for (let i = 0; i < 6; i++) box(b, W, -0.85 + i * 0.34, 0.86, 0.48, 0.2, i % 2 ? 0.2 : 0.32, 0.13);
    for (const [x, z] of [[-0.75, 0], [-0.5, 0.12], [0.78, 0.08], [0.55, -0.1]]) box(b, hot(GOLD, 1.25), x, 0.8, z, 0.24, 0.12, 0.24, [0.2, x * 3, 0.2]);
  });
  r.part('lid', null, [0, 0.8, -0.45], (b) => {
    vox(b, WOOD, 0, 0.16, 0.48, 2.3, 0.28, 0.98, 0.36, undefined, 0.13); vox(b, '#f04a4a', 0, 0.36, 0.44, 2.3, 0.14, 0.7, 0.36, undefined, 0.1); box(b, '#2a0a26', 0, 0.01, 0.48, 2.1, 0.03, 0.9);
    for (const s of SIDES) { box(b, GOLD, s * 1.1, 0.17, 0.48, 0.26, 0.34, 1.08); box(b, GOLD, s * 1.1, 0.38, 0.44, 0.26, 0.16, 0.78); }
    box(b, GOLD, 0, 0.05, 1.0, 2.3, 0.1, 0.08);
    for (let i = 0; i < 5; i++) box(b, W, -0.68 + i * 0.34, -0.1, 0.92, 0.2, i % 2 ? 0.32 : 0.2, 0.13);
    for (const s of SIDES) { box(b, K, s * 0.5, 0.42, 0.86, 0.56, 0.42, 0.12); box(b, hot('#b6ff2e', 1.2), s * 0.5, 0.42, 0.92, 0.42, 0.3, 0.08); box(b, K, s * 0.44, 0.4, 0.97, 0.14, 0.24, 0.05); box(b, '#7a0f22', s * 0.52, 0.64, 0.92, 0.66, 0.13, 0.16, [0, 0, s * 0.3]); }
    box(b, GOLD, 0, 0.2, 1.05, 0.32, 0.34, 0.12); box(b, K, 0, 0.2, 1.12, 0.09, 0.17, 0.04);
  });
  let up = null; for (let i = 0; i < 4; i++) { r.part('t' + i, up, i ? [0, 0, 0.3] : [0.12, 0.84, 0.05], (b) => box(b, i % 2 ? '#ff6fa5' : '#ff4f8b', 0, 0, 0.17, 0.6 - i * 0.05, 0.12, 0.36)); up = 't' + i; }
}, (o, t) => {
  const p = (t * 1.35) % 1, open = p < 0.5 ? ease(p / 0.18) : 1 - ease((p - 0.5) / 0.12), chat = p < 0.5 ? 0.08 * Math.sin(t * 40) * open : 0;
  o.lid.rotation.x = -(0.16 + 0.78 * open + chat); o.box.rotation.z = 0.03 * Math.sin(t * 17); o.box.position.y = 0.05 * open;
  o.t0.rotation.set(-0.12 + 0.12 * open, 0.35 * Math.sin(t * 5), 0); o.t1.rotation.set(0.25, 0.25 * Math.sin(t * 5 - 0.6), 0); o.t2.rotation.set(0.9 + 0.3 * Math.sin(t * 8), 0, 0); o.t3.rotation.set(0.3 - 0.8 * open * Math.abs(Math.sin(t * 8)), 0, 0);
});

const ROCK = '#4b3f72', ROCK2 = '#2e2650', LAVA = hot('#ff7a1c', 1.35);
const monster = model((r) => { // 角ばった岩のボス。頭の上に体力バー
  r.part('body', null, [0, 0, 0], (b) => {
    vox(b, ROCK2, 0, 1.05, -1.7, 3.6, 1.6, 3.2, 0.62); for (const s of SIDES) { vox(b, ROCK, s * 1.75, 0.55, -2.4, 1.1, 1.1, 1.6, 0.55); vox(b, ROCK, s * 1.05, 0.4, 1.1, 1.0, 0.8, 1.3, 0.5); }
    vox(b, ROCK, 0, 1.6, 0.6, 3.7, 1.7, 2.0, 0.6); vox(b, tone(ROCK, 0.18), 0, 2.45, 0.35, 3.0, 0.3, 1.6, 0.5);
    for (const [x, y, w, h] of [[-1.1, 1.3, 0.8, 0.2], [-0.8, 1.05, 0.2, 0.5], [0.8, 1.45, 0.2, 0.7], [1.15, 1.2, 0.7, 0.2], [0, 1.0, 0.6, 0.6], [1.45, 0.95, 0.2, 0.5]]) box(b, LAVA, x, y, 1.61, w, h, 0.06); // 光るひび
    for (const [x, z, h, c] of [[-0.9, -1.0, 1.1, '#2ff3e0'], [0.7, -1.4, 1.35, '#59b8ff'], [-0.2, -2.3, 1.2, '#2ff3e0'], [1.1, -2.7, 0.8, '#2ff3e0'], [-1.2, -2.6, 0.8, '#59b8ff']]) { box(b, hot(c, 1.1), x, 1.85 + h / 2, z, 0.5, h, 0.5, [0.15, 0.5, x * 0.16]); box(b, W, x, 1.9 + h, z, 0.26, 0.3, 0.26, [0.15, 0.5, x * 0.16]); }
  });
  r.part('head', null, [0, 2.2, 1.35], (b) => {
    vox(b, ROCK, 0, 0.35, 0.2, 1.9, 0.85, 1.3, 0.42); vox(b, ROCK2, 0, 0.72, 0.3, 2.1, 0.24, 1.3, 0.42);
    for (const s of SIDES) { box(b, K, s * 0.48, 0.36, 0.86, 0.72, 0.42, 0.08); box(b, hot('#ff1f2e', 1.7), s * 0.48, 0.33, 0.9, 0.52, 0.26, 0.08); box(b, hot('#ffd23a', 1.2), s * 0.38, 0.33, 0.95, 0.14, 0.2, 0.05); box(b, ROCK2, s * 0.5, 0.6, 0.93, 0.95, 0.2, 0.24, [0, 0, s * 0.3]); vox(b, '#e9e2d0', s * 1.1, 0.86, 0.2, 0.3, 0.42, 0.3, 0.3); }
  });
  r.part('jaw', 'head', [0, -0.02, 0], (b) => { box(b, LAVA, 0, -0.02, 0.55, 1.3, 0.14, 0.5); vox(b, ROCK2, 0, -0.24, 0.45, 1.6, 0.36, 1.1, 0.4); for (let i = 0; i < 4; i++) box(b, '#fff6df', -0.52 + i * 0.35, 0.02, 0.92, 0.2, 0.26, 0.14); });
  for (const s of SIDES) {
    const n = s < 0 ? 'L' : 'R';
    r.part('a' + n, null, [s * 1.98, 2.1, 0.75], (b) => { vox(b, '#6d5ca3', 0, 0.05, 0, 0.95, 0.85, 1.1, 0.45); vox(b, ROCK2, s * 0.08, -0.55, 0, 0.66, 0.7, 0.7, 0.4); });
    r.part('h' + n, 'a' + n, [s * 0.1, -0.85, 0], (b) => { vox(b, '#6d5ca3', 0, -0.45, 0, 1.15, 0.9, 1.2, 0.4); box(b, LAVA, 0, 0.08, 0, 0.9, 0.2, 0.95); vox(b, '#ff9a2e', 0, -0.92, 0, 1.0, 0.16, 1.05, 0.35); for (let i = 0; i < 3; i++) box(b, '#ffb14a', -0.37 + i * 0.37, -0.62, 0.63, 0.31, 0.5, 0.18); });
  }
  r.part('bar', null, [0, 3.82, 1.6], (b) => { box(b, K, 0, 0, 0, 3.7, 0.44, 0.16); box(b, W, 0, 0, -0.03, 3.86, 0.58, 0.12); box(b, '#8a1030', 0, 0, 0.05, 3.5, 0.26, 0.12); });
  r.part('hp', 'bar', [-1.75, 0, 0.1], (b) => { box(b, hot('#ff2540', 1.25), 1.75, 0, 0, 3.5, 0.26, 0.12); box(b, hot('#ff9aa0', 1.2), 1.75, 0.07, 0.03, 3.5, 0.06, 0.09); });
}, (o, t, { slide = 0 }) => {
  const swing = (q) => { const p = ((q % 1) + 1) % 1; return p < 0.45 ? ease(p / 0.45) : p < 0.6 ? 1 : 1 - ease((p - 0.6) / 0.1); }, a = t * 0.8, L = swing(a), R = swing(a + 0.5), thud = Math.max(0, Math.exp(-(((a - 0.7) % 0.5 + 0.5) % 0.5) * 16));
  o.body.position.y = 0.05 * Math.sin(t * 3) - 0.06 * thud; o.body.rotation.z = (L - R) * 0.03;
  for (const s of SIDES) { const n = s < 0 ? 'L' : 'R', k = s < 0 ? L : R; o['a' + n].rotation.set(-0.25 - 2.15 * k, 0, s * 0.02 * k); o['a' + n].position.y = 2.0 + 0.1 * k; o['h' + n].rotation.x = -0.1 - 0.75 * k; }
  o.head.position.y = 2.2 + 0.06 * Math.sin(t * 3 + 1) - 0.1 * thud; o.head.rotation.set(0.05 * Math.sin(t * 4), 0.14 * Math.sin(t * 1.9) - slide * 0.2, (R - L) * 0.06); o.head.scale.setScalar(1.15); o.jaw.rotation.x = 0.14 + 0.16 * Math.sin(t * 6);
  o.bar.position.y = 3.82 + 0.04 * Math.sin(t * 5); o.hp.scale.x = 0.62 + 0.3 * clamp(0.5 + 0.5 * Math.sin(t * 0.7));
});

export const props = { slow, truck, oncoming, barrier, monster };
