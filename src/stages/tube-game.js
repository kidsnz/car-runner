import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// スマホの中・ゲーム実況：ぜんぶ立方体の世界。珊瑚色の草、群青の岩、青緑の四角い木、金色の溶岩
const HAZE = '#a5e8df';
const GRASS = ['#ff8a78', '#fb7a6c', '#ff9d86'], EDGE = '#ffc2a6', SOIL = ['#4a55a6', '#424c98', '#5360b4'], DEEP = '#2f3678';
const LEAF = ['#2fbfae', '#23a69c', '#5fdcc0'], TRUNK = '#7a4a86', GOLD = '#ffcb3d', GOLD2 = '#e89a22', STONE = ['#efe6f6', '#dccfeb', '#c9b9de'];
const LAVA = ['#ffb62e', '#ffd95a', '#ff8f2e'], GEMS = ['#7ff4ff', '#c79bff', '#ff9de6'];

// 箱。底と奥の面を抜いて軽くする（下から見上げる物だけ 'box'）
const vox = () => { const g = new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), i = [...g.index.array]; g.setIndex([...i.slice(0, 18), ...i.slice(24, 30)]); return g; };
// 点の絵を、四角います目の板にする。'#' の所だけ
const pixels = (rows) => { const w = rows[0].length, h = rows.length, list = []; rows.forEach((r, j) => [...r].forEach((c, i) => { if (c !== '.') list.push(new THREE.BoxGeometry(1 / w, 1 / h, 1).translate((i + 0.5) / w - 0.5, 1 - (j + 0.5) / h, 0)); })); return mergeGeometries(list); };
const HEART = ['.##.##.', '#######', '#######', '.#####.', '..###..', '...#...'];

