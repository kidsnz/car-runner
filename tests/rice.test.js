import test from 'node:test';
import assert from 'node:assert/strict';
import { COOLDOWN, onGrid, stateIndex, survivable } from '../src/planner.js';
import { BAO, RICE, RiceRun } from '../src/rice-run.js';
import { COURSES, TimeAttack, formatTime } from '../src/timeattack.js';

const DT = 1 / 120;
// 気づいた物だけを見て避ける運転手。wild なら、助かる中で気まぐれに動き、気まぐれに飛ぶ
export function pilot(run, { seed = 1, wild = true, steer = (d) => run.steer(d) } = {}) {
  let cool = 0, last = run.t, r = seed * 7919;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  return () => {
    cool = Math.max(0, cool - (run.t - last)); last = run.t;
    if (wild && run.gauge >= 1 && rnd() < 0.01) run.jump();
    if (onGrid(run.t) === onGrid(run.t + DT * 1.5) || run.changing || run.locked || run.air || run.ram || run.safe) return;
    const { t } = run, known = run.obstacles.filter((o) => o.tKnow <= t + 1e-6);
    const ok = (l, c, at) => survivable(known, onGrid(at), 0.18)[stateIndex(l, c)];
    const free = (l) => known.every((o) => o.lane !== l || o.tOut <= t + 1e-6 || o.tIn >= t + 0.2 - 1e-6);
    const stay = ok(run.to, cool - 0.05, t + 0.05) && ok(run.to, cool, t);
    if (cool > DT * 2 || (stay && !(wild && rnd() < 0.06))) return;
    const d = (rnd() < 0.5 ? [-1, 1] : [1, -1]).find((q) => run.to + q >= 0 && run.to + q < 3 && free(run.to) && free(run.to + q) && ok(run.to + q, COOLDOWN, t + 0.2));
    if (d) { steer(d); cool = 0.2 + COOLDOWN; }
  };
}
function many(options, N = 40, SEC = 80, drive = {}) {
  const got = {}, by = {}; let died = 0;
  for (let s = 1; s <= N; s++) {
    const run = new RiceRun({ seed: s, ...options }), go = pilot(run, { seed: s, ...drive });
    while (run.t < SEC && !run.over) {
      go(); run.step(DT);
      for (const e of run.takeEvents()) {
        const k = e.type === 'toss' ? (e.full ? '全部封鎖' : '2車線封鎖') : e.item || e.type; got[k] = (got[k] || 0) + 1;
        if (e.type === 'crash') by[e.o.type] = (by[e.o.type] || 0) + 1;
      }
    }
    died += run.over;
  }
  return { died, got, by, N };
}

test('チャーハン：見てから避ければ、封鎖されても必ず越えられる', () => {
  const on = many({}), bare = many({ items: false }, 40, 80, { wild: false }), off = many({ items: false, fair: false }, 40, 80, { wild: false });
  console.log(`事故：気まぐれ ${on.died}/${on.N}・アイテム無し ${bare.died}/${bare.N}・先読みなし ${off.died}/${off.N}`, JSON.stringify([on.by, bare.by, off.by]));
  console.log('起きたこと', JSON.stringify(on.got));
  // 気づくのが遅すぎると、チャーハンに当たる（この検査が山を見ている証拠）
  const { toss, land } = RICE; Object.assign(RICE, { toss: 0.75, land: 0.6 });
  const late = many({ items: false, fair: false }, 40, 80, { wild: false }); Object.assign(RICE, { toss, land });
  console.log(`直前にあおると、チャーハンの事故 ${late.by.rice || 0}/${late.N}`);
  assert.equal(on.died, 0); assert.equal(bare.died, 0); assert.ok(off.died > 0); assert.ok(late.by.rice > 0);
  assert.ok(on.got['全部封鎖'] > 60 && on.got['2車線封鎖'] > 20 && on.got.burst > 0);
});

test('チャーハン：台のある車線だけが越えられ、ほかの2車線は必ず当たる', () => {
  for (const lane of [0, 1, 2]) {
    let hit = 0, over = 0, n = 0;
    for (let s = 1; s <= 30; s++) {
      const run = new RiceRun({ seed: s, items: false }), w = run.walls[0];
      if (!w) continue;
      n++;
      run.obstacles = w.list.slice(); run.t = w.pad - 0.3; run.from = run.to = lane; run.p = 1;
      while (run.t < w.end + 0.5 && !run.over) run.step(DT);
      if (lane === w.way) { over += !run.over; hit += run.over; } else { hit += !run.over; over += run.over; }
    }
    assert.equal(hit, 0, `車線${lane}`); assert.ok(over > 10);
  }
});

test('チャーハン：タイムアタックの3コースにも出て、当たらずに走りきれる', () => {
  for (const course of COURSES) {
    const ta = new TimeAttack({ course, rice: true }), n = ta.run.walls.length, go = pilot(ta.run, { wild: false, steer: (d) => ta.steer(d) });
    for (let i = 0; ta.finished === null && i < 120 * 200; i++) { if (ta.wait <= 0) go(); ta.step(DT); ta.takeEvents(); }
    console.log(`コース${course.id}: ${formatTime(ta.finished)}（衝突${ta.crashes}・封鎖${n}回）`);
    assert.equal(ta.crashes, 0); assert.ok(n >= 2);
  }
});

test('小籠包爆弾：じっとしていれば当たり、照準が止まってから移ればかわせる。封鎖とは重ならない', () => {
  let n = 0, near = Infinity;
  for (let s = 1; s <= 30; s++) for (const how of ['じっと', 'よける', 'バリア', 'ダッシュ', 'ジャンプ', '早すぎ']) {
    const run = new RiceRun({ seed: s, items: false }), b = run.baos[0];
    while (run.t < b.lockAt - 0.35) { run.safe = true; run.safeFrom = Infinity; run.step(DT); }
    run.obstacles = []; run.frontier = Infinity; run.air = null; run.shield = how === 'バリア'; run.takeEvents();
    if (how === 'ダッシュ') run.dashUntil = run.t + 3;
    const go = () => run.steer(run.to === 2 ? -1 : 1);
    if (how === '早すぎ') go(); // 照準が止まる前に動いても、ついてくる
    while (b.lane === null) run.step(DT);
    if (how === 'よける') { for (let i = 0; i < 30; i++) run.step(DT); go(); } // 止まってから 0.25 秒で反応
    if (how === 'ジャンプ') { run.gauge = 1; run.jump(); }
    while (run.t < b.at + 0.1) run.step(DT);
    assert.equal(run.soup > 0, how === 'じっと' || how === '早すぎ', `${how} seed ${s}`);
    if (how === 'じっと') { n++; while (run.t < b.at + BAO.blind + 0.1) run.step(DT); assert.equal(run.soup, 0); }
  }
  for (let s = 1; s <= 40; s++) { // 見えない間に、次の鍋があおられない
    const run = new RiceRun({ seed: s }), walls = new Set(), baos = new Set();
    while (run.t < 120) { run.safe = true; run.safeFrom = Infinity; run.step(DT); run.walls.forEach((w) => walls.add(w)); run.baos.forEach((b) => baos.add(b)); }
    for (const b of baos) for (const w of walls) if (w.toss > b.at) near = Math.min(near, w.toss - b.at - BAO.blind); else assert.ok(b.t0 > w.end, '封鎖を越える前に飛んできた');
  }
  console.log(`小籠包：${n}回とも当たり、よければ外れる。画面が晴れてから次の鍋まで最短 ${near.toFixed(2)} 秒`);
  assert.ok(near > 0);
});
