import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// スマホの中・ダンス動画：光る床、スピーカーの塔、リングライト、ミラーボール。マゼンタ・シアン・黄
const HAZE = '#d455a8';
const PINK = '#ff3fa4', CYAN = '#35e6ff', GOLD = '#ffe14a', INK = '#2a2358', INK2 = '#3a3178', INK3 = '#51459a', PALE = '#fff0fb';
const HUES = [PINK, CYAN, GOLD];
const FLOOR = { from: 7.2, cols: 4, w: 2.1, step: 2.5 }; // 光る床：道ぎわから外へ4列
const box = (w, h, d, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);
const arc = (R, t, from, to, n, depth = 1) => mergeGeometries(Array.from({ length: n }, (_, i) => { const a = from + (to - from) * (i + 0.5) / n, l = Math.abs(to - from) / n * R * 1.03; return new THREE.BoxGeometry(t, l, depth).rotateZ(a).translate(Math.cos(a) * R, Math.sin(a) * R, 0); }));

export const danceVideo = {
  id: 'tube-dance', name: 'スマホの中・ダンス', dark: true,
  sky: [[0, HAZE], [0.05, HAZE], [0.13, '#a53f9c'], [0.23, '#5f3480'], [0.36, '#3b2f5c'], [0.6, '#221c3d'], [1, '#141129']],
  fog: [HAZE, 70, 172],
  road: { ground: '#2b2458', asphalt: '#4b4f90', line: '#eef0ff', center: '#cfcfd8' },
  light: { hemi: ['#f3ecff', '#a884cc', 2.1], sun: ['#ffe9f6', 1.9, [-13, 28, 6]] },
  traffic: '#ffd84f',

  build({ put, shape, rnd, LOOP, ROAD }) {
    const r = (a, b) => a + (b - a) * rnd(), pick = (l) => l[Math.floor(rnd() * l.length)];
    const b = (x, y, s, w, h, d, color, look) => put('box', { x, y, s, w, h, d, color, look });
    // 手前を向いた円：スピーカーの輪・まん中
    shape('hoop', new THREE.RingGeometry(0.38, 0.5, 14)); shape('dish', new THREE.CircleGeometry(0.4, 12)); shape('cone8', new THREE.ConeGeometry(0.5, 1, 8, 1, true).translate(0, -0.5, 0));
    shape('ring', arc(0.47, 0.06, 0, Math.PI * 2, 28, 1)); shape('band', arc(0.5, 0.075, 0, Math.PI, 20, 1)); shape('bandIn', arc(0.455, 0.03, 0.1, Math.PI - 0.1, 18, 1));
    const ringAt = (kind, x, y, s, w, color, look, rot) => put(kind, { x, y, s, w, h: w, d: 1, color, look, rot });

    // --- 道のふち：光る線を 5 m ごとに色替え、10 m ごとに短い灯り
    for (const side of [-1, 1]) {
      for (let i = 0; i < LOOP / 5; i++) { b(side * (ROAD + 0.35), 0, i * 5 + 2.5, 0.7, 0.32, 5, INK2); b(side * (ROAD + 0.32), 0.32, i * 5 + 2.5, 0.34, 0.12, 4.2, HUES[i % 2], 'glow'); }
      for (let s = 5, i = 0; s < LOOP; s += 10, i++) { b(side * (ROAD + 0.75), 0, s, 0.4, 1.5, 0.4, INK); b(side * (ROAD + 0.75), 1.5, s, 0.55, 1.1, 0.55, HUES[(i + (side > 0 ? 1 : 0)) % 3], 'glow'); }
      // 観客の段
      for (let i = 0; i < 4; i++) b(side * (20 + i * 5), 0, LOOP / 8 + i * LOOP / 4, 9, 0.01, LOOP / 4, INK);
      for (let s = 10; s < LOOP; s += 20) { b(side * 21.5, 0, s, 7, 1.6, 20, INK); b(side * 18.1, 1.35, s, 0.2, 0.2, 19, side > 0 ? CYAN : PINK, 'glow'); b(side * 29, 0, s, 8, 3.6, 20, INK2); b(side * 25.1, 3.3, s, 0.2, 0.2, 19, GOLD, 'glow'); }
    }

    // --- スピーカーの塔。円は道の手前を向く
    const speaker = (x, y, s, w, h, hue, two) => {
      b(x, y, s, w, h - 0.15, w * 0.8, INK3); b(x, y + 0.25, s - w * 0.4, w * 0.92, h - 0.65, 0.1, INK);
      const f = s - w * 0.4 - 0.12, big = Math.min(w * 0.86, h * 0.86), hoop = (cx, cy, d) => { ringAt('hoop', cx, cy, f, d, hue, 'glow'); ringAt('dish', cx, cy, f, d * 0.92, '#6a5cc0', 'glow'); ringAt('dish', cx, cy, f - 0.06, d * 0.4, PALE, 'glow'); };
      if (two) { hoop(x - w * 0.24, y + h * 0.5, w * 0.44); hoop(x + w * 0.24, y + h * 0.5, w * 0.44); } else hoop(x, y + h * 0.5, big);
      // 道に向いた側にも円
      const side = Math.sign(x), px = x - side * (w / 2 + 0.1), rot = [0, -side * Math.PI / 2, 0], d = Math.min(w * 0.7, h * 0.8); ringAt('hoop', px, y + h * 0.5, s, d, hue, 'glow', rot); ringAt('dish', px, y + h * 0.5, s, d * 0.92, '#6a5cc0', 'glow', rot); ringAt('dish', px - side * 0.06, y + h * 0.5, s, d * 0.4, PALE, 'glow', rot);
    };
    const tower = (side, s, k, i) => { const x = side * (17.2 + k), w = 5.4 * k, hue = HUES[i % 3]; speaker(x, 0, s, w, 5.4 * k, hue); speaker(x, 5.4 * k, s, w, 2.8 * k, HUES[(i + 1) % 3], true); speaker(x, 8.2 * k, s, w, 5.2 * k, hue); if (i % 2) speaker(x, 13.4 * k, s, w * 0.8, 3 * k, HUES[(i + 2) % 3], true); };
    const BUSY = [[1, 140, 172], [-1, 256, 296], [-1, 60, 82], [1, 330, 352], [-1, 400, 428], [1, 400, 428]];
    for (const side of [-1, 1]) for (let s = side < 0 ? 12 : 26, i = side < 0 ? 0 : 1; s < LOOP; s += 28, i++) if (!BUSY.some(([q, a, z]) => q === side && s + 4 > a && s - 4 < z)) tower(side, s, r(0.95, 1.25), i);

    // --- 道をまたぐ照明の骨組み。いちばん低い所で 10.5 m
    const truss = (s, i) => {
      for (const side of [-1, 1]) { for (const d of [-0.5, 0.5]) b(side * 15 + d, 0, s, 0.22, 11.6, 0.22, '#8d82d6'); for (let y = 0.6; y < 11; y += 1.5) put('box', { x: side * 15, y, s, w: 1.4, h: 0.14, d: 0.14, color: '#8d82d6', rot: [0, 0, (y / 1.5 | 0) % 2 ? 0.75 : -0.75] }); }
      for (const y of [10.6, 11.6]) b(0, y, s, 31, 0.22, 0.22, '#8d82d6');
      for (let x = -14; x < 15; x += 2) put('box', { x, y: 11.05, s, w: 1.9, h: 0.14, d: 0.14, color: '#8d82d6', rot: [0, 0, (x / 2) % 2 ? 0.5 : -0.5] });
      for (const x of [-12, -9.4, 9.4, 12]) { const hue = HUES[(i + (x > 0 ? 1 : 0)) % 3], t = Math.sign(x) * 0.16; b(x, 9.8, s, 0.9, 0.9, 0.9, INK3); b(x, 9.65, s, 0.7, 0.16, 0.7, PALE, 'glow'); put('cone8', { x, y: 9.8, s, w: 3.6, h: 9.8, d: 3.6, color: new THREE.Color(hue).multiplyScalar(0.2), look: 'add', rot: [0, 0, t] }); }
    };
    [36, 108, 192, 312, 372, 456].forEach(truss);

    // --- 目印：くぐり抜ける巨大なリングライト
    for (const s of [228]) { ringAt('ring', 0, 5, s, 27, PALE, 'glow'); ringAt('ring', 0, 5, s + 0.8, 28.4, '#ffb9e2', 'glow'); ringAt('ring', 0, 5, s + 1.6, 30.4, INK3); }
    // --- 目印：三脚に立つリングライトとスマホ（撮影中）
    const filming = (side, s, k) => {
      const x = side * 18 * (k > 1 ? 1.1 : 1), y = 12 * k; for (const a of [-1, 0, 1]) put('box', { x: x + a * 2.1 * k, y: 0, s: s + (a ? 0 : 2), w: 0.5 * k, h: 7.4 * k, d: 0.5 * k, color: INK3, rot: [0, 0, a * 0.3] });
      b(x, 6 * k, s, 0.7 * k, 2 * k, 0.7 * k, INK3); ringAt('ring', x, y, s - 0.4, 11.5 * k, PALE, 'glow'); ringAt('ring', x, y, s + 0.4, 12.2 * k, '#ffd0ea', 'glow');
      b(x, y - 3.7 * k, s, 4 * k, 7.4 * k, 0.6, '#1c1840'); b(x, y - 3.35 * k, s - 0.35, 3.5 * k, 6.7 * k, 0.1, '#6b46d8', 'glow'); b(x, y - 0.6 * k, s - 0.42, 0.9 * k, 2 * k, 0.1, PALE, 'glow'); b(x, y + 1.5 * k, s - 0.42, 0.8 * k, 0.8 * k, 0.1, PALE, 'glow'); // 画面の中の人
      for (const a of [-1, 1]) { put('box', { x: x + a * 0.55 * k, y: y + 1.1 * k, s: s - 0.42, w: 0.3 * k, h: 1.6 * k, d: 0.1, color: PALE, look: 'glow', rot: [0, 0, -a * 0.7] }); put('box', { x: x + a * 0.3 * k, y: y - 2.3 * k, s: s - 0.42, w: 0.34 * k, h: 1.9 * k, d: 0.1, color: PALE, look: 'glow', rot: [0, 0, a * 0.28] }); }
      b(x + 1.2 * k, y + 2.5 * k, s - 0.42, 0.45 * k, 0.45 * k, 0.1, '#ff4a5e', 'blink');
    };
    filming(1, 158, 1.35); filming(-1, 72, 1.05); filming(1, 342, 1.05);
    // --- 目印：大画面の舞台（左）。踊る巨大な影と、音の棒
    {
      const s = 278, x = -23; b(x, 0, s, 24, 2.4, 14, INK3); b(x, 2.1, s - 7.1, 24, 0.3, 0.2, CYAN, 'glow'); b(x, 2.4, s + 4, 23, 16, 0.8, INK); b(x, 3, s + 3.5, 21.6, 14.6, 0.2, '#ff62b4', 'glow');
      [3, 6, 9, 5, 11, 7, 12, 8, 10, 5, 7, 4].forEach((h, i) => b(x - 9.6 + i * 1.75, 3, s + 3.3, 1.2, h, 0.1, i % 2 ? '#ff93cf' : '#ffb0dc', 'glow'));
      const limb = (X, Y, w, h, a) => put('box', { x: x + X, y: Y, s: s + 1, w, h, d: 1.2, color: '#241a56', rot: [0, 0, a] }); // 手を上げて踊る人
      limb(0, 8, 3, 4.6, -0.1); limb(0.7, 13, 2.1, 2.2, -0.2); limb(-1.1, 2.6, 1.2, 6, 0.24); limb(1.2, 2.6, 1.2, 6, -0.3); limb(1.6, 11.6, 0.95, 4.2, -0.9); limb(-1.2, 11.4, 0.95, 4.4, 0.75); b(x - 4.6, 14.2, s + 1, 1.2, 1.2, 1.2, '#241a56');
      for (const a of [-1, 1]) speaker(x + a * 14.4, 0, s - 3, 5, 7, a < 0 ? GOLD : CYAN);
    }
    // --- 目印：道をまたぐ巨大なヘッドホン
    {
      const s = 414; put('band', { x: 0, y: 6, s, w: 25, h: 21, d: 3.4, color: PINK }); put('bandIn', { x: 0, y: 6, s: s - 0.1, w: 25, h: 21, d: 3.8, color: PALE });
      for (const side of [-1, 1]) { put('cylinder', { x: side * 13.8, y: 5.2, s, w: 10, h: 3, d: 10, color: PINK, rot: [0, 0, side * -Math.PI / 2] }); put('cylinder', { x: side * 12.2, y: 5.2, s, w: 9, h: 2, d: 9, color: INK2, rot: [0, 0, side * -Math.PI / 2] }); put('cylinder', { x: side * 16.8, y: 5.2, s, w: 6, h: 0.5, d: 6, color: CYAN, look: 'glow', rot: [0, 0, side * -Math.PI / 2] }); }
    }
    // --- 奥のビルのような鏡の柱
    for (const side of [-1, 1]) for (let s = 14; s < LOOP; s += 34) { const h = r(14, 24), x = side * r(40, 50); b(x, 0, s, 9, h, 9, INK3); for (let y = 2; y < h - 1; y += 2.6) b(x, y, s - 4.6, 7.6, 0.9, 0.1, HUES[(y / 2.6 | 0) % 3], 'glow'); }
  },

  // 動く物：光る床の波、観客の波、ミラーボール、レーザー、紙吹雪
  live({ THREE, root, ROAD, LOOP, rnd, calm }) {
    const slow = calm ? 0.3 : 1, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    const inst = (g, mat, n) => { const o = new THREE.InstancedMesh(g, mat, n); o.frustumCulled = false; root.add(o); return o; };
    const hues = HUES.map((h) => new THREE.Color(h)), dim = new THREE.Color('#4a2f86'), dark = new THREE.Color('#231a52');
    // 床
    const ROWS = 74, tiles = inst(new THREE.PlaneGeometry(FLOOR.w, FLOOR.step - 0.32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial(), ROWS * FLOOR.cols * 2);
    // 観客：胴・頭・上げた腕。手にはペンライト
    const lean = (g) => { const i = [...g.index.array]; g.setIndex([...i.slice(0, 18), ...i.slice(24, 30)]); return g; }; // 底と奥の面を抜く
    const body = mergeGeometries([box(0.95, 1.5, 0.6, 0, 0.75), box(0.58, 0.62, 0.56, 0, 1.86), box(0.24, 1.3, 0.26, 0, 0, 0).rotateZ(-0.35).translate(0.72, 1.95, 0), box(0.24, 1.3, 0.26, 0, 0, 0).rotateZ(0.35).translate(-0.72, 1.95, 0)].map(lean)), stick = lean(box(0.17, 1, 0.17, 0, 0.5)).rotateZ(-0.3).translate(0.95, 2.5, 0);
    const GAP = 2.3, SEATS = 71, LINES = [[15.6, 0, 1.15], [20.4, 1.6, 1.3], [27.4, 3.6, 1.5]], fans = inst(body, new THREE.MeshLambertMaterial(), SEATS * LINES.length * 2), sticks = inst(stick, new THREE.MeshBasicMaterial(), fans.count);
    // ミラーボール：面ごとに明るさの違う、角ばった玉
    const ballGeo = new THREE.SphereGeometry(1, 14, 9).toNonIndexed(), tone = [], MIX = ['#ffffff', '#bfeaff', '#8f86d8', '#ff9ed6', '#6a5cc0', '#fff2a8', '#d7d2ff'].map((h) => new THREE.Color(h));
    { const n = ballGeo.attributes.position.count / 3; let k = 0; for (let i = 0; i < n; i++) { if (i % 2 === 0 || i < 14) k = Math.floor(rnd() * MIX.length); for (let j = 0; j < 3; j++) tone.push(MIX[k].r, MIX[k].g, MIX[k].b); } ballGeo.setAttribute('color', new THREE.Float32BufferAttribute(tone, 3)); }
    const ballMat = new THREE.MeshBasicMaterial({ vertexColors: true }), cord = new THREE.MeshBasicMaterial({ color: '#8d82d6' });
    const balls = [[-11, 13.4, 36, 2.2], [-13, 15.4, 108, 3], [11, 13.4, 192, 2.2], [13, 15.4, 312, 3], [-11, 13.4, 372, 2.2], [11, 13.4, 456, 2.2]].map(([x, y, s, R]) => { const g = new THREE.Group(), o = new THREE.Mesh(ballGeo, ballMat); o.scale.setScalar(R); g.add(o); const l = new THREE.Mesh(box(0.12, 2, 0.12), cord); l.position.y = -R - 0.4; if (y < 15) g.add(l); else { l.position.y = -R - 1.2; g.add(l); } root.add(g); return { g, o, x, y, s }; });
    // レーザー：地平線の左右から扇に開く光の帯。まん中の空（顔）には入れない
    const beam = new THREE.PlaneGeometry(1, 1).translate(0, 0.5, 0), laserMat = new THREE.MeshBasicMaterial({ blending: THREE.AdditiveBlending, transparent: true, opacity: 0.5, depthWrite: false, fog: false, side: THREE.DoubleSide }), lasers = inst(beam, laserMat, 16);
    for (let i = 0; i < 16; i++) lasers.setColorAt(i, hues[i % 3]);
    // 紙吹雪：道の上は 7.6 m より高い所だけ
    const BITS = 170, bits = inst(new THREE.PlaneGeometry(0.34, 0.5), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), BITS), seeds = Array.from({ length: BITS }, (_, i) => { const over = i % 5 === 0, x = over ? (rnd() * 2 - 1) * 6 : (rnd() < 0.5 ? -1 : 1) * (7.4 + rnd() * 14); bits.setColorAt(i, c.set([PINK, CYAN, GOLD, '#ffffff', '#a98bff'][i % 5])); return { x, low: over ? 7.8 : 0.3, high: 15, s: rnd() * 100, v: 1.1 + rnd() * 1.4, a: rnd() * 6 }; });
    const mod = (a, n) => ((a % n) + n) % n;
    return (time, dist) => {
      const T = time * slow, beat = T * 2;
      let i = 0; const r0 = Math.floor((dist - 12) / FLOOR.step);
      for (let k = 0; k < ROWS; k++) for (const side of [-1, 1]) for (let j = 0; j < FLOOR.cols; j++) {
        const n = r0 + k, z = dist - (n + 0.5) * FLOOR.step, id = mod(n * 7 + j * 5 + (side > 0 ? 3 : 0), 11), w = 0.5 + 0.5 * Math.sin(beat * 1.6 - n * 0.55 + j * 0.9 * 1.2), lit = id < 7 ? w * w * (3 - 2 * w) : 0, tone = mod(n * 3 + j * (side > 0 ? 1 : 2), 5);
        tiles.setMatrixAt(i, m.makeTranslation(side * (FLOOR.from + 0.45 + (j + 0.5) * (FLOOR.w + 0.16)), 0.05, z)); tiles.setColorAt(i++, c.copy(id % 2 ? dim : dark).lerp(hues[tone > 3 ? 2 : tone % 2], tone > 3 ? lit * lit : 0.08 + 0.92 * lit));
      }
      tiles.instanceMatrix.needsUpdate = tiles.instanceColor.needsUpdate = true;
      i = 0; const f0 = Math.floor((dist - 12) / GAP);
      for (let k = 0; k < SEATS; k++) for (const side of [-1, 1]) for (let l = 0; l < LINES.length; l++) {
        const n = f0 + k, [x, y, size] = LINES[l], h = mod(Math.sin(n * 12.9 + l * 78.2 + side * 3) * 43758.5, 1), wave = Math.max(0, Math.sin(T * 3.2 - n * 0.32 + l * 0.5)), sway = Math.sin(beat * Math.PI * 0.5 + h) * 0.14;
        e.set(0, -side * 0.7, sway); m.compose(p.set(side * (x + h * 1.1), y - 0.35 + wave * 1.1 * slow, dist - (n + h * 0.5) * GAP), q.setFromEuler(e), sc.setScalar(size * (0.86 + h * 0.28)));
        fans.setMatrixAt(i, m); sticks.setMatrixAt(i, m); fans.setColorAt(i, c.set(l === 0 ? '#3b2c80' : l === 1 ? '#4c3a98' : '#6349ae')); sticks.setColorAt(i++, hues[mod(n + l, 3)]);
      }
      fans.instanceMatrix.needsUpdate = sticks.instanceMatrix.needsUpdate = fans.instanceColor.needsUpdate = sticks.instanceColor.needsUpdate = true;
      for (const { g, o, x, y, s } of balls) { let d = mod(s - dist, LOOP); if (d > LOOP - 30) d -= LOOP; g.visible = d < 185; g.position.set(x, y, -d); o.rotation.y = T * 0.9 + s; }
      for (let n = 0; n < 16; n++) { const side = n % 2 ? 1 : -1, k = n >> 1, a = 0.62 + k * 0.115 + Math.sin(T * 0.7 + k * 0.5) * 0.1; e.set(0, 0, -side * a); lasers.setMatrixAt(n, m.compose(p.set(side * 78, 0, -205), q.setFromEuler(e), sc.set(1.5, 190, 1))); }
      lasers.instanceMatrix.needsUpdate = true;
      seeds.forEach((b, n) => { const y = b.low + mod(b.a * 3 - T * b.v, b.high - b.low); e.set(T * 2 + b.a, T * 1.3 + n, b.a); bits.setMatrixAt(n, m.compose(p.set(b.x + Math.sin(T + b.a) * 0.4, y, 6 - mod(b.s - dist, 100)), q.setFromEuler(e), sc.setScalar(1))); });
      bits.instanceMatrix.needsUpdate = true;
    };
  },

  // 遠景：霧の中の低い観客席と、舞台の灯り
  far({ far }) {
    const mix = (t) => new THREE.Color(HAZE).lerp(new THREE.Color('#4a2f86'), t);
    for (const [w, h, z, t] of [[420, 9, -300, 0.35], [420, 5.4, -294, 0.6]]) far(mergeGeometries(Array.from({ length: 60 }, (_, i) => new THREE.CircleGeometry(4.6, 7).scale(1, 1.1, 1).translate((i - 29.5) * (w / 60), h + Math.sin(i * 1.7) * 1.4 - 3, 0)).concat(new THREE.PlaneGeometry(w, h * 2).translate(0, -2, 0))), { color: mix(t), z });
    far(mergeGeometries(Array.from({ length: 22 }, (_, i) => new THREE.CircleGeometry(1.5, 6).translate((i - 10.5) * 15, 12 + (i % 2) * 3, 0))), { color: '#ffe9f6', z: -303, opacity: 0.8 });
  },
};
