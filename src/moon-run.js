// 月：3車線×3段の9マスを、ライオンが跳ねて進む。ルールだけで、画面のことは何も知らない。
//
// 段 0 は地面。上へ2段まで浮かび、しばらく安全なら、ふわっと1段ずつ落ちてきて、地面でまた跳ねる（月は重力が弱い）。
// 障害物は「どのマスをふさぐか」（cells）を持つ。1回の並び（beat）で、少なくとも1マスは空く。
//   gate … 9マスの壁に穴。何枚か続き、1枚ごとに穴の場所が変わる
import { CFG } from './config.js';
import { Run } from './run.js';
import { COOLDOWN, NEXT, alive, isFair, onGrid, survivable } from './moon/planner.js';

export const MOON = {
  rowH: 2.7,                 // 1段の高さ
  hitH: 1.15,                // 縦の当たり判定
  hang: 0.9, fall: 0.55,     // 浮いていられる秒数・1段落ちる秒数
  look: 1.7,                 // この秒数のあいだ下のマスが空いているときだけ、自然に落ちる
  lift: 0.5,                 // トランポリンで上まで飛ぶ秒数
  gate: { first: 13, every: [11, 15], n: [2, 4], step: 1.3, before: 1.5, after: 1.2, pts: 200, all: 300 },
};
// w・h … ふさぐ幅と段数。rows … いちばん下の段の候補
export const THINGS = {
  rover: { len: 4, u: 10, w: 1, h: 1, rows: [0] },              // 月面車
  rabbit: { len: 2.8, u: 0, w: 1, h: 2, rows: [0] },            // 餅をつくうさぎ。杵が上の段まで
  spire1: { len: 2.6, u: 0, w: 1, h: 1, rows: [0] },            // 月の岩
  spire2: { len: 2.8, u: 0, w: 1, h: 2, rows: [0] },
  spire3: { len: 3, u: 0, w: 1, h: 3, rows: [0] },
  pipe: { len: 2, u: 0, w: 3, h: 1, rows: [0] },                // 月面基地の太い管。地面の段を全部ふさぐ
  satellite: { len: 1.8, u: 4, w: 3, h: 1, rows: [1, 2] },      // 人工衛星。羽根で段を全部ふさぐ
  alien: { len: 2.2, u: 6, w: 1, h: 1, rows: [0, 1, 2] },       // 宇宙人
  rocket: { len: 5.5, u: -14, w: 1, h: 1, rows: [1, 2] },       // 正面から来るロケット
  ufo: { len: 3.2, u: 8, w: 1, h: 3, rows: [0] },               // 上の段に円盤、下の2段は吸い上げる光
  meteor: { len: 5, u: -10, w: 2, h: 2, rows: [0, 1] },         // 2×2マスの隕石
  gate: { len: 1.4, u: 0, w: 3, h: 3, rows: [0] },
};
const TYPES = Object.fromEntries(Object.entries(THINGS).map(([k, { len, u, h }]) => [k, { len, u, h: h * MOON.rowH }]));
const moonCfg = { ...CFG, changeTime: 0.2, types: { ...CFG.types, ...TYPES } }; // CFG は変えない（ほかの街の記録が消えるため）
const MIX = [['rover', 1], ['rabbit', 1.1], ['spire1', 0.7], ['spire2', 1], ['spire3', 0.9], ['pipe', 1], ['satellite', 1.3], ['alien', 1.6], ['rocket', 1], ['ufo', 1], ['meteor', 1.2]];
const SUM = MIX.reduce((a, [, w]) => a + w, 0);

export class MoonRun extends Run {
  constructor(options = {}) { super({ ...options, cfg: moonCfg }); }
  ready() { // 親の constructor から planBeat が呼ばれるので、ここで用意する
    if (this.gates) return;
    this.gates = []; this.gateAt = MOON.gate.first; this.focus = 1; this.row0 = this.row1 = 0; this.dur = moonCfg.changeTime;
    this.hangT = 0; this.falling9 = false; this.want = null;
  }

