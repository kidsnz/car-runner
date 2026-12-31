import test from 'node:test';
import assert from 'node:assert/strict';
import { Run } from '../src/run.js';
import { COOLDOWN, stateIndex, survivable } from '../src/planner.js';
import { hexToHsl, hslToHex, PRESETS } from '../src/paint.js';

const DT = 1 / 120;
let steps;

// 見えて 0.35 秒たった物だけを知っている運転手。助かる選択の中から気まぐれに選ぶ。
// ぶつかったかどうかは、先読みではなくゲーム本体の当たり判定で決まる。
function drive(seed, seconds, fair, items = true) {
  const run = new Run({ seed, fair, items });
  let r = seed * 7919, cool = 0;
  const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  let planMs = 0;
  steps ??= [];
  const got = {}, monsters = new Set();
  for (let i = 0; run.t < seconds && !run.over; i++) {
    cool = Math.max(0, cool - DT);
    if (items && run.gauge >= 1 && rnd() < 0.01) run.jump(); // 気まぐれに飛ぶ
    if (i % 6 === 0 && !run.changing && !run.air && !run.ram) {
      const known = run.obstacles.filter((o) => o.tKnow <= run.t + 1e-6);
      const ok = (l, c, t) => survivable(known, t, 0.18)[stateIndex(l, c)];
      const lane = run.to;
      const stay = ok(lane, cool - 0.05, run.t + 0.05) && ok(lane, cool, run.t);
      if (cool < 1e-6 && (!stay || rnd() < 0.06)) {
        const dirs = rnd() < 0.5 ? [-1, 1] : [1, -1];
        const free = (l) => known.every((o) => o.lane !== l || o.tOut <= run.t || o.tIn >= run.t + 0.2);
        const d = dirs.find((d) => lane + d >= 0 && lane + d < 3 && free(lane) && free(lane + d)
          && ok(lane + d, COOLDOWN, run.t + 0.2));
        if (d) { run.steer(d); cool = 0.2 + COOLDOWN; }
      }
    }
    const a = performance.now();
    run.step(DT);
    steps.push(performance.now() - a);
    planMs = Math.max(planMs, steps.at(-1));
    for (const o of run.obstacles) if (o.type === 'monster' && !o.shadow) monsters.add(o.id);
    for (const e of run.takeEvents()) { const k = e.item || e.type; got[k] = (got[k] || 0) + 1; }
  }
  got.monster = monsters.size;
  return { run, planMs, got };
}

test('どの場面でも避けられる（先読みあり）／先読みを切ると壊れる', () => {
  const N = 60, SEC = 90;
  let bare = 0, died = 0, diedOff = 0, worst = 0, seen = 0;
  const sum = {};
  for (let s = 1; s <= N; s++) {
    const on = drive(s, SEC, true);
    died += on.run.over; worst = Math.max(worst, on.planMs); seen += on.run.nextId;
    for (const k in on.got) sum[k] = (sum[k] || 0) + on.got[k];
    diedOff += drive(s, SEC, false, false).run.over; // ジャンプに助けられないよう、アイテム無しで比べる
    bare += drive(s, SEC, true, false).run.over;
  }
  console.log(`先読みあり: アイテムあり ${died}/${N}・なし ${bare}/${N} 回が事故　先読みなし: ${diedOff}/${N} 回が事故　1コマ最長 ${worst.toFixed(1)}ms　置いた物 ${seen}`);
  steps.sort((a, b) => a - b);
  console.log(`計算 4ms を超えたコマ ${steps.filter((s) => s > 4).length}/${steps.length}`);
  console.log('起きたこと', JSON.stringify(sum));
  assert.equal(died, 0); assert.equal(bare, 0);
  for (const k of ['jump', 'dash', 'shield', 'over', 'stomp', 'smash', 'land', 'ready', 'monster', 'swerve', 'beat']) assert.ok(sum[k] > 0, `${k} が一度も起きていない`);
  assert.ok(diedOff > N / 3, '先読みを切っても壊れないなら、この検査は何も見ていない');
});

test('何もしないと必ずぶつかる', () => {
  for (let s = 1; s <= 20; s++) {
    const run = new Run({ seed: s, items: false });
    while (!run.over && run.t < 60) run.step(DT);
    assert.ok(run.over);
  }
});

const empty = () => { const r = new Run({ seed: 1, items: false }); r.obstacles = []; r.coins = []; r.frontier = r.coinFrontier = 1e9; return r; };
const until = (r, t) => { while (r.t < t && !r.over) r.step(DT); };

test('すり抜け：際どく抜けると点、早く抜けると0、道が空なら振っても0', () => {
  for (const [lead, paid] of [[0.25, 1], [1.0, 0]]) {
    const r = empty(), o = r.make('slow', 1, 5);
    r.obstacles.push(o);
    until(r, o.tHit - lead); r.steer(1); until(r, 7);
    assert.equal(r.over, false); assert.equal(r.nearCount, paid);
  }
  const r = empty();
  for (let i = 0; i < 40; i++) { until(r, r.t + 0.25); r.steer(i % 2 ? 1 : -1); }
  assert.equal(r.nearCount, 0);
});

