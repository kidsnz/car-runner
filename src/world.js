import * as THREE from 'three';
import { CFG } from './config.js';
import { LOOP, moveTo, road, setPath } from './bend.js';
import { clearance } from './sight.js';

// 景色の土台：空・霧・光・道と、流れる街。中身は stages/ が決める。
// 車は z=0 のまま、景色のほうが +Z へ流れる。単位はメートル。
//
// ステージの約束： export const xxx = {
//   id, name, dark（空が暗く、文字を白にするなら true）,
//   sky: [[高さ 0〜1, 色], …]  地平線 0 から真上 1 までの色。0 の色は霧と同じにする
//   fog: [色, 始まり, 終わり]   終わりは CFG.view 以下（車が急に現れて見えないように）
//   road: { ground, asphalt, line, center }  ground を null にすると地面を敷かない（空に浮かぶ道。y は負にしてよい）
//     asphalt を null にすると路面を、line を null にすると白線・中央線・破線を敷かない（自分で put する）
//   light: { hemi: [空の色, 地面の色, 強さ], sun: [色, 強さ, [x, y, z]?] }  向きは省略できる
//   traffic?: 色               ほかの車（乗用車・トラック）の色。省略すると灰色
//   see?: 距離                街を描く距離。省略すると霧で消える所まで（霧より遠くが透ける空のステージだけ 360 まで）
//   moods?: [{ sky, fog, light, far(色, look), lamp?: 光る物に掛ける色 }, …]  色あいの続き（0 番目はこのステージ自身）。update の scene.mood で移り変わる
//   path?: { x, y }           カーブと坂（bend.js）。省略するとまっすぐ。前後に長い形は 6 m くらいで区切ると、なめらかに曲がる
//   build(kit)                  流れる街を1周（LOOP メートル）ぶん置く
//   live?({ THREE, root, CFG, ROAD, LOOP, rnd, calm })  動く物。root に足し、毎コマ呼ぶ関数 (time 秒, dist 走った距離, car { x, y }, herd, mood) を返す。
//                               calm が true なら動きを控えめに
//   far?(kit)                   流れない遠景（太陽・山・遠くの街）
// }
// kit.put(形, { x, y, s, w, h, d, color, rot?: [x, y, z], look? })
//   形 … 'box' 'cylinder' 'cone' 'sphere' か、kit.shape(名前, geometry) で足した物。どれも底の中心が原点で、大きさ1
//   x … 左右（道の中心が 0）  y … 底の高さ  s … 進む向きの位置 0〜LOOP（中心）  w h d … 幅・高さ・奥行き
//   part … 'road' と付けた物は、道が途切れる所（update の scene.gaps）では描かない
//   look … 'lit'（ふつう・既定）'glow'（光って見える）'blink'（ゆっくり明滅）'add'（光のにじみ。足し算で重なる）'floor'（lit と同じで、車の影を受ける）
// kit.far(geometry, { color, x, y, z, look?, opacity? })  霧がかからない。z は -190〜-370
// kit.rnd() … 0〜1 の、毎回同じ並びの乱数   kit.LOOP・kit.ROAD（路肩まで入れた道の半分の幅）
// kit.clear(s, side) … 曲がる道だけ。s の地点の左(-1)・右(+1)で、高さ 1.2 m を超える物を置いてよい |x| の最小（カーブの先を隠さないため）
// 守ること：道の上（|x| < ROAD）は高さ 7.4 m より下に何も置かない。路面の光（高さ 0.03 以下）だけはよい
export { LOOP };             // 景色の1周（DASH の倍数）
const DASH = 10;             // 白い破線の間隔
const CHUNK = 60;            // 街をまとめる長さ（LOOP の約数）
const BACK = 30;             // 車より後ろに残す長さ
const AHEAD = CFG.view + 50; // 霧で見えなくなる先まで敷く長さ
const EDGE = CFG.laneW * 1.5;
export const ROAD = EDGE + 1.2;

// 種つきの乱数。街並みは毎回同じ
function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const flat = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
const long = new THREE.PlaneGeometry(1, 1, 1, 90).rotateX(-Math.PI / 2); // 道なりに曲がるよう、細かく区切った面
const SHAPES = {
  box: new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0),
  cylinder: new THREE.CylinderGeometry(0.5, 0.5, 1, 14).translate(0, 0.5, 0),
  cone: new THREE.ConeGeometry(0.5, 1, 14).translate(0, 0.5, 0),
  sphere: new THREE.SphereGeometry(0.5, 16, 12).translate(0, 0.5, 0),
};

