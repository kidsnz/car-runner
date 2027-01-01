import * as THREE from 'three';
import { CFG } from './config.js';

// 道路に置くアイテム（ジャンプ台・ダッシュ板・シールド）と、取ったあとの車の効果。奥は -Z、カメラは +Z 側。
// 灰色の世界で、色が鮮やかなのは自分の車とここだけ。光の影響を受けない材質で、霧にだけなじませる。
const BEHIND = -20;  // ここまで後ろへ行ったら消す
const PAD_H = 0.05;  // 板の厚み。ほかの車が上を通るので薄く
const MARK_Y = 0.07; // 板の上の模様の高さ
const TEAL = '#00c9b7', ORANGE = '#ff7a00', VIOLET = '#b592ff';

const frac = (v) => v - Math.floor(v);
const flat = (color, extra) => new THREE.MeshBasicMaterial({ color, ...extra });
const glassy = (color, opacity, extra) => flat(color, { transparent: true, opacity, depthWrite: false, ...extra });
const shape = (pts) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
const lay = (geo, y) => geo.rotateX(-Math.PI / 2).translate(0, y, 0); // 寝かせる：図の上が前（-Z）になる

// 多面体の面ごとに濃さを変える（光を当てないので、これが無いと丸い影絵になる）
function facet(geo, lo, hi) {
  const n = geo.attributes.position.count, c = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const f = Math.floor(i / 3);
    c.set([1, 1, 1, lo + (hi - lo) * frac(f * 0.618)], i * 4);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 4));
  return geo;
}

// ---- アイテム ----

const STEP = 0.9;  // ダッシュ板の矢じりの間隔
const CHEVRONS = 3;

function createKit() {
  const white = flat('#ffffff');
  const teal = flat(TEAL), orange = flat(ORANGE);
  const chevronMats = Array.from({ length: CHEVRONS }, () => flat('#ffffff')); // 順に光らせるので1本ずつ

  // ダッシュ板は前がとがった形。四角いジャンプ台と輪郭でも見分ける
  const dashPad = shape([[-1.4, -1.8], [1.4, -1.8], [1.4, 0.9], [0, 1.8], [-1.4, 0.9]]);
  const ball = new THREE.IcosahedronGeometry(0.55, 0);
  const geo = {
    jumpPad: new THREE.BoxGeometry(2.8, PAD_H, 3.6).translate(0, PAD_H / 2, 0),
    chevron: lay(new THREE.ShapeGeometry(shape([[-1.1, -0.5], [0, 0.1], [1.1, -0.5], [1.1, -0.1], [0, 0.5], [-1.1, -0.1]])), MARK_Y),
    // 原点は矢印の下の端
    up: new THREE.ExtrudeGeometry(shape([[-0.24, 0], [0.24, 0], [0.24, 0.55], [0.7, 0.55], [0, 1.25], [-0.7, 0.55], [-0.24, 0.55]]),
      { depth: 0.25, bevelEnabled: false }).translate(0, 0, -0.125),
    dashPad: lay(new THREE.ExtrudeGeometry(dashPad, { depth: PAD_H, bevelEnabled: false }), 0),
    head: lay(new THREE.ShapeGeometry(shape([[-1, -0.35], [1, -0.35], [0, 0.35]])), MARK_Y),
    edges: new THREE.EdgesGeometry(ball),
    ball: facet(ball, 0.35, 0.75),
    core: new THREE.IcosahedronGeometry(0.24, 0),
  };
  const shell = glassy(VIOLET, 1, { vertexColors: true });
  const line = new THREE.LineBasicMaterial({ color: '#8f5cff' });

  // 種類ごとに、動かす部品を moving に入れて返す
  const build = {
    jump(g) {
      g.add(new THREE.Mesh(geo.jumpPad, teal));
      chevronMats.forEach((m, i) => {
        const c = new THREE.Mesh(geo.chevron, m);
        c.position.z = 1.1 - i * 1.1; // 手前から奥へ
        g.add(c);
      });
      const up = new THREE.Mesh(geo.up, teal);
      g.add(up);
      return [up];
    },
    dash(g) {
      g.add(new THREE.Mesh(geo.dashPad, orange));
      const heads = [0, 1, 2].map(() => new THREE.Mesh(geo.head, white));
      g.add(...heads);
      return heads;
    },
    shield(g) {
      const ball = new THREE.Group();
      ball.position.y = 1.1;
      ball.add(new THREE.Mesh(geo.core, white), new THREE.Mesh(geo.ball, shell), new THREE.LineSegments(geo.edges, line));
      g.add(ball);
      return [ball];
    },
  };

  const animate = {
    jump(m, time) { m[0].position.y = 1.6 + Math.sin(time * 2.6) * 0.1; }, // 下の端が乗用車の屋根（1.4）より上
    dash(m, time) {
      for (let i = 0; i < m.length; i++) {
        const p = frac(time * 0.8 + i / m.length);         // 0=手前の端 → 1=前の端
        const s = Math.min(1, p / 0.15, (1 - p) / 0.15);   // 端では小さくして、板からはみ出させない
        m[i].position.z = (0.5 - p) * STEP * m.length;
        m[i].scale.set(Math.max(s, 0.001), 1, Math.max(s, 0.001));
      }
    },
    shield(m, time) { m[0].rotation.set(0.35, time * 0.9, 0); },
  };

  const dim = new THREE.Color(TEAL).lerp(new THREE.Color('#ffffff'), 0.35), lit = new THREE.Color('#ffffff');
  const blink = (time) => {
    for (let i = 0; i < CHEVRONS; i++) {
      const p = frac(time * 1.5 - i / CHEVRONS); // 光った直後が 0
      chevronMats[i].color.lerpColors(lit, dim, Math.min(1, p * 1.6));
    }
  };
  return { build, animate, blink };
}

