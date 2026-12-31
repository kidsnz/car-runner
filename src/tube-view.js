import * as THREE from 'three';
import { CFG } from './config.js';
import { TUBE } from './tube-run.js';
import { catVideo } from './stages/tube-cat.js';
import { foodVideo } from './stages/tube-food.js';
import { labVideo } from './stages/tube-lab.js';
import { gameVideo } from './stages/tube-game.js';
import { danceVideo } from './stages/tube-dance.js';
import { props as cat } from './tube/cat.js';
import { props as food } from './tube/food.js';
import { props as lab } from './tube/lab.js';
import { props as game } from './tube/game.js';
import { props as dance } from './tube/dance.js';
import { createThumb, createViewer } from './tube/viewer.js';

// 「スマホの中」の絵：動画ごとの障害物・広告・いいね・見ている人の顔・スワイプする親指。ルールは tube-run.js
// 切り替わる間は、前の動画と次の動画を1枚ずつ描き、画面ごと上へ流す（ショート動画と同じ）。
const PLACES = [ // 題は、動画ごとに順に出る。どれも架空
  { stage: catVideo, props: cat, by: '@neko_no_heya', titles: ['きゅうりに気づいたねこの顔', '深夜3時、ねこの大運動会', 'のびるねこ、記録更新'] },
  { stage: foodVideo, props: food, by: '@tabesugi', titles: ['10kgバーガー、完食するまで帰れません', '激辛ラーメン、汁まで飲む', 'プリンを30分ゆらしてみた'] },
  { stage: labVideo, props: lab, by: '@yattemita_lab', titles: ['スイカに輪ゴム500本まいてみた', '油圧プレスで何でもつぶす', 'コーラでどこまで飛べるのか'] },
  { stage: gameVideo, props: game, by: '@shoken_jikkyo', titles: ['この宝箱、絶対あやしい【初見】', 'ヘビが長すぎて詰みました', 'ボスに素手で挑んだ結果'] },
  { stage: danceVideo, props: dance, by: '@odottemita', titles: ['恐竜で踊ってみた', 'ペンギン4羽、足がそろう', 'バナナと30日ダンス生活'] },
];
const ADS = [
  ['#ffd60a', '#1b1b1f', '今だけ', 'まくら', '99% OFF'], ['#ff375f', '#ffffff', '1日5分で', 'ムキムキ?', '※個人差あり'], ['#0a84ff', '#ffffff', '99%の人が', '解けない', 'あなたは?'],
  ['#30d158', '#10240f', '知らないと損', '石の話', '全10回'], ['#bf5af2', '#ffffff', '3秒で', '英語ペラペラ', '…かも'], ['#ff9f0a', '#1b1b1f', '広告を見ると', '広告が', '見られます'],
];
/** 選ぶ画面に並ぶステージ。中身は1本目（ねこ）と同じ */
export const phoneStage = { ...catVideo, id: 'phone', name: 'スマホの中' };
export const videoAt = (place) => (place ? PLACES[place].stage : phoneStage);
export const VIDEOS = PLACES.map((_, i) => videoAt(i));

const canvasTexture = (w, h, draw) => {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
};
const FONT = '900 {}px "Hiragino Sans", "Noto Sans JP", system-ui, sans-serif';
const text = (g, s, x, y, size, color, max) => { g.font = FONT.replace('{}', size); g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y, max); };
const ease = (k) => { const c = Math.min(1, Math.max(0, k)); return c < 0.5 ? 4 * c ** 3 : 1 - (-2 * c + 2) ** 3 / 2; };
const smooth = (k) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };

