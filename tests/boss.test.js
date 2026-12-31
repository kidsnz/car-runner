import test from 'node:test';
import assert from 'node:assert/strict';
import { BossRun } from '../src/boss.js';
import { COOLDOWN, stateIndex, survivable } from '../src/planner.js';

const DT = 1 / 120;
// 影が出て 0.35 秒たった攻撃だけを知っている運転手。late = ぎりぎりまで待ってから避ける
function fight(seed, { fair = true, late = false, idle = false, max = 90 } = {}) {
  const run = new BossRun({ seed, fair }), got = {};
  let landed = -9;
  let cool = 0;
  for (let i = 0; run.t < max && !run.won; i++) {
    cool = Math.max(0, cool - DT);
    if (!idle && i % 6 === 0 && !run.changing && !run.air && !run.safe && cool < 1e-6) {
      const { t, to } = run, known = run.obstacles.filter((o) => o.tKnow <= t + 1e-6);
      const ok = (l, c, at) => survivable(known, at, 0.18)[stateIndex(l, c)];
      const free = (l) => known.every((o) => o.lane !== l || o.tOut <= t + 1e-6 || o.tIn >= t + 0.2 - 1e-6); // 端数は許す
      const pad = run.attacks.find((a) => a.pad !== undefined && a.see + 0.35 < t && t < a.at - 0.45);
      const near = (l) => pad && Math.abs(l - pad.pad);
      const clear = pad && known.every((o) => o.tOut <= t || o.tHit >= pad.at - 0.1); // ほかの攻撃が残っていない
      if (clear && to !== pad.pad && t + 0.25 + 0.5 * (near(to) - 1) < pad.at - 0.45) {
        run.steer(Math.sign(pad.pad - to)); cool = 0.2 + COOLDOWN;
      } else if (!(clear && to === pad.pad)) {
        const stay = ok(to, 0, t + 0.05) && ok(to, 0, t), danger = known.some((o) => o.lane === to && o.tOut > t);
        const d = (!stay || (!late && danger)) && [-1, 1].find((q) => to + q >= 0 && to + q < 3 && free(to) && free(to + q) && ok(to + q, COOLDOWN, t + 0.2));
        if (d) { run.steer(d); cool = 0.2 + COOLDOWN; }
      }
    }
    run.step(DT);
    for (const e of run.takeEvents()) { const k = e.type === 'slam' ? e.kind : e.type; got[k] = (got[k] || 0) + 1;
      if (e.type === 'land') landed = run.t;
      if (e.type === 'crash') { const w = `被弾:${e.o?.type || 'しっぽ(台の車線)'}${run.t - landed < 0.6 ? '・着地の直後' : ''}`; got[w] = (got[w] || 0) + 1; } }
  }
  return { run, got };
}

test('ボス：見てから避ければ一度も当たらない／先読みを切ると当たる', () => {
  const N = 60, sum = {};
  let hits = 0, off = 0, won = 0; const times = [], lates = [];
  for (let s = 1; s <= N; s++) {
    const a = fight(s), b = fight(s, { late: true });
    hits += a.run.hits + b.run.hits; won += a.run.won + b.run.won;
    times.push(a.run.t); lates.push(b.run.t);
    off += fight(s, { fair: false }).run.hits;
    for (const g of [a.got, b.got]) for (const k in g) sum[k] = (sum[k] || 0) + g[k];
  }
  const mid = (l) => l.sort((x, y) => x - y)[N / 2].toFixed(1);
  console.log(`先読みあり: 被弾 ${hits}（${N * 2}戦・勝ち ${won}）　先読みなし: 被弾 ${off}（${N}戦）　眠るまで 早め ${mid(times)}秒・ぎりぎり ${mid(lates)}秒`);
  console.log('起きたこと', JSON.stringify(sum));
  assert.equal(hits, 0); assert.ok(off > 0); assert.equal(won, N * 2);
  for (const k of ['paw', 'flop', 'sweep', 'stomp', 'over']) assert.ok(sum[k] > 0, `${k} が起きていない`);
});

test('ボス：何もしないと当たり続けて、眠らない', () => {
  const { run } = fight(3, { idle: true });
  console.log(`何もしない: 被弾 ${run.hits}　眠気 ${run.sleep.toFixed(2)}`);
  assert.ok(run.hits > 5); assert.equal(run.won, false);
});