export function createItems(scene) {
  const kit = createKit();
  const free = { jump: [], dash: [], shield: [] };
  const active = [];        // いま出ている物 { type, id, group, moving, seen }
  const byId = new Map();
  let current = null, frame = 0;

  function make(type) {
    const group = new THREE.Group();
    group.name = `item-${type}`;
    const moving = kit.build[type](group);
    scene.add(group);
    return { type, id: 0, group, moving, seen: 0 };
  }

  function release(i) { // 隠して、次に使うために戻す
    const e = active[i];
    e.group.visible = false;
    byId.delete(e.id);
    free[e.type].push(e);
    active[i] = active[active.length - 1];
    active.pop();
  }

  return {
    /** 全種類を先に1回描いて、初めて出る瞬間に止まらないようにする */
    warm(draw) {
      const made = Object.keys(free).map((type) => make(type));
      for (const e of made) e.group.traverse((o) => { o.frustumCulled = false; });
      draw();
      for (const e of made) { e.group.traverse((o) => { o.frustumCulled = true; }); e.group.visible = false; free[e.type].push(e); }
    },
    /** skip(type) … 別の部品が描く種類 */
    sync(run, time, skip = null) {
      if (run !== current) { // 新しい走りは id が最初からなので、全部戻す
        for (let i = active.length - 1; i >= 0; i--) release(i);
        current = run;
      }
      if (!run) return;
      frame++;
      for (let i = 0; i < run.items.length; i++) {
        const item = run.items[i];
        if (item.got || skip?.(item.type) || run.offScreen?.(item.ta)) continue;
        const d = run.gapTo(item);
        if (d < BEHIND || d > CFG.view) continue;
        let e = byId.get(item.id);
        if (!e) {
          e = free[item.type].pop() || make(item.type);
          e.id = item.id;
          e.group.visible = true;
          byId.set(e.id, e);
          active.push(e);
        }
        e.seen = frame;
        e.group.position.set(run.laneX(item.lane), item.y || 0, -d); // 月では、上の段にも浮かぶ
        kit.animate[e.type](e.moving, time);
      }
      for (let i = active.length - 1; i >= 0; i--) if (active[i].seen !== frame) release(i);
      kit.blink(time);
    },
  };
}

// ---- 車の効果 ----

const TAIL_Z = 2.2; // 炎の付け根（車体の後ろの端）

