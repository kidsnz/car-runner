import * as THREE from 'three';
import { builder, paintMaterial } from '../builder.js';
import { ball, box, disc, loft, stroke, tube } from './kid.js';
import { appear, clamp, ease, halos, hash, mix, troupe } from './night-jintai.js';

// 七不思議「夜に走る二宮金次郎」：薪を背負い、本から目を離さずに、ズシンズシンと走ってくる銅像。ルールは school-run.js（sets の kind が kinjiro）。
// 合図（o.slide.at）の少し前に足が空回りし、本を読んだままよろけて、隣の車線へずれる。体がどれだけ傾いても、頭と本だけは水平。
const { sin, cos, abs, max, min, atan2, exp, PI } = Math, TAU = PI * 2;
const HIP = 0.82, LEG = 0.34, SHIN = 0.34, ARM = 0.3, FORE = 0.3, NECK = 0.68, SH = 0.56, SOLE = 0.14; // SOLE = 足に付いてきた台座のかけらの厚さ
const STEP = TAU * 1.9, LOGS = 7; // 足の回転（1秒に 3.8 歩）・薪の数
const GREEN = '#5d9684', DEEP = '#3f6f63', PALE = '#8fc4ac', BRASS = '#c8964f', DARK = '#27443f', AMBER = '#ffb638', PAPER = '#ffe9b0', STONE = '#8d919c', STONE2 = '#6c707d';
const patina = (seed, a = GREEN, b = DEEP, c = PALE) => (f) => { const r = hash(f >> 1, seed); return r < 0.5 ? a : r < 0.82 ? b : r < 0.95 ? c : BRASS; }; // 青銅のさび色のむら
const cast = (seed, a, b, c) => { const p = patina(seed, a, b, c); return (i, k) => p((i * 8 + k) * 2); };