export const gameVideo = {
  id: 'tube-game', name: 'スマホの中・ゲーム実況', dark: true,
  sky: [[0, HAZE], [0.06, HAZE], [0.14, '#7fb6dc'], [0.24, '#5f69ac'], [0.36, '#3b2f5c'], [0.6, '#221c3d'], [1, '#141129']],
  fog: [HAZE, 70, 172],
  road: { ground: '#4a55a6', asphalt: '#8b85a3', line: '#f4f1fb', center: '#cfcfd8' },
  light: { hemi: ['#f4f2ff', '#a99ad0', 2.1], sun: ['#fff1d8', 2.3, [-15, 27, 6]] },
  traffic: '#7fd6c8',

  build({ put, shape, rnd, LOOP, ROAD }) {
    shape('vox', vox());
    shape('slab', new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    shape('heart', pixels(HEART)); shape('coin', pixels(['.###.', '#####', '##.##', '#####', '.###.']));
    const r = (a, b) => a + (b - a) * rnd(), pick = (l) => l[Math.floor(rnd() * l.length)];
    const v = (x, y, s, w, h, d, color, look, kind = 'vox') => put(kind, { x, y, s, w, h, d, color, look });

    // --- 石畳：半分ずつずらした敷石。明るさの差は小さく
    const tones = ['#928cab', '#847e9d', '#8f88a4', '#89829f'];
    for (let i = 0; i < LOOP / 2; i++) for (let j = 0; j < 5; j++) if (rnd() < 0.72) {
      const x = -ROAD + 1.26 + j * 2.52 + (i % 2 ? 0.62 : -0.62); put('slab', { x, y: 0.006, s: i * 2 + 1, w: 2.38, h: 1, d: 1.86, color: pick(tones), look: 'floor', part: 'road' });
    }
    // --- 縁石：4 m ごとに2色。10 m ごとに金の柱
    for (const side of [-1, 1]) {
      for (let i = 0; i < LOOP / 4; i++) v(side * (ROAD + 0.4), 0, i * 4 + 2, 0.8, 0.5, 4, i % 2 ? '#f6ecff' : '#6a5fc0');
      for (let s = 5; s < LOOP; s += 10) { v(side * (ROAD + 0.45), 0.5, s, 0.62, 1.3, 0.62, TRUNK); v(side * (ROAD + 0.45), 1.8, s, 0.95, 0.95, 0.95, (s / 5) % 4 === 1 ? GEMS[0] : GOLD, 'glow'); }
    }

    // --- 目印の場所：[左右, 始まり, 終わり, 何段目から空けるか]
    const KEEP = [[1, 92, 128, 2], [-1, 176, 216, 1], [1, 270, 322, 1], [-1, 352, 392, 1], [-1, 118, 146, 1], [1, 424, 448, 1]];
    const free = (side, s, k) => !KEEP.some(([q, a, b, from]) => q === side && s > a && s < b && k >= from);
    // --- 草の段々：6 m ごと・6段。高さは1周でつながる波
    const X = [ROAD + 0.8, 10, 13.5, 18.5, 25, 34, 48], BASE = [0.5, 1.5, 3.2, 5.6, 8.4, 11], tops = new Map();
    const W = Math.PI * 2 / LOOP;
    for (const side of [-1, 1]) for (let i = 0; i < LOOP / 6; i++) {
      const s = i * 6 + 3, n = Math.sin(s * W * 7 + side) + 0.7 * Math.sin(s * W * 13 + side * 2) + 0.5 * Math.sin(s * W * 23);
      for (let k = 0; k < 6; k++) {
        const open = free(side, s, k), h = k === 0 ? 0.5 : open ? Math.max(1, Math.round(BASE[k] + n * (0.4 + k * 0.42) + (rnd() < 0.25 ? 1 : 0))) : 0.5, x = side * (X[k] + X[k + 1]) / 2, w = X[k + 1] - X[k];
        tops.set(`${side}|${i}|${k}`, open ? h : null);
        if (h > 0.9) v(x, 0, s, w, h - 0.7, 6, pick(SOIL));
        v(x - side * 0.12, Math.max(0, h - 0.7), s, w + 0.24, 0.7, 6, open ? pick(GRASS) : GRASS[1]);
        if (h > 1.4 && k < 4) for (let q = 0; q < 3; q++) if (rnd() < 0.6) v(side * (X[k] - 0.13), h - 0.7 - 0.5, s - 2 + q * 2, 0.26, 0.55, 1, GRASS[1]); // 草のたれ
        if (h > 3 && rnd() < 0.3 && k < 5) v(side * (X[k] + 0.4), r(0.4, h - 2.2), s + r(-1.5, 1.5), 1, 1, 1, pick(GEMS), 'glow'); // 壁に光る鉱石
      }
    }
    const top = (side, s, k) => tops.get(`${side}|${Math.floor(((s % LOOP) + LOOP) % LOOP / 6)}|${k}`);

    // --- 四角い木
    const tree = (x, y, s, k) => {
      const c = rnd() < 0.18 ? [GOLD, GOLD2, '#ffe27a'] : LEAF;
      v(x, y, s, 0.9 * k, 3 * k, 0.9 * k, TRUNK);
      v(x, y + 2.4 * k, s, 3.8 * k, 1.8 * k, 3.8 * k, c[0]); v(x + 0.4 * k, y + 4.2 * k, s, 2.6 * k, 1.3 * k, 2.6 * k, c[2]); v(x - 1.5 * k, y + 3 * k, s - 1.5 * k, 1.5 * k, 1.5 * k, 1.5 * k, c[1]);
    };
    for (const side of [-1, 1]) {
      for (let s = side < 0 ? 9 : 3; s < LOOP; s += 20) { const y = top(side, s, 1); if (y != null) tree(side * 11.6, y, s, r(0.85, 1.05)); }
      for (let s = 6; s < LOOP; s += 18) { const k = pick([3, 4]), y = top(side, s, k); if (y != null) tree(side * (X[k] + X[k + 1]) / 2, y, s, r(1.3, 1.8)); }
      for (let i = 0; i < 46; i++) { const s = r(0, LOOP), y = top(side, s, 1); if (y != null) { const x = side * r(10.3, 13); v(x, y, s, 0.14, 0.5, 0.14, LEAF[1]); v(x, y + 0.5, s, 0.5, 0.4, 0.5, pick(['#fff3c4', '#c79bff', '#7ff4ff'])); } }
    }

    // --- 浮かぶ島。下へ細くなる岩と、上の木、落ちる水
    const island = (x, y, s, k) => {
      v(x, y, s, 11 * k, 1.2 * k, 9 * k, GRASS[0], undefined, 'box'); v(x, y - 1.6 * k, s, 9.6 * k, 1.6 * k, 7.6 * k, SOIL[2], undefined, 'box'); v(x + 0.5 * k, y - 3.6 * k, s, 6.6 * k, 2 * k, 5 * k, SOIL[0], undefined, 'box'); v(x - 0.4 * k, y - 5.4 * k, s, 3 * k, 1.8 * k, 2.6 * k, DEEP, undefined, 'box');
      tree(x + 2.6 * k, y + 1.2 * k, s, 1.1 * k); v(x - 3 * k, y + 1.2 * k, s, 2 * k, 2 * k, 2 * k, GOLD); put('coin', { x: x - 3 * k, y: y + 1.5 * k, s: s - 1.05 * k, w: 1.4 * k, h: 1.4 * k, d: 0.12, color: '#fff6cf', look: 'glow' });
      v(x - Math.sign(x) * 4.4 * k, y - 9 * k, s - 4.6 * k, 1.5 * k, 10 * k, 0.4, '#bff8ff', 'glow', 'box');
    };
    for (const [x, y, s, k] of [[-33, 17, 40, 1.1], [35, 19, 76, 1.3], [-36, 20, 158, 1.2], [34, 17, 176, 1], [36, 20, 236, 1.3], [-34, 18, 268, 1.1], [-38, 21, 330, 1.2], [36, 18, 372, 1.1], [-34, 18, 440, 1.2], [35, 20, 466, 1.1]]) island(x, y, s, k);

    // --- 目印1：溶岩の滝（右）
    {
      const s = 112; v(27, 0, s + 6, 28, 17, 20, SOIL[0]); v(25, 17, s + 7, 24, 3, 16, SOIL[2]); v(26, 20, s + 7, 24, 0.8, 15, GRASS[0]); v(17, 0, s - 7, 7, 8, 7, SOIL[1]); v(17, 8, s - 7, 7.2, 0.7, 7.2, GRASS[2]); v(37, 0, s - 8, 10, 12, 9, SOIL[1]); v(37, 12, s - 8, 10.2, 0.7, 9.2, GRASS[1]);
      const flow = [[20.8, 16], [22.4, 17], [24, 17], [25.6, 17], [27.2, 16], [28.8, 15]];
      flow.forEach(([x, h], i) => { v(x, 0, s - 4.4, 1.6, h, 1.4, LAVA[i % 3], 'glow'); for (let q = 0; q < 4; q++) v(x, r(1, h - 3), s - 5.2, 1.0, r(0.8, 2.2), 0.4, LAVA[(i + 1 + q) % 3], 'glow'); });
      for (let i = 0; i < 7; i++) v(12.55, 0.5, s - 1.5 + i * 2, 0.5 + (i % 3) * 0.16, 16.4 - Math.abs(i - 3) * 0.8, 2, LAVA[i % 3], 'glow'); // 道から見える側の滝
      v(11, 0.5, s + 4.5, 3.4, 0.22, 17, LAVA[2], 'glow'); for (let i = 0; i < 9; i++) v(r(9.8, 12), 0.72, s + r(-3, 12), r(0.6, 1.3), 0.12, r(0.8, 2), pick([LAVA[1], LAVA[0]]), 'glow');
      v(24, 0.5, s - 11, 15, 0.25, 12, LAVA[2], 'glow'); for (let i = 0; i < 16; i++) v(r(18, 30), 0.75, s - r(6, 16), r(0.8, 2), 0.15, r(0.8, 2), pick([LAVA[1], LAVA[0], '#c9455a']), 'glow');
      v(12.95, 0, s + 6, 0.4, 16.6, 20, SOIL[2]);
    }
    // --- 目印2：水晶の洞くつの入り口（左）
    {
      const s = 198; for (const [x, y, w, h, d, c] of [[-14, 0, 5, 9, 8, 1], [-34, 0, 9, 12, 12, 0], [-24, 11, 25, 6, 12, 2], [-26, 17, 16, 3, 10, 0], [-24, 0, 26, 14, 4, 3]]) v(x, y, s + (c === 3 ? 10 : 0), w, h, d, c === 3 ? '#241f55' : SOIL[c]);
      v(-24, 17, s, 25.4, 0.7, 12.4, GRASS[0]); v(-26, 20, s, 16.4, 0.7, 10.4, GRASS[2]);
      const gem = (x, y, sz, w, h, tilt, c) => { put('vox', { x, y, s: sz, w, h, d: w, color: c, look: 'glow', rot: [0, 0.6, tilt] }); put('vox', { x: x - w * 0.18, y, s: sz - w * 0.62, w: w * 0.34, h: h * 0.86, d: w * 0.3, color: '#f2fbff', look: 'glow', rot: [0, 0.6, tilt] }); };
      for (const [x, z, w, h, t, c] of [[-20, 4, 2.4, 8, 0.24, 0], [-24, 6, 3, 10, -0.08, 1], [-28, 4, 2.4, 7.4, -0.3, 0], [-22, 0, 1.6, 4.6, 0.4, 2], [-26.5, 0, 1.7, 5, -0.36, 2], [-17.5, -7, 1.5, 5, 0.3, 1], [-13, -8, 1.8, 6, -0.18, 0], [-10.6, -6, 1.1, 3.4, -0.4, 2], [-33, -9, 2.6, 8, 0.2, 1]]) gem(x, 0.4, s + z, w, h, t, GEMS[c]);
      for (const [x, h, c] of [[-18, 3, 1], [-21, 4.4, 0], [-25, 3.6, 2], [-29, 4.6, 1]]) v(x, 11 - h, s - 5, 1.1, h, 1.1, GEMS[c], 'glow', 'box');
    }
    // --- 目印3：四角い城（右）
    {
      const s = 296, bat = (x, y, z, w, d) => { for (const a of [-1, 0, 1]) { v(x + a * w * 0.4, y, z - d * 0.42, w * 0.2, 1.3, d * 0.16, STONE[0]); v(x - w * 0.42, y, z + a * d * 0.4, w * 0.16, 1.3, d * 0.2, STONE[0]); } };
      v(24, 0, s, 18, 10, 26, STONE[1]); bat(24, 10, s, 18, 26); for (let i = 0; i < 5; i++) v(15.2, 10, s - 10 + i * 5, 1.2, 1.4, 2.2, STONE[0]);
      const tower = (x, z, w, h, roof) => { v(x, 0, z, w, h, w, STONE[0]); v(x, h, z, w + 1.2, 1.2, w + 1.2, STONE[2], undefined, 'box'); for (let i = 0; i < 4; i++) v(x, h + 1.2 + i * 1.5, z, (w + 0.6) * (1 - i * 0.25), 1.5, (w + 0.6) * (1 - i * 0.25), i % 2 ? LEAF[1] : roof); v(x, h * 0.62, z - w / 2, 1.3, 2.4, 0.3, '#ffd873', 'glow'); v(x - w / 2, h * 0.62, z, 0.3, 2.4, 1.3, '#ffd873', 'glow'); v(x, h + 7.2, z, 0.25, 3, 0.25, TRUNK); v(x + 1.2, h + 8.8, z, 2.2, 1.3, 0.15, '#ff6d8e'); };
      tower(16, s - 13, 6, 15, LEAF[0]); tower(33, s - 13, 6, 13, LEAF[0]); tower(16, s + 13, 6, 14, LEAF[0]); tower(26, s + 3, 9, 21, LEAF[0]);
      v(24.5, 0, s - 13.1, 5.6, 7, 0.4, DEEP); v(24.5, 0, s - 13.4, 4, 5.6, 0.3, '#ffd873', 'glow'); for (const x of [23.2, 24.5, 25.8]) v(x, 0, s - 13.6, 0.3, 5.6, 0.2, TRUNK);
      v(14.9, 0.5, s, 0.4, 6, 5, DEEP); v(14.7, 0.5, s, 0.3, 4.8, 3.6, '#ffd873', 'glow');
      for (let i = 0; i < 26; i++) v(14.95, r(0.6, 8), s + r(-9, 9), 0.25, 0.8, 1.6, pick(STONE)); // 壁の石
    }
    // --- 目印4：積まれたコイン箱（左）
    {
      const s = 372, u = 4.2; for (let y = 0; y < 5; y++) for (let i = 0; i < 5 - y; i++) for (let j = 0; j < (y ? 1 : 2); j++) {
        const x = -(11.6 + (i + y * 0.5) * u + 1), z = s + j * u + (i % 2) * 0.5, c = (i + y + j) % 3 === 1 ? '#ff7fa8' : GOLD, d = c === GOLD ? GOLD2 : '#cf4f86';
        v(x, 0.5 + y * u, z, u - 0.12, u - 0.12, u - 0.12, c); for (const [a, b] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) v(x + a * u * 0.42, 0.5 + y * u + (b ? u * 0.84 : 0.05), z - u * 0.5, u * 0.14, u * 0.14, 0.25, d);
        put('coin', { x, y: 0.5 + y * u + u * 0.22, s: z - u * 0.52, w: u * 0.56, h: u * 0.56, d: 0.2, color: '#fffbe0', look: 'glow' });
        if (i === 0) put('coin', { x: x + u * 0.52, y: 0.5 + y * u + u * 0.22, s: z, w: u * 0.56, h: u * 0.56, d: 0.2, color: '#fffbe0', look: 'glow', rot: [0, Math.PI / 2, 0] });
      }
    }
    // --- 目印5：四角いぷるぷる（左 132・右 436）。体は live で跳ねる。ここは台
    for (const [side, s] of [[-1, 132], [1, 436]]) { v(side * 17, 0, s, 13, 1.6, 13, SOIL[2]); v(side * 17, 1.6, s, 13.3, 0.7, 13.3, GRASS[2]); }

    // --- 道をまたぐ物（いちばん低い所で 7.8 m）
    const legs = (s, h, c) => { for (const side of [-1, 1]) for (let y = 0; y < h; y += 2) v(side * (ROAD + 1.9), y, s, 2, 2, 2, (y / 2) % 2 ? c[0] : c[1]); };
    { const s = 58; legs(s, 10, [SOIL[2], '#6f7cd0']); for (let i = 0; i < 11; i++) v(-10 + i * 2, 10, s, 2, 1.4, 2, i % 2 ? GRASS[0] : EDGE, undefined, 'box'); // 命のハート3つ
      for (const [x, c] of [[-5.4, '#ff4f7b'], [0, '#ff4f7b'], [5.4, '#7a6aa8']]) { put('heart', { x, y: 11.6, s, w: 4.6, h: 4, d: 1.2, color: c, look: 'glow' }); if (c !== '#7a6aa8') v(x - 1.3, 14, s - 0.7, 0.66, 0.66, 0.2, '#ffe3ea', 'glow'); } }
    { const s = 248; for (let i = 0; i < 7; i++) { const x = -9 + i * 3, y = 8.4 + [0, 0, 1, 2, 1, 0, 0][i] * 1.2, coin = i % 2; v(x, y, s, 2.7, 2.7, 2.7, coin ? GOLD : '#a78bff', undefined, 'box'); if (coin) put('coin', { x, y: y + 0.55, s: s - 1.4, w: 1.6, h: 1.6, d: 0.15, color: '#fffbe0', look: 'glow' }); else for (const [a, b] of [[-0.7, 0.4], [0.5, 1.5]]) v(x + a, y + b, s - 1.4, 1, 0.7, 0.12, '#c9b6ff'); } }
    { const s = 410; legs(s, 10, [LEAF[1], LEAF[0]]); for (let i = 0; i < 13; i++) v(-12 + i * 2, 10 + (i % 2) * 0.01, s, 2, 1.5, 4, i % 2 ? '#8d6ad6' : '#a78bff', undefined, 'box'); for (let i = 0; i < 6; i++) v(-10 + i * 4, 11.5, s - 1.6, 0.6, 1.5, 0.6, '#f6ecff'); v(0, 13, s - 1.6, 24, 0.5, 0.6, '#f6ecff', undefined, 'box'); tree(-10, 11.5, s + 0.6, 0.8); tree(10, 11.5, s + 0.6, 0.95); }
  },

  // 動く物：道ぎわで回るコインと、台の上で跳ねる四角いぷるぷる
  live({ THREE, root, ROAD, LOOP, calm }) {
    const k = calm ? 0.35 : 1, N = 20, STEP = 10, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
    const coins = new THREE.InstancedMesh(pixels(['.###.', '#####', '##.##', '#####', '.###.']).scale(1.3, 1.3, 0.3), new THREE.MeshBasicMaterial({ color: '#ffe27a' }), N * 2); coins.frustumCulled = false; root.add(coins);
    const at = (s, dist) => { let d = (((s - dist) % LOOP) + LOOP) % LOOP; if (d > LOOP - 30) d -= LOOP; return -d; };
    // ぷるぷる：すき通らない箱と、四角い目・口
    const jelly = (x, s, body, top) => {
      const g = new THREE.Group(), lam = (c) => new THREE.MeshLambertMaterial({ color: c }), add = (w, h, d, c, X, Y, Z, basic) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), basic ? new THREE.MeshBasicMaterial({ color: c }) : lam(c)); o.position.set(X, Y, Z); g.add(o); };
      add(8, 6.4, 7.4, body, 0, 3.2, 0); add(6.6, 0.7, 6, top, 0, 6.7, 0);
      for (const a of [-1, 1]) { add(1.7, 2, 0.3, '#ffffff', a * 1.9, 4, 3.8, 1); add(0.9, 1.2, 0.3, '#2a2154', a * 1.9 - Math.sign(x) * 0.35, 3.8, 3.95, 1); add(1.1, 0.5, 0.2, '#ff8fb0', a * 3, 2.3, 3.8, 1); }
      add(1.9, 1, 0.3, '#5a1f4a', 0, 2.1, 3.8, 1); add(0.8, 0.45, 0.35, '#ffffff', 0.3, 2.4, 3.85, 1);
      root.add(g); return { g, x, s };
    };
    const jellies = [jelly(-17, 132, '#8fe36a', '#b9f28f'), jelly(17, 436, '#6fd0ff', '#a8e8ff')];
    // 溶岩の滝を落ちるかたまり
    const drops = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 1.5, 0.9), new THREE.MeshBasicMaterial({ color: '#fff0b0' }), 18); drops.frustumCulled = false; root.add(drops);
    return (time, dist) => {
      const lz = at(116, dist); for (let i = 0; i < 18; i++) { const f = (time * 0.42 * k + i * 0.381) % 1; drops.setMatrixAt(i, m.makeTranslation(12.2, 15.5 - f * 15, lz + 5.6 - (i % 7) * 2 + ((i * 5) % 3 - 1) * 0.4)); } drops.instanceMatrix.needsUpdate = true;
      const first = Math.ceil((dist - 15) / STEP);
      for (let i = 0; i < N; i++) for (const side of [0, 1]) {
        const n = first + i, z = dist - n * STEP;
        e.set(0, time * 2.6 * k + n * 0.6, 0); coins.setMatrixAt(i * 2 + side, m.compose(p.set((side * 2 - 1) * (ROAD + 0.45), 3.3 + Math.sin(time * 2.4 + n * 0.8) * 0.22 * k, z), q.setFromEuler(e), sc.setScalar(1)));
      }
      coins.instanceMatrix.needsUpdate = true;
      for (const { g, x, s } of jellies) {
        const z = at(s, dist), hop = Math.abs(Math.sin(time * 3 + s)), sq = 1 - 0.2 * k * (1 - hop) ** 3; g.visible = z > -190; g.position.set(x, 2.3 + hop * 2.6 * k, z); g.scale.set(2 - sq, sq, 2 - sq); g.rotation.y = -Math.sign(x) * 0.5;
      }
    };
  },

  // 遠景：霧にとける、低い段々の山
  far({ far }) {
    const mix = (t) => new THREE.Color(HAZE).lerp(new THREE.Color('#6f7fc8'), t);
    for (const [x, w, h, z, t] of [[-150, 70, 26, -290, 0.35], [-100, 46, 18, -285, 0.45], [-62, 40, 11, -280, 0.3], [-20, 50, 7, -290, 0.2], [30, 44, 8, -286, 0.28], [72, 44, 13, -284, 0.4], [112, 50, 20, -288, 0.45], [160, 60, 28, -292, 0.35]]) {
      const g = [0, 1, 2].map((i) => new THREE.BoxGeometry(w * (1 - i * 0.28), h / 3, 4).translate(0, h / 6 + i * h / 3, 0)); far(mergeGeometries(g), { color: mix(t), x, y: -1, z });
      far(new THREE.BoxGeometry(w * 0.45, 1.4, 4.2), { color: '#ffb4a2', x, y: h - 1, z: z + 0.2 });
    }
  },
};
