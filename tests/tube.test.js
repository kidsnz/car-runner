import test from 'node:test';
import assert from 'node:assert/strict';
import { COOLDOWN, onGrid, stateIndex, survivable } from '../src/planner.js';
import { TUBE, TubeRun } from '../src/tube-run.js';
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


const play = (s, { fair = true, sec = 80, jumpy = false, items = true } = {}) => {
  const run = new TubeRun({ seed: s, fair, items }), go = pilot(run, { take: false }), ev = [];
  while (run.t < sec && !run.over) { go(); if (jumpy && run.gauge >= 1) run.jump(); run.step(DT); ev.push(...run.takeEvents()); }
  return { run, ev };
};

test('スマホ：スワイプの直後も広告も、見てから避ければ当たらない／先読みを切ると当たる', () => {
  const N = 40, seen = {}, where = {}; let died = 0, off = 0, ads = 0, swipes = 0;
  for (let s = 1; s <= N; s++) {
    for (const opt of [{ jumpy: s % 2 === 1 }, { items: false }]) {
      const { run, ev } = play(s, opt); died += run.over; ads += run.ads.filter((a) => a.done).length; swipes += ev.filter((e) => e.type === 'swipe').length;
      for (const e of ev) { seen[e.type] = (seen[e.type] || 0) + 1; if (e.type === 'crash') where[e.o.type] = (where[e.o.type] || 0) + 1; }
    }
    off += play(s, { fair: false, items: false }).run.over;
  }
  console.log(`事故 ${died}/${N * 2}・先読みなし ${off}/${N}　スワイプ ${swipes}回　広告 ${ads}回`, JSON.stringify(where), JSON.stringify(seen));
  assert.equal(died, 0); assert.ok(off > 0); assert.ok(swipes > N * 8 && ads > N * 4);
});

test('スマホ：切り替わった瞬間に目の前へ物が出ない。場所は続けて同じにならず、5本とも出る', () => {
  let nearest = 99, worst = 99; const places = new Set();
  for (let s = 1; s <= 40; s++) {
    const run = new TubeRun({ seed: s }); run.safe = true; run.safeFrom = Infinity;
    let n = 0;
    while (run.t < 70) {
      run.step(DT);
      if (run.clip.n !== n) {
        n = run.clip.n; places.add(run.clip.place); assert.notEqual(run.clip.place, run.clips[n - 1].place);
        for (const o of run.obstacles) if (!run.offScreen(o.ta)) { nearest = Math.min(nearest, run.gapTo(o)); worst = Math.min(worst, o.tHit - run.t); }
        const old = run.obstacles.filter((o) => run.clipAt(o.ta).n < n && o.tClear > run.t); assert.equal(old.length, 0, '前の動画の物に、見えないまま当たる');
      }
    }
  }
  console.log(`切り替わった瞬間、いちばん近い物まで ${nearest.toFixed(0)}m・${worst.toFixed(2)}秒　場所 ${[...places].sort()}`);
  assert.ok(worst > 1.8); assert.equal(places.size, TUBE.places);
  const q = TUBE.quiet[1]; TUBE.quiet[1] = 0.3; let bad = 99; // 間を詰めると、本当に近くへ出る
  for (let s = 1; s <= 10; s++) { const run = new TubeRun({ seed: s }); run.safe = true; run.safeFrom = Infinity; let n = 0; while (run.t < 40) { run.step(DT); if (run.clip.n !== n) { n = run.clip.n; for (const o of run.obstacles) if (!run.offScreen(o.ta)) bad = Math.min(bad, o.tHit - run.t); } } }
  TUBE.quiet[1] = q; console.log(`間を詰めると ${bad.toFixed(2)}秒`); assert.ok(bad < 1.8);
});

test('スマホ：タイムアタックは毎回同じ並びで、完走できる', () => {
  for (const course of COURSES) {
    const plan = [];
    for (let k = 0; k < 2; k++) {
      const ta = new TimeAttack({ course, tube: true }), go = pilot(ta.run, { take: false, steer: (d) => ta.steer(d) });
      plan.push(JSON.stringify([ta.run.clips, ta.run.ads.map((a) => [a.way, a.ta])]));
      for (let i = 0; i < 120 * 180 && ta.finished === null; i++) { if (ta.wait <= 0) go(); ta.step(DT / Math.max(1, ta.rate)); ta.takeEvents(); }
      assert.ok(ta.finished); assert.equal(ta.crashes, 0);
      if (!k) console.log(`コース${course.id}: ${formatTime(ta.finished)}　動画 ${ta.run.clips.length}本　広告 ${ta.run.ads.length}`);
    }
    assert.equal(plan[0], plan[1]);
  }
});
