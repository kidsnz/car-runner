// 学校の廊下：先生・授業・テスト・校長先生のカツラから逃げる小学生。ルールだけで、画面のことは何も知らない。
//
// 出来事（set）は、波（beat）が何回か続く。教室のドア（DOOR）は決まった間隔で並び、ドアから出る波は、必ずドアの前に合わせる。
//   teacher … 先生がドアから飛び出す。1車線・2車線の通せんぼ・両側からのはさみうち
//   staff   … 職員室。先生が続けて出てくる
//   lesson  … 授業。教室のドアから、科目の道具が飛び出す（subject: math / science / music / pe）
//   chalk   … 先生が急に出てきて、チョークを投げる。速さは先生で違う（CHALK）
//   test    … 抜き打ちテスト。巨大な答案の束が、上から落ちてくる
//   wig     … 校長先生のつるつる頭からカツラが飛び出し、床を滑ってくる。踏むと「つるっ」と滑る（終わりにはならない）
// 敵は巨大な0点のテスト（種類は monster）。踏んだ時だけ100点に変わり、昇降口のガラス戸が開いて、校庭を通る近道に入れる。
// 助けてくれる人：給食のおばちゃん（dash … 無敵で走る＋ゲージ満タン）・保健室の先生（shield … 1回だけ守る）
// 先読みには「ドアが開いて（影が出て）初めて気づく」と伝える。どれも飛び越えられる高さ。
import { CFG } from './config.js';
import { Run } from './run.js';
import { CUT, ShortcutRun } from './shortcut-run.js';
import { isFair, onGrid } from './planner.js';

export const DOOR = { first: 12, every: 24 }; // ドアのまん中の位置（m）：first + every × 番号。左右の壁の同じ位置にある
/** 昇降口：景色の1周 480 m のうち 240 m。右の壁が HALL の間だけ広がり、突き当たりのガラス戸が近道の入口。every は 480 の倍数 */
export const YARD_GATE = { every: 960, at: 240, len: 250, school: true };
export const HALL = [186, 240];
const inHall = (D) => { const s = D % 480; return s > HALL[0] - 4 && s < HALL[1] + 4; };
const YARD = { ...CUT, quiet: [3.9, 0.4], row: 0.78 };
export const SCHOOL = {
  order: ['teacher', 'wig', 'chalk', 'lesson', 'test', 'staff', 'chalk', 'wig', 'lesson'],
  first: 4, every: [3.5, 5.5],  // 最初の出来事・次までの秒数
  before: 1.5, after: 1.2,        // 前後の物との間隔（秒）
  step: 1.1,                      // 次の波までの、いちばん短い秒数
  beats: { teacher: [2, 3], staff: [4, 5], lesson: [3, 3], test: [2, 3] },
  // ぶつかる何秒前に：予兆（ドアがガタガタ・影）・気づく（ドアが開く・影が濃くなる）・道の上に来る
  time: { door: [2.4, 1.6, 0.8], lesson: [2.6, 1.8, 0.85], test: [2.3, 1.9, 0.9] },
  pts: 150,
  wig: { n: 3, gap: 0.75, pop: 1.9, land: 1.15, slip: 0.95, wear: 5, w: 1.3 }, // 数・間隔・飛び出す/落ちるのは踏む何秒前か・滑る時間・かぶっている時間
};
// チョークを投げる先生。u = チョークの速さ（m/秒）、fly = 投げてから届くまでの秒数。ドアが開いて windup 秒で投げる
export const CHALK = {
  windup: 0.45, two: 0.35, // two = 2本同時に投げる割合
  home: { type: 'chalkHome', u: 17, fly: 1.5 },  // 担任：ふつう
  pe: { type: 'chalkPe', u: 40, fly: 1.25 },     // 体育教師：剛速球。遠くから届く
  vice: { type: 'chalkVice', u: 7, fly: 1.8 },   // 教頭：へろへろの山なり
};
export const WHO = ['home', 'pe', 'vice'];
export const SUBJECTS = ['math', 'science', 'music', 'pe'];
const TYPES = {
  slow: { len: 3, u: 7, h: 1.6 }, truck: { len: 8, u: 7, h: 2.2 }, oncoming: { len: 2.6, u: -9, h: 2 }, barrier: { len: 1.4, u: 0, h: 1.4 }, monster: { len: 6, u: 4, h: 3, bonus: 2 },
  ball: { len: 1.6, u: 0, h: 1.5 }, hurdle: { len: 0.8, u: 0, h: 1.2 }, // 校庭：ボールとハードル
  teacher: { len: 1.8, u: 0, h: 1.5 }, lesson: { len: 2.8, u: 0, h: 1.6 }, test: { len: 3, u: 0, h: 1.1 },
  ...Object.fromEntries(WHO.map((w) => [CHALK[w].type, { len: 0.9, u: -CHALK[w].u, h: 1.3 }])),
};
const cfg = { ...CFG, carLen: 1.4, v0: 21, vMax: 44, planTime: 0.24, monster: { ...CFG.monster, first: 0, other: 0 }, types: { ...CFG.types, ...TYPES } }; // CFG は変えない（ほかの街のコースが変わるため）

