import test from 'node:test';
import assert from 'node:assert/strict';
import { COOLDOWN, onGrid, stateIndex, survivable } from '../src/planner.js';
import { CHALK, DOOR, SUBJECTS, WHO, SchoolRun } from '../src/school-run.js';
import { CUT } from '../src/shortcut-run.js';
import { COURSES, TimeAttack, formatTime } from '../src/timeattack.js';

const DT = 1 / 120;
// tests/shortcut.test.js と同じ運転手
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
    if (take && next?.boom && !run.inside && t > next.tE - CUT.open[0] - 0.8) { // 穴へ
      if (run.to < 2 ? free(run.to + 1) : t > next.tE - CUT.open[0]) steer(1);
      return;
    }
    if (run.air || run.ram || run.safe) return;
    if (aim && cool < 1e-6) { // 番人の手前の台へ
      const d = Math.sign(pad.lane - run.to);
      if (d && free(run.to) && free(run.to + d) && ok(run.to + d, COOLDOWN, t + 0.2)) { go(d); return; }
    }
    if ([0, 0.05, 0.1].every((w) => ok(run.to, cool - w, t + w))) return; // 逃げ道が無くなる少し前に動く
    if (cool > DT * 2) return; // 目盛りとの1コマのずれは許す
    const d = [-1, 1].find((q) => run.to + q >= 0 && run.to + q < 3 && free(run.to) && free(run.to + q) && ok(run.to + q, COOLDOWN, t + 0.2));
    if (d) go(d);
  };
}

const play = (s, { fair = true, sec = 80, jumpy = false, items = true, take = false } = {}) => {
  const run = new SchoolRun({ seed: s, fair, items }), go = pilot(run, { take }), ev = [], sets = new Set();
  while (run.t < sec && !run.over) { go(); if (jumpy && run.gauge >= 1) run.jump(); run.step(DT); ev.push(...run.takeEvents()); for (const q of run.sets) sets.add(q); }
  return { run, ev, sets };
};

test('学校：ドアが開いてから避ければ当たらない／先読みを切ると当たる。出来事は全部出る', () => {
  const N = 40, kinds = {}, forms = {}, subjects = {}, where = {}; let died = 0, off = 0, slips = 0;
  for (let s = 1; s <= N; s++) {
    for (const opt of [{ jumpy: s % 2 === 1 }, { items: false }, { take: true }]) {
      const { run, ev, sets } = play(s, opt); died += run.over;
      for (const q of sets) { kinds[q.kind] = (kinds[q.kind] || 0) + 1; if (q.subject) subjects[q.subject] = (subjects[q.subject] || 0) + 1; for (const b of q.beats) { forms[b.form] = (forms[b.form] || 0) + 1; if (b.door) assert.ok(Math.abs((b.D - DOOR.first) / DOOR.every - Math.round((b.D - DOOR.first) / DOOR.every)) < 1e-6); } }
      for (const e of ev) { if (e.type === 'crash') where[e.o.type] = (where[e.o.type] || 0) + 1; if (e.type === 'slip') slips++; }
    }
    off += play(s, { fair: false, items: false }).run.over;
  }
  console.log(`事故 ${died}/${N * 3}・先読みなし ${off}/${N}　出来事`, JSON.stringify(kinds), JSON.stringify(forms), JSON.stringify(subjects), JSON.stringify(where), `カツラで滑った ${slips}`);
  assert.equal(died, 0); assert.ok(off > 0);
  for (const k of ['teacher', 'staff', 'chalk', 'lesson', 'test', 'wig']) assert.ok(kinds[k] > 20, k);
  for (const k of SUBJECTS) assert.ok(subjects[k] > 5, k);
  for (const k of ['one', 'wide', 'pair', 'drop', 'chalk']) assert.ok(forms[k] > 20, k);
});

test('学校：じっとしていると先生に当たる。どの波にも空く車線があり、ドアは来る前に開く', () => {
  let still = 0, n = 0;
  for (let s = 1; s <= 30; s++) for (const lane of [0, 1, 2]) {
    const run = new SchoolRun({ seed: s, items: false }), seen = new Set(); run.from = run.to = lane; run.p = 1; n++;
    while (run.t < 35 && !run.over) { // 先生・授業・テスト・チョークだけに当たるようにして、動かない
      for (const o of run.obstacles) if (!o.beat) o.graceUntil = Infinity;
      run.wigs = []; run.step(DT); for (const q of run.sets) seen.add(q);
    }
    still += run.over;
    for (const q of seen) for (const b of q.beats) { assert.ok(b.list.length < 3); assert.ok(b.mark < b.open && b.open < b.land); if (q.kind !== 'chalk' && q.kind !== 'wig') for (const o of b.list) assert.ok(o.tHit - b.open >= 1.55); }
  }
  console.log(`35秒動かなければ当たる ${still}/${n}`); assert.ok(still / n > 0.9);
});

test('学校：カツラを踏むと滑る。滑っている間は操作できず、終わりにもならない', () => {
  let slips = 0, safe = 0;
  for (let s = 1; s <= 40; s++) {
    const run = new SchoolRun({ seed: s, items: false }), go = pilot(run, { take: false });
    while (run.t < 60 && !run.over) {
      const w = run.wigs.find((q) => !q.done && q.ta - run.t < 0.5);
      if (w && !run.changing && run.to !== w.lane && !run.slipping) run.steer(Math.sign(w.lane - run.to)); else if (!w) go();
      run.step(DT);
      for (const e of run.takeEvents()) if (e.type === 'slip') { slips++; const to = run.to; run.steer(1); run.steer(-1); assert.equal(run.to, to); assert.equal(run.jump(), false); assert.equal(run.gauge, 0); const until = run.slipUntil + 0.05; while (run.t < until) run.step(DT); assert.equal(run.over, false); safe++; }
    }
  }
  console.log(`滑った ${slips}・そのまま走れた ${safe}`); assert.ok(slips > 40); assert.equal(slips, safe);
});

