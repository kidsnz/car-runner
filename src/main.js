import * as THREE from 'three';
import { road } from './bend.js'; // 材料を作る前に読む
import { lookX } from './sight.js';
import { CFG } from './config.js';
import { Run } from './run.js';
import { createCar } from './car.js';
import { createGarage } from './garage.js';
import { createWorld } from './world.js';
import { day } from './stages/day.js';
import { beach } from './stages/beach.js';
import { night } from './stages/night.js';
import { chinatown } from './stages/chinatown.js';
import { sky as skyStage } from './stages/sky.js';
import { grey } from './stages/grey.js';
import { mountain } from './stages/mountain.js';
import { shortcut } from './stages/shortcut.js';
import { GATE, ShortcutRun } from './shortcut-run.js';
import { createCutView } from './cut-view.js';
import { RiceRun } from './rice-run.js';
import { createRiceView } from './rice-view.js';
import { createBaoView } from './bao-view.js';
import { WaveRun } from './wave-run.js';
import { createWaveView } from './wave-view.js';
import { FLY } from './plane-run.js';
import { createPlaneView } from './plane-view.js';
import { SKY, SkyRun } from './carry-run.js';
import { createCarryView } from './carry-view.js';
import { createRainbowView } from './rainbow-view.js';
import { TubeRun } from './tube-run.js';
import { createTubeView, phoneStage, videoAt } from './tube-view.js';
import { VolcanoRun } from './volcano-run.js';
import { createLavaView } from './volcano/lava-view.js';
import { props as volcanoProps } from './volcano/props.js';
import { createProps } from './prop-view.js';
import { volcano } from './stages/volcano.js';
import { DIVE, RiverRun, WHIRL } from './river-run.js';
import { river } from './stages/river.js';
import { undersea } from './stages/undersea.js';
import { createBoat } from './river/boat.js';
import { createFishView } from './river/fish-view.js';
import { createDiveView } from './river/dive-view.js';
import { createWater } from './river/water.js';
import { props as riverProps } from './river/props.js';
import { seaProps } from './river/sea-props.js';
import { moon } from './stages/moon.js';
import { MOON, MoonRun } from './moon-run.js';
import { createMoonView } from './moon/moon-view.js';
import { createAstroLion } from './moon/lion-astro.js';
import { playroom } from './stages/playroom.js';
import { BossRun } from './boss.js';
import { createBossView } from './boss-view.js';
import { createTraffic } from './traffic.js';
import { createItems, createCarEffects } from './items.js';
import { createSound } from './sound.js';
import { createMusic } from './music.js';
import { house } from './songs/house.js';
import { atari } from './songs/atari.js';
import { dnb } from './songs/dnb.js';
import { createGhosts } from './ghosts.js';
import { COURSES, TA, TimeAttack, formatDelta, formatTime, ghostAt, sig } from './timeattack.js';
import { school } from './stages/school.js';
import { schoolyard } from './stages/schoolyard.js';
import { HOME, MYSTERY, NIGHT, SchoolRun } from './school-run.js';
import { createKid } from './school/kid.js';
import { createDoors } from './school/doors.js';
import { createTeacherView } from './school/teacher-view.js';
import { createLessonView } from './school/lesson-view.js';
import { createTestView } from './school/test-view.js';
import { createCrowdView } from './school/crowd-view.js';
import { createHanakoView } from './school/night-hanako.js';
import { createJintaiView } from './school/night-jintai.js';
import { createEyesView } from './school/night-eyes.js';
import { createPianoView } from './school/night-piano.js';
import { createPaperView } from './school/night-paper.js';
import { createKinjiroView } from './school/night-kinjiro.js';
import { createMirrorView } from './school/night-mirror.js';
import { createHelpers } from './school/helpers-view.js';
import { props as schoolProps } from './school/props.js';
import { bestTime, inherit, loadRecords, saveRecord } from './records.js';
import { loadPaint } from './paint.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const calm = matchMedia('(prefers-reduced-motion: reduce)');

const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
let sharp = Math.min(devicePixelRatio, 2); // 画面の細かさ
renderer.setPixelRatio(sharp);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 400);
const STAGES = [day, beach, night, chinatown, school, phoneStage, skyStage, mountain, river, volcano, moon, playroom, grey];
const world = createWorld(scene, STAGES);
const traffic = createTraffic(scene);
const cutView = createCutView(scene);
const gateNow = () => (world.stage === mountain ? GATE : world.stage === skyStage ? SKY : riverNow() ? WHIRL : null); // 近道があるのは、峠道（旧道）と雲の上（飛行機）
const caveNow = () => world.stage === mountain, flyNow = () => world.stage === skyStage;
const riverNow = () => world.stage === river; // 川くだりだけ、車は船（近道では潜水艦）になる
let boat = null, stream = null, dived = 0; // stream = 川に出る物 { fish, whirl, props, water }　dived = 潜水艦への変わり具合 0〜1
let plane = null, herd = null, rainbow = null;
const riceNow = () => world.stage === chinatown; // チャーハンが飛んでくるのはチャイナタウンだけ
const waveNow = () => world.stage === beach; // 大波は夕焼けの海辺だけ
let wave = null;
const tubeNow = () => world.stage === phoneStage; // スワイプで場所が変わるのは「スマホの中」だけ
let tube = null;
const lavaNow = () => world.stage === volcano; // 噴石とマグマが降るのは「火山の中」だけ
let lava = null, beasts = null, quake = 0; // quake = 地鳴りの揺れ
const nightK = () => { const s = now - nightFrom; return calm.matches ? THREE.MathUtils.smoothstep(s, 0, 1.5) : s < 0.12 ? 0.85 : s < 0.3 ? 0.1 : s < 0.42 ? 0.95 : s < 0.75 ? 0.2 : THREE.MathUtils.smoothstep(s, 0.6, 1.1); }; // 蛍光灯がパチパチして消える
const moonNow = () => world.stage === moon; // 月だけ、3車線×3段。走るのはヘルメットをかぶったライオン
let astro = null, astroFx = null, space = null;
const schoolNow = () => world.stage === school; // 学校の廊下だけ、車ではなく小学生が走る
const torch = new THREE.SpotLight('#ffe6b0', 0, 110, 0.4, 0.8, 1); torch.target.position.set(0, 0.5, -30); // 夜の学校の懐中電灯
let nightFrom = -99;
let hall = null; // 廊下に出る物をまとめて { doors, teachers, lessons, tests, helpers, props }
let rice = null, bao = null; // 鍋と小籠包は、チャイナタウンを選んだときに初めて作る
const forced = params.get('stage') === 'shortcut' ? shortcut : undefined; // 確認用：近道の中を見る
const music = createMusic([house, atari, dnb]);
const sound = createSound(music);
const ghosts = createGhosts(scene);
let lion = null; // ライオンは、部屋に入ったときに初めて作る
const items = createItems(scene);
const car = createCar();
scene.add(car.group);
const kid = createKid(), kidFx = new THREE.Group();
kidFx.scale.set(0.85, 1.35, 0.42); kid.group.add(kidFx); kid.group.visible = false; scene.add(kid.group);
let me = car; // いま走っている体（車か、小学生）
const carEffects = createCarEffects(car.group), kidEffects = createCarEffects(kidFx, true), effects = { update(o) { (me === kid ? kidEffects : me === astro ? astroFx : me === car ? carEffects : boatEffects).update(o); } };
let boatEffects = null;
let paint;
const garage = createGarage($('paint'), (p) => {
  paint = p; car.setPaint(p); kid.setPaint(p); boat?.setPaint(p); astro?.setPaint(p);
  [p.body, p.roof, p.wheels].forEach((c, i) => { $('colors').querySelectorAll('i')[i].style.background = c; });
});
// スマホでは、色のつまみをふだんは畳んで、街と車を広く見せる
function openColors(on) {
  document.body.toggleAttribute('data-colors', on);
  $('colors').setAttribute('aria-expanded', on); $('colors').lastElementChild.textContent = on ? '閉じる' : '色';
}
$('colors').onclick = () => openColors(!document.body.hasAttribute('data-colors'));

