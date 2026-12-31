import test from 'node:test';
import assert from 'node:assert/strict';
import { COOLDOWN, onGrid, stateIndex, survivable } from '../src/planner.js';
import { CFG } from '../src/config.js';
import { FLY as CUT } from '../src/plane-run.js';
import { CARRY, SKY as GATE, SkyRun as ShortcutRun } from '../src/carry-run.js';
import { COURSES, TimeAttack, formatTime } from '../src/timeattack.js';

const DT = 1 / 120, gate = GATE;
// tests/shortcut.test.js と同じ運転手。take=false なら乗らずに普通の道を行く
function pilot(run, { take = true, steer = (d) => run.steer(d) } = {}) {
  let cool = 0, last = run.t;
  return () => {
    cool = Math.max(0, cool - (run.t - last)); last = run.t;
    if (onGrid(run.t) === onGrid(run.t + DT * 1.5) || run.changing || run.locked) return; // 先読みの目盛りの直前で決める
    const { t, next } = run, go = (d) => { steer(d); cool = 0.2 + COOLDOWN; };
    const pad = take && !run.inside && next && !next.open && run.items.find((q) => q.ta === next.pad && q.ta > t);
    // 台に間に合ううちは、番人だけは「踏むから平気」と考える。ほかの車はいつも避ける
    const aim = pad && pad.ta - t < 1.7 && (pad.lane === run.to || pad.ta - t > 0.25 * Math.abs(pad.lane - run.to) + 0.3 * (Math.abs(pad.lane - run.to) - 1) + cool);
    const known = run.obstacles.filter((o) => o.tKnow <= t + 1e-6 && !(aim && o.gate));
    const ok = (l, c, at) => survivable(known, onGrid(at), 0.18)[stateIndex(l, c)];
    const free = (l) => known.every((o) => o.lane !== l || o.tOut <= t + 1e-6 || o.tIn >= t + 0.2 - 1e-6);
    if (take && next?.boom && !run.inside && t > next.tE - CUT.open[0] - 0.8) { // 背中へ
      if (run.to < 2 ? free(run.to + 1) : t > next.tE - CUT.open[0]) steer(1);
      return;
    }
    if (run.air || run.ram || run.safe) return;
    if (aim && cool < 1e-6) { // 番人の手前の台へ
      const d = Math.sign(pad.lane - run.to);
      if (d && free(run.to) && free(run.to + d) && ok(run.to + d, COOLDOWN, t + 0.2)) { go(d); return; }
    }
    if (ok(run.to, cool - 0.05, t + 0.05) && ok(run.to, cool, t)) return;
    if (cool > DT * 2) return; // 目盛りとの1コマのずれは許す
    const d = [-1, 1].find((q) => run.to + q >= 0 && run.to + q < 3 && free(run.to) && free(run.to + q) && ok(run.to + q, COOLDOWN, t + 0.2));
    if (d) go(d);
  };
}


// 途切れた所に隠れていて、気づくはずの時刻より遅く見える車の数
function late(run) {
  let n = 0;
  for (const o of run.obstacles) for (const L of run.lifts) {
    if (o.ta < L.t1 || o.counted || o.cut) continue;
    if (run.dist(o.tKnow) + run.gapTo(o, o.tKnow) < L.d1 + 4) { n++; o.counted = true; }
  }
  return n;
}

test('ユニコーン：運ばれる前もあとも、見てから避ければ当たらない。途切れた所から急に車が出ない', () => {
  const N = 40, SEC = 80, seen = {}; let died = 0, lifts = 0, high = 0, sudden = 0, busy = 0; const where = {};
  for (let s = 1; s <= N; s++) for (const take of [true, false]) {
    const run = new ShortcutRun({ seed: s, gate }), go = pilot(run, { take });
    while (run.t < SEC && !run.over) {
      go(); if (run.gauge >= 1 && !run.inside && !run.taking && s % 2) run.jump(); // 半分の回は、溜まりしだい飛ぶ
      run.step(DT); sudden += late(run);
      if (run.carry) { high = Math.max(high, run.y); if (run.obstacles.some((o) => !o.smash && o.tHit < run.t && o.tClear > run.t)) busy++; }
      const { d0, d1 } = run.lifts.find((L) => run.dist() > L.d0 && run.dist() < L.d1) || {};
      if (d0 && !run.inside) assert.ok(run.carry && run.y > 0.2, `道の無い所で落ちている ${run.y}`);
      for (const e of run.takeEvents()) { seen[e.type] = (seen[e.type] || 0) + 1; if (e.type === 'crash') { const k = `${e.o.type}${run.inside ? '・背中' : ''}`; where[k] = (where[k] || 0) + 1; } }
    }
    died += run.over; lifts += run.lifts.filter((L) => L.down).length;
  }
  console.log(`事故 ${died}/${N * 2}　運ばれた ${lifts}回　最高 ${high.toFixed(1)}m　運ばれる間の車 ${busy}　急に出た車 ${sudden}`, JSON.stringify(where), JSON.stringify(seen));
  assert.equal(died, 0); assert.equal(sudden, 0); assert.equal(busy, 0); assert.ok(lifts > N * 2);
  assert.equal(seen.herd >= seen.hoist && seen.hoist >= seen.drop, true);
  // 降りた直後の空きを無くすと、急に出る車が本当に数えられる
  const { after } = CARRY; let bad = 0; CARRY.after = 0;
  for (let s = 1; s <= N; s++) { const run = new ShortcutRun({ seed: s, gate }); while (run.t < 60) { run.over = false; run.safe = true; run.safeFrom = Infinity; run.step(DT); bad += late(run); } }
  CARRY.after = after;
  console.log(`空きを無くすと、急に出る車 ${bad}`);
  assert.ok(bad > 0);
});

