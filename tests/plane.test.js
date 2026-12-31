import test from 'node:test';
import assert from 'node:assert/strict';
import { COOLDOWN, onGrid, stateIndex, survivable } from '../src/planner.js';
import { FLY as CUT, PLANE as GATE, PlaneRun as ShortcutRun } from '../src/plane-run.js';
import { COURSES, TimeAttack, formatTime, ghostAt } from '../src/timeattack.js';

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

test('飛行機：背中の上でも降りたあとも、見てから避ければ当たらない／先読みを切ると当たる', () => {
  const N = 40, SEC = 80, sum = {}; let died = 0, off = 0, plain = 0, cuts = 0, gates = 0, rows = 0; const where = {};
  for (let s = 1; s <= N; s++) {
    for (const [fair, take] of [[true, true], [false, false], [true, false]]) {
      const run = new ShortcutRun({ seed: s, gate, fair, items: fair }), go = pilot(run, { take });
      while (run.t < SEC && !run.over) {
        go(); run.step(DT);
        for (const e of run.takeEvents()) {
          if (fair && take) sum[e.type] = (sum[e.type] || 0) + 1;
          if (fair && e.type === 'crash') { const k = `${take ? '近道派' : '普通派'}:${e.o.type}${run.inside ? '・中' : ''}`; where[k] = (where[k] || 0) + 1; }
        }
      }
      if (!fair) off += run.over; else if (take) { died += run.over; cuts += run.cuts || 0; gates += run.gates.length; rows += run.gates.reduce((n, g) => n + (g.list?.length || 0), 0); } else plain += run.over;
    }
  }
  console.log(`事故：近道派 ${died}/${N}・普通派 ${plain}/${N}・先読みなし ${off}/${N}　抜けた近道 ${cuts}（入口 ${gates}）　背中の物 ${rows}　`, JSON.stringify(where));
  console.log('起きたこと', JSON.stringify(sum));
  // 背中の物を詰めすぎると、中で本当に当たる（この検査が中を見ている証拠）
  const { row } = CUT; let tight = 0; CUT.row = 0.3;
  for (let s = 1; s <= N; s++) { const run = new ShortcutRun({ seed: s, gate }), go = pilot(run); run.fair = false; while (run.t < SEC && !run.over) { go(); run.step(DT); for (const e of run.takeEvents()) if (e.type === 'crash' && run.inside) tight++; } }
  CUT.row = row;
  console.log(`背中の物の間隔を詰めると、背中の事故 ${tight}/${N}`);
  assert.ok(tight > 0);
  assert.equal(died, 0); assert.equal(plain, 0); assert.ok(off > 0); assert.ok(cuts > N);
});

test('飛行機：タイムアタックで得をし、背中でぶつかると得が消える。過去の自分も乗る', () => {
  for (const course of COURSES) {
    const go = (take, bad = false) => {
      const ta = new TimeAttack({ course, gate }), drive = pilot(ta.run, { take, steer: (d) => ta.steer(d) });
      const got = {};
      for (let i = 0; ta.finished === null && i < 120 * 200; i++) {
        if (ta.wait <= 0 && !(bad && ta.run.inside)) drive();
        ta.step(DT);
        for (const e of ta.takeEvents()) got[e.type] = (got[e.type] || 0) + 1;
      }
      return { ta, got };
    };
    const cut = go(true), road = go(false), clumsy = go(true, true), inn = [];
    const rec = cut.ta.record({}); for (let t = 0; t < cut.ta.finished; t += 0.1) inn.push(ghostAt(rec, t)?.inside);
    console.log(`コース${course.id}: 近道 ${formatTime(cut.ta.finished)}（${cut.ta.run.cuts || 0}本・衝突${cut.ta.crashes}）　普通の道 ${formatTime(road.ta.finished)}（衝突${road.ta.crashes}）　近道の中でよそ見 ${formatTime(clumsy.ta.finished)}（衝突${clumsy.ta.crashes}）　入口 ${cut.ta.run.gates.length}`);
    assert.ok(cut.ta.run.cuts > 0); assert.equal(cut.ta.crashes, 0); assert.equal(road.ta.crashes, 0);
    assert.ok(cut.ta.finished < road.ta.finished - 1); assert.ok(clumsy.ta.finished > road.ta.finished);
    assert.ok(inn.includes(true) && inn.includes(false));
  }
});

test('飛行機：右端で右を押せる時間は1.3秒。押さなければ、今までどおり道を走れる', () => {
  for (let s = 1; s <= 20; s++) for (const [before, ok] of [[1.9, false], [1.6, true], [1.0, true], [0.45, true], [0.3, false]]) {
    const run = new ShortcutRun({ seed: s, gate }), g = run.gates[0];
    run.t = g.tE - 2.5; run.obstacles = []; run.frontier = Infinity; run.from = run.to = 2; run.p = 1; run.boomed = 0;
    while (run.t < g.tE - before) run.step(DT);
    run.steer(1);
    let last = run.x, jump = 0;
    while (run.t < g.tE + 0.1) { run.step(DT); if (run.taking) { jump = Math.max(jump, Math.abs(run.x - last)); last = run.x; } }
    assert.equal(!!run.inside, ok, `${before}秒前`);
    if (ok) assert.ok(jump < 0.9 && Math.abs(last - CUT.mouth) < 0.2, '途切れずに背中へ着く');
  }
});