  // --- 自分の動き ---
  rowY(row) { return row * MOON.rowH; }
  get y() {
    const p = this.p, e = 0.5 * p + 0.5 * p * p * (3 - 2 * p);
    return this.rowY(this.row0) + (this.rowY(this.row1) - this.rowY(this.row0)) * e;
  }
  get cell() { return this.row1 * 3 + this.to; }
  get fromCell() { return this.row0 * 3 + this.from; }
  get dropping() { return this.falling9 && this.changing; }
  steer(dir) { this.move(dir, 0); }
  climb(dir) { this.move(0, dir); }
  move(dx, dy) {
    if (this.over || this.locked) return;
    if (this.changing) {
      const mx = Math.sign(this.to - this.from), my = Math.sign(this.row1 - this.row0);
      if ((dx && dx === -mx) || (dy && dy === -my)) { // 逆を押したら引き返す
        [this.from, this.to] = [this.to, this.from]; [this.row0, this.row1] = [this.row1, this.row0];
        this.p = 1 - this.p; this.want = null; this.falling9 = false; this.dur = this.cfg.changeTime * Math.max(1, Math.abs(this.row1 - this.row0));
      } else { // 次の動きを覚えておく。落ちている途中なら、さっと降りてから
        this.want = [dx, dy];
        if (this.falling9) { this.falling9 = false; this.dur = this.cfg.changeTime; }
      }
      return;
    }
    const to = this.to + dx, row = this.row1 + dy;
    if (to < 0 || to > 2 || row < 0 || row > 2) return;
    this.go(to, row, this.cfg.changeTime);
    if (dy) this.events.push({ type: 'climb', dir: dy });
    if (this.ram) return;
    const { near, changeTime } = this.cfg, a = this.fromCell, b = this.cell; // すり抜けの候補
    for (const o of this.obstacles) {
      if (o.paid) continue;
      const out = o.tHit - this.t, into = this.t - o.tClear;
      if (o.cells.includes(a) && out > 0 && out < near) this.pending.push({ o, margin: out, at: o.tHit });
      else if (o.cells.includes(b) && into > -changeTime && into < near) this.pending.push({ o, margin: Math.max(0, into), at: this.t + changeTime });
    }
  }
  go(to, row, dur) { this.from = this.to; this.row0 = this.row1; this.to = to; this.row1 = row; this.p = 0; this.dur = dur; this.hangT = 0; this.falling9 = false; }
  /** 満タンのゲージで、流れ星になる（無敵で突き抜ける） */
  jump() {
    if (this.over || this.gauge < 1) return false;
    this.gauge = 0; this.dash(); this.events.push({ type: 'comet' });
    return true;
  }
  dash() { this.dashUntil = this.t + this.cfg.item.dash; this.ram = true; this.ramUntil = Math.max(this.ramUntil, this.dashUntil); this.pending = []; }
  hits(o, x, y) { return o.cells.some((c) => Math.abs(x - this.laneX(c % 3)) < this.cfg.hitW && Math.abs(y - this.rowY(Math.floor(c / 3))) < MOON.hitH); }
  canStand() {
    const { t } = this, left = this.obstacles.filter((o) => !o.smash);
    if (this.changing && left.some((o) => o.cells.includes(this.fromCell) && o.tIn < t + this.dur && o.tOut > t)) return false;
    return alive(survivable(left, onGrid(t), this.cfg.changeTime), this.cell, COOLDOWN);
  }
  canFall() { // 下のマスがしばらく空いているときだけ、自然に落ちる
    const { t } = this, a = this.cell, b = a - 3, end = t + MOON.fall, left = this.obstacles.filter((o) => !o.smash);
    for (const o of left) {
      if (o.cells.includes(a) && o.tIn < end + 0.1 && o.tOut > t) return false;
      if (o.cells.includes(b) && o.tIn < end + MOON.look && o.tOut > t) return false;
    }
    return alive(survivable(left, onGrid(end), this.cfg.changeTime), b, 0);
  }

