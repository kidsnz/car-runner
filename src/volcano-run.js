// 火山の中：噴火のたびに、噴石とマグマが道へ降ってくる。画面のことは何も知らない。
//
// 1回の噴火（set）は、降ってくる波（beat）が何回か続く。1つの波は1〜2車線をふさぎ、少なくとも1車線は空く。
//   bomb  … 噴石。1車線に落ちて、岩が道に残る
//   magma … マグマの塊。1車線に落ちて、長い溜まりになる
//   flow  … 横の岩の割れ目から、端の1〜2車線へ流れ込む（side = -1 左から・+1 右から）
// 落ちる場所には、先に印が出る。先読みには「印が出て初めて気づく」と伝える。どれも飛び越えられる高さ。
import { CFG } from './config.js';
import { Run } from './run.js';
import { isFair, onGrid } from './planner.js';

export const LAVA = {
  first: 8, every: [8, 12],      // 最初の噴火・次までの秒数
  before: 1.7, after: 1.3,       // 前後の物との間隔（秒）
  mark: 2.3, land: 0.95,         // ぶつかる何秒前に：印が出る・落ちる
  step: 1.05,                    // 次の波までの秒数。短いほど忙しい
  beats: [2, 3], big: [4, 5],    // 波の数：ふだん・大噴火（3回に1回）
  two: 0.6,                      // 2車線をふさぐ割合
  pts: 150,                      // 生き抜いた点（波1回ぶん）
};
const TYPES = {
  bomb: { len: 2.8, u: 0, h: 1.8 },
  magma: { len: 7, u: 0, h: 0.6 },
  flow: { len: 5, u: 0, h: 0.7 },
};
const lavaCfg = { ...CFG, types: { ...CFG.types, ...TYPES } }; // CFG は変えない（ほかの街の記録が消えるため）

export class VolcanoRun extends Run {
  constructor(options = {}) { super({ ...options, cfg: lavaCfg }); }

  planBeat() {
    this.sets ??= []; this.lavaAt ??= LAVA.first; this.setCount ??= 0;
    const { rand } = this, ta = this.frontier + LAVA.before;
    if (this.frontier < this.lavaAt) return super.planBeat();
    const big = this.setCount % 3 === 2, [a, b] = big ? LAVA.big : LAVA.beats;
    let n = a + Math.floor(rand() * (b - a + 1));
    for (; n >= 2; n--) {
      if (this.goal && ta + (n - 1) * LAVA.step > this.goalT - 2.5) continue;
      for (let tries = 0; tries < 6; tries++) if (this.addSet(n, ta, big)) {
        this.setCount++;
        this.frontier = ta + (n - 1) * LAVA.step + LAVA.after;
        this.lavaAt = this.frontier + LAVA.every[0] + rand() * (LAVA.every[1] - LAVA.every[0]);
        return;
      }
    }
    super.planBeat(); // 置けなければ、次の機会に
  }
  /** n 回の波を置く。全部置けなければ、1つも置かない */
  addSet(n, ta0, big) {
    const { rand } = this, set = { big, n, beats: [], hurt: false }, all = [...this.obstacles];
    let last = -1; // 前の波で空いた車線。同じ所に居続けると当たるようにする
    for (let k = 0; k < n; k++) {
      const ta = ta0 + k * LAVA.step, two = rand() < LAVA.two, r = rand();
      let lanes, kind = r < 0.55 ? 'bomb' : r < 0.8 ? 'magma' : 'flow', side = rand() < 0.5 ? -1 : 1;
      if (kind === 'flow') { // 端から1〜2車線。前に空いていた車線をふさぐ側から
        if (last >= 0 && last !== 1) side = last - 1;
        lanes = side < 0 ? [0, 1] : [2, 1];
        if (!two && last !== 1) lanes = lanes.slice(0, 1);
      } else {
        const hit = last >= 0 ? last : Math.floor(rand() * 3), next = (hit + 1 + Math.floor(rand() * 2)) % 3;
        lanes = two ? [hit, next] : [hit];
      }
      const list = lanes.map((lane) => this.make(kind, lane, ta + (kind === 'flow' ? 0 : (rand() - 0.5) * 0.12)));
      const beat = { set, k, kind, side, ta, list, mark: Math.min(...list.map((o) => o.tHit)) - LAVA.mark, end: Math.max(...list.map((o) => o.tClear)) };
      if (beat.mark < Math.max(this.t, 0.5)) return false;
      for (const o of list) {
        o.beat = beat;
        o.fall = { mark: o.tHit - LAVA.mark, land: o.tHit - LAVA.land }; // 絵：印が出る時刻・落ちる時刻
        o.tSee = o.fall.land;                             // 道の上にあるのは、落ちてから
        o.tKnow = onGrid(o.fall.mark + this.cfg.react);
        if (this.overlapsTraffic(o)) return false;
        if (this.fair && !isFair(all, o, this.cfg.changeTime)) return false;
        all.push(o);
      }
      const free = [0, 1, 2].filter((l) => !lanes.includes(l));
      last = free[Math.floor(rand() * free.length)];
      set.beats.push(beat);
    }
    set.start = set.beats[0].mark - 0.9; // 山が唸り、噴き上がる時刻
    for (const b of set.beats) this.obstacles.push(...b.list);
    this.sets.push(set);
    return true;
  }
  step(dt) {
    super.step(dt);
    const { t } = this;
    if (this.safe) for (const s of this.sets) if (t > s.beats[0].ta - 0.5 && t < s.beats.at(-1).end) s.hurt = true;
    for (const s of this.sets) {
      if (!s.told && t >= s.start) { s.told = true; this.events.push({ type: 'erupt', big: s.big, n: s.n }); }
      for (const b of s.beats) for (const o of b.list) {
        if (!o.marked && t >= o.fall.mark) { o.marked = true; if (o === b.list[0]) this.events.push({ type: 'mark', kind: b.kind }); }
        if (!o.landed && t >= o.fall.land) { o.landed = true; if (o === b.list[0]) this.events.push({ type: 'lava', kind: b.kind, lane: o.lane, two: b.list.length > 1 }); }
      }
      if (!s.done && !this.over && t >= s.beats.at(-1).end) {
        s.done = true;
        if (!s.hurt) { this.award('survive', LAVA.pts * s.n, { lane: 1 }); this.events.at(-1).big = s.big; }
      }
    }
    if (this.sets[0]?.beats.at(-1).end < t - 3) this.sets.shift();
  }
}
