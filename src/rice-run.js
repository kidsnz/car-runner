// チャーハン封鎖（チャイナタウン）：巨大な中華鍋からチャーハンが飛んできて、道をふさぐ。画面のことは何も知らない。
//
// full：3車線を全部ふさぐ。1車線だけにジャンプ台があり、そこからだけ越えられる。
//   先読みは車線の空きしか見ないので「台のある車線は通れる」「ほかの車線は、台の時刻からふさがる」と伝える。
//   台に乗れば必ず飛び越え、乗れなければ必ず当たるので、これで本当の逃げ道と一致する。
// open：2車線をふさぎ、1車線が空く。
import { CFG } from './config.js';
import { Run } from './run.js';
import { isFair, onGrid } from './planner.js';

export const RICE = {
  first: 9, every: [12, 17],    // 最初の時刻・次までの秒数
  full: 0.7,                    // 全部ふさぐ割合（1回目は必ず）
  before: 1.5, after: 1.0,      // 前後の車との間隔（秒）
  toss: 2.2, land: 1.05,        // ぶつかる何秒前に鍋があおり、何秒前に道へ落ちるか
  lead: 0.42,                   // 台を山のどれだけ手前に置くか
};
/**
 * 小籠包爆弾：歩道の料理人が横から投げてきて、自分の車を追う。当たるとスープで画面が少し見えなくなる（事故にはならない）。
 * 照準は lock 秒前に止まるので、そのあと車線を移るか、飛んでいればかわせる。バリアは身代わりになり、ダッシュ中は効かない。
 * 山の時刻から決めて乱数を使わないので、コースの並びは変わらない。
 */
export const BAO = {
  gap: [4.0, 5.2],              // 前のチャーハンの何秒後に当たるか（見えない間に、次の封鎖が来ない所）
  fly: 1.45, lock: 0.5,         // 飛んでくる時間・照準が止まってから当たるまで
  blind: 3.6, wipe: 3,          // 見えにくい時間・ダッシュ中に早く消える倍率
  pts: 200,                     // かわした点
};
const riceCfg = { ...CFG, types: { ...CFG.types, rice: { len: 4.4, u: 0, h: 1.5, bonus: 2 } } }; // CFG は変えない（ほかの街の記録が消えるため）

export class RiceRun extends Run {
  constructor(options = {}) { super({ ...options, cfg: riceCfg }); }