// --- 画面の切り替え：garage（色と遊び方）→ play → crash / finish → result ---
let screen, screenAt = 0, now = 0, run, paused = false, freeDist = 0;
let ta = null;    // タイムアタック中だけ入る
let course = 0;   // 0 = エンドレス、1〜3 = タイムアタックのコース
let best = 0;
try { best = +localStorage.getItem('car-runner:best') || 0; } catch { /* 保存なしで遊べる */ }
let boss = false, bossBest = 0, glide = 0; // glide = 眠ったあと、車が止まるまでに進んだ距離
try { bossBest = +localStorage.getItem('car-runner:boss') || 0; } catch { /* 同上 */ }
const newRun = () => new (riverNow() ? RiverRun : flyNow() ? SkyRun : gateNow() ? ShortcutRun : riceNow() ? RiceRun : waveNow() ? WaveRun : tubeNow() ? TubeRun : lavaNow() ? VolcanoRun : schoolNow() ? SchoolRun : moonNow() ? MoonRun : Run)({ seed: +params.get('seed') || (Math.random() * 2 ** 31) | 0, gate: gateNow() });
// 記録の入れ物。コースが同じステージは同じ組。**名前は変えない**（コースの中身が変わっても、records.js が前の記録を残す）
const groupNow = () => (riverNow() ? 'river' : flyNow() ? 'sky' : gateNow() ? 'cut' : riceNow() ? 'rice' : waveNow() ? 'waves' : tubeNow() ? 'tube' : lavaNow() ? 'lava' : schoolNow() ? 'school' : moonNow() ? 'moon' : 'base');
inherit(sig); // 前の形の入れ物に残っている記録を、一度だけ引き継ぐ

function show(name) {
  screen = document.body.dataset.screen = name;
  screenAt = now;
}
const told = new Set();
let hitBy = ''; // 何にぶつかって終わったか
function start() {
  sound.unlock();
  document.activeElement?.blur(); openColors(false);
  ta = null; glide = 0;
  boss = !!world.stage.boss;
  if (boss) run = new BossRun({ seed: +params.get('seed') || (Math.random() * 2 ** 31) | 0 });
  else if (course) {
    ta = new TimeAttack({ course: COURSES[course - 1], records: (plan) => loadRecords(groupNow(), course, plan), gate: gateNow(), rice: riceNow(), wave: waveNow(), tube: tubeNow(), lava: lavaNow(), school: schoolNow(), moon: moonNow() });
    run = ta.run;
    ghosts.setRecords(ta.records);
    setTrack(ta.records);
  } else run = newRun();
  if (params.has('night') && schoolNow() && !course) { if (params.has('only')) run.nightOnly = MYSTERY.findIndex((m) => m.id === params.get('only')); run.skipTo(250, NIGHT.at - 100, true); homeFrom = -99; } // 確認用：25万点の少し手前から。only=hanako などで1つだけ
  else if (params.has('late') && schoolNow() && !course) run.skipTo(200, HOME.at - 400); // 確認用：20万点の少し手前から
  ghosts.hide();
  rest = 0; lean = 0;
  me.group.visible = true;
  me.group.position.y = kid.group.position.z = 0; pitch = 0;
  music.restart();
  $('count').textContent = '';
  $('warn').classList.remove('on'); $('wonder').classList.remove('on');
  $('pops').replaceChildren();
  $('flash').className = '';
  const tip = document.querySelector('.hint').textContent; // スマホでは、遊び方を走り始めに出す（同じ文は1回だけ）
  $('tip').classList.remove('on');
  if (!told.has(tip)) { told.add(tip); $('tip').textContent = tip; void $('tip').offsetWidth; $('tip').classList.add('on'); }
  show('play');
}
function finishTimeAttack() {
  const prev = ta.records[0], time = ta.finished;
  saveRecord(groupNow(), course, ta.plan, ta.record(loadPaint()));
  navigator.storage?.persist?.().catch(() => {}); // ブラウザーに「自動で消さないで」と頼む
  $('final').textContent = formatTime(time);
  const vs = !prev ? '最初の記録。次はこの自分と競える' : ta.delta < 0 ? `${prev.old ? '前のコースの自分' : '過去の自分'}に ${Math.abs(ta.delta).toFixed(2)} 秒勝った` : `${prev.old ? '前のコースの自分' : '最速の自分'}まで あと ${ta.delta.toFixed(2)} 秒`;
  $('detail').textContent = `${vs}\nすり抜け ${run.nearCount}　衝突 ${ta.crashes}`;
  drawModes();
  show('result');
}
function finishBoss() {
  const record = !bossBest || run.t < bossBest, prev = bossBest;
  if (record) { bossBest = run.t; try { localStorage.setItem('car-runner:boss', bossBest); } catch { /* 同上 */ } }
  $('final').textContent = formatTime(run.t);
  $('detail').textContent = `ライオンが眠った。${!prev ? '最初の記録' : record ? '自己ベスト更新' : `ベスト ${formatTime(prev)}`}\nなでなで ${run.pats}　すり抜け ${run.nearCount}　ぶつかった ${run.hits}`;
  drawModes();
  show('result');
}
function finish() {
  const record = run.score > best && !params.has('late') && !params.has('night'); // 途中から始めた点は残さない
  if (record) { best = run.score; try { localStorage.setItem('car-runner:best', best); } catch { /* 同上 */ } }
  $('final').textContent = run.score.toLocaleString();
  $('detail').textContent = `${schoolNow() ? (MYSTERY.some((m) => m.id === hitBy) ? `「${MYSTERY.find((m) => m.id === hitBy).name}」につかまった……\n` : ['crowd', 'late'].includes(hitBy) ? '下校の波にのまれた! 廊下に立ってなさい。\n' : 'つかまった! 廊下に立ってなさい。\n') : ''}${record ? '自己ベスト更新' : `ベスト ${best.toLocaleString()}`}\nすり抜け ${run.nearCount}　コイン ${run.coinCount}`;
  drawModes();
  show('result');
}
function setPaused(on) {
  if (on && screen !== 'play') return;
  paused = on;
  document.body.toggleAttribute('data-paused', on);
}

// --- 操作 ---
function steer(dir) {
  if (screen !== 'play' || paused) return;
  const before = run.to;
  (ta || run).steer(dir);
  if (run.to !== before) sound.lane();
}
function climb(dir) { // 月だけ：上下の段へ
  if (screen !== 'play' || paused || !run.climb) return;
  (ta || run).climb(dir);
}
function jump() {
  if (screen === 'play' && !paused) return (ta || run).jump();
}
// 左右をほぼ同時に押したらジャンプ。先に押した方で動きかけた分は、元の車線へ戻す
const DIRS = { ArrowLeft: -1, KeyA: -1, ArrowRight: 1, KeyD: 1 };
const RISE = { ArrowUp: 1, KeyW: 1, ArrowDown: -1, KeyS: -1 };
const TOGETHER = 120; // ミリ秒
let lastPress = { dir: 0, at: -1e9, moved: false };
function press(dir, at) {
  const both = dir === -lastPress.dir && at - lastPress.at < TOGETHER;
  if (both && run.gauge >= 1 && !run.air) {
    if (lastPress.moved && run.changing) steer(dir);
    jump();
    lastPress = { dir: 0, at: -1e9, moved: false };
    return;
  }
  const to = run.to;
  steer(dir);
  lastPress = { dir, at, moved: run.to !== to };
}
addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
  sound.unlock();
  const dir = DIRS[e.code];
  if (paused) { setPaused(false); return; }
  if (dir && screen === 'garage' && document.activeElement?.type !== 'range') { e.preventDefault(); setStage(world.index + dir); }
  else if (dir && screen === 'play') { e.preventDefault(); press(dir, e.timeStamp); }
  else if (moonNow() && screen === 'play' && RISE[e.code]) { e.preventDefault(); climb(RISE[e.code]); }
  else if ((e.code === 'Space' || e.code === 'Enter') && document.activeElement?.tagName !== 'BUTTON') {
    if (screen === 'garage' || screen === 'result') { e.preventDefault(); start(); }
  } else if (e.code === 'KeyR' && ta && screen === 'play') start(); // すぐ最初から
  else if (e.code === 'Escape') setPaused(true);
});
let swipe = null;
const canvas = $('view');
canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  if (swipe) jump(); // 2本目の指 = 左右同時
  else swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
