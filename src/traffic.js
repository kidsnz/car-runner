import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { CFG } from './config.js';
import { CUT } from './shortcut-run.js';

// ほかの車・工事の柵・コイン。色あいではなく、形と明るさで見分ける。奥は -Z、カメラは +Z 側。
const BEHIND = -25;  // ここまで後ろへ行ったら消す
const LAMP = 0.05;   // ランプの出っぱり（全長に含める）

const mat = (color) => new THREE.MeshStandardMaterial({ color, roughness: 0.7 });
const light = (color, fog = true) => new THREE.MeshBasicMaterial({ color, fog });
const box = (w, h, d, x, y, z) => new THREE.BoxGeometry(w, h, d).translate(x, y, z);

// 種類ごとの部品：[形, 材質, 影を落とすか]。形も材質も全員で使い回す
function createParts() {
  const grey = mat('#555a62'), white = mat('#f1f1ee'), glass = mat('#23262b'), black = mat('#17181a');
  const tail = light('#ff3b30');
  const dark = mat('#2b2d33'), eye = light('#ff2a1c', false), blinker = light('#4a3305');
  const head = light('#ffedb8', false); // 霧に消されず、遠くから先に見える
  const amber = light('#ffb000');
  const gold = new THREE.MeshStandardMaterial({ color: '#f0d890', roughness: 0.4, emissive: '#6b5520' });

  const facet = (color) => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });
  const stone = facet('#a89f92'), moss = facet('#7f9a4a'), bark = facet('#6e4c36'), wood = facet('#e8c48c');

  const pair = (w, h, y, z) => mergeGeometries([-1, 1].map((s) => box(w, h, LAMP, s * (0.86 - w / 2), y, z)));
  const wheels = (zs) => mergeGeometries(zs.flatMap((z) => [-0.77, 0.77].map((x) =>
    new THREE.CylinderGeometry(0.36, 0.36, 0.26, 14).rotateZ(Math.PI / 2).translate(x, 0.36, z))));

  // 乗用車。face は前の向き（-1 = 自分と同じ、+1 = こちら向き）。ランプはいつもカメラ側
  const car = (len, face, paint, lamps) => {
    const z = -LAMP / 2, cabin = -face * 0.25;
    return [
      [box(1.8, 0.55, len - LAMP, 0, 0.62, z), paint, true],
      [box(1.5, 0.42, 2.0, 0, 1.1, cabin), glass, true],
      [box(1.56, 0.12, 1.7, 0, 1.36, cabin), paint, true],
      [wheels([-1.3, 1.3]), black, true],
      ...lamps(len / 2 - LAMP / 2),
    ];
  };

  const { slow, truck, monster, oncoming, barrier } = CFG.types;
  const L = truck.len, cab = 1.8, cargo = L - cab - 0.2 - LAMP;
  const blocks = (odd) => { // 白黒の市松：横4 × 縦2
    const geos = [];
    for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) {
      if ((i + j) % 2 === odd) geos.push(box(0.65, 0.5, barrier.len, (i - 1.5) * 0.65, 0.25 + j * 0.5, 0));
    }
    return mergeGeometries(geos);
  };

  // モンスタートラック：原点は2車線のまん中。幅は約5.4m
  const M = monster.len, big = (x, z) => new THREE.CylinderGeometry(1.05, 1.05, 1.15, 12).rotateZ(Math.PI / 2).translate(x, 1.05, z);
  const hub = (x, z) => new THREE.CylinderGeometry(0.5, 0.5, 1.2, 6).rotateZ(Math.PI / 2).translate(x, 1.05, z);
  const corners = (fn) => mergeGeometries([-2.1, 2.1].flatMap((x) => [-2.25, 2.25].map((z) => fn(x, z))));
  const monsterParts = [
    [corners(big), black, true],
    [corners(hub), white, false],
    [mergeGeometries([-2.25, 2.25].map((z) => box(3.4, 0.3, 0.3, 0, 1.05, z)).concat(box(1.4, 0.35, 5, 0, 1.25, 0))), glass, true],
    [mergeGeometries([
      box(3.9, 0.75, M - LAMP, 0, 1.85, -LAMP / 2),                                       // 車体
      box(0.25, 0.35, 2.7, -1.82, 2.4, 1.9), box(0.25, 0.35, 2.7, 1.82, 2.4, 1.9),        // 荷台のふち
      box(3.3, 0.12, 1.9, 0, 2.94, -0.55),                                                // 屋根
    ]), dark, true],
    [box(3.1, 0.66, 2.1, 0, 2.55, -0.55), glass, true],
    [mergeGeometries([-1.45, 1.45].map((x) => new THREE.CylinderGeometry(0.13, 0.13, 1.1, 8).translate(x, 2.75, 0.8))), white, true], // 排気管
    // 後ろ向きの顔：つり上がった赤い目と歯。目は霧の奥からも光る
    [mergeGeometries([-1, 1].map((s) => new THREE.BoxGeometry(1.15, 0.34, LAMP).rotateZ(s * 0.32).translate(s * 0.95, 2.0, M / 2 - LAMP / 2))), eye, false],
    [mergeGeometries([-1.25, -0.75, -0.25, 0.25, 0.75, 1.25].map((x) =>
      new THREE.ConeGeometry(0.27, 0.62, 4).rotateY(Math.PI / 4).rotateX(Math.PI).translate(x, 1.42, M / 2 - 0.05))), white, false],
    [mergeGeometries([-1.78, 1.78].map((x) => box(0.3, 0.5, LAMP, x, 1.75, M / 2 - LAMP / 2))), blinker, false],
  ];

  return {
    amber, blinker, grey,
    parts: {
      monster: monsterParts,
      slow: car(slow.len, -1, grey, (z) => [[pair(0.46, 0.2, 0.7, z), tail, false]]),
      truck: [
        [box(1.8, 1.85, cargo, 0, 1.475, L / 2 - LAMP - cargo / 2), grey, true], // 荷台の上端が 2.4
        [box(1.7, 1.55, cab, 0, 1.225, -L / 2 + cab / 2), grey, true],
        [box(1.5, 0.3, L - 1, 0, 0.5, 0), black, true],
        [wheels([-L / 2 + 1, L / 2 - 2.2, L / 2 - 1.2]), black, true],
        [pair(0.4, 0.26, 0.75, L / 2 - LAMP / 2), tail, false],
      ],
      oncoming: car(oncoming.len, 1, white, (z) => [
        [box(0.6, 0.3, LAMP / 2, 0, 0.64, z - LAMP / 4), black, false], // ライトを2つに分けて見せる
        [pair(0.56, 0.4, 0.66, z), head, false],
      ]),
      barrier: [
        [blocks(0), black, true],
        [blocks(1), white, true],
        [box(0.24, 0.24, 0.24, 0, 1.12, 0), amber, false],
      ],
      rock: [ // 近道の中：角ばった岩
        [new THREE.DodecahedronGeometry(1, 0).scale(1.35, 0.85, 0.85).rotateY(0.5).translate(0, 0.5, 0), stone, true],
        [new THREE.DodecahedronGeometry(0.5, 0).scale(1, 0.8, 1).translate(1.0, 0.25, 0.55), stone, true],
        [new THREE.DodecahedronGeometry(0.62, 0).scale(1.3, 0.35, 0.9).translate(-0.15, 1.2, 0), moss, false],
      ],
      log: [ // 苔むした丸太。切り口をこちらへ見せて、明るい年輪で気づかせる
        [new THREE.CylinderGeometry(0.44, 0.48, 3.0, 9).rotateZ(Math.PI / 2).translate(0, 0.46, 0), bark, true],
        [mergeGeometries([-1.51, 1.51].map((x) => new THREE.CylinderGeometry(0.4, 0.4, 0.04, 9).rotateZ(Math.PI / 2).translate(x, 0.46, 0))), wood, false],
        [new THREE.CylinderGeometry(0.4, 0.4, 0.06, 9).rotateX(Math.PI / 2).translate(0.75, 0.62, 0.5), wood, false],
        [new THREE.CylinderGeometry(0.17, 0.2, 0.7, 7).rotateX(Math.PI / 2.6).translate(0.75, 0.62, 0.28), bark, true],
        [new THREE.DodecahedronGeometry(0.5, 0).scale(1.5, 0.35, 0.8).translate(-0.5, 0.86, 0), moss, false],
      ],
      coin: [[new THREE.CylinderGeometry(0.45, 0.45, 0.12, 24).rotateX(Math.PI / 2), gold, false]],
    },
  };
}