  planBeat() {
    this.walls ??= []; this.riceAt ??= RICE.first;
    if (this.frontier < this.riceAt || (this.goal && this.frontier + RICE.before > this.goalT - 2.5)) return super.planBeat();
    const { rand } = this, ta = this.frontier + RICE.before;
    const full = !this.walls.length || rand() < RICE.full, first = Math.floor(rand() * 3);
    for (const way of [first, (first + 1) % 3, (first + 2) % 3]) if (this.addWall(way, ta, full)) {
      this.frontier = ta + RICE.after;
      this.riceAt = ta + RICE.every[0] + rand() * (RICE.every[1] - RICE.every[0]);
      return;
    }
    super.planBeat(); // 置けなければ、次の機会に
  }
  /** way = 通れる車線 */
  addWall(way, ta, full) {
    const w = { full, way, ta, list: [] };
    for (const lane of [0, 1, 2]) {
      if (!full && lane === way) continue;
      const o = this.make('rice', lane, ta);
      w.toss = o.tHit - RICE.toss; w.land = o.tHit - RICE.land; w.pad = o.tHit - RICE.lead; w.end = o.tOut;
      o.wall = w;
      o.tSee = w.land;                                  // 道の上にあるのは、落ちてから
      o.tKnow = onGrid(w.toss + this.cfg.react);        // 鍋があおって初めて気づく
      if (lane === way) o.tIn = o.tOut = -1;            // 台で越えられる
      else if (full) o.tIn = Math.min(o.tIn, w.pad);
      w.list.push(o);
    }
    if (w.toss < Math.max(this.t, 0.5)) return false;
    if (w.list.some((o) => this.overlapsTraffic(o))) return false;
    if (full && this.items.some((i) => i.lane === way && i.ta > w.pad - 1.6 && i.ta < w.end)) return false; // 別の台で飛んで、台を越してしまわないように
    if (this.fair) for (let i = 0, on = this.obstacles; i < w.list.length; i++) {
      const o = w.list[i];
      if (o.tOut < 0) continue;
      if (!isFair(on, o, this.cfg.changeTime)) return false;
      on = [...on, o];
    }
    this.obstacles.push(...w.list);
    this.walls.push(w);
    const at = ta + BAO.gap[0] + ((Math.round(ta * 1000) % 97) / 97) * (BAO.gap[1] - BAO.gap[0]);
    if (!this.goal || at + 1 < this.goalT) (this.baos ??= []).push({ at, t0: at - BAO.fly, lockAt: at - BAO.lock, side: way === 0 ? 1 : -1, lane: null });
    if (full) {
      const { time, h } = this.cfg.item.jump;
      this.items.push({ id: this.nextId++, type: 'jump', lane: way, ta: w.pad, u: 0, wall: w });
      for (let i = 0; i < 5; i++) {
        const s = 0.22 + i * 0.14;
        this.coins.push({ id: this.nextId++, lane: way, ta: w.pad + s * time, u: 0, y: 4 * h * s * (1 - s) });
      }
    }
    return true;
  }
  // 台の車線は空いて見えるので、山に埋まるコインと、台のじゃまになるアイテムを抜く
  planCoins() {
    super.planCoins();
    this.coins = this.coins.filter((c) => c.y || !this.walls?.some((w) => w.full && c.ta > w.pad - 0.1 && c.ta < w.end));
  }
  planItems() {
    super.planItems();
    this.items = this.items.filter((i) => i.wall || !this.walls?.some((w) => w.full && i.ta > w.pad - 1.6 && i.ta < w.end));
  }
  /** 台を過ぎてから山を抜けるまでは、どこにも降ろさない */
  canStand() {
    if (this.walls.some((w) => w.full && !w.burst && this.t > w.pad - 0.06 && this.t < w.end)) return false;
    return super.canStand();
  }
  smash(o) { // ダッシュやバリアで突き破ると、山ごと飛び散る
    const w = o.wall;
    if (!w) return super.smash(o);
    if (w.burst) return;
    w.burst = this.t;
    for (const q of w.list) super.smash(q);
    this.events.push({ type: 'burst', lane: o.lane });
  }
  /** 画面の見えにくさ 1 → 0 */
  get soup() { return this.soupLeft > 0 ? this.soupLeft / BAO.blind : 0; }
  stepBao(dt) {
    if (this.soupLeft > 0) this.soupLeft -= dt * (this.dashing ? BAO.wipe : 1);
    for (const b of this.baos || []) {
      if (!b.seen && this.t >= b.t0) { b.seen = true; this.events.push({ type: 'bao' }); }
      if (b.lane === null && this.t >= b.lockAt) { b.lane = this.to; this.events.push({ type: 'lock' }); }
      if (b.done || this.t < b.at) continue;
      b.done = this.t;
      const lane = b.lane;
      if (Math.abs(this.x - this.laneX(lane)) > this.cfg.laneW / 2 || this.y > 1.6) { b.miss = true; this.award('dodge', BAO.pts, { lane }); }
      else if (this.dashing) { b.miss = true; this.events.push({ type: 'baoOff' }); }
      else if (this.shield) { b.miss = true; this.shield = false; this.events.push({ type: 'guard' }); }
      else { this.soupLeft = BAO.blind; this.soups = (this.soups || 0) + 1; this.events.push({ type: 'soup' }); }
    }
    if (this.baos?.[0]?.done < this.t - 2) this.baos.shift();
  }
  step(dt) {
    super.step(dt);
    if (!this.over) this.stepBao(dt);
    for (const w of this.walls) {
      if (!w.tossed && this.t >= w.toss) { w.tossed = true; this.events.push({ type: 'toss', full: w.full }); }
      if (!w.landed && this.t >= w.land) { w.landed = true; this.events.push({ type: 'splat' }); }
    }
    if (this.walls[0]?.end < this.t - 2) this.walls.shift();
  }
}
