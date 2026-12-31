import test from 'node:test';
import assert from 'node:assert/strict';
import { COOLDOWN, onGrid, stateIndex, survivable } from '../src/planner.js';
import { WAVE, WaveRun } from '../src/wave-run.js';
import { COURSES, TimeAttack, formatTime } from '../src/timeattack.js';

const DT = 1 / 120;
// 気づいた物だけを見て避ける運転手（tests/rice.test.js と同じ考え方）
function pilot(run, { seed = 1, wild = true, steer = (d) => run.steer(d) } = {}) {
  let cool = 0, last = run.t, r = seed * 7919;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  return () => {
    cool = Math.max(0, cool - (run.t - last)); last = run.t;
    if (wild && run.gauge >= 1 && rnd() < 0.01) run.jump();
    if (onGrid(run.t) === onGrid(run.t + DT * 1.5) || run.changing || run.locked || run.air || run.ram || run.safe) return;
    const { t } = run, known = run.obstacles.filter((o) => o.tKnow <= t + 1e-6);
    const ok = (l, c, at) => survivable(known, onGrid(at), 0.18)[stateIndex(l, c)];
    const free = (l) => known.every((o) => o.lane !== l || o.tOut <= t + 1e-6 || o.tIn >= t + 0.2 - 1e-6);
    if (cool > DT * 2 || (ok(run.to, cool - 0.05, t + 0.05) && ok(run.to, cool, t) && !(wild && rnd() < 0.06))) return;
    const d = (rnd() < 0.5 ? [-1, 1] : [1, -1]).find((q) => run.to + q >= 0 && run.to + q < 3 && free(run.to) && free(run.to + q) && ok(run.to + q, COOLDOWN, t + 0.2));
    if (d) { steer(d); cool = 0.2 + COOLDOWN; }
  };
}
function many(options, drive = {}, N = 40, SEC = 80) {
  const got = {}, by = {}; let died = 0;
  for (let s = 1; s <= N; s++) {
    const run = new WaveRun({ seed: s, ...options }), go = pilot(run, { seed: s, ...drive });
    while (run.t < SEC && !run.over) {
      go(); run.step(DT);
      for (const e of run.takeEvents()) { got[e.item || e.type] = (got[e.item || e.type] || 0) + 1; if (e.type === 'crash') by[e.o.type] = (by[e.o.type] || 0) + 1; }
    }
    died += run.over;
  }
  return { died, got, by, N };
}

test('大波：波が止まってから動けば、2〜3枚とも必ずくぐれる', () => {
  const on = many({}), bare = many({ items: false }, { wild: false }), off = many({ items: false, fair: false }, { wild: false });
  console.log(`事故：気まぐれ ${on.died}/${on.N}・アイテム無し ${bare.died}/${bare.N}・先読みなし ${off.died}/${off.N}`, JSON.stringify([on.by, bare.by, off.by]));
  console.log('起きたこと', JSON.stringify(on.got));
  const { lock } = WAVE; WAVE.lock = 0.5; // 止まるのが遅すぎると、波に当たる（この検査が波を見ている証拠）
  const late = many({ items: false, fair: false }, { wild: false }); WAVE.lock = lock;
  console.log(`直前に止まると、波の事故 ${late.by.wave || 0}/${late.N}`);
  assert.equal(on.died, 0); assert.equal(bare.died, 0); assert.ok(late.by.wave > 0);
  assert.ok(on.got.wave > 100 && on.got.through > 50 && on.got.burst > 0);
});

test('大波：通れるのは空いた車線だけ。ジャンプなら越えられる', () => {
  let n = 0;
  for (let s = 1; s <= 30; s++) for (const lane of [0, 1, 2]) for (const how of ['走る', '飛ぶ']) {
    const run = new WaveRun({ seed: s, items: false }), w = run.waves[0];
    run.t = w.hit - 0.6; run.obstacles = w.list.slice(); run.from = run.to = lane; run.p = 1;
    if (how === '飛ぶ') { while (run.t < w.hit - 0.4) run.step(DT); run.gauge = 1; run.jump(); }
    while (run.t < w.end + 0.3 && !run.over) run.step(DT);
    assert.equal(run.over, how === '走る' && lane !== w.way, `seed ${s} 車線${lane} ${how}`); n++;
  }
  console.log(`${n}通りとも、決まりどおり`);
});

test('大波：2〜3枚の組で来て、隣り合う波は必ず違う車線が空く', () => {
  const size = {}, turn = {};
  for (let s = 1; s <= 200; s++) {
    const run = new WaveRun({ seed: s, goal: 3000 });
    for (const set of new Set(run.waves.map((w) => w.set))) {
      const ways = set.waves.map((w) => w.way); size[ways.length] = (size[ways.length] || 0) + 1; turn[ways.join('')] = (turn[ways.join('')] || 0) + 1;
      for (let i = 1; i < ways.length; i++) assert.notEqual(ways[i], ways[i - 1]);
    }
  }
  console.log('何枚の組が何回', JSON.stringify(size), '空く車線の並び（0=左 1=中 2=右）', JSON.stringify(turn));
  assert.ok(size[2] > 50 && size[3] > 50); assert.equal(size[1], undefined);
  assert.equal(Object.keys(turn).length, 6 + 12);
});

test('大波：タイムアタックの3コースにも出て、当たらずに走りきれる', () => {
  for (const course of COURSES) {
    const ta = new TimeAttack({ course, wave: true }), n = ta.run.waves.length, go = pilot(ta.run, { wild: false, steer: (d) => ta.steer(d) });
    for (let i = 0; ta.finished === null && i < 120 * 200; i++) { if (ta.wait <= 0) go(); ta.step(DT); ta.takeEvents(); }
    console.log(`コース${course.id}: ${formatTime(ta.finished)}（衝突${ta.crashes}・波${n}回）`);
    assert.equal(ta.crashes, 0); assert.ok(n >= 2, '波が2枚以上');
  }
});