/** onFoot … 走る人用。炎のかわりに、足もとの土ぼこり */
export function createCarEffects(carGroup, onFoot = false) {
  // シールド：車を包む面のある泡。面は薄く、線で形を見せるので、車の色が残る
  const bubble = new THREE.Group();
  bubble.name = 'fx-shield';
  const skin = new THREE.IcosahedronGeometry(1, 1).scale(1.6, 1.4, 3.2);
  const lines = new THREE.LineSegments(new THREE.EdgesGeometry(skin), new THREE.LineBasicMaterial({
    color: onFoot ? '#3fae52' : '#9a6bff', transparent: true, opacity: 0.55, depthWrite: false,
  }));
  const shell = new THREE.Mesh(facet(skin, 0.1, 0.3), glassy(onFoot ? '#7be08a' : VIOLET, 1, { vertexColors: true }));
  shell.renderOrder = 3; // 炎のあとに重ねる
  lines.renderOrder = 4;
  bubble.add(shell, lines);
  bubble.position.y = 0.55;

  // ダッシュ：炎と、横を流れる白い線
  const boost = new THREE.Group();
  boost.name = 'fx-dash';
  const unit = new THREE.BoxGeometry(1, 1, 1).translate(0, 0, 0.5); // z=0 から後ろへ伸びる
  const outer = glassy(onFoot ? '#fff4da' : ORANGE, onFoot ? 0.7 : 0.85), inner = glassy(onFoot ? '#ffffff' : '#ffc23d', onFoot ? 0.8 : 0.95), streak = glassy('#ffffff', 0.9);
  // [横, 高さ, 太さ, 長さ, 揺れのずれ, 材質, 重ねる順]
  const flames = [
    [-0.5, 0.6, 0.46, 1.5, 0.0, outer, 1], [0.5, 0.6, 0.46, 1.5, 2.1, outer, 1], [0, 0.6, 0.34, 1.0, 4.4, outer, 1],
    [-0.5, 0.6, 0.22, 0.9, 1.3, inner, 2], [0.5, 0.6, 0.22, 0.9, 3.7, inner, 2],
  ].map(([x, y, w, len, shift, m, order]) => {
    if (onFoot) { y = w * 0.3; w *= 0.5; len *= 0.5; }
    const mesh = new THREE.Mesh(unit, m);
    mesh.position.set(x, y, TAIL_Z);
    mesh.scale.set(w, w, len);
    mesh.renderOrder = order;
    boost.add(mesh);
    return { mesh, len, shift };
  });
  // [横, 高さ, 長さ, 流れのずれ]
  const streaks = [
    [-1.2, 0.35, 2.2, 0.0], [-1.45, 0.95, 1.6, 0.55], [1.2, 0.5, 1.8, 0.3], [1.45, 1.1, 2.4, 0.8],
  ].map(([x, y, len, shift]) => {
    const mesh = new THREE.Mesh(unit, streak);
    mesh.position.set(x, y, 0);
    mesh.scale.set(0.05, 0.05, len);
    mesh.renderOrder = 1;
    boost.add(mesh);
    return { mesh, len, shift };
  });

  bubble.visible = boost.visible = false;
  carGroup.add(bubble, boost);

  return {
    update({ shield, dash, time }) {
      bubble.visible = !!shield;
      if (shield) bubble.scale.setScalar(1 + Math.sin(time * 4) * 0.015);

      const k = Math.min(1, Math.max(0, dash || 0));
      boost.visible = k > 0;
      if (!k) return;
      for (let i = 0; i < flames.length; i++) {
        const f = flames[i];
        const flicker = 1 + Math.sin(time * 47 + f.shift) * 0.22 + Math.sin(time * 83 + f.shift * 2) * 0.13;
        f.mesh.scale.z = f.len * k * flicker;
      }
      for (let i = 0; i < streaks.length; i++) {
        const s = streaks[i];
        s.mesh.scale.z = s.len * k;
        s.mesh.position.z = -4 + frac(time * 2.4 + s.shift) * 6; // 前から後ろへ流れる
      }
      streak.opacity = 0.9 * k;
    },
  };
}