function statue(part) {
  part('root', null, [0, 0, 0]);
  part('plinth', 'root', [0, 0, 0], (b) => { // 校庭の台座。吹き飛ばされて着地した所にだけ出る
    loft(b(), cast(3, STONE, STONE2, '#a9adb8'), [[0, 1.3, 1.3], [0.16, 1.3, 1.3], [0.18, 1.08, 1.08], [0.6, 1.0, 1.0], [0.62, 1.16, 1.16], [0.74, 1.16, 1.16]], 0.06);
    box(b(0.35), BRASS, 0.6, 0.26, 0.03, 0, 0.38, 0.53); for (const x of [-0.15, 0, 0.15]) box(b(), DARK, 0.08, 0.14, 0.02, x, 0.38, 0.55);
  });
  part('hips', 'root', [0, HIP, 0], (b) => { loft(b(), cast(5), [[-0.16, 0.6, 0.46], [0.0, 0.56, 0.42], [0.1, 0.5, 0.38]]); box(b(), BRASS, 0.54, 0.09, 0.42, 0, 0.1, 0); box(b(), BRASS, 0.13, 0.2, 0.05, 0.12, 0.02, 0.22, [0, 0, 0.15]); });
  part('torso', 'hips', [0, 0.1, 0], (b) => {
    loft(b(), cast(7), [[0, 0.5, 0.38], [0.3, 0.6, 0.44], [0.56, 0.66, 0.42], [0.68, 0.34, 0.28]]);
    for (const s of [-1, 1]) { box(b(), PALE, 0.085, 0.5, 0.03, s * 0.1, 0.44, 0.225, [-0.05, 0, s * 0.42]); box(b(), BRASS, 0.09, 0.62, 0.05, s * 0.24, 0.36, 0.215, [0.04, 0, 0]); } // えり・背負いひも
    tube(b(), GREEN, 0.1, 0.1, 0.62, NECK + 0.06);
  });
  part('head', 'torso', [0, NECK, 0.02], (b) => {
    const face = cast(9, '#6fa893', GREEN, PALE);
    loft(b(), face, [[0, 0.44, 0.42, 0.01], [0.12, 0.68, 0.62, 0], [0.4, 0.74, 0.68, 0], [0.58, 0.62, 0.58, -0.02], [0.66, 0.34, 0.34, -0.03]], 0.26);
    loft(b(0.28), (i, k) => (k === 7 || k === 5 || k === 6 ? '#d79a4a' : '#7d8f63'), [[0.02, 0.36, 0.12, 0.2], [0.12, 0.56, 0.14, 0.27], [0.2, 0.58, 0.08, 0.31]], 0.3); // 本の灯りが、あごとほほに下から当たる
    loft(b(), cast(11, DARK, '#1e3733', '#3d6259'), [[0.3, 0.68, 0.4, -0.2], [0.46, 0.8, 0.66, -0.06], [0.6, 0.7, 0.62, -0.04], [0.7, 0.36, 0.36, -0.05]], 0.26); // 髪
    ball(b(), DARK, 0, 0.73, -0.1, 0.1, 0.08, 0.1, [6, 4]); loft(b(), DARK, [[-0.14, 0.1, 0.1], [0.14, 0.15, 0.13]]); box(b(), '#335850', 0.11, 0.09, 0.3, 0, 0.79, -0.04, [-0.25, 0, 0]); // まげ
    for (const s of [-1, 1]) { ball(b(), GREEN, s * 0.385, 0.27, 0, 0.06, 0.1, 0.07, [5, 4]); box(b(), DARK, 0.19, 0.05, 0.05, s * 0.17, 0.43, 0.335, [0, 0, s * 0.08]); }
    box(b(), PALE, 0.08, 0.1, 0.09, 0, 0.22, 0.36); stroke(b(), '#1e3733', [[-0.07, 0.115], [0, 0.1], [0.07, 0.115]], 0.03, 0.352);
  });
  part('down', 'head', [0, 0.3, 0.335], (b) => { for (const s of [-1, 1]) { disc(b(), DARK, s * 0.17, 0, 0, 0.115, 0.1, 0.012, 1, 8); box(b(1), AMBER, 0.19, 0.05, 0.02, s * 0.17, -0.045, 0.018); box(b(), GREEN, 0.21, 0.075, 0.03, s * 0.17, 0.02, 0.018); } }); // 本を読む目：まぶたの下だけ光る
  part('up', 'head', [0, 0.31, 0.345], (b) => { for (const s of [-1, 1]) { disc(b(1), '#ffe27a', s * 0.17, 0, 0, 0.125, 0.135, 0.03, 1, 9); disc(b(1), '#ff7a1c', s * 0.17, 0, 0.03, 0.075, 0.085, 0.012, 1, 7); disc(b(), '#1c0f0a', s * 0.17, 0, 0.042, 0.04, 0.05, 0.01, 1, 6); } }); // ちらっと上げた目
  // 本：ページは読む人のほうを向く。ふちから灯りがもれる
  part('book', 'torso', [0, 0.36, 0.46], (b) => { for (const s of [-1, 1]) {
    box(b(), cast(13, '#3f6f8a', '#345d75', '#5c8ea8'), 0.27, 0.37, 0.025, s * 0.135, 0, 0.035, [0, s * 0.16, 0]); box(b(0.95), PAPER, 0.265, 0.385, 0.035, s * 0.137, 0.01, 0.0, [0, s * 0.16, 0]);
    for (let i = 0; i < 4; i++) box(b(), '#8a5a2a', 0.016, 0.26 - (i % 3) * 0.03, 0.006, s * (0.05 + i * 0.053), 0.015, -0.028 + i * 0.008 * -1, [0, s * 0.16, 0]); }
    box(b(0.6), AMBER, 0.09, 0.2, 0.012, 0.16, 0.06, 0.072, [0, 0.16, 0]); });
  part('leaf', 'book', [0, 0.01, -0.03], (b) => box(b(1), '#fff6d8', 0.25, 0.36, 0.008, 0.125, 0, 0));
  // 背負子と薪
  part('pack', 'torso', [0, 0.34, -0.3], (b) => { for (const s of [-1, 1]) box(b(), BRASS, 0.06, 1.0, 0.06, s * 0.26, 0.06, 0.06); for (const y of [-0.3, 0.1]) box(b(), BRASS, 0.6, 0.06, 0.06, 0, y, 0.06); box(b(), BRASS, 0.66, 0.06, 0.34, 0, -0.36, -0.1); for (const y of [-0.08, 0.26]) box(b(), '#e3c389', 1.02, 0.06, 0.4, 0, y + 0.06, -0.12); });
  for (let i = 0; i < LOGS; i++) part('log' + i, 'pack', [[-0.42, -0.2, 0.02, 0.22, 0.43, -0.3, 0.32][i], [0.3, 0.44, 0.5, 0.42, 0.28, 0.2, 0.22][i], [-0.06, -0.08, -0.06, -0.08, -0.06, -0.25, -0.25][i]], (b) => {
    b().add(new THREE.CylinderGeometry(0.11, 0.125, 1.08, 6), patina(20 + i, '#9c7546', '#7c5a38', '#bb9160'), [0, 0, 0], [0, i, 0]); for (const s of [-1, 1]) b(0.45).add(new THREE.CylinderGeometry(0.09, 0.09, 0.02, 6), '#e6bd82', [0, s * 0.545, 0]);
  }, true);
  for (const s of [-1, 1]) {
    const n = s < 0 ? 'L' : 'R';
    part('arm' + n, 'torso', [s * 0.36, SH, 0.02], (b) => { b().add(new THREE.CylinderGeometry(0.1, 0.17, ARM + 0.08, 6), patina(31 + s), [0, -ARM / 2 + 0.02, 0]); });
    part('fore' + n, 'arm' + n, [0, -ARM, 0], (b) => { b().add(new THREE.CylinderGeometry(0.07, 0.06, FORE, 6), patina(35 + s), [0, -FORE / 2, 0]); ball(b(), PALE, 0, -FORE - 0.02, 0, 0.085, 0.09, 0.07, [6, 4]); });
    part('leg' + n, 'hips', [s * 0.16, -0.08, 0], (b) => b().add(new THREE.CylinderGeometry(0.15, 0.16, LEG + 0.04, 6), patina(41 + s), [0, -LEG / 2, 0]));
    part('shin' + n, 'leg' + n, [0, -LEG, 0], (b) => { b().add(new THREE.CylinderGeometry(0.09, 0.075, SHIN - 0.02, 6), patina(45 + s, PALE, GREEN, '#a9d6c0'), [0, -SHIN / 2 + 0.02, 0]); box(b(), BRASS, 0.17, 0.035, 0.17, 0, -0.14, 0); box(b(), GREEN, 0.18, 0.08, 0.32, 0, -SHIN + 0.02, 0.05); });
    part('slab' + n, 'shin' + n, [0, -SHIN - 0.02, 0.05], (b) => loft(b(), cast(51 + s, STONE, STONE2, '#b3b7c2'), [[-SOLE, 0.36, 0.44, 0, s * 0.03], [-0.07, 0.4, 0.5, 0, s * 0.03], [0, 0.33, 0.46]], 0.22)); // 台座のかけらを、げたのようにはいたまま
  }
}
/** 床のひび。黒い割れ目の奥が、少しだけ赤くのこる */
function crackShape() {
  const b = builder(), ink = new THREE.Color('#07080f'), hot = new THREE.Color('#b8561c');
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * TAU + hash(i, 61) * 0.6; let x = 0, z = 0, d = a, w = 0.085;
    for (let j = 0; j < 3; j++) { const l = 0.2 + hash(i * 3 + j, 62) * 0.26, X = x + cos(d) * l, Z = z + sin(d) * l, v = j === 2 ? 0 : w * 0.6, nx = -sin(d), nz = cos(d); b.quad(ink, [x + nx * w, 0, z + nz * w], [x - nx * w, 0, z - nz * w], [X - nx * v, 0, Z - nz * v], [X + nx * v, 0, Z + nz * v]); if (j < 2) b.quad(hot, [x + nx * w * 0.3, 0.006, z + nz * w * 0.3], [x - nx * w * 0.3, 0.006, z - nz * w * 0.3], [X - nx * v * 0.3, 0.006, Z - nz * v * 0.3], [X + nx * v * 0.3, 0.006, Z + nz * v * 0.3]); x = X; z = Z; w = v; d += (hash(i * 5 + j, 63) - 0.5) * 1.5; }
  }
  return b.done();
}
/** 小さい物をまとめて描く */
function swarm(scene, geo, mat, MAX) {
  const mesh = new THREE.InstancedMesh(geo, mat, MAX), m = new THREE.Matrix4(), P = new THREE.Vector3(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), E = new THREE.Euler(), C = new THREE.Color();
  mesh.setColorAt(0, C); mesh.frustumCulled = false; mesh.count = 0; scene.add(mesh);
  return {
    mesh, begin() { mesh.count = 0; }, flush() { mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true; mesh.visible = mesh.count > 0; },
    put(x, y, z, sx, sy, turn, color, k = 1) { const i = mesh.count; if (i >= MAX) return; mesh.count++; mesh.setMatrixAt(i, m.compose(P.set(x, y, z), Q.setFromEuler(E.set(0, turn, 0)), S.set(sx, sy, sx))); mesh.setColorAt(i, C.copy(color).multiplyScalar(k)); },
  };
}

