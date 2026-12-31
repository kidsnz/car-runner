import * as THREE from 'three';
import { builder, paintMaterial } from './builder.js';

// 大波の絵：夕焼けのカリフォルニアのチューブ波。右の海から1枚ずつ滑り込む。ルールは wave-run.js
// 波のふもとが、空く車線のすぐ右で止まる。飛んだ波頭が落ちる左側は、白い泡（と、さらわれた浜の道具）がふさぐ。
const rng = (a) => () => ((a = (a * 16807) % 2147483647) / 2147483647);
const clamp = (k) => Math.min(1, Math.max(0, k)), smooth = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };
const slam = (k) => { const c = clamp(k) - 1; return 1 + c * c * (2.4 * c + 1.4); }; // 少し行きすぎて止まる
const C = (c) => new THREE.Color(c), V = (x, y) => new THREE.Vector2(x, y);
const FOAM = ['#fff6ea', '#fff1e2', '#ffe3d3', '#ffd2c6', '#ffffff'];
// 左へ巻く波の断面（高さ1）。外の線とえぐれた内の線。どちらも、ふもと → 波頭の先
const line = (p) => new THREE.SplineCurve(p.map(([x, y]) => V(x, y)));
const OUT = line([[2.1, 0], [1.45, 0.16], [1.0, 0.45], [0.66, 0.78], [0.24, 0.99], [-0.18, 1.0], [-0.5, 0.84], [-0.62, 0.62]]);
const IN = line([[0.12, 0], [0.27, 0.16], [0.34, 0.37], [0.27, 0.57], [0.06, 0.72], [-0.2, 0.77], [-0.44, 0.73], [-0.62, 0.62]]);
const N = 24, SIZE = [7.4, 9.8, 12]; // 奥の波ほど大きく、手前の波の上に見える

const BALL = new THREE.IcosahedronGeometry(1, 0), RAMP = [[0, '#1c6f88'], [0.3, '#2390a0'], [0.58, '#45b9b6'], [0.8, '#93dfcd'], [0.93, '#ffe9d6'], [1, '#fff6ea']].map(([k, c]) => [k, C(c)]);
const ramp = (k) => { const i = Math.max(1, RAMP.findIndex(([a]) => a >= k)), [a, p] = RAMP[i - 1], [b, q] = RAMP[i]; return p.clone().lerp(q, clamp((k - a) / (b - a))); };
const puffs = (b, R, n, place) => { for (let i = 0; i < n; i++) { const [x, y, z, s] = place(i, n); b.add(BALL, FOAM[Math.floor(R() * FOAM.length)], [x, y, z], [R() * 6, R() * 6, 0], [s * (0.9 + R() * 0.4), s * (0.75 + R() * 0.3), s]); } };

