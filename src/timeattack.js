// タイムアタック：決まったコースを、過去の自分（ゴースト）と走る。画面のことは何も知らない。
//
// 加速の仕組み：ゲームの中の時計そのものを rate 倍で進める。道もほかの車も一緒に速くなるので、
// 「必ず避けられる」保証も「毎回同じコース」も崩れない。
import { CFG } from './config.js';
import { Run } from './run.js';
import { CUT, ShortcutRun } from './shortcut-run.js';
import { PlaneRun } from './plane-run.js';
import { SkyRun } from './carry-run.js';
import { RiverRun } from './river-run.js';
import { RiceRun } from './rice-run.js';
import { WaveRun } from './wave-run.js';
import { TubeRun } from './tube-run.js';
import { VolcanoRun } from './volcano-run.js';
import { SchoolRun } from './school-run.js';
import { MoonRun } from './moon-run.js';
import { planOf } from './records.js';

export const COURSES = [
  { id: 1, seed: 11 },
  { id: 2, seed: 22 },
  { id: 3, seed: 33 },
];
export const TA = {
  goal: 1500,         // コースの長さ（m）
  boostMax: 0.35,     // 加速が満タンのとき +35%
  near: [0.08, 0.42], // すり抜け1回の加速：浅い → ぎりぎり（対向車は 1.5 倍）
  coin: 0.02,
  over: 0.2, stomp: 0.35, smash: 0.12, beat: 1, // 飛び越え・屋根を踏む・吹き飛ばす・敵を倒す
  decay: 0.12,        // 1秒に減る加速
  bumpRate: 0.6,      // 横に触れたときの速さ
  crashStop: 0.7,     // ぶつかって止まる秒数
  recover: 1.6,       // 速さが戻る早さ
  countdown: 1.5,
  keep: 3,            // 残す過去の自分の数
};
const INSIDE = 100000; // 近道の中にいる印（横の位置に足しておく）
const HZ = 30, EVERY = 4; // 1/120 秒ごとの計算を4回に1回記録

export class TimeAttack {
  constructor({ course, records = [], items = true, gate = null, rice = false, wave = false, tube = false, lava = false, school = false, moon = false }) {
    this.records = records;
    this.run = new (gate?.river ? RiverRun : gate?.carry ? SkyRun : gate?.plane ? PlaneRun : gate ? ShortcutRun : rice ? RiceRun : wave ? WaveRun : tube ? TubeRun : lava ? VolcanoRun : school ? SchoolRun : moon ? MoonRun : Run)({ seed: course.seed, goal: TA.goal, items, gate });
    this.plan = planOf(this.run); // このコースの指紋。走る前に取る
    if (typeof records === 'function') this.records = records(this.plan);
    this.wait = TA.countdown;
    this.time = 0; this.rate = 1; this.boost = 0; this.hold = 0; this.crashes = 0;
    this.samples = []; this.n = 0;
    this.finished = null;
    this.events = [];
  }
  steer(dir) { if (this.wait <= 0 && this.finished === null) this.run.steer(dir); }

  climb(dir) { if (this.wait <= 0 && this.finished === null) this.run.climb?.(dir); } // 月だけ：上下の段
  jump() { return this.wait <= 0 && this.finished === null && this.run.jump(); }

