// スマホの中：動画を見ている人がスワイプすると、場所（動画）がまるごと変わる。画面のことは何も知らない。
//
// clips[n] = n 本目の動画 { at: 始まる時刻, place: 場所の番号, next: 次のスワイプの時刻 }。物はどれか1本の動画に属し、その動画の間だけ見える。
// 切り替わった直後の物は「切り替わって初めて気づく」として逃げ道を確かめる（tKnow）。
// 広告：2車線をふさぎ、残る1車線が「スキップ」。
import { CFG } from './config.js';
import { Run } from './run.js';
import { isFair, onGrid } from './planner.js';

export const TUBE = {
  places: 5,                 // 場所の数（tube-view.js の PLACES と同じ並び）
  first: 10, every: [10.5, 13.5], // 最初のスワイプ・次までの秒数
  quiet: [1.1, 2.5],         // スワイプの前後で、物を置かない秒数
  swipe: 0.55, seen: 0.35,   // 画面が流れる秒数・次の動画が見える（とみなす）まで
  ad: [4.6, 6.4], before: 1.4, after: 0.8, // 動画の何秒後に広告が来るか・広告の前後の間隔
  open: 1.0,                 // スキップの幕が開く（通り抜ける何秒前か）。車線は初めから見えている
  skipPts: 200,
};
const tubeCfg = { ...CFG, types: { ...CFG.types, ad: { len: 1.2, u: 0, h: 2.4 } } }; // CFG は変えない（ほかの街の記録が消えるため）

export class TubeRun extends Run {
  constructor(options = {}) { super({ ...options, cfg: tubeCfg }); }

  /** 時刻 ta の物が属する動画 */
  clipAt(ta) { let c = this.clips[0]; for (const q of this.clips) if (q.at <= ta) c = q; return c; }
  get clip() { return this.clipAt(this.t); }
  /** 絵：いま見せている動画（look。省略すると今の動画）に属さない物は描かない */
  offScreen(ta) { return this.clipAt(ta).n !== (this.look ?? this.clip.n); }

  planBeat() {
    const { rand } = this, T = TUBE;
    if (!this.clips) { this.clips = [{ n: 0, at: -1, place: 0, next: Infinity }]; this.ads = []; this.swipeAt = T.first; this.adAt = Infinity; this.deck = []; }
    if (this.frontier >= this.swipeAt - T.quiet[0] && !(this.goal && this.frontier > this.goalT - 6)) {
      const last = this.clips.at(-1), at = this.frontier + T.quiet[0];
      if (!this.deck.length) { // 5本を混ぜて1周ずつ。同じ場所は続かない
        this.deck = Array.from({ length: T.places }, (_, i) => i);
        for (let i = T.places - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [this.deck[i], this.deck[j]] = [this.deck[j], this.deck[i]]; }
        if (last.n === 0) this.deck = this.deck.filter((p) => p !== 0);
        if (this.deck.at(-1) === last.place) this.deck.unshift(this.deck.pop());
      }
      last.next = at;
      this.clips.push({ n: last.n + 1, at, place: this.deck.pop(), next: Infinity });
      this.frontier = at + T.quiet[1];
      this.swipeAt = at + T.every[0] + rand() * (T.every[1] - T.every[0]);
      this.adAt = at + T.ad[0] + rand() * (T.ad[1] - T.ad[0]);
      return;
    }
    if (this.frontier >= this.adAt && !(this.goal && this.frontier > this.goalT - 5)) {
      const ta = this.frontier + T.before, first = Math.floor(rand() * 3);
      for (const way of [first, (first + 1) % 3, (first + 2) % 3]) if (this.addAd(way, ta)) { this.frontier = ta + T.after; this.adAt = Infinity; return; }
    }
    super.planBeat();
  }
  /** way = スキップの車線 */
  addAd(way, ta) {
    const list = [0, 1, 2].filter((l) => l !== way).map((l) => this.make('ad', l, ta));
    if (list.some((o) => o.tSee < this.t && this.t > 0) || list.some((o) => this.overlapsTraffic(o))) return false;
    if (this.fair && !(isFair(this.obstacles, list[0], this.cfg.changeTime) && isFair([...this.obstacles, list[0]], list[1], this.cfg.changeTime))) return false;
    const ad = { n: this.ads.length, way, ta, list };
    for (const o of list) o.ad = ad;
    this.obstacles.push(...list); this.ads.push(ad);
    return true;
  }
  make(type, lane, ta) {
    const o = super.make(type, lane, ta), c = this.clipAt(ta);
    if (c.n) o.tKnow = Math.max(o.tKnow, onGrid(c.at + TUBE.seen + this.cfg.react));
    return o;
  }
  addMonster(lane, ta, swerve = false) { // 切り替わってすぐの敵は、ずれてこない
    return super.addMonster(lane, ta, swerve && ta - this.cfg.monster.warn - 0.6 > this.clipAt(ta).at + TUBE.seen);
  }
  overlapsTraffic(c) { // 別の動画の物とは、重なって見えることがない
    const all = this.obstacles, n = this.clipAt(c.ta).n;
    this.obstacles = all.filter((o) => this.clipAt(o.ta).n === n);
    const hit = super.overlapsTraffic(c);
    this.obstacles = all;
    return hit;
  }
  step(dt) {
    const n = this.clip.n;
    super.step(dt);
    if (this.over) return;
    if (this.clip.n !== n) this.events.push({ type: 'swipe', clip: this.clip });
    for (const ad of this.ads) {
      if (!ad.told && this.t > ad.ta - 2.6) { ad.told = true; this.events.push({ type: 'ad', ad }); }
      if (!ad.done && this.t >= ad.ta) {
        ad.done = true;
        if (Math.abs(this.x - this.laneX(ad.way)) < this.cfg.laneW / 2 && this.y < 2) this.award('skip', TUBE.skipPts, { lane: ad.way });
      }
    }
  }
}
