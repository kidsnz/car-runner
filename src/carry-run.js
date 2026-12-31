// ユニコーンの空の旅（雲の上）：雲の道が途切れる所へ4頭が来て、車を吊って飛び、次の雲へ降ろす。画面のことは何も知らない。
// 運ばれる間も時計と距離はそのまま進む。左右には動けて、空のコインを取れる。ほかの車は来ない。
// コインの列の先に虹色の種がある。取ると下から虹が木のように生え、車はその上に降りて、加速しながら次の雲まで走る。
import { PLANE, PlaneRun } from './plane-run.js';

export const CARRY = {
  every: 960, at: 720, len: 240, // 道が途切れる間隔・最初・長さ（m）。景色をまとめる長さ 60 の倍数にする。飛行機（230〜530）とは交互
  before: 26, beyond: 14, // 途切れる何 m 手前で持ち上げ、渡ってから何 m 先で降ろすか
  come: 3,                // 持ち上げる何秒前に飛んでくるか
  quiet: 1.2, after: 2.6, // 持ち上げる前・降りたあと、ほかの車を置かない秒数
  h: 5.2, up: 1.4, down: 1.3, // 高さ（m）と、上がる・下りる秒数
  seedAt: [2.1, 3.25],    // 持ち上げてから何秒後に種があるか（2回）。種のあと 2.6 秒は走れる時だけ置く
  grow: 0.8, base: 4.2, arch: 8, seedPts: 500, // 種から虹に降りるまでの秒数・虹の始まりの高さ・山の高さ（m）・点
  moods: 3,               // 雲の色あいの数（stages/sky.js の moods）
};
/** 雲の上で起きること：飛行機の近道とユニコーン */
export const SKY = { ...PLANE, carry: true };
const smooth = (k) => { const c = Math.min(1, Math.max(0, k)); return c * c * (3 - 2 * c); };

export class SkyRun extends PlaneRun {
  planBeat() {
    this.lifts ??= []; this.carry ??= null;
    const n = this.lifts.length, d0 = CARRY.at + CARRY.every * n, d1 = d0 + CARRY.len;
    if (this.goal && d1 + CARRY.beyond > this.goal - 5) return super.planBeat();
    const t0 = this.timeAt(d0 - CARRY.before);
    if (this.frontier < t0 - CARRY.quiet) return super.planBeat();
    const L = { n, d0, d1, t0, t1: this.timeAt(d1 + CARRY.beyond), y0: 0 };
    this.lifts.push(L);
    this.frontier = L.t1 + CARRY.after;
    // 空のコイン：4枚ずつ、隣の車線へ移りながら。始まりは左右どちらか（まん中の種は車に隠れて見えないため）
    let lane = 1, k = 0;
    L.seeds = [];
    for (let t = t0 + 1.5; t + 0.45 < L.t1 - 1.2; t += 1.15, k++) {
      lane = lane === 1 ? (this.rand() < 0.5 ? 0 : 2) : 1;
      for (let i = 0; i < 4; i++) this.coins.push({ id: this.nextId++, lane, ta: t + i * 0.15, u: 0, y: this.carryY(L, t + i * 0.15), sky: true });
      const ta = t0 + CARRY.seedAt[k];
      if (ta < L.t1 - 2.6) L.seeds.push({ lane, ta, y: this.carryY(L, ta) }); // コインの列の先
    }
  }
  // 途切れた道の上には、コインもアイテムも置かない
  clearGap(list) { return list.filter((c) => c.sky || !this.lifts?.some((L) => c.ta > L.t0 - 0.3 && c.ta < L.t1 + 0.3)); }
  planCoins() { super.planCoins(); this.coins = this.clearGap(this.coins); }
  planItems() { super.planItems(); this.items = this.clearGap(this.items); }