  step(dt) { // dt は必ず 1/120
    const { run } = this;
    if (this.wait > 0) {
      const before = Math.ceil(this.wait / 0.5);
      this.wait -= dt;
      const left = Math.max(0, Math.ceil(this.wait / 0.5 - 1e-9));
      if (left !== before || this.n === 0) this.events.push({ type: 'count', left });
      this.n = this.wait > 0 ? 1 : 0;
      return;
    }
    if (this.finished === null && this.n++ % EVERY === 0) {
      this.samples.push(Math.round(run.t * 1000), Math.round(run.x * 100) + (run.inside ? INSIDE : 0), Math.round(run.y * 100));
    }
    this.time += dt;
    if (this.hold > 0) { this.hold -= dt; this.rate = 0; }
    else {
      const gap = 1 + Math.max(TA.boostMax * this.boost, run.dashing ? CFG.item.dashPace - 1 : 0) - this.rate;
      this.rate += Math.sign(gap) * Math.min(Math.abs(gap), TA.recover * dt);
    }
    this.boost = Math.max(0, this.boost - TA.decay * dt);
    run.step(dt * this.rate);

    for (const e of run.takeEvents()) {
      if (this.finished !== null) continue;
      if (e.type === 'near') {
        const [lo, hi] = TA.near;
        const gain = (hi - (hi - lo) * e.margin / CFG.near) * (e.oncoming ? 1.5 : 1);
        this.boost = Math.min(1, this.boost + gain);
      } else if (e.type in { over: 1, stomp: 1, smash: 1, beat: 1 }) this.boost = Math.min(1, this.boost + TA[e.type]);
      else if (e.type === 'dodge' || e.type === 'through' || e.type === 'survive' || e.type === 'hole') this.boost = Math.min(1, this.boost + TA.over); // 小籠包をかわす・波のトンネル・噴火をかわしきる
      else if (e.type === 'coin') this.boost = Math.min(1, this.boost + TA.coin);
      else if (e.type === 'bump' || e.type === 'slip') { this.boost = 0; this.rate = Math.min(this.rate, TA.bumpRate); }
      else if (e.type === 'crash') { this.boost = 0; this.hold = run.inside ? CUT.hold : TA.crashStop; this.crashes++; }
      this.events.push(e);
    }
    if (this.finished === null && run.t >= run.goalT) {
      this.finished = this.time - (run.t - run.goalT) / this.rate;
      run.safe = true; run.safeFrom = Infinity;
      this.events.push({ type: 'finish' });
    }
  }
  /** 最速の自分との差（秒）。マイナスなら勝っている */
  get delta() {
    if (!this.records.length) return null;
    return this.finished !== null ? this.finished - this.records[0].time
      : this.time - timeAt(this.records[0], this.run.t);
  }
  record(paint) { return { time: this.finished, paint, d: this.samples }; }
  takeEvents() { const e = this.events; this.events = []; return e; }
}

/** 記録を、スタートから time 秒の時点で再生する。ゴールしたあとは null */
export function ghostAt({ d }, time) {
  const f = Math.max(0, time) * HZ, i = Math.floor(f), k = f - i;
  if (i * 3 + 5 >= d.length) return null;
  const inside = d[i * 3 + 1] > INSIDE / 2, same = inside === d[i * 3 + 4] > INSIDE / 2; // 出入りのコマは混ぜない
  const at = (n) => d[i * 3 + n] + (same ? (d[i * 3 + n + 3] - d[i * 3 + n]) * k : 0);
  return { t: at(0) / 1000, x: (at(1) - (inside ? INSIDE : 0)) / 100, y: at(2) / 100, inside };
}
/** その記録が、コースのこの地点に着いたときの秒数 */
export function timeAt({ d, time }, t) {
  const ms = t * 1000, n = d.length / 3; // d は [時計, 横, 高さ] の繰り返し
  let a = 0, b = n; // d[a*3] >= ms になる最初の a
  while (a < b) { const m = (a + b) >> 1; if (d[m * 3] >= ms) b = m; else a = m + 1; }
  if (a === 0) return 0;
  if (a === n) return time;
  const p = d[a * 3 - 3];
  return (a - 1 + (ms - p) / (d[a * 3] - p)) / HZ;
}

/** 数字の組の指紋。前の形の入れ物から記録を引き継ぐときだけ使う（records.js の inherit） */
export const sig = (() => {
  let h = 0;
  for (const c of JSON.stringify([CFG, TA, COURSES])) h = (h * 31 + c.charCodeAt(0)) | 0;
  return (h >>> 0).toString(36);
})();
export const formatTime = (s) => {
  const c = Math.round(s * 100);
  return `${Math.floor(c / 6000)}:${String(Math.floor(c / 100) % 60).padStart(2, '0')}.${String(c % 100).padStart(2, '0')}`;
};
export const formatDelta = (s) => `${s < 0 ? '−' : '+'}${Math.abs(s).toFixed(2)}`;