  // --- 並べる ---
  put(type, col, row, ta, cells) {
    const { w, h } = THINGS[type], o = this.make(type, col, ta);
    o.row = row; o.w = w; o.h = h;
    o.cells = cells ?? Array.from({ length: w * h }, (_, i) => (row + Math.floor(i / w)) * 3 + col + i % w);
    return o;
  }
  blocks(c, all = this.obstacles) { // 同じマスの物どうしが、見えている間に重ならないか
    return all.some((o) => {
      if (!o.cells.some((v) => c.cells.includes(v))) return false;
      const t0 = Math.max(0, o.tSee, c.tSee), t1 = Math.min(o.tGone, c.tGone);
      if (t1 <= t0) return false;
      const need = (o.len + c.len) / 2 + 2, d0 = this.gapTo(o, t0) - this.gapTo(c, t0), d1 = this.gapTo(o, t1) - this.gapTo(c, t1);
      return Math.sign(d0) !== Math.sign(d1) || Math.abs(d0) < need || Math.abs(d1) < need;
    });
  }
  planBeat() {
    this.ready();
    const { cfg, rand } = this, ta0 = this.frontier, k = (this.speed(ta0) - cfg.v0) / (cfg.vMax - cfg.v0);
    if (ta0 >= this.gateAt && this.planGates(ta0 + MOON.gate.before)) return;
    this.frontier += cfg.gapStart + (cfg.gapEnd - cfg.gapStart) * k;
    if ((ta0 - cfg.firstAt) % (cfg.dense + cfg.rest) > cfg.dense) return; // 休み
    const want = 2 + (rand() < 0.35 + 0.5 * k) + (rand() < 0.5 * k), busy = new Set(), ta = ta0 + (rand() - 0.5) * 0.2;
    const focus = rand() < 0.45 ? Math.floor(rand() * 3) : this.focus; // 1つ目は、いま居そうなマスをふさぐ
    let n = 0;
    for (let tries = 0; tries < 16 && n < want; tries++) {
      let r = rand() * SUM, type = MIX[0][0];
      for (const [name, w] of MIX) if ((r -= w) <= 0) { type = name; break; }
      const { w, h, rows } = THINGS[type], row = rows[Math.floor(rand() * rows.length)], col = Math.floor(rand() * (4 - w));
      const c = this.put(type, col, row, ta);
      if (!n && tries < 9 && !c.cells.includes(focus)) continue;
      if (c.cells.some((v) => busy.has(v)) || busy.size + c.cells.length > 7) continue;
      if (this.t > 0 && c.tSee < this.t) continue;
      if (this.blocks(c)) continue;
      if (this.fair && !isFair(this.obstacles, c, cfg.changeTime)) continue;
      this.obstacles.push(c); for (const v of c.cells) busy.add(v);
      n++;
    }
    const free = [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((c) => !busy.has(c));
    this.focus = free[Math.floor(rand() * free.length)];
  }
  /** 穴のあいた壁を何枚か。全部置けなければ、枚数を減らす */
  planGates(ta0) {
    const G = MOON.gate, { rand } = this;
    for (let n = G.n[0] + Math.floor(rand() * (G.n[1] - G.n[0] + 1)); n >= 2; n--) {
      if (this.goal && ta0 + n * G.step > this.goalT - 1.5) continue;
      for (let tries = 0; tries < 8; tries++) {
        const list = [], all = [...this.obstacles], set = { n, list, hurt: false };
        let hole = Math.floor(rand() * 9), ok = true;
        for (let k = 0; k < n && ok; k++) {
          if (k) { let h = hole; for (let m = 0; m < 2; m++) { const q = NEXT[h].filter((c) => c !== hole); h = q[Math.floor(rand() * q.length)]; if (rand() < 0.35) break; } hole = h; }
          const holes = [hole]; if (rand() < 0.3) { const q = NEXT[hole]; holes.push(q[Math.floor(rand() * q.length)]); }
          const o = this.put('gate', 0, 0, ta0 + k * G.step, [0, 1, 2, 3, 4, 5, 6, 7, 8].filter((c) => !holes.includes(c)));
          o.holes = holes; o.set = set; o.k = k;
          ok = !(this.t > 0 && o.tSee < this.t) && !this.blocks(o, all) && (!this.fair || isFair(all, o, this.cfg.changeTime));
          if (ok) { list.push(o); all.push(o); }
        }
        if (!ok) continue;
        this.obstacles.push(...list); this.gates.push(set);
        this.frontier = ta0 + (n - 1) * G.step + G.after; this.focus = hole;
        this.gateAt = this.frontier + G.every[0] + rand() * (G.every[1] - G.every[0]);
        return true;
      }
    }
    return false;
  }
  aliveAt(t, cell) { return alive(survivable(this.obstacles, onGrid(t), this.cfg.changeTime), cell, 0); }
  planCoins() {
    while (this.coinFrontier < this.frontier - 3) {
      const ta = this.coinFrontier, { rand } = this;
      this.coinFrontier += 1.9 + rand() * 1.6;
      const first = Math.floor(rand() * 9), times = [0, 1, 2, 3, 4].map((i) => ta + i * 0.13);
      const tables = times.map((t) => survivable(this.obstacles, onGrid(t), this.cfg.changeTime));
      const cell = Array.from({ length: 9 }, (_, i) => (first + i * 4) % 9).find((c) => tables.every((S) => alive(S, c, 0)));
      if (cell === undefined) continue;
      for (const t of times) this.coins.push({ id: this.nextId++, lane: cell % 3, ta: t, u: 0, y: this.rowY(Math.floor(cell / 3)) });
    }
  }
  planItems() {
    const { rand } = this, I = this.cfg.item;
    while (this.itemFrontier < this.frontier - 6.5) {
      const start = this.itemFrontier; this.itemFrontier += I.every[0] + rand() * (I.every[1] - I.every[0]);
      const r = rand(), first = Math.floor(rand() * 9);
      if (!this.itemCount || r < 0.5) { // トランポリン：上まで空いている所だけ
        let done = false;
        for (let s = 0; s < 3 && !done; s += 0.25) for (const lane of [first % 3, (first + 1) % 3, (first + 2) % 3]) {
          const ta = start + s, col = [lane, lane + 3, lane + 6];
          if (this.obstacles.some((o) => o.tOut > ta - 0.35 && o.tIn < ta + MOON.lift + 0.25 && o.cells.some((c) => col.includes(c)))) continue;
          if (!this.aliveAt(ta, lane) || !this.aliveAt(ta + MOON.lift, lane + 6)) continue;
          this.items.push({ id: this.nextId++, type: 'jump', lane, ta, u: 0, y: 0 }); this.itemCount++;
          for (let i = 1; i < 6; i++) this.coins.push({ id: this.nextId++, lane, ta: ta + MOON.lift * i / 5, u: 0, y: this.rowY(2) * i / 5 });
          done = true; break;
        }
        if (done) continue;
      }
      const ta = start + 1, cell = Array.from({ length: 9 }, (_, i) => (first + i * 4) % 9).find((c) => this.aliveAt(ta, c));
      if (cell === undefined) continue;
      this.items.push({ id: this.nextId++, type: r < 0.72 ? 'dash' : 'shield', lane: cell % 3, ta, u: 0, y: this.rowY(Math.floor(cell / 3)) }); this.itemCount++;
    }
  }

  // --- 1コマ ---
  step(dt) {
    if (this.over) return;
    const d0 = this.dist(); this.t += dt;
    this.charge((this.dist() - d0) / this.cfg.gauge.dist);
    const { cfg, t } = this;
    if (this.frontier < t + cfg.planAhead) { this.planBeat(); this.planCoins(); this.planItems(); }
    if (this.changing) {
      this.p = Math.min(1, this.p + dt / this.dur);
      if (!this.changing) {
        this.locked = false; this.falling9 = false;
        if (!this.row1 && this.row0) this.events.push({ type: 'land' });
        const b = this.want; this.want = null;
        if (b) this.move(...b);
      }
    } else if (this.row1) {
      this.hangT += dt;
      if (this.hangT > MOON.hang && !this.safe && Math.floor(t * 20) !== Math.floor((t - dt) * 20) && this.canFall()) { this.go(this.to, this.row1 - 1, MOON.fall); this.falling9 = true; }
    }
    const { x, y } = this;
    for (const it of this.items) if (!it.done && t >= it.ta) {
      it.done = true;
      if (Math.abs(x - this.laneX(it.lane)) > cfg.laneW / 2 || Math.abs(y - it.y) > MOON.rowH / 2) continue;
      if (it.type === 'jump' && (this.changing || this.row1)) continue;
      it.got = true;
      if (it.type === 'jump') { this.go(this.to, 2, MOON.lift); this.pending = []; }
      else if (it.type === 'dash') this.dash();
      else this.shield = true;
      this.events.push({ type: 'item', item: it.type });
    }
    for (const o of this.obstacles) {
      if (o.set && !o.set.told && this.gapTo(o) < 110) { o.set.told = true; this.events.push({ type: 'gates', n: o.set.n }); }
      const along = t > o.tHit && t < o.tClear, was = o.along; o.along = along;
      if (o.set && !o.passed && t >= o.tClear) { // 穴を抜けた
        o.passed = true;
        if (this.safe || o.smash || o.set.hurt) o.set.hurt = true;
        else { const all = o.k === o.set.n - 1; this.award('hole', MOON.gate.pts + (all ? MOON.gate.all : 0), { lane: this.to }); this.events.at(-1).all = all ? o.set.n : 0; }
      }
      if (this.safe || !along || o.smash || t < o.graceUntil || !this.hits(o, x, y)) continue;
      if (this.ram) { this.smash(o); this.award('smash', cfg.item.smashPts, o); continue; }
      if (was && this.changing && o.cells.includes(this.cell) && !o.cells.includes(this.fromCell)) { // 横や上下から触れた：弾かれるだけ
        [this.from, this.to] = [this.to, this.from]; [this.row0, this.row1] = [this.row1, this.row0];
        this.p = 1 - this.p; this.dur = cfg.changeTime; this.falling9 = false; this.locked = true; this.want = null; this.pending = [];
        o.graceUntil = t + cfg.changeTime + 0.1; o.paid = true;
        this.events.push({ type: 'bump', lost: this.potValue }); this.dropPot();
      } else if (this.shield) {
        this.shield = false; this.ram = true; this.ramUntil = t + 0.15; this.smash(o); this.events.push({ type: 'guard' });
      } else if (this.goal) {
        this.safe = true; this.safeFrom = t + 0.9; this.pending = []; this.want = null;
        if (o.set) o.set.hurt = true;
        this.events.push({ type: 'crash', o, lost: 0 }); this.dropPot();
      } else {
        this.over = true; this.events.push({ type: 'crash', o, lost: this.potValue }); this.dropPot();
        return;
      }
    }
    if (this.safe && t > this.safeFrom && this.canStand()) this.safe = false;
    if (this.ram && t >= this.ramUntil && this.canStand()) this.ram = false;
    this.pending = this.pending.filter((n) => {
      if (n.o.paid) return false;
      if (t < n.at) return true;
      if (this.hits(n.o, x, y) && t < n.o.tClear) return false;
      n.o.paid = true; this.payNear(n);
      return false;
    });
    if (this.chain && (this.chainLeft -= dt) <= 0) { this.bank += this.potValue; this.events.push({ type: 'bank', points: this.potValue }); this.dropPot(); }
    for (const c of this.coins) if (!c.done && t >= c.ta) {
      c.done = true;
      if (Math.abs(x - this.laneX(c.lane)) < cfg.laneW / 2 && Math.abs(y - c.y) < MOON.rowH / 2) { c.got = true; this.coinCount++; this.events.push({ type: 'coin' }); }
    }
    this.obstacles = this.obstacles.filter((o) => o.tGone > t);
    this.items = this.items.filter((i) => i.ta > t - 1);
    this.coins = this.coins.filter((c) => !c.got && c.ta > t - 1);
    if (this.gates[0]?.list.at(-1).tGone < t) this.gates.shift();
  }
}