/** チューブ波1枚 */
function barrel(size, seed) {
  const R = rng(seed), b = builder(), foot = 0.12;
  const at = (t, k, f = 1) => { const p = IN.getPoint(k), q = OUT.getPoint(k); return [(foot + (p.x + (q.x - p.x) * t - foot) * f) * size, (p.y + (q.y - p.y) * t) * f * size]; };
  const tone = (t, k) => { // 内は透けた明るい青緑、外は夕焼けの色が乗る
    const c = ramp(k);
    if (t > 0.8) c.copy(C('#6f78bd')).lerp(C('#ff9f8a'), smooth(k / 0.5)).lerp(C('#fff1e2'), smooth((k - 0.6) / 0.35)); // 波の背のふち：夕日が当たる
    else if (t > 0.58) c.lerp(C('#2f7fae'), 0.4 * (1 - k)).lerp(C('#ffb59a'), 0.3 * smooth((k - 0.35) / 0.4));
    else if (t > 0.36) c.lerp(C('#176a86'), 0.38 * (1 - k));
    else if (t > 0.16) c.lerp(C('#a4f0dc'), 0.42 * (1 - k * 0.6)); // 面を駆け上がる明るいすじ
    else c.lerp(C('#8fe6d4'), 0.22 * (1 - k));
    return c.offsetHSL(0, 0, (R() - 0.5) * 0.045);
  };
  const T = [0, 0.16, 0.36, 0.58, 0.8, 1], bulge = (t, k) => 0.5 + Math.sin(Math.PI * t) * 1.5 * (1 - k * 0.7);
  for (let i = 0; i < N; i++) for (let j = 0; j < T.length - 1; j++) { // こちらを向いた丸い面
    const p = (jj, ii) => [...at(T[jj], ii / N), bulge(T[jj], ii / N)];
    b.tri(tone((T[j] + T[j + 1]) / 2, (i + 0.35) / N), p(j, i), p(j + 1, i), p(j + 1, i + 1)); b.tri(tone((T[j] + T[j + 1]) / 2, (i + 0.65) / N), p(j, i), p(j + 1, i + 1), p(j, i + 1));
  }
  const Z = [[0.5, 1], [-1.2, 0.97], [-3, 0.9], [-4.8, 0.8]]; // 奥へ続くチューブの内側と、波の背
  for (const t of [0, 1]) for (let i = 0; i < N; i++) for (let j = 0; j < Z.length - 1; j++) {
    const p = (jj, ii) => [...at(t, ii / N, Z[jj][1]), Z[jj][0]], c = tone(t, (i + 0.5) / N); if (!t) c.lerp(C('#1f7f93'), 0.16 * j);
    b.quad(c, p(j, i), p(j, i + 1), p(j + 1, i + 1), p(j + 1, i));
  }
  const g = (size / 7.4) ** 0.8;
  puffs(b, R, 30, (i, n) => { const u = i / (n - 1), p = OUT.getPoint(0.6 + 0.4 * u); return [p.x * size + (R() - 0.5) * 0.4, p.y * size - 0.1, 0.4 + (R() - 0.6) * 2.2, (0.32 + R() * 0.42) * g * (0.6 + u * 0.6)]; }); // 波頭
  puffs(b, R, 12, (i) => { const p = IN.getPoint(1 - i * 0.02); return [p.x * size - 0.1, p.y * size - 0.25 - R() * 0.7, 0.2 + R(), (0.25 + R() * 0.3) * g]; }); // 落ちはじめる先
  puffs(b, R, 26, (i, n) => { const s = 0.28 + R() * 0.4; return [0.12 * size + 0.55 + s + (i / n) ** 1.2 * size * 1.75, 0.12, 1.5 + R() * 0.9, s]; }); // ふもと
  return b.done();
}
// 浜からさらわれた物
const plank = (b, at, rot, c, stripe) => { b.add(new THREE.SphereGeometry(1, 10, 8), c, at, rot, [0.42, 1.75, 0.09]); b.add(new THREE.BoxGeometry(0.12, 3, 0.2), stripe, at, rot); };
const ballOf = (b, at, s) => b.add(new THREE.SphereGeometry(1, 12, 6), (f) => ['#ff6f61', '#fff1e2', '#ffc24a', '#fff1e2', '#1fa79c', '#fff1e2'][Math.floor(((f % 22) / 22) * 6)], at, [0.5, 0, 0.5], [s, s, s]);
const parasol = (b, at, rot) => { b.add(new THREE.ConeGeometry(1.5, 0.75, 8, 1, true), (f) => (Math.floor(f / 2) % 2 ? '#fff1e2' : '#ff6f61'), at, rot); };
const ring = (b, at, rot) => b.add(new THREE.TorusGeometry(0.62, 0.24, 6, 14), (f) => (Math.floor((f % 28) / 7) % 2 ? '#fff1e2' : '#ff8fa6'), at, rot);
/** 波頭が落ちて砕けた白い泡の山。x0〜x1 をふさぐ */
function whitewater(x0, x1, h, seed, extra) {
  const R = rng(seed), b = builder(), w = x1 - x0, hill = (u) => h * (0.62 + 0.38 * Math.sin(u * Math.PI * 1.6 + 0.5)) * smooth((1 - u) / 0.12 + 0.35) * smooth(u / 0.2 + 0.2);
  for (let i = 0; i < 5; i++) { const u = (i + 0.5) / 5; b.add(BALL, (f) => (f % 3 ? '#45b9b6' : '#7fd8c9'), [x0 + u * (w - 1.2), 0, -0.9], [0, i, 0], [Math.min(w / 7 + 0.3, (1 - u) * w + 0.5 * u), hill(u) * 0.95, 1.2]); }
  puffs(b, R, Math.round(w * 10), (i, n) => { const s = 0.3 + R() * 0.5, u = R(), y = R() ** 0.8 * hill(u); return [Math.min(x1 - s, Math.max(x0, x0 + u * w)), y, 0.9 - (y / h) * 1.1 + (R() - 0.5) * 0.7, s * (1.1 - 0.35 * (y / h))]; });
  extra?.(b);
  return b.done();
}

