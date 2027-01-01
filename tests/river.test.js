import test from 'node:test';
import assert from 'node:assert/strict';
import { COOLDOWN, onGrid, stateIndex, survivable } from '../src/planner.js';
import { DIVE, FISH, RiverRun, WHIRL } from '../src/river-run.js';
import { COURSES, TimeAttack, formatTime } from '../src/timeattack.js';

const DT = 1 / 120;
// tests/shortcut.test.js と同じ運転手
function pilot(run, { take = true, steer = (d) => run.steer(d) } = {}) {
  let cool = 0, last = run.t;
  return () => {
    cool = Math.max(0, cool - (run.t - last)); last = run.t;
    if (onGrid(run.t) === onGrid(run.t + DT * 1.5) || run.changing || run.locked) return; // 先読みの目盛りの直前で決める
    const { t } = run, next = run.gates?.find((g) => g.tE > t), go = (d) => { steer(d); cool = 0.2 + COOLDOWN; };
    const pad = take && !run.inside && next && !next.open && run.items.find((q) => q.ta === next.pad && q.ta > t);
    // 台に間に合ううちは、番人だけは「踏むから平気」と考える。ほかの車はいつも避ける
    const aim = pad && pad.ta - t < 1.7 && (pad.lane === run.to || pad.ta - t > 0.25 * Math.abs(pad.lane - run.to) + 0.3 * (Math.abs(pad.lane - run.to) - 1) + cool);
    const known = run.obstacles.filter((o) => o.tKnow <= t + 1e-6 && !(aim && o.gate));
    const ok = (l, c, at) => survivable(known, onGrid(at), 0.18)[stateIndex(l, c)];
    const free = (l) => known.every((o) => o.lane !== l || o.tOut <= t + 1e-6 || o.tIn >= t + 0.2 - 1e-6);
    if (take && next?.boom && !run.inside && t > next.tE - 1.7) { // 渦へ
      if (run.to < 2 ? free(run.to + 1) : t > next.tE - 1.3) steer(1);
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


const play = (s, { sec = 75, jumpy = false, take = true, ...opt } = {}) => {
  const run = new RiverRun({ seed: s, ...opt }), go = pilot(run, { take }), ev = [], sets = new Set();
  while (run.t < sec && !run.over) { go(); if (jumpy && run.gauge >= 1) run.jump(); run.step(DT); ev.push(...run.takeEvents()); for (const q of run.sets) sets.add(q); }
  return { run, ev, sets: [...sets] };
};
for (const part of [0, 1, 2]) test(`川${part}：印を見てから避ければ当たらない／先読みを切ると当たる`, () => {
  const N = 14, kinds = {}, where = {}; let died = 0, off = 0, sets = 0, wet = 0, dives = 0, won = 0;
  for (let s = 1 + part * N; s <= (part + 1) * N; s++) {
    for (const opt of [{ jumpy: s % 2 === 1 }, { items: false }, { take: false }]) {
      const r = play(s, opt); died += r.run.over; sets += r.sets.length;
      for (const e of r.ev) { if (e.type === 'wet') wet++; if (e.type === 'enter') dives++; if (e.type === 'survive') won++; if (e.type === 'crash') where[e.o.type] = (where[e.o.type] || 0) + 1; }
      for (const q of r.sets) { kinds[q.kind] = (kinds[q.kind] || 0) + 1; for (const b of q.beats) { assert.ok(b.list.length < 3); assert.ok(b.free.length); } }
    }
    const { mark, land } = FISH; FISH.mark = 0.6; FISH.land = 0.5; off += play(s, { fair: false, items: false, take: false }).run.over; Object.assign(FISH, { mark, land }); // 印を遅らせ、逃げ道も確かめない
  }
  console.log(`事故 ${died}/${N * 3}${JSON.stringify(where)}・先読みなし ${off}/${N}　群れ ${sets}回 ${JSON.stringify(kinds)}・かわしきった ${won}・水しぶき ${wet}・潜水 ${dives}`);
  assert.equal(died, 0); assert.ok(off > N / 4); assert.ok(wet > sets); assert.ok(dives >= N * 2); for (const k of ['salmon', 'flyer', 'namazu']) assert.ok(kinds[k] > 5, k);
});
test('川：動かないと魚に当たる。となりを通れば水をかぶり、やがて乾く', () => {
  let hit = 0; const N = 30;
  for (let s = 1; s <= N; s++) {
    const run = new RiverRun({ seed: s, items: false }); run.from = run.to = s % 3;
    while (run.t < 22 && !run.over) { for (const o of run.obstacles) if (!o.beat) o.graceUntil = Infinity; run.step(DT); } hit += run.over;
  }
  const { run, ev } = play(3, { take: false, sec: 30 });
  assert.ok(ev.some((e) => e.type === 'wet')); run.splash(1, 0); assert.ok(run.wetness > 0.95); run.t += FISH.dry; assert.ok(run.wetness < 1e-9);
  console.log(`動かないと当たる ${hit}/${N}`); assert.ok(hit >= N * 0.9);
});
test('川：潜水艦の近道は早い。同じコースは毎回同じ', () => {
  const plan = (r) => JSON.stringify([r.obstacles.map((o) => [o.type, o.lane, o.ta]), r.gates.map((g) => [g.d, g.list.map((o) => [o.type, o.lane])])]);
  for (const course of COURSES) {
    const a = new TimeAttack({ course, gate: WHIRL }), b = new TimeAttack({ course, gate: WHIRL });
    assert.ok(a.run instanceof RiverRun); assert.equal(plan(a.run), plan(b.run)); assert.ok(a.run.gates.length >= 1);
    const time = (take) => { const ta = new TimeAttack({ course, gate: WHIRL }), go = pilot(ta.run, { take, steer: (d) => ta.steer(d) }); let hits = 0; while (ta.finished === undefined || ta.finished === null) { go(); ta.step(DT); for (const e of ta.takeEvents()) if (e.type === 'crash') hits++; if (ta.time > 120) throw new Error('終わらない'); } return [ta.finished, hits, ta.run.cuts || 0]; };
    const [fast, h1, cuts] = time(true), [slow, h2] = time(false);
    console.log(`コース${course.id}: 潜水あり ${formatTime(fast)}（${cuts}回・衝突${h1}） なし ${formatTime(slow)}（衝突${h2}）　魚の群れ ${a.run.sets.length}`);
    assert.ok(cuts >= 1); assert.ok(fast < slow); assert.equal(h1 + h2, 0);
  }
});
