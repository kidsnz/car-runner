import test from 'node:test';
import assert from 'node:assert/strict';
import { MOON, MoonRun, THINGS } from '../src/moon-run.js';
import { COOLDOWN, NEXT, alive, onGrid, survivable } from '../src/moon/planner.js';
import { COURSES, TimeAttack, formatTime } from '../src/timeattack.js';

const DT = 1 / 120;
/** 見えて気づいた物だけを見て、危なくなったら、となりのマスへ逃げる運転手 */
function pilot(run, act = (dx, dy) => run.move(dx, dy)) {
  let cool = 0, last = run.t;
  return () => {
    cool = Math.max(0, cool - (run.t - last)); last = run.t;
    if (onGrid(run.t) === onGrid(run.t + DT * 1.5) || run.changing || run.locked || run.ram || run.safe) return;
    const { t } = run, c = run.cell, known = run.obstacles.filter((o) => o.tKnow <= t + 1e-6);
    const S0 = survivable(known, onGrid(t), 0.2), S1 = survivable(known, onGrid(t + 0.05), 0.2), S2 = survivable(known, onGrid(t + 0.2), 0.2);
    const free = (q) => known.every((o) => !o.cells.includes(q) || o.tOut <= t + 1e-6 || o.tIn >= t + 0.2 - 1e-6);
    if (alive(S1, c, cool - 0.05) && alive(S0, c, cool)) return;
    if (cool > DT * 2) return;
    const to = NEXT[c].find((q) => free(c) && free(q) && alive(S2, q, COOLDOWN));
    if (to !== undefined) { act(to % 3 - c % 3, Math.floor(to / 3) - Math.floor(c / 3)); cool = 0.2 + COOLDOWN; }
  };
}
const play = (seed, { sec = 70, comet = false, ...opt } = {}) => {
  const run = new MoonRun({ seed, ...opt }), go = pilot(run), ev = [], seen = new Map(), rows = [0, 0, 0];
  while (run.t < sec && !run.over) { go(); if (comet && run.gauge >= 1) run.jump(); run.step(DT); ev.push(...run.takeEvents()); rows[run.row1]++; for (const o of run.obstacles) seen.set(o.id, o); }
  return { run, ev, rows, seen: [...seen.values()] };
};
for (const part of [0, 1, 2, 3]) test(`月${part}：9マスのどこかが必ず空き、見てから避ければ当たらない／先読みを切ると当たる`, () => {
  const N = 10, kinds = {}, rows = [0, 0, 0], where = {}; let died = 0, off = 0, holes = 0, gates = 0, lands = 0;
  for (let s = 1 + part * N; s <= (part + 1) * N; s++) {
    for (const opt of [{ comet: s % 2 === 1 }, { items: false }]) {
      const r = play(s, opt); died += r.run.over; r.rows.forEach((v, i) => { rows[i] += v; });
      for (const o of r.seen) { kinds[o.type] = (kinds[o.type] || 0) + 1; assert.ok(o.cells.length < 9); }
      for (const e of r.ev) { if (e.type === 'hole') holes++; if (e.type === 'gates') gates++; if (e.type === 'land') lands++; if (e.type === 'crash') where[e.o.type] = (where[e.o.type] || 0) + 1; }
    }
    const { step, before } = MOON.gate; MOON.gate.step = 0.5; MOON.gate.before = 0.4; off += play(s, { fair: false, items: false }).run.over; Object.assign(MOON.gate, { step, before }); // 壁の間を詰め、逃げ道も確かめない
  }
  const sum = rows[0] + rows[1] + rows[2];
  console.log(`事故 ${died}/${N * 2}${JSON.stringify(where)}・先読みなし ${off}/${N}　段ごとの時間 ${rows.map((v) => Math.round(v / sum * 100) + '%').join(' ')}・着地 ${lands}・壁 ${gates}組・穴 ${holes} ${JSON.stringify(kinds)}`);
  assert.equal(died, 0); assert.ok(off > N / 4); assert.ok(holes > gates); for (const k in THINGS) assert.ok(kinds[k] > 3, k); for (const v of rows) assert.ok(v / sum > 0.08);
});
test('月：動かないと、どのマスに居ても当たる。上からは、ふわっと落ちてくる', () => {
  let hit = 0; const N = 27, when = [];
  for (let s = 0; s < N; s++) {
    const run = new MoonRun({ seed: s + 1, items: false }); run.from = run.to = s % 3; run.row0 = run.row1 = Math.floor(s / 3) % 3;
    while (run.t < 30 && !run.over) { run.hangT = 0; run.step(DT); } hit += run.over; when.push(run.t);
  }
  console.log(`動かないと当たる ${hit}/${N}（30秒以内。まんなかは ${when.sort((a, b) => a - b)[13].toFixed(1)} 秒）`); assert.equal(hit, N);
  const run = new MoonRun({ seed: 1, items: false }); run.obstacles = []; run.frontier = run.coinFrontier = Infinity; run.climb(1); run.climb(1); const ys = [];
  for (let i = 0; i < 500; i++) { run.step(DT); ys.push(run.y); } assert.ok(Math.max(...ys) > 5); assert.equal(run.y, 0);
  run.climb(1); run.step(DT * 6); run.climb(-1); run.step(DT * 30); assert.equal(run.y, 0); // 逆を押すと引き返す
});
test('月：タイムアタックは毎回同じ並びで、最後まで行ける', () => {
  for (const course of COURSES) {
    const plan = (r) => JSON.stringify(r.obstacles.map((o) => [o.type, o.cells, o.ta])), ta = new TimeAttack({ course, moon: true }), b = new TimeAttack({ course, moon: true });
    assert.ok(ta.run instanceof MoonRun); assert.equal(plan(ta.run), plan(b.run));
    const go = pilot(ta.run, (dx, dy) => (dx ? ta.steer(dx) : ta.climb(dy))); let hits = 0; const walls = ta.run.gates.length;
    while (ta.finished === null) { go(); ta.step(DT); for (const e of ta.takeEvents()) hits += e.type === 'crash'; assert.ok(ta.time < 120); }
    console.log(`コース${course.id}: ${formatTime(ta.finished)}・衝突 ${hits}・壁 ${walls}組`); assert.ok(walls >= 1); assert.equal(hits, 0);
  }
});