canvas.addEventListener('pointermove', (e) => { // 指を離すのを待たず、動いた瞬間に曲がる
  if (swipe?.id !== e.pointerId) return;
  const x = e.clientX, y = e.clientY;
  if (screen === 'garage') { // 街を横へ払うと、次の街
    const d = x - swipe.x;
    if (!swipe.done && Math.abs(d) > 40 && Math.abs(d) > Math.abs(y - swipe.y)) { swipe.done = true; setStage(world.index - Math.sign(d)); }
    return;
  }
  if (moonNow()) { // 月は上下左右。指をつけたまま続けて払える
    const dx = x - swipe.x, dy = y - swipe.y, side = Math.abs(dx) > Math.abs(dy), d = side ? Math.sign(dx) : -Math.sign(dy), way = side ? d : d * 2;
    if (way === swipe.way && (side ? dx * swipe.dx > 0 : dy * swipe.dy > 0)) { swipe.x = x; swipe.y = y; return; } // 同じ向きへ払い続けている間は1回
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    if (side) steer(d); else climb(d);
    Object.assign(swipe, { way, dx: side ? d : 0, dy: side ? 0 : -d, x, y });
    return;
  }
  if (swipe.y - y > 34 && swipe.y - y > Math.abs(x - swipe.x) * 1.2) { jump(); swipe.y = -1e9; return; } // 上へ払う
  // 1回払うと1車線。指をつけたまま戻せば、逆へもう1回
  if (swipe.dir && (x - swipe.x) * swipe.dir > 0) swipe.x = x;
  const dir = Math.sign(x - swipe.x);
  if (Math.abs(x - swipe.x) < 22 || dir === swipe.dir) return;
  steer(dir);
  swipe.dir = dir; swipe.x = x;
});
for (const type of ['pointerup', 'pointercancel']) addEventListener(type, (e) => { if (swipe?.id !== e.pointerId) return; if (screen === 'garage' && !swipe.done) openColors(false); swipe = null; });
canvas.addEventListener('touchstart', (e) => { if (screen === 'play') e.preventDefault(); }, { passive: false }); // 端からの「戻る」を防ぐ
$('start').onclick = $('again').onclick = start;
$('recolor').onclick = () => { run = ta = null; boss = false; ghosts.hide(); me.group.visible = true; kid.group.position.z = 0; show('garage'); };
$('pause').onclick = () => { sound.unlock(); setPaused(false); };
const muteLabel = () => { $('mute').textContent = sound.muted ? '音 オフ' : '音 オン'; };
$('mute').onclick = () => { sound.unlock(); sound.setMuted(!sound.muted); muteLabel(); $('mute').blur(); };
muteLabel();
let ready = false; // 遊び方のボタンができたら true
// ステージ：色を選ぶ画面で、‹ › か ← → で切り替える
const gaugeWord = () => { const touch = matchMedia('(pointer: coarse)').matches; return moonNow() ? (touch ? '2本指で流れ星' : '← → 同時で流れ星') : touch ? '上へスワイプでジャンプ' : '← → 同時でジャンプ'; };
function setStage(i) {
  world.select(i);
  const { name, dark, sky, traffic: color } = world.stage;
  traffic.setColor(color);
  $('stageName').textContent = name;
  document.body.toggleAttribute('data-boss', !!world.stage.boss);
  if (world.stage.boss) lion ??= createBossView(scene); else lion?.hide();
  if (riceNow()) {
    rice ??= createRiceView(scene); bao ??= createBaoView(scene, $('soup'));
    for (const v of [rice, bao]) v.warm(() => renderer.render(scene, camera));
  } else { rice?.hide(); bao?.hide(); }
  if (waveNow()) { wave ??= createWaveView(scene); wave.warm(() => renderer.render(scene, camera)); } else wave?.hide();
  if (riverNow() && !boat) { boat = createBoat(); boatEffects = createCarEffects(boat.group); boat.setPaint(paint); scene.add(boat.group); }
  if (moonNow() && !astro) { astro = createAstroLion(); const fx = new THREE.Group(); fx.scale.set(0.8, 1.1, 0.5); fx.position.y = 0.6; astro.chassis.add(fx); astroFx = createCarEffects(fx); astro.setPaint(paint); scene.add(astro.group); }
  me = schoolNow() ? kid : riverNow() ? boat : moonNow() ? astro : car; for (const m of [car, kid, boat, astro]) if (m) m.group.visible = me === m;
  ghosts.as(schoolNow() ? 'kid' : riverNow() ? 'boat' : moonNow() ? 'lion' : 'car');
  garage.names(schoolNow() ? ['ランドセル', '帽子', 'くつ'] : riverNow() ? ['船体', 'デッキ', 'ライン'] : moonNow() ? ['ヘルメット', 'アンテナ', '首の輪'] : undefined);
  $('start').textContent = schoolNow() ? 'にげる' : riverNow() ? '出航' : moonNow() ? 'はねる' : '走る';
  $('gauge').lastElementChild.textContent = gaugeWord();
  if (moonNow()) { space ??= createMoonView(scene); space.warm(() => renderer.render(scene, camera)); } else space?.hide();
  if (riverNow()) {
    stream ??= { fish: createFishView(scene), whirl: createDiveView(scene), props: createProps(scene, [riverProps, seaProps]), water: createWater($('water')) };
    const draw = () => renderer.render(scene, camera);
    dived = 0;
    stream.fish.warm(() => stream.whirl.warm(() => stream.props.warm(draw)));
    for (const inside of [true, false]) { // 潜った瞬間に止まらないよう、どの場所も一度ずつ、先に本当に描いておく（compile だけでは形が送られない）
      world.show(inside ? undersea : undefined);
      for (const k of inside ? [1, 0.75] : [0.5, 0.25, 0]) { boat.dive(k); boat.sail({ time: 1, speed: 1, lean: 0, air: false, inside, taking: false }); draw(); }
      for (let d = 0; d < 480; d += 120) { world.update(d, 0, me.group.position); draw(); }
      if (inside) stream.fish.warm(() => stream.whirl.warm(() => stream.props.warm(draw)));
    }
  } else if (stream) for (const k in stream) stream[k].hide();
  if (schoolNow()) scene.add(torch, torch.target); else scene.remove(torch, torch.target);
  torch.intensity = 0;
  if (schoolNow()) {
    hall ??= { doors: createDoors(scene), teachers: createTeacherView(scene), lessons: createLessonView(scene), tests: createTestView(scene), crowd: createCrowdView(scene), hanako: createHanakoView(scene), jintai: createJintaiView(scene), eyes: createEyesView(scene), piano: createPianoView(scene), paper: createPaperView(scene), kinjiro: createKinjiroView(scene), mirror: createMirrorView(scene), helpers: createHelpers(scene), props: createProps(scene, [schoolProps]) };
    hall.mirror.setPaint(paint);
    $('wonder').textContent = '其の一二三四五六七' + MYSTERY.map((m) => m.name).join(''); // 見えないまま字を1回組んで、題名が出る瞬間に止まらないようにする
    Object.values(hall).reduceRight((next, v) => () => v.warm(next), () => renderer.render(scene, camera))();
    world.show(schoolyard); renderer.compile(scene, camera); world.show(); // 飛び出した瞬間に止まらないよう、先に作っておく
  } else if (hall) for (const v of Object.values(hall)) v.hide();
  document.body.toggleAttribute('data-tube', tubeNow());
  if (tubeNow()) {
    tube ??= createTubeView(scene, { caption: $('clip'), by: $('clip').children[0], title: $('clip').children[1], views: $('clip').children[2], bar: $('clipbar').firstElementChild });
    tube.warm(world, renderer, camera);
  } else tube?.hide();
  if (lavaNow()) {
    lava ??= createLavaView(scene); beasts ??= createProps(scene, [volcanoProps]);
    lava.warm(() => beasts.warm(() => renderer.render(scene, camera)));
  } else { lava?.hide(); beasts?.hide(); }
  if (ready) drawModes(); // 峠道とチャイナタウンは記録が別なので、書き直す
  if (flyNow()) { plane ??= createPlaneView(scene); herd ??= createCarryView(scene); rainbow ??= createRainbowView(scene); plane.warm(() => herd.warm(() => rainbow.warm(() => renderer.render(scene, camera)))); } else { plane?.hide(); herd?.hide(); rainbow?.hide(); }
  if (caveNow()) { world.show(shortcut); renderer.compile(scene, camera); world.show(); } // 飛び込んだ瞬間に止まらないよう、先に作っておく
  document.body.toggleAttribute('data-dark', !!dark);
  document.querySelector('meta[name="theme-color"]').content = document.body.style.background = sky.at(-1)[1];
  try { localStorage.setItem('car-runner:stage', world.stage.id); } catch { /* 保存なしで遊べる */ }
}
{
  let id = params.get('stage');
  try { id ??= localStorage.getItem('car-runner:stage'); } catch { /* 1つ目から */ }
  setStage(Math.max(0, STAGES.findIndex((s) => s.id === id)));
  items.warm(() => renderer.render(scene, camera));
}
for (const [id, d] of [['stagePrev', -1], ['stageNext', 1]]) $(id).onclick = () => { setStage(world.index + d); $(id).blur(); };
const songLabel = () => { $('song').textContent = `♪ ${music.name}`; };
$('song').onclick = () => {
  sound.unlock();
  music.select(music.index + 1);
  try { localStorage.setItem('car-runner:song', music.name); } catch { /* 保存なしで遊べる */ }
  songLabel(); $('song').blur();
};
try { music.choose(localStorage.getItem('car-runner:song')); } catch { /* 1曲目から */ }
songLabel();
$('garage').addEventListener('pointerdown', () => sound.unlock()); // 色を選びながら曲が聞ける
document.addEventListener('visibilitychange', () => {
  if (document.hidden) { setPaused(true); sound.suspend(); }
});

