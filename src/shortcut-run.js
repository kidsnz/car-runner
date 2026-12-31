// 近道：番人の敵を倒すと、敵が岩壁に激突して旧道の穴が開く。右端からもう一度右で飛び込む。画面のことは何も知らない。
//
// 中を走る間も時計は同じ速さで進む。出口で時計を「普通に走ってそこへ着く時刻」まで進めるので、
// 障害物の先読みも、毎回同じコースになることも、そのまま守られる。
import { CFG } from './config.js';
import { Run } from './run.js';
import { isFair, onGrid } from './planner.js';

export const CUT = {
  ratio: 1.45,        // 普通の道の何倍短いか
  lead: 2.6,          // 番人を入口の何秒前に置くか
  quiet: [4.0, 0.4],  // 入口の前後で、ほかの車を置かない秒数
  open: [1.0, 0.2],   // 右へ入れる時間（入口の何秒前から何秒前まで）
  fly: 0.9,           // 倒した敵が岩に当たるまで
  mouth: 8.6,         // 入口の中心（道の中心から右へ m）
  see: 80,            // 中で先が見える距離
  first: 1.15, row: 0.72, last: 0.5, // 岩の列：入ってから最初まで・間隔・出口の手前の空き（秒）
  after: 2,           // 出たあと、ほかの車が来ない秒数
  exit: { time: 1.05, h: 2.4 }, exitY: 3.5, // 崖の上から飛び降りる
  pts: 800, hold: 1.6, // 抜けたときの点・中でぶつかったとき止まる秒数（タイムアタック）
};
/** 山の峠道の入口：景色の1周・入口の位置・近道で飛ばす長さ（m） */
export const GATE = { every: 480, at: 236, len: 250 };
const TYPES = { rock: { len: 1.7, u: 0, h: 1.3 }, log: { len: 1.0, u: 0, h: 0.95 } };
const cutCfg = { ...CFG, types: { ...CFG.types, ...TYPES } };

export class ShortcutRun extends Run {
  constructor({ gate, cfg = cutCfg, ...rest }) { super({ ...rest, cfg, gate }); }
  get C() { return CUT; } // 数字の組（飛行機の近道 plane-run.js は別の組を使う）
  kind(r) { return r < 0.55 ? 'rock' : 'log'; }

