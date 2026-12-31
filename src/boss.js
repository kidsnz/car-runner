// ボス戦：大きなライオンのぬいぐるみを、遊び疲れさせて眠らせる。ルールだけで、画面のことは何も知らない。
//
// 攻撃は「どの車線が、いつからいつまで塞がるか」の障害物として置く。だから普段と同じ先読みで、
// 必ず逃げ道が残ることを確かめてから出せる。
import { CFG } from './config.js';
import { Run } from './run.js';
import { isFair, onGrid } from './planner.js';

export const BOSS = {
  speed: 32,
  first: 3,                       // 最初の攻撃の時刻
  phases: [0.4, 0.75],            // 眠気がここを超えると、本気 → 眠くなる
  warn: [1.25, 1.0, 1.4], warnTwo: 1.25, // 影が出てから叩くまで（じゃれる・本気・眠い）、2車線のとき
  gap: [1.7, 1.15, 1.8],          // 次の攻撃まで
  tired: [4, 6, 3],               // 何回攻撃すると、ぺたんと伏せるか
  hold: 0.35,                     // 前足が車線に残る時間
  flop: { notice: 1.9, stay: 1.15, lead: 0.45, rest: 2.6 }, // 伏せ：合図・伏せている時間・台を置く位置・次まで
  sweep: { notice: 1.9, lead: 0.45, rest: 2.3 },            // しっぽ
  gain: { near: [0.02, 0.05], over: 0.03, pat: 0.17 },      // 眠気：すり抜け（浅い → 際どい）・飛び越え・なでなで
  lose: { crash: 0.08, bump: 0.03 },
};
const cfg = {
  ...CFG, v0: BOSS.speed, vMax: BOSS.speed, firstAt: BOSS.first, planAhead: 2.4,
  types: { paw: { h: 1.6 }, tail: { h: 1.2 }, head: { h: 4 } },
  gauge: { ...CFG.gauge, jump: { time: 1.15, h: 5 } },
  item: { ...CFG.item, jump: { ...CFG.item.jump, time: 1.25, h: 5.6 } },
};

export class BossRun extends Run {
  constructor({ seed = 1, fair = true } = {}) {
    super({ seed, fair, cfg, items: false });
    this.goal = 1;       // ぶつかっても終わらず、弾かれて続く
    this.sleep = 0;      // 眠気 0〜1
    this.attacks = [];   // 絵のための攻撃 { kind, at, clear, see, hands, lane, pad }
    this.since = 0; this.pats = 0; this.hits = 0; this.patAt = -9;
    this.won = false; this.hand = 1;
  }
  get phase() { return BOSS.phases.filter((p) => this.sleep >= p).length; }
  planCoins() {}
  planItems() {}

