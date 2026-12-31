// 大波（夕焼けの海辺）：右の海から道に乗り上げ、こちらへ迫ってくる。画面のことは何も知らない。
//
// 2〜3枚が続けて来て、1枚ごとに違う車線が空く。サーファーは空いた車線の真上に乗り、抜けるたびに次の波へ飛び移る。
// 先読みには「空いた車線のほかの2車線がふさがる」「波が止まって初めて気づく」と伝える。
// ジャンプで越える・屋根を踏むように波に乗る・ダッシュやバリアで突き破る、はほかの障害物と同じ決まりで通る。
import { CFG } from './config.js';
import { Run } from './run.js';
import { isFair, onGrid } from './planner.js';

export const WAVE = {
  first: 9, every: [13, 18],     // 最初の時刻・次までの秒数
  before: 1.5, after: 1.7,       // 前後の車との間隔（秒）。波の向こうは見えないので、後ろを長めに空ける
  rise: 5, land: 2.7, lock: 1.65, // ぶつかる何秒前に：沖で立ち上がる・道に乗り上げる・止まる（空く車線が決まる）
  step: 1.35,                    // 次の波までの秒数。短いほど忙しい
  tubePts: 300,                  // 1枚くぐった点。組を全部くぐると、最後が2倍
};
const waveCfg = { ...CFG, types: { ...CFG.types, wave: { len: 4, u: -4, h: 2.7, bonus: 2 } } }; // CFG は変えない（ほかの街の記録が消えるため）

export class WaveRun extends Run {
  constructor(options = {}) { super({ ...options, cfg: waveCfg }); }

  planBeat() {
    this.waves ??= []; this.waveAt ??= WAVE.first; this.sets ??= 0;
    const { rand } = this, ta = this.frontier + WAVE.before, most = this.sets < 2 ? 2 + this.sets : 2 + Math.floor(rand() * 2); // 1回目は2枚、2回目は3枚
    if (this.frontier < this.waveAt || (this.goal && ta + (most - 1) * WAVE.step > this.goalT - 2.5)) return super.planBeat();
    const first = Math.floor(rand() * 3), turn = rand() < 0.5 ? 1 : 2, back = rand() < 0.35; // back = 3枚目で最初の車線へ戻る
    for (let n = most; n >= 2; n--) for (const f of [first, (first + 1) % 3, (first + 2) % 3]) for (const d of [turn, 3 - turn]) {
      const ways = [f, (f + d) % 3, back ? f : (f + 2 * d) % 3].slice(0, n);
      if (!this.addSet(ways, ta)) continue;
      this.sets++;
      this.frontier = ta + (n - 1) * WAVE.step + WAVE.after;
      this.waveAt = this.frontier + WAVE.every[0] + rand() * (WAVE.every[1] - WAVE.every[0]);
      return;
    }
    super.planBeat(); // 置けなければ、次の機会に
  }
  /** ways = 1枚ごとの、空く車線。隣り合う波は必ず違う。全部置けなければ、1枚も置かない */
  addSet(ways, ta0) {
    const set = { n: ways.length, waves: [], got: 0 }, all = [...this.obstacles];
    for (const [k, way] of ways.entries()) {
      const ta = ta0 + k * WAVE.step, list = [0, 1, 2].filter((l) => l !== way).map((lane) => this.make('wave', lane, ta)), [o] = list, prev = set.waves[k - 1];
      const w = { set, k, way, ta, list, o, rise: o.tHit - WAVE.rise, land: o.tHit - WAVE.land, lock: o.tHit - WAVE.lock, hit: o.tHit, clear: o.tClear, end: o.tOut };
      if (w.rise < Math.max(this.t, 0.5)) return false;
      for (const q of list) {
        q.wave = w;
        q.tSee = w.land; // 道の上にあるのは、乗り上げてから
        // 波が止まって初めて、どこが空くか分かる。2枚目からは、前の波を抜けて初めて見える
        q.tKnow = onGrid(Math.max(w.lock + this.cfg.react, prev ? prev.clear : 0));
        if (this.overlapsTraffic(q)) return false;
        if (this.fair && !isFair(all, q, this.cfg.changeTime)) return false;
        all.push(q);
      }
      set.waves.push(w);
    }
    for (const w of set.waves) { this.obstacles.push(...w.list); this.waves.push(w); }
    return true;
  }
  planCoins() { // コインで空く車線が先に分からないように、波のまわりは空ける
    super.planCoins();
    this.coins = this.coins.filter((c) => c.y || !this.waves?.some((w) => c.ta > w.set.waves[0].hit - 0.5 && c.ta < w.end + 0.1));
  }
  planItems() {
    super.planItems();
    this.items = this.items.filter((i) => i.type === 'jump' || !this.waves?.some((w) => i.ta > w.set.waves[0].hit - 0.5 && i.ta < w.end + 0.1));
  }
  smash(o) { // ダッシュやバリアで突き破ると、波ごと砕ける
    const w = o.wave;
    if (!w) return super.smash(o);
    if (w.burst) return;
    w.burst = this.t;
    for (const q of w.list) super.smash(q);
    this.events.push({ type: 'burst', lane: o.lane });
  }
  step(dt) {
    super.step(dt);
    const { t } = this;
    for (const w of this.waves) {
      if (!w.k && !w.seen && t >= w.rise + 0.8) { w.seen = true; this.events.push({ type: 'wave', n: w.set.n }); }
      if (!w.landed && t >= w.land) { w.landed = true; this.events.push({ type: 'surge' }); }
      if (!w.locked && t >= w.lock) { w.locked = true; this.events.push({ type: 'tube', lane: w.way, k: w.k }); }
      if (!w.passed && !this.over && t >= (w.hit + w.clear) / 2) {
        w.passed = true;
        if (!w.burst && !this.safe && this.y < 1.6 && Math.abs(this.x - this.laneX(w.way)) < this.cfg.laneW / 2) {
          const all = ++w.set.got === w.set.n;
          this.award('through', WAVE.tubePts * (all ? 2 : 1), { lane: w.way });
          this.events.at(-1).all = all ? w.set.n : 0;
        }
        this.events.push({ type: 'crest' });
      }
    }
    if (this.waves[0]?.end < t - 3) this.waves.shift();
  }
}