// --- 遊び方を選ぶ ---
const modeBtns = [0, ...COURSES.map((c) => c.id)].map((id) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.onclick = () => { course = id; drawModes(); };
  $('modes').append(b);
  return b;
});
function drawHint() {
  const coarse = matchMedia('(pointer: coarse)').matches;
  document.querySelector('.hint').textContent = schoolNow() ? `${coarse ? '左右スワイプ' : '← →'}でにげる。${coarse ? '上スワイプ' : '同時押し'}でジャンプ。0点のテストは踏むと100点になって、校庭への近道が開く。`
    : moonNow() ? `${coarse ? '上下左右にスワイプ' : '↑ ↓ ← →'}で3×3マスを動く。四角が赤いときは当たる。壁の穴を抜けよう。${coarse ? '2本指' : '← → 同時'}で流れ星。`
    : riverNow() ? `${coarse ? '左右スワイプ' : '← →'}でよける。水面に輪が出たら、魚が跳んでくる。渦が巻いたら、右端からもう一度右で潜水艦に変身。`
    : world.stage.boss
    ? `影が出た車線から逃げ、${coarse ? 'ゲージが溜まったら上スワイプ' : 'ゲージが溜まったら ← → 同時押し'}か矢印の台で、伏せた頭に飛び乗ってなでる。`
    : `${coarse ? '左右スワイプで車線、ゲージが溜まったら上スワイプでジャンプ。' : '← → で車線、ゲージが溜まったら同時押しでジャンプ。'}${course ? 'ぎりぎりで抜けるほど加速。' : 'ぎりぎりで抜けると点。'}`;
}
function drawModes() {
  modeBtns.forEach((b, id) => {
    const top = id ? bestTime(groupNow(), id) : best;
    b.innerHTML = `${id ? `コース${id}` : 'エンドレス'}<small>${!top ? '－' : id ? formatTime(top) : top.toLocaleString()}</small>`;
    b.setAttribute('aria-pressed', id === course);
  });
  drawHint();
  document.body.dataset.mode = course ? 'ta' : 'endless';
}
ready = true;
drawModes();

