// 川くだり：車は船になる。魚が飛んできて、避けても水しぶきがかかる。右の渦へ入ると船が潜水艦に変わり、海の中を通る近道になる。
// 画面のことは何も知らない。時計の扱い（近道の中でも同じ速さで進み、出るときに飛ばす）は shortcut-run.js のまま。
//
// 魚の群れ（set）は、飛んでくる波（beat）が何回か続く。1つの波は1〜2車線をふさぎ、少なくとも1車線は空く。
//   salmon … サケ。前から弧を描いて飛んできて、車線の水面の「的」へ落ちる
//   flyer  … トビウオの群れ。水面すれすれをまっすぐ飛んでくる。速い
//   namazu … 川のヌシ、大ナマズ。2車線の真下から飛び出して、腹から落ちる
// 先に水面に印（mark）が出て、land で水から飛び出す。D（＝ta に船が居る所）へ落ちる。となりの車線なら水しぶきをかぶる（wet）。
import { CFG } from './config.js';
import { Run } from './run.js';
import { ShortcutRun } from './shortcut-run.js';
import { isFair, onGrid } from './planner.js';

export const FISH = {
  first: 3.5, every: [2.6, 5],   // 最初の群れ・次までの秒数
  before: 1.5, after: 1.2,       // 前後の物との間隔（秒）
  mark: 2.1, land: 0.95,         // ぶつかる何秒前に：水面に印が出る・飛び出す
  step: { salmon: 1.05, flyer: 1.05, namazu: 1.45 }, // 次の波までの秒数（ヌシは端から端まで移るので長い）
  n: { salmon: [3, 4], flyer: [2, 4], namazu: [2, 3] },
  two: { salmon: 0.6, flyer: 0.75, namazu: 1 }, // 2車線をふさぐ割合
  wet: { salmon: 0.7, flyer: 0.45, namazu: 1 }, dry: 2.2, // かぶる水の量・乾くまでの秒数
  order: ['salmon', 'flyer', 'namazu', 'salmon'],
  pts: 150,
};
export const DIVE = {
  ratio: 2.1,         // 川を行くより何倍早いか
  come: 5,            // 入れる何秒前に、渦が巻き始めるか
  quiet: [2.6, 0.4],  // 入口の前後で、ほかの物を置かない秒数
  open: [1.7, 0.4],   // 右の渦へ入れる時間（入口の何秒前から何秒前まで）
  mouth: 8.4, deep: 3.2, // 渦の中心（川の中心から右へ m）と、吸い込まれる深さ
  see: 110, first: 1.25, row: 0.76, last: 0.75, // 海の中の物：見える距離・最初まで・間隔・出口の手前の空き（秒）
  after: 3.5,         // 出たあと、ほかの物が来ない秒数
  exit: { time: 1.25, h: 3.6 }, exitY: -2, // 水の中から、ざばっと飛び出す
  pts: 800,
};
/** 渦の場所：間隔（景色の1周 480 の倍数）・最初・飛ばす長さ（m） */
export const WHIRL = { every: 1440, at: 410, len: 300, river: true };
const TYPES = {
  salmon: { len: 2.6, u: -9, h: 1.7 }, flyer: { len: 3, u: -16, h: 1.4 }, namazu: { len: 3.6, u: 0, h: 2.0 },
  jelly: { len: 1.8, u: 0, h: 1.9 }, urchin: { len: 1.9, u: 0, h: 1.5 }, tako: { len: 1.6, u: 0, h: 1.8 }, // 海の中：クラゲ・大ウニ・タコの足
};
const riverCfg = { ...CFG, planTime: 0.22, types: { ...CFG.types, ...TYPES } }; // CFG は変えない（ほかの街の記録が消えるため）
const smooth = (k) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };

export class RiverRun extends ShortcutRun {
  constructor(options) { super({ gate: WHIRL, ...options, cfg: riverCfg }); }
  get C() { return DIVE; }
  kind(r) { return r < 0.4 ? 'jelly' : r < 0.7 ? 'urchin' : 'tako'; }