export function createTraffic(scene) {
  const { parts, amber, blinker, grey } = createParts();
  const lampOn = new THREE.Color('#ffb000'), lampOff = new THREE.Color('#4a3305');
  const free = { slow: [], truck: [], monster: [], oncoming: [], barrier: [], coin: [], rock: [], log: [] };
  const active = [];        // いま出ている物 { type, id, mesh, seen }
  const byId = new Map();
  let current = null, frame = 0;

  function build(type) {
    const mesh = new THREE.Group();
    mesh.name = type;
    for (const [geo, material, shadow] of parts[type]) {
      const m = new THREE.Mesh(geo, material);
      m.castShadow = shadow;
      mesh.add(m);
    }
    scene.add(mesh);
    return { type, id: 0, mesh, seen: 0 };
  }

  function release(i) { // 隠して、次に使うために戻す
    const e = active[i];
    e.mesh.visible = false;
    e.mesh.rotation.set(0, 0, 0);
    byId.delete(e.id);
    free[e.type].push(e);
    active[i] = active[active.length - 1];
    active.pop();
  }

  function place(run, item, type, y) {
    const d = run.gapTo(item);
    if (d < BEHIND || d > CFG.view) return null;
    let e = byId.get(item.id);
    if (!e) {
      e = free[type].pop() || build(type);
      e.id = item.id;
      e.mesh.visible = true;
      byId.set(e.id, e);
      active.push(e);
    }
    e.seen = frame;
    e.mesh.position.set(run.laneX(item.lane), y, -d);
    return e.mesh;
  }

  return {
    setColor(color = '#555a62') { grey.color.set(color); },
    /** coinsOnly … ほかの車は描かず、コインだけ（障害物を専用の絵で描くステージ） */
    sync(run, time, coinsOnly = false) {
      if (run !== current) { // 新しい走りは id が 1 から始まるので、全部戻す
        for (let i = active.length - 1; i >= 0; i--) release(i);
        current = run;
      }
      if (!run) return; // 色を選ぶ画面では何も出さない
      frame++;
      for (let i = 0; i < run.obstacles.length; i++) {
        const o = run.obstacles[i], s = o.smash ? run.t - o.smash.t : 0;
        if (coinsOnly) break;
        if (run.hidden?.(o)) continue; // まだ次の雲に乗っていない車
        if (run.inside && !o.cut) continue; // 近道の中では、道の車は見えない
        if (s > (o.smash?.goal ? CUT.fly : 1.1) || o.shadow || !parts[o.type]) continue; // ボスの足などは boss-view が描く
        const mesh = place(run, o, o.type, 0);
        if (mesh && o.type === 'monster') { // 2車線のまん中へ。ゆっくり揺れながら進む
          const x = run.monsterX(o), sliding = o.slide && run.t > o.slide.at - 0.25 && run.t < o.slide.end;
          mesh.position.x = x;
          blinker.color.copy(sliding && (time * 3) % 1 < 0.6 ? lampOn : lampOff);
          mesh.position.y = 0.05 + 0.05 * Math.sin(time * 9 + o.id);
          const side = o.slide ? Math.sign(o.lane - o.slide.from) : 0;
          mesh.rotation.z = 0.02 * Math.sin(time * 4.5 + o.id) + (sliding ? side * 0.07 : 0); // ずれるときは外へ傾く
          mesh.rotation.y = sliding ? -side * 0.14 : 0;
        }
        if (!mesh || !o.smash) continue;
        if (o.smash.goal) { // 番人：回りながら、旧道の入口へ飛んでいく
          const g = o.smash.goal, k = s / CUT.fly, to = run.dist(g.tE) - run.dist();
          mesh.position.set(mesh.position.x + (CUT.mouth - mesh.position.x) * k, 2.2 * k + 34 * k * (1 - k), -3 - (to - 3) * k);
          mesh.rotation.set(-k * 14, k * 9, k * 5);
          continue;
        }
        // 吹き飛ぶ：回りながら、横と前へ
        mesh.position.x += o.smash.side * s * 11;
        mesh.position.y = 11 * s - 10 * s * s;
        mesh.position.z = Math.min(mesh.position.z, -4) - s * 22;
        mesh.rotation.set(-s * 7, s * 5 * o.smash.side, s * 4);
      }
      for (let i = 0; i < run.coins.length; i++) {
        const mesh = place(run, run.coins[i], 'coin', 0.9 + (run.coins[i].y || 0));
        if (mesh) mesh.rotation.y = time * 3;
      }
      for (let i = active.length - 1; i >= 0; i--) if (active[i].seen !== frame) release(i);
      amber.color.copy(time % 1 < 0.5 ? lampOn : lampOff); // 1秒に1回
    },
  };
}
