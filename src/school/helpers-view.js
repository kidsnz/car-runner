import * as THREE from 'three';
import { DOOR } from '../school-run.js';
import { SHADE, SKIN, arc, ball, box, disc, loft, rig, rigMaterial, stroke, tube } from './kid.js';

// 廊下で助けてくれる2人：給食のおばちゃん（dash）と保健室の先生（shield）。白と若草色、光の輪、にこにこ顔。
// 人の前は +Z（走ってくる小学生のほう）。形は右の壁ぎわに立つ向きで作り、左では左右を裏返す
const { sin, cos, abs, min, max } = Math, TAU = Math.PI * 2, SIDES = [-1, 1];
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), ease = (v) => { const k = clamp(v); return k * k * (3 - 2 * k); };
const GREEN = '#6fcf6a', LEAF = '#4fae55', PALE = '#c9f2c2', WHITE = '#fbfdfb', FOLD = '#dbe7e0', INK = '#1d1a22', STEEL = '#cfd8e0';
const WALL_X = 5.4, VIEW = 175, BEHIND = -9, AHEAD = 3.4; // 立つ位置・見える距離・消す距離・取れる物より何 m 先に立つか

// ---- 人 ----
const person = (kind) => rig((part) => {
  const aunt = kind === 'dash', wide = aunt ? 1.18 : 0.9;
  part('hip', null, [0, 0.95, 0], (b) => {
    const f = b.fix;
    if (aunt) { // かっぽう着
      loft(f, (i, k) => (i === 0 ? GREEN : k % 2 ? WHITE : FOLD), [[-0.42, 1.62, 1.12], [-0.32, 1.6, 1.1], [0.2, 1.42, 1.0], [0.8, 1.3, 0.9], [1.12, 1.16, 0.76], [1.25, 0.7, 0.55]]);
      for (const s of SIDES) { box(f, PALE, 0.42, 0.34, 0.04, s * 0.34, -0.02, 0.54); box(f, GREEN, 0.42, 0.07, 0.05, s * 0.34, 0.16, 0.54); }
      box(f, GREEN, 0.5, 0.09, 0.05, 0, 1.12, 0.36); for (const s of SIDES) f.add(new THREE.ConeGeometry(0.12, 0.24, 4), GREEN, [s * 0.15, 0.98, 0.45], [0, 0, s * 1.2]); // 胸のリボン
    } else { // 白衣
      loft(f, (i, k) => (k % 2 ? WHITE : FOLD), [[-0.45, 1.14, 0.8], [0.25, 0.92, 0.64], [0.8, 1.0, 0.66], [1.1, 1.04, 0.62], [1.24, 0.6, 0.46]]);
      const c = new THREE.Color(GREEN); f.quad(c, [-0.13, -0.44, 0.42], [0.13, -0.44, 0.42], [0.14, 0.3, 0.345], [-0.14, 0.3, 0.345]); f.quad(c, [-0.14, 0.3, 0.345], [0.14, 0.3, 0.345], [0.24, 1.14, 0.33], [-0.24, 1.14, 0.33]);
      for (const s of SIDES) { f.tri(new THREE.Color('#ffffff'), [s * 0.12, 1.2, 0.3], [s * 0.42, 1.12, 0.33], [s * 0.15, 0.5, 0.37]); box(f, FOLD, 0.26, 0.05, 0.03, s * 0.33, 0.12, 0.36); }
      f.add(new THREE.OctahedronGeometry(0.09), LEAF, [0.32, 0.75, 0.36]);
    }
  });
  part('head', 'hip', [0, 1.18, 0], (b) => {
    const f = b.fix; loft(f, (i, k) => (i === 0 ? SHADE : k % 2 ? SKIN : '#e9af82'), [[0, 0.62, 0.55], [0.16, 1.0, 0.86], [0.62, 1.04, 0.9], [0.92, 0.84, 0.74]], 0.25);
    if (aunt) { // 三角巾
      loft(f, (i, k) => (i === 0 ? GREEN : k % 2 ? WHITE : '#eef7ef'), [[0.62, 1.12, 0.98, -0.02], [0.73, 1.12, 0.98, -0.02], [0.98, 0.9, 0.8, -0.04], [1.12, 0.44, 0.4, -0.06]], 0.27);
      f.tri(new THREE.Color(WHITE), [-0.45, 0.7, -0.5], [0.45, 0.7, -0.5], [0, 0.1, -0.62]); for (const s of SIDES) { ball(f, '#5a4038', s * 0.5, 0.5, 0.05, 0.1, 0.19, 0.2, [5, 4]); f.tri(new THREE.Color(GREEN), [0, 0.66, -0.52], [s * 0.42, 0.78, -0.62], [s * 0.38, 0.46, -0.6]); }
    } else { // 茶色い髪とおだんご
      const H = '#8a5a3c', H2 = '#9c6a48'; loft(f, (i, k) => (k % 2 ? H : H2), [[0.1, 0.9, 0.3, -0.36], [0.5, 1.14, 0.66, -0.2], [0.74, 1.14, 0.98, -0.04], [1.02, 0.7, 0.64, -0.06]], 0.26);
      ball(f, H2, 0, 1.16, -0.12, 0.27, 0.24, 0.27); f.add(new THREE.TorusGeometry(0.2, 0.05, 4, 7).rotateX(Math.PI / 2), GREEN, [0, 1.0, -0.1]);
      for (const s of SIDES) { f.tri(new THREE.Color(H), [s * 0.02, 0.86, 0.47], [s * 0.54, 0.8, 0.42], [s * 0.5, 0.52, 0.44]); box(f, H, 0.08, 0.5, 0.2, s * 0.53, 0.5, 0.22); }
    }
    for (const s of SIDES) { // にこにこ
      stroke(f, INK, arc(s * 0.24, 0.38, 0.14, 0.13, 0.12, Math.PI - 0.12, 5), 0.06, 0.475); disc(f, '#ff9d8c', s * 0.36, 0.27, 0.42, 0.12, 0.085, 0.05, 1);
      box(f, aunt ? '#5a4038' : '#8a5a3c', 0.22, aunt ? 0.06 : 0.045, 0.04, s * 0.24, 0.585, 0.47, [0, 0, -s * 0.12]);
    }
    box(f, SHADE, 0.1, 0.08, 0.1, 0, 0.32, 0.47);
    const m = arc(0, 0.22, aunt ? 0.22 : 0.16, aunt ? 0.2 : 0.14, Math.PI, TAU, 7), c = new THREE.Color('#8c2a2f'); for (let i = 0; i < 7; i++) f.tri(c, [0, 0.22, 0.475], [...m[i], 0.475], [...m[i + 1], 0.475]);
    box(f, '#ffffff', aunt ? 0.36 : 0.26, 0.055, 0.02, 0, 0.19, 0.48); disc(f, '#ff7d7d', 0, 0.09, 0.478, 0.08, 0.035, 0.008, 1, 6);
  });
  for (const s of SIDES) { // A = 車線へ差し出す手（-x）、B = 壁がわの手
    const n = s < 0 ? 'A' : 'B', r = aunt ? 0.25 : 0.17;
    part('arm' + n, 'hip', [s * wide * 0.5, 1.02, 0], (b) => { loft(b.fix, (i, k) => (k % 2 ? WHITE : FOLD), [[-0.6, r * 1.5, r * 1.5], [-0.3, r * 2.1, r * 2.1], [0.06, r * 1.6, r * 1.6]]); });
    part('bump' + n, 'arm' + n, [s * 0.02, -0.34, 0], (b) => ball(b.fix, SKIN, s * 0.18, 0, 0, 0.27, 0.27, 0.25)); // 力こぶ
    part('fore' + n, 'arm' + n, [0, -0.56, 0], (b) => { tube(b.fix, aunt ? GREEN : WHITE, 0.15, 0.16, -0.12, 0.04); tube(b.fix, SKIN, 0.105, 0.12, -0.42, -0.1); ball(b.fix, SKIN, 0, -0.52, 0, 0.2, 0.2, 0.2, [6, 5]); });
    part('leg' + n, null, [s * 0.27, 0.62, 0], (b) => { tube(b.fix, aunt ? '#7f8fa8' : '#5d7f6b', 0.14, 0.2, -0.5, 0.1); loft(b.fix, (i, k) => (k % 2 ? WHITE : FOLD), [[-0.62, 0.32, 0.56, 0.1], [-0.46, 0.3, 0.52, 0.09], [-0.36, 0.2, 0.26, 0]]); });
  }
  part('tool', 'foreB', [0, -0.52, 0], (b) => {
    if (aunt) { // 大きなおたま
      box(b.fix, STEEL, 0.08, 1.15, 0.08, 0, -0.5, 0); box(b.fix, LEAF, 0.13, 0.4, 0.13, 0, 0.02, 0);
      b.fix.add(new THREE.SphereGeometry(0.36, 8, 4, 0, TAU, 0, Math.PI / 2), (k) => (k % 3 ? STEEL : '#eef3f7'), [0, -1.15, 0.12], [-1.35, 0, 0]); b.fix.add(new THREE.CircleGeometry(0.33, 8), '#9aa7b4', [0, -1.15, 0.13], [0.22, 0, 0]);
    } else { // 救急箱
      box(b.fix, LEAF, 0.4, 0.06, 0.08, 0, -0.06, 0); for (const s of SIDES) box(b.fix, LEAF, 0.06, 0.16, 0.08, s * 0.18, -0.13, 0);
      box(b.fix, '#ffffff', 0.86, 0.56, 0.4, 0, -0.48, 0); box(b.fix, GREEN, 0.88, 0.07, 0.42, 0, -0.34, 0); box(b.fix, LEAF, 0.36, 0.12, 0.03, 0, -0.55, 0.21); box(b.fix, LEAF, 0.12, 0.36, 0.03, 0, -0.55, 0.212);
    }
  });
});

