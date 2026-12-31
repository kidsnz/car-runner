// 飛行機の近道（雲の上）：右の雲の中から巨大な旅客機が追いついてくる。右端からもう一度右で背中へ飛び移り、
// 尾から機首まで走って、先の道へ飛び降りる。飛行機も前へ飛んでいるので、道を走るより早い。画面のことは何も知らない。
// 時計の扱い（中でも同じ速さで進み、降りるときに飛ばす）は shortcut-run.js のまま。
import { CFG } from './config.js';
import { Run } from './run.js';
import { ShortcutRun } from './shortcut-run.js';

export const FLY = {
  ratio: 1.5,         // 道を走るより何倍早いか
  come: 5,            // 飛び移る何秒前に、雲の下から現れるか
  quiet: [2.6, 0.4],  // 飛び移る前後で、ほかの車を置かない秒数
  open: [1.7, 0.4],   // 右へ飛び移れる時間（何秒前から何秒前まで）
  mouth: 16, deck: 4.2, // 背中の中心（道の中心から右へ m）と、道から背中までの高さ
  lift: 28,           // いちばん高い所
  see: 130, first: 1.25, row: 0.78, last: 0.75, // 背中の上の物：先が見える距離・最初まで・間隔・機首の手前の空き（秒）
  after: 4,           // 降りたあと、ほかの車が来ない秒数
  exit: { time: 1.25, h: 2.4 }, exitY: 4, // 機首から飛び降りる
  pts: 800,
};
/** 飛行機が来る場所：間隔・最初・飛ばす長さ（m） */
export const PLANE = { every: 960, at: 230, len: 300, plane: true };
const TYPES = { lamp: { len: 1.5, u: 0, h: 1.05 }, fin: { len: 1.9, u: 0, h: 1.6 }, bags: { len: 1.8, u: 0, h: 1.3 } };
const flyCfg = { ...CFG, types: { ...CFG.types, ...TYPES } }; // CFG は変えない（ほかの街の記録が消えるため）
const smooth = (k) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };

export class PlaneRun extends ShortcutRun {
  constructor(options) { super({ ...options, cfg: flyCfg }); }
  get C() { return FLY; }
  kind(r) { return r < 0.4 ? 'bags' : r < 0.7 ? 'lamp' : 'fin'; }

  planBeat() {
    this.gates ??= []; this.gateN ??= 0;
    const { every, at, len } = this.gate, d = at + every * this.gateN, road = () => Run.prototype.planBeat.call(this);
    if (this.goal && d + len > this.goal - 5) return road();
    const tE = this.timeAt(d);
    if (this.frontier < tE - FLY.quiet[0]) return road();
    this.gateN++;
    this.frontier = tE + FLY.quiet[1];
    const g = { n: this.gateN - 1, d, len, tE, tB: this.timeAt(d + len), open: true, boomAt: tE - FLY.come };
    this.fill(g);
    g.deck = this.dist(g.end) - this.dist(tE); // 背中の長さ
    this.gates.push(g);
  }
  steer(dir) {
    const was = this.taking, y = this.y;
    super.steer(dir);
    if (this.taking && !was) { this.leapAt = this.t; this.leapY = y; this.air = null; }
  }
  /** 飛び移る間の弧。0〜1 */
  get leaping() { return (this.t - this.leapAt) / (this.taking.tE - this.leapAt); }
  get x() {
    if (!this.taking) return super.x;
    return this.laneX(2) + (FLY.mouth - this.laneX(2)) * smooth(this.leaping);
  }
  get y() {
    if (!this.taking) return super.y;
    const s = Math.min(1, this.leaping);
    return this.leapY + (FLY.deck - this.leapY) * s + 4 * 2.2 * s * (1 - s);
  }
  /** 絵のための、道の上の位置（m）。背中を走る間も途切れず進む */
  get roadDist() {
    const i = this.inside;
    return i ? i.g.d + this.insideDist * (i.g.len / i.g.deck) : this.dist();
  }
}
