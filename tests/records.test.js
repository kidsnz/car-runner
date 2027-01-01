import test from 'node:test';
import assert from 'node:assert/strict';
import { bestTime, inherit, loadRecords, planOf, saveRecord } from '../src/records.js';
import { loadPaint, PARTS, PRESETS } from '../src/paint.js';
import { COURSES, TimeAttack, sig } from '../src/timeattack.js';

const paint = { body: '#111111' }, d = [0, 0, 0, 33, 0, 0];
const box = (limit = Infinity) => {
  const m = new Map(), size = () => [...m].reduce((n, [k, v]) => n + k.length + v.length, 0);
  return { m, size, get length() { return m.size; }, key: (i) => [...m.keys()][i] ?? null, getItem: (k) => m.get(k) ?? null,
    setItem(k, v) { const old = m.get(k); m.set(k, String(v)); if (size() > limit) { if (old === undefined) m.delete(k); else m.set(k, old); throw new Error('いっぱい'); } } };
};
const times = (list) => list.map((r) => r.time);

test('記録：同じコースは速い3つ。コースが変わっても前の記録は消えず、一緒に走る', () => {
  const s = box();
  for (const time of [40, 38, 42, 39]) saveRecord('base', 1, 'A', { time, paint, d }, s);
  assert.deepEqual(times(loadRecords('base', 1, 'A', s)), [38, 39, 40]);
  assert.deepEqual(times(loadRecords('base', 1, 'B', s)), [38, 39, 40]); // コースが B に変わった
  assert.ok(loadRecords('base', 1, 'B', s).every((r) => r.old)); assert.equal(bestTime('base', 1, s), 38);
  saveRecord('base', 1, 'B', { time: 50, paint, d }, s);
  assert.deepEqual(times(loadRecords('base', 1, 'B', s)), [50, 38, 39]); // 今のコースの自分が先
  assert.equal(bestTime('base', 1, s), 50);
  assert.deepEqual(times(loadRecords('base', 1, 'A', s)), [38, 39, 40]); // 元のコースに戻しても残っている
  assert.deepEqual(loadRecords('base', 2, 'A', s), []);
  for (const time of [45, 46, 47, 60]) saveRecord('base', 1, 'B', { time, paint, d }, s);
  assert.deepEqual(times(loadRecords('base', 1, 'B', s)), [45, 46, 47]); assert.equal(bestTime('base', 1, s), 45);
});

test('記録：コースの指紋は、並びが同じなら同じ、違えば違う', () => {
  const plan = (c, o) => new TimeAttack({ course: c, ...o }).plan;
  assert.equal(plan(COURSES[0]), plan(COURSES[0])); assert.notEqual(plan(COURSES[0]), plan(COURSES[1])); assert.notEqual(plan(COURSES[0]), plan(COURSES[0], { lava: true }));
  assert.equal(planOf(new TimeAttack({ course: COURSES[0] }).run), plan(COURSES[0]));
});

test('記録：前の形の入れ物から一度だけ引き継ぎ、元は消さない', () => {
  const s = box(), put = (k, list) => s.setItem(`car-runner:ta:${k}`, JSON.stringify(list.map((time) => ({ time, paint, d }))));
  put(`${sig}:1`, [41, 43]); put('xold:1', [35]); put(`${sig}:2:seed`, [50]); put(`${sig}:2:fly`, [49]); put('xold:3:rice', [33]);
  const before = new Map(s.m);
  assert.equal(inherit(sig, s), 6); assert.equal(inherit(sig, s), 0);
  for (const [k, v] of before) assert.equal(s.m.get(k), v);
  assert.equal(bestTime('base', 1, s), 41); assert.equal(bestTime('sky', 2, s), 50); assert.equal(bestTime('rice', 3, s), 33);
  const now = loadRecords('base', 1, 'P', s); assert.deepEqual(times(now), [41, 43, 35]); assert.deepEqual(now.map((r) => !!r.old), [false, false, true]);
  assert.deepEqual(loadRecords('sky', 2, 'Q', s).map((r) => !!r.old), [false, true]);
});

test('記録：場所がいっぱいになっても、タイムは消えない。壊れた保存でも動く', () => {
  const long = Array.from({ length: 900 }, (_, i) => i), s = box(60000);
  for (let v = 0; v < 12; v++) for (const c of [1, 2]) saveRecord('base', c, `v${v}`, { time: 40 + v, paint, d: long }, s);
  for (const c of [1, 2]) {
    const all = JSON.parse(s.getItem(`car-runner:rec:base:${c}`)); console.log(`コース${c}: 残ったタイム ${all.length}・ゴーストつき ${all.filter((r) => r.d).length}・全部で ${s.size()} 字`);
    assert.equal(all.length, 12); assert.ok(loadRecords('base', c, 'v11', s)[0].d.length);
  }
  for (const k of s.m.keys()) s.m.set(k, '{壊れ'); assert.deepEqual(loadRecords('base', 1, 'A', s), []);
});

test('設定：塗る場所が増えても、選んだ色は残る', () => {
  const s = box(), [a, ...rest] = PARTS; s.setItem('car-runner:paint', '');
  const keys = []; loadPaint({ getItem: (k) => { keys.push(k); return null; } });
  s.setItem(keys[0], JSON.stringify({ [a.id]: '#123456' })); // ほかの場所は、まだ無かった頃の保存
  const p = loadPaint(s); assert.equal(p[a.id], '#123456'); for (const q of rest) assert.equal(p[q.id], PRESETS[0][q.id]);
});