const nextDoor = (d) => { let D = DOOR.first + DOOR.every * Math.ceil((d - DOOR.first) / DOOR.every); while (inHall(D)) D += DOOR.every; return D; }; // 昇降口にドアは無い

export class SchoolRun extends ShortcutRun {
  constructor(options = {}) { super({ ...options, gate: YARD_GATE, cfg }); this.slipFrom = this.slipUntil = -9; this.wigUntil = -9; }
  get C() { return YARD; }
  kind(r) { return r < 0.5 ? 'ball' : 'hurdle'; }
  get slipping() { return this.t < this.slipUntil; }
  steer(dir) { if (!this.slipping) super.steer(dir); }
  jump() { return !this.slipping && super.jump(); }
  award(type, points, o) { super.award(type, points, o); this.events.at(-1).on = o.type; }

  /** テストは、踏んだ時だけ100点になって戸が開く。ダッシュやバリアで当たっても、0点のまま飛んでいくだけ */
  smash(o) {
    if (!o.gate || this.air) { super.smash(o); if (o.gate) o.smash.perfect = true; } else Run.prototype.smash.call(this, o);
  }
  beat(o) {
    if (this.air) return super.beat(o);
    this.smash(o); this.award('smash', this.cfg.item.smashPts, o);
  }
  enter(g) { // 校庭にいる間に廊下で起きるはずだった出来事は、無かったことにする
    super.enter(g);
    const gone = new Set(this.sets.filter((q) => q.start < g.tB + 0.3 || q.beats[0].ta < g.tB + this.C.after + 0.3));
    this.sets = this.sets.filter((q) => !gone.has(q)); this.wigs = this.wigs.filter((w) => !gone.has(w.set));
    this.obstacles = this.obstacles.filter((o) => !(o.beat && gone.has(o.beat.set)));
  }
  /** t0 より後で、最初にドアの前へ着く時刻と、その位置 */
  door(t0) {
    const D = nextDoor(this.dist(t0));
    let a = t0, b = t0 + 6; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (this.dist(m) < D) a = m; else b = m; }
    return { D, ta: b };
  }
  planBeat() {
    this.sets ??= []; this.wigs ??= []; this.eventAt ??= SCHOOL.first; this.setCount ??= 0; this.lessonCount ??= Math.floor(this.rand() * SUBJECTS.length);
    this.gates ??= []; this.gateN ??= 0;
    const { every, at, len } = this.gate, d = at + every * this.gateN;
    this.limit = this.goal && d + len > this.goal - 5 ? Infinity : this.timeAt(d) - this.C.quiet[0]; // 入口の手前は空けておく
    if (this.frontier < this.eventAt || this.frontier >= this.limit) return super.planBeat();
    const opening = !this.setCount; // 走り始めてすぐ、先生が1人だけ出てくる
    const { rand } = this, kind = SCHOOL.order[this.setCount % SCHOOL.order.length], ta = this.frontier + (opening ? 0.3 : SCHOOL.before);
    let end = null;
    if (kind === 'wig') { for (let k = 0; k < 6 && end === null; k++) end = this.addWigs(ta); }
    else if (kind === 'chalk') { for (let k = 0; k < 8 && end === null; k++) end = this.addChalk(ta); }
    else {
      const [a, b] = SCHOOL.beats[kind];
      for (let n = opening ? 1 : a + Math.floor(rand() * (b - a + 1)); n >= (opening ? 1 : 2) && end === null; n--) for (let k = 0; k < 8 && end === null; k++) end = this.addSet(kind, n, ta);
    }
    if (end === null) return super.planBeat(); // 置けなければ、次の機会に（super.planBeat が、入口か、ふつうの障害物を置く）
    this.setCount++;
    this.frontier = end + SCHOOL.after;
    this.eventAt = this.frontier + SCHOOL.every[0] + rand() * (SCHOOL.every[1] - SCHOOL.every[0]);
  }
  /** n 回の波を置き、最後の波の時刻を返す。全部置けなければ、1つも置かずに null */
  addSet(kind, n, ta0) {
    const { rand } = this, set = { kind, n, beats: [], hurt: false }, all = [...this.obstacles];
    const type = kind === 'staff' ? 'teacher' : kind, [mark, open, land] = SCHOOL.time[type === 'teacher' ? 'door' : type];
    if (kind === 'lesson') set.subject = SUBJECTS[this.lessonCount % SUBJECTS.length];
    let last = -1, at = ta0; // last = 前の波で空いた車線。同じ所に居続けると当たるようにする
    for (let k = 0; k < n; k++) {
      const spot = kind === 'test' ? { ta: at, D: this.dist(at) } : this.door(at), ta = spot.ta;
      at = ta + SCHOOL.step;
      if (ta > this.limit - 0.3 || (this.goal && ta > this.goalT - 2.5)) return null;
      const hit = last >= 0 ? last : Math.floor(rand() * 3), r = rand();
      let lanes, side = hit === 1 ? (rand() < 0.5 ? -1 : 1) : hit - 1, form;
      if (type === 'test') { form = 'drop'; lanes = r < 0.55 ? [hit, (hit + 1 + Math.floor(rand() * 2)) % 3] : [hit]; }
      else if (hit !== 1 && r < 0.3) { form = 'pair'; lanes = [0, 2]; side = 0; }      // 両側から。まん中だけ空く
      else if (r < 0.65) { form = 'wide'; lanes = [side + 1, 1]; }                       // 通せんぼ
      else { form = 'one'; lanes = [hit]; }
      const list = lanes.map((lane) => this.make(type, lane, ta)), tHit = Math.min(...list.map((o) => o.tHit));
      const beat = { set, k, form, side, ta, D: spot.D, list, mark: tHit - mark, open: tHit - open, land: tHit - land, end: Math.max(...list.map((o) => o.tClear)), door: kind !== 'test' };
      if (beat.mark < Math.max(this.t, 0.5)) return null;
      for (const o of list) {
        o.beat = beat; o.tSee = beat.land; o.tKnow = onGrid(beat.open + this.cfg.react);
        if (this.overlapsTraffic(o)) return null;
        if (this.fair && !isFair(all, o, this.planTime)) return null;
        all.push(o);
      }
      const free = [0, 1, 2].filter((l) => !lanes.includes(l));
      last = free[Math.floor(rand() * free.length)];
      set.beats.push(beat);
    }
    set.start = set.beats[0].mark;
    if (kind === 'lesson') this.lessonCount++;
    for (const b of set.beats) this.obstacles.push(...b.list);
    this.sets.push(set);
    return set.beats.at(-1).ta;
  }
  /** 担任・体育教師・教頭が、続けて別のドアから出て投げる。順番は毎回変わる */
  addChalk(ta0) {
    const { rand } = this, set = { kind: 'chalk', n: 3, beats: [], hurt: false }, all = [...this.obstacles], turn = Math.floor(rand() * 3), way = rand() < 0.5 ? 1 : 2;
    let last = -1, at = ta0;
    for (let k = 0; k < 3; k++) {
      const who = WHO[(turn + way * k) % 3], C = CHALK[who], far = C.u * C.fly;
      const D = nextDoor(this.dist(at) + far);
      let a = at, b = at + 6; for (let i = 0; i < 40; i++) { const m = (a + b) / 2; if (this.dist(m) < D - far) a = m; else b = m; }
      const ta = b, thrown = ta - C.fly, open = thrown - CHALK.windup;
      at = ta + SCHOOL.step * 0.85;
      if (open - 0.25 < Math.max(this.t, 0.5) || ta > this.limit - 0.3 || (this.goal && ta > this.goalT - 2.5)) return null;
      const hit = last >= 0 ? last : Math.floor(rand() * 3), lanes = rand() < CHALK.two ? [hit, (hit + 1 + Math.floor(rand() * 2)) % 3] : [hit];
      const list = lanes.map((lane) => this.make(C.type, lane, ta)), side = hit === 1 ? (rand() < 0.5 ? -1 : 1) : 1 - hit; // 斜めに投げるほうが見やすい
      const beat = { set, k, form: 'chalk', who, side, ta, D, list, mark: open - 0.25, open, land: thrown, end: Math.max(...list.map((o) => o.tClear)), door: true };
      for (const o of list) {
        o.beat = beat; o.tSee = thrown; o.tKnow = onGrid(thrown + this.cfg.react);
        if (this.overlapsTraffic(o)) return null;
        if (this.fair && !isFair(all, o, this.planTime)) return null;
        all.push(o);
      }
      const free = [0, 1, 2].filter((l) => !lanes.includes(l));
      last = free[Math.floor(rand() * free.length)];
      set.beats.push(beat);
    }
    set.start = Math.min(...set.beats.map((b) => b.mark));
    for (const b of set.beats) this.obstacles.push(...b.list);
    this.sets.push(set);
    return set.beats.at(-1).ta;
  }
  /** 校長先生が前のドアから出て、カツラをこちらへ飛ばす。滑っている間は、先に何も無い車線にだけ落とす */
  addWigs(ta0) {
    const W = SCHOOL.wig, { rand } = this, list = [], spot = this.door(ta0 + (W.n - 1) * W.gap + 0.45), side = rand() < 0.5 ? -1 : 1;
    if (spot.ta > this.limit - 0.3 || (this.goal && spot.ta > this.goalT - 2)) return null;
    let lane = Math.floor(rand() * 3);
    for (let k = 0; k < W.n; k++) {
      const ta = ta0 + k * W.gap, lanes = k && rand() < 0.5 ? [lane, (lane + 1 + Math.floor(rand() * 2)) % 3] : [lane];
      for (const l of lanes) {
        if (this.obstacles.some((o) => o.lane === l && o.tOut > ta - 0.4 && o.tIn < ta + W.slip + 0.6)) return null;
        list.push({ id: this.nextId++, k, lane: l, ta, D: this.dist(ta), pop: ta - W.pop, land: ta - W.land, u: 0 });
      }
      lane = [0, 1, 2].filter((l) => !lanes.includes(l))[Math.floor(rand() * (3 - lanes.length))]; // 空いた車線へ、次が来る
    }
    const mark = list[0].pop - 1.3, open = list[0].pop - 0.8;
    if (mark < Math.max(this.t, 0.5)) return null;
    const beat = { k: 0, form: 'principal', side, ta: spot.ta, D: spot.D, list: [], mark, open, land: open + 0.5, end: spot.ta, door: true };
    const set = { kind: 'wig', n: W.n, beats: [beat], wigs: list, hurt: false, start: mark };
    beat.set = set;
    for (const w of list) w.set = set;
    this.wigs.push(...list); this.sets.push(set);
    return Math.max(list.at(-1).ta + 0.4, spot.ta - SCHOOL.after);
  }
  planItems() { // チョークが飛ぶ間は、助ける人を出さない（投げる先生と重なって、チョークが見えなくなるため）
    const old = new Set(this.items); super.planItems();
    this.items = this.items.filter((o) => old.has(o) || o.type === 'jump' || !this.sets.some((q) => q.kind === 'chalk' && o.ta > q.beats[0].open - 0.3 && o.ta < Math.max(...q.beats.map((b) => b.ta)) + 0.6));
  }
  step(dt) {
    const seen = this.events.length;
    super.step(dt);
    for (const e of this.events.slice(seen)) if (e.type === 'item' && e.item === 'dash') this.charge(1); // 給食で元気もりもり
    const { t } = this, W = SCHOOL.wig;
    for (const w of this.wigs) {
      if (!w.popped && t >= w.pop) { w.popped = true; this.events.push({ type: 'pop', k: w.k }); }
      if (w.done || t < w.ta) continue;
      w.done = true;
      if (this.over || Math.abs(this.x - this.laneX(w.lane)) > W.w || this.y > 0.5) continue;
      if (this.ram) { w.blown = t; continue; }
      if (this.shield) { this.shield = false; w.blown = t; this.events.push({ type: 'guard' }); continue; }
      if (this.safe) continue;
      w.worn = true; w.set.hurt = true;
      this.slipFrom = t; this.slipUntil = t + W.slip; this.wigUntil = t + W.wear;
      this.safe = true; this.safeFrom = this.slipUntil; this.buffer = 0; this.pending = [];
      this.gauge = 0;
      this.events.push({ type: 'slip', lost: this.potValue }); this.dropPot();
    }
    if (this.safe && !this.slipping) for (const s of this.sets) if (t > s.beats[0].ta - 0.5 && t < s.beats.at(-1).end) s.hurt = true;
    for (const s of this.sets) {
      if (!s.told && t >= s.start) { s.told = true; this.events.push({ type: 'event', kind: s.kind, subject: s.subject, n: s.n }); }
      for (const b of s.beats) {
        if (b.door && !b.rattled && t >= b.mark) { b.rattled = true; this.events.push({ type: 'rattle', side: b.side }); }
        if (!b.opened && t >= b.open) { b.opened = true; this.events.push({ type: b.door ? 'door' : 'mark', kind: s.kind, form: b.form, who: b.who, side: b.side, k: b.k }); }
        if (!b.landed && t >= b.land) { b.landed = true; this.events.push({ type: 'out', kind: s.kind, subject: s.subject, form: b.form, who: b.who, side: b.side, k: b.k }); }
      }
      const end = s.wigs ? s.wigs.at(-1).ta + 0.15 : s.beats.at(-1).end;
      if (!s.done && !this.over && t >= end) { s.done = true; if (!s.hurt) { this.award('survive', SCHOOL.pts * s.n, { lane: 1 }); this.events.at(-1).kind = s.kind; } }
    }
    this.wigs = this.wigs.filter((w) => w.ta > t - 1.5);
    if (this.sets[0] && Math.max(this.sets[0].beats.at(-1).end, this.sets[0].wigs?.at(-1).ta ?? 0) < t - 3) this.sets.shift();
  }
}