  /** 種を取った：ここから虹が生える */
  sprout(L, seed) {
    seed.got = true;
    const { t } = this, da = this.dist() + 6, de = L.d1 + 12;
    const ride = L.ride = { t, on: t + CARRY.grow, da, de, arch: Math.min(CARRY.arch, (de - da) * 0.045) };
    this.dashUntil = L.t1 - 0.3; this.ram = true; this.ramUntil = Math.max(this.ramUntil, this.dashUntil); // 虹の上は速い
    this.coins = this.coins.filter((c) => !(c.sky && c.ta > t && c.ta < L.t1));
    let lane = this.to, step = lane === 2 ? -1 : 1;
    for (let c = ride.on + 0.35; c + 0.42 < L.t1 - 0.4; c += 0.85) {
      for (let i = 0; i < 4; i++) this.coins.push({ id: this.nextId++, lane, ta: c + i * 0.14, u: 0, y: this.rideAt(ride, this.dist(c + i * 0.14)), sky: true });
      if (lane + step < 0 || lane + step > 2) step = -step;
      lane += step;
    }
    this.award('seed', CARRY.seedPts, { lane: seed.lane });
  }
  /** 虹の高さ：道の上の距離 d で決まる。次の雲で 0 になる */
  rideAt({ da, de, arch }, d) {
    const s = Math.min(1, Math.max(0, (d - da) / (de - da)));
    return CARRY.base * (1 - s) + arch * Math.sin(Math.PI * s);
  }
  /** 虹に乗り移った割合 0〜1 */
  get riding() { const r = this.carry?.ride; return r ? smooth((this.t - r.t) / CARRY.grow) : 0; }

  carryY(L, t) {
    const up = smooth((t - L.t0) / CARRY.up), dn = smooth((L.t1 - t) / CARRY.down);
    return L.y0 * (1 - up) + (CARRY.h * up + 0.28 * up * Math.sin((t - L.t0) * 2.6)) * dn;
  }
  get y() {
    const L = this.carry;
    if (!L) return super.y;
    const k = this.riding, y = k < 1 ? this.carryY(L, this.t) : 0;
    return k ? y + (this.rideAt(L.ride, this.dist()) - y) * k : y;
  }
  jump() { return !this.carry && super.jump(); }

  step(dt) {
    super.step(dt);
    if (this.over) return;
    for (const L of this.lifts) {
      if (!L.called && this.t >= L.t0 - CARRY.come) { L.called = true; this.events.push({ type: 'herd' }); }
      if (!L.up && this.t >= L.t0) { L.y0 = this.y; L.up = true; this.air = null; this.pending = []; this.carry = L; this.events.push({ type: 'hoist' }); }
      if (this.carry === L && !L.ride) for (const s of L.seeds) if (!s.done && this.t >= s.ta) {
        s.done = true;
        if (Math.abs(this.x - this.laneX(s.lane)) < this.cfg.laneW / 2) { this.sprout(L, s); break; }
      }
      if (L.ride && !L.ride.told && this.t >= L.ride.on) { L.ride.told = true; this.events.push({ type: 'ride' }); }
      if (L.up && !L.down && this.t >= L.t1) { L.down = true; this.carry = null; this.events.push({ type: 'drop', n: L.n }); }
    }
  }
  /** 絵：途切れた所にいるはずの車は、次の雲に乗るまで描かない */
  hidden(o) {
    return this.lifts.some((L) => o.ta > L.t0 && this.t < o.ta && this.dist() + this.gapTo(o) < L.d1 + 4);
  }
  /** 雲の色あい：[いま, 次, 移り変わり 0〜1] */
  get mood() {
    let m = [0, 0, 0];
    for (const L of this.lifts) {
      const a = L.n % CARRY.moods, b = (L.n + 1) % CARRY.moods, k = smooth((this.t - L.t0 - 1) / (L.t1 - L.t0 - 2.2));
      if (k > 0) m = k < 1 ? [a, b, k] : [b, b, 0];
    }
    return m;
  }
}