export function createTubeView(scene, dom) {
  const root = new THREE.Group(); root.visible = false; scene.add(root);

  // --- 障害物：場所と種類ごとに使い回す ---
  const free = new Map(), active = new Map();
  const take = (key) => {
    const list = free.get(key) || free.set(key, []).get(key);
    if (list.length) return list.pop();
    const [place, type] = key.split(':'), made = PLACES[place].props[type]();
    root.add(made.group); return { key, ...made, seen: 0 };
  };

  // --- 広告：1車線に1枚。通れる車線には「スキップ」の門 ---
  const boxGeo = new THREE.BoxGeometry(1, 1, 1), dark = new THREE.MeshStandardMaterial({ color: '#17171c', roughness: 0.6 });
  const adFaces = ADS.map(([bg, ink, a, b, c]) => new THREE.MeshBasicMaterial({ map: canvasTexture(512, 400, (g, w, h) => {
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    g.save(); g.translate(w / 2, h / 2); g.globalAlpha = 0.16; g.fillStyle = '#ffffff'; for (let i = 0; i < 12; i++) { g.rotate(Math.PI / 6); g.beginPath(); g.moveTo(0, 0); g.lineTo(500, -60); g.lineTo(500, 60); g.fill(); } g.restore();
    text(g, a, w / 2, 84, 52, ink, w - 40); text(g, b, w / 2, 196, 104, ink, w - 30); text(g, c, w / 2, 314, 62, ink, w - 40);
    g.fillStyle = '#17171c'; g.fillRect(0, 0, 92, 44); text(g, '広告', 46, 23, 30, '#ffd60a');
  }) }));
  const makeAd = () => {
    const g = new THREE.Group(), add = (m, w, h, d, x, y, z) => { const b = new THREE.Mesh(boxGeo, m); b.scale.set(w, h, d); b.position.set(x, y, z); b.castShadow = true; g.add(b); return b; };
    add(dark, 3.3, 2.75, 0.35, 0, 1.55, -0.1);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(3.12, 2.5), adFaces[0]); face.position.set(0, 1.55, 0.09); g.add(face);
    add(dark, 0.3, 0.3, 1.1, -1.2, 0.15, 0); add(dark, 0.3, 0.3, 1.1, 1.2, 0.15, 0);
    root.add(g); return { g, face };
  };
  const adPool = Array.from({ length: 4 }, makeAd);
  const pill = canvasTexture(768, 200, (g, w, h) => { g.fillStyle = '#17171c'; g.fillRect(0, 0, w, h); g.strokeStyle = '#ffffff'; g.lineWidth = 12; g.strokeRect(6, 6, w - 12, h - 12); text(g, '広告をスキップ', 330, 104, 84, '#ffffff', 590); g.beginPath(); g.moveTo(655, 56); g.lineTo(715, 100); g.lineTo(655, 144); g.fill(); g.fillRect(718, 56, 14, 88); });
  const counts = [1, 2, 3].map((n) => canvasTexture(256, 200, (g, w, h) => { g.fillStyle = '#2b2b33'; g.fillRect(0, 0, w, h); text(g, `${n}`, w / 2, 96, 150, '#ffffff'); text(g, '秒後にスキップ', w / 2, 180, 26, '#cfcfd8'); }));
  const makeSkip = () => {
    const g = new THREE.Group(), post = (x) => { const b = new THREE.Mesh(boxGeo, dark); b.scale.set(0.16, 4.3, 0.3); b.position.set(x, 2.15, 0); g.add(b); };
    post(-1.62); post(1.62);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(3.9, 1.02), new THREE.MeshBasicMaterial({ map: pill, side: THREE.DoubleSide })); top.position.set(0, 4.35, 0.2); g.add(top);
    const shutter = new THREE.Mesh(new THREE.PlaneGeometry(3.1, 2.4), new THREE.MeshBasicMaterial({ map: counts[2], transparent: true, opacity: 0.72 })); g.add(shutter);
    const arrow = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-0.8, 0], [0, 1.1], [0.8, 0], [0.8, -0.7], [0, 0.4], [-0.8, -0.7]].map(([x, y]) => new THREE.Vector2(x, y)))).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#30e0c0' })); g.add(arrow);
    const arrow2 = arrow.clone(); g.add(arrow2);
    root.add(g); return { g, shutter, arrows: [arrow, arrow2] };
  };
  const skips = [makeSkip(), makeSkip()];

  // --- いいね（コインの代わり）と、赤い再生バー（中央線） ---
  const heart = new THREE.Shape(); heart.moveTo(0, -0.5); heart.bezierCurveTo(-0.2, -0.3, -0.62, -0.05, -0.62, 0.24); heart.bezierCurveTo(-0.62, 0.56, -0.18, 0.62, 0, 0.3); heart.bezierCurveTo(0.18, 0.62, 0.62, 0.56, 0.62, 0.24); heart.bezierCurveTo(0.62, -0.05, 0.2, -0.3, 0, -0.5);
  const heartGeo = new THREE.ExtrudeGeometry(heart, { depth: 0.16, bevelEnabled: true, bevelThickness: 0.07, bevelSize: 0.06, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, -0.08);
  const likes = new THREE.InstancedMesh(heartGeo, new THREE.MeshStandardMaterial({ color: '#ff3b6b', emissive: '#c01848', emissiveIntensity: 0.55, roughness: 0.35 }), 60), m4 = new THREE.Matrix4(), e4 = new THREE.Euler(), q4 = new THREE.Quaternion(), p4 = new THREE.Vector3(), one = new THREE.Vector3(1.05, 1.05, 1.05);
  likes.frustumCulled = false; root.add(likes);
  const red = new THREE.MeshBasicMaterial({ color: '#ff2d3f' }), bar = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 34).rotateX(-Math.PI / 2), red), knob = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.1, 20), red);
  bar.position.set(-CFG.laneW / 2, 0.035, 14); knob.position.set(-CFG.laneW / 2, 0.06, -3); root.add(bar, knob);

  // --- 見ている人 ---
  const viewer = createViewer(), BASE = new THREE.Vector3(0, 66, -300); root.add(viewer.group);
  let react = null; const say = { type: 'wow', k: 0 };

  // --- スワイプする親指（いちばん手前に、別に描く） ---
  const over = new THREE.Scene(), overCam = new THREE.PerspectiveCamera(30, 1, 0.1, 100), thumb = createThumb(); overCam.position.z = 20;
  const sun = new THREE.DirectionalLight('#ffffff', 2.2); sun.position.set(-3, 5, 8); over.add(new THREE.HemisphereLight('#ffffff', '#b08a90', 2), sun, thumb.group);

  let current = null, frame = 0, captioned = null, seen = 0;
  function release(e) { e.group.visible = false; e.group.rotation.set(0, 0, 0); active.delete(e.id); free.get(e.key).push(e); }
  const hide = () => { root.visible = false; for (const e of [...active.values()]) release(e); dom.caption.classList.remove('on'); dom.bar.style.transform = 'scaleX(0)'; captioned = null; };

  /** いまの時刻でのスワイプの進み。0 = していない */
  const swiping = (run) => { const c = run?.clips && run.clip; if (!c?.n) return 0; const k = (run.t - c.at) / TUBE.swipe; return k < 1 ? Math.max(0.001, ease(k)) : 0; };

  function caption(clip, count) {
    if (captioned === clip.n) return; captioned = clip.n;
    const p = PLACES[clip.place], turn = Math.floor(clip.n / PLACES.length) % p.titles.length;
    dom.by.textContent = p.by; dom.title.textContent = p.titles[turn]; dom.views.textContent = `${(1.2 + ((clip.n * 7919) % 97) / 10).toFixed(1)}億回再生`;
    dom.caption.classList.remove('on'); void dom.caption.offsetWidth; dom.caption.classList.add('on');
  }

  function sync(run, time, shiftY = 0) {
    root.visible = true; frame++;
    const t = run?.t ?? 0;
    // 見ている人：動画の終わりが近づくと飽きる。画面が流れても、顔はその場に残る
    if (react && time > react.at + react.for) react = null;
    if (react) { say.type = react.type; say.k = (time - react.at) / react.for; }
    const c = run?.clips && run.clip, bored = c ? smooth((t - (c.next - 4)) / 3.6) : 0;
    viewer.group.position.copy(BASE); viewer.group.position.y += shiftY + (innerWidth < innerHeight ? 4 : 0) - (run ? 0 : 58); // 色を選ぶ画面では、道の先からのぞく
    viewer.update(time, { bored: react ? 0 : bored, look: run ? THREE.MathUtils.clamp(run.x / 4, -1, 1) : Math.sin(time * 0.7) * 0.5, react: react && say });
    bar.visible = knob.visible = true;
    for (const a of adPool) a.g.visible = false;
    for (const s of skips) s.g.visible = false;
    likes.count = 0;
    if (run !== current) { for (const e of [...active.values()]) release(e); current = run; }
    if (!run?.clips) return;

    for (const o of run.obstacles) {
      if (o.shadow || o.type === 'ad' || run.offScreen(o.ta)) continue;
      const s = o.smash ? run.t - o.smash.t : 0, d = run.gapTo(o);
      if (s > 1.1 || d < -25 || d > CFG.view) continue;
      let e = active.get(o.id);
      if (!e) { e = take(`${run.clipAt(o.ta).place}:${o.type}`); e.id = o.id; e.group.visible = true; active.set(o.id, e); }
      e.seen = frame;
      const g = e.group, enemy = o.type === 'monster', sliding = enemy && o.slide && t > o.slide.at - 0.25 && t < o.slide.end, side = o.slide ? Math.sign(o.lane - o.slide.from) : 0;
      g.position.set(enemy ? run.monsterX(o) : run.laneX(o.lane), 0, -d);
      g.rotation.set(0, sliding ? -side * 0.14 : 0, sliding ? side * 0.07 : 0);
      e.update(time + (o.id % 7) * 0.37, { gap: Math.max(0, d), slide: sliding ? side : 0 });
      if (o.smash) { g.position.x += o.smash.side * s * 11; g.position.y = 11 * s - 10 * s * s; g.position.z = Math.min(g.position.z, -4) - s * 22; g.rotation.set(-s * 7, s * 5 * o.smash.side, s * 4); }
    }
    for (const e of [...active.values()]) if (e.seen !== frame) release(e);

    let used = 0, gates = 0;
    for (const ad of run.ads) {
      const d = run.dist(ad.ta) - run.dist();
      if (d < -14 || d > CFG.view || run.offScreen(ad.ta)) continue;
      ad.list.forEach((o, i) => {
        const s = o.smash ? t - o.smash.t : 0; if (s > 1.1 || used >= adPool.length) return;
        const a = adPool[used++]; a.g.visible = true; a.face.material = adFaces[(ad.n * 2 + i) % adFaces.length];
        a.g.position.set(run.laneX(o.lane), 0, -d); a.g.rotation.set(0, 0, 0);
        if (o.smash) { a.g.position.x += o.smash.side * s * 11; a.g.position.y = 11 * s - 10 * s * s; a.g.position.z -= s * 22; a.g.rotation.set(-s * 7, s * 5, s * 4); }
      });
      if (gates < skips.length) {
        const s = skips[gates++], left = ad.ta - t, open = smooth((TUBE.open - left) / 0.3);
        s.g.visible = true; s.g.position.set(run.laneX(ad.way), 0, -d);
        s.shutter.visible = open < 0.98; s.shutter.position.y = 1.25 + open * 2.6; s.shutter.scale.y = 1 - open * 0.9; s.shutter.material.map = counts[Math.min(2, Math.max(0, Math.ceil(left - TUBE.open) - 1))];
        s.arrows.forEach((m, i) => m.position.set(0, 0.04, 3 + ((time * 1.4 + i * 0.5) % 1) * -3 + 3));
      }
    }
    let n = 0;
    for (const q of run.coins) {
      const d = run.dist(q.ta) - run.dist(); if (n >= 60 || d < -8 || d > CFG.view || run.offScreen(q.ta)) continue;
      const beat = 1 + 0.12 * Math.sin(time * 9 + q.id); one.setScalar(1.05 * beat);
      likes.setMatrixAt(n++, m4.compose(p4.set(run.laneX(q.lane), 1.05 + (q.y || 0), -d), q4.setFromEuler(e4.set(0, Math.sin(time * 3 + q.id * 0.4) * 0.7, 0)), one));
    }
    likes.count = n; likes.instanceMatrix.needsUpdate = true;
  }

  return {
    hide, sync, swiping,
    react(type, time, len = 1.1) { react = { type, at: time, for: len }; },
    /** 下の帯：題名と、動画の進み（飽きるまで） */
    hud(run) {
      const c = run.clip; caption(c);
      const from = Math.max(0, c.at), to = Number.isFinite(c.next) ? c.next : from + TUBE.every[0] + 3;
      dom.bar.style.transform = `scaleX(${Math.min(1, (run.t - from) / (to - from))})`;
    },
    /** 全部の動画と障害物を先に1回ずつ描いて、切り替わる瞬間に止まらないようにする */
    warm(world, renderer, camera) {
      const draw = () => renderer.render(scene, camera);
      for (const m of [...adFaces, ...counts.map((map) => ({ map }))]) renderer.initTexture(m.map);
      root.visible = true; likes.count = 1; likes.setMatrixAt(0, m4.makeTranslation(0, 1, -20));
      const made = PLACES.flatMap((p, i) => Object.keys(p.props).flatMap((type) => { const list = [take(`${i}:${type}`), take(`${i}:${type}`)]; for (const e of list) e.group.visible = true; return list; }));
      for (const a of adPool) a.g.visible = true; for (const s of skips) s.g.visible = true;
      const culled = []; root.traverse((o) => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } }); // 画面の外にあっても描く
      for (const v of VIDEOS) { world.show(v); for (const d of [0, 120, 240, 360]) { world.update(d, 0); draw(); } } // 1周ぶん全部
      for (const o of culled) o.frustumCulled = true;
      for (const e of made) { e.group.visible = false; free.get(e.key).push(e); }
      world.show(); hide();
      thumb.update(1); renderer.autoClear = false; renderer.render(over, overCam); renderer.autoClear = true;
    },
    /**
     * 1コマ描く。スワイプ中は、前の動画を上へ・次の動画を下から。step(n, shiftY) = n 本目の動画の世界を用意する
     */
    draw(renderer, camera, run, time, step) {
      const k = swiping(run), size = renderer.getSize(new THREE.Vector2()), { x: w, y: h } = size;
      if (!k) renderer.render(scene, camera);
      else {
        const n = run.clip.n, px = Math.round(h * k), gap = 6, reach = 2 * 308 * Math.tan((camera.fov * Math.PI) / 360);
        renderer.setScissorTest(true);
        run.look = n - 1; step(n - 1, -reach * k);
        renderer.setViewport(0, px, w, h); renderer.setScissor(0, px + gap, w, Math.max(1, h - px - gap)); renderer.render(scene, camera);
        run.look = n; step(n, reach * (1 - k));
        renderer.setViewport(0, px - h, w, h); renderer.setScissor(0, 0, w, Math.max(1, px)); renderer.render(scene, camera);
        run.look = undefined;
        renderer.setScissorTest(false); renderer.setViewport(0, 0, w, h);
      }
      // 親指：少し前に下から来て押し、流れと一緒に上がり、離れる
      const c = run?.clips && run.clip; if (!c) return;
      const at = run.t > c.next - 0.6 ? c.next : c.n ? c.at : Infinity, s = run.t - at;
      if (!(s > -0.6 && s < TUBE.swipe + 0.4)) return;
      const inn = smooth((s + 0.6) / 0.42), go = ease(s / TUBE.swipe), out = smooth((s - TUBE.swipe + 0.08) / 0.4), press = smooth((s + 0.22) / 0.16) * (1 - out), half = 20 * Math.tan(Math.PI / 12), wide = half * (w / h);
      overCam.aspect = w / h; overCam.updateProjectionMatrix();
      thumb.update(press);
      const big = Math.min(1.6, wide * 0.3 + 0.6);
      thumb.group.scale.setScalar(big * (1.18 - 0.18 * press + out * 0.35));
      thumb.group.position.set(wide * 0.34 + (1 - inn) * wide * 0.6 + out * wide * 0.9, -half * 0.62 - (1 - inn) * half * 1.4 + go * half * 1.15 - out * half * 0.3, 0);
      thumb.group.rotation.z = 0.34 - go * 0.22 + (1 - inn) * 0.3;
      renderer.autoClear = false; renderer.clearDepth(); renderer.render(over, overCam); renderer.autoClear = true;
    },
  };
}