test('学校：タイムアタックは毎回同じ並びで、完走できる', () => {
  for (const course of COURSES) {
    const plan = [];
    for (let k = 0; k < 2; k++) {
      const ta = new TimeAttack({ course, school: true }), go = pilot(ta.run, { take: false, steer: (d) => ta.steer(d) }), n = ta.run.sets.map((q) => q.kind);
      plan.push(JSON.stringify([ta.run.obstacles.map((o) => [o.type, o.lane, o.ta]), ta.run.wigs.map((w) => [w.lane, w.ta])]));
      for (let i = 0; i < 120 * 180 && ta.finished === null; i++) { if (ta.wait <= 0) go(); ta.step(DT / Math.max(1, ta.rate)); ta.takeEvents(); }
      assert.ok(ta.finished); assert.equal(ta.crashes, 0); assert.ok(n.length >= 4);
      if (!k) console.log(`コース${course.id}: ${formatTime(ta.finished)}　${n.join(' ')}`);
    }
    assert.equal(plan[0], plan[1]);
  }
});

test('学校：チョークは、投げた先生のドアから出て、体育教師・担任・教頭の順に速い', () => {
  const speed = {}, flight = {};
  for (let s = 1; s <= 20; s++) for (const q of play(s, { sec: 60, items: false }).sets) if (q.kind === 'chalk') {
    assert.deepEqual(q.beats.map((b) => b.who).sort(), [...WHO].sort());
    const run = new SchoolRun({ seed: s, items: false });
    for (const b of q.beats) for (const o of b.list) {
      assert.ok(Math.abs(run.dist(o.ta) + o.u * (b.land - o.ta) - b.D) < 0.01); // 投げた瞬間、ドアの所にある
      speed[b.who] = -o.u; (flight[b.who] ??= []).push(o.tHit - b.land);
    }
  }
  console.log(Object.entries(flight).map(([w, l]) => `${w} ${speed[w]}m/秒 投げてから ${Math.min(...l).toFixed(2)}〜${Math.max(...l).toFixed(2)}秒（${l.length}本）`).join(' / '));
  assert.ok(speed.pe > speed.home && speed.home > speed.vice); assert.equal(speed.pe, CHALK.pe.u);
});

test('学校：テストは踏んだ時だけ100点になり、校庭の近道が開く。給食はゲージを満タンにする', () => {
  const n = { stomp: 0, dash: 0, cuts: 0, lunch: 0, over: 0, saved: [] };
  for (let s = 1; s <= 40; s++) {
    const { ev, run } = play(s, { sec: 60, take: true }); n.over += run.over; n.cuts += ev.filter((e) => e.type === 'enter').length;
    for (const e of ev) if (e.type === 'leave') n.saved.push(e.saved);
    for (const how of ['stomp', 'dash']) {
      const r = new SchoolRun({ seed: s, items: false }), o = r.obstacles.find((q) => q.gate && !q.shadow); if (!o) continue;
      r.obstacles = [o, o.twin]; r.planCoins = r.planItems = () => {}; r.planBeat = () => { r.frontier = 1e9; }; r.from = r.to = o.lane; r.p = 1;
      while (r.t < o.tHit - 0.55) r.step(DT);
      if (how === 'stomp') { r.gauge = 1; r.jump(); } else { r.ram = true; r.ramUntil = r.t + 3; }
      while (r.t < o.gate.tE - 0.5) r.step(DT);
      assert.ok(o.smash, how); assert.equal(!!o.smash.perfect, how === 'stomp'); assert.equal(!!o.gate.boom, how === 'stomp'); n[how]++;
    }
    const r = new SchoolRun({ seed: s, items: false }); r.obstacles = []; r.wigs = []; r.sets = []; r.planCoins = r.planItems = () => {}; r.planBeat = () => { r.frontier = 1e9; };
    r.items.push({ id: 1, type: 'dash', lane: 1, ta: 1, u: 0 }); while (r.t < 1.1) r.step(DT); assert.equal(r.gauge, 1); assert.ok(r.dashing); n.lunch++;
  }
  console.log(`踏むと開いた ${n.stomp}・ダッシュでは開かない ${n.dash}・運転手が通った近道 ${n.cuts}（${Math.min(...n.saved).toFixed(1)}〜${Math.max(...n.saved).toFixed(1)}秒の得）・事故 ${n.over}・給食 ${n.lunch}`);
  assert.ok(n.stomp > 30 && n.dash > 30 && n.cuts > 30); assert.equal(n.over, 0);
});

test('学校：チョークが飛ぶ間は、助ける人が出ない。それ以外では出る', () => {
  let n = 0;
  for (let seed = 1; seed <= 20; seed++) {
    const run = new SchoolRun({ seed }), items = new Map(), sets = new Set(); run.safe = true; run.safeFrom = Infinity;
    while (run.t < 60) { run.step(1 / 60); run.takeEvents(); for (const o of run.items) if (o.type !== 'jump') items.set(o.id, o); for (const q of run.sets) sets.add(q); }
    n += items.size;
    for (const q of sets) if (q.kind === 'chalk') for (const o of items.values()) assert.ok(o.ta <= q.beats[0].open - 0.3 || o.ta >= Math.max(...q.beats.map((b) => b.ta)) + 0.6);
  }
  console.log(`助ける人 ${n} 人（60秒×20回）`); assert.ok(n > 60);
});