  planBeat() {
    const at = this.frontier, p = this.phase;
    this.frontier += BOSS.gap[p];
    if (this.since >= BOSS.tired[p] && this.flop(at)) { this.since = 0; this.frontier = at + BOSS.flop.rest; return; }
    if (p === 1 && this.since % 3 === 2 && this.sweep(at)) { this.since++; this.frontier = at + BOSS.sweep.rest; return; }
    for (let i = 0; i < 8; i++) if (this.paws(at, p)) { this.since++; return; }
  }
  block(type, lane, tHit, tClear, tSee, tIn = tHit - 0.05) {
    return { id: this.nextId++, type, lane, ta: tHit, len: 1, u: 0, tHit, tClear, tIn, tOut: tClear + 0.05, tSee, tKnow: onGrid(tSee + this.cfg.react), tGone: tClear + 0.6 };
  }
  /** 逃げ道が残るときだけ、まとめて置く */
  put(list) {
    const known = [...this.obstacles];
    for (const o of list) {
      if (this.fair && !isFair(known, o, this.cfg.changeTime)) return false;
      known.push(o);
    }
    this.obstacles.push(...list);
    return true;
  }
  paws(at, p) { // 前足：1車線か2車線。半分は、いまいる車線をねらう
    const { rand } = this, two = rand() < [0.3, 0.45, 0.4][p];
    const a = rand() < 0.55 ? this.to : Math.floor(rand() * 3);
    const lanes = two ? [a, (a + 1 + Math.floor(rand() * 2)) % 3].sort() : [a];
    const see = at - (two ? Math.max(BOSS.warnTwo, BOSS.warn[p]) : BOSS.warn[p]), clear = at + BOSS.hold;
    if (!this.put(lanes.map((l) => this.block('paw', l, at, clear, see)))) return false;
    this.hand = a === 1 ? -this.hand : a - 1;
    const hands = two ? lanes.map((lane, i) => ({ side: i * 2 - 1, lane })) : [{ side: this.hand, lane: a }];
    this.attacks.push({ kind: 'paw', at, clear, see, hands });
    return true;
  }
  flop(at) { // 疲れて前に伏せる。手前の台かゲージで飛べば、頭をなでられる
    const { notice, stay, lead } = BOSS.flop, see = at - notice, clear = at + stay;
    const first = this.to === 0 ? 0 : this.to === 2 ? 1 : Math.floor(this.rand() * 2);
    for (const l of [first, 1 - first]) {
      const a = this.block('head', l, at, clear, see), b = this.block('head', l + 1, at, clear, see);
      if (!this.put([a, b])) continue;
      a.twin = b; b.twin = a;
      const pad = this.to === l ? l + 1 : l; // いまいる車線には出さない（動かないと乗れない）
      this.items.push({ id: this.nextId++, type: 'jump', lane: pad, ta: at - lead, u: 0 });
      this.attacks.push({ kind: 'flop', at, clear, see, lane: l, pad });
      return true;
    }
    return false;
  }
  sweep(at) { // しっぽが全部の車線をなぎ払う。台のある車線へ行くか、ゲージで飛ぶ
    const { notice, lead } = BOSS.sweep, see = at - notice, ta = at - lead;
    const order = this.to === 1 ? (this.rand() < 0.5 ? [0, 2, 1] : [2, 0, 1]) : [1, 2 - this.to, this.to];
    for (const pad of order) {
      const list = [0, 1, 2].filter((l) => l !== pad).map((l) => this.block('tail', l, at - 0.08, at + 0.12, see, ta - 0.1));
      if (!this.put(list)) continue;
      this.items.push({ id: this.nextId++, type: 'jump', lane: pad, ta, u: 0 });
      this.attacks.push({ kind: 'sweep', at, clear: at + 0.12, see, pad, dir: this.rand() < 0.5 ? 1 : -1 });
      return true;
    }
    return false;
  }

  step(dt) {
    if (this.won) return;
    const from = this.events.length, t0 = this.t;
    super.step(dt);
    for (const a of this.attacks) {
      if (t0 < a.see && this.t >= a.see) this.events.push({ type: 'notice', kind: a.kind });
      if (t0 < a.at && this.t >= a.at) {
        this.events.push({ type: 'slam', kind: a.kind });
        // 台の車線で飛ばなかったとき
        if (a.kind === 'sweep' && !this.air && !this.safe && Math.abs(this.x - this.laneX(a.pad)) < cfg.hitW) {
          this.safe = true; this.safeFrom = this.t + 0.9; this.pending = [];
          this.events.push({ type: 'crash', lost: 0 });
        }
      }
    }
    const { gain, lose } = BOSS;
    let d = 0;
    for (const e of this.events.slice(from)) {
      if (e.type === 'near') d += gain.near[1] - (gain.near[1] - gain.near[0]) * e.margin / cfg.near;
      else if (e.type === 'over') d += gain.over;
      else if (e.type === 'stomp') { d += gain.pat; this.pats++; this.patAt = this.t; }
      else if (e.type === 'bump') d -= lose.bump;
      else if (e.type === 'crash') { d -= lose.crash; this.hits++; this.leap({ time: 0.7, h: 1.6 }); } // ふわっと弾かれる
    }
    this.sleep = Math.min(1, Math.max(0, this.sleep + d));
    this.attacks = this.attacks.filter((a) => a.clear + 1 > this.t);
    if (this.sleep >= 1) { this.won = true; this.events.push({ type: 'asleep' }); }
  }
}