test('横から触れたら弾かれるだけ、正面は終わり', () => {
  const r = empty(), o = r.make('truck', 2, 5);
  r.obstacles.push(o);
  until(r, 5); r.steer(1); until(r, 7);
  assert.equal(r.over, false); assert.equal(r.to, 1);
  assert.ok(r.takeEvents().some((e) => e.type === 'bump'));
  const f = empty(); f.obstacles.push(f.make('slow', 1, 5)); until(f, 7);
  assert.equal(f.over, true);
});

test('続けて2回押すと2車線、逆を押すとすぐ戻る', () => {
  const r = empty();
  r.steer(-1); until(r, 0.05); r.steer(1); until(r, 0.6); assert.equal(r.to, 1);
  r.steer(-1); until(r, 1.2); r.steer(1); until(r, 1.25); r.steer(1); until(r, 2); assert.equal(r.to, 2);
});

test('色：変換して戻しても同じ色', () => {
  for (const p of PRESETS) for (const k of ['body', 'roof', 'wheels']) {
    const { h, s, l } = hexToHsl(p[k]);
    assert.equal(hslToHex(h, s, l), p[k]);
  }
});

const put = (r, type, lane, ta) => r.items.push({ id: r.nextId++, type, lane, ta, u: 0 });
const names = (r) => r.takeEvents().map((e) => e.item || e.type);

test('ジャンプ：飛び越えると助かる。台が無ければ同じ場面でぶつかる', () => {
  for (const pad of [true, false]) {
    const r = empty(), o = r.make('slow', 1, 5); r.obstacles.push(o);
    if (pad) put(r, 'jump', 1, o.tHit - 0.38);
    until(r, 8);
    assert.equal(r.over, !pad);
    if (pad) { const n = names(r); assert.ok(n.includes('over') && n.includes('land')); assert.equal(r.y, 0); }
  }
});
test('屋根に降りたらもう一度跳ねる', () => {
  const r = empty(), o = r.make('slow', 1, 5); r.obstacles.push(o);
  put(r, 'jump', 1, o.tHit - 0.8);
  until(r, 8);
  assert.equal(r.over, false); assert.ok(names(r).includes('stomp'));
});
test('ダッシュは吹き飛ばす。切れたら普通にぶつかる', () => {
  const r = empty(); r.obstacles.push(r.make('truck', 1, 5), r.make('slow', 1, 12)); put(r, 'dash', 1, 4);
  until(r, 9); assert.equal(r.over, false); assert.ok(names(r).includes('smash'));
  until(r, 14); assert.equal(r.over, true);
});
test('バリアは1回だけ', () => {
  const r = empty(); r.obstacles.push(r.make('slow', 1, 5), r.make('slow', 1, 9)); put(r, 'shield', 1, 2);
  until(r, 7); assert.equal(r.over, false); assert.ok(names(r).includes('guard'));
  until(r, 11); assert.equal(r.over, true);
});

test('ゲージ：走ると溜まり、満タンのときだけ1回飛べて、車を越えられる', () => {
  const r = empty();
  assert.equal(r.jump(), false);
  until(r, 25); assert.equal(r.gauge, 1); assert.equal(r.fills, 1);
  const o = r.make('truck', 1, 30); r.obstacles.push(o);
  until(r, o.tHit - 0.1);
  assert.equal(r.jump(), true); assert.equal(r.jump(), false);
  until(r, 33); assert.equal(r.over, false); assert.equal(r.y, 0);
});

test('モンスタートラック：2車線とも塞ぎ、残りの1車線は通れる。踏むかダッシュで倒せる', () => {
  const make = (lane) => { const r = empty(); assert.equal(r.addMonster(1, 5), true); while (r.to !== lane) { r.steer(Math.sign(lane - r.to)); until(r, r.t + 0.4); } return r; };
  for (const [lane, dead] of [[0, false], [1, true], [2, true]]) { const r = make(lane); until(r, 8); assert.equal(r.over, dead); }
  const d = make(1); put(d, 'dash', 1, 3.6); until(d, 8);
  assert.equal(d.over, false); assert.equal(names(d).filter((n) => n === 'beat').length, 1);
  const j = make(2), m = j.obstacles[0]; put(j, 'jump', 2, m.tHit - (1.15 * 0.8 - (m.tClear - m.tHit) / 2)); until(j, 8);
  assert.equal(j.over, false); assert.equal(names(j).filter((n) => n === 'beat').length, 1);
});

test('敵がずれる：空いていた車線にいるとぶつかり、ずれるのを見てから逃げれば助かる', () => {
  for (const flee of [true, false]) {
    const r = empty();
    assert.equal(r.addMonster(0, 6, true), true);  // 右の2車線 → 左の2車線へ
    r.steer(-1); until(r, 0.4);                    // 自分は空いている左へ
    const o = r.obstacles[0];
    until(r, 2); assert.ok(r.monsterX(o) > 0);
    until(r, o.slide.at + 0.5);                    // 見てから 0.5 秒
    if (flee) { r.steer(1); until(r, r.t + 0.3); r.steer(1); }
    until(r, 8);
    assert.ok(r.monsterX(o) < 0); assert.equal(r.over, !flee);
  }
});
