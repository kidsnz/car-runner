import test from 'node:test';
import assert from 'node:assert/strict';
import { CFG } from '../src/config.js';
import { COOLDOWN, onGrid, stateIndex, survivable } from '../src/planner.js';
import { COURSES, TA, TimeAttack, formatTime, ghostAt, loadRecords, saveRecord, timeAt } from '../src/timeattack.js';

const DT = 1 / 120;
// style: 'idle' 何もしない / 'far' すり抜けにならないよう離れて避ける / 'loose' 0.3 秒の浅いすり抜け / 'tight' 車の直後に滑り込む
function drive(course, style, records = [], items = true) {
  const ta = new TimeAttack({ course, records, items });
  const { run } = ta;
  let ready = 0, grid = -1;
  for (let i = 0; ta.finished === null && i < 120 * 300; i++) {
    const g = onGrid(run.t);
    if (style !== 'idle' && ta.wait <= 0 && g !== grid && !run.changing && !run.air && !run.ram && run.t >= ready) {
      grid = g;
      const known = run.obstacles.filter((o) => o.tKnow <= run.t + 1e-6);
      const ok = (l, c, t) => survivable(known, onGrid(t), 0.18)[stateIndex(l, c)];
      const next = known.filter((o) => o.lane === run.to && o.tHit > run.t).sort((a, b) => a.tHit - b.tHit)[0];
      const left = next ? next.tHit - run.t : 9;
      const must = !ok(run.to, 0, run.t + 0.05); // 今動かないと助からない
      if (must || left < (style === 'loose' ? 0.32 : style === 'far' ? 3 : 1.2)) {
        const room = style === 'far' && !must ? CFG.near : 0;
        const free = (l) => known.every((o) => o.lane !== l || o.tOut <= run.t - room || o.tIn >= run.t + 0.2 + room);
        const d = [-1, 1].find((d) => run.to + d >= 0 && run.to + d < 3 && free(run.to + d) && ok(run.to + d, COOLDOWN, run.t + 0.2));
        if (d) { ta.steer(d); ready = run.t + 0.2 + COOLDOWN; }
      }
    }
    ta.step(DT);
  }
  return ta;
}
const layout = (ta) => JSON.stringify([ta.run.obstacles, ta.run.coins, ta.run.items].map((l) => l.map((o) => [o.type, o.lane, o.ta])));
const paint = { body: '#112233', roof: '#445566', wheels: '#778899' };

test('3コースとも：ゴールできる・際どいほど速い・何もしないと遅い', () => {
  for (const c of COURSES) {
    const a = performance.now(), fresh = new TimeAttack({ course: c }), ms = performance.now() - a;
    const [idle, far, loose, tight] = ['idle', 'far', 'loose', 'tight'].map((s) => drive(c, s, [], false)); // 際どさだけを比べるので、アイテム無しで
    const say = (t) => `${formatTime(t.finished)}（衝突${t.crashes} すり抜け${t.run.nearCount}）`;
    console.log(`コース${c.id}: 何もしない ${say(idle)}　離れて避ける ${say(far)}　浅い ${say(loose)}　際どい ${say(tight)}　準備 ${ms.toFixed(0)}ms　障害物 ${fresh.run.obstacles.length}`);
    for (const t of [far, loose, tight]) assert.equal(t.crashes, 0);
    // 敵が道を塞ぐので「離れて」も際どく抜けることがある。いちばん際どい走りが最速、何もしないのが最遅、だけを守る
    assert.ok(tight.finished < Math.min(loose.finished, far.finished) && Math.max(loose.finished, far.finished) < idle.finished);
    const withItems = drive(c, 'loose');
    assert.equal(withItems.crashes, 0); assert.ok(fresh.run.items.length > 0);
    console.log(`  アイテムあり（${fresh.run.items.map((i) => i.type).join(' ')}）浅い ${say(withItems)}`);
    assert.equal(layout(fresh), layout(new TimeAttack({ course: c })));
  }
});

test('過去の自分：同じ走りなら差は0、記録どおりの所を走る', () => {
  const rec = drive(COURSES[0], 'tight').record(paint);
  const again = drive(COURSES[0], 'tight', [rec]);
  assert.ok(Math.abs(again.delta) < 1e-9);
  for (const t of [1, 10, 25]) assert.ok(Math.abs(timeAt(rec, ghostAt(rec, t).t) - t) < 0.02);
  assert.equal(ghostAt(rec, 999), null);
  assert.ok(drive(COURSES[0], 'loose', [rec]).delta > 0);
  assert.ok(drive(COURSES[0], 'tight', [drive(COURSES[0], 'loose').record(paint)]).delta < 0);
});

test('保存：速い順に3つだけ残る。壊れた保存でも動く', () => {
  const m = new Map(), store = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v) };
  for (const time of [40, 38, 42, 39]) saveRecord(1, { time, paint, d: [0, 0] }, store);
  assert.deepEqual(loadRecords(1, store).map((r) => r.time), [38, 39, 40]);
  assert.deepEqual(loadRecords(2, store), []);
  for (const k of m.keys()) m.set(k, '{壊れ');
  assert.deepEqual(loadRecords(1, store), []);
  assert.equal(formatTime(59.999), '1:00.00');
  assert.ok(CFG && TA);
});