  planBeat() {
    this.gates ??= []; this.gateN ??= 0; this.sets ??= []; this.setN ??= 0; this.fishAt ??= FISH.first;
    const { every, at, len } = this.gate, d = at + every * this.gateN, more = !(this.goal && d + len > this.goal - 5);
    const tE = more ? this.timeAt(d) : Infinity;
    if (this.frontier >= tE - DIVE.quiet[0]) {
      this.gateN++;
      this.frontier = Math.max(this.frontier, tE + DIVE.quiet[1]);
      const g = { n: this.gateN - 1, d, len, tE, tB: this.timeAt(d + len), open: true, boomAt: tE - DIVE.come };
      this.fill(g);
      this.gates.push(g);
      return;
    }
    if (this.frontier >= this.fishAt && this.planFish(tE - DIVE.quiet[0])) return;
    Run.prototype.planBeat.call(this);
  }
  planFish(until) {
    const { rand } = this, kind = FISH.order[this.setN % FISH.order.length], [a, b] = FISH.n[kind], ta = this.frontier + FISH.before;
    for (let n = a + Math.floor(rand() * (b - a + 1)); n >= 2; n--) {
      const end = ta + (n - 1) * FISH.step[kind];
      if (end + 0.6 > until || (this.goal && end > this.goalT - 2.5)) continue;
      for (let k = 0; k < 6; k++) if (this.addFish(kind, n, ta)) {
        this.setN++;
        this.frontier = end + FISH.after;
        this.fishAt = this.frontier + FISH.every[0] + rand() * (FISH.every[1] - FISH.every[0]);
        return true;
      }
    }
    this.setN++; // 置けなければ、次は別の魚
    return false;
  }
  /** n 回の波を置く。全部置けなければ、1つも置かない */
  addFish(kind, n, ta0) {
    const { rand } = this, set = { kind, n, beats: [], hurt: false }, all = [...this.obstacles];
    let last = -1; // 前の波で空いた車線。同じ所に居続けると当たるようにする
    for (let k = 0; k < n; k++) {
      const ta = ta0 + k * FISH.step[kind], hit = last >= 0 ? last : Math.floor(rand() * 3);
      const free2 = (hit + 1 + Math.floor(rand() * 2)) % 3; // 2車線のとき、もう1つの車線
      let lanes = rand() < FISH.two[kind] ? [hit, free2] : [hit];
      if (kind === 'namazu') lanes = hit === 1 ? (rand() < 0.5 ? [0, 1] : [1, 2]) : hit === 0 ? [0, 1] : [1, 2]; // 1匹で、となり合う2車線
      const list = lanes.sort().map((lane) => this.make(kind, lane, ta)), hitAt = Math.min(...list.map((o) => o.tHit));
      const free = [0, 1, 2].filter((l) => !lanes.includes(l));
      const beat = { set, k, kind, ta, D: this.dist(ta), list, side: rand() < 0.5 ? -1 : 1, free, mark: hitAt - FISH.mark, land: hitAt - FISH.land, end: Math.max(...list.map((o) => o.tClear)) };
      if (beat.mark < Math.max(this.t, 0.5)) return false;
      for (const o of list) {
        o.beat = beat;
        o.tSee = beat.land;                        // 水の上に居るのは、飛び出してから
        o.tKnow = onGrid(beat.mark + this.cfg.react);
        if (this.overlapsTraffic(o) || (this.fair && !isFair(all, o, this.planTime))) return false;
        all.push(o);
      }
      last = free[Math.floor(rand() * free.length)];
      set.beats.push(beat);
    }
    set.start = set.beats[0].mark - 0.7;
    for (const b of set.beats) this.obstacles.push(...b.list);
    this.sets.push(set);
    return true;
  }

  // --- 渦から海の中へ ---
  steer(dir) {
    const was = this.taking, y = this.y;
    super.steer(dir);
    if (this.taking && !was) { this.leapAt = this.t; this.leapY = y; this.air = null; }
  }
  /** 渦へ吸い込まれる間。0〜1 */
  get leaping() { return Math.min(1, (this.t - this.leapAt) / (this.taking.tE - this.leapAt)); }
  get x() { return this.taking ? this.laneX(2) + (DIVE.mouth - this.laneX(2)) * smooth(this.leaping / 0.75) : super.x; }
  get y() {
    if (!this.taking) return super.y;
    const s = this.leaping;
    return this.leapY * (1 - s) + 2.4 * s * (1 - s) - DIVE.deep * s ** 3;
  }
  enter(g) {
    const later = g.tB + DIVE.after, gone = new Set(this.sets.filter((s) => s.start <= later)); // 途中から始まる群れは、まるごと外す
    super.enter(g);
    this.obstacles = this.obstacles.filter((o) => !gone.has(o.beat?.set));
    this.sets = this.sets.filter((s) => !gone.has(s));
    this.wet = null;
  }
  leave() { super.leave(); this.splash(1, 0); }
  /** 水しぶきをかぶる。k = 量、side = 来る側（0 は正面） */
  splash(k, side) {
    const left = this.wetness;
    this.wet = { t: this.t, k: Math.min(1, Math.max(k, left + k * 0.4)), side, n: (this.wet?.n || 0) + 1 };
    this.events.push({ type: 'wet', k, side });
  }
  /** いま画面に残っている水。0〜1 */
  get wetness() { return this.wet ? this.wet.k * Math.max(0, 1 - (this.t - this.wet.t) / FISH.dry) : 0; }

  step(dt) {
    super.step(dt);
    const { t } = this;
    if (this.inside || this.over) return;
    for (const s of this.sets) {
      if (!s.told && t >= s.start) { s.told = true; this.events.push({ type: 'fish', kind: s.kind, n: s.n }); }
      if (this.safe && t > s.beats[0].ta - 0.5 && t < s.beats.at(-1).end) s.hurt = true;
      for (const b of s.beats) {
        if (!b.marked && t >= b.mark) { b.marked = true; this.events.push({ type: 'mark', kind: b.kind }); }
        if (!b.out && t >= b.land) { b.out = true; this.events.push({ type: 'fly', kind: b.kind, k: b.k }); }
        if (!b.down && t >= b.end) { // 落ちた。近くに居れば、水しぶきをかぶる
          b.down = true;
          const near = b.list.map((o) => this.laneX(o.lane) - this.x).sort((p, q) => Math.abs(p) - Math.abs(q))[0];
          this.events.push({ type: 'plop', kind: b.kind });
          if (!this.taking && Math.abs(near) < this.cfg.laneW * 1.4 && this.y < 2.6) this.splash(FISH.wet[b.kind], Math.sign(near));
        }
      }
      if (!s.done && t >= s.beats.at(-1).end) {
        s.done = true;
        if (!s.hurt) { this.award('survive', FISH.pts * s.n, { lane: 1 }); Object.assign(this.events.at(-1), { kind: s.kind }); }
      }
    }
    if (this.sets[0]?.beats.at(-1).end < t - 3) this.sets.shift();
  }
}