test('ユニコーン：空のコインは、車線を追えば全部取れる。色あいは順に移り、途切れない', () => {
  for (let s = 1; s <= 20; s++) {
    const run = new ShortcutRun({ seed: s, gate }); let got = 0, all = 0, y = 0, jumpY = 0, mood = run.mood, turns = 0;
    run.safe = true; run.safeFrom = Infinity;
    while (run.t < 60) {
      const c = run.carry && run.coins.find((q) => q.sky && !q.done);
      if (run.carry) run.carry.seeds = []; // 種を取らずに、運ばれるだけの場合
      if (c && !run.changing && run.to !== c.lane && c.ta - run.t < 0.65) run.steer(Math.sign(c.lane - run.to));
      const was = run.carry;
      run.step(DT);
      if (was && run.carry) jumpY = Math.max(jumpY, Math.abs(run.y - y)); y = run.y;
      for (const q of run.coins) if (q.sky && !q.n) { q.n = 1; all++; }
      for (const e of run.takeEvents()) if (e.type === 'coin' && run.carry) got++;
      const m = run.mood, v = (q) => q[0] + (q[1] !== q[0] ? q[2] : 0); let step = Math.abs(v(m) - v(mood)); step = Math.min(step, Math.abs(step - CARRY.moods)); assert.ok(step < 0.05, '色が飛ばない'); if (m[0] !== mood[0]) turns++; mood = m;
    }
    const flown = run.lifts.filter((L) => L.down).length;
    assert.ok(flown >= 1 && turns >= flown); assert.ok(jumpY < 0.12, `高さが飛ばない ${jumpY}`);
    assert.ok(got >= flown * 8, `${got}/${all}`);
    if (s === 1) console.log(`空のコイン ${got}枚（${flown}回ぶん・用意 ${all}）`);
  }
});

test('ユニコーン：タイムアタックでも毎回同じ所で運ばれ、完走できる', () => {
  for (const course of COURSES) {
    const at = [];
    for (let k = 0; k < 2; k++) {
      const ta = new TimeAttack({ course, gate }), go = pilot(ta.run, { take: k === 0, steer: (d) => ta.steer(d) }); let hoist = 0;
      for (let i = 0; i < 120 * 180 && ta.finished === null; i++) { if (ta.wait <= 0) go(); ta.step(DT / Math.max(1, ta.rate)); /* 加速中も、運転手が判断の目盛りを飛ばさないように細かく進める */ hoist += ta.takeEvents().filter((e) => e.type === 'hoist').length; }
      assert.ok(ta.finished); assert.equal(hoist, 1); assert.equal(ta.crashes, 0); at.push(ta.run.lifts[0].t0, ta.crashes); console.log(`コース${course.id}・${k ? '道だけ' : '飛行機に乗る'}: ${formatTime(ta.finished)} 衝突 ${ta.crashes}　飛行機 ${ta.run.gates.length}`);
    }
    assert.equal(at[0], at[2]);
  }
});

test('虹の種：取ると虹が生えて、途切れずに次の雲まで走れる。取らなければ今までどおり運ばれる', () => {
  let rides = 0, coins = 0, all = 0, top = 0, short = 99;
  for (let s = 1; s <= 30; s++) for (const want of [0, 1, -1]) { // 1つ目を取る・2つ目を取る・取らない
    const run = new ShortcutRun({ seed: s, gate, items: false }); run.safe = true; run.safeFrom = Infinity;
    let y = 0, took = null, rode = 0;
    while (run.t < 60) {
      const L = run.carry;
      if (L && !run.changing) {
        const seed = L.seeds[want], c = L.ride && run.coins.find((q) => q.sky && !q.done);
        const aim = L.ride ? c && c.ta - run.t < 0.5 ? c.lane : run.to : seed ? seed.lane : [0, 1, 2].find((l) => !L.seeds.some((q) => q.lane === l));
        const other = want === 1 && !L.ride && run.t < L.seeds[0]?.ta ? [0, 1, 2].find((l) => l !== L.seeds[0].lane && Math.abs(l - (seed?.lane ?? 1)) < 2) : aim;
        if (run.to !== other) run.steer(Math.sign(other - run.to));
      }
      const was = run.carry;
      run.step(DT);
      if (was && run.carry) assert.ok(Math.abs(run.y - y) < 0.14, `高さが飛ばない ${run.y - y}`);
      if (was && !run.carry) assert.ok(y < 0.15, `次の雲へなめらかに降りる ${y}`);
      y = run.y; if (run.riding === 1) { rode += DT; top = Math.max(top, y); }
      for (const e of run.takeEvents()) {
        if (e.type === 'ride') { rides++; took = run.carry; all += run.coins.filter((q) => q.sky && q.ta > run.t && q.ta < took.t1).length; }
        if (e.type === 'coin' && run.riding === 1) coins++;
        if (e.type === 'drop') { if (rode) short = Math.min(short, rode); rode = 0; }
      }
    }
    const done = run.lifts.filter((L) => L.down);
    assert.equal(done.filter((L) => L.ride).length, want < 0 ? 0 : done.filter((L) => L.seeds.length > want).length);
  }
  console.log(`虹を走った ${rides}回　いちばん高い所 ${top.toFixed(1)}m　いちばん短い虹 ${short.toFixed(1)}秒　虹のコイン ${coins}/${all}`);
  assert.ok(rides > 60 && coins > all * 0.9 && short > 1.5);
});