// --- 画面の文字 ---
let dots = [];
function setTrack(records) { // 上の線：過去の自分と今の自分が、コースのどこに居るか
  $('track').replaceChildren();
  dots = [...records, null].map((rec) => {
    const el = document.createElement('i');
    el.className = rec ? '' : 'me';
    el.style.background = (rec ? rec.paint : loadPaint()).body;
    $('track').append(el);
    return { el, rec };
  });
}
function pop(text, lane, small) {
  const el = document.createElement('b');
  el.textContent = text;
  el.className = small ? 'small' : '';
  el.style.left = `${50 + (lane - 1) * 22}%`;
  el.onanimationend = () => el.remove();
  $('pops').append(el);
}
function handleBoss(e) { // ボス戦だけの言葉と音。扱ったら true
  if (e.type === 'asleep') { sound.bank(); $('pops').replaceChildren(); pop('おやすみ', 1); show('finish'); }
  else if (e.type === 'notice') { if (e.kind !== 'paw') sound.horn(); if (e.kind === 'sweep') pop('しっぽが来る! 矢印へ', 1, true); if (e.kind === 'flop') pop('伏せる! 矢印から頭へ', 1, true); }
  else if (e.type === 'slam') { sound.land(); kick = 1.2; }
  else if (e.type === 'near') { sound.near(run.chain, Math.sign(run.laneX(e.lane) - run.x)); pop(e.margin < 0.15 ? 'ぎりぎり!!' : 'ひらり', e.lane); kick = 1; }
  else if (e.type === 'stomp') { sound.beat(); $('pops').replaceChildren(); pop('なでなで!', 1); kick = 2; }
  else if (e.type === 'over') { /* 飛び越えは音も言葉もなし */ }
  else if (e.type === 'crash') { sound.bump(); pop('ぽふっ', run.to); }
  else if (e.type === 'bump') { sound.bump(); pop('ぽふっ', run.to, true); }
  else if (e.type === 'bank') { /* 点は使わない */ }
  else return false;
  return true;
}
const SUBJECT = { math: '算数', science: '理科', music: '音楽', pe: '体育' };
const SCHOOL_SAY = { teacher: '先生が来る!', staff: '職員室だ!! 先生だらけ', chalk: 'チョークが飛んでくる!', test: '抜き打ちテスト!', wig: '校長先生だ!' };
const SCHOOL_WON = { teacher: 'にげきった!', staff: '職員室を突破!!', chalk: 'チョークをかわした!', test: 'テストからにげた!', lesson: '授業からにげた!', rush: '下校ラッシュを突破!!', wig: 'カツラをよけた!' };
function handleSchool(e) { // 学校だけの言葉と音。扱ったら true
  const side = e.side || 0;
  if (e.type === 'home') { sound.chime(); $('pops').replaceChildren(); warn('下校時間だ!! みんなが走ってくる'); homeFrom = now; kick = 1.5; }
  else if (e.type === 'night') { nightFrom = now; sound.night(); $('pops').replaceChildren(); warn('夜の学校……　超ハードモード'); kick = 2.5; }
  else if (e.type === 'event' && e.mystery) { sound.wonder(); sound.mystery(e.kind, 0); wonder(e.mystery, e.name); }
  else if (e.type === 'mystery') { sound.bank(); $('pops').replaceChildren(); pop(`七不思議 ${e.n}/7 +${e.points.toLocaleString()}`, 1); kick = 1.5; }
  else if (e.type === 'solved') { sound.correct(); $('pops').replaceChildren(); pop(`七不思議を全部見た!! +${e.points.toLocaleString()}`, 1); kick = 2.5; }
  else if (MYSTERY.some((m) => m.id === e.kind) && ['mark', 'door', 'out'].includes(e.type)) { if (e.type === 'door') sound.slide(); sound.mystery(e.kind, e.type === 'out' ? 2 : 1); if (e.type === 'out') kick = 0.8; }
  else if (['over', 'stomp'].includes(e.type) && MYSTERY.some((m) => m.id === e.on)) { if (e.type === 'stomp') { sound.stomp(run.chain); kick = 1; } pop(`${e.type === 'stomp' ? '踏んだ!?' : '飛び越えた!'} +${e.points}`, e.lane, true); }
  else if (e.kind === 'rush' && e.type !== 'survive') {
    if (e.type === 'event' && run.homeCount > 1) warn('下校ラッシュ! すき間へ');
    if (e.type === 'event' || (e.type === 'out' && e.k % 2)) sound.stampede();
    if (e.type === 'out') pop(e.form === 'late' ? 'まってー!' : ['わーい!', 'また明日ー!', 'さようならー!', '公園いこ!', 'おなかすいた!', 'どいてー!'][(e.k + run.homeCount) % 6], e.k % 2 ? 2 : 0, true);
  }
  else if (e.type === 'over' && (e.on === 'crowd' || e.on === 'late')) pop(ta ? '馬とび!' : `馬とび! +${e.points}`, e.lane, true);
  else if (e.type === 'stomp' && (e.on === 'crowd' || e.on === 'late')) { sound.stomp(run.chain); pop(`ランドセルでぽよん! +${e.points}`, e.lane); kick = 1; }
  else if (e.type === 'smash' && (e.on === 'crowd' || e.on === 'late')) { sound.dash(); pop(`道をあけて! +${e.points}`, e.lane, true); kick = 1; }
  else if (e.type === 'event') { if (e.kind === 'lesson') sound.chime(); warn(e.kind === 'lesson' ? `${SUBJECT[e.subject]}の授業だ!` : SCHOOL_SAY[e.kind]); }
  else if (e.type === 'rattle') sound.rattle();
  else if (e.type === 'door') { sound.slide(); kick = 0.8; if (e.who === 'pe') sound.whistle2(); }
  else if (e.type === 'mark') sound.fall();
  else if (e.type === 'out') {
    if (e.kind === 'test') sound.paper(); else if (e.kind === 'chalk') sound.chalk(e.who === 'pe'); else if (e.kind === 'lesson') sound.thud(); else if (e.kind !== 'wig') sound.bump();
    if (e.kind === 'teacher' || e.kind === 'staff') pop(['こらー!', '待ちなさい!', '宿題は!?', 'ろうかは走らない!'][(e.k + run.sets.length + Math.floor(run.t)) % 4], side + 1, true);
  }
  else if (e.type === 'pop') sound.popOut();
  else if (e.type === 'slip') { sound.slip(); $('pops').replaceChildren(); pop('つるっ!', run.to); if (e.lost) pop(`−${e.lost.toLocaleString()}`, 1, true); kick = 2; }
  else if (e.type === 'survive') { sound.bank(); $('pops').replaceChildren(); const word = SCHOOL_WON[e.kind]; pop(ta ? word : `${word} +${e.points}`, 1); }
  else if (e.type === 'enemy') { sound.horn(); warn('0点のテストだ! 踏め!'); }
  else if (e.type === 'beat') { sound.correct(); $('pops').replaceChildren(); pop(ta ? '100点!!' : `100点!! +${e.points.toLocaleString()}`, 1); kick = 2.5; }
  else if (e.type === 'smash' && e.on === 'monster') { sound.smash(); sound.wrong(); pop('0点のまま…', 1); kick = 1; }
  else if (e.type === 'over' && e.on === 'teacher') pop(ta ? '馬とび!' : `馬とび! +${e.points}`, e.lane, true);
  else if (e.type === 'boom') { sound.slide(); sound.bank(); pop('近道が開いた! 右へ', 2); kick = 1.5; }
  else if (e.type === 'enter') { sound.dash(); flash(run.night ? 'moon' : 'out'); $('pops').replaceChildren(); pop(run.night ? '夜の校庭だ!' : '校庭だ!', 1); }
  else if (e.type === 'item' && e.item !== 'jump') { sound.item(); if (e.item === 'dash') sound.dash(); pop(e.item === 'dash' ? '給食パワー!' : 'ばんそうこう!', run.to); kick = 1; }
  else if (e.type === 'guard') { sound.guard(); pop('ばんそうこうが守った', 1, true); }
  else if (e.type === 'crash' && !ta) { hitBy = e.o.type; sound.crash(); $('pops').replaceChildren(); show('crash'); }
  else if (e.type === 'crash') { sound.crash(); pop('つかまった!', run.to, true); hitAt = now; }
  else return false;
  return true;
}
function handleMoon(e) { // 月だけの言葉と音。扱ったら true
  if (e.type === 'climb') { sound.hop(e.dir); astro.puff(now, e.dir); }
  else if (e.type === 'land') { sound.moonLand(); astro.land(now); }
  else if (e.type === 'item' && e.item === 'jump') { sound.boing(); astro.puff(now, 1); pop('ぼよーん!', run.to); kick = 1; }
  else if (e.type === 'comet') { sound.dash(); sound.twinkle(); $('pops').replaceChildren(); pop('流れ星!', 1); kick = 2; }
  else if (e.type === 'gates') { sound.radio(); warn(`壁が${e.n}枚! 穴を抜けろ`); }
  else if (e.type === 'hole') { sound.twinkle(); $('pops').replaceChildren(); const word = e.all ? `${e.all}枚ぜんぶ抜けた!!` : 'すぽっ!'; pop(ta ? word : `${word} +${e.points}`, 1); kick = e.all ? 2 : 1; }
  else return false;
  return true;
}
let homeFrom = -99; // 下校時間になった時刻。6秒かけて夕焼けになる
let stride = 0, strideN = 0; // 足音：2.6 m ごと
function poseKid(d, vy = 0) { // 小学生の体の動き
  if (me !== kid) return;
  const running = run && screen !== 'garage', W = run?.slipUntil - run?.slipFrom;
  stride += d; if (running && screen === 'play' && !run.air && !run.slipping && stride > 2.6) { stride %= 2.6; sound.step(strideN++ % 2); }
  kid.pose({ time: now, idle: !running, air: running && run.y > 0.05 ? Math.min(1, run.y / 0.6) : 0, vy,
    slip: running && run.slipping ? (run.t - run.slipFrom) / W : -1, wig: !!(running && run.t < run.wigUntil), dash: running && run.dashing ? 1 : 0, lean: running ? lean : 0,
    crash: screen === 'crash' ? Math.min(1, (now - screenAt) / 0.45) : 0, caught: screen === 'result' && !ta });
}
let kick = 0, moonY = 0;
function flash(kind) { // 近道に出入りする瞬間：入るときは闇、出るときは光
  const el = $('flash');
  el.className = ''; void el.offsetWidth; el.className = kind;
}
function wonder(no, name) { // 七不思議の題名の札。たて書きで、数秒で消える
  const el = $('wonder');
  el.replaceChildren(...[`其の${'一二三四五六七'[no - 1]}`, name].map((t, i) => Object.assign(document.createElement(i ? 'b' : 'i'), { textContent: t })));
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
}
function warn(text = '敵が来た!') { // 敵が来た合図。文字は1回だけ点いて消える
  const el = $('warn');
  el.textContent = text;
  el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
}
const FACES = { near: 'wow', beat: 'laugh', stomp: 'laugh', smash: 'laugh', crash: 'laugh', bump: 'ouch', enemy: 'wow' }; // 見ている人の顔
function handle(events) {
  for (const e of events) {
    if (schoolNow() && handleSchool(e)) continue;
    if (moonNow() && handleMoon(e)) continue;
    if (tubeNow() && FACES[e.type]) tube.react(FACES[e.type], now, e.type === 'crash' ? 2.4 : 1.1);
    if (boss && handleBoss(e)) continue;
    if (ta && e.type === 'count') {
      $('count').textContent = e.left || '';
      if (e.left) sound.coin(); else sound.bank();
    } else if (ta && e.type === 'crash') { sound.crash(); pop('衝突', run.to, true); hitAt = now; }
    else if (ta && e.type === 'bump') { sound.bump(); pop('減速', 1, true); }
    else if (ta && e.type === 'bank') { /* 点は使わない */ }
    else if (e.type === 'finish') { sound.bank(); show('finish'); }
    else if (e.type === 'near') {
      sound.near(run.chain, Math.sign(run.laneX(e.lane) - run.x));
      pop(ta ? (e.margin < 0.15 ? '加速!!' : '加速') : `+${e.points}`, e.lane);
      kick = 1;
    } else if (e.type === 'item') {
      if (e.item === 'jump') sound.jump(); else if (e.item === 'dash') sound.dash(); else sound.item();
      if (e.item !== 'jump') pop(e.item === 'dash' ? 'ダッシュ!' : 'バリア', run.to, true);
      kick = 1;
    } else if (e.type === 'ready') sound.item();
    else if (e.type === 'jump') { sound.jump(); kick = 1; }
    else if (e.type === 'over') pop(ta ? '飛び越え' : `飛び越え +${e.points}`, e.lane, true);
    else if (e.type === 'stomp') { sound.stomp(run.chain); pop(ta ? '踏んだ!' : `踏んだ! +${e.points}`, e.lane); kick = 1; }
    else if (e.type === 'smash') { sound.smash(); if (!ta && !events.some((q) => q.type === 'burst')) pop(`+${e.points}`, e.lane, true); kick = 1; }
    else if (e.type === 'wave') { sound.swell(); warn(`大波が${e.n}つ!`); }
    else if (e.type === 'surge') sound.surge();
    else if (e.type === 'tube') { sound.tube(); if (!e.k) { $('warn').classList.remove('on'); pop('サーファーの下へ!', 1); } }
    else if (e.type === 'through') { sound.near(run.chain, 0); $('pops').replaceChildren(); const word = e.all ? `${e.all}連続!` : 'くぐった!'; pop(ta ? word : `${word} +${e.points}`, 1); }
    else if (e.type === 'crest') { sound.crest(); kick = 2.5; if (run.y < 2.5) flash('wet'); }
    else if (e.type === 'bao') { sound.whistle(); warn('小籠包爆弾!'); }
    else if (e.type === 'lock') sound.lock();
    else if (e.type === 'soup') { sound.soup(); pop('あつっ!', run.to); kick = 2.5; }
    else if (e.type === 'dodge') { sound.near(run.chain, Math.sign(run.laneX(e.lane) - run.x)); pop(ta ? 'かわした!' : `かわした! +${e.points}`, run.to); kick = 1; }
    else if (e.type === 'baoOff') { sound.smash(); pop('はじいた!', run.to, true); }
    else if (e.type === 'toss') { sound.wok(); warn(e.full ? 'チャーハン封鎖! 矢印へ' : 'チャーハンが来た!'); }
    else if (e.type === 'splat') { sound.splat(); kick = 2; }
    else if (e.type === 'burst') { sound.beat(); if (waveNow()) sound.crest(); pop('突き破った!', 1); kick = 2.5; }
    else if (e.type === 'herd') { sound.item(); warn('ユニコーンが来た!'); }
    else if (e.type === 'hoist') { sound.jump(); $('pops').replaceChildren(); pop('虹色の種を取れ!', 1); kick = 1.5; }
    else if (e.type === 'seed') { sound.bank(); sound.dash(); $('pops').replaceChildren(); pop(ta ? '虹が生えた!' : `虹が生えた! +${e.points}`, 1); kick = 2; }
    else if (e.type === 'ride') { sound.stomp(4); kick = 2.5; }
    else if (e.type === 'drop') { sound.land(); sound.bank(); pop('次の雲へ!', 1); kick = 1.5; }
    else if (e.type === 'swipe') { sound.lane(); sound.dash(); kick = 1.2; }
    else if (e.type === 'ad') { sound.item(); warn('広告です。スキップへ!'); tube.react('ouch', now, 1.6); }
    else if (e.type === 'skip') { sound.near(run.chain, 0); $('pops').replaceChildren(); pop(ta ? 'スキップ!' : `スキップ! +${e.points}`, 1); }
    else if (e.type === 'erupt') { sound.rumble(e.big); warn(e.big ? '大噴火だ!!' : '噴火! 赤い印を避けろ'); quake = e.big ? 1 : 0.55; }
    else if (e.type === 'mark') { if (riverNow()) sound.bubble(); else sound.fall(); }
    else if (e.type === 'lava') { if (e.kind === 'bomb') sound.thud(); else sound.sizzle(); quake = Math.max(quake, e.kind === 'bomb' ? 0.5 : 0.25); kick = 1; }
    else if (e.type === 'survive') { sound.bank(); $('pops').replaceChildren(); const word = e.big ? '大噴火を抜けた!' : e.kind === 'namazu' ? 'ヌシをかわした!!' : 'かわしきった!'; pop(ta ? word : `${word} +${e.points}`, 1); }
    else if (e.type === 'fish') { if (run.taking) continue; sound.fishy(e.kind); warn({ salmon: 'サケが跳んでくる!', flyer: 'トビウオの群れだ!', namazu: '川のヌシだ!!' }[e.kind]); }
    else if (e.type === 'fly') { sound.leapOut(e.kind); if (e.kind === 'namazu') { quake = Math.max(quake, 0.5); kick = 1.5; } }
    else if (e.type === 'plop') { sound.plop(e.kind); if (e.kind === 'namazu') { quake = Math.max(quake, 0.8); kick = 1.5; } }
    else if (e.type === 'wet') { if (e.side) pop(e.k > 0.8 ? 'ざっぱーん!!' : 'ばしゃっ!', e.side + 1, true); }
    else if (e.type === 'boom' && riverNow()) { sound.swirl(); warn('渦だ! 右へ飛び込め'); }
    else if (e.type === 'enter' && riverNow()) { sound.sub(); flash('sea'); $('pops').replaceChildren(); pop('潜水艦に変身!', 1); moveView(-DIVE.mouth, DIVE.deep); kick = 2; }
    else if (e.type === 'leave' && riverNow()) { sound.crest(); sound.jump(); flash('wet'); moveView(0, DIVE.exitY); pop(ta ? `近道 −${e.saved.toFixed(1)} 秒` : 'ざばーん!', 1); kick = 3; }
    else if (e.type === 'boom' && flyNow()) { sound.swell(); warn('飛行機が来た! 右へ'); }
    else if (e.type === 'boom') { sound.smash(); sound.crash(); pop('旧道が開いた! 右へ', 2); kick = 2.5; }
    else if (e.type === 'take') { if (flyNow()) sound.jump(); else if (riverNow()) sound.gulp(); else sound.lane(); kick = 1.5; }
    else if (e.type === 'enter' && flyNow()) { sound.land(); $('pops').replaceChildren(); pop('飛行機に乗った!', 1); moveView(-FLY.mouth, -FLY.deck); kick = 2; }
    else if (e.type === 'enter') { sound.dash(); flash('in'); $('pops').replaceChildren(); pop('近道!', 1); }
    else if (e.type === 'cut') { if (!ta) pop(`+${e.points}`, 2, true); }
    else if (e.type === 'leave') { sound.jump(); if (flyNow()) moveView(0, FLY.exitY); else flash('out'); pop(ta ? `近道 −${e.saved.toFixed(1)} 秒` : '抜けた!', 1); kick = 3; }
    else if (e.type === 'enemy') { sound.horn(); warn(); }
    else if (e.type === 'swerve') sound.screech();
    else if (e.type === 'beat') { sound.beat(); $('pops').replaceChildren(); pop(ta ? '撃破!' : `撃破! +${e.points.toLocaleString()}`, 1); kick = 2; }
    else if (e.type === 'guard') { sound.guard(); pop('バリアが守った', 1, true); }
    else if (e.type === 'land') sound.land();
    else if (e.type === 'coin') sound.coin();
    else if (e.type === 'bank') { sound.bank(); pop(`確定 +${e.points.toLocaleString()}`, 1, true); }
    else if (e.type === 'bump') { sound.bump(); if (e.lost) pop(`−${e.lost.toLocaleString()}`, 1, true); }
    else if (e.type === 'crash') { sound.crash(); show('crash'); }
  }
}
function drawHud() {
  $('gauge').firstElementChild.style.transform = `scaleX(${run.gauge})`;
  $('gauge').classList.toggle('full', run.gauge >= 1);
  if (boss) {
    const [b, small, bar] = $('chain').children;
    $('score').textContent = formatTime(run.t);
    $('chain').classList.add('on');
    b.textContent = 'ねむけ'; small.textContent = run.won ? 'ぐっすり' : ['じゃれている', '本気', '眠くなってきた'][run.phase];
    bar.style.transform = `scaleX(${run.sleep})`;
    return;
  }
  if (ta) {
    const [b, small, bar] = $('chain').children, { delta } = ta;
    $('score').textContent = formatTime(ta.finished ?? ta.time);
    $('chain').classList.add('on');
    b.textContent = delta === null ? '－' : formatDelta(delta);
    small.textContent = `${Math.round(run.speed() * ta.rate * 3.6)} km/h`;
    bar.style.transform = `scaleX(${ta.boost})`;
    for (const { el, rec } of dots) {
      const g = rec ? ghostAt(rec, ta.time) : run;
      el.style.left = `${Math.min(1, g ? run.dist(g.t) / TA.goal : 1) * 100}%`;
    }
    return;
  }
  $('score').textContent = run.score.toLocaleString();
  $('chain').classList.toggle('on', run.chain > 0);
  if (run.chain) {
    $('chain').children[0].textContent = `×${Math.min(run.chain, CFG.chainMax)}`;
    $('chain').children[1].textContent = run.potValue.toLocaleString();
    $('chain').children[2].style.transform = `scaleX(${run.chainLeft / CFG.chainTime})`;
  }
}

