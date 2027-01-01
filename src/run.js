// 1回の走り。ルールだけで、画面のことは何も知らない（Node でもそのまま動く）。
import { CFG } from './config.js';
import { isFair, onGrid, stateIndex, survivable } from './planner.js';

function rng(seed) { // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class Run {
  constructor({ seed = 1, cfg = CFG, fair = true, goal = 0, items = true, gate = null } = {}) {
    this.cfg = cfg;
    this.gate = gate; // 近道の入口（shortcut-run.js）
    this.fair = fair; // false は検査用（先読みを切ると壊れることを見せる）
    this.rand = rng(seed);
    this.t = 0;
    this.obstacles = [];
    this.coins = [];
    this.events = [];
    this.nextId = 1;
    this.from = this.to = 1; this.p = 1; this.buffer = 0; this.locked = false;
    this.pending = [];
    this.bank = 0; this.pot = 0; this.chain = 0; this.chainLeft = 0;
    this.coinCount = 0; this.nearCount = 0;
    this.over = false;
    this.safe = false; this.safeFrom = 0; // ぶつかった直後の無敵（タイムアタックだけ）
    this.goal = goal; // 0 ならエンドレス
    this.items = []; this.itemCount = 0;
    this.itemFrontier = items ? cfg.firstAt + 1.5 : Infinity;
    this.air = null;                    // 飛んでいる間 { t0, time, h, y0 }
    this.ram = false; this.ramUntil = 0; // 当たった車を吹き飛ばす状態
    this.dashUntil = 0; this.shield = false;
    this.fills = 0; // 満タンになった回数
    this.gauge = 0; // 0〜1。満タンで1回飛べる
    this.pace = 1;
    this.frontier = cfg.firstAt;
    this.coinFrontier = cfg.firstAt + 1;
    if (goal) { // コースは最初に全部作る。走り方が違っても同じコースになる
      let a = 0, b = 600;
      for (let i = 0; i < 50; i++) { const m = (a + b) / 2; if (this.dist(m) < goal) a = m; else b = m; }
      this.goalT = b;
      while (this.frontier < this.goalT - 1) this.planBeat();
      this.planCoins(); this.planItems();
      this.frontier = this.coinFrontier = this.itemFrontier = Infinity;
      return;
    }
    while (this.frontier < cfg.planAhead) this.planBeat();
    this.planCoins(); this.planItems();
  }

  // --- 自分の動き ---
  speed(t = this.t) {
    const { v0, vMax, rampTime } = this.cfg;
    return t <= 0 ? v0 : vMax - (vMax - v0) * Math.exp(-t / rampTime);
  }
  dist(t = this.t) {
    const { v0, vMax, rampTime } = this.cfg;
    return t <= 0 ? v0 * t : vMax * t - (vMax - v0) * rampTime * (1 - Math.exp(-t / rampTime));
  }
  laneX(lane) { return (lane - 1) * this.cfg.laneW; }
  get x() {
    const p = this.p, e = 0.5 * p + 0.5 * p * p * (3 - 2 * p); // 前後対称なので、途中で引き返しても飛ばない
    return this.laneX(this.from) + (this.laneX(this.to) - this.laneX(this.from)) * e;
  }
  get y() { // 地面からの高さ
    if (!this.air) return 0;
    const { t0, time, h, y0 } = this.air, s = Math.min(1, (this.t - t0) / time);
    return y0 * (1 - s) + 4 * h * s * (1 - s);
  }
  get falling() {
    const { t0, time, h, y0 } = this.air;
    return 4 * h * (1 - 2 * (this.t - t0) / time) < y0;
  }
  get planTime() { return this.cfg.planTime ?? this.cfg.changeTime; } // 並べるときに見込む、車線を移る時間（長くすると余裕が増える）
  get dashing() { return this.t < this.dashUntil; }
  leap({ time, h }, y0 = 0) { this.air = { t0: this.t, time, h, y0 }; this.pending = []; }
  charge(v) {
    const full = this.gauge >= 1;
    this.gauge = Math.min(1, this.gauge + v);
    if (!full && this.gauge >= 1) this.fills++, this.events.push({ type: 'ready' });
  }
  /** ゲージを使って飛ぶ。飛べたら true */
  jump() {
    if (this.over || this.locked || this.air || this.gauge < 1) return false;
    this.gauge = 0;
    this.leap(this.cfg.gauge.jump);
    this.events.push({ type: 'jump' });
    return true;
  }
  /** いま地面で無敵が切れても、逃げ道があるか */
  canStand() {
    const { t } = this, left = this.obstacles.filter((o) => !o.smash);
    if (this.changing && left.some((o) => o.lane === this.from && o.tIn < t + this.cfg.changeTime && o.tOut > t)) return false;
    return !!survivable(left, onGrid(t), this.cfg.changeTime)[stateIndex(this.to, 0.3)];
  }
  get changing() { return this.p < 1; }
  get score() { return Math.floor(this.dist()) + this.bank + this.coinCount * this.cfg.coinPts; }

  steer(dir) {
    if (this.over || this.locked) return;
    if (this.changing) {
      if (dir === Math.sign(this.to - this.from)) this.buffer = dir; // 続けて押した分は覚えておく
      else { [this.from, this.to] = [this.to, this.from]; this.p = 1 - this.p; this.buffer = 0; }
      return;
    }
    const to = this.to + dir;
    if (to < 0 || to > 2) return;
    this.from = this.to; this.to = to; this.p = 0;
    if (this.air || this.ram) return;
    // すり抜けの候補：直前に抜ける（out）・直後に入る（in）
    const { near, changeTime } = this.cfg;
    for (const o of this.obstacles) {
      if (o.paid) continue;
      const out = o.tHit - this.t, into = this.t - o.tClear;
      if (o.lane === this.from && out > 0 && out < near) this.pending.push({ o, margin: out, at: o.tHit });
      else if (o.lane === to && into > -changeTime && into < near) {
        this.pending.push({ o, margin: Math.max(0, into), at: this.t + changeTime });
      }
    }
  }

  // --- 障害物 ---
  gapTo(o, t = this.t) { return this.dist(o.ta) + o.u * (t - o.ta) - this.dist(t); }
  timeAtGap(o, gap) { // gap は時間とともに必ず減る
    let a = o.ta - 40, b = o.ta + 40;
    for (let i = 0; i < 40; i++) {
      const m = (a + b) / 2;
      if (this.gapTo(o, m) > gap) a = m; else b = m;
    }
    return (a + b) / 2;
  }
  make(type, lane, ta) {
    const { len, u } = this.cfg.types[type];
    const o = { id: this.nextId++, type, lane, ta, len, u };
    const body = (this.cfg.carLen + len) / 2, hit = body * this.cfg.hitLen;
    o.hit = hit;
    o.tHit = this.timeAtGap(o, hit); o.tClear = this.timeAtGap(o, -hit);
    o.tIn = this.timeAtGap(o, body + 1); o.tOut = this.timeAtGap(o, -body - 1);
    o.tSee = this.timeAtGap(o, this.cfg.view); o.tGone = this.timeAtGap(o, -25);
    o.tKnow = onGrid(Math.max(0, o.tSee) + this.cfg.react);
    return o;
  }
  overlapsTraffic(c) { // 見えている間に、同じ車線の物どうしが重ならないか
    const spans = (o) => (o.slide // [車線, いつから, いつまで]
      ? [[o.slide.from, o.tSee, o.slide.end], [o.lane, o.slide.at, o.tGone]] : [[o.lane, o.tSee, o.tGone]]);
    const mine = spans(c);
    return this.obstacles.some((o) => spans(o).some(([l, a, b]) => mine.some(([m, p, q]) => {
      if (l !== m) return false;
      const t0 = Math.max(0, a, p), t1 = Math.min(b, q);
      if (t1 <= t0) return false;
      const need = (o.len + c.len) / 2 + 2;
      const d0 = this.gapTo(o, t0) - this.gapTo(c, t0), d1 = this.gapTo(o, t1) - this.gapTo(c, t1);
      return Math.sign(d0) !== Math.sign(d1) || Math.abs(d0) < need || Math.abs(d1) < need;
    })));
  }
  planBeat() {
    const { cfg, rand } = this, ta0 = this.frontier;
    const k = (this.speed(ta0) - cfg.v0) / (cfg.vMax - cfg.v0);
    this.frontier += cfg.gapStart + (cfg.gapEnd - cfg.gapStart) * k;
    if ((ta0 - cfg.firstAt) % (cfg.dense + cfg.rest) > cfg.dense) return; // 休み
    // モンスタートラック：右の2車線か、ときどき対向車線にはみ出して左の2車線
    const afterRest = (ta0 - cfg.firstAt) % (cfg.dense + cfg.rest) < cfg.gapStart;
    if (rand() < (afterRest ? cfg.monster.first : cfg.monster.other)) {
      const lane = rand() < 0.7 ? 1 : 0;
      const swerve = rand() < cfg.monster.swerve;
      if (this.addMonster(lane, ta0, swerve) || this.addMonster(1 - lane, ta0, swerve)) return;
    }
    const want = rand() < 0.5 + 0.3 * k ? 2 : 1;
    const used = new Set();
    for (let tries = 0; tries < 10 && used.size < want; tries++) {
      const lane = Math.floor(rand() * 3);
      if (used.has(lane)) continue;
      const r = rand();
      const type = r < 0.25 ? 'barrier' : lane === 0 ? 'oncoming' : r < 0.42 ? 'truck' : 'slow';
      const c = this.make(type, lane, ta0 + (rand() - 0.5) * 0.3);
      if (this.t > 0 && c.tSee < this.t) continue; // 目の前に急に現れるのは禁止
      if (this.overlapsTraffic(c)) continue;
      if (this.fair && !isFair(this.obstacles, c, this.planTime)) continue;
      this.obstacles.push(c);
      used.add(lane);
    }
  }
  /** 2車線分を、組になった2つの障害物として置く。片方でも置けなければ置かない */
  addMonster(lane, ta, swerve = false) {
    const a = this.make('monster', lane, ta), b = this.make('monster', lane + 1, ta);
    if (swerve) { // はじめは反対側の2車線を走り、近づくと lane の側へずれて塞ぐ
      const { warn, slide } = this.cfg.monster, at = a.tHit - warn;
      if (at < a.tSee + 0.3 || at < 0.5) return false;
      for (const o of [a, b]) {
        o.slide = { at, end: at + slide, from: o.lane + 1 - 2 * lane };
        o.tKnow = onGrid(at + this.cfg.react); // ずれ始めて初めて気づく、として逃げ道を確かめる
      }
    }
    if (this.t > 0 && a.tSee < this.t) return false;
    if (this.overlapsTraffic(a) || this.overlapsTraffic(b)) return false;
    if (this.fair && !(isFair(this.obstacles, a, this.planTime)
      && isFair([...this.obstacles, a], b, this.planTime))) return false;
    a.twin = b; b.twin = a; b.shadow = true; // 絵は a の側で1台だけ描く
    this.obstacles.push(a, b);
    return true;
  }
  /** 敵の絵の中心（2車線のまん中） */
  monsterX(o) {
    const goal = this.laneX(o.lane + 0.5);
    if (!o.slide) return goal;
    const p = Math.min(1, Math.max(0, (this.t - o.slide.at) / (o.slide.end - o.slide.at)));
    const start = this.laneX(o.slide.from + 0.5);
    return start + (goal - start) * p * p * (3 - 2 * p);
  }
  planCoins() { // 逃げ道が残る所にだけ並べる
    while (this.coinFrontier < this.frontier - 3) {
      const ta = this.coinFrontier;
      this.coinFrontier += 2.2 + this.rand() * 2;
      const first = this.rand() < 0.5 ? 0 : 1 + Math.floor(this.rand() * 2); // 危ない左へ誘う
      const times = [0, 1, 2, 3, 4].map((i) => ta + i * 0.13);
      const lane = [first, (first + 1) % 3, (first + 2) % 3].find((l) => times.every((t) =>
        survivable(this.obstacles, onGrid(t), this.cfg.changeTime)[stateIndex(l, 0)]));
      if (lane === undefined) continue;
      for (const t of times) this.coins.push({ id: this.nextId++, lane, ta: t, u: 0 });
    }
  }

  planItems() {
    const { cfg, rand } = this, I = cfg.item;
    while (this.itemFrontier < this.frontier - 6.5) {
      const start = this.itemFrontier;
      this.itemFrontier += I.every[0] + rand() * (I.every[1] - I.every[0]);
      const r = rand(), first = Math.floor(rand() * 3);
      const type = !this.itemCount || r < 0.5 ? 'jump' : r < 0.75 ? 'dash' : 'shield';
      if (type === 'jump') { // 飛び越える相手のすぐ手前に置く
        // 敵の手前なら、ちょうど上に落ちて踏める所に置く
        const lead = (o) => (o.type === 'monster' ? I.jump.time * 0.8 - (o.tClear - o.tHit) / 2 : I.jump.lead);
        const target = this.obstacles.filter((o) => o.tHit > start && o.tHit < start + 3)
          .sort((a, b) => (b.type === 'monster') - (a.type === 'monster') || a.tHit - b.tHit)
          .find((o) => {
            const ta = o.tHit - lead(o);
            return (o.type === 'monster' || o.tClear < ta + I.jump.time - 0.2)
              && this.obstacles.every((p) => p.lane !== o.lane || p.tOut < ta - 0.5 || p.tIn > ta + 0.1);
          });
        if (target) {
          const ta = target.tHit - lead(target);
          this.items.push({ id: this.nextId++, type, lane: target.lane, ta, u: 0 });
          this.itemCount++;
          for (let i = 0; i < 5; i++) { // 空中のコイン
            const s = 0.22 + i * 0.14;
            this.coins.push({ id: this.nextId++, lane: target.lane, ta: ta + s * I.jump.time, u: 0, y: 4 * I.jump.h * s * (1 - s) });
          }
          continue;
        }
      }
      const ta = start + 1, S = survivable(this.obstacles, onGrid(ta), cfg.changeTime);
      const lane = [first, (first + 1) % 3, (first + 2) % 3].find((l) => S[stateIndex(l, 0)]);
      if (lane === undefined) continue;
      this.items.push({ id: this.nextId++, type: type === 'jump' ? 'shield' : type, lane, ta, u: 0 });
      this.itemCount++;
    }
  }

  // --- 1コマ ---
  /** 本当の時間で進める（ダッシュ中は、時計ごと速くなる） */
  advance(dt) {
    const want = this.dashing ? this.cfg.item.dashPace : 1;
    this.pace += Math.sign(want - this.pace) * Math.min(Math.abs(want - this.pace), 2.5 * dt);
    this.step(dt * this.pace);
  }
  step(dt) {
    if (this.over) return;
    const d0 = this.dist();
    this.t += dt;
    this.charge((this.dist() - d0) / this.cfg.gauge.dist);
    const { cfg, t } = this;
    if (this.frontier < t + cfg.planAhead) { this.planBeat(); this.planCoins(); this.planItems(); }

    if (this.changing) {
      this.p = Math.min(1, this.p + dt / cfg.changeTime);
      if (!this.changing) {
        this.locked = false;
        const b = this.buffer; this.buffer = 0;
        if (b) this.steer(b);
      }
    }

    const x = this.x, I = cfg.item;
    const over = (lane, w) => Math.abs(x - this.laneX(lane)) < w;
    for (const it of this.items) if (!it.done && t >= it.ta) {
      it.done = true;
      if (!over(it.lane, cfg.laneW / 2) || this.y > (it.type === 'shield' ? 1.6 : 0.5)) continue;
      it.got = true;
      if (it.type === 'jump') this.leap(I.jump, this.y);
      else if (it.type === 'dash') {
        this.dashUntil = t + I.dash; this.ram = true; this.ramUntil = Math.max(this.ramUntil, this.dashUntil);
        this.pending = [];
      } else this.shield = true;
      this.events.push({ type: 'item', item: it.type });
    }
    if (this.air && t - this.air.t0 >= this.air.time) { // 逃げ道の無い所には降ろさない
      if (this.canStand()) { this.air = null; this.events.push({ type: 'land' }); } else this.leap(I.hop);
    }
    for (const o of this.obstacles) {
      if (o.type === 'monster' && !o.shadow && !o.smash) {
        if (!o.met && this.gapTo(o) < 120) { o.met = true; this.events.push({ type: 'enemy' }); }
        if (o.slide && !o.moved && t >= o.slide.at) { o.moved = true; this.events.push({ type: 'swerve' }); }
      }
      const along = t > o.tHit && t < o.tClear;
      const wasAlong = o.along; o.along = along;
      if (this.safe || !along || o.smash || t < o.graceUntil || !over(o.lane, cfg.hitW)) continue;
      if (this.air) {
        const roof = cfg.types[o.type].h;
        if (!o.jumped) { for (const q of [o, o.twin]) if (q) q.jumped = q.paid = true; this.award('over', I.overPts, o); }
        if (this.falling && this.y <= roof) {
          this.leap(I.stomp, roof);
          if (o.type === 'monster') this.beat(o); else this.award('stomp', I.stompPts, o);
        }
        continue;
      }
      if (this.ram) {
        if (o.type === 'monster') this.beat(o); else { this.smash(o); this.award('smash', I.smashPts, o); }
        continue;
      }
      if (wasAlong && this.changing && this.to === o.lane) { // 横から触れた：弾かれて点を失うだけ
        [this.from, this.to] = [this.to, this.from]; this.p = 1 - this.p;
        this.locked = true; this.buffer = 0; this.pending = [];
        for (const q of [o, o.twin]) if (q) { q.graceUntil = t + cfg.changeTime + 0.1; q.paid = true; }
        this.events.push({ type: 'bump', lost: this.potValue });
        this.dropPot();
      } else if (this.shield) { // バリアが身代わりになる
        this.shield = false; this.ram = true; this.ramUntil = t + 0.15;
        this.smash(o);
        this.events.push({ type: 'guard' });
      } else if (this.goal) { // タイムアタック：止まるだけ。逃げ道のある所まで無敵で抜ける
        this.safe = true; this.safeFrom = t + 0.9;
        this.pending = []; this.buffer = 0;
        this.events.push({ type: 'crash', o, lost: 0 });
        this.dropPot();
      } else {
        this.over = true;
        this.events.push({ type: 'crash', o, lost: this.potValue });
        this.dropPot();
        return;
      }
    }

    if (this.safe && t > this.safeFrom && this.canStand()) this.safe = false;
    if (this.ram && t >= this.ramUntil && !this.air && this.canStand()) this.ram = false;

    this.pending = this.pending.filter((n) => {
      if (n.o.paid) return false;
      if (t < n.at) return true;
      if (Math.abs(x - this.laneX(n.o.lane)) < cfg.hitW && t < n.o.tClear) return false;
      n.o.paid = true;
      this.payNear(n);
      return false;
    });
    if (this.chain && (this.chainLeft -= dt) <= 0) {
      this.bank += this.potValue;
      this.events.push({ type: 'bank', points: this.potValue });
      this.dropPot();
    }

    for (const c of this.coins) if (!c.done && t >= c.ta) {
      c.done = true;
      if (over(c.lane, cfg.laneW / 2) && Math.abs(this.y - (c.y || 0)) < 1.2) {
        c.got = true; this.coinCount++;
        this.events.push({ type: 'coin' });
      }
    }
    this.obstacles = this.obstacles.filter((o) => o.tGone > t);
    this.items = this.items.filter((i) => i.ta > t - 1);
    this.coins = this.coins.filter((c) => !c.got && c.ta > t - 1);
  }

  get potValue() { return this.pot * Math.min(this.chain, this.cfg.chainMax); }
  dropPot() { this.pot = 0; this.chain = 0; this.chainLeft = 0; }
  smash(o) {
    const smash = { t: this.t, side: Math.sign(this.laneX(o.lane) - this.x) || (o.lane === 0 ? -1 : 1) };
    for (const q of [o, o.twin]) if (q) { q.smash = smash; q.paid = true; }
  }
  beat(o) { this.smash(o); this.award('beat', this.cfg.monster.beatPts, o); }
  award(type, points, o) {
    if (type === 'over') points *= this.cfg.types[o.type].bonus || 1;
    if (type !== 'smash') this.charge(this.cfg.gauge.trick);
    this.pot += points; this.chain++; this.chainLeft = this.cfg.chainTime;
    this.events.push({ type, points, lane: o.lane });
  }
  payNear({ o, margin }) {
    const { near, nearPts, oncomingBonus, chainTime } = this.cfg;
    this.charge(this.cfg.gauge.near);
    const points = Math.round(nearPts * (2 - margin / near) * (o.type === 'oncoming' ? oncomingBonus : 1) / 10) * 10;
    this.pot += points; this.chain++; this.chainLeft = chainTime; this.nearCount++;
    this.events.push({ type: 'near', points, margin, lane: o.lane, oncoming: o.type === 'oncoming' });
  }
  takeEvents() { const e = this.events; this.events = []; return e; }
}