const materialFor = (look, extra) => (look === 'lit' || look === 'floor'
  ? new THREE.MeshLambertMaterial({ color: '#fff', ...extra })
  : new THREE.MeshBasicMaterial({
    color: '#fff', ...(look === 'add' ? { blending: THREE.AdditiveBlending, transparent: true, depthWrite: false } : {}), ...extra,
  }));

function buildStage(stage) {
  const root = new THREE.Group(), moving = new THREE.Group(), away = new THREE.Group(); // away = 曲がらない遠景
  root.add(moving, away);
  const m = new THREE.Matrix4(), color = new THREE.Color(), blinkers = [];

  const instanced = (geo, material, count, parent) => {
    const mesh = new THREE.InstancedMesh(geo, material, count);
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  };

  // 空：地平線から真上への色の移り変わり
  const sky = new THREE.SphereGeometry(385, 24, 48), pos = sky.attributes.position;
  const a = new THREE.Color(), b = new THREE.Color();
  const domes = [stage, ...(stage.moods || [])].map(({ sky: stops }) => { // 色あいごとに1組
    const colors = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const e = Math.max(0, pos.getY(i) / 385);
      let k = 0;
      while (k < stops.length - 2 && e > stops[k + 1][0]) k++;
      const [e0, c0] = stops[k], [e1, c1] = stops[k + 1];
      a.set(c0).lerp(b.set(c1), Math.min(1, Math.max(0, (e - e0) / (e1 - e0 || 1))));
      a.toArray(colors, i * 3);
    }
    return colors;
  });
  sky.setAttribute('color', new THREE.BufferAttribute(domes[0].slice(), 3));
  const dome = new THREE.Mesh(sky, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  dome.material.defines = { NO_BEND: '' };
  dome.renderOrder = -2; dome.frustumCulled = false;
  root.add(dome);

  // 動かない面：地面・道・実線
  const { ground, asphalt, line, center } = stage.road;
  const strips = [
    ...(ground ? [[0, -0.05, 400, ground]] : []),
    ...(asphalt ? [[0, 0, ROAD * 2, asphalt]] : []),
    ...(line ? [
    [-EDGE - 0.12, 0.02, 0.14, line],
    [EDGE + 0.12, 0.02, 0.14, line],
    [-CFG.laneW / 2 - 0.15, 0.02, 0.14, center], // 対向車線との境
    [-CFG.laneW / 2 + 0.15, 0.02, 0.14, center],
    ] : []),
  ];
  const base = instanced(long, materialFor('lit'), strips.length, root);
  strips.forEach(([x, y, w, c], i) => {
    base.setMatrixAt(i, m.makeScale(w, 1, AHEAD + BACK).setPosition(x, y, (BACK - AHEAD) / 2));
    base.setColorAt(i, color.set(c));
  });
  base.receiveShadow = true;

  // 白い破線
  const first = -BACK / DASH, last = (LOOP + AHEAD) / DASH;
  const dashes = instanced(flat, materialFor('lit'), line ? Math.ceil(last - first) : 0, moving);
  if (line) dashes.material.color.set(line);
  for (let i = 0; i < dashes.count; i++) {
    dashes.setMatrixAt(i, m.makeScale(0.16, 1, 4).setPosition(CFG.laneW / 2, 0.02, -(first + i) * DASH));
  }
  dashes.receiveShadow = true;

  // 街：CHUNK メートルごと・光り方ごとに1つの形へまとめ、見える所だけ描く
  const shapes = { ...SHAPES }, batches = new Map();
  const fars = [];
  const kit = {
    THREE, LOOP, ROAD, CFG, rnd: seeded(20261231), clear: stage.path ? clearance(stage.path) : () => 0,
    shape(name, geometry) { shapes[name] = geometry; },
    put(kind, o) {
      const s = ((o.s % LOOP) + LOOP) % LOOP;
      const key = `${Math.floor(s / CHUNK)}|${o.look || 'lit'}|${o.part || ''}`;
      if (!batches.has(key)) batches.set(key, []);
      batches.get(key).push({ ...o, kind, s });
    },
    far(geometry, { color: c, x = 0, y = 0, z = -300, look = 'glow', opacity = 1, keep = false }) {
      const mesh = new THREE.Mesh(geometry, materialFor(look, { fog: false, color: c, ...(opacity < 1 ? { transparent: true, opacity } : {}) }));
      mesh.position.set(x, y, z);
      mesh.renderOrder = -1;
      mesh.material.defines = { NO_BEND: '' };
      away.add(mesh);
      fars.push({ material: mesh.material, look, keep, colors: [c, ...(stage.moods || []).map((q) => (keep ? c : q.far(c, look)))].map((q) => new THREE.Color(q)) });
    },
  };
  stage.build(kit);
  stage.far?.(kit);
  const materials = {}, chunks = [];
  for (const [key, list] of batches) {
    const [n, look, part] = key.split('|');
    if (!materials[look]) {
      materials[look] = materialFor(look, { vertexColors: true });
      if (look === 'blink') blinkers.push(materials[look]);
    }
    const mesh = new THREE.Mesh(merge(list, shapes, n * CHUNK), materials[look]);
    mesh.receiveShadow = look === 'floor';
    const { min, max } = mesh.geometry.boundingBox;
    chunks.push({ mesh, part, start: n * CHUNK, near: -max.z, far: -min.z }); // 塊の中で、いちばん手前と奥の位置
    root.add(mesh);
  }
  const live = stage.live?.({ THREE, root, CFG, ROAD, LOOP, rnd: seeded(7), calm: matchMedia('(prefers-reduced-motion: reduce)').matches });
  return { root, moving, away, blinkers, chunks, live, fars, materials, dome: { attribute: sky.attributes.color, colors: domes } };
}