// --- カメラ ---
const camPos = new THREE.Vector3(4, 2.2, 6), camAim = new THREE.Vector3(0, 0.7, 0);
const wantPos = new THREE.Vector3(), wantAim = new THREE.Vector3();
let fov = 40, lift = 0, lean = 0, pitch = 0, camReady = false;
let roll = 0;
function moveView(x, y) { camPos.x += x; camAim.x += x; camPos.y += y; camAim.y += y; } // 足場が替わる瞬間に、見える絵を途切れさせない
function moveCamera(dt) {
  const aspect = innerWidth / innerHeight;
  let wantFov, wantLift = 0, bank = 0; // lift = 絵を上へずらす量（画面の高さに対する割合）
  if (screen === 'garage') { // 操作パネルを避けた側に車を置く
    const wide = innerWidth >= 560 && aspect > 1;
    if (wide) {
      wantFov = 40;
      wantPos.set(0, 2.16, 9); wantAim.set(2, world.stage.boss ? 1.5 : 0.6, 0); // ライオンの顔が札に隠れないように少し見上げる
    } else { // 縦長：パネルより上の空きに、車と街の両方を収める
      wantFov = 60;
      const f = 0.5 / Math.tan(Math.PI / 6), room = $('garage').getBoundingClientRect().top / innerHeight;
      const back = Math.max(8, 2.7 * f * 2 / aspect); // 車が横を向いても切れない距離
      const y = room * 0.55 / f * (back - 2);
      wantLift = 0.5 - room * 0.4; // 地平線を空きのまん中より少し上へ
      wantPos.set(0, y, back); wantAim.set(0, y, 0);
    }
  } else {
    const { x, y } = boss && run.won ? me.group.position : run;
    const s = calm.matches ? 0 : speed01();
    const tall = THREE.MathUtils.clamp((1 - aspect) / 0.5, 0, 1); // 縦長の画面では引いて3車線を収める
    wantPos.set(x * (0.6 + tall * 0.2), 4.6 + tall * 1.4, 8 + tall * 1.5);
    wantAim.set(x * (0.45 + tall * 0.2), 0.4, -12);
    if (!calm.matches) { wantPos.y += y * 0.55; wantAim.y += y * 0.4; } // 飛んだら少しだけついて上がる
    if (boss) { wantPos.y += 1.2; wantPos.z += 2.6; wantAim.y += 4.4 - tall; } // 大きなライオンが入るように引いて見上げる
    if (run.carry && !calm.matches) { const k = Math.min(1, run.y / 5); wantPos.y += 1.1 * k; wantPos.z += 2.4 * k; wantAim.y += 1.5 * k; } // 4頭が入るように引く
    if (run.riding) { // 虹の上では、道を走るときと同じ高さから見る
      const k = run.riding, r = run.carry.ride;
      wantPos.y += (y + 4.6 + tall * 1.4 - wantPos.y) * k; wantPos.z += (8.6 + tall * 1.5 - wantPos.z) * k;
      wantAim.y += (run.rideAt(r, run.dist() + 12) * 0.75 + y * 0.25 + 0.4 - wantAim.y) * k;
    }
    if (moonNow()) { wantPos.set(x * (0.5 + tall * 0.25), 5.6 + tall * 1.2 + y * 0.84, 9.4 + tall * 2.6); wantAim.set(x * (0.36 + tall * 0.2), 2.3 + y * 0.5, -14); } // 3段が全部見える高さ
    if (run.taking) { const side = x - 3.4; wantPos.x += side * 0.45; wantAim.x += side * 0.75; } // 旧道の入口へ、車と一緒に寄る
    if (lavaNow()) wantAim.y += 1.1; // 降ってくる物が見えるように、少し見上げる
    const ahead = road(26); // カーブと坂の先を見る
    wantAim.x += lookX(); wantAim.y += ahead.y * 0.8;
    if (!calm.matches) bank = road(6).curve * 7;
    wantFov = 58 + s * 8 + tall * 8 + (calm.matches ? 0 : kick * 2);
  }
  const k = camReady ? 1 - Math.exp(-dt * (now - screenAt < 0.8 ? 7 : 14)) : 1;
  camReady = true;
  camPos.lerp(wantPos, k); camAim.lerp(wantAim, k); fov += (wantFov - fov) * Math.min(1, dt * 6); lift += (wantLift - lift) * k;
  camera.position.copy(camPos); camera.lookAt(camAim);
  if (quake > 0.02 && !calm.matches) { camera.position.x += Math.sin(now * 61) * 0.09 * quake; camera.position.y += Math.sin(now * 47 + 1) * 0.11 * quake; }
  roll += (bank - roll) * Math.min(1, dt * 5); camera.rotateZ(-roll); // 体ごと内側へ傾く
  camera.fov = fov;
  if (lift > 0.001) camera.setViewOffset(innerWidth, innerHeight, 0, lift * innerHeight, innerWidth, innerHeight);
  else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
}
addEventListener('resize', resize);
resize();