export function createWaveView(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const mat = (color, glow = 0.25, o = {}) => new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: glow, roughness: 0.6, flatShading: true, ...o });
  const flat = (geo, material) => new THREE.Mesh(geo, material);
  // --- サーファー：+Z を向き、板は進む向き（横）へ。原点は板の上 ---
  const surfer = new THREE.Group(), body = new THREE.Group();
  const skin = mat('#c98455', 0.3), suit = mat('#ffd23c', 0.4), hair = mat('#f3d38a', 0.35), shade = mat('#20242c', 0.1), board = mat('#fff8ea', 0.35), stripe = mat('#ff5b4d', 0.45), teal = mat('#1fb8ad', 0.4);
  const limb = (a, b, w, m) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), mesh = flat(new THREE.CylinderGeometry(w * 0.85, w, d.length(), 7).translate(0, d.length() / 2, 0), m); mesh.position.copy(A); mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return mesh; };
  surfer.add(flat(new THREE.SphereGeometry(1, 16, 8).scale(1.75, 0.09, 0.4), board), flat(new THREE.BoxGeometry(3.1, 0.06, 0.11).translate(0, 0.07, 0), stripe), flat(new THREE.BoxGeometry(0.16, 0.07, 0.72).translate(0.75, 0.065, 0), teal), flat(new THREE.ConeGeometry(0.16, 0.4, 4).rotateX(Math.PI).translate(-1.25, -0.2, 0), stripe));
  body.add(
    limb([-0.62, 0.08, 0.05], [-0.42, 0.52, 0.2], 0.12, skin), limb([-0.42, 0.52, 0.2], [-0.1, 0.8, 0], 0.15, suit), limb([0.6, 0.08, 0.05], [0.5, 0.55, 0.2], 0.12, skin), limb([0.5, 0.55, 0.2], [0.1, 0.8, 0], 0.15, suit), // 曲げた脚
    limb([0, 0.74, 0], [0.12, 1.42, 0.12], 0.26, skin),
    flat(new THREE.SphereGeometry(0.25, 12, 9).translate(0.2, 1.78, 0.18), skin), flat(new THREE.SphereGeometry(0.29, 9, 6).scale(1, 0.8, 1).translate(0.15, 1.89, 0.08), hair), flat(new THREE.ConeGeometry(0.2, 0.62, 6).rotateZ(1.9).translate(-0.2, 1.75, 0.02), hair),
    flat(new THREE.BoxGeometry(0.4, 0.1, 0.1).translate(0.21, 1.79, 0.4), shade), flat(new THREE.BoxGeometry(0.18, 0.05, 0.04).translate(0.22, 1.65, 0.41), board),
  );
  const armL = limb([0, 0, 0], [-0.85, 0.28, 0.1], 0.1, skin), armR = limb([0, 0, 0], [0.85, 0.2, 0.15], 0.1, skin);
  const arms = [new THREE.Group(), new THREE.Group()]; arms[0].add(armL); arms[1].add(armR); arms[0].position.set(-0.08, 1.38, 0.1); arms[1].position.set(0.32, 1.38, 0.14); body.add(...arms);
  surfer.add(body); surfer.scale.setScalar(1.55); root.add(surfer);
  surfer.traverse((m) => { if (m.isMesh) m.castShadow = true; });

  const paint = paintMaterial();
  const FILL = [ // 空く車線ごとの、左のふさぎ方
    whitewater(-9.4, -5.3, 1.9, 6, (b) => ballOf(b, [-6.6, 1.7, 1], 0.6)),
    whitewater(-9.4, -1.9, 3.3, 7, (b) => { plank(b, [-3.9, 2.7, 0.7], [0.1, 0.2, 0.45], '#ffc24a', '#ff6f61'); ballOf(b, [-2.7, 1.5, 1.5], 0.55); parasol(b, [-7.2, 2.6, 0.4], [0.5, 0, 0.5]); }),
    whitewater(-9.4, 1.5, 3.5, 8, (b) => { plank(b, [-0.2, 2.7, 0.8], [0.1, -0.2, -0.4], '#fff1e2', '#1fa79c'); plank(b, [-5.4, 2.8, 0.3], [0.1, 0.2, 0.6], '#ff8f7a', '#fff1e2'); parasol(b, [-3.1, 2.9, 0.6], [0.6, 0, -0.35]); ring(b, [0.6, 1.1, 1.7], [0.3, 0.3, 0]); ballOf(b, [-1.8, 1.4, 1.7], 0.5); }),
  ];
  // 合図：空いた車線の路面を流れる青緑の矢印
  const teal2 = new THREE.MeshBasicMaterial({ color: '#12cdbb', transparent: true, opacity: 0.92, depthWrite: false, side: THREE.DoubleSide });
  const chevron = new THREE.ShapeGeometry(new THREE.Shape([[-1.1, -0.5], [0, 0.5], [1.1, -0.5], [1.1, 0.15], [0, 1.15], [-1.1, 0.15]].map(([x, y]) => V(x, y)))).rotateX(-Math.PI / 2);
  const slots = SIZE.map((size, k) => {
    const g = new THREE.Group(), front = flat(barrel(size, 5 + k * 9), paint), fill = flat(FILL[0], paint);
    front.castShadow = fill.castShadow = true;
    const flow = [0, 1, 2, 3].map(() => { const m = flat(chevron, teal2); m.renderOrder = 1; g.add(m); return m; });
    g.add(front, fill); root.add(g);
    return { g, size, front, fill, flow, x: 0, top: 0 };
  });

  // しぶき：ふだんは波頭から落ち、抜けた瞬間にはじける
  const R = rng(9), DN = 90, m4 = new THREE.Matrix4(), dots = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial(), DN);
  const seeds = Array.from({ length: DN }, (_, i) => { dots.setColorAt(i, C(['#fff6ea', '#ffffff', '#bdeee0', '#ffd9c8'][i % 4])); return [R(), R(), R(), R(), 0.07 + R() * 0.17]; });
  dots.frustumCulled = false; root.add(dots);

  const hide = () => { root.visible = false; };
  let lastX = 0, lean = 0, lastT = 0;
  return {
    hide,
    warm(draw) { root.visible = true; for (const s of slots) s.g.visible = true; draw(); hide(); },
    sync(run, time) {
      const t = run?.t, over = (w) => (w.burst || w.clear) + 1.2;
      const set = run?.waves?.find((w) => t < over(w.set.waves.at(-1)))?.set;
      if (!set || t < set.waves[0].rise) { hide(); return; }
      root.visible = true;
      const W = set.waves, last = W.at(-1), cur = Math.max(0, W.findIndex((w) => t < (w.burst || w.clear))), now = t < (last.burst || last.clear) ? cur : W.length - 1;
      slots.forEach((s, k) => {
        const w = W[k]; s.g.visible = !!w && t > w.rise && t < over(w); if (!s.g.visible) return;
        const z = -run.gapTo(w.o), gone = w.burst ? t - w.burst : -1, wx = run.laneX(w.way);
        const fall = Math.max(smooth((z - 0.4) / 6), gone < 0 ? 0 : smooth(gone / 0.35)); // 抜けたあとは崩れて、カメラをふさがない
        const up = smooth((t - w.rise) / 1.4), come = slam((t - w.land) / (w.lock - w.land));
        const duck = k === now ? 1 - 0.62 * smooth(run.y / 2.6) : 1; // 飛び越えるときは低くなる
        const edge = wx + 1.75, rest = edge - 0.12 * s.size; // ふもとが、空く車線のすぐ右に来る
        s.g.position.z = z;
        s.x = rest + 34 * (1 - come) - 3 * fall;
        const sy = Math.max(0.03, (0.25 + 0.75 * up) * (0.72 + 0.28 * clamp(come)) * duck * (1 - 0.95 * fall)), bob = Math.sin(time * 2.6 + k * 2);
        s.front.position.set(s.x + 0.12 * bob, -0.05, 0); s.front.scale.set(1, sy * (1 + 0.012 * bob), 1); s.front.rotation.z = 0.012 * bob;
        s.top = s.size * sy;
        const pop = slam((t - w.lock + 0.4) / 0.4);
        s.fill.geometry = FILL[w.way]; s.fill.visible = t > w.lock - 0.4 && fall < 0.95;
        s.fill.scale.set(1, Math.max(0.02, pop * (1 + 0.04 * Math.sin(time * 4 + k)) * (1 - fall)), 1); s.fill.position.z = 0.6;
        const room = k ? 26 : 16;
        s.flow.forEach((m, i) => { const q = (i / 4 + time * 0.9) % 1; m.position.set(wx, 0.07 + k * 0.01, room - q * (room - 2)); m.visible = t > w.lock && fall < 0.05 && gone < 0 && z + m.position.z < -3; });
      });
      // サーファー：空いた車線の真上に乗り、抜けるたびに次の波へ飛び移る
      const on = slots[now], w = W[now], prev = W[now - 1], perch = (s) => [s.x - 0.03 * s.size, s.top * 1.03 + 0.25, s.g.position.z + 0.5];
      let [sx, sy, sz] = perch(on);
      if (prev) { const from = prev.burst || prev.clear, h = smooth((t - from) / 0.55), arc = 4 * h * (1 - h), x0 = run.laneX(prev.way), z0 = -run.gapTo(prev.o) * 0 + 0.5; sx = x0 + (sx - x0) * h; sy = 6 + (sy - 6) * h + 3 * arc; sz = z0 - 6 + (sz - z0 + 6) * h; surfer.rotation.x = 0.1 - Math.PI * 2 * h * (h < 1); } else surfer.rotation.x = 0.1;
      const dt = Math.max(1e-3, t - lastT), vx = t > lastT ? (sx - lastX) / dt : 0; lastX = sx; lastT = t;
      lean += (Math.max(-1, Math.min(1, vx / 14)) - lean) * Math.min(1, dt * 12);
      const done = t - (last.burst || last.clear);
      surfer.visible = t > W[0].rise + 0.6 && done < 0.9;
      if (done > 0) { sx = run.laneX(last.way) + done * 9; sy = 7 + done * 12 - done * done * 12; sz = -4 - done * 30; surfer.rotation.x = -done * 7; }
      surfer.position.set(sx, sy, sz); surfer.rotation.y = -0.25 * lean; surfer.rotation.z = -0.3 * lean + 0.06 * Math.sin(time * 4);
      surfer.scale.setScalar(1.5 + 0.2 * now);
      arms[0].rotation.z = 0.3 * Math.sin(time * 6); arms[1].rotation.z = 0.3 * Math.sin(time * 6 + 2);
      // しぶき
      const hitAt = W.map((v) => v.burst || (v.hit + v.clear) / 2 - 0.1).filter((a) => a <= t).at(-1), s = t - (hitAt ?? -9), boom = s < 0.75;
      seeds.forEach(([a, b, c, d, size], i) => {
        let x, y, z, k = size;
        if (boom && i % 2) { x = run.x + (a - 0.5) * 9 + (a - 0.5) * 9 * s; y = Math.max(0.05, 1 + b * 5 + (3 + c * 8) * s - 16 * s * s); z = -3 - d * 5 - s * 10; }
        else { const q = (c + time * (0.7 + d * 0.5)) % 1; x = on.x - on.size * (0.4 + a * 0.24) - q * 1.6; y = Math.max(0.1, on.top * 0.78 * (1 - q * q)); z = on.g.position.z + 0.4 + d * 2; k *= on.size / 7.4; if (z > -1 || !on.g.visible) k = 0.0001; }
        dots.setMatrixAt(i, m4.makeScale(k, k * 1.4, k).setPosition(x, y, z));
      });
      dots.instanceMatrix.needsUpdate = true;
    },
  };
}