// ---- 取れる物（原点 = まん中）----
const gift = {
  dash: () => rig((part) => { // 山盛りカレーと牛乳
    part('all', null, [0, 0, 0], (b) => {
      const f = b.fix; loft(f, (i, k) => (k % 2 ? GREEN : LEAF), [[-0.62, 2.1, 1.3], [-0.5, 2.3, 1.5]], 0.12); loft(f, PALE, [[-0.5, 2.08, 1.28], [-0.485, 2.08, 1.28]], 0.12);
      f.add(new THREE.CylinderGeometry(0.74, 0.46, 0.2, 10), (k) => (k % 2 ? '#ffffff' : '#e6edf2'), [-0.3, -0.38, 0]);
      loft(f, (i, k) => (k % 2 ? '#fffdf5' : '#f1ecdd'), [[-0.3, 1.24, 1.16, 0, -0.3], [0.02, 1.12, 1.02, 0, -0.32], [0.4, 0.76, 0.7, 0, -0.32], [0.62, 0.3, 0.3, 0, -0.32]], 0.29); // ごはんの山
      loft(f, (i, k) => (k % 2 ? '#a8571a' : '#8f4712'), [[-0.29, 1.3, 0.8, 0.32, -0.3], [-0.12, 1.2, 0.72, 0.3, -0.3], [0.22, 0.8, 0.5, 0.22, -0.26], [0.45, 0.44, 0.3, 0.12, -0.28]], 0.28); // カレー
      for (const [x, y, z, c] of [[-0.62, -0.02, 0.62, '#ff8a2a'], [-0.05, 0.12, 0.56, '#ffd76a'], [-0.4, 0.26, 0.48, '#ff8a2a'], [0.1, -0.12, 0.66, '#ff8a2a']]) box(f, c, 0.2, 0.18, 0.18, x, y, z, [0.4, x * 3, 0.5]);
      loft(f, (i, k) => (i === 3 ? GREEN : k % 2 ? '#ffffff' : '#e3eef6'), [[-0.48, 0.4, 0.4, 0, 0.76], [0.12, 0.4, 0.4, 0, 0.76], [0.3, 0.24, 0.24, 0, 0.76], [0.46, 0.28, 0.28, 0, 0.76], [0.56, 0.28, 0.28, 0, 0.76]]); // 牛乳びん
      box(f, GREEN, 0.3, 0.18, 0.02, 0.76, -0.14, 0.205);
    });
    for (let i = 0; i < 3; i++) part('s' + i, 'all', [0, 0, 0], (b) => ball(b.fix, '#ffffff', 0, 0, 0, 0.2, 0.24, 0.2, [6, 4])); // 湯気
  }),
  shield: () => rig((part) => { // 若草色のハートに、大きなばんそうこう
    part('all', null, [0, 0, 0], (b) => {
      const pts = [[0, -0.95], [-0.62, -0.4], [-0.98, 0.1], [-0.95, 0.55], [-0.62, 0.8], [-0.25, 0.74], [0, 0.46], [0.25, 0.74], [0.62, 0.8], [0.95, 0.55], [0.98, 0.1], [0.62, -0.4]], n = pts.length, g = (c) => new THREE.Color(c);
      for (let i = 0; i < n; i++) { const p = pts[i], q = pts[(i + 1) % n], I = (v) => [v[0] * 0.72, v[1] * 0.72 + 0.02]; for (const s of SIDES) { b.fix.quad(g(i % 2 ? GREEN : '#82dc7c'), [...p, s * 0.1], [...q, s * 0.1], [...I(q), s * 0.3], [...I(p), s * 0.3]); b.fix.tri(g('#98ea90'), [0, 0, s * 0.33], [...I(p), s * 0.3], [...I(q), s * 0.3]); } b.fix.quad(g(LEAF), [...p, 0.1], [...q, 0.1], [...q, -0.1], [...p, -0.1]); }
    });
    part('aid', 'all', [0, 0, 0.4], (b) => {
      const f = b.fix; f.add(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 10).rotateX(Math.PI / 2), '#f2c48f', [-0.86, 0, 0]); f.add(new THREE.CylinderGeometry(0.3, 0.3, 0.1, 10).rotateX(Math.PI / 2), '#f2c48f', [0.86, 0, 0]);
      box(f, '#f2c48f', 1.72, 0.6, 0.1, 0, 0, 0); box(f, '#fff7ea', 0.62, 0.62, 0.14, 0, 0, 0); for (const s of SIDES) for (const x of [0.55, 0.8]) for (const y of SIDES) box(f, '#c98f5a', 0.07, 0.07, 0.12, s * x, y * 0.12, 0);
    });
  }),
};