// 置いた物を1つの形にまとめる。原点は塊の始まり
function merge(list, shapes, start) {
  let verts = 0, idx = 0;
  for (const o of list) {
    const g = shapes[o.kind];
    if (!g.attributes.normal) g.computeVertexNormals();
    verts += g.attributes.position.count;
    idx += g.index ? g.index.count : g.attributes.position.count;
  }
  const pos = new Float32Array(verts * 3), nor = new Float32Array(verts * 3), col = new Float32Array(verts * 3), index = new Uint32Array(idx);
  const m = new THREE.Matrix4(), nm = new THREE.Matrix3(), v = new THREE.Vector3(), c = new THREE.Color();
  const q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), sc = new THREE.Vector3();
  let at = 0, i = 0;
  for (const o of list) {
    const { index: gi, attributes: { position, normal } } = shapes[o.kind];
    m.compose(p.set(o.x, o.y, start - o.s), q.setFromEuler(e.set(...(o.rot || [0, 0, 0]))), sc.set(o.w, o.h, o.d));
    nm.getNormalMatrix(m);
    c.set(o.color);
    for (let k = 0; k < position.count; k++) {
      v.fromBufferAttribute(position, k).applyMatrix4(m).toArray(pos, (at + k) * 3);
      v.fromBufferAttribute(normal, k).applyMatrix3(nm).normalize().toArray(nor, (at + k) * 3);
      c.toArray(col, (at + k) * 3);
    }
    const count = gi ? gi.count : position.count;
    for (let k = 0; k < count; k++) index[i++] = at + (gi ? gi.getX(k) : k);
    at += position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setIndex(new THREE.BufferAttribute(index, 1));
  out.computeBoundingBox(); out.computeBoundingSphere();
  return out;
}