// --- 毎コマ ---
const STEP = 1 / 120;
let last = 0, rest = 0;
// スマホで重いときは、画面の細かさを少しずつ下げて滑らかさを守る（1秒50コマを割り続けたら1段）
const phone = matchMedia('(pointer: coarse)').matches || params.has('phone');
let slow = [];
function easeLoad(ms) {
  if (!phone || paused || screen !== 'play' || ms > 250) return;
  slow.push(ms);
  if (slow.length < 90) return;
  const mid = slow.sort((a, b) => a - b)[45];
  slow = [];
  if (mid < 20 || sharp <= 1) return;
  sharp = Math.max(1, sharp * 0.82);
  renderer.setPixelRatio(sharp); resize();
}
function frame(ms) {
  const dt = Math.min(0.1, (ms - last) / 1000 || 0);
  easeLoad(ms - last);
  last = ms;
  if (!paused) tick(dt);
  playMusic();
  draw();
}
// 曲はジャンプのゲージで育つ。満タンで派手な曲に変わる。色を選ぶ画面では小さく流す
function playMusic() {
  const running = run && (screen === 'play' || screen === 'finish');
  music.update({
    on: !paused && !(ta && ta.wait > 0),
    volume: running ? (run.gauge >= 1 ? 0.95 : 0.67) : screen === 'garage' ? 0.45 : 0.5,
    gauge: running ? run.gauge : 0,
    lap: run ? run.fills : 0,
    air: !!(running && (run.air || (run.carry && !run.riding))), dash: !!(running && run.dashing),
    speed: run ? speed01() : 0,
    muffle: screen === 'crash' || screen === 'result' || !!(ta && ta.hold > 0),
    paint,
  });
  sound.setKey(music.key);
  sound.setBacking(music.name !== 'なし');
}
const speed01 = () => Math.min(1.3, Math.max(0, (run.speed() * (ta ? ta.rate : run.pace) - CFG.v0) / (CFG.vMax - CFG.v0)));
let hitAt = -9;
/** n 本目の動画の世界を用意する。shiftY = 見ている人の顔をずらす量（画面が流れる間） */
function showVideo(n, shiftY = 0) {
  world.show(videoAt(run.clips[n].place));
  world.update(run.dist(), now, me.group.position);
  tube.sync(run, now, shiftY); items.sync(run, now);
}
function draw() {
  if (tubeNow() && screen !== 'garage') tube.draw(renderer, camera, run, now, showVideo);
  else renderer.render(scene, camera);
}
function tick(dt) {
  now += dt;
  kick *= Math.exp(-dt * 5); quake *= Math.exp(-dt * 2.6);
  if (screen === 'garage') {
    freeDist += dt * 6;
    me.group.position.x = 0;
    me.group.rotation.set(0, now * 0.6 + (moonNow() ? 2.5 : 0), 0); // 月は、ライオンの顔から見せる
    me.chassis.rotation.set(0, 0, 0);
    me.roll(dt * 6); poseKid(dt * 6);
    world.show(forced);
    world.update(freeDist + (tubeNow() ? 262 : 0), now); // スマホの中は、顔の前に門が来ない所を見せる
    if (caveNow()) cutView.sync(null, freeDist, now); else cutView.hide();
    if (stream) for (const k in stream) stream[k].hide(); if (me === boat) { boat.dive(0); boat.sail({ time: now, speed: 0.2, idle: true }); }
    plane?.hide(); herd?.hide(); rainbow?.hide(); if (hall) for (const v of Object.values(hall)) v.hide();
    me.group.position.y = 0;
    if (tubeNow()) tube.sync(null, now); else tube?.hide();
    traffic.sync(null, now); items.sync(null, now); rice?.hide(); bao?.hide(); wave?.hide(); lava?.hide(); beasts?.hide(); if (moonNow()) { space.sync(null, now); astro.float({ time: now, idle: true }); }
    effects.update({ shield: false, dash: 0, time: now });
    if (world.stage.boss) lion.sync(null, now);
    sound.engine(0, false);
  } else {
    if (screen === 'play' || screen === 'finish') {
      rest += dt;
      const before = run.x, y0 = run.y, d0 = run.dist();
      while (rest >= STEP && !run.over) { if (ta) ta.step(STEP); else run.advance(STEP); rest -= STEP; }
      if (run.over) rest = 0;
      const vx = dt ? (run.x - before) / dt : 0;
      lean += (THREE.MathUtils.clamp(vx / 30, -1, 1) - lean) * Math.min(1, dt * 18);
      const vy = dt ? (run.y - y0) / dt : 0;
      pitch += (THREE.MathUtils.clamp(vy / 40, -0.3, 0.3) - pitch) * Math.min(1, dt * 14); // 上りは鼻を上げ、下りは下げる
      me.group.position.set(run.x, run.y, 0);
      if (boss && run.won) { // 眠ったライオンの横に、そっと降りて停まる
        const k = THREE.MathUtils.smoothstep(now - screenAt, 0, screen === 'result' ? 0.001 : 1.3);
        me.group.position.set(THREE.MathUtils.lerp(run.x, -3.4, k), run.y * (1 - k * k), 0);
      }
      me.group.rotation.set(pitch, -lean * 0.22, 0);
      const { curve } = road();
      me.chassis.rotation.set(0, 0, lean * 0.13 + curve * 9); // カーブでは外へ傾く
      me.roll((run.dist() - d0) * (run.carry && !run.riding ? 0.15 : 1)); // 吊られている間は、車輪がゆっくり空回りする
      poseKid(run.dist() - d0, vy);
      drawHud();
      handle((ta || run).takeEvents());
      if (ta) {
        const p = (now - hitAt) / TA.crashStop; // ぶつかったら1回転して復帰、無敵の間は点滅
        if (p < 1 && !calm.matches) me.group.rotation.y += Math.PI * 2 * (1 - (1 - p) ** 3);
        me.group.visible = screen === 'finish' || !run.safe || p < 1 || (now * 3) % 1 < 0.6;
        if (screen === 'finish' && now - screenAt > 0.9) finishTimeAttack();
      }
    } else if (screen === 'crash') {
      const p = me === kid ? (now - screenAt) / 0.45 : Math.min(1, (now - screenAt) / 0.45);
      if (!calm.matches && me === car) {
        me.group.rotation.set(0, lean + p * 0.7, 0);
        me.chassis.rotation.set(-Math.sin(p * Math.PI) * 0.35, 0, 0);
      }
      if (me === kid) { me.group.rotation.set(0, 0, 0); me.chassis.rotation.set(0, 0, 0); me.group.position.z = 2.3 * Math.min(1, p) * (2 - Math.min(1, p)); poseKid(0); } // ぶつかった相手から手前へはね返る
      if (p >= (me === kid ? 2.4 : 1)) finish();
    } else if (screen === 'result') poseKid(0);
    if (boss) {
      const wonFor = run.won ? now - screenAt : 0;
      if (run.won) { const v = 32 * Math.exp(-wonFor * 2.2); glide += v * dt; me.roll(v * dt); }
      lion.sync(run, now, screen === 'result' ? 9 : wonFor);
      if (screen === 'finish' && wonFor > 3) finishBoss();
    }
    if (tubeNow()) { showVideo(run.clip.n); tube.hud(run); if (tube.swiping(run)) me.group.position.y += 0.5 * Math.sin(Math.PI * Math.min(1, tube.swiping(run))); }
    else if (flyNow()) { plane.sync(run, now); herd.sink = plane.shift(run); herd.sync(run, now, me.group.position); rainbow.sync(run, now, me.group.position); world.update(run.roadDist, now, me.group.position, { ...herd.sink, ...herd.scenery(run) }); }
    else {
      world.show(run.inside ? (schoolNow() ? schoolyard : riverNow() ? undersea : shortcut) : forced);
      world.update(run.inside ? run.insideDist : run.dist() + glide, now, me.group.position, schoolNow() && run.home ? { mood: run.night ? [1, 2, nightK()] : [0, 1, THREE.MathUtils.smoothstep(now - homeFrom, 0, 6)] } : undefined);
      if (schoolNow()) { const k = run.night ? nightK() : 0; torch.intensity = 170 * k; torch.position.set(run.x + 0.3, run.y + 1.7, 0.4); torch.target.position.set(run.x + lean * 7 + Math.sin(now * 3.1) * 0.35, 0.6 + Math.sin(now * 6.3) * 0.2, -30); }
    }
    if (caveNow()) cutView.sync(run, run.dist(), now); else cutView.hide();
    if (riverNow()) {
      const want = run.inside ? 1 : run.taking ? THREE.MathUtils.smoothstep(run.leaping, 0.15, 0.95) : 0;
      dived += THREE.MathUtils.clamp(want - dived, -dt * 2.2, run.inside ? 1 : dt * 6); if (params.has('freeze')) dived = want;
      boat.dive(dived); boat.sail({ time: now, speed: speed01(), lean, air: Math.abs(run.y) > 0.3, inside: !!run.inside, taking: !!run.taking, wet: run.inside ? 0 : run.wetness });
      if (run.inside) me.group.position.y += 0.35 + 0.12 * Math.sin(now * 2.3);
      stream.fish.sync(run, now); stream.whirl.sync(run, now); stream.props.sync(run, now, (o) => (o.beat ? -1 : o.cut ? 1 : 0)); stream.water.sync(screen === 'result' ? null : run);
    }
    if (waveNow()) wave.sync(run, now);
    if (moonNow()) {
      if (screen === 'crash' || (screen === 'result' && !ta)) me.group.rotation.set(0, 0, 0);
      space.sync(run, now);
      astro.float({ time: now, y: run.y, vy: screen === 'play' || screen === 'finish' ? (run.y - moonY) / (dt || 1) : 0, lean, dash: run.dashing ? 1 : 0, speed: speed01(), crash: screen === 'crash' ? Math.min(1, (now - screenAt) / 0.45) : screen === 'result' && !ta ? 1 : 0, happy: screen === 'finish' });
      moonY = run.y;
    }
    if (riceNow()) { rice.sync(run, now); if (screen === 'result') bao.hide(); else bao.sync(run, now); }
    if (lavaNow()) { lava.sync(run, now); beasts.sync(run, now); }
    if (schoolNow()) { for (const k of ['doors', 'teachers', 'lessons', 'tests', 'crowd', ...MYSTERY.map((m) => m.id), 'helpers']) hall[k].sync(run, now); hall.props.sync(run, now, (o) => (run.inside || o.beat || o.cut || o.gate ? -1 : 0)); }
    traffic.sync(tubeNow() || lavaNow() || schoolNow() ? null : run, now, riverNow() || moonNow()); items.sync(run, now, schoolNow() ? (type) => type !== 'jump' : null);
    effects.update({ shield: run.shield, dash: run.dashing ? Math.min(1, (run.dashUntil - run.t) / 0.5) : 0, time: now });
    if (ta) ghosts.sync(ta);
    sound.engine(Math.min(1, speed01()), me !== kid && me !== astro && !(me === boat && run.inside) && (screen === 'play' || screen === 'finish'));
  }
  moveCamera(dt);
}
show('garage');
renderer.setAnimationLoop(frame);