// ---- 光の輪と、ふきだし ----
function glow(rings, n = 28) { // rings = [[半径, 色, 濃さ], …] を内から外へつないだ、ふわっとした円（xy 平面）
  const pos = [], col = [], put = (k, [r, c, a]) => { const q = (k / n) * TAU; pos.push(cos(q) * r, sin(q) * r, 0); col.push(...new THREE.Color(c).toArray(), a); };
  for (let i = 0; i < rings.length - 1; i++) for (let k = 0; k < n; k++) for (const [a, b] of [[k, i], [k + 1, i], [k + 1, i + 1], [k, i], [k + 1, i + 1], [k, i + 1]]) put(a, rings[b]);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); return g;
}
const WORDS = { dash: 'たんと食べな!', shield: 'おだいじに!' };
function bubbles() { // 1枚の canvas に、ふきだし2つ
  const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d'); g.textAlign = 'center'; g.textBaseline = 'middle';
  Object.values(WORDS).forEach((word, i) => {
    const y = i * 256; g.beginPath(); g.roundRect(14, y + 14, 484, 176, 80); const tail = new Path2D(`M226 ${y + 176} L256 ${y + 242} L286 ${y + 176} Z`); g.fillStyle = '#ffffff'; g.strokeStyle = LEAF; g.lineWidth = 16; g.lineJoin = 'round'; g.stroke(); g.stroke(tail); g.fill(); g.fill(tail);
    g.fillStyle = '#2f7a3a'; let px = 80; do g.font = `900 ${px--}px "Hiragino Sans","Hiragino Maru Gothic ProN",sans-serif`; while (g.measureText(word).width > 420); g.fillText(word, 256, y + 104);
  });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function createHelpers(scene) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);
  const none = new THREE.Color('#ffffff'), skin = rigMaterial({ body: none, roof: none, wheels: none }, 0.42);
  const light = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide }), speech = new THREE.MeshBasicMaterial({ map: bubbles(), transparent: true, depthWrite: false });
  const halo = glow([[0, '#ffffff', 0.1], [1.0, '#ffffff', 0.12], [1.42, '#c8f5c0', 0.4], [1.45, GREEN, 0.95], [1.6, GREEN, 0.95], [1.64, '#a8eba0', 0.45], [2.15, '#a8eba0', 0]]);
  const floor = glow([[0.5, PALE, 0], [1.05, '#a8eba0', 0.5], [1.1, GREEN, 0.95], [1.32, GREEN, 0.95], [1.36, '#a8eba0', 0.45], [1.7, '#a8eba0', 0]]).rotateX(-Math.PI / 2);
  const word = Object.fromEntries(['dash', 'shield'].map((k, i) => { const g = new THREE.PlaneGeometry(3.3, 1.65), uv = g.attributes.uv; for (let j = 0; j < 4; j++) uv.setY(j, uv.getY(j) * 0.5 + (i ? 0 : 0.5)); return [k, g]; }));
  const make = { dash: [person('dash'), gift.dash()], shield: [person('shield'), gift.shield()] };
  const build = (type) => {
    const g = new THREE.Group(), add = (geo, m, order, to = g) => { const q = new THREE.Mesh(geo, m); q.renderOrder = order; to.add(q); return q; };
    const who = make[type][0](skin), it = make[type][1](skin), body = new THREE.Group(), prize = new THREE.Group(); who.mesh.name = `${type}-person`; it.mesh.name = `${type}-item`;
    body.add(who.mesh); prize.add(it.mesh); g.add(body, prize);
    const e = { type, g, body, prize, w: who.bone, i: it.bone, back: add(halo, light, 1, body), ring: add(halo, light, 1, prize), floor: add(floor, light, 1), say: add(word[type], speech, 5), item: null };
    e.back.position.set(-0.5, 2.45, -0.9); e.ring.position.z = -0.7; g.visible = false; root.add(g); return e;
  };
  const pool = { dash: [], shield: [] }, live = [];
  const fill = () => { for (const k in pool) while (pool[k].length + live.filter((e) => e.type === k).length < 3) pool[k].push(build(k)); };
  const free = (i) => { const e = live[i]; e.g.visible = false; e.item = null; pool[e.type].push(e); live[i] = live[live.length - 1]; live.pop(); };
  let current = null;

  function pose(e, run, t) {
    const { item, w, i: b } = e, gap = run.gapTo(item), x = run.laneX(item.lane), side = item.lane === 1 ? (item.id % 2 ? 1 : -1) : item.lane - 1, aunt = e.type === 'dash', far = clamp((gap - 25) / 75);
    const since = item.got ? max(0, run.t - item.ta) : -1, won = since < 0 ? 0 : ease(since / 0.12), reach = ease((62 - gap) / 30) * (1 - won), u = t * 5 + item.id * 1.7;
    // 人：ドアの前には立たない。取ってくれたら、うれしくて少しだけ一緒に走る
    let D = run.dist() + gap + AHEAD; const near = D - DOOR.first - Math.round((D - DOOR.first) / DOOR.every) * DOOR.every; if (abs(near) < 3.1) D += (near < 0 ? -3.1 : 3.1) - near;
    const hop = abs(sin(u)) * (0.1 + 0.2 * won + 0.12 * far);
    e.body.position.set(side * WALL_X, hop, run.dist() - D - (won ? 5 * ease(since / 0.5) : 0)); e.body.scale.set(side, 1, 1).multiplyScalar(1 + 0.22 * far); e.body.rotation.y = -side * (0.32 * reach + 0.12);
    w.hip.rotation.set(0.1 * reach, 0, 0.05 * sin(u) + 0.24 * reach); w.head.rotation.set(-0.05, 0, 0.1 * sin(u * 0.5) - 0.12 * reach);
    w.legA.rotation.z = 0.05 + 0.1 * reach; w.legB.rotation.z = 0.1 + 0.16 * reach; w.legB.position.y = 0.62 + 0.06 * reach;
    const wave = sin(t * 9 + item.id), flex = aunt ? won : 0, hi = aunt ? 0 : won;
    // A：差し出す手。B：おたま・救急箱を高く掲げて振る。取ったあと：力こぶ／両手でバイバイ
    w.armA.rotation.set(-0.35 * reach, 0, -(2.3 + 0.3 * wave) * (1 - reach) * (1 - won) - 1.42 * reach - 1.5 * flex - (2.45 + 0.45 * sin(t * 16)) * hi); w.foreA.rotation.z = -0.2 * (1 - won) - (1.75 + 0.12 * sin(t * 14)) * flex - 0.2 * hi;
    const up = aunt ? 2.55 + 0.32 * wave : 1.5 + 0.1 * wave; w.armB.rotation.z = up * (1 - won) + 1.5 * flex + (2.45 - 0.45 * sin(t * 16)) * hi; w.foreB.rotation.z = (aunt ? 0.1 : 0) * (1 - won) + 1.75 * flex + 0.2 * hi;
    w.tool.rotation.z = aunt ? 0 : -w.armB.rotation.z - w.foreB.rotation.z; w.tool.scale.setScalar(aunt ? 1 : 1 - 0.999 * won);
    w.bumpA.scale.setScalar(0.001 + flex * (1 + 0.15 * sin(t * 14))); w.bumpB.scale.setScalar(0.001 + flex * (1 + 0.15 * sin(t * 14)));
    e.back.scale.setScalar((0.72 + 0.03 * sin(t * 3)) / (1 + 0.22 * far)); e.back.position.y = 2.45 - hop;
    // 取れる物：遠いほど大きく見せる。取ると、はじけて消える
    const gone = item.got ? 1 - ease(since / 0.12) : 1, size = (1 + 0.85 * far) * gone; e.prize.visible = e.floor.visible = gone > 0.01 && !(item.done && !item.got && gap < -3);
    e.prize.position.set(x, 1.45 + 0.75 * far + 0.12 * sin(t * 3 + item.id), -gap); e.prize.scale.setScalar(size); e.prize.rotation.y = 0.22 * sin(t * 1.9); e.ring.scale.setScalar(0.92 + 0.05 * sin(t * 4)); e.ring.rotation.z = t * 0.4;
    e.floor.position.set(x, 0.06, -gap); e.floor.scale.setScalar((1 + 0.08 * sin(t * 4)) * gone);
    if (aunt) { b.all.rotation.set(0.42, 0, 0.05 * sin(t * 2.3)); for (let i = 0; i < 3; i++) { const p = (t * 0.7 + i / 3) % 1, s = b['s' + i]; s.position.set(-0.3 + 0.16 * sin(p * 6 + i * 2), 0.65 + p * 0.95, 0.1); s.scale.setScalar(0.001 + sin(p * Math.PI) * 0.95); } }
    else { const beat = 1 + 0.07 * max(0, sin(t * 7)); b.all.scale.setScalar(beat); b.aid.rotation.z = 0.5 + 0.06 * sin(t * 2.6); }
    // ふきだし
    const talk = ease((58 - gap) / 8) * (won ? 1 + 0.12 * sin(since * 20) * max(0, 1 - since * 3) : 1), z = e.body.position.z; e.say.visible = talk > 0.02 && !(item.done && !item.got);
    e.say.scale.set(talk, talk, 1); e.say.position.set(side * 4.55, 4.85 + 0.06 * sin(t * 4), z + 0.3);
  }

  return {
    hide() { root.visible = false; },
    warm(draw) {
      fill(); root.visible = true; const all = [pool.dash[0], pool.shield[0]].filter(Boolean);
      for (const e of all) { e.g.visible = e.prize.visible = e.floor.visible = e.say.visible = true; e.g.traverse((o) => { if (!o.isSkinnedMesh) o.frustumCulled = false; }); }
      draw(); for (const e of all) { e.g.visible = false; e.g.traverse((o) => { if (!o.isSkinnedMesh) o.frustumCulled = true; }); } root.visible = false;
    },
    sync(run, time) {
      if (run !== current) { for (let i = live.length - 1; i >= 0; i--) free(i); current = run; }
      root.visible = !!run && !run.inside; if (!root.visible) return;
      for (const item of run.items) {
        if (item.type === 'jump') continue;
        const d = run.gapTo(item); if (d < BEHIND || d > VIEW || run.offScreen?.(item.ta) || live.some((e) => e.item === item)) continue;
        if (live.length >= 3) break;
        const e = pool[item.type].pop() || build(item.type); e.item = item; e.g.visible = true; live.push(e);
      }
      for (let i = live.length - 1; i >= 0; i--) { const d = run.gapTo(live[i].item); if (d < BEHIND - 6 || d > VIEW || run.offScreen?.(live[i].item.ta)) free(i); else pose(live[i], run, time); }
    },
  };
}
