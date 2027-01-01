import test from 'node:test';
import assert from 'node:assert/strict';
import { COOLDOWN, onGrid, stateIndex, survivable } from '../src/planner.js';
import { LAVA, VolcanoRun } from '../src/volcano-run.js';
import { COURSES, TimeAttack, formatTime } from '../src/timeattack.js';

const DT = 1 / 120;
// tests/shortcut.test.js と同じ運転手（近道なし）
function pilot(run, { take = true, steer = (d) => run.steer(d) } = {}) {
  let cool = 0, last = run.t;
  return () => {
    cool = Math.max(0, cool - (run.t - last)); last = run.t;
    if (onGrid(run.t) === onGrid(run.t + DT * 1.5) || run.changing || run.locked) return; // 先読みの目盛りの直前で決める
    const { t } = run, next = null, go = (d) => { steer(d); cool = 0.2 + COOLDOWN; };
    const pad = take && !run.inside && next && !next.open && run.items.find((q) => q.ta === next.pad && q.ta > t);
    // 台に間に合ううちは、番人だけは「踏むから平気」と考える。ほかの車はいつも避ける
    const aim = pad && pad.ta - t < 1.7 && (pad.lane === run.to || pad.ta - t > 0.25 * Math.abs(pad.lane - run.to) + 0.3 * (Math.abs(pad.lane - run.to) - 1) + cool);
    const known = run.obstacles.filter((o) => o.tKnow <= t + 1e-6 && !(aim && o.gate));
    const ok = (l, c, at) => survivable(known, onGrid(at), 0.18)[stateIndex(l, c)];
    const free = (l) => known.every((o) => o.lane !== l || o.tOut <= t + 1e-6 || o.tIn >= t + 0.2 - 1e-6);
    if (take && next?.boom && !run.inside && t > next.tE - 0 - 0.8) { // 背中へ
      if (run.to < 2 ? free(run.to + 1) : t > next.tE - 0) steer(1);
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


const play = (s, { fair = true, sec = 80, jumpy = false, items = true, mark } = {}) => {
  const old = LAVA.mark; if (mark) LAVA.mark = mark;
  const run = new VolcanoRun({ seed: s, fair, items }), go = pilot(run, { take: false }), ev = [];
  while (run.t < sec && !run.over) { go(); if (jumpy && run.gauge >= 1) run.jump(); run.step(DT); ev.push(...run.takeEvents()); }
  LAVA.mark = old;
  return { run, ev };
};

test('火山：印を見てから避ければ当たらない／先読みを切ると当たる', () => {
  const N = 40, seen = {}, kinds = {}, where = {}; let died = 0, off = 0, sets = 0, big = 0;
  for (let s = 1; s <= N; s++) {
    for (const opt of [{ jumpy: s % 2 === 1 }, { items: false }]) {
      const { run, ev } = play(s, opt); died += run.over;
      for (const e of ev) { seen[e.type] = (seen[e.type] || 0) + 1; if (e.type === 'lava') kinds[e.kind] = (kinds[e.kind] || 0) + 1; if (e.type === 'erupt') { sets++; big += e.big; } if (e.type === 'crash') where[e.o.type] = (where[e.o.type] || 0) + 1; }
    }
    off += play(s, { fair: false, items: false }).run.over;
  }
  console.log(`事故 ${died}/${N * 2}・先読みなし ${off}/${N}　噴火 ${sets}回（大噴火 ${big}）　落ちた波`, JSON.stringify(kinds), JSON.stringify(where), JSON.stringify(seen));
  assert.equal(died, 0); assert.ok(off > 0); assert.ok(sets > N * 6 && big > N);
  for (const k of ['bomb', 'magma', 'flow']) assert.ok(kinds[k] > 40, k);
});

test('火山：じっとしていると噴火に当たる。どの波にも空く車線があり、印は落ちる前に出る', () => {
  let still = 0, sets = 0;
  for (let s = 1; s <= 30; s++) for (const lane of [0, 1, 2]) {
    const run = new VolcanoRun({ seed: s, items: false }); run.obstacles = run.obstacles.filter((o) => o.beat); run.planCoins = run.planItems = () => {};
    const set = run.sets[0]; if (!set) continue; sets++;
    run.planBeat = () => { run.frontier = 1e9; }; run.from = run.to = lane; run.p = 1;
    while (run.t < set.beats.at(-1).end + 0.2 && !run.over) run.step(DT);
    still += run.over;
    for (const b of set.beats) { assert.ok(b.list.length < 3); for (const o of b.list) assert.ok(o.fall.land - o.fall.mark > 1 && o.tHit - o.fall.land > 0.8); }
  }
  console.log(`最初の噴火で、動かなければ当たる ${still}/${sets}`);
  assert.ok(still / sets > 0.6);
});

test('火山：タイムアタックは毎回同じ並びで、完走できる', () => {
  for (const course of COURSES) {
    const plan = [];
    for (let k = 0; k < 2; k++) {
      const ta = new TimeAttack({ course, lava: true }), go = pilot(ta.run, { take: false, steer: (d) => ta.steer(d) }), n = ta.run.sets.length;
      plan.push(JSON.stringify(ta.run.obstacles.map((o) => [o.type, o.lane, o.ta])));
      for (let i = 0; i < 120 * 180 && ta.finished === null; i++) { if (ta.wait <= 0) go(); ta.step(DT / Math.max(1, ta.rate)); ta.takeEvents(); }
      assert.ok(ta.finished); assert.equal(ta.crashes, 0); assert.ok(n >= 2);
      if (!k) console.log(`コース${course.id}: ${formatTime(ta.finished)}　噴火 ${n}回`);
    }
    assert.equal(plan[0], plan[1]);
  }
});