const LAMP = new THREE.Color('#ffa02e'), DUST = new THREE.Color('#a79f9a'), SPARK = new THREE.Color('#ffc14a'), WHITE = new THREE.Color('#ffffff');
const FLY = 0.55; // 吹き飛ばされてから、台座に着地するまで

export function createKinjiroView(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const MAX = 20, T = troupe(root, MAX, statue, { rim: '#a8d8ff', rimPower: 0.42, glow: 0.36, keep: 0.45, roughness: 0.38, matte: 0.55 }), { J } = T, halo = halos(root, MAX * 6);
  const puff = builder(); puff.add(new THREE.IcosahedronGeometry(1, 0), '#ffffff', [0, 0, 0]);
  const dust = swarm(root, puff.done(), paintMaterial(0.3), 420), crack = swarm(root, crackShape(), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), 110);
  let overAt = -1, seed = 0, age = 0, way = 1;
  const fling = (b, i, P, E, S) => { // 薪だけが、ばらばらと飛ぶ
    if (!b.loose) return;
    const r = (k) => hash(seed * 29 + i, k), s = age, y = P.y + (3 + r(1) * 4.5) * s - 9 * s * s;
    P.x = clamp(P.x + (r(2) - 0.5) * 13 * s - way * 2 * s, -6.1, 6.1); P.z -= (r(3) * 14 - 2) * s; P.y = y > 0.12 ? y : 0.12 + min(0.5, (0.12 - y) * 0.4) * (1 - clamp(s - 0.6) * 2); E.set((r(4) - 0.5) * 24 * s, (r(5) - 0.5) * 10 * s, (r(6) - 0.5) * 24 * s); S.multiplyScalar(1 - ease((s - 1.0) / 0.25));
  };
  /** いまより前（時刻 t）の、横の位置 */
  const sideAt = (run, o, t) => { const s = o.slide; if (!s) return run.laneX(o.lane); const p = ease((t - s.at) / (s.end - s.at)); return mix(run.laneX(s.from), run.laneX(o.lane), p); };
  /** 本を両手で持つ。ページは 0.9 秒ごとにめくれ、右手が追いかける */
  function read(clock, fast = 1) {
    const c = (clock * fast) % 0.9, k = ease(c / 0.3), bx = J.book.p.x, by = 0.36 + J.book.p.y, bz = 0.46 + J.book.p.z;
    J.leaf.r.y = -0.16 + k * (PI + 0.32); if (k >= 1) J.leaf.s.setScalar(0);
    const lift = sin(PI * k); T.reach('armL', 'foreL', ARM, FORE, bx - 0.27, by - 0.1, bz); T.reach('armR', 'foreR', ARM, FORE, bx + 0.27 - 0.34 * k * lift, by - 0.1 + 0.16 * lift, bz - 0.06 * lift);
  }
  function pose(run, o, t, now, q, look, won) {
    T.rest(); const w = t * STEP + hash(o.id, 5) * TAU, s = o.slide, e = s ? t - s.at : -9, dir = s ? Math.sign(o.lane - s.from) : 0;
    const spin = ease((e + 0.42) / 0.16) * ease((0.1 - e) / 0.12), slip = ease((e + 0.02) / 0.12) * ease((0.62 - e) / 0.24), back = e > 0.5 ? sin(min(1, (e - 0.5) / 0.45) * PI) : 0;
    const a = spin > 0.02 ? w + spin * t * 26 : w, S = clamp(1.7 * sin(a), -1, 1), C = cos(a), u = (((w - PI / 2) / PI) % 1 + 1) % 1, hop = 4 * 0.2 * u * (1 - u), jolt = exp(-u * 8) * sin(u * 55) * 0.035; let low = 0;
    for (const [n, k] of [['L', 1], ['R', -1]]) { const f = -(0.15 + k * S * 0.85), g = 0.15 + 1.35 * max(0, k * C); J['leg' + n].r.set(f, 0, 0); J['shin' + n].r.x = g; low = max(low, LEG * cos(f) + SHIN * cos(f + g) + 0.02 + SOLE); }
    J.hips.p.y = low + 0.08 - HIP + hop * (1 - slip * 0.6) + jolt; J.hips.r.y = -S * 0.12; J.torso.r.set(0.2 + jolt, S * 0.16, 0); J.head.r.set(0.16, -S * 0.04, 0); J.book.r.set(0.62, 0, 0); J.pack.r.z = 0.05 * sin(a - 0.8); J.pack.p.y = 0.04 * max(0, sin(u * PI * 2));
    for (let i = 0; i < LOGS; i++) { J['log' + i].p.y = 0.05 * max(0, sin(u * PI * 2 - i * 0.5)); J['log' + i].r.z = 0.05 * sin(a + i * 2) - [-0.3, -0.12, 0.02, 0.14, 0.32, -0.2, 0.2][i]; }
    // 予備動作 → よろける → 立て直す。体は大きく傾くが、頭と本は水平のまま
    let roll = dir * spin * 0.3 - dir * slip * 0.62 * (0.85 + 0.15 * cos(e * 14)) + dir * back * 0.2;
    if (slip > 0 || spin > 0) { const up = dir > 0 ? 'L' : 'R', dn = dir > 0 ? 'R' : 'L'; J['leg' + up].r.z = -dir * slip * 1.0; J['shin' + up].r.x = mix(J['shin' + up].r.x, 0.5, slip); J['leg' + dn].r.x *= 1 - slip * 0.8; J['shin' + dn].r.x = mix(J['shin' + dn].r.x, 0.3, slip); J['leg' + dn].r.z = -roll * 0.5; J.pack.r.z += roll * 0.5; }
    J.head.r.z = -roll; J.head.p.x = -roll * 0.1; J.book.r.z = -roll * 0.9; J.book.p.x = -roll * 0.12;
    // 薪が1本、ぽろっと落ちる。気づかない
    const gone = t - (s ? s.at + 0.1 : o.tHit - 1.0); if (gone > 0 && !won) { const g = J.log2, y = 1.5 * gone - 7 * gone * gone; g.p.x += 0.5 * gone * (dir || 1); g.p.y += max(y, -1.05 + 0.18 * abs(sin(gone * 13)) * exp(-gone * 3)); g.p.z -= 9 * gone; g.r.set(gone * 9, 0, min(1, gone * 5) * 1.5); g.s.setScalar(1 - ease((gone - 1.1) / 0.2)); }
    // すれ違いざまに、ちらっと目を上げてこちらを見る
    const peek = won ? 1 : ease((0.52 - q) / 0.12) * ease((q + 0.25) / 0.1); J.head.r.x = mix(J.head.r.x, -0.2, peek); J.head.r.y = mix(J.head.r.y, look, peek); J.book.p.y = 0.04 - 0.08 * peek; T.hide(peek > 0.35 ? 'down' : 'up', 'plinth'); J.up.s.setScalar(peek > 0.35 ? 0.8 + 0.45 * peek : 0);
    if (won) { const h = abs(sin(now * 7)); for (const n of ['L', 'R']) { J['leg' + n].r.set(n === 'L' ? -0.25 : 0.2, 0, 0); J['shin' + n].r.x = n === 'L' ? 0.2 : 0.1; } J.hips.p.y = -0.02 + 0.03 * h; J.hips.r.y = look * 0.4; J.torso.r.set(0.1 + 0.06 * h, 0, 0); J.head.r.set(-0.05 - 0.14 * h, look * 0.6, 0.12 * sin(now * 3.5)); J.head.p.x = J.book.p.x = 0; J.book.r.z = 0; roll = 0; } // 立ち止まって、くすくす笑う
    read(now + hash(o.id, 6), won ? 2 : 1);
    return { roll, peek, slip, spin, dir, w, u };
  }
  /** 吹き飛ばされた：くるくる回って、台座の上に元のポーズでピタッ */
  function stop(k, s) {
    T.rest(); T.hide('up'); const on = s > FLY, j = on ? exp(-(s - FLY) * 16) * sin((s - FLY) * 70) : 0;
    J.hips.r.y = -way * TAU * 3 * (1 - (1 - k) ** 2); J.hips.p.y = 0.03 + k * 0.74 + 4 * 1.7 * k * (1 - k) - 0.06 * max(0, j); J.hips.r.z = -way * 0.5 * sin(PI * k) + 0.05 * j;
    const loose = 1 - k; J.legL.r.set(-0.42 - loose * 0.8, 0, -0.7 * loose); J.shinL.r.x = 0.3; J.legR.r.set(0.2 + loose * 0.5, 0, 0.7 * loose); J.shinR.r.x = 0.2 + loose; J.torso.r.set(0.08, 0, 0); J.head.r.set(0.3, 0, 0.05 * j); J.book.r.x = 0.62; J.plinth.s.setScalar(ease((k - 0.55) / 0.3)); J.plinth.s.y = max(0.001, ease((k - 0.7) / 0.3) * (1 + 0.12 * j)); read(0.5);
  }
  const begin = () => { T.begin(); halo.begin(); dust.begin(); crack.begin(); }, flush = () => { T.flush(); halo.flush(); dust.flush(); crack.flush(); };
  const burst = (x, z, a, id, n, big = 1) => { for (let i = 0; i < n; i++) { const r = hash(id, i), g = (i / n) * TAU + r, d = (0.25 + a * (1.6 + r * 1.6)) * big; dust.put(x + cos(g) * d, 0.1 + a * (0.5 + r) * big, z + sin(g) * d * 0.7, (0.13 + r * 0.12) * big * sin(PI * clamp(a / 0.45)), (0.11 + r * 0.1) * big * sin(PI * clamp(a / 0.45)), g, DUST, 0.75 + r * 0.4); } };
  return {
    stats: { statue: T.tris },
    hide() { root.visible = false; },
    sync(run, now) {
      let any = false; begin(); if (!run.over) overAt = -1; else if (overAt < 0) overAt = now;
      const won = overAt >= 0 && now - overAt > 0.25;
      if (!run.inside) for (const set of run.sets) if (set.kind === 'kinjiro') for (const b of set.beats) for (const o of b.list) {
        const hit = o.smash, d = hit ? run.gapTo(o, hit.t) : run.gapTo(o); age = hit ? run.t - hit.t : 0; if (d > 174 || d < -10 || age > 1.7) continue;
        seed = o.id; way = hit?.side || 1;
        const far = appear(d), size = 0.3 + 0.7 * far;
        if (hit) {
          const k = clamp(age / FLY), x0 = sideAt(run, o, hit.t), x = mix(x0, way * 5.6, ease(k)), z = -d - 15 * (1 - (1 - k) ** 2) + (age > FLY ? run.dist() - run.dist(hit.t + FLY) : 0); if (z > 9) continue;
          any = true; stop(k, age); T.stamp(x, 0, z, 0, 0, 1, fling); const a = age - FLY;
          halo.glow(x0, 1.2, -d - age * 12, 2.2 + age * 9, 2.2 + age * 9, LAMP, 0.9 * (1 - age / 0.3)); halo.glow(x, 0.05, z, 2.2, 2.2, LAMP, 0.3 * k, true);
          if (a > 0) { if (a < 0.45) burst(x, z, a, o.id, 10, 1.3); halo.glow(x, 1.9, z + 0.6, 3.4, 0.16, WHITE, 1 - a / 0.3); halo.glow(x, 1.9, z + 0.6, 0.16, 2.6, WHITE, 1 - a / 0.3); } // ピタッ（キラン）
          if (age < 0.45) burst(x0, -d, age, o.id + 5, 8, 1.2);
          continue;
        }
        const x = run.slideX(o), z = -d, q = o.tHit - run.t, t = won ? run.t : run.t + (run.over ? now - overAt : 0), look = clamp(atan2(run.x - x, max(1.5, -z)), -1.1, 1.1);
        any = true; const m = pose(run, o, t, now, q, look, won); T.stamp(x, 0, z, 0, m.roll, size);
        // 灯り：床・本のまわり・遠くでも分かる後ろの光
        const deep = clamp(d / 90), flick = 1 + 0.1 * sin(now * 17 + o.id) + 0.5 * m.spin * (0.5 + 0.5 * sin(t * 40));
        halo.glow(x, 0.05, z + 0.5, 2.7, 2.7, LAMP, 0.4 * far * flick, true); halo.glow(x - m.roll * 1.2, 1.5, z + 0.45, 1.5, 1.1, LAMP, 0.13 * far * flick); halo.glow(x, 1.3, z - 0.7, 2.6, 3.0, LAMP, (0.1 + 0.32 * deep) * far);
        if (m.peek > 0.05 && !won) for (const s of [-1, 1]) halo.glow(x + s * 0.18 + 0.3 * sin(look), 1.95, z + 0.62, 0.6 * m.peek, 0.4 * m.peek, SPARK, 0.35 * m.peek);
        if (d > 95 || won) continue;
        // 1歩ごとに、床へひびと土けむり
        const n = Math.floor((m.w - PI / 2) / PI), off = hash(o.id, 5) * TAU;
        for (let j = 0; j < 5; j++) {
          const at = ((n - j) * PI + PI / 2 - off) / STEP, a = run.t - at; if (a < 0 || a > 1.0) continue;
          const foot = (((n - j) % 2) + 2) % 2 ? 1 : -1, X = sideAt(run, o, at) + foot * 0.2, Z = -(run.dist(o.ta) + o.u * (at - o.ta) - run.dist()) + 0.35;
          if (Z > 9) continue; const g = 1.15 * ease(a / 0.06) * (1 - ease((a - 0.8) / 0.2)); crack.put(X, 0.035 + (j % 3) * 0.004, Z, g, 1, hash(n - j, o.id) * TAU, WHITE); if (a < 0.45) burst(X, Z, a, o.id * 7 + n - j, 6);
        }
        // 足が空回り・横すべり：石が床をこすって火花が散る
        const rub = max(m.spin, m.slip); if (rub > 0.1) for (let i = 0; i < 9; i++) { const c = (t * 3.4 + hash(o.id, 70 + i)) % 1, r = hash(o.id + i, 71 + Math.floor(t * 3.4 + hash(o.id, 70 + i))), way2 = m.slip > m.spin ? -m.dir : r - 0.5 > 0 ? 1 : -1; dust.put(clamp(x + way2 * (0.2 + c * (0.5 + r)), x - 1.6, x + 1.6), 0.08 + c * (0.5 + r * 0.9) - c * c * 0.8, z + 0.3 + (r - 0.5) * 0.7, 0.055 * (1 - c) * rub + 0.01, 0.1 * (1 - c) * rub + 0.01, r * 6, SPARK, 2.2); }
      }
      root.visible = any; flush();
    },
    warm(draw) { // 出てきた瞬間に止まらないよう、先に1回描いておく
      begin(); T.rest(); for (let i = 0; i < MAX; i++) T.stamp((i % 3) * 3.4 - 3.4, 0, -10 - i * 2); halo.glow(0, 1, -8, 2, 2, LAMP, 0.5); dust.put(0, 1, -8, 0.2, 0.2, 0, DUST); crack.put(0, 0.04, -8, 1, 1, 0, WHITE); flush(); root.visible = true; draw(); root.visible = false; begin();
    },
  };
}