  laneX(lane) { return lane === 3 ? this.C.mouth : super.laneX(lane); }
  timeAt(d) { // 距離 d に着く時刻
    let a = 0, b = d / this.cfg.v0 + 1;
    for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (this.dist(m) < d) a = m; else b = m; }
    return b;
  }
  get insideDist() { return this.dist() - this.dist(this.inside.t0); }

  // --- 番人と入口を置く ---
  planBeat() {
    this.gates ??= []; this.gateN ??= 0;
    const { every, at, len } = this.gate, d = at + every * this.gateN;
    if (this.goal && d + len > this.goal - 5) return super.planBeat();
    const tE = this.timeAt(d);
    if (this.frontier < tE - this.C.quiet[0]) return super.planBeat();
    this.gateN++;
    this.frontier = tE + this.C.quiet[1];
    const ta = tE - this.C.lead;
    for (const lane of [1, 0]) {
      if (!this.addMonster(lane, ta)) continue;
      const o = this.obstacles.at(-2), I = this.cfg.item.jump;
      const g = { n: this.gateN - 1, d, tE, tB: this.timeAt(d + len), open: false, boomAt: Infinity };
      o.gate = o.twin.gate = g;
      this.gates.push(g);
      if (this.itemFrontier < Infinity || this.goal) { // 踏むための台は、いつも置く
        const pad = lane === 1 ? 1 + (this.gateN % 2) : 1;
        g.pad = o.tHit - (I.time * 0.8 - (o.tClear - o.tHit) / 2);
        this.items.push({ id: this.nextId++, type: 'jump', lane: pad, ta: g.pad, u: 0 });
      }
      return;
    }
  }
  /** いま、いちばん近い先の入口 */
  get next() { return this.gates.find((g) => g.tE > this.t); }

  smash(o) {
    super.smash(o);
    const g = o.gate;
    if (!g || g.open) return;
    g.open = true; g.boomAt = this.t + this.C.fly;
    o.smash.goal = g; // 絵：横へ飛ばず、入口の岩へ飛んでいく
    this.fill(g);
    for (let i = 0; i < 4; i++) this.coins.push({ id: this.nextId++, lane: 3, ta: g.tE - 0.42 + i * 0.1, u: 0 }); // 入口へ誘う
  }
  /** 中の岩と丸太。必ず1車線は空き、見えてから動いて間に合う */
  fill(g) {
    let a = 97 + g.n * 7919 + Math.round(g.tE * 1000);
    const rnd = () => ((a = (a * 16807) % 2147483647) / 2147483647);
    const { react, changeTime } = this.cfg, end = g.tE + (g.tB - g.tE) / this.C.ratio;
    g.end = end; g.list = []; g.coins = [];
    let free = 1;
    for (let t = g.tE + this.C.first; t < end - this.C.last; t += this.C.row) {
      const to = free === 1 ? (rnd() < 0.5 ? 0 : 2) : rnd() < 0.75 ? 1 : free;
      let placed = 0;
      for (const lane of [0, 1, 2].filter((l) => l !== to).sort((p, q) => (q === free) - (p === free))) { // いま走っている車線から塞ぐ
        const o = this.make(this.kind(rnd()), lane, t);
        o.cut = true;
        o.tSee = Math.max(g.tE, this.timeAtGap(o, this.C.see)); o.tKnow = onGrid(o.tSee + react);
        if (this.fair && !isFair(g.list, o, changeTime)) continue;
        g.list.push(o); placed++;
      }
      if (placed) free = to;
      for (let i = -1; i <= 1; i++) g.coins.push({ id: this.nextId++, lane: free, ta: t + i * 0.09, u: 0, cut: true });
    }
  }

  // --- 入る・抜ける ---
  steer(dir) {
    const g = this.next;
    if (!this.inside && dir > 0 && this.to === 2 && !this.changing && !this.over && !this.locked && g?.boom
      && this.t > g.tE - this.C.open[0] && this.t < g.tE - this.C.open[1]) {
      this.from = 2; this.to = 3; this.p = 0; this.buffer = 0; this.pending = [];
      this.taking = g;
      this.events.push({ type: 'take' });
      return;
    }
    super.steer(dir);
  }
  step(dt) {
    super.step(dt);
    if (this.over) return;
    if (this.taking) this.locked = true; // 入り始めたら戻れない
    for (const g of this.gates) if (!g.boom && this.t >= g.boomAt) { g.boom = this.t; this.events.push({ type: 'boom' }); }
    if (this.taking && this.t >= this.taking.tE) this.enter(this.taking);
    else if (this.inside && this.t >= this.inside.t1) this.leave();
  }
  enter(g) {
    this.taking = null;
    this.inside = { t0: this.t, t1: g.end, g };
    this.from = this.to = 1; this.p = 1; this.buffer = 0; this.locked = false; this.air = null; this.pending = [];
    const later = g.tB + this.C.after;
    this.obstacles = [...g.list, ...this.obstacles.filter((o) => o.tIn > later && !(o.twin && o.twin.tIn <= later))];
    this.coins = [...g.coins, ...this.coins.filter((c) => c.ta > later + 1)];
    this.items = this.items.filter((i) => i.ta > later + 0.5);
    this.events.push({ type: 'enter' });
  }
  leave() {
    const { g } = this.inside, skip = g.tB - this.t;
    this.inside = null; this.cuts = (this.cuts || 0) + 1;
    this.t = g.tB;
    this.dashUntil += skip; this.ramUntil += skip; this.safeFrom += skip;
    this.pending = [];
    this.obstacles = this.obstacles.filter((o) => !o.cut);
    this.coins = this.coins.filter((c) => !c.cut);
    this.leap(this.C.exit, this.C.exitY);
    this.award('cut', this.C.pts, { lane: 1 });
    this.events.push({ type: 'leave', saved: skip });
  }
}