export function createWorld(scene, stages) {
  const built = new Map(); // 一度作ったステージは取っておく
  let now = null, index = -1, shown = null; // shown = いま見せているステージ（近道の中では、選んだ物と違う）
  const hemi = new THREE.HemisphereLight(), sun = new THREE.DirectionalLight();
  sun.target.position.set(0, 0, -18.5);
  sun.castShadow = true;
  scene.add(hemi, sun, sun.target);
  // 影を落とすのは車と障害物だけ（街の影は道に出さない）
  const ca = new THREE.Color(), cb = new THREE.Color();
  let moodNow = '';
  // 空・霧・光・遠景を、色あい a から b へ k だけ移す
  function paintMood([a, b, k]) {
    const key = `${a}|${b}|${k.toFixed(3)}`;
    if (key === moodNow || !shown.moods) return;
    moodNow = key;
    const all = [shown, ...shown.moods], A = all[a], B = all[b], to = (target, x, y) => target.copy(ca.set(x)).lerp(cb.set(y), k);
    to(scene.fog.color, A.fog[0], B.fog[0]); scene.background.copy(scene.fog.color);
    to(hemi.color, A.light.hemi[0], B.light.hemi[0]); to(hemi.groundColor, A.light.hemi[1], B.light.hemi[1]); to(sun.color, A.light.sun[0], B.light.sun[0]);
    hemi.intensity = A.light.hemi[2] + (B.light.hemi[2] - A.light.hemi[2]) * k; sun.intensity = A.light.sun[1] + (B.light.sun[1] - A.light.sun[1]) * k;
    for (const { material, colors } of now.fars) material.color.copy(colors[a]).lerp(colors[b], k);
    if (shown.moods.some((q) => q.lamp)) for (const look in now.materials) if (look !== 'lit' && look !== 'floor') to(now.materials[look].color, A.lamp || '#ffffff', B.lamp || '#ffffff');
    const { attribute, colors } = now.dome, from = colors[a], goal = colors[b];
    for (let i = 0; i < from.length; i++) attribute.array[i] = from[i] + (goal[i] - from[i]) * k;
    attribute.needsUpdate = true;
  }
  const shadowBox = new THREE.Box3(new THREE.Vector3(-EDGE - 1, 0, -45), new THREE.Vector3(EDGE + 1, 4, 8));

  return {
    get index() { return index; },
    get stage() { return stages[index]; },
    select(i) {
      index = ((i % stages.length) + stages.length) % stages.length;
      this.show(stages[index]);
    },
    /** 選んだステージはそのままに、見える世界だけを替える */
    show(stage = stages[index]) {
      if (stage === shown) return;
      shown = stage; moodNow = '';
      if (!built.has(stage)) built.set(stage, buildStage(stage));
      if (now) scene.remove(now.root);
      now = built.get(stage);
      scene.add(now.root);
      setPath(stage.path);
      const [fog, near, far] = stage.fog;
      scene.background = new THREE.Color(fog);
      scene.fog = new THREE.Fog(fog, near, far);
      const { hemi: [skyC, groundC, power], sun: [sunC, sunPower, at] } = stage.light;
      hemi.color.set(skyC); hemi.groundColor.set(groundC); hemi.intensity = power;
      sun.color.set(sunC); sun.intensity = sunPower;
      sun.position.set(...(at || [-11, 30, -8.5]));
      fitShadow(sun, shadowBox);
    },
    update(dist, time = 0, car = { x: 0, y: 0 }, { x = 0, y = 0, gaps = [], mood = [0, 0, 0], herd = 0 } = {}) { // x・y = 道と街をずらす量（飛行機に乗っている間）　gaps = 道の途切れ [{ d0, d1 }]　mood = 色あい
      moveTo(dist);
      const { turn, slope } = road();
      now.away.rotation.y = Math.atan(turn);  // 曲がると、遠くの山は反対へ流れる
      now.away.position.y = -slope * 260;     // 上りでは遠くが下がり、下りでは上がる
      paintMood(mood);
      now.live?.(time, dist, car, herd, mood);
      const d = ((dist % LOOP) + LOOP) % LOOP;
      now.moving.position.set(x, y, d);
      const see = shown.see || AHEAD;
      for (const { mesh, part, start, near, far } of now.chunks) {
        let s = (start - d + LOOP) % LOOP;               // 車から塊の始まりまで
        if (s + near > see) s -= LOOP;                 // 前に無ければ、通り過ぎた側
        mesh.visible = s + far > -BACK && s + near < see
          && !(part === 'road' && gaps.some((g) => dist + s > g.d0 - 1 && dist + s < g.d1 - 1));
        mesh.position.set(x, y, -s);
      }
      for (const material of now.blinkers) material.color.setScalar(0.65 + 0.35 * Math.sin(time * 3));
    },
  };
}

// 影の範囲を、箱がちょうど入る大きさに合わせる
function fitShadow(light, box) {
  const cam = light.shadow.camera;
  cam.up.set(0, 0, -1); // 影の画像の縦を、道の向きにそろえる
  cam.position.copy(light.position);
  cam.lookAt(light.target.position);
  cam.updateMatrixWorld();
  const b = box.clone().applyMatrix4(cam.matrixWorldInverse);
  cam.left = b.min.x; cam.right = b.max.x;
  cam.bottom = b.min.y; cam.top = b.max.y;
  cam.near = Math.max(0.1, -b.max.z - 1); cam.far = -b.min.z + 1;
  cam.updateProjectionMatrix();
  light.shadow.mapSize.set(1024, 2048);
  light.shadow.bias = -0.0004;
  light.shadow.normalBias = 0.03;
}
