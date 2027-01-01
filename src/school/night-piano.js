import * as THREE from 'three';
import { builder, paintMaterial } from '../builder.js';
import { ball, box, disc, loft } from './kid.js';

// 七不思議：ひとりでに動くピアノ。1台で2車線を塞ぐ。鍵盤の歯・ふたの上あご・ペダルの舌。近づくとキイイと横滑りして、空いていた側を塞ぐ。
// ルールは school-run.js（sets の kind が piano）。部品ごとに InstancedMesh が1つ。
const { sin, cos, abs, max, min, PI, exp } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), smooth = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); }, mix = (a, b, k) => a + (b - a) * k;
const back = (v) => { const k = clamp(v) - 1; return 1 + 2.7 * k * k * k + 1.7 * k * k; };
const hash = (a, b) => { let h = Math.imul(a, 374761393) ^ Math.imul(b + 91, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
const C = (c) => new THREE.Color(c);
// 上から見た形（前は +Z）。右奥はグランドピアノのくぼみ
const PLAN = [[-3, 1.1], [3, 1.1], [3, 0.25], [2.55, -0.35], [1.5, -0.62], [0.7, -1.05], [0.1, -1.6], [-0.9, -1.8], [-2.4, -1.8], [-3, -1.5]];
const BODY = [0.62, 1.2], HINGE = [1.3, -1.45], KEYS = 12, KW = 0.455;
const WHEELS = [[-2.55, 0.95], [2.55, 0.95], [-1.5, -1.3]];

function shapes() {
  const make = (draw) => { const b = builder(); draw(b); return b.done(); };
  const slab = (b, pts, y0, y1, side, top, under) => { const n = pts.length, c = [pts.reduce((a, p) => a + p[0], 0) / n, pts.reduce((a, p) => a + p[1], 0) / n]; for (let k = 0; k < n; k++) { const [x, z] = pts[k], [X, Z] = pts[(k + 1) % n]; b.quad(C(side(k)), [x, y0, z], [X, y0, Z], [X, y1, Z], [x, y1, z]); b.tri(C(top(k)), [c[0], y1, c[1]], [x, y1, z], [X, y1, Z]); b.tri(C(under(k)), [c[0], y0, c[1]], [x, y0, z], [X, y0, Z]); } };
  const strip = (b, pts, y, w, c, from = 0, to = pts.length) => { for (let k = from; k < to; k++) { const [x, z] = pts[k], [X, Z] = pts[(k + 1) % pts.length], l = Math.hypot(X - x, Z - z); box(b, c, l + w * 0.6, w, w, (x + X) / 2, y, (z + Z) / 2, [0, -Math.atan2(Z - z, X - x), 0]); } };
  const LID = PLAN.map(([x, z]) => [x * 1.005, (z > 1 ? 1.42 : z) - HINGE[1]]), ink = (k) => (k % 2 ? '#2c2358' : '#3d3178');
  return {
    body: make((b) => {
      slab(b, PLAN, ...BODY, ink, (k) => (k % 2 ? '#8c1738' : '#a51f45'), () => '#1d1740'); // 上の面は口の中
      box(b, '#33286a', 6, 0.16, 0.85, 0, 0.58, 1.38); for (const s of [-1, 1]) loft(b, ink2, [[0.5, 0.34, 0.9, 1.36, s * 2.87], [1.28, 0.34, 0.9, 1.36, s * 2.87], [1.42, 0.24, 0.7, 1.3, s * 2.87]], 0.2); // 鍵盤の台と、両わきのほっぺ
      for (const [x, z] of WHEELS) { loft(b, ink2, [[0.26, 0.2, 0.2, z, x], [0.36, 0.42, 0.42, z, x], [0.5, 0.26, 0.26, z, x], [0.64, 0.5, 0.5, z, x]]); box(b, '#ffcf52', 0.14, 0.2, 0.34, x, 0.2, z); }
    }),
    trim: make((b) => { strip(b, PLAN, 1.2, 0.08, '#ffc94a', 1); strip(b, PLAN, 0.64, 0.07, '#ff4f8a', 1); box(b, '#ff4f8a', 6, 0.08, 0.08, 0, 0.5, 1.8); for (const s of [-1, 1]) for (const x of [2.7, 3.02]) box(b, '#ffc94a', 0.06, 0.8, 0.06, s * x, 0.92, 1.8); for (let k = 0; k < 9; k++) box(b, '#e89a3c', 0.025, 0.025, 1.9, -2.5 + k * 0.32, 1.23, -0.55); }), // 光るふち・弦
    lid: make((b) => { slab(b, LID, 0, 0.13, ink, (k) => (k % 2 ? '#40347e' : '#4b3d90'), (k) => (k % 2 ? '#b0224c' : '#c92c58')); }),
    fangs: make((b) => {
      strip(b, LID, 0.07, 0.1, '#ffc94a'); const z = LID[0][1] - 0.08;
      for (let k = 0; k < 11; k++) { const x = -2.6 + k * 0.52, l = k % 5 === 0 ? 0.5 : 0.3, w = k % 5 === 0 ? 0.24 : 0.2; b.tri(C('#ffffff'), [x - w, 0, z], [x + w, 0, z], [x, -l, z - 0.03]); b.tri(C('#cfc8ee'), [x + w, 0, z], [x, 0, z - 0.25], [x, -l, z - 0.03]); b.tri(C('#b9b0e0'), [x - w, 0, z], [x, 0, z - 0.25], [x, -l, z - 0.03]); }
      for (const s of [-1, 1]) b.quad(C('#ffc94a'), [s * 2.2, 0.15, z - 0.35], [s * 0.5, 0.15, z - 0.75], [s * 0.5, 0.15, z - 1.05], [s * 2.3, 0.15, z - 0.75]); // ふたの上の、おこった眉（上から見える）
    }),
    gum: make((b) => { loft(b, (i, k) => (k % 2 ? '#6e1030' : '#570b28'), [[0, 4.9, 0.5], [0.75, 4.5, 0.4], [1, 3.9, 0.3]]); }),
    key: make((b) => { // 歯：前の面が大きい鍵盤。上の面も明るい
      const w = KW / 2 - 0.022, F = '#ffffff', c = (h) => C(h);
      b.quad(c(F), [-w, 0.3, 0.36], [w, 0.3, 0.36], [w, -0.22, 0.4], [-w, -0.22, 0.4]); b.quad(c('#e9e6ff'), [-w, -0.22, 0.4], [w, -0.22, 0.4], [w * 0.6, -0.36, 0.36], [-w * 0.6, -0.36, 0.36]);
      b.quad(c('#f4f2ff'), [-w, 0.3, 0.36], [w, 0.3, 0.36], [w, 0.3, -0.5], [-w, 0.3, -0.5]); for (const s of [-1, 1]) b.quad(c('#a79fd6'), [s * w, 0.3, 0.36], [s * w, 0.3, -0.5], [s * w, -0.2, -0.5], [s * w, -0.22, 0.4]);
    }),
    tongue: make((b) => { // 舌の先に金のペダル
      const P = [[0, 0, 0.62], [-0.1, 0.22, 0.66], [-0.34, 0.34, 0.6], [-0.5, 0.42, 0.42]];
      for (let k = 0; k < 3; k++) { const [y, z, w] = P[k], [Y, Z, W] = P[k + 1]; for (const s of [-1, 1]) b.quad(C(s > 0 ? '#ff5d7d' : '#f0476c'), [0, y - 0.03, z], [s * w, y, z], [s * W, Y, Z], [0, Y - 0.03, Z]); }
      for (let k = -1; k < 2; k++) { box(b, '#ffd75a', 0.16, 0.06, 0.3, k * 0.27, -0.46, 0.5, [0.2, 0, 0]); ball(b, '#fff0a0', k * 0.27, -0.48, 0.66, 0.13, 0.05, 0.1, [6, 3]); }
    }),
    wheel: make((b) => { b.add(new THREE.CylinderGeometry(0.2, 0.2, 0.16, 8), (f) => (f % 4 < 2 ? '#ffd75a' : '#a8701e'), [0, 0, 0], [0, 0, PI / 2]); }),
    chair: make((b) => { // 背のない小さな椅子。汗と、泣きそうな目
      loft(b, (i, k) => (i === 0 ? '#ffc94a' : k % 2 ? '#ff4d5e' : '#e8354a'), [[0.44, 0.86, 0.6], [0.52, 0.9, 0.64], [0.66, 0.86, 0.6], [0.7, 0.6, 0.4]], 0.16);
      for (const s of [-1, 1]) { disc(b, '#ffffff', s * 0.19, 0.58, 0.3, 0.13, 0.14, 0.03, 1, 7); disc(b, '#1d1a22', s * 0.17, 0.6, 0.34, 0.06, 0.07, 0.01, 1, 6); }
    }),
    leg: make((b) => { box(b, '#ffc94a', 0.1, 0.42, 0.1, 0, -0.2, 0); box(b, '#fff0a0', 0.15, 0.08, 0.18, 0, -0.42, 0.03); }),
    coil: make((b) => { const c = C('#ffd75a'), d = C('#fff3b0'), n = 30, at = (k, r) => { const a = k / n * PI * 8; return [cos(a) * r, k / n, sin(a) * r]; }; for (let k = 0; k < n; k++) b.quad(k % 2 ? c : d, at(k, 0.2), at(k + 1, 0.2), at(k + 1, 0.29), at(k, 0.29)); }),
  };
  function ink2(i, k) { return k % 2 ? '#342a6c' : '#483b8c'; }
}

export function createPianoView(scene) {
  const root = new THREE.Group(); root.name = 'night-piano'; root.visible = false; scene.add(root);
  const S = shapes(), all = [], white = C('#ffffff');
  const paint = paintMaterial(0.62), lit = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false }), plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false }), add = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, fog: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
  const pool = (geo, mat, n, order = 0) => {
    const mesh = new THREE.InstancedMesh(geo, mat, n); mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); mesh.frustumCulled = false; mesh.renderOrder = order; mesh.setColorAt(0, white); mesh.count = 0; root.add(mesh); all.push(mesh);
    return (M, c = white) => { if (mesh.count < n) { mesh.setMatrixAt(mesh.count, M); mesh.setColorAt(mesh.count++, c); } };
  };
  const N = 7; // 同時に出る台数（見込みは4）
  const P = { body: pool(S.body, paint, N), trim: pool(S.trim, lit, N), lid: pool(S.lid, paint, N), fangs: pool(S.fangs, lit, N), gum: pool(S.gum, paint, N), key: pool(S.key, lit, N * KEYS), tongue: pool(S.tongue, paintMaterial(0.8), N), wheel: pool(S.wheel, paint, N * 3), chair: pool(S.chair, paintMaterial(0.8), N), leg: pool(S.leg, paint, N * 4), coil: pool(S.coil, lit, N * 7) };
  P.bar = pool(new THREE.BoxGeometry(1, 1, 1), plain, N * 90); P.eye = pool(new THREE.SphereGeometry(1, 9, 6), plain, N * 4);
  P.floor = pool(new THREE.PlaneGeometry(1, 1).rotateX(-PI / 2), add, N, 2);

  const q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), s3 = new THREE.Vector3(), col = new THREE.Color(), body = new THREE.Matrix4(), seat = new THREE.Matrix4(), M = new THREE.Matrix4();
  const set = (out, parent, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => { out.compose(v.set(x, y, z), q.setFromEuler(e.set(rx, ry, rz, 'YXZ')), s3.set(sx, sy, sz)); return parent ? out.premultiply(parent) : out; };
  const EBONY = C('#1b1638'), EYE = C('#fff04a'), ANGRY = C('#ff9a2a'), PUPIL = C('#b0102a'), GLOW = C('#7a2ad0'), SPARK = ['#ffd24a', '#ff8a2a', '#fff6c8', '#ff5a3a'].map(C), TEAR = C('#8fe0ff');
  /** 横滑りの、時刻 t での中心 x（椅子は少し遅れた時刻で同じ式を使う） */
  const centre = (run, list, t) => { let x = 0; for (const o of list) { const b = run.laneX(o.lane); if (!o.slide) { x += b; continue; } const a = run.laneX(o.slide.from); x += a + (b - a) * smooth((t - o.slide.at) / (o.slide.end - o.slide.at)); } return x / list.length; };

  function piano(run, b, now) {
    const { t } = run, A = b.list[0], id = A.id, broke = b.list.find((o) => o.smash), hit = broke ? t - broke.smash.t : -1;
    if (t < b.mark || hit > 0.85) return;
    const gap = run.gapTo(A); let z = -gap; if (hit < 0 && (z > 10 || z < -170)) return;
    const cx = (run.slideX(b.list[0]) + run.slideX(b.list[1])) / 2, way = Math.sign(run.laneX(A.lane) - run.laneX(A.slide?.from ?? A.lane)) || 1, a = t - b.open, d = b.land - b.open;
    const born = smooth((t - b.mark) / 0.25), wind = smooth((a + 0.42) / 0.32) * (1 - smooth(a / 0.16)), slide = a > 0 && a < d ? sin(PI * clamp(a / d)) : 0, after = a - d, ring = after > 0 ? exp(-after * 6) * cos(after * 22) : 0;
    const beatN = now * 11 + id, chomp = after > 0 ? 0.5 + 0.5 * sin(now * 19 + id) : 0.5 + 0.5 * sin(beatN), roar = after > 0 ? exp(-after * 3.5) : 0;
    let jaw = mix(mix(0.14, 0.36, chomp), 0.06, wind); jaw = mix(jaw, 0.22, slide); jaw = max(jaw, 0.38 * smooth(after / 0.08) * roar); if (run.over) jaw = 0.1 + 0.28 * abs(sin(now * 9));
    let x = cx - way * 0.28 * wind * (a < 0 ? 1 : 0), y = 0.07 * abs(sin(beatN)), rz = way * (0.16 * wind + 0.11 * slide - 0.05 * ring) + sin(beatN) * 0.018, ry = -way * 0.2 * slide + way * 0.06 * ring, rx = -0.03 * sin(beatN) - 0.05 * wind, sx = 1, sy = 1 - 0.14 * wind + 0.1 * ring;
    let eyeUp = 0;
    if (hit >= 0) { // ぺしゃん。弦と鍵盤を飛ばして、平たいまま一目散に逃げる
      const s = broke.smash.side, h = hit, run2 = max(0, h - 0.3); z = min(z, -4.5) * exp(-7 * h) - 7.5 * (1 - exp(-7 * h)) - 10 * h - 34 * run2 * run2; x = clamp(cx + s * (1.2 * h + 3.5 * run2), -2.4, 2.4);
      const flat = smooth(h / 0.09); sy = mix(1, 0.3 + 0.16 * exp(-h * 5) * cos(h * 34), flat); sx = 1 + 0.1 * flat * exp(-h * 3); y = h > 0.3 ? abs(sin(h * 26)) * 0.35 : 0; rz = h > 0.3 ? sin(h * 26) * 0.09 : 0; rx = 0; ry = -s * 0.5 * smooth(run2 * 3); jaw = 0.03 + 0.1 * abs(sin(h * 30)); const k = 1 - smooth((h - 0.55) / 0.25); // 次の波が見えるように、早めに消える
      sx *= k; sy *= k; eyeUp = flat; if (k < 0.03) return;
    }
    y += abs(sin(rz)) * 2.55; // 傾いても、脚が床にめりこまない
    jaw = min(jaw, Math.asin(clamp(((2.42 - y - 3 * abs(sin(rz))) / max(sy, 0.3) - HINGE[0]) / 2.87, 0.02, 0.6))); // 傾いて口を開けても、高さ 2.6 m まで
    set(body, null, x, y, z, rx, ry, rz, sx * mix(0.7, 1, born), sy * born, mix(0.7, 1, born) * (hit >= 0 ? sx : 1));
    P.body(body); P.trim(body);
    set(M, body, 0, HINGE[0], HINGE[1], -jaw, 0, 0); P.lid(M); P.fangs(M);
    const mouth = clamp(sin(jaw) * 1.9, 0.05, 1); set(M, body, 0, BODY[1], -0.35, 0, 0, 0, 1, mouth * 0.85, 1); P.gum(M);
    // 目：ふたの奥。口が閉じると細くなる。滑る前は、行く先をにらむ
    const open = hit >= 0 ? 1 : clamp(0.18 + mouth * 1.05), look = hit >= 0 ? sin(now * 38) * 0.16 : way * (a > -0.6 && a < d ? 0.2 : 0.06 * sin(now * 3)), r = 0.44 * (1 + 0.15 * roar);
    for (const s of [-1, 1]) {
      const ey = hit >= 0 ? 1.6 + 1.4 * eyeUp : BODY[1] + 0.06 + r * open * 0.95, ez = hit >= 0 ? 0.3 : 0.42, yy = hit >= 0 ? 1 / max(0.15, sy) : 1;
      set(M, body, s * 1.15, ey, ez, 0, 0, hit >= 0 ? 0 : s * 0.25, r * 1.25, r * open * yy, 0.2); P.eye(M, a > -0.5 && hit < 0 ? ANGRY : EYE);
      set(M, body, s * 1.12 + look, ey - 0.02, ez + 0.19, 0, 0, 0, r * 0.42, r * 0.62 * open * yy, 0.06); P.eye(M, PUPIL);
    }
    // 鍵盤の歯：波打ってガブガブ。滑る間は食いしばって細かくふるえる
    for (let k = 0; k < KEYS; k++) {
      const X = (k - (KEYS - 1) / 2) * KW, w = sin(now * 13 - k * 0.75 + id), amp = hit >= 0 ? 0 : mix(0.15, 0.03, max(wind, slide)) + roar * 0.08, jit = slide * 0.05 * sin(now * 90 + k * 2);
      if (hit < 0) {
        set(M, body, X, 0.96 + w * amp + jit, 1.42 + 0.03 * w, w * amp * 0.9, 0, 0); P.key(M);
        if (k % 7 !== 2 && k % 7 !== 6 && k < KEYS - 1) { set(M, body, X + KW / 2, 1.2 + w * amp * 0.8 + jit, 1.5, w * amp, 0, 0, 0.23, 0.3, 0.66); P.bar(M, EBONY); }
      } else { // 散る鍵盤
        const p = hash(id, k), u = hash(id, k + 30), s = 1 - smooth((hit - 0.4) / 0.35); if (s < 0.03) continue;
        set(M, null, cx + X * (1 + hit * 1.6) + (p - 0.5) * 7 * hit, 0.9 + (5 + 5 * u) * hit - 13 * hit * hit, -4 - (10 + 20 * p) * hit, hit * (9 + 9 * u), hit * 6 * p, hit * 12 * (p - 0.5), s * 1.15); if (M.elements[13] > 0) P.key(M);
      }
    }
    if (hit < 0) { set(M, body, 0, 0.56, 1.42, 0.18 * sin(now * 15 + id), 0.28 * sin(now * 8) - way * slide * 0.7, 0, 1, 0.84, 0.85); P.tongue(M); }
    // 車輪と火花。滑る間は横向きに長く飛ぶ
    for (let j = 0; j < 3; j++) {
      const [wx, wz] = WHEELS[j], turn = slide > 0.05 || (a > 0 && after < 0.1) ? PI / 2 : 0; set(M, body, wx, 0.2, wz, now * 24, turn, 0); P.wheel(M);
      const n = hit >= 0 ? 0 : slide > 0.05 ? 16 : after > 0 && after < 0.25 ? 10 : 4; v.set(wx, 0.05, wz).applyMatrix4(body); const X = v.x, Y = max(0.05, v.y), Z = v.z;
      for (let k = 0; k < n; k++) {
        const g = (now * (4 + hash(j, k) * 3) + hash(k, j + 9)) % 1, u = hash(k + 7, j + id), h = slide > 0.05 ? 1 : 0, sxx = h ? -way * g * (1 + u * 1.7) * slide : (u - 0.5) * g * 0.7, up = g * (1 - g) * (h ? 4.2 : 2.2) * (0.4 + u), fat = 0.07 + clamp(-z / 70) * 0.1;
        set(M, null, clamp(X + sxx, -5.1, 5.1), Y + up, Z - (h ? 0.4 : 1.1) * g * (0.5 + u), 0, 0, h ? -way * (0.5 - g) : 0, (h ? 0.55 : fat) * (1 - g * 0.6), fat, h ? fat : 0.26); P.bar(M, SPARK[(j + k) % 4]);
      }
    }
    if (hit < 0) { const f = 0.5 + 0.12 * sin(now * 17); set(M, null, x, 0.05, z, 0, ry, 0, 6.1 * born, 1, 3.7); P.floor(M, col.copy(GLOW).multiplyScalar(f)); }
    else for (let k = 0; k < 7; k++) { // 弦がビヨーン
      const u = hash(id, k + 60), p = hash(id, k + 70), s = 1 - smooth((hit - 0.45) / 0.3), l = (0.5 + 1.1 * abs(sin(hit * 17 + k))) * s; if (s < 0.03) continue;
      set(M, null, cx + (k - 3) * 0.75 * (1 + hit), 0.5 + (4 + 4 * u) * hit - 9 * hit * hit, -4.5 - (11 + 12 * p) * hit, sin(hit * 14 + k) * 0.6, 0, (3 - k) * 0.16 + sin(hit * 19 + k * 2) * 0.4, s, l, s); P.coil(M);
    }
    chair(run, b, now, t, { hit, x, z, y, id, way, slide, after, born, broke });
  }
  /** 小さな椅子：ピアノのおしりを、必死でぴょんぴょん追いかける。横滑りには一歩おくれる */
  function chair(run, b, now, t, { hit, x, z, id, way, slide, after, born }) {
    const late = centre(run, b.list, t - 0.13), step = now * 17 + id, hop = abs(sin(step / 2)), bump = after > 0 && after < 0.35 ? sin(after / 0.35 * PI) : 0;
    let X = late - way * (2.1 + 2.1 * slide), Y = 0.12 + hop * (0.55 + 0.5 * slide) + bump * 0.6, Z = z - (way > 0 ? 2.25 : 1.3) + 0.8 * slide, rz = sin(step / 2) * 0.16 + way * slide * 0.5, ry = sin(step / 4) * 0.2, rx = -0.25;
    if (hit >= 0) { X = clamp(x + 1.4, -4.6, 4.6); Y = 0.12 + abs(sin(hit * 17)) * 1.1; Z = z + 2.2; rx = -0.5; rz = sin(hit * 30) * 0.3; }
    const k = (hit >= 0 ? 1 - smooth((hit - 0.55) / 0.25) : 1) * born; if (k < 0.03) return;
    set(seat, null, X, Y + 0.02, Z, rx, ry, rz, k * 1.1); P.chair(seat);
    for (let j = 0; j < 4; j++) { const s = j % 2 ? 1 : -1, f = j < 2 ? 1 : -1; set(M, seat, s * 0.33, 0.46, f * 0.2, sin(step + (s * f > 0 ? 0 : PI)) * 0.95, 0, s * 0.1); P.leg(M); }
    for (let j = 0; j < 3; j++) { const g = (now * 2.6 + j / 3) % 1; set(M, seat, (j - 1) * (0.3 + g * 0.35), 0.8 + g * 0.5 - g * g * 0.5, -0.1 - g * 0.2, 0, 0, 0.7, 0.09 * (1 - g * 0.6), 0.15 * (1 - g * 0.6), 0.09); P.bar(M, TEAR); }
  }
  const begin = () => { for (const m of all) m.count = 0; }, flush = () => { for (const m of all) { m.instanceMatrix.needsUpdate = true; m.instanceColor.needsUpdate = true; m.visible = m.count > 0; } };
  return {
    hide() { root.visible = false; },
    sync(run, now) {
      root.visible = false; if (run.inside) return;
      begin(); let any = false;
      for (const s of run.sets) if (s.kind === 'piano') { any = true; for (const b of s.beats) piano(run, b, now); }
      if (any) { flush(); root.visible = true; }
    },
    warm(draw) { begin(); set(M, null, 0, 0.5, -12); for (const k in P) P[k](M); flush(); root.visible = true; draw(); root.visible = false; begin(); },
  };
}