// 撮影用：?freeze=秒 で、その時点の走っている画面を止めて見せる（避け方は考えず、当たっても進む）
if (params.has('freeze')) {
  start();
  const until = +params.get('freeze');
  run.safe = true; run.safeFrom = Infinity;
  if (params.has('sleep')) run.sleep = +params.get('sleep');
  while (run.t < until) {
    if (params.has('seed2') && run.carry && !run.changing) { const q = run.carry.ride ? run.coins.find((c) => c.sky && !c.done) : run.carry.seeds.find((c) => !c.done); if (q && q.lane !== run.to && q.ta - run.t < 0.6) run.steer(Math.sign(q.lane - run.to)); } // 種を取って虹を走る
    const aim = params.get('lane') === 'wave' ? (run.waves?.find((w) => run.t < w.clear) ?? { way: 1 }).way : +params.get('lane'); // lane=wave は、次の波の空く車線へ
    if (params.has('lane') && !run.changing && run.to !== aim) run.steer(Math.sign(aim - run.to)); // 決めた車線へ寄せる
    if (params.has('auto') && run.cell !== undefined && !run.changing && !run.ram) { // 月：ふさがる前に、空いているマスへ
      const c = run.cell, soon = (q, s = 0.75) => run.obstacles.some((o) => o.cells.includes(q) && o.tOut > run.t && o.tIn < run.t + s), x = c % 3, y = (c - x) / 3;
      if (soon(c)) { const q = [[0, 1], [0, -1], [1, 0], [-1, 0]].filter(([a, b]) => x + a >= 0 && x + a < 3 && y + b >= 0 && y + b < 3), to = q.find(([a, b]) => !soon(c + a + b * 3)) ?? q.find(([a, b]) => !soon(c + a + b * 3, 0.3)); if (to) run.move(...to); }
    }
    if (params.has('cut')) { // 番人を倒して、穴へ入ったことにする
      const g = run.next, o = g && !g.open && run.obstacles.find((q) => q.gate === g);
      if (o && run.t > o.tHit) run.smash(o);
      if (g?.boom && !run.changing && run.to < 3 && run.t > g.tE - (run.to < 2 ? 1.6 : 0.95)) run.steer(1);
    }
    run.step(STEP);
  }
  run.takeEvents();
  renderer.setAnimationLoop(() => { now = until + 2; tick(0); for (let i = 0; i < 40; i++) moveCamera(0.05); draw(); });
}
if (params.has('debug')) window.__game = { climb, get lion() { return lion; }, get run() { return run; }, get ta() { return ta; }, get screen() { return screen; }, music, sound, world, setStage, get sharp() { return sharp; }, start, steer, jump, tick, renderer, camera };
